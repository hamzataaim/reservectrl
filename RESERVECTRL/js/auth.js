/* ============================================================
   RESERVECTRL — Auth
   Role-based client-side session guard.
   Not for production security — protects against casual access.
   ============================================================ */

var AUTH_KEY = 'reservectrl_auth_v1';

var USERS = {
  'hamza':  { password: 'Darna$33*', role: 'admin' },
  'yacoub': { password: 'Darna$33*', role: 'admin' },
  '7amza':  { password: 'Darna$33*', role: 'operations' }
};

// Pages the operations role is allowed to visit (admins bypass this list)
var OPERATIONS_ALLOWED = ['weekly-operations.html'];

// ── Session helpers ──────────────────────────────────────────
function authIsLoggedIn() {
  var u = localStorage.getItem(AUTH_KEY);
  return !!(u && USERS[u]);
}

function authGetCurrentUser() {
  return localStorage.getItem(AUTH_KEY) || '';
}

function authGetCurrentRole() {
  var u = authGetCurrentUser();
  return (USERS[u] && USERS[u].role) || '';
}

function authCanAccessPage(page) {
  var role = authGetCurrentRole();
  if (role === 'admin') return true;
  if (role === 'operations') return OPERATIONS_ALLOWED.indexOf(page) !== -1;
  return false;
}

function authLogin(user, pass) {
  if (USERS[user] && USERS[user].password === pass) {
    localStorage.setItem(AUTH_KEY, user);
    return true;
  }
  return false;
}

function authLogout() {
  localStorage.removeItem(AUTH_KEY);
  window.location.replace('login.html');
}

// ── Immediate guard ──────────────────────────────────────────
// Runs synchronously on load. Skips itself on login.html to
// prevent a redirect loop. For authenticated users, also checks
// role-based page access — operations users are bounced to
// weekly-operations.html if they navigate to a restricted URL.
(function () {
  var page = window.location.pathname.split('/').pop() || 'index.html';
  if (page === 'login.html') return;
  if (!authIsLoggedIn()) {
    window.location.replace('login.html');
    return;
  }
  if (!authCanAccessPage(page)) {
    window.location.replace('weekly-operations.html');
  }
}());
