// ============================================================
// RESERVECTRL — Google Apps Script Backend
// Sheet: DATA26
//
// DEPLOYMENT STEPS:
//   1. Open Google Sheets → Extensions → Apps Script
//   2. Paste this entire file into Code.gs
//   3. Save (Ctrl+S)
//   4. Click Deploy → New Deployment
//   5. Type: Web App
//   6. Execute as: Me (your Google account)
//   7. Who has access: Anyone
//   8. Click Deploy → Authorize → Copy the Web App URL
//   9. Paste that URL into RESERVECTRL Settings page
//
// COLUMNS EXPECTED IN DATA26 (row 1 = headers, case-insensitive):
//   reservation_id | date_booked | guest_name | country | contact
//   check_in | check_out | nights | guests | package | room_type
//   total_price | deposit | remaining_balance
//   Optional: status | notes | email
// ============================================================

const SHEET_NAME = 'DATA26';

// ============================================================
// GET — Read operations
// ============================================================
function doGet(e) {
  try {
    var action   = (e && e.parameter && e.parameter.action)   ? e.parameter.action   : 'getAll';
    var callback = (e && e.parameter && e.parameter.callback) ? e.parameter.callback : null;

    var result;
    switch (action) {
      case 'getAll': result = getAllReservations(); break;
      case 'ping':   result = ping();               break;
      default:       result = { error: 'Unknown action: ' + action };
    }

    // JSONP: wrap in callback function so file:// pages can load it via <script> tag
    if (callback) {
      var output = ContentService.createTextOutput(callback + '(' + JSON.stringify(result) + ')');
      output.setMimeType(ContentService.MimeType.JAVASCRIPT);
      return output;
    }

    return respond(result);
  } catch (err) {
    return respond({ error: err.message });
  }
}

// ============================================================
// POST — Write operations (V2 ready)
// ============================================================
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const action  = payload.action;

    switch (action) {
      case 'add':    return respond(addReservation(payload.data));
      case 'update': return respond(updateReservation(payload.id, payload.data));
      case 'delete': return respond(deleteReservation(payload.id));
      default:       return respond({ error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return respond({ error: err.message });
  }
}

// ============================================================
// PING — health check
// ============================================================
function ping() {
  const sheet = getSheet();
  const rowCount = sheet ? Math.max(sheet.getLastRow() - 1, 0) : 0;
  return {
    status:    'ok',
    sheet:     SHEET_NAME,
    rows:      rowCount,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================
// GET ALL — return every non-empty row as JSON
// ============================================================
function getAllReservations() {
  const sheet = getSheet();
  if (!sheet) {
    throw new Error('Sheet "' + SHEET_NAME + '" not found. Check the sheet name.');
  }

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();

  if (lastRow < 2) {
    return { reservations: [], count: 0 };
  }

  const range   = sheet.getRange(1, 1, lastRow, lastCol);
  const values  = range.getValues();
  const headers = values[0].map(function(h) {
    return String(h).trim().toLowerCase().replace(/\s+/g, '_');
  });

  var tz = Session.getScriptTimeZone();
  var reservations = [];

  for (var i = 1; i < values.length; i++) {
    var row = values[i];

    // Skip rows where the first column (reservation_id) is empty
    if (!row[0] || String(row[0]).trim() === '') continue;

    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var val = row[j];

      // Format Date objects as YYYY-MM-DD
      if (val instanceof Date && !isNaN(val.getTime())) {
        val = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
      } else if (val === null || val === undefined) {
        val = '';
      } else {
        val = String(val).trim();
      }

      obj[headers[j]] = val;
    }

    reservations.push(obj);
  }

  return { reservations: reservations, count: reservations.length };
}

// ============================================================
// ADD — append a new row
// ============================================================
function addReservation(data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var sheet   = getSheet();
    var headers = getHeaders(sheet);
    var row     = headers.map(function(h) { return data[h] !== undefined ? data[h] : ''; });
    sheet.appendRow(row);
    return { success: true, id: data['reservation_id'] || '' };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// UPDATE — find row by reservation_id and update matching columns
// ============================================================
function updateReservation(id, data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var sheet   = getSheet();
    var headers = getHeaders(sheet);
    var idCol   = headers.indexOf('reservation_id');
    if (idCol === -1) throw new Error('Column "reservation_id" not found in headers.');

    var values = sheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][idCol]).trim() === String(id).trim()) {
        for (var j = 0; j < headers.length; j++) {
          if (data[headers[j]] !== undefined) {
            sheet.getRange(i + 1, j + 1).setValue(data[headers[j]]);
          }
        }
        return { success: true, id: id };
      }
    }
    return { error: 'Reservation not found: ' + id };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// DELETE — remove row by reservation_id
// ============================================================
function deleteReservation(id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var sheet   = getSheet();
    var headers = getHeaders(sheet);
    var idCol   = headers.indexOf('reservation_id');
    if (idCol === -1) throw new Error('Column "reservation_id" not found.');

    var values = sheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][idCol]).trim() === String(id).trim()) {
        sheet.deleteRow(i + 1);
        return { success: true, id: id };
      }
    }
    return { error: 'Reservation not found: ' + id };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// HELPERS
// ============================================================
function getSheet() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
}

function getHeaders(sheet) {
  var lastCol = sheet.getLastColumn();
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h).trim().toLowerCase().replace(/\s+/g, '_');
  });
}

function respond(data) {
  var output = ContentService.createTextOutput(JSON.stringify(data));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}
