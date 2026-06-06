/* ============================================================
   RESERVECTRL — Configuration
   To change the data source: update APPS_SCRIPT_URL below.
   ============================================================ */

var CONFIG = {

  // Google Sheets API — Darna_Reservation26
  // Tabs: DATA26 (reservations) · ADS (ad spend)
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxtN4UDg3hDevY7iGTooXb2daB_aIDk2PUmSsmSl5hW6bgmeKA_6zZEU8E5d8J3YGCnmQ/exec',

  // Sheet tab name for reservations (case-sensitive)
  SHEET_NAME: 'DATA26',

  // No caching — every page load fetches live data from Google Sheets
  CACHE_TIMESTAMP_KEY: 'reservectrl_cache_ts',

};
