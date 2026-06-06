/* ============================================================
   RESERVECTRL — Guest Flow
   One chart: total ACTIVE guests in house per day, today forward.
   Rule per date: check_in <= date && check_out > date  (checkout excluded)
   Counts the `guests` column, not bookings. Live data, recalced each load.
   All date math is LOCAL (no UTC shifting).
   ============================================================ */

var GF_CAPACITY = 23;          // total beds
var GF_points   = [];          // [{x,y,date,guests}] in CSS px (for hover)
var GF_layout   = null;        // cached padding/scale for hover math

function gfHexRgba(hex, a) {
  var r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return 'rgba('+r+','+g+','+b+','+a+')';
}

// ── Local date helpers (never use toISOString → avoids UTC shift) ──
function gfToday() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function gfFromISO(ds) {                     // 'YYYY-MM-DD' → local Date at midnight
  var p = ds.split('-');
  return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
}
function gfToISO(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function gfAddDays(ds, n) {
  var d = gfFromISO(ds); d.setDate(d.getDate() + n); return gfToISO(d);
}
function gfDayDiff(a, b) {
  return Math.round((gfFromISO(b) - gfFromISO(a)) / 864e5);
}
var GF_DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
var GF_MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function gfLabelShort(ds) { var d = gfFromISO(ds); return d.getDate() + ' ' + GF_MON[d.getMonth()]; }
function gfLabelFull(ds)  { var d = gfFromISO(ds); return GF_DOW[d.getDay()] + ' ' + String(d.getDate()).padStart(2,'0') + ' ' + GF_MON[d.getMonth()] + ' ' + d.getFullYear(); }

// ── Build the daily series ───────────────────────────────────
function gfBuildSeries() {
  var today = gfToday();

  // current + upcoming, non-cancelled, with valid dates
  var res = loadFromLocalStorage().filter(function(r) {
    return r.status !== 'cancelled' && r.checkIn && r.checkOut && r.checkOut > today;
  });

  if (!res.length) return { dates: [], values: [], today: today };

  // latest checkout among them = end of range
  var end = res.reduce(function(m, r) { return r.checkOut > m ? r.checkOut : m; }, res[0].checkOut);

  var dates = [], values = [];
  var span = gfDayDiff(today, end);             // inclusive of end day
  for (var i = 0; i <= span; i++) {
    var date = gfAddDays(today, i);
    var total = 0;
    for (var j = 0; j < res.length; j++) {
      var r = res[j];
      if (r.checkIn <= date && r.checkOut > date) total += (Number(r.guests) || 0);  // checkout excluded
    }
    dates.push(date);
    values.push(total);
  }
  return { dates: dates, values: values, today: today };
}

// ── Canvas setup (DPI aware, CSS-pixel drawing space) ────────
function gfSetup(h) {
  var el = document.getElementById('gf-canvas');
  if (!el) return null;
  var dpr  = window.devicePixelRatio || 1;
  var cssW = Math.max(el.offsetWidth || 600, 200);
  var cssH = h || 460;
  el.width  = Math.round(cssW * dpr);
  el.height = Math.round(cssH * dpr);
  el.style.height = cssH + 'px';
  var ctx = el.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx: ctx, W: cssW, H: cssH };
}

// ── Render the chart ─────────────────────────────────────────
function gfRender() {
  var data = gfBuildSeries();
  var wrap = document.getElementById('gf-chart-wrap');

  // Empty state
  if (!data.dates.length) {
    if (wrap) {
      var cv = document.getElementById('gf-canvas');
      if (cv) cv.style.display = 'none';
      if (!document.getElementById('gf-empty')) {
        var e = document.createElement('div');
        e.id = 'gf-empty'; e.className = 'gf-empty';
        e.innerHTML = '<div class="icon">📭</div>No current or upcoming guests to forecast.';
        wrap.appendChild(e);
      }
    }
    return;
  }
  var ex = document.getElementById('gf-empty'); if (ex) ex.remove();
  var cvShow = document.getElementById('gf-canvas'); if (cvShow) cvShow.style.display = 'block';

  var p      = (typeof getChartPalette === 'function') ? getChartPalette() : null;
  var lineCl = p ? p.line    : '#7DF9FF';
  var grid   = p ? p.grid    : 'rgba(125,249,255,0.07)';
  var text   = p ? p.text    : 'rgba(186,206,228,0.85)';
  var muted  = p ? p.muted   : '#94A3B8';
  var danger = p ? p.danger  : '#FF4D6D';
  var warn   = p ? p.warning : '#F59E0B';
  var suc    = p ? p.success : '#00FF88';
  var aTop   = p ? p.areaTop : 'rgba(125,249,255,0.18)';
  var aBot   = p ? p.areaBot : 'rgba(125,249,255,0)';
  var shadow = p ? p.shadow  : 10;
  var font   = p ? p.font    : function(px) { return px + 'px "Share Tech Mono", monospace'; };

  var c = gfSetup(window.innerWidth < 600 ? 260 : 460);
  if (!c) return;
  var ctx = c.ctx, W = c.W, H = c.H;
  var pl = 52, pr = 22, pt = 28, pb = 54;
  var cW = W - pl - pr, cH = H - pt - pb;

  var values = data.values, dates = data.dates, n = dates.length;
  // ── Target line value: 40 packages/month ──
  // targetGuestsPerDay = (40 × averageStayLength) ÷ 30,  averageStayLength = avg(nights)
  var nightsRes = loadFromLocalStorage().filter(function (r) {
    return r.status !== 'cancelled' && Number(r.nights) > 0;
  });
  var avgNights = nightsRes.length
    ? nightsRes.reduce(function (s, r) { return s + Number(r.nights); }, 0) / nightsRes.length
    : 0;
  var targetPerDay = (40 * avgNights) / 30;

  // ── Fixed Y scale 0 → 27 (no auto-scaling) ──
  // 27 keeps the 23-bed capacity line visible below the top.
  var yMax = 27;
  var Y_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24, 27];

  function xp(i) { return pl + (n > 1 ? (i / (n - 1)) * cW : cW / 2); }
  // clamp so a freak day above 27 sits on the top edge instead of in the padding
  function yp(v) { var y = pt + cH - (v / yMax) * cH; return y < pt ? pt : y; }

  ctx.clearRect(0, 0, W, H);

  // ── horizontal grid + y labels (fixed ticks) ──
  ctx.font = font(10);
  Y_TICKS.forEach(function (v) {
    var gy = yp(v);
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(pl, gy); ctx.lineTo(W - pr, gy); ctx.stroke();
    ctx.fillStyle = text;
    ctx.textAlign = 'right';
    ctx.fillText(v, pl - 7, gy + 3.5);
  });

  // ── x labels (sampled) ──
  ctx.fillStyle = muted; ctx.textAlign = 'center';
  var step = Math.max(1, Math.ceil(n / 11));
  for (var i = 0; i < n; i++) {
    if (i % step === 0 || i === n - 1) ctx.fillText(gfLabelShort(dates[i]), xp(i), H - 18);
  }
  // axis caption
  ctx.fillStyle = muted; ctx.font = font(9);
  ctx.fillText('from ' + gfLabelShort(dates[0]) + ' → ' + gfLabelShort(dates[n - 1]), W / 2, H - 4);

  // ── capacity reference line (23 beds) ──
  var capY = yp(GF_CAPACITY);
  ctx.strokeStyle = gfHexRgba(danger, 0.65);
  ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(pl, capY); ctx.lineTo(W - pr, capY); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = gfHexRgba(danger, 0.9); ctx.font = font(10);
  ctx.textAlign = 'right';
  ctx.fillText('MAX CAPACITY · 23 BEDS', W - pr, capY - 6);

  // ── average guests/day — NEXT 90 DAYS ONLY ──
  // avg = sum(daily totals within today..today+90) ÷ 90
  // Days beyond the chart's data but inside the window count as 0 (divisor stays 90).
  var WINDOW = 90;
  var sum90 = 0;
  for (var w = 0; w < values.length && w < WINDOW; w++) sum90 += values[w];
  var avg = sum90 / WINDOW;
  var avgY = yp(avg);
  ctx.strokeStyle = gfHexRgba(warn, 0.7);
  ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(pl, avgY); ctx.lineTo(W - pr, avgY); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = gfHexRgba(warn, 0.95); ctx.font = font(10);
  ctx.textAlign = 'right';
  // flip label below the line if it would collide with the capacity label
  var avgLabelY = Math.abs(avgY - capY) < 16 ? avgY + 13 : avgY - 6;
  ctx.fillText('AVG NEXT 90 DAYS · ' + avg.toFixed(1) + ' GUESTS/DAY', W - pr, avgLabelY);

  // ── target line: 40 packages/month (green) ──
  var tgtY = yp(targetPerDay);
  ctx.strokeStyle = gfHexRgba(suc, 0.6);
  ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(pl, tgtY); ctx.lineTo(W - pr, tgtY); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = gfHexRgba(suc, 0.92); ctx.font = font(10);
  ctx.textAlign = 'right';
  // nudge label clear of the avg / capacity labels if close
  var tgtLabelY = tgtY - 6;
  if (Math.abs(tgtY - avgY) < 16 || Math.abs(tgtY - capY) < 16) tgtLabelY = tgtY + 13;
  ctx.fillText('TARGET · 40 PACKAGES/MO · ' + targetPerDay.toFixed(1) + ' GUESTS/DAY', W - pr, tgtLabelY);

  // ── area fill under the line ──
  var grad = ctx.createLinearGradient(0, pt, 0, pt + cH);
  grad.addColorStop(0, aTop);
  grad.addColorStop(1, aBot);
  ctx.beginPath();
  ctx.moveTo(xp(0), yp(values[0]));
  for (var a = 1; a < n; a++) ctx.lineTo(xp(a), yp(values[a]));
  ctx.lineTo(xp(n - 1), pt + cH); ctx.lineTo(xp(0), pt + cH); ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();

  // ── the line ──
  ctx.beginPath();
  ctx.strokeStyle = lineCl; ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.shadowColor = lineCl; ctx.shadowBlur = shadow;
  ctx.moveTo(xp(0), yp(values[0]));
  for (var b = 1; b < n; b++) ctx.lineTo(xp(b), yp(values[b]));
  ctx.stroke();
  ctx.shadowBlur = 0;

  // ── dots + store hover points ──
  GF_points = [];
  for (var d = 0; d < n; d++) {
    var px = xp(d), py = yp(values[d]);
    GF_points.push({ x: px, y: py, date: dates[d], guests: values[d] });
    // dot color: danger if over capacity
    var over = values[d] > GF_CAPACITY;
    ctx.beginPath();
    ctx.arc(px, py, n > 90 ? 2 : 3, 0, 6.2832);
    ctx.fillStyle = over ? danger : lineCl;
    ctx.shadowColor = over ? danger : lineCl;
    ctx.shadowBlur = shadow > 0 ? 6 : 0;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  GF_layout = { pl: pl, pr: pr, pt: pt, top: pt, bottom: pt + cH, W: W, H: H };
}

// ── Hover tooltip ────────────────────────────────────────────
function gfBindHover() {
  var canvas  = document.getElementById('gf-canvas');
  var guide   = document.getElementById('gf-guide');
  var tooltip = document.getElementById('gf-tooltip');
  if (!canvas) return;

  function hide() {
    if (guide)   guide.style.opacity = '0';
    if (tooltip) tooltip.style.opacity = '0';
  }

  canvas.addEventListener('mousemove', function (e) {
    if (!GF_points.length || !GF_layout) return;
    var rect = canvas.getBoundingClientRect();
    var mx = e.clientX - rect.left;

    // nearest point by x
    var best = GF_points[0], bestD = Math.abs(mx - best.x);
    for (var i = 1; i < GF_points.length; i++) {
      var dd = Math.abs(mx - GF_points[i].x);
      if (dd < bestD) { bestD = dd; best = GF_points[i]; }
    }

    // vertical guide (full chart height)
    if (guide) {
      guide.style.left = best.x + 'px';
      guide.style.top = GF_layout.top + 'px';
      guide.style.height = (GF_layout.bottom - GF_layout.top) + 'px';
      guide.style.opacity = '1';
    }
    // tooltip
    if (tooltip) {
      document.getElementById('gf-tt-date').textContent = gfLabelFull(best.date);
      document.getElementById('gf-tt-val').textContent  = best.guests;
      tooltip.style.opacity = '1';
      var tw = tooltip.offsetWidth || 140;
      var left = best.x + 14;
      if (left + tw > GF_layout.W) left = best.x - tw - 14;   // flip near right edge
      tooltip.style.left = Math.max(left, 4) + 'px';
      tooltip.style.top  = Math.max(best.y - 18, 4) + 'px';
    }
  });

  canvas.addEventListener('mouseleave', hide);
}

// ── Init (called by app.js after boot) ───────────────────────
var _gfInitDone = false;

function initPage() {
  // forceSyncData() calls initPage() again after every sync.
  // Guard ensures hover binding and resize handler are added only once.
  if (!_gfInitDone) {
    _gfInitDone = true;
    gfBindHover();
    var t;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(gfRender, 150);
    });
  }
  gfRender();
}
