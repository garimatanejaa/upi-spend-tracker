const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load');

const { categorize } = loadScripts(['Parser.js', 'Categories.js']);

const cases = [
  [{ type: 'debit', counterparty: 'SWIGGY', raw: '' }, 'food'],
  [{ type: 'debit', counterparty: 'zomato@hdfcbank', raw: '' }, 'food'],
  [{ type: 'debit', counterparty: 'BLINKIT', raw: '' }, 'groceries'],
  [{ type: 'debit', counterparty: 'UBER INDIA', raw: '' }, 'travel'],
  [{ type: 'debit', counterparty: 'amazon@apl', raw: '' }, 'shopping'],
  [{ type: 'debit', counterparty: 'AIRTEL PREPAID', raw: '' }, 'bills'],
  [{ type: 'debit', counterparty: 'NETFLIX', raw: '' }, 'entertainment'],
  [{ type: 'debit', counterparty: 'APOLLO PHARMACY', raw: '' }, 'health'],
  [{ type: 'debit', counterparty: '9876543210@ybl', raw: '' }, 'transfers'],
  [{ type: 'debit', counterparty: 'friend.name@okicici', raw: '' }, 'transfers'],
  [{ type: 'debit', counterparty: 'ANKIT VERMA', raw: 'UPI/P2A/612345678909/ANKIT VERMA' }, 'transfers'],
  [{ type: 'debit', counterparty: 'SOME STORE PVT LTD', raw: '' }, 'other'],
  [{ type: 'debit', counterparty: 'Coca Cola Kiosk', raw: '' }, 'other'],
  [{ type: 'credit', counterparty: 'PRIYA MEHTA', raw: '' }, 'income'],
  [{ type: 'credit', counterparty: 'AMAZON REFUND', raw: '' }, 'shopping'],
];

for (const [txn, want] of cases) {
  test(`${txn.type} ${txn.counterparty} -> ${want}`, () => {
    assert.equal(categorize(txn), want);
  });
}
