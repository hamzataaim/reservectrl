/* ============================================================
   RESERVECTRL — Marketing Analytics Module
   ============================================================ */

var mktYear = new Date().getFullYear();

var MKT_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var MKT_FULL  = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];

// Returns theme-appropriate canvas color palette.
// Falls back to retro colors if getChartPalette (app.js) is not loaded yet.
function getMC() {
  var p = (typeof getChartPalette === 'function') ? getChartPalette() : null;
  if (p) return {
    cyan:   p.line,    blue:   p.blue,
    green:  p.success, yellow: p.warning,
    red:    p.danger,  purple: p.purple,
    muted:  p.muted,   grid:   p.grid,
    text:   p.text,    barTrack: p.barTrack,
    shadow: p.shadow,  font:   p.font,
  };
  var f = function(px) { return px + 'px "Share Tech Mono", monospace'; };
  return {
    cyan: '#7DF9FF', blue: '#4CC9F0', green: '#00FF88', yellow: '#FFB703',
    red: '#FF4D6D', purple: '#a855f7', muted: '#94A3B8',
    grid: 'rgba(125,249,255,0.07)', text: '#E5F4FF',
    barTrack: 'rgba(125,249,255,0.04)', shadow: 10, font: f,
  };
}

// ============================================================
// HELPERS
// ============================================================
function mktEsc(s) {
  return String(s || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function hexToRgba(hex, a) {
  var r = parseInt(hex.slice(1,3), 16);
  var g = parseInt(hex.slice(3,5), 16);
  var b = parseInt(hex.slice(5,7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

function normPkg(raw) {
  var s = String(raw || '').trim().toLowerCase().replace(/_/g, ' ');
  if (!s) return 'Unknown';
  if (s.indexOf('yoga') !== -1) return 'Surf & Yoga';
  if (s.indexOf('surf') !== -1 && s.indexOf('lesson') !== -1) return 'Surf Lessons';
  if (s === 'surf') return 'Surf';
  // Title-case anything else
  return s.replace(/\b\w/g, function(c) { return c.toUpperCase(); });
}

function normCountry(raw) {
  var s = String(raw || '').trim();
  if (!s) return 'Other';
  var u = s.toUpperCase();
  var map = {
    SP:'Spain', ES:'Spain', OT:'Other', OTHER:'Other',
    DE:'Germany', FR:'France', GB:'UK', UK:'UK',
    NL:'Netherlands', BE:'Belgium', IT:'Italy', PT:'Portugal',
    MA:'Morocco', MO:'Morocco', US:'USA', CH:'Switzerland',
    AT:'Austria', SE:'Sweden', NO:'Norway', DK:'Denmark', PL:'Poland',
  };
  if (map[u]) return map[u];
  if (s.length > 2) return s;
  return s;
}

// ============================================================
// DATA COMPUTATION
// ============================================================
function getMktData(year) {
  var all = loadFromLocalStorage().filter(function(r) {
    return r.status !== 'cancelled' && r.guestName;
  });
  var ads = loadAdsFromStorage();

  // All-time KPIs
  var totalRevenue   = all.reduce(function(s,r){ return s + (Number(r.price)  || 0); }, 0);
  var totalGuests    = all.reduce(function(s,r){ return s + (Number(r.guests) || 0); }, 0);
  var totalSpend     = ads.reduce(function(s,a){ return s + a.amount; }, 0);
  var totalCampaigns = ads.length;
  var costPerGuest   = totalGuests > 0 ? totalSpend / totalGuests : 0;
  var roas           = totalSpend  > 0 ? totalRevenue / totalSpend : 0;

  // Monthly breakdown for selected year
  var yStr = String(year);
  var monthly = MKT_SHORT.map(function(short, i) {
    var mStr = String(i + 1).padStart(2, '0');
    var pfx  = yStr + '-' + mStr;
    var res  = all.filter(function(r){ return r.checkIn && r.checkIn.startsWith(pfx); });
    var adM  = ads.filter(function(a){ return a.date  && a.date.startsWith(pfx); });
    var guests  = res.reduce(function(s,r){ return s + (Number(r.guests) || 0); }, 0);
    var revenue = res.reduce(function(s,r){ return s + (Number(r.price)  || 0); }, 0);
    var adSpend = adM.reduce(function(s,a){ return s + a.amount; }, 0);
    var cpg     = guests  > 0 ? adSpend / guests  : 0;
    var roasM   = adSpend > 0 ? revenue / adSpend : 0;
    return { name: MKT_FULL[i], short: short, guests: guests, revenue: revenue, adSpend: adSpend, cpg: cpg, roas: roasM };
  });

  // Country breakdown (all-time)
  var cMap = {};
  all.forEach(function(r) {
    var c = normCountry(r.country);
    if (!cMap[c]) cMap[c] = { bookings:0, guests:0, revenue:0 };
    cMap[c].bookings++;
    cMap[c].guests  += Number(r.guests) || 0;
    cMap[c].revenue += Number(r.price)  || 0;
  });
  var countries = Object.keys(cMap).map(function(n) {
    return { name:n, bookings:cMap[n].bookings, guests:cMap[n].guests, revenue:cMap[n].revenue };
  }).sort(function(a,b){ return b.guests - a.guests; });

  // Package breakdown (all-time)
  var pMap = {};
  all.forEach(function(r) {
    var p = normPkg(r.package);
    if (!pMap[p]) pMap[p] = { bookings:0, guests:0, revenue:0 };
    pMap[p].bookings++;
    pMap[p].guests  += Number(r.guests) || 0;
    pMap[p].revenue += Number(r.price)  || 0;
  });
  var packages = Object.keys(pMap).map(function(n) {
    return { name:n, bookings:pMap[n].bookings, guests:pMap[n].guests, revenue:pMap[n].revenue };
  }).sort(function(a,b){ return b.revenue - a.revenue; });

  // Top 5 countries by revenue
  var top5 = Object.keys(cMap).map(function(n) {
    return { name:n, bookings:cMap[n].bookings, guests:cMap[n].guests, revenue:cMap[n].revenue };
  }).sort(function(a,b){ return b.revenue - a.revenue; }).slice(0, 5);

  return { totalRevenue, totalGuests, totalSpend, totalCampaigns, costPerGuest, roas, monthly, countries, packages, top5 };
}

// ============================================================
// CHART UTILITIES
// ============================================================

function getCanvasSize(canvas) {
  var dpr = window.devicePixelRatio || 1;
  var parent = canvas.parentElement;
  var W = parent ? Math.max(parent.clientWidth - 0, 200) : 400;
  var H = parseInt(canvas.getAttribute('data-height') || '220', 10);
  return { dpr: dpr, W: W, H: H };
}

function initCanvas(canvas, W, H, dpr) {
  canvas.width        = Math.round(W * dpr);
  canvas.height       = Math.round(H * dpr);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  var ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  return ctx;
}

function drawGridLines(ctx, pad, chartW, chartH, max, currency, mc) {
  var steps = 4;
  ctx.font = mc.font(9);
  for (var i = 0; i <= steps; i++) {
    var y = pad.top + chartH * (1 - i / steps);
    ctx.beginPath();
    ctx.strokeStyle = mc.grid;
    ctx.lineWidth = 1;
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    if (max === 0) continue;
    var val = max * i / steps;
    var lbl;
    if (currency) {
      lbl = '€' + (val >= 1000 ? (val / 1000).toFixed(1) + 'k' : Math.round(val));
    } else {
      lbl = val >= 1000 ? (val / 1000).toFixed(1) + 'k' : Math.round(val).toString();
    }
    ctx.fillStyle   = mc.muted;
    ctx.textAlign   = 'right';
    ctx.fillText(lbl, pad.left - 5, y + 3);
  }
}

function noDataText(ctx, W, H, msg, mc) {
  ctx.fillStyle = mc ? mc.muted : '#94A3B8';
  ctx.font      = mc ? mc.font(10) : '10px "Share Tech Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(msg || 'No data for this year', W / 2, H / 2);
}

// ── Vertical bar chart ────────────────────────────────────────
function drawBarV(canvasId, labels, values, color, currency) {
  var canvas = document.getElementById(canvasId);
  if (!canvas) return;
  var mc  = getMC();
  var sz  = getCanvasSize(canvas);
  var pad = { top:22, right:15, bottom:36, left: currency ? 58 : 40 };
  var ctx = initCanvas(canvas, sz.W, sz.H, sz.dpr);
  var chartW = sz.W - pad.left - pad.right;
  var chartH = sz.H - pad.top - pad.bottom;
  var max    = Math.max.apply(null, values.concat([0]));

  ctx.clearRect(0, 0, sz.W, sz.H);
  drawGridLines(ctx, pad, chartW, chartH, max, currency, mc);

  if (max === 0) { noDataText(ctx, sz.W, sz.H, null, mc); return; }

  var n     = values.length;
  var slotW = chartW / n;
  var barW  = Math.max(3, Math.floor(slotW * 0.55));

  values.forEach(function(val, i) {
    var x    = pad.left + i * slotW + (slotW - barW) / 2;
    var barH = val > 0 ? Math.max(2, chartH * (val / max)) : 0;
    var y    = pad.top + chartH - barH;

    if (barH > 0) {
      ctx.fillStyle   = hexToRgba(color, 0.65);
      ctx.shadowColor = color;
      ctx.shadowBlur  = mc.shadow;
      ctx.fillRect(x, y, barW, barH);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, barW, 2);
      ctx.shadowBlur = 0;
    }

    ctx.fillStyle = mc.muted;
    ctx.font      = mc.font(9);
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], x + barW / 2, pad.top + chartH + 22);
  });
}

// ── Horizontal bar chart (countries / packages) ───────────────
function drawHBar(canvasId, labels, values, color, currency) {
  var canvas = document.getElementById(canvasId);
  if (!canvas) return;
  var mc    = getMC();
  var dpr   = window.devicePixelRatio || 1;
  var parent = canvas.parentElement;
  var W     = parent ? Math.max(parent.clientWidth, 200) : 400;
  var barH  = 26;
  var gap   = 7;
  var padL  = 100, padR = 70, padT = 10, padB = 10;
  var H     = padT + values.length * (barH + gap) + padB;

  canvas.width        = Math.round(W * dpr);
  canvas.height       = Math.round(H * dpr);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  var ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  var max    = Math.max.apply(null, values.concat([0]));
  var chartW = W - padL - padR;

  if (max === 0) { noDataText(ctx, W, H, null, mc); return; }

  values.forEach(function(val, i) {
    var y  = padT + i * (barH + gap);
    var bW = chartW * (val / max);

    // Label
    ctx.fillStyle = mc.muted;
    ctx.font      = mc.font(10);
    ctx.textAlign = 'right';
    ctx.fillText(String(labels[i]).slice(0, 13), padL - 8, y + barH / 2 + 3);

    // Track
    ctx.fillStyle = mc.barTrack;
    ctx.fillRect(padL, y, chartW, barH);

    // Bar
    ctx.shadowColor = color;
    ctx.shadowBlur  = mc.shadow > 0 ? 7 : 0;
    ctx.fillStyle   = hexToRgba(color, 0.7);
    ctx.fillRect(padL, y, bW, barH);
    if (bW >= 3) {
      ctx.fillStyle = color;
      ctx.fillRect(padL + bW - 2, y, 2, barH);
    }
    ctx.shadowBlur = 0;

    // Value label
    var valLbl = currency
      ? '€' + Math.round(val).toLocaleString()
      : Math.round(val).toLocaleString();
    ctx.fillStyle   = mc.text;
    ctx.font        = mc.font(9);
    ctx.textAlign   = 'left';
    ctx.fillText(valLbl, padL + bW + 6, y + barH / 2 + 3);
  });
}

// ── Line chart (single or dual dataset) ───────────────────────
function drawLine(canvasId, labels, datasets, currency) {
  var canvas = document.getElementById(canvasId);
  if (!canvas) return;
  var mc  = getMC();
  var sz  = getCanvasSize(canvas);
  var pad = { top:28, right:20, bottom:36, left: currency ? 58 : 40 };
  var ctx = initCanvas(canvas, sz.W, sz.H, sz.dpr);
  var chartW = sz.W - pad.left - pad.right;
  var chartH = sz.H - pad.top - pad.bottom;

  var allVals = [];
  datasets.forEach(function(ds) { allVals = allVals.concat(ds.values); });
  var max = Math.max.apply(null, allVals.concat([0]));

  ctx.clearRect(0, 0, sz.W, sz.H);
  drawGridLines(ctx, pad, chartW, chartH, max, currency, mc);

  if (max === 0) { noDataText(ctx, sz.W, sz.H, null, mc); return; }

  var n     = labels.length;
  var slotW = n > 1 ? chartW / (n - 1) : chartW;

  // X labels
  ctx.fillStyle = mc.muted;
  ctx.font      = mc.font(9);
  ctx.textAlign = 'center';
  labels.forEach(function(lbl, i) {
    ctx.fillText(lbl, pad.left + i * slotW, pad.top + chartH + 22);
  });

  // Legend for multi-dataset
  if (datasets.length > 1) {
    var lx = pad.left;
    datasets.forEach(function(ds) {
      ctx.fillStyle   = ds.color;
      ctx.shadowColor = ds.color;
      ctx.shadowBlur  = mc.shadow > 0 ? 4 : 0;
      ctx.fillRect(lx, 10, 18, 3);
      ctx.shadowBlur = 0;
      ctx.fillStyle  = mc.muted;
      ctx.font       = mc.font(9);
      ctx.textAlign  = 'left';
      ctx.fillText(ds.label, lx + 22, 15);
      lx += 22 + ctx.measureText(ds.label).width + 24;
    });
  }

  // Each dataset
  datasets.forEach(function(ds) {
    var pts = ds.values.map(function(v, i) {
      return {
        x: pad.left + i * slotW,
        y: pad.top + chartH - (v / max) * chartH,
      };
    });

    // Gradient fill below line
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pad.top + chartH);
    pts.forEach(function(p) { ctx.lineTo(p.x, p.y); });
    ctx.lineTo(pts[pts.length - 1].x, pad.top + chartH);
    ctx.closePath();
    var grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + chartH);
    grad.addColorStop(0, hexToRgba(ds.color, 0.14));
    grad.addColorStop(1, hexToRgba(ds.color, 0.01));
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.strokeStyle = ds.color;
    ctx.lineWidth   = 2;
    ctx.lineJoin    = 'round';
    ctx.shadowColor = ds.color;
    ctx.shadowBlur  = mc.shadow;
    pts.forEach(function(p, i) { i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); });
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Dots on non-zero data points
    pts.forEach(function(p, i) {
      if (ds.values[i] === 0) return;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fillStyle   = ds.color;
      ctx.shadowColor = ds.color;
      ctx.shadowBlur  = mc.shadow;
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  });
}

// ============================================================
// RENDER FUNCTIONS
// ============================================================

function renderKPIs(data) {
  var el = function(id) { return document.getElementById(id); };

  if (el('kpi-adspend'))       animateCounter(el('kpi-adspend'), data.totalSpend, 1200);
  if (el('kpi-campaigns-sub')) el('kpi-campaigns-sub').textContent =
    data.totalCampaigns + ' entr' + (data.totalCampaigns !== 1 ? 'ies' : 'y');
  if (el('kpi-revenue'))       animateCounter(el('kpi-revenue'), data.totalRevenue, 1400);

  var cpgEl = el('kpi-cpg');
  if (cpgEl) {
    animateCounter(cpgEl, data.costPerGuest, 1000);
    setTimeout(function() { if (cpgEl) cpgEl.textContent = data.costPerGuest.toFixed(2); }, 1050);
  }

  if (el('kpi-roas')) {
    el('kpi-roas').textContent = data.roas > 0 ? data.roas.toFixed(1) + 'x' : '—';
  }
}

function renderCountry(data) {
  var meta = document.getElementById('country-chart-meta');
  if (meta) meta.textContent = data.countries.length + ' countr' + (data.countries.length !== 1 ? 'ies' : 'y');

  // Horizontal bar chart — top 8 by guests
  var topN   = data.countries.slice(0, 8);
  var labels = topN.map(function(c) { return c.name; });
  var values = topN.map(function(c) { return c.guests; });
  drawHBar('chart-country', labels, values, getMC().cyan, false);

  // Table
  var tbody = document.getElementById('country-tbody');
  if (!tbody) return;
  if (!data.countries.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="mkt-empty">No reservation data available.</td></tr>';
    return;
  }
  tbody.innerHTML = data.countries.map(function(c) {
    return '<tr>'
      + '<td style="color:var(--text-primary)">' + mktEsc(c.name) + '</td>'
      + '<td>' + c.bookings + '</td>'
      + '<td>' + c.guests + '</td>'
      + '<td style="color:var(--success)">' + fmtCurrency(c.revenue) + '</td>'
      + '</tr>';
  }).join('');
}

function renderPkgList(containerId, packages, key, currency) {
  var el = document.getElementById(containerId);
  if (!el) return;
  if (!packages.length) {
    el.innerHTML = '<div class="mkt-empty">No data available.</div>';
    return;
  }
  var maxVal = Math.max.apply(null, packages.map(function(p) { return p[key]; })) || 1;
  var mc_    = getMC();
  var colors = [mc_.cyan, mc_.green, mc_.yellow, mc_.blue, mc_.purple, mc_.red];

  el.innerHTML = packages.map(function(p, i) {
    var val    = p[key];
    var pct    = (val / maxVal * 100).toFixed(1);
    var color  = colors[i % colors.length];
    var valStr = currency ? fmtCurrency(val) : val.toLocaleString();
    return '<div class="pkg-list-item">'
      + '<div class="pkg-list-name" title="' + mktEsc(p.name) + '">' + mktEsc(p.name) + '</div>'
      + '<div class="pkg-list-bar-wrap">'
      +   '<div class="pkg-list-bar" style="width:' + pct + '%;background:' + color + ';box-shadow:0 0 6px ' + color + '"></div>'
      + '</div>'
      + '<div class="pkg-list-val">' + valStr + '</div>'
      + '</div>';
  }).join('');
}

function renderMonthlyTable(data) {
  var tbody = document.getElementById('mkt-monthly-tbody');
  if (!tbody) return;

  var today = new Date();
  var isCY  = today.getFullYear() === mktYear;
  var curM  = today.getMonth();

  var totGuests = 0, totRevenue = 0, totSpend = 0;
  data.monthly.forEach(function(m) { totGuests += m.guests; totRevenue += m.revenue; totSpend += m.adSpend; });
  var totCPG  = totGuests > 0 ? totSpend / totGuests   : 0;
  var totROAS = totSpend  > 0 ? totRevenue / totSpend  : 0;

  var rows = data.monthly.map(function(m, i) {
    var isEmpty   = m.guests === 0 && m.revenue === 0 && m.adSpend === 0;
    var isCurrent = isCY && i === curM;
    var rowCls    = isCurrent ? 'mkt-row-current' : isEmpty ? 'mkt-row-empty' : '';
    var mnCls     = 'mkt-cell-month' + (isCurrent ? ' mkt-cell-now' : '');
    var roasColor = m.roas > 1 ? 'var(--success)' : m.roas > 0 ? 'var(--warning)' : 'var(--text-muted)';

    return '<tr class="' + rowCls + '">'
      + '<td class="' + mnCls + '">' + m.name + '</td>'
      + '<td style="color:var(--danger)">'  + (m.adSpend > 0 ? fmtCurrency(m.adSpend)  : '—') + '</td>'
      + '<td>'                               + (m.guests  > 0 ? m.guests                : '—') + '</td>'
      + '<td style="color:var(--success)">' + (m.revenue > 0 ? fmtCurrency(m.revenue)  : '—') + '</td>'
      + '<td style="color:var(--warning)">' + (m.cpg     > 0 ? fmtCurrency(m.cpg)      : '—') + '</td>'
      + '<td style="color:' + roasColor + '">' + (m.roas > 0 ? m.roas.toFixed(1) + 'x' : '—') + '</td>'
      + '</tr>';
  });

  rows.push('<tr class="mkt-row-total">'
    + '<td>TOTAL ' + mktYear + '</td>'
    + '<td>' + (totSpend   > 0 ? fmtCurrency(totSpend)   : '—') + '</td>'
    + '<td>' + (totGuests  > 0 ? totGuests                : '—') + '</td>'
    + '<td>' + (totRevenue > 0 ? fmtCurrency(totRevenue) : '—') + '</td>'
    + '<td>' + (totCPG     > 0 ? fmtCurrency(totCPG)     : '—') + '</td>'
    + '<td>' + (totROAS    > 0 ? totROAS.toFixed(1) + 'x' : '—') + '</td>'
    + '</tr>');

  tbody.innerHTML = rows.join('');
}

function renderTop5(data) {
  var el = document.getElementById('top5-list');
  if (!el) return;
  if (!data.top5.length) {
    el.innerHTML = '<div class="mkt-empty">No reservation data available.</div>';
    return;
  }
  var rankCls = ['gold', 'silver', 'bronze', '', ''];
  el.innerHTML = data.top5.map(function(c, i) {
    return '<div class="top5-item">'
      + '<div class="top5-rank ' + (rankCls[i] || '') + '">' + (i + 1) + '</div>'
      + '<div class="top5-name">' + mktEsc(c.name) + '</div>'
      + '<div class="top5-stats">'
      +   '<div class="top5-stat">'
      +     '<div class="top5-stat-val" style="color:var(--success)">' + fmtCurrency(c.revenue) + '</div>'
      +     '<div class="top5-stat-lbl">Revenue</div>'
      +   '</div>'
      +   '<div class="top5-stat">'
      +     '<div class="top5-stat-val">' + c.guests + '</div>'
      +     '<div class="top5-stat-lbl">Guests</div>'
      +   '</div>'
      +   '<div class="top5-stat">'
      +     '<div class="top5-stat-val">' + c.bookings + '</div>'
      +     '<div class="top5-stat-lbl">Bookings</div>'
      +   '</div>'
      + '</div>'
      + '</div>';
  }).join('');
}

function renderCharts(data) {
  var labels   = MKT_SHORT;
  var revenues = data.monthly.map(function(m) { return m.revenue; });
  var guests   = data.monthly.map(function(m) { return m.guests;  });
  var spends   = data.monthly.map(function(m) { return m.adSpend; });

  var mc = getMC();
  drawLine('chart-revenue-month', labels, [
    { label: 'Revenue', values: revenues, color: mc.green },
  ], true);

  drawBarV('chart-guests-month', labels, guests, mc.cyan, false);

  drawLine('chart-spend-vs-revenue', labels, [
    { label: 'Revenue',  values: revenues, color: mc.green },
    { label: 'Ad Spend', values: spends,   color: mc.red   },
  ], true);
}

// ============================================================
// RENDER ALL
// ============================================================
function renderMarketingPage() {
  var el = function(id) { return document.getElementById(id); };
  ['mkt-year-label','mkt-year-table-label','mkt-year-charts-label'].forEach(function(id) {
    if (el(id)) el(id).textContent = mktYear;
  });

  var data = getMktData(mktYear);

  renderKPIs(data);
  renderTop5(data);
  renderMonthlyTable(data);
  renderPkgList('pkg-bookings-list', data.packages, 'bookings', false);
  renderPkgList('pkg-guests-list',   data.packages, 'guests',   false);
  renderPkgList('pkg-revenue-list',  data.packages, 'revenue',  true);

  // Charts need a frame to let the DOM paint panel widths first
  requestAnimationFrame(function() {
    renderCountry(data);
    renderCharts(data);
  });
}

// ============================================================
// INIT — called by app.js after data is fetched
// ============================================================
var _mktInitDone = false;

function initPage() {
  // forceSyncData() calls initPage() again after every sync.
  // Guard ensures event listeners are added only once.
  if (!_mktInitDone) {
    _mktInitDone = true;
    mktYear = new Date().getFullYear();

    document.getElementById('mkt-prev-year')?.addEventListener('click', function() {
      mktYear--;
      renderMarketingPage();
    });
    document.getElementById('mkt-next-year')?.addEventListener('click', function() {
      mktYear++;
      renderMarketingPage();
    });

    var _resizeTimer;
    window.addEventListener('resize', function() {
      clearTimeout(_resizeTimer);
      _resizeTimer = setTimeout(function() {
        var data = getMktData(mktYear);
        renderCountry(data);
        renderCharts(data);
      }, 200);
    });
  }

  renderMarketingPage();
}
