# RESERVECTRL — CONTINUATION NOTE
> Single-page dashboard for **Darna Surf**. Read this first to continue the project.

---

## ⭐ START HERE FOR NEXT SESSION

**What it is:** A one-page futuristic "mission-control" **Dashboard** that reads live reservation + ad-spend data from Google Sheets. Pure **HTML + CSS + vanilla JS**, no frameworks, no build step.

**Run it:** VS Code → **Live Server** → `http://127.0.0.1:5500/index.html`.
(`file://` also works via a JSONP fallback, but Live Server is cleaner.)

**Change the data source:** edit **`js/config.js` → `APPS_SCRIPT_URL`**. That's the only knob.

---

## WHAT THE APP HAS (after stripping to one page)

**Pages:** just **`index.html`** — the Dashboard. Nothing else.

**Dashboard contents (`js/dashboard.js`):**
- **6 KPI cards:** Total Bookings · Total Guests · Total Price · Total Deposit · Total To Pay · Outstanding Balance (upcoming only).
- **Marketing section:** Ad Spend · Cost per Guest · Monthly Avg Spend · ROAS.
- **12-month summary table** (Jan–Dec of selected year): bookings, guests, price, deposit, to-pay + TOTAL row. Year `‹ ›` navigation.
- **Per-month detail:** click a month button → expandable table of that month's reservations (with WhatsApp click-to-chat on the contact column).

**Shell (from `js/app.js`):** sidebar (single Dashboard item) + header with live clock, sync-status indicator, mobile drawer. **Dark mode only** (theme toggle was removed).

---

## FILE MAP (complete — this is everything)

```
index.html              ← the Dashboard (only page)
css/style.css           ← design system + light-theme overrides
js/config.js            ← APPS_SCRIPT_URL (single source of truth)
js/google-sheets.js     ← fetch + parsing: normalizeRow, loadReservations,
                          loadAdsData, calculateAdsStats, validateReservations,
                          JSONP fallback, parseSheetDate (UTC+1 fix)
js/app.js               ← core: boot, sidebar/header inject, theme,
                          sync status, animateCounter, fmtDate, fmtCurrency,
                          badgeHTML, toasts, localStorage helpers
js/dashboard.js         ← the dashboard logic (KPIs, table, marketing, detail)
apps-script/Code.gs     ← reference copy of the deployed Apps Script backend
CONTINUE_HERE.md        ← this file
```

---

## 🟢 CURRENT STABLE ARCHITECTURE

```
Google Sheet "Darna_Reservation26"
  ├─ DATA26  (reservations, 13 cols, NO reservation_id)
  └─ ADS     (date | amount | platform)
        │  Apps Script Web App (Code.gs) — doGet → JSON or JSONP (?callback=)
        │  HTTPS GET: fetch() on http/https · JSONP on file://
        ▼
  config.js  → APPS_SCRIPT_URL
  google-sheets.js → fetch · normalizeRow (UTC+1 fix, auto RES-#### id) ·
                     loadReservations · loadAdsData · calculateAdsStats
  app.js     → boot · shell · theme · helpers
        ▼  initApp() fetches reservations + ads live, then dashboard.js renders
  index.html (Dashboard)
  css/style.css · localStorage (theme only)
```

**Load flow:** `initApp()` clears session data → fetches reservations + ads in parallel with the boot animation → `initPage()` (in dashboard.js) renders.

---

## 🚫 DO NOT REINTRODUCE THESE OLD PROBLEMS

1. **No caching/TTL.** Always fetch live every load. localStorage is for theme only.
2. **Keep the JSONP fallback** in `google-sheets.js`. On `file://`, `fetch()` returns empty *without throwing* — code detects `location.protocol === 'file:'` and uses JSONP directly. Removing it = "no data" on file://.
3. **Keep the UTC+1 date fix** in `parseSheetDate()`. GAS sends `...T23:00:00.000Z`; shift when UTC hour ≥ 20, else every date is 1 day early.
4. **Don't require `reservation_id`.** The sheet has none; `normalizeRow()` auto-generates `RES-0001…` by row index.
5. **URL only in `config.js`.** No settings page, don't read it from localStorage.

---

## BUSINESS LOGIC RULES (keep consistent)

- **Currency:** Euro `€`, integer, thousands separator (`€1,800`). Never `$`.
- **Dates:** display `02 Jan 2026`; internal `YYYY-MM-DD` (string-comparable).
- **Outstanding Balance** = Σ `remaining_balance` where `check_in >= today` (upcoming only).
- **Packages normalize:** `surf_lessons`→`surf lessons`, `surf_yoga`→`surf & yoga`.
- **Countries:** `SP`=Spain (flag→ES), `OT`=Other (globe).
- **Marketing:** cost/guest = adSpend ÷ totalGuests · ROAS = revenue ÷ adSpend.
- **Status derived** (no status column): past→confirmed · in-house→checked-in · future→confirmed.

---

## DEPLOYMENT / SETUP

- **Run:** Live Server → `index.html`.
- **Change data source:** `js/config.js` → `APPS_SCRIPT_URL`.
- **Apps Script (Code.gs):** deploy as Web App · Execute as **Me** · Access **Anyone** · must support `?action=getAll|getAds|ping` and `?callback=` (JSONP). Reference copy in `apps-script/Code.gs`.
- **Sheet contract:** `DATA26` row-1 headers = date_booked, guest_name, country, contact, check_in, check_out, nights, guests, package, room_type, total_price, deposit, remaining_balance · `ADS` = date, amount, platform.

---

## REMOVED IN THIS CLEANUP (do not re-add unless asked)
Operations V2, Reservations CRUD page, Analytics (10 charts), Room Manager, Room Planner,
`js/rooms.js`, `js/reservations.js`, `js/analytics.js`, `js/dashboard-v2.js`,
`js/room-manager.js`, `js/room-planner.js`, `assets/architecture.svg`,
and dead shared functions (`calculateDashboardStats`, `pingConnection`,
`denormalizeRecord`, write-back stubs, `_auditPipeline`).

---

## ⛔ NEVER CHANGE AGAIN
- Always-live fetch (no caching).
- JSONP fallback for `file://`.
- UTC+1 date correction in `parseSheetDate()`.
- Auto-generated `RES-####` id fallback.
- `config.js` as the only place for the API URL.

---

## POSSIBLE NEXT STEPS (only if requested)
- Add a real `reservation_id` column to the sheet (stable keys).
- Write-back to the sheet (edit reservations) via Apps Script POST.
- Re-add extra pages from git history if needed.
