/* ============================================================
   RESERVECTRL — Core App Module
   Data layer · Shared UI · LocalStorage CRUD
   ============================================================ */

const STORAGE_KEY = 'reservectrl_v1_data';

// ============================================================
// SVG ICON LIBRARY
// ============================================================
const ICONS = {
  dashboard: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="2" width="7" height="7" rx="1"/>
    <rect x="11" y="2" width="7" height="7" rx="1"/>
    <rect x="2" y="11" width="7" height="7" rx="1"/>
    <rect x="11" y="11" width="7" height="7" rx="1"/>
  </svg>`,
  flow: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="2 13 6 8 10 11 14 5 18 9"/>
    <circle cx="6" cy="8" r="1.2" fill="currentColor"/><circle cx="10" cy="11" r="1.2" fill="currentColor"/><circle cx="14" cy="5" r="1.2" fill="currentColor"/>
    <line x1="2" y1="17" x2="18" y2="17"/>
  </svg>`,
  marketing: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="11" width="3.5" height="7" rx="0.5"/>
    <rect x="8.25" y="6" width="3.5" height="12" rx="0.5"/>
    <rect x="14.5" y="2" width="3.5" height="16" rx="0.5"/>
    <line x1="1" y1="18.5" x2="19" y2="18.5"/>
  </svg>`,
  ops: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="3" width="16" height="15" rx="1"/>
    <path d="M2 8h16M6 3V1M14 3V1"/>
    <path d="M6 12h2M10 12h2M14 12h2M6 15h2M10 15h2M14 15h2"/>
  </svg>`,
};

// Reservation data is fetched live from Google Sheets (see google-sheets.js).

// ============================================================
// LOCAL STORAGE OPERATIONS
// ============================================================
function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('[RESERVECTRL] Storage read error:', e);
    return [];
  }
}

function saveToLocalStorage(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.error('[RESERVECTRL] Storage write error:', e);
    return false;
  }
}


// ============================================================
// FORMAT UTILITIES
// ============================================================
// Parse YYYY-MM-DD directly — no Date object, no timezone drift.
// Returns "02 Jan 2026" format.
function fmtDate(dateStr) {
  if (!dateStr) return '—';
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(dateStr);
  const day   = m[3];                          // already zero-padded
  const month = MONTHS[parseInt(m[2], 10) - 1];
  const year  = m[1];
  return `${day} ${month} ${year}`;
}

// €1,800 — integer euros, thousands separator, no decimals.
function fmtCurrency(val) {
  const n = Math.round(Number(val) || 0);
  return '€' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function statusLabel(s) {
  const map = { 'confirmed':'Confirmed', 'pending':'Pending', 'checked-in':'Checked In', 'cancelled':'Cancelled' };
  return map[s] || s;
}

function badgeHTML(status) {
  const cls = status === 'checked-in' ? 'badge-checked-in' : `badge-${status}`;
  return `<span class="badge ${cls}">${statusLabel(status)}</span>`;
}

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================
function showToast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const icons = { success: '✓', error: '✕', info: '⚡', warning: '⚠' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type] || '●'}</span><span class="toast-msg">${msg}</span>`;
  container.appendChild(el);

  setTimeout(() => {
    el.classList.add('leaving');
    el.addEventListener('animationend', () => el.remove());
  }, 3000);
}

// ============================================================
// ANIMATED COUNTER
// ============================================================
function animateCounter(el, target, duration = 1400, prefix = '', suffix = '') {
  const start = performance.now();
  const isFloat = !Number.isInteger(target);

  function step(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    const value = eased * target;
    el.textContent = prefix + (isFloat ? value.toFixed(1) : Math.floor(value).toLocaleString()) + suffix;
    if (progress < 1) requestAnimationFrame(step);
    else el.textContent = prefix + (isFloat ? target.toFixed(1) : target.toLocaleString()) + suffix;
  }

  requestAnimationFrame(step);
}

// ============================================================
// CLOCK
// ============================================================
function updateClock() {
  const now = new Date();
  const dateEl = document.getElementById('header-date');
  const timeEl = document.getElementById('header-time');

  if (dateEl) dateEl.textContent = now.toLocaleDateString('en-US', {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
  }).toUpperCase();

  if (timeEl) timeEl.textContent = now.toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
}

// ============================================================
// THEME SYSTEM
// Two themes: 'scandi' (Scandinavian Executive — default)
//             'retro'  (Retro Control Room)
// The active theme is stored as data-theme on <html> via a
// FOUC-prevention inline script in each page's <head>, and
// persisted in localStorage so it survives page navigation.
// ============================================================
var THEME_KEY = 'reservectrl_theme_v1';

function getChartPalette() {
  var isScandi = (document.documentElement.getAttribute('data-theme') || 'scandi') === 'scandi';
  if (isScandi) return {
    line:     '#0EA5A4',
    success:  '#22C55E',
    warning:  '#F59E0B',
    danger:   '#EF4444',
    blue:     '#0891B2',
    purple:   '#8B5CF6',
    grid:     'rgba(226,232,240,0.8)',
    text:     '#334155',
    muted:    '#94A3B8',
    areaTop:  'rgba(14,165,164,0.1)',
    areaBot:  'rgba(14,165,164,0)',
    barTrack: 'rgba(14,165,164,0.06)',
    shadow:   0,
    font:     function(px) { return px + 'px "Inter", sans-serif'; },
  };
  return {
    line:     '#7DF9FF',
    success:  '#00FF88',
    warning:  '#FFB703',
    danger:   '#FF4D6D',
    blue:     '#4CC9F0',
    purple:   '#a855f7',
    grid:     'rgba(125,249,255,0.07)',
    text:     'rgba(186,206,228,0.85)',
    muted:    '#94A3B8',
    areaTop:  'rgba(125,249,255,0.18)',
    areaBot:  'rgba(125,249,255,0)',
    barTrack: 'rgba(125,249,255,0.04)',
    shadow:   10,
    font:     function(px) { return px + 'px "Share Tech Mono", monospace'; },
  };
}

function updateThemeBtn(theme) {
  var btn = document.getElementById('theme-toggle-btn');
  if (!btn) return;
  if (theme === 'scandi') {
    btn.title = 'Switch to Retro Control Room';
    btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="18" height="13" rx="1.5"/><path d="M6 19h8M10 16v3"/><path d="M5 9l1.5 1.5L10 7l3.5 3 2-2"/></svg><span>Retro</span>';
  } else {
    btn.title = 'Switch to Scandinavian Executive';
    btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="3.5"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4"/></svg><span>Scandi</span>';
  }
}

function toggleTheme() {
  var current = document.documentElement.getAttribute('data-theme') || 'scandi';
  var next    = current === 'scandi' ? 'retro' : 'scandi';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(THEME_KEY, next);
  updateThemeBtn(next);
  // Re-render charts with the new palette
  if (typeof initPage === 'function') initPage();
}

// ============================================================
// SIDEBAR INJECTION
// ============================================================
const NAV_ITEMS = [
  { href: 'index.html',               icon: 'dashboard', label: 'Dashboard' },
  { href: 'weekly-operations.html',   icon: 'ops',       label: 'Weekly Operations' },
  { href: 'marketing.html',           icon: 'marketing', label: 'Marketing Analytics' },
  { href: 'guest-flow.html',          icon: 'flow',      label: 'Guest Flow' },
];

function renderSidebar() {
  const el = document.getElementById('app-sidebar');
  if (!el) return;

  // Inject the mobile backdrop once — must be inside .app-shell so it shares
  // the same stacking context as the sidebar (z-index 499 < 500).
  // Appending to body would put it at root z-index 499, above app-shell's
  // root z-index of 1, which makes the backdrop paint over the sidebar.
  if (!document.getElementById('sidebar-backdrop')) {
    var bd = document.createElement('div');
    bd.id = 'sidebar-backdrop';
    bd.addEventListener('click', closeSidebar);
    (el.parentElement || document.body).appendChild(bd);
  }

  const currentPage = location.pathname.split('/').pop() || 'index.html';
  const currentUser = typeof authGetCurrentUser === 'function' ? authGetCurrentUser() : '';
  const currentRole = typeof authGetCurrentRole === 'function' ? authGetCurrentRole() : 'admin';
  const roleLabel   = currentRole.charAt(0).toUpperCase() + currentRole.slice(1);

  // Admins see all nav items; operations users see only the pages they can access
  const visibleNav = NAV_ITEMS.filter(item =>
    typeof authCanAccessPage === 'function' ? authCanAccessPage(item.href) : true
  );

  const navHTML = visibleNav.map(item => {
    const active = currentPage === item.href || (currentPage === '' && item.href === 'index.html');
    return `<a href="${item.href}" class="nav-item ${active ? 'active' : ''}" onclick="closeSidebar()">
      <span class="nav-icon">${ICONS[item.icon]}</span>
      <span>${item.label}</span>
    </a>`;
  }).join('');

  // Operations users clicking the logo stay on their allowed home page
  const logoHref = currentRole === 'admin' ? 'index.html' : 'weekly-operations.html';

  el.innerHTML = `
    <div class="sidebar-logo-area">
      <a href="${logoHref}" class="sidebar-logo" style="text-decoration:none">
        RESERVE<span class="logo-accent">CTRL</span>
      </a>
    </div>
    <nav class="sidebar-nav">
      <div class="nav-section-label">Navigation</div>
      ${navHTML}
    </nav>
    <div class="sidebar-footer">
      <div class="sidebar-user">
        <div class="sidebar-user-label">Logged in as</div>
        <div class="sidebar-user-name">${currentUser}</div>
        <div class="sidebar-user-label sidebar-user-role-label">Role</div>
        <div class="sidebar-user-role">${roleLabel}</div>
      </div>
      <button class="sidebar-logout-btn" onclick="authLogout()">
        <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M8 3H4a1 1 0 00-1 1v12a1 1 0 001 1h4"/>
          <path d="M13 14l4-4-4-4"/>
          <line x1="17" y1="10" x2="7" y2="10"/>
        </svg>
        Log Out
      </button>
      <div class="sidebar-version">VERSION 1.0.0</div>
    </div>`;
}

// ============================================================
// SIDEBAR TOGGLE (mobile drawer)
// ============================================================
function _sidebarEscHandler(e) { if (e.key === 'Escape') closeSidebar(); }

function openSidebar() {
  document.getElementById('app-sidebar')?.classList.add('sidebar-open');
  document.getElementById('sidebar-backdrop')?.classList.add('active');
  document.addEventListener('keydown', _sidebarEscHandler);
}
function closeSidebar() {
  document.getElementById('app-sidebar')?.classList.remove('sidebar-open');
  document.getElementById('sidebar-backdrop')?.classList.remove('active');
  document.removeEventListener('keydown', _sidebarEscHandler);
}
function toggleSidebar() {
  const isOpen = document.getElementById('app-sidebar')?.classList.contains('sidebar-open');
  isOpen ? closeSidebar() : openSidebar();
}

// ============================================================
// HEADER INJECTION
// ============================================================
function renderHeader() {
  const el = document.getElementById('app-header');
  if (!el) return;

  const currentPage  = location.pathname.split('/').pop() || 'index.html';
  const PAGE_NAMES   = {
    'guest-flow.html':          'Guest Flow',
    'marketing.html':           'Marketing Analytics',
    'weekly-operations.html':   'Weekly Operations',
  };
  const pageName     = PAGE_NAMES[currentPage] || 'Dashboard';
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'scandi';
  const isScandi     = currentTheme === 'scandi';

  const themeIcon = isScandi
    ? '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="18" height="13" rx="1.5"/><path d="M6 19h8M10 16v3"/><path d="M5 9l1.5 1.5L10 7l3.5 3 2-2"/></svg><span>Retro</span>'
    : '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="3.5"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4"/></svg><span>Scandi</span>';

  const themeTitle = isScandi ? 'Switch to Retro Control Room' : 'Switch to Scandinavian Executive';

  el.innerHTML = `
    <div class="header-left">
      <button class="nav-hamburger" onclick="toggleSidebar()" aria-label="Menu">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M2 5h16M2 10h16M2 15h16"/>
        </svg>
      </button>
      <div class="header-breadcrumb">
        <span>RESERVECTRL</span>
        <span class="breadcrumb-separator">/</span>
        <span class="breadcrumb-current">${pageName}</span>
      </div>
    </div>
    <div class="header-right">
      <div class="system-status" id="sync-status-wrap">
        <div class="status-indicator" id="sync-dot"></div>
        <span id="sync-label">CONNECTING...</span>
      </div>
      <button id="sync-btn" onclick="forceSyncData()" title="Sync now from Google Sheets"
        style="background:none;border:1px solid rgba(125,249,255,0.15);border-radius:4px;
               padding:0.3rem 0.6rem;color:var(--text-muted);cursor:pointer;font-family:var(--font-mono);
               font-size:0.62rem;letter-spacing:0.1em;display:flex;align-items:center;gap:0.4rem;
               transition:all 0.15s ease">
        <svg id="sync-icon" width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1 4v6h6M19 16v-6h-6"/>
          <path d="M17.5 7A8 8 0 003.5 13M2.5 13a8 8 0 0014 6"/>
        </svg>
        SYNC
      </button>
      <button class="btn btn-ghost theme-toggle-btn" id="theme-toggle-btn"
              onclick="toggleTheme()" title="${themeTitle}">
        ${themeIcon}
      </button>
      <div class="header-datetime">
        <div class="header-date" id="header-date">—</div>
        <div class="header-time" id="header-time">—</div>
      </div>
      <div class="header-avatar" title="User Profile">RC</div>
    </div>`;
}

// ============================================================
// SYNC STATUS HELPERS
// ============================================================
function setSyncStatus(state) {
  // state: 'syncing' | 'ok' | 'error' | 'cache'
  const dot   = document.getElementById('sync-dot');
  const label = document.getElementById('sync-label');
  const btn   = document.getElementById('sync-btn');
  const icon  = document.getElementById('sync-icon');

  if (!dot || !label) return;

  const ts   = localStorage.getItem(CONFIG?.CACHE_TIMESTAMP_KEY);
  const ago  = ts ? Math.round((Date.now() - parseInt(ts, 10)) / 1000) : null;
  const agoStr = ago !== null ? (ago < 60 ? `${ago}s ago` : `${Math.floor(ago/60)}m ago`) : '';

  const states = {
    syncing: { color: 'var(--warning)',        text: 'LOADING DATA...',             spin: true  },
    ok:      { color: 'var(--success)',        text: `LIVE  ${agoStr}`.trim(),      spin: false },
    error:   { color: 'var(--danger)',         text: 'SHEETS ERROR',                spin: false },
    cache:   { color: 'var(--accent-primary)', text: `CACHED ${agoStr}`.trim(),     spin: false },
  };

  const s = states[state] || states.ok;
  const isScandi = (document.documentElement.getAttribute('data-theme') || 'scandi') === 'scandi';
  dot.style.background  = s.color;
  dot.style.boxShadow   = isScandi ? 'none' : `0 0 6px ${s.color}`;
  label.textContent     = s.text;
  dot.style.animation   = s.spin ? 'status-blink 0.6s ease-in-out infinite' : 'status-blink 2.5s ease-in-out infinite';

  if (btn) {
    btn.disabled = state === 'syncing';
    btn.style.opacity = state === 'syncing' ? '0.5' : '1';
  }
  if (icon) {
    icon.style.animation = s.spin
      ? 'spin-icon 0.8s linear infinite'
      : 'none';
  }
}

// ============================================================
// FORCE SYNC — called by the header ↻ SYNC button
// ============================================================
async function forceSyncData() {
  setSyncStatus('syncing');
  await loadReservations();
  setSyncStatus((typeof _lastFetchOk !== 'undefined' && !_lastFetchOk) ? 'error' : 'ok');
  if (typeof initPage === 'function') initPage();
}

// ============================================================
// LOADING SCREEN SEQUENCE
// ============================================================
function runBootSequence(onComplete) {
  const bar    = document.getElementById('loading-bar-fill');
  const status = document.getElementById('loading-status');
  const screen = document.getElementById('loading-screen');
  if (!screen) { onComplete(); return; }

  const steps = [
    { pct: 25,  msg: 'INITIALIZING CORE SYSTEMS...' },
    { pct: 55,  msg: 'CALIBRATING INTERFACE...' },
    { pct: 80,  msg: 'ESTABLISHING SECURE SESSION...' },
    { pct: 100, msg: 'CONNECTING TO GOOGLE SHEETS...' },
  ];

  let i = 0;
  function next() {
    if (i >= steps.length) {
      setTimeout(() => {
        screen.classList.add('hidden');
        screen.addEventListener('transitionend', onComplete, { once: true });
      }, 300);
      return;
    }
    const s = steps[i++];
    if (bar)    bar.style.width = s.pct + '%';
    if (status) status.textContent = s.msg;
    setTimeout(next, i === steps.length ? 400 : 300);
  }
  next();
}

// ============================================================
// INITIALIZATION
// Boot animation + Sheets fetch run in parallel.
// Page renders once BOTH are done — guaranteed data on first paint.
// ============================================================
async function initApp() {
  // Clear session data — fresh fetch every load
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem('reservectrl_ads_v1');

  renderSidebar();
  renderHeader();
  updateClock();
  setInterval(updateClock, 1000);
  setSyncStatus('syncing');

  // Fetch reservations + ADS live from Google Sheets on every load
  var fetchPromise = (typeof loadReservations === 'function' && CONFIG.APPS_SCRIPT_URL)
    ? loadReservations()
    : Promise.resolve([]);

  var adsPromise = (typeof loadAdsData === 'function' && CONFIG.APPS_SCRIPT_URL)
    ? loadAdsData()
    : Promise.resolve([]);

  await Promise.all([
    new Promise(function(resolve) { runBootSequence(resolve); }),
    fetchPromise,
    adsPromise
  ]);

  // _lastFetchOk (set by loadReservations in google-sheets.js) distinguishes
  // a successful empty sheet from a real API failure.
  setSyncStatus((typeof _lastFetchOk !== 'undefined' && !_lastFetchOk) ? 'error' : 'ok');

  // Render the page
  if (typeof initPage === 'function') initPage();
}

document.addEventListener('DOMContentLoaded', initApp);
