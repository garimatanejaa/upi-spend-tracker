// All sample messages below are made up: account numbers, references and
// names are fake. They follow the shape of common Indian bank UPI alerts.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./load');

const { parseUpiSms } = loadScripts(['Parser.js']);

const cases = [
  {
    name: 'HDFC sent (new format, multi-line)',
    sms: 'Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 16/12/26\nRef 612345678901\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808',
    want: { type: 'debit', amount: 250, counterparty: 'SWIGGY', bank: 'HDFC', account: '1234', upiRef: '612345678901' },
  },
  {
    name: 'HDFC debited to VPA (older format)',
    sms: 'Money Sent! Rs.1,499.00 debited from HDFC Bank A/c **1234 on 16-12-26 to VPA amazon@apl(UPI Ref No 612345678902). Not you? Call on 18002586161 to report',
    want: { type: 'debit', amount: 1499, counterparty: 'amazon@apl', bank: 'HDFC', account: '1234', upiRef: '612345678902' },
  },
  {
    name: 'HDFC credited from VPA',
    sms: 'Rs.500.00 credited to HDFC Bank A/c XX1234 on 16-12-26 from VPA rahul.s@okaxis (UPI 612345678903)',
    want: { type: 'credit', amount: 500, counterparty: 'rahul.s@okaxis', bank: 'HDFC', account: '1234', upiRef: '612345678903' },
  },
  {
    name: 'ICICI debited, merchant credited',
    sms: 'ICICI Bank Acct XX123 debited for Rs 349.00 on 16-Dec-26; ZOMATO credited. UPI:612345678904. Call 18002662 for dispute. SMS BLOCK 123 to 9215676766.',
    want: { type: 'debit', amount: 349, counterparty: 'ZOMATO', bank: 'ICICI', account: '123', upiRef: '612345678904' },
  },
  {
    name: 'ICICI credited from a person',
    sms: 'Dear Customer, Acct XX123 is credited with Rs 2,000.00 on 16-Dec-26 from PRIYA MEHTA. UPI:612345678905-ICICI Bank.',
    want: { type: 'credit', amount: 2000, counterparty: 'PRIYA MEHTA', bank: 'ICICI', account: '123', upiRef: '612345678905' },
  },
  {
    name: 'SBI debited without currency',
    sms: 'Dear UPI user A/C X1234 debited by 120.0 on date 16Dec26 trf to UBER INDIA Refno 612345678906. If not u? call 1800111109. -SBI',
    want: { type: 'debit', amount: 120, counterparty: 'UBER INDIA', bank: 'SBI', account: '1234', upiRef: '612345678906' },
  },
  {
    name: 'SBI credited with no name',
    sms: 'Dear SBI UPI User, ur A/cX1234 credited by Rs750 on 16Dec26 by  (Ref no 612345678907)',
    want: { type: 'credit', amount: 750, counterparty: '', bank: 'SBI', account: '1234', upiRef: '612345678907' },
  },
  {
    name: 'Axis P2M debit',
    sms: 'INR 89.00 debited\nA/c no. XX1234\n16-12-26, 13:45:10\nUPI/P2M/612345678908/BLINKIT\nNot you? SMS BLOCKUPI Cust ID to 919951860002\nAxis Bank',
    want: { type: 'debit', amount: 89, counterparty: 'BLINKIT', bank: 'Axis', account: '1234', upiRef: '612345678908' },
  },
  {
    name: 'Axis P2A credit',
    sms: 'INR 1,200.00 credited\nA/c no. XX1234\n16-12-26, 18:02:11 IST\nUPI/P2A/612345678909/ANKIT VERMA\n- Axis Bank',
    want: { type: 'credit', amount: 1200, counterparty: 'ANKIT VERMA', bank: 'Axis', account: '1234', upiRef: '612345678909' },
  },
  {
    name: 'Kotak sent to VPA',
    sms: 'Sent Rs.60.00 from Kotak Bank AC X1234 to chaipoint@icici on 16-12-26.UPI Ref 612345678910. Not you, https://kotak.com/KBANKT/Fraud',
    want: { type: 'debit', amount: 60, counterparty: 'chaipoint@icici', bank: 'Kotak', account: '1234', upiRef: '612345678910' },
  },
  {
    name: 'Kotak received from VPA',
    sms: 'Received Rs.300.00 in your Kotak Bank AC X1234 from 9876543210@ybl on 16-12-26.UPI Ref:612345678911.',
    want: { type: 'credit', amount: 300, counterparty: '9876543210@ybl', bank: 'Kotak', account: '1234', upiRef: '612345678911' },
  },
  {
    name: 'Bank taken from sender ID when the text has none',
    sender: 'VM-HDFCBK',
    sms: 'Rs.45.00 debited from a/c **1234 on 16-12-26 to VPA metro@paytm(UPI Ref No 612345678912).',
    want: { type: 'debit', amount: 45, counterparty: 'metro@paytm', bank: 'HDFC', account: '1234', upiRef: '612345678912' },
  },
];

for (const c of cases) {
  test(c.name, () => {
    const got = parseUpiSms(c.sms, c.sender);
    assert.ok(got, 'expected a transaction');
    assert.deepEqual({ ...got }, c.want);
  });
}

const ignored = [
  ['OTP', 'Your OTP for UPI transaction of Rs 500 is 123456. Do not share it with anyone. -HDFC Bank'],
  ['autopay reminder', 'Rs.199.00 will be debited from your A/c XX1234 on 20-12-26 for NETFLIX mandate. -ICICI Bank'],
  ['collect request', 'RAHUL has requested money Rs 200 from you on UPI. Approve only if you know the person. -Axis Bank'],
  ['failed payment', 'Your UPI payment of Rs 250.00 to SWIGGY failed. Any amount debited will be refunded. -SBI'],
  ['plain text', 'Your statement for December is ready.'],
  ['empty', ''],
];

for (const [name, sms] of ignored) {
  test(`ignores ${name}`, () => {
    assert.equal(parseUpiSms(sms), null);
  });
}
