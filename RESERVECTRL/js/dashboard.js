/* ============================================================
   RESERVECTRL — Monthly Statistics Module
   ============================================================ */

var currentYear   = new Date().getFullYear();
var selectedMonth = new Date().getMonth();   // 0-indexed

var MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

// ============================================================
// UTILITIES
// ============================================================
function _esc(str) {
  return String(str || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// WhatsApp contact cell — clickable wa.me link for phone numbers.
// Strips +, spaces, dashes, # and all non-digits. Email/empty/short → dash.
var WA_ICON_SVG = '<svg class="wa-icon" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.13c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.36c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.42-.14-.01-.31-.01-.47-.01-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z"/></svg>';

function waContact(rawContact) {
  var raw = String(rawContact || '').trim();
  if (!raw) return '—';
  if (raw.indexOf('@') !== -1) return _esc(raw);   // email → plain text
  var digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return '—';
  return '<a class="wa-link" href="https://wa.me/' + digits + '" target="_blank" rel="noopener noreferrer" title="Message ' + _esc(raw) + ' on WhatsApp">' + WA_ICON_SVG + '<span>' + _esc(raw) + '</span></a>';
}

// ── Local today (no UTC shifting) ────────────────────────────
function dbToday() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// ── Flow state of a reservation vs today (local) ─────────────
// Priority: completed → in-house → upcoming. Checkout day NOT counted as in-house.
//   completed: check_out <= today
//   in house : check_in <= today AND check_out > today
//   upcoming : check_in  >  today
function flowState(r) {
  var today = dbToday();
  if (!r.checkIn || !r.checkOut) return null;
  if (r.checkOut <= today) return 'completed';
  if (r.checkIn <= today && r.checkOut > today) return 'inhouse';
  return 'upcoming';
}
function flowBadge(state) {
  if (state === 'upcoming')  return '<span class="flow-badge upcoming">UPCOMING</span>';
  if (state === 'inhouse')   return '<span class="flow-badge inhouse">IN HOUSE</span>';
  if (state === 'completed') return '<span class="flow-badge completed">COMPLETED</span>';
  return '';
}

// ============================================================
// DATA — 12-month summary
// ============================================================
function calculateMonthlyStats(year) {
  var all = loadFromLocalStorage();
  var stats = MONTH_NAMES.map(function(name, i) {
    return { index: i, name: name,
             bookings: 0, guests: 0, price: 0, deposit: 0, topay: 0 };
  });

  all.forEach(function(r) {
    if (r.status === 'cancelled') return;
    if (!r.checkIn) return;
    var p = r.checkIn.split('-');
    if (parseInt(p[0], 10) !== year) return;
    var m = parseInt(p[1], 10) - 1;
    if (m < 0 || m > 11) return;
    stats[m].bookings += 1;
    stats[m].guests   += Number(r.guests)            || 0;
    stats[m].price    += Number(r.price)             || 0;
    stats[m].deposit  += Number(r.deposit)           || 0;
    stats[m].topay    += Number(r.remainingBalance)  || 0;
  });
  return stats;
}

// ============================================================
// DATA — reservations for one month
// ============================================================
function getMonthReservations(monthIndex, year) {
  return loadFromLocalStorage()
    .filter(function(r) {
      if (!r.checkIn) return false;
      var p = r.checkIn.split('-');
      return parseInt(p[0], 10) === year
          && parseInt(p[1], 10) - 1 === monthIndex;
    })
    .sort(function(a, b) {
      return a.checkIn < b.checkIn ? -1 : a.checkIn > b.checkIn ? 1 : 0;
    });
}

// ============================================================
// RENDER — month selector buttons
// ============================================================
function renderMonthButtons(stats) {
  var container = document.getElementById('month-btns');
  if (!container) return;

  var today = new Date();
  var isCY  = today.getFullYear() === currentYear;
  var curM  = today.getMonth();

  container.innerHTML = stats.map(function(m) {
    var isActive  = m.index === selectedMonth;
    var isCurrent = isCY && m.index === curM;
    var hasData   = m.bookings > 0;

    var cls = 'month-btn'
      + (isActive  ? ' active'      : '')
      + (isCurrent ? ' current-mon' : '')
      + (hasData   ? ''             : ' no-data');

    var label = m.name.slice(0, 3).toUpperCase();
    var badge = hasData
      ? '<span class="mbtn-count">' + m.bookings + '</span>'
      : '';

    return '<button class="' + cls + '" onclick="selectMonth(' + m.index + ')">'
      + label + badge
      + '</button>';
  }).join('');
}

// ============================================================
// RENDER — detail reservation table for selected month
// ============================================================
function renderDetailTable() {
  var body      = document.getElementById('month-detail-body');
  var titleEl   = document.getElementById('detail-month-title');
  var countEl   = document.getElementById('detail-count');
  if (!body) return;

  var reservations = getMonthReservations(selectedMonth, currentYear);
  var monthName    = MONTH_NAMES[selectedMonth] + ' ' + currentYear;

  if (titleEl) titleEl.textContent = monthName;
  if (countEl) countEl.textContent = reservations.length
    ? reservations.length + ' reservation' + (reservations.length !== 1 ? 's' : '')
    : '';

  if (!reservations.length) {
    body.innerHTML = '<div class="empty-state">'
      + '<div class="empty-icon">📅</div>'
      + '<div class="empty-title">No Reservations</div>'
      + '<div class="empty-text">No bookings found for ' + monthName + '.</div>'
      + '</div>';
    return;
  }

  var thead = '<thead><tr>'
    + '<th>ID</th>'
    + '<th>Booked</th>'
    + '<th>Guest Name</th>'
    + '<th>Country</th>'
    + '<th>Contact</th>'
    + '<th>Check-In</th>'
    + '<th>Check-Out</th>'
    + '<th style="text-align:center">Nights</th>'
    + '<th style="text-align:center">Guests</th>'
    + '<th>Package</th>'
    + '<th>Room Type</th>'
    + '<th>Status</th>'
    + '<th style="text-align:right">Total</th>'
    + '<th style="text-align:right">Deposit</th>'
    + '<th style="text-align:right">Balance</th>'
    + '</tr></thead>';

  var tbody = '<tbody>' + reservations.map(function(r) {
    var balColor = r.remainingBalance > 0 ? 'var(--warning)' : 'var(--success)';
    var state    = flowState(r);
    return '<tr class="' + (state ? 'flow-' + state : '') + '">'
      + '<td><span class="res-id">' + _esc(r.id) + '</span></td>'
      + '<td class="td-muted" style="font-size:0.7rem;white-space:nowrap">' + (r.createdAt ? fmtDate(r.createdAt) : '—') + '</td>'
      + '<td class="td-name"><span class="flow-name">' + _esc(r.guestName) + '</span> ' + flowBadge(state) + '</td>'
      + '<td class="td-muted" style="font-size:0.7rem">' + _esc(r.country || '—') + '</td>'
      + '<td class="td-muted">' + waContact(r.contact) + '</td>'
      + '<td style="white-space:nowrap">' + fmtDate(r.checkIn) + '</td>'
      + '<td style="white-space:nowrap">' + fmtDate(r.checkOut) + '</td>'
      + '<td style="text-align:center">' + r.nights + '</td>'
      + '<td style="text-align:center">' + r.guests + '</td>'
      + '<td class="td-muted" style="font-size:0.7rem">' + _esc(r.package || '—') + '</td>'
      + '<td style="font-size:0.75rem">' + _esc(r.resource) + '</td>'
      + '<td>' + badgeHTML(r.status) + '</td>'
      + '<td style="text-align:right">' + fmtCurrency(r.price) + '</td>'
      + '<td style="text-align:right;color:var(--accent-secondary)">' + fmtCurrency(r.deposit) + '</td>'
      + '<td style="text-align:right;color:' + balColor + '">' + fmtCurrency(r.remainingBalance) + '</td>'
      + '</tr>';
  }).join('') + '</tbody>';

  body.innerHTML = '<div style="overflow-x:auto">'
    + '<table style="width:100%;border-collapse:collapse">' + thead + tbody + '</table>'
    + '</div>';
}

// ============================================================
// SELECT MONTH — update buttons + detail table
// ============================================================
function selectMonth(monthIndex) {
  selectedMonth = monthIndex;

  // Update button active state
  var btns = document.querySelectorAll('.month-btn');
  btns.forEach(function(btn, i) {
    btn.classList.toggle('active', i === monthIndex);
  });

  renderDetailTable();
}

// ============================================================
// RENDER PAGE — stat cards + summary table + buttons + detail
// ============================================================
function renderPage() {
  var stats  = calculateMonthlyStats(currentYear);
  var today  = new Date();
  var isCY   = today.getFullYear() === currentYear;
  var curM   = today.getMonth();

  var tot = stats.reduce(function(a, m) {
    return {
      bookings: a.bookings + m.bookings,
      guests:   a.guests   + m.guests,
      price:    a.price    + m.price,
      deposit:  a.deposit  + m.deposit,
      topay:    a.topay    + m.topay,
    };
  }, { bookings: 0, guests: 0, price: 0, deposit: 0, topay: 0 });

  var yl = document.getElementById('year-label');
  if (yl) yl.textContent = currentYear;

  // Outstanding — upcoming only
  // Use local-date helper; toISOString() returns UTC and runs a day behind in UTC+1 timezones.
  var todayStr = dbToday();
  var yearStr  = String(currentYear);
  var outstanding = loadFromLocalStorage()
    .filter(function(r) {
      return r.status !== 'cancelled'
          && r.checkIn && r.checkIn >= todayStr
          && r.checkIn.startsWith(yearStr);
    })
    .reduce(function(s, r) { return s + Number(r.remainingBalance || 0); }, 0);

  var el = function(id) { return document.getElementById(id); };

  // Cards 1-4: bookings, guests, total price, deposit
  if (el('ms-bookings'))    animateCounter(el('ms-bookings'),    tot.bookings);
  if (el('ms-guests'))      animateCounter(el('ms-guests'),      tot.guests);
  if (el('ms-revenue'))     animateCounter(el('ms-revenue'),     tot.price,   1600);
  if (el('ms-deposit-val')) el('ms-deposit-val').textContent = fmtCurrency(tot.deposit);

  // Card 5: total_topay — remaining balance across ALL reservations (non-cancelled)
  var allTopay = loadFromLocalStorage()
    .filter(function(r) { return r.status !== 'cancelled'; })
    .reduce(function(s, r) { return s + Number(r.remainingBalance || 0); }, 0);
  if (el('ms-alltopay')) animateCounter(el('ms-alltopay'), allTopay, 1400);

  // Card 6: Outstanding Balance — upcoming only (checkIn >= today)
  if (el('ms-topay'))    animateCounter(el('ms-topay'),    outstanding, 1400);

  // ── Marketing / ADS stats ────────────────────────────────
  renderAdsStats();

  // ── Monthly summary table ───────────────────────────────
  var tbody = document.getElementById('monthly-tbody');
  if (tbody) {
    var rows = stats.map(function(m) {
      var isCurrent = isCY && m.index === curM;
      var isEmpty   = m.bookings === 0;
      var rowCls    = isCurrent ? 'row-current' : isEmpty ? 'row-empty' : '';
      var topayCls  = isEmpty ? '' : m.topay > 0 ? 'cell-warn' : 'cell-ok';

      return '<tr class="' + rowCls + '">'
        + '<td class="month-cell' + (isCurrent ? ' month-now' : '') + '">' + m.name + '</td>'
        + '<td class="num-cell">' + (isEmpty ? '0' : m.bookings) + '</td>'
        + '<td class="num-cell">' + (isEmpty ? '0' : m.guests)   + '</td>'
        + '<td class="cur-cell">' + fmtCurrency(m.price)          + '</td>'
        + '<td class="cur-cell cell-dep">' + fmtCurrency(m.deposit) + '</td>'
        + '<td class="cur-cell ' + topayCls + '">' + fmtCurrency(m.topay) + '</td>'
        + '</tr>';
    });

    rows.push(
      '<tr class="row-total">'
      + '<td class="month-cell">TOTAL ' + currentYear + '</td>'
      + '<td class="num-cell">' + tot.bookings + '</td>'
      + '<td class="num-cell">' + tot.guests   + '</td>'
      + '<td class="cur-cell">' + fmtCurrency(tot.price)   + '</td>'
      + '<td class="cur-cell cell-dep">' + fmtCurrency(tot.deposit) + '</td>'
      + '<td class="cur-cell cell-warn">' + fmtCurrency(tot.topay) + '</td>'
      + '</tr>'
    );

    tbody.innerHTML = rows.join('');
  }

  // ── Month buttons + detail table ────────────────────────
  // Default selection: current month if year matches, else first month with data
  if (isCY) {
    selectedMonth = curM;
  } else {
    var firstWithData = stats.find(function(m) { return m.bookings > 0; });
    selectedMonth = firstWithData ? firstWithData.index : 0;
  }

  renderMonthButtons(stats);
  renderDetailTable();
}

// ============================================================
// ADS / MARKETING STATS
// Reads from ADS_STORAGE_KEY set by google-sheets.js loadAdsData()
// ============================================================
function renderAdsStats() {
  // calculateAdsStats() is defined in google-sheets.js
  if (typeof calculateAdsStats !== 'function') return;
  var s = calculateAdsStats();

  var el = function(id) { return document.getElementById(id); };

  // Card 1 — Total ad spend
  if (el('ads-total-spend')) animateCounter(el('ads-total-spend'), s.totalSpend, 1200);
  if (el('ads-campaigns-sub')) el('ads-campaigns-sub').textContent = s.campaigns + ' campaign' + (s.campaigns !== 1 ? 's' : '');

  // Card 2 — Cost per Guest (main value)
  var cpgEl = el('ads-cost-guest');
  if (cpgEl) {
    var cpg = s.costPerGuest;
    animateCounter(cpgEl, cpg, 1000);
    setTimeout(function() { if (cpgEl) cpgEl.textContent = cpg.toFixed(2); }, 1050);
  }

  // Card 2 — ROAS (secondary value, folded into the same card)
  var revenue = loadFromLocalStorage()
    .filter(function(r) { return r.status !== 'cancelled'; })
    .reduce(function(sum, r) { return sum + (Number(r.price) || 0); }, 0);
  var roas = s.totalSpend > 0 ? (revenue / s.totalSpend) : 0;
  if (el('ads-roas')) el('ads-roas').textContent = roas > 0 ? roas.toFixed(1) + 'x' : '—';

  // Console summary
  console.log('%c[RESERVECTRL] Marketing Stats', 'color:#7DF9FF;font-weight:bold',
    { totalSpend: '€'+s.totalSpend, costPerGuest: '€'+s.costPerGuest.toFixed(2),
      totalGuests: s.totalGuests, campaigns: s.campaigns, roas: roas.toFixed(1)+'x' });
}

// ============================================================
// INIT
// ============================================================
var _dbInitDone = false;

function initPage() {
  // forceSyncData() calls initPage() again after every sync.
  // Guard ensures event listeners are added only once.
  if (!_dbInitDone) {
    _dbInitDone   = true;
    currentYear   = new Date().getFullYear();
    selectedMonth = new Date().getMonth();

    document.getElementById('btn-prev-year')?.addEventListener('click', function() {
      currentYear--;
      renderPage();
    });
    document.getElementById('btn-next-year')?.addEventListener('click', function() {
      currentYear++;
      renderPage();
    });
  }

  renderPage();
}
