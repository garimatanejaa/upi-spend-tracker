/**
 * Code.js
 *
 * Google Apps Script web app. The iOS Shortcut POSTs each bank SMS here as
 * JSON, and this appends a row to the "Transactions" sheet.
 *
 * Request body (JSON):
 *   {
 *     "token": "your shared secret",          // must match SHARED_SECRET
 *     "message": "Rs.250.00 debited from ...", // the SMS text
 *     "sender": "AX-HDFCBK",                  // optional, helps detect the bank
 *     "receivedAt": "2026-12-16T13:45:10+05:30" // optional, defaults to now
 *   }
 *
 * Response (JSON): { "ok": true, "status": "added" | "duplicate" | "unparsed" }
 */

var SHEET_NAME = 'Transactions';
var UNPARSED_SHEET_NAME = 'Unparsed';
var HEADERS = ['Timestamp', 'Type', 'Amount', 'Category', 'Counterparty', 'Bank', 'Account', 'UPI Ref', 'Raw SMS'];
var UPI_REF_COLUMN = 8; // 1-based index of "UPI Ref" in HEADERS

function doPost(e) {
  var body = readBody_(e);

  var secret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET');
  // The web app is reachable by anyone with its URL, so a secret is required.
  if (!secret) return json_({ ok: false, error: 'SHARED_SECRET is not set in Script properties' });
  if (body.token !== secret) return json_({ ok: false, error: 'unauthorized' });

  var message = String(body.message || '').trim();
  if (!message) return json_({ ok: false, error: 'missing message' });

  var receivedAt = body.receivedAt ? new Date(body.receivedAt) : new Date();
  if (isNaN(receivedAt.getTime())) receivedAt = new Date();

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var result = recordSms(message, body.sender || '', receivedAt);
    return json_({ ok: true, status: result });
  } finally {
    lock.releaseLock();
  }
}

// Open the web app URL in a browser to check that the deployment works.
function doGet() {
  return json_({ ok: true, status: 'running' });
}

/**
 * Parses one SMS and writes it to the sheet. Returns 'added', 'duplicate'
 * or 'unparsed'. Kept separate from doPost so you can call it from the
 * Apps Script editor to test (see testRecordSms below).
 */
function recordSms(message, sender, receivedAt) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var txn = parseUpiSms(message, sender);

  if (!txn) {
    var unparsed = getOrCreateSheet_(ss, UNPARSED_SHEET_NAME, ['Timestamp', 'Sender', 'Raw SMS']);
    unparsed.appendRow([receivedAt, sender, message]);
    return 'unparsed';
  }

  var sheet = getOrCreateSheet_(ss, SHEET_NAME, HEADERS);

  // iOS can run an automation twice for the same SMS; skip repeats by UPI ref.
  if (txn.upiRef && refExists_(sheet, txn.upiRef)) return 'duplicate';

  txn.raw = message;
  sheet.appendRow([
    receivedAt,
    txn.type,
    txn.amount,
    categorize(txn),
    txn.counterparty,
    txn.bank,
    // Leading apostrophe keeps Sheets from turning these into numbers.
    txn.account ? "'" + txn.account : '',
    txn.upiRef ? "'" + txn.upiRef : '',
    message,
  ]);
  return 'added';
}

/** Run once from the editor to create the sheets with headers. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  getOrCreateSheet_(ss, SHEET_NAME, HEADERS);
  getOrCreateSheet_(ss, UNPARSED_SHEET_NAME, ['Timestamp', 'Sender', 'Raw SMS']);
}

/** Run from the editor to add a made-up transaction and see the row appear. */
function testRecordSms() {
  var sample = 'Sent Rs.1.00 From HDFC Bank A/C *0000 To TEST MERCHANT On 16/12/26 Ref 000000000001 Not You? Call 18000000000';
  Logger.log(recordSms(sample, 'AX-HDFCBK', new Date()));
}

function readBody_(e) {
  if (!e) return {};
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      // Not JSON: fall through to form parameters.
    }
  }
  return e.parameter || {};
}

function getOrCreateSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

function refExists_(sheet, ref) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  // Only look at recent rows; repeats arrive within seconds of each other.
  var start = Math.max(2, lastRow - 199);
  var values = sheet.getRange(start, UPI_REF_COLUMN, lastRow - start + 1, 1).getDisplayValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).replace(/^'/, '') === ref) return true;
  }
  return false;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
