/* ============================================================
   RESERVECTRL — Weekly Operations Module
   ============================================================ */

var woStart = '';
var woEnd   = '';

// ============================================================
// DATE UTILITIES
// ============================================================

function woToday() {
  var d = new Date();
  return d.getFullYear() + '-'
    + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0');
}

// Add n days to a YYYY-MM-DD string. Uses noon to avoid DST edge cases.
function woAddDays(dateStr, n) {
  var d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.getFullYear() + '-'
    + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0');
}

// Number of whole calendar days from d1 to d2 (positive if d2 > d1).
function woDaysBetween(d1, d2) {
  var a = new Date(d1 + 'T12:00:00');
  var b = new Date(d2 + 'T12:00:00');
  return Math.round((b - a) / 86400000);
}

// Array of YYYY-MM-DD strings from start to end inclusive. Max 366 days.
function woDateRange(start, end) {
  var dates   = [];
  var current = start;
  var limit   = 366;
  while (current <= end && limit-- > 0) {
    dates.push(current);
    current = woAddDays(current, 1);
  }
  return dates;
}

// Format a date string for display in the period badge ("01 Jan 2026").
function woFmtShort(dateStr) {
  var MO = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var p  = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!p) return dateStr;
  return p[3] + ' ' + MO[parseInt(p[2], 10) - 1] + ' ' + p[1];
}

// ============================================================
// HELPERS
// ============================================================

function woEsc(s) {
  return String(s || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// WhatsApp contact link (same logic as dashboard.js, self-contained here)
var WO_WA_ICON = '<svg class="wa-icon" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.13c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.36c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.42-.14-.01-.31-.01-.47-.01-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z"/></svg>';

function woWaContact(raw) {
  var s = String(raw || '').trim();
  if (!s) return '—';
  if (s.indexOf('@') !== -1) return woEsc(s);
  var digits = s.replace(/\D/g, '');
  if (digits.length < 7) return '—';
  return '<a class="wa-link" href="https://wa.me/' + digits + '" target="_blank" rel="noopener noreferrer" title="WhatsApp ' + woEsc(s) + '">'
    + WO_WA_ICON + '<span>' + woEsc(s) + '</span></a>';
}

function hexToRgba(hex, a) {
  var r = parseInt(hex.slice(1,3), 16);
  var g = parseInt(hex.slice(3,5), 16);
  var b = parseInt(hex.slice(5,7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

// ============================================================
// DATA COMPUTATION
// ============================================================

function getWoData(start, end) {
  var all = loadFromLocalStorage().filter(function(r) {
    return r.status !== 'cancelled' && r.guestName && r.checkIn && r.checkOut;
  });

  // Arrivals: check-in falls within [start, end]
  var arrivals = all.filter(function(r) {
    return r.checkIn >= start && r.checkIn <= end;
  }).sort(function(a, b) { return a.checkIn < b.checkIn ? -1 : 1; });

  // Departures: check-out falls within [start, end]
  var departures = all.filter(function(r) {
    return r.checkOut >= start && r.checkOut <= end;
  }).sort(function(a, b) { return a.checkOut < b.checkOut ? -1 : 1; });

  // In-house: stays at any point during period
  // Standard overlap: checkIn <= end AND checkOut > start
  var inHouse = all.filter(function(r) {
    return r.checkIn <= end && r.checkOut > start;
  }).sort(function(a, b) { return a.checkIn < b.checkIn ? -1 : 1; });

  // KPI aggregates
  var guestsArriving  = arrivals.reduce(function(s, r)   { return s + (Number(r.guests) || 0); }, 0);
  var guestsLeaving   = departures.reduce(function(s, r) { return s + (Number(r.guests) || 0); }, 0);
  var revenueExpected = arrivals.reduce(function(s, r)   { return s + (Number(r.remainingBalance) || 0); }, 0);

  // Occupied bed nights: sum of guest-nights within the period for each overlapping reservation.
  // The overlap night-count uses the checkout day as exclusive (hotel convention).
  var occupiedBedNights = 0;
  inHouse.forEach(function(r) {
    var overlapStart = r.checkIn  > start ? r.checkIn  : start;
    var overlapEnd   = r.checkOut < end   ? r.checkOut : end;
    var nights = woDaysBetween(overlapStart, overlapEnd);
    if (nights > 0) occupiedBedNights += nights * (Number(r.guests) || 0);
  });

  // Daily occupancy: for each day D, count guests where checkIn <= D < checkOut
  var days = woDateRange(start, end);
  var dailyOccupancy = days.map(function(day) {
    var count = 0;
    inHouse.forEach(function(r) {
      if (r.checkIn <= day && r.checkOut > day) count += Number(r.guests) || 0;
    });
    return { date: day, guests: count };
  });

  // Outstanding balances: arrivals in period with remainingBalance > 0
  var outstandingBalances = arrivals
    .filter(function(r) { return (Number(r.remainingBalance) || 0) > 0; })
    .sort(function(a, b) { return (Number(b.remainingBalance) || 0) - (Number(a.remainingBalance) || 0); });

  return {
    arrivals, departures, inHouse,
    guestsArriving, guestsLeaving, revenueExpected, occupiedBedNights,
    dailyOccupancy, outstandingBalances,
  };
}

// ============================================================
// RENDER FUNCTIONS
// ============================================================

function renderPeriodBadge() {
  var el = document.getElementById('wo-period-badge');
  if (!el) return;
  var days = woDaysBetween(woStart, woEnd) + 1;
  var s    = woFmtShort(woStart);
  var e    = woFmtShort(woEnd);
  el.textContent = (woStart === woEnd)
    ? s + ' · 1 day'
    : s + ' – ' + e + ' · ' + days + ' day' + (days !== 1 ? 's' : '');
}

function renderWoKPIs(data) {
  var el = function(id) { return document.getElementById(id); };
  if (el('wo-arrivals'))   animateCounter(el('wo-arrivals'),   data.arrivals.length);
  if (el('wo-departures')) animateCounter(el('wo-departures'), data.departures.length);
  if (el('wo-guests-arr')) animateCounter(el('wo-guests-arr'), data.guestsArriving);
  if (el('wo-guests-dep')) animateCounter(el('wo-guests-dep'), data.guestsLeaving);
  if (el('wo-revenue'))    animateCounter(el('wo-revenue'),    data.revenueExpected, 1200);
  if (el('wo-bed-nights')) animateCounter(el('wo-bed-nights'), data.occupiedBedNights);
}

function renderArrivalsTable(data) {
  var tbody = document.getElementById('wo-arrivals-tbody');
  var meta  = document.getElementById('wo-arrivals-meta');
  if (!tbody) return;
  if (meta) meta.textContent = data.arrivals.length + ' reservation' + (data.arrivals.length !== 1 ? 's' : '');

  if (!data.arrivals.length) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="wo-empty">No arrivals in this period.</div></td></tr>';
    return;
  }

  tbody.innerHTML = data.arrivals.map(function(r) {
    var bal      = Number(r.remainingBalance) || 0;
    var balColor = bal > 0 ? 'var(--warning)' : 'var(--success)';
    return '<tr>'
      + '<td style="white-space:nowrap">' + fmtDate(r.checkIn) + '</td>'
      + '<td class="td-name">' + woEsc(r.guestName) + '</td>'
      + '<td class="center">' + (Number(r.guests) || '—') + '</td>'
      + '<td class="td-muted" style="font-size:0.7rem">' + woEsc(r.package || '—') + '</td>'
      + '<td class="td-muted" style="font-size:0.75rem">' + woEsc(r.resource || '—') + '</td>'
      + '<td>' + woWaContact(r.contact) + '</td>'
      + '<td class="right" style="color:' + balColor + '">' + fmtCurrency(bal) + '</td>'
      + '</tr>';
  }).join('');
}

function renderDeparturesTable(data) {
  var tbody = document.getElementById('wo-departures-tbody');
  var meta  = document.getElementById('wo-departures-meta');
  if (!tbody) return;
  if (meta) meta.textContent = data.departures.length + ' reservation' + (data.departures.length !== 1 ? 's' : '');

  if (!data.departures.length) {
    tbody.innerHTML = '<tr><td colspan="5"><div class="wo-empty">No departures in this period.</div></td></tr>';
    return;
  }

  tbody.innerHTML = data.departures.map(function(r) {
    return '<tr>'
      + '<td style="white-space:nowrap">' + fmtDate(r.checkOut) + '</td>'
      + '<td class="td-name">' + woEsc(r.guestName) + '</td>'
      + '<td class="center">' + (Number(r.guests) || '—') + '</td>'
      + '<td class="td-muted" style="font-size:0.7rem">' + woEsc(r.package || '—') + '</td>'
      + '<td class="td-muted" style="font-size:0.75rem">' + woEsc(r.resource || '—') + '</td>'
      + '</tr>';
  }).join('');
}

function renderInHouseTable(data) {
  var tbody = document.getElementById('wo-inhouse-tbody');
  var meta  = document.getElementById('wo-inhouse-meta');
  if (!tbody) return;
  if (meta) meta.textContent = data.inHouse.length + ' reservation' + (data.inHouse.length !== 1 ? 's' : '');

  if (!data.inHouse.length) {
    tbody.innerHTML = '<tr><td colspan="5"><div class="wo-empty">No guests in house during this period.</div></td></tr>';
    return;
  }

  tbody.innerHTML = data.inHouse.map(function(r) {
    return '<tr>'
      + '<td class="td-name">' + woEsc(r.guestName) + '</td>'
      + '<td style="white-space:nowrap">' + fmtDate(r.checkIn) + '</td>'
      + '<td style="white-space:nowrap">' + fmtDate(r.checkOut) + '</td>'
      + '<td class="center">' + (Number(r.guests) || '—') + '</td>'
      + '<td class="td-muted" style="font-size:0.75rem">' + woEsc(r.resource || '—') + '</td>'
      + '</tr>';
  }).join('');
}

function renderOutstandingTable(data) {
  var tbody = document.getElementById('wo-outstanding-tbody');
  var meta  = document.getElementById('wo-outstanding-meta');
  if (!tbody) return;
  if (meta) meta.textContent = data.outstandingBalances.length
    ? data.outstandingBalances.length + ' with balance due'
    : 'No outstanding balances';

  if (!data.outstandingBalances.length) {
    tbody.innerHTML = '<tr><td colspan="3"><div class="wo-empty">No outstanding balances for arrivals in this period.</div></td></tr>';
    return;
  }

  tbody.innerHTML = data.outstandingBalances.map(function(r) {
    return '<tr>'
      + '<td class="td-name">' + woEsc(r.guestName) + '</td>'
      + '<td style="white-space:nowrap">' + fmtDate(r.checkIn) + '</td>'
      + '<td class="right" style="color:var(--warning);font-weight:600">' + fmtCurrency(r.remainingBalance) + '</td>'
      + '</tr>';
  }).join('');
}

// ── Daily Occupancy Chart ────────────────────────────────────
function renderOccupancyChart(data) {
  var canvas = document.getElementById('wo-occupancy-chart');
  if (!canvas) return;

  var p      = (typeof getChartPalette === 'function') ? getChartPalette() : null;
  var color  = p ? p.line  : '#7DF9FF';
  var grid   = p ? p.grid  : 'rgba(125,249,255,0.07)';
  var muted  = p ? p.muted : '#94A3B8';
  var shadow = p ? p.shadow : 10;
  var font   = p ? p.font  : function(px) { return px + 'px "Share Tech Mono", monospace'; };

  var dpr    = window.devicePixelRatio || 1;
  var parent = canvas.parentElement;
  var W      = parent ? Math.max(parent.clientWidth, 200) : 600;
  var H      = parseInt(canvas.getAttribute('data-height') || '220', 10);

  canvas.width        = Math.round(W * dpr);
  canvas.height       = Math.round(H * dpr);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  var ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  var pts    = data.dailyOccupancy;
  var n      = pts.length;
  var vals   = pts.map(function(pt) { return pt.guests; });
  var max    = Math.max.apply(null, vals.concat([0]));
  var pad    = { top:24, right:20, bottom:38, left:42 };
  var chartW = W - pad.left - pad.right;
  var chartH = H - pad.top - pad.bottom;

  // Grid lines + Y labels
  var steps = 4;
  ctx.font = font(9);
  for (var i = 0; i <= steps; i++) {
    var y = pad.top + chartH * (1 - i / steps);
    ctx.beginPath();
    ctx.strokeStyle = grid;
    ctx.lineWidth   = 1;
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    if (max > 0) {
      var lbl = Math.round(max * i / steps).toString();
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.fillText(lbl, pad.left - 5, y + 3);
    }
  }

  if (n === 0 || max === 0) {
    ctx.fillStyle = muted;
    ctx.font      = font(10);
    ctx.textAlign = 'center';
    ctx.fillText('No occupancy data for this period', W / 2, H / 2);
    return;
  }

  // X label density
  var labelEvery = 1;
  if      (n > 60) labelEvery = 14;
  else if (n > 30) labelEvery = 7;
  else if (n > 14) labelEvery = 3;
  else if (n > 7)  labelEvery = 2;

  var slotW = n > 1 ? chartW / (n - 1) : chartW;

  // X labels
  ctx.fillStyle = muted;
  ctx.font      = font(9);
  ctx.textAlign = 'center';
  var MO_SHORT  = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  pts.forEach(function(pt, i) {
    if (i % labelEvery !== 0 && i !== n - 1) return;
    var x  = pad.left + i * slotW;
    var pp = pt.date.split('-');
    ctx.fillText(pp[2] + ' ' + MO_SHORT[parseInt(pp[1], 10) - 1], x, pad.top + chartH + 24);
  });

  // Build point array
  var points = pts.map(function(pt, i) {
    return { x: pad.left + i * slotW, y: pad.top + chartH - (pt.guests / max) * chartH };
  });

  // Gradient area fill
  ctx.beginPath();
  ctx.moveTo(points[0].x, pad.top + chartH);
  points.forEach(function(pt) { ctx.lineTo(pt.x, pt.y); });
  ctx.lineTo(points[n - 1].x, pad.top + chartH);
  ctx.closePath();
  var grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + chartH);
  grad.addColorStop(0, hexToRgba(color, 0.18));
  grad.addColorStop(1, hexToRgba(color, 0.01));
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth   = 2;
  ctx.lineJoin    = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur  = shadow;
  points.forEach(function(pt, i) { i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y); });
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Dots (only when not too many points)
  var dotR = n > 20 ? 2 : 3;
  points.forEach(function(pt, i) {
    if (vals[i] === 0) return;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
    ctx.fillStyle   = color;
    ctx.shadowColor = color;
    ctx.shadowBlur  = shadow > 0 ? 8 : 0;
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  // Value labels above dots (only for short ranges)
  if (n <= 10) {
    ctx.fillStyle = color;
    ctx.font      = font(9);
    ctx.textAlign = 'center';
    points.forEach(function(pt, i) {
      if (vals[i] === 0) return;
      ctx.fillText(vals[i], pt.x, pt.y - 8);
    });
  }
}

// ============================================================
// APPLY FILTER
// ============================================================
function woApplyFilter() {
  var startEl = document.getElementById('wo-start');
  var endEl   = document.getElementById('wo-end');
  if (!startEl || !endEl) return;

  var s = startEl.value;
  var e = endEl.value;
  if (!s || !e) return;

  // Guard: end cannot be before start
  if (e < s) {
    e = s;
    endEl.value = e;
  }

  woStart = s;
  woEnd   = e;
  renderWo();
}

// ============================================================
// RENDER ALL
// ============================================================
function renderWo() {
  var data = getWoData(woStart, woEnd);
  renderPeriodBadge();
  renderWoKPIs(data);
  renderArrivalsTable(data);
  renderDeparturesTable(data);
  renderInHouseTable(data);
  renderOutstandingTable(data);
  requestAnimationFrame(function() { renderOccupancyChart(data); });
}

// ============================================================
// INIT — called by app.js after data is fetched
// ============================================================
var _woInitDone = false;

function initPage() {
  // forceSyncData() calls initPage() again after every sync.
  // Guard ensures event listeners and date defaults are set only once.
  if (!_woInitDone) {
    _woInitDone = true;
    var today = woToday();
    woStart   = today;
    woEnd     = woAddDays(today, 7);

    var startEl = document.getElementById('wo-start');
    var endEl   = document.getElementById('wo-end');
    if (startEl) startEl.value = woStart;
    if (endEl)   endEl.value   = woEnd;

    document.getElementById('wo-apply')?.addEventListener('click', woApplyFilter);

    [startEl, endEl].forEach(function(el) {
      if (!el) return;
      el.addEventListener('keydown', function(e) { if (e.key === 'Enter') woApplyFilter(); });
    });

    var _rt;
    window.addEventListener('resize', function() {
      clearTimeout(_rt);
      _rt = setTimeout(function() {
        renderOccupancyChart(getWoData(woStart, woEnd));
      }, 200);
    });
  }

  renderWo();
}
