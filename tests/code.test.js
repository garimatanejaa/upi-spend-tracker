// Tests the web app with a fake spreadsheet, so no Google account is needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load');

function fakeSheet() {
  const rows = [];
  return {
    rows,
    appendRow: (r) => rows.push(r),
    getLastRow: () => rows.length,
    setFrozenRows: () => {},
    getRange: (row, col, numRows, numCols) => ({
      setFontWeight: () => {},
      getDisplayValues: () =>
        rows.slice(row - 1, row - 1 + numRows).map((r) => r.slice(col - 1, col - 1 + (numCols || 1)).map(String)),
    }),
  };
}

function setup(secret) {
  const ctx = loadScripts(['Parser.js', 'Categories.js', 'Code.js']);
  const sheets = {};
  ctx.SpreadsheetApp = {
    getActiveSpreadsheet: () => ({
      getSheetByName: (n) => sheets[n] || null,
      insertSheet: (n) => (sheets[n] = fakeSheet()),
    }),
  };
  ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: () => secret }) };
  ctx.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
  ctx.ContentService = {
    MimeType: { JSON: 'json' },
    createTextOutput: (s) => ({ body: JSON.parse(s), setMimeType() { return this; } }),
  };
  const post = (body) => ctx.doPost({ postData: { contents: JSON.stringify(body) } }).body;
  return { post, sheets };
}

const SMS = 'Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 16/12/26\nRef 612345678901\nNot You?';

test('adds a row for a valid SMS', () => {
  const { post, sheets } = setup('s3cret');
  assert.deepEqual(post({ token: 's3cret', message: SMS, receivedAt: '2026-12-16T13:45:10+05:30' }), { ok: true, status: 'added' });
  const rows = sheets.Transactions.rows;
  assert.equal(rows.length, 2); // header + one row
  assert.deepEqual([...rows[0]], ['Timestamp', 'Type', 'Amount', 'Category', 'Counterparty', 'Bank', 'Account', 'UPI Ref', 'Raw SMS']);
  assert.deepEqual([...rows[1].slice(1)], ['debit', 250, 'food', 'SWIGGY', 'HDFC', "'1234", "'612345678901", SMS]);
});

test('skips the same UPI ref twice', () => {
  const { post, sheets } = setup('s3cret');
  post({ token: 's3cret', message: SMS });
  assert.equal(post({ token: 's3cret', message: SMS }).status, 'duplicate');
  assert.equal(sheets.Transactions.rows.length, 2);
});

test('keeps messages it cannot parse in the Unparsed sheet', () => {
  const { post, sheets } = setup('s3cret');
  assert.equal(post({ token: 's3cret', message: 'Your statement is ready.', sender: 'VM-HDFCBK' }).status, 'unparsed');
  assert.equal(sheets.Unparsed.rows[1][2], 'Your statement is ready.');
});

test('rejects a wrong token', () => {
  const { post, sheets } = setup('s3cret');
  assert.deepEqual(post({ token: 'nope', message: SMS }), { ok: false, error: 'unauthorized' });
  assert.equal(sheets.Transactions, undefined);
});

test('refuses to run with no secret set', () => {
  const { post } = setup(null);
  assert.equal(post({ message: SMS }).ok, false);
});
