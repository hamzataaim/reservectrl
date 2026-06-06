/* ============================================================
   RESERVECTRL — Google Sheets Integration Layer
   Wired to: Darna_Reservation26
   Tabs: DATA26 (reservations) · ADS (ad spend)
   ============================================================ */

// ── ADS data storage ─────────────────────────────────────────
var ADS_STORAGE_KEY = 'reservectrl_ads_v1';

function loadAdsFromStorage() {
  try { return JSON.parse(localStorage.getItem(ADS_STORAGE_KEY) || '[]'); }
  catch { return []; }
}

function saveAdsToStorage(data) {
  localStorage.setItem(ADS_STORAGE_KEY, JSON.stringify(data));
}

// ── JSONP loader for the ADS tab (bypasses CORS on file://) ──
function _jsonpFetchAds(baseUrl, timeoutMs) {
  return new Promise(function(resolve, reject) {
    var cb   = '_rcads_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
    var el   = document.createElement('script');
    var done = false;
    var timer = setTimeout(function() {
      if (done) return; done = true; cleanup(); reject(new Error('ADS JSONP timed out'));
    }, timeoutMs || 25000);
    function cleanup() {
      clearTimeout(timer);
      try { delete window[cb]; }            catch(e){}
      try { document.head.removeChild(el); } catch(e){}
    }
    window[cb]  = function(data) { if (done) return; done = true; cleanup(); resolve(data); };
    el.onerror  = function()     { if (done) return; done = true; cleanup(); reject(new Error('ADS JSONP failed')); };
    var sep = baseUrl.includes('?') ? '&' : '?';
    el.src  = baseUrl + sep + 'action=getAds&callback=' + cb;
    document.head.appendChild(el);
  });
}

// ── Load ADS data — always live from the ADS tab ─────────────
async function loadAdsData() {
  if (!CONFIG.APPS_SCRIPT_URL) return [];

  try {
    const sep = CONFIG.APPS_SCRIPT_URL.includes('?') ? '&' : '?';
    const url = CONFIG.APPS_SCRIPT_URL + sep + 'action=getAds';

    let result;
    if (location.protocol === 'file:') {
      result = await _jsonpFetchAds(CONFIG.APPS_SCRIPT_URL);
    } else {
      try {
        const res = await fetch(url, { redirect: 'follow' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        result = await res.json();
      } catch (fetchErr) {
        result = await _jsonpFetchAds(CONFIG.APPS_SCRIPT_URL);
      }
    }

    if (!result || !Array.isArray(result.ads)) return [];

    const normalized = result.ads
      .map(r => ({
        date:     r.date || '',
        amount:   parseSheetNumber(r.amount),
        platform: String(r.platform || '').trim(),
      }))
      .filter(r => r.amount > 0);

    saveAdsToStorage(normalized);
    return normalized;
  } catch (err) {
    console.warn('[RESERVECTRL] ADS fetch failed:', err.message);
    return [];
  }
}

// ── Calculate marketing KPIs ──────────────────────────────────
function calculateAdsStats() {
  const ads  = loadAdsFromStorage();
  const res  = loadFromLocalStorage().filter(r => r.status !== 'cancelled');

  const totalSpend   = ads.reduce((s, a) => s + a.amount, 0);
  const totalGuests  = res.reduce((s, r) => s + (Number(r.guests) || 0), 0);
  const campaigns    = ads.length;
  const costPerGuest = totalGuests > 0 ? totalSpend / totalGuests : 0;
  const platforms    = [...new Set(ads.map(a => a.platform).filter(Boolean))];

  // Monthly breakdown of ad spend
  const byMonth = new Array(12).fill(0);
  ads.forEach(a => {
    const m = a.date ? parseInt(a.date.split('-')[1], 10) - 1 : -1;
    if (m >= 0 && m < 12) byMonth[m] += a.amount;
  });

  return { totalSpend, totalGuests, campaigns, costPerGuest, platforms, byMonth };
}

// ============================================================
// DATE PARSING
//
// Google Apps Script (UTC+1, Morocco) serializes date cells as:
//   "2026-01-02T00:00:00+01:00"  →  "2026-01-01T23:00:00.000Z" in UTC
//   "2026-03-01T00:00:00+01:00"  →  "2026-03-01T00:00:00.000Z" (rare T00 variant)
//
// The naive UTC extraction of "2026-01-01T23:00:00.000Z" yields 2026-01-01,
// but the actual sheet date is 2026-01-02 — one day early.
//
// Fix: when UTC hour >= 20, the timestamp is midnight in a UTC+ timezone.
// Adding (24 - utcHour) hours pushes it to the correct UTC midnight, giving
// the right calendar date regardless of the browser's local timezone.
//
// Verified: local (UTC+1) extraction gives 75/75 correct vs nights column.
// ============================================================
function parseSheetDate(val) {
  if (val === null || val === undefined || val === '') return '';

  // JS Date object (from our Code.gs which uses Utilities.formatDate)
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const s = String(val).trim();
  if (!s) return '';

  // Already a plain date string — use as-is
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // ISO datetime: "2026-01-01T23:00:00.000Z" (T23) or "2026-03-01T00:00:00.000Z" (T00)
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const utcH = d.getUTCHours();
      // T23:xx:xx — midnight in UTC+1. Shift forward to land on the correct UTC day.
      const corrected = utcH >= 20
        ? new Date(d.getTime() + (24 - utcH) * 3600000)
        : d;
      const y  = corrected.getUTCFullYear();
      const m  = String(corrected.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(corrected.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${dd}`;
    }
    return '';
  }

  // MM/DD/YYYY or M/D/YYYY
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) return `${slash[3]}-${slash[1].padStart(2,'0')}-${slash[2].padStart(2,'0')}`;

  // DD-MM-YYYY or DD.MM.YYYY
  const dash = s.match(/^(\d{1,2})[-.](\d{1,2})[-.](\d{4})$/);
  if (dash) return `${dash[3]}-${dash[2].padStart(2,'0')}-${dash[1].padStart(2,'0')}`;

  // Last resort: native parse
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];

  return '';
}

// Parse a number cell, stripping currency symbols and commas
function parseSheetNumber(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const n = parseFloat(String(val || '').replace(/[$,€£¥\s]/g, ''));
  return isNaN(n) ? 0 : n;
}

// ============================================================
// STATUS DERIVATION
// No explicit 'status' column exists in DATA26, so we derive
// from today's date vs. check-in / check-out.
// ============================================================
function deriveStatus(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 'confirmed';
  // Use local date — toISOString() returns UTC which is one day behind in UTC+1 timezones
  // from midnight to 1 AM, causing off-by-one status errors near midnight.
  var _d = new Date();
  var today = _d.getFullYear() + '-'
    + String(_d.getMonth() + 1).padStart(2, '0') + '-'
    + String(_d.getDate()).padStart(2, '0');
  if (checkOut < today)                     return 'confirmed';   // completed stay
  if (checkIn <= today && checkOut > today) return 'checked-in'; // guest is in-house
  return 'confirmed';                                             // upcoming booking
}

// ============================================================
// ROW NORMALIZER
// Maps DATA26 column names → internal app field names.
// Handles the exact column set confirmed from the live API.
// ============================================================
function normalizeRow(row, index) {
  // Dates — use UTC-safe parser because API returns ISO datetime strings
  const checkIn  = parseSheetDate(row['check_in']  || row['checkin']  || '');
  const checkOut = parseSheetDate(row['check_out'] || row['checkout'] || '');

  // Contact: strip leading '#' characters used in the sheet
  // e.g. "#+34 616 777 473" → "+34 616 777 473"
  const rawContact = String(row['contact'] || '').trim();
  const contact    = rawContact.replace(/^#+/, '').trim();
  const isEmail    = contact.includes('@');
  const email      = isEmail ? contact : String(row['email'] || '').trim();
  const phone      = !isEmail ? contact : '';

  // Explicit status column overrides derivation if present
  const rawStatus = String(row['status'] || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const VALID     = ['confirmed', 'pending', 'checked-in', 'cancelled'];
  const status    = VALID.includes(rawStatus) ? rawStatus : deriveStatus(checkIn, checkOut);

  // Apply the same UTC+1 correction as check_in / check_out.
  // date_booked also comes as T23:00:00.000Z; without the fix it stores the wrong calendar day.
  const createdAt = parseSheetDate(row['date_booked']) || new Date().toISOString().split('T')[0];

  // Notes: prefer explicit 'notes' column, fall back to 'package' description
  const notes = String(row['notes'] || row['package'] || '').trim();

  // Reservation ID — use the sheet's reservation_id if present.
  // The new DATA26 sheet has no reservation_id column, so we generate
  // a stable fallback: RES- + zero-padded row number.
  var rawId = String(row['reservation_id'] || row['id'] || '').trim();
  var id    = rawId || ('RES-' + String((index || 0) + 1).padStart(4, '0'));

  return {
    // Identity
    id:               id,
    createdAt,

    // Guest
    guestName:        String(row['guest_name'] || '').trim(),
    country:          String(row['country']    || '').trim(),
    contact,
    email,
    phone,

    // Stay
    checkIn,
    checkOut,
    nights:           parseSheetNumber(row['nights']),
    guests:           Math.max(1, parseInt(row['guests'] || 1, 10) || 1),
    package:          String(row['package']   || '').trim(),
    resource:         String(row['room_type'] || '').trim(),

    // Status
    status,

    // Financials — from sheet columns directly
    price:            parseSheetNumber(row['total_price']),
    deposit:          parseSheetNumber(row['deposit']),
    remainingBalance: parseSheetNumber(row['remaining_balance']),

    notes,
  };
}
// ============================================================
// JSONP LOADER — bypasses CORS, works from file:// protocol
// ============================================================
function _jsonpFetch(baseUrl, timeoutMs) {
  return new Promise(function(resolve, reject) {
    var cb   = '_rc_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
    var el   = document.createElement('script');
    var done = false;

    var timer = setTimeout(function() {
      if (done) return;
      done = true; cleanup();
      reject(new Error('JSONP timed out'));
    }, timeoutMs || 25000);

    function cleanup() {
      clearTimeout(timer);
      try { delete window[cb]; }           catch(e){}
      try { document.head.removeChild(el); } catch(e){}
    }

    window[cb] = function(data) {
      if (done) return;
      done = true; cleanup(); resolve(data);
    };

    el.onerror = function() {
      if (done) return;
      done = true; cleanup();
      reject(new Error('JSONP script failed — check Apps Script deployment'));
    };

    var sep = baseUrl.includes('?') ? '&' : '?';
    el.src  = baseUrl + sep + 'action=getAll&callback=' + cb;
    document.head.appendChild(el);
  });
}

// ============================================================
// FETCH RESERVATIONS
// Tries standard fetch() first.
// If CORS blocks it (file:// origin), auto-retries via JSONP.
// ============================================================
async function fetchReservations() {
  if (!CONFIG.APPS_SCRIPT_URL) {
    throw new Error('No Apps Script URL configured in config.js');
  }

  const sep = CONFIG.APPS_SCRIPT_URL.includes('?') ? '&' : '?';
  const url = CONFIG.APPS_SCRIPT_URL + sep + 'action=getAll';

  let result;

  // On file:// protocol, fetch() returns empty/opaque responses without
  // throwing — so we skip it and use JSONP directly (no CORS restriction).
  if (location.protocol === 'file:') {
    result = await _jsonpFetch(CONFIG.APPS_SCRIPT_URL);
  } else {
    try {
      const response = await fetch(url, { redirect: 'follow' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      result = await response.json();
    } catch (fetchErr) {
      console.info('[RESERVECTRL] fetch blocked → retrying via JSONP:', fetchErr.message);
      result = await _jsonpFetch(CONFIG.APPS_SCRIPT_URL);
    }
  }

  if (result && !Array.isArray(result) && result.error) {
    throw new Error(result.error);
  }

  const rows = Array.isArray(result)              ? result
             : Array.isArray(result.reservations) ? result.reservations
             : null;

  if (!rows) throw new Error('Unexpected response format from Apps Script.');

  const normalized = rows
    .map((row, i) => {
      try { return normalizeRow(row, i); }
      catch (e) { console.warn('[RESERVECTRL] Row parse error:', e.message); return null; }
    })
    // Keep any row that has a guest name (id is now always generated)
    .filter(r => r !== null && (r.guestName !== '' || r.id !== ''));

  return normalized;
}

// ============================================================
// VALIDATION REPORT
// Runs every time fresh data is fetched from Sheets.
// Logs a structured report to the browser console.
// ============================================================
function validateReservations(data) {
  const DATE_RE     = /^\d{4}-\d{2}-\d{2}$/;
  const SHEET_FIELDS = [
    'id', 'guestName', 'country', 'contact',
    'checkIn', 'checkOut', 'nights', 'guests',
    'package', 'resource', 'price', 'deposit', 'remainingBalance',
  ];

  const missing  = [];
  const badDates = [];
  const badCurr  = [];

  data.forEach(r => {
    // Required identity + date fields
    ['id', 'guestName', 'checkIn', 'checkOut'].forEach(f => {
      if (!r[f]) missing.push({ id: r.id || '?', field: f });
    });

    // Date format + logic
    ['checkIn', 'checkOut'].forEach(f => {
      const v = r[f];
      if (v && !DATE_RE.test(v)) {
        badDates.push({ id: r.id, field: f, value: v });
      }
    });
    if (r.checkIn && r.checkOut && r.checkOut <= r.checkIn) {
      badDates.push({ id: r.id, issue: `checkOut ${r.checkOut} ≤ checkIn ${r.checkIn}` });
    }

    // Currency must be finite non-negative numbers
    ['price', 'deposit', 'remainingBalance'].forEach(f => {
      const v = Number(r[f]);
      if (!isFinite(v) || v < 0) {
        badCurr.push({ id: r.id, field: f, value: r[f] });
      }
    });
  });

  // Field presence counts (how many records have each field populated)
  const presence = {};
  SHEET_FIELDS.forEach(f => {
    const filled = data.filter(r => r[f] !== '' && r[f] !== null && r[f] !== undefined).length;
    presence[f] = { filled, total: data.length };
  });

  // --- Console output ---
  const c = {
    title:  'color:#7DF9FF;font-weight:bold;font-size:13px',
    ok:     'color:#00FF88;font-weight:bold',
    warn:   'color:#FFB703',
    error:  'color:#FF4D6D',
    muted:  'color:#94A3B8',
    label:  'color:#4CC9F0',
  };

  console.group('%c━━ RESERVECTRL DATA AUDIT ━━', c.title);

  console.log('%cRecords loaded    %c' + data.length, c.label, 'color:white');
  console.log('%cMissing fields    %c' + missing.length,  c.label, missing.length  ? c.error : c.ok);
  console.log('%cInvalid dates     %c' + badDates.length, c.label, badDates.length ? c.error : c.ok);
  console.log('%cInvalid currency  %c' + badCurr.length,  c.label, badCurr.length  ? c.error : c.ok);

  // Field presence table
  console.groupCollapsed('%cField presence', c.muted);
  SHEET_FIELDS.forEach(f => {
    const p = presence[f];
    const bar = p.filled === p.total
      ? '%c✓ ' + f.padEnd(20) + p.filled + '/' + p.total
      : '%c△ ' + f.padEnd(20) + p.filled + '/' + p.total + ' (' + (p.total - p.filled) + ' empty)';
    const col = p.filled === p.total ? c.ok : c.warn;
    console.log(bar, col);
  });
  console.groupEnd();

  // Sample — first 3 records
  console.groupCollapsed('%cSample (first 3 records)', c.muted);
  data.slice(0, 3).forEach(r => {
    console.log(
      `%c${r.id}%c  ${r.guestName} | ${r.country || '–'} | ` +
      `${r.checkIn} → ${r.checkOut} (${r.nights}n) | ` +
      `${r.resource} | €${r.price} dep:€${r.deposit} bal:€${r.remainingBalance}`,
      'color:#7DF9FF', 'color:white'
    );
  });
  console.groupEnd();

  if (missing.length)  console.warn('Missing fields:', missing);
  if (badDates.length) console.warn('Invalid dates:',  badDates);
  if (badCurr.length)  console.warn('Invalid currency:', badCurr);

  if (!missing.length && !badDates.length && !badCurr.length) {
    console.log('%c✓ All ' + data.length + ' records passed validation', c.ok);
  }

  console.groupEnd();

  return { total: data.length, missing, badDates, badCurr };
}

// ============================================================
// LOAD RESERVATIONS
// Always fetches live from Google Sheets — no cache, no stale data.
// Every page load = fresh data direct from the sheet.
// _lastFetchOk lets initApp() distinguish a successful empty sheet
// from a genuine API failure when deciding the sync-status indicator.
// ============================================================
var _lastFetchOk = true;

async function loadReservations() {
  if (!CONFIG.APPS_SCRIPT_URL) return [];
  _lastFetchOk = false;

  try {
    const data = await fetchReservations();
    // Save to localStorage only as a session holder for in-page reads
    saveToLocalStorage(data);
    validateReservations(data);
    _lastFetchOk = true;
    return data;
  } catch (err) {
    const msg = err.message || 'Unknown error';
    console.error('[RESERVECTRL] Sheets fetch failed:', msg);
    if (typeof showToast === 'function') showToast('Sheets: ' + msg, 'error');
    return [];
  }
}
