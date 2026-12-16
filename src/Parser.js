/**
 * Parser.js
 *
 * Turns a UPI alert SMS from an Indian bank into a structured transaction.
 * Pure JavaScript with no Apps Script calls, so it runs the same in Google
 * Apps Script and in Node (where the tests run it).
 *
 * parseUpiSms(text, sender) returns either null (not a completed UPI
 * transaction, e.g. an OTP, an autopay reminder or a collect request) or:
 *
 *   {
 *     type: 'debit' | 'credit',
 *     amount: 250.5,            // number, in rupees
 *     counterparty: 'SWIGGY',   // merchant name, person or UPI ID ('' if unknown)
 *     bank: 'HDFC',             // '' if unknown
 *     account: '1234',          // last digits of your account ('' if unknown)
 *     upiRef: '123456789012',   // UPI reference number ('' if unknown)
 *   }
 *
 * To support a new bank format, add a sample SMS to tests/parser.test.js,
 * run `npm test`, and extend the pattern lists below until it passes.
 */

// Messages that mention money but are not a completed transaction.
var NOT_A_TRANSACTION = [
  /\bOTP\b/i,
  /\bwill be (?:debited|credited|deducted)\b/i,
  /\bis due\b/i,
  /\bhas requested\b/i,
  /\brequested (?:money|rs\.?|inr|₹)/i,
  /\bcollect request\b/i,
  /\bmandate\b.*\b(?:created|registered|scheduled)\b/i,
  /\b(?:failed|declined|reversal pending)\b/i,
];

var DEBIT_WORDS = /\b(?:debited|debit|sent|paid|spent|withdrawn|transferred)\b/gi;
var CREDIT_WORDS = /\b(?:credited|credit|received|deposited|refunded)\b/gi;

// Bank names as they appear in SMS text or in sender IDs like "AX-HDFCBK".
var BANKS = [
  { name: 'HDFC', pattern: /\bHDFC|HDFCBK/i },
  { name: 'ICICI', pattern: /\bICICI|ICICIB/i },
  { name: 'SBI', pattern: /\bSBI\b|SBIUPI|SBIINB|State Bank/i },
  { name: 'Axis', pattern: /\bAxis\b|AXISBK/i },
  { name: 'Kotak', pattern: /\bKotak\b|KOTAKB/i },
  { name: 'PNB', pattern: /\bPNB\b|Punjab National/i },
  { name: 'Bank of Baroda', pattern: /Bank of Baroda|\bBOB\b|BOBTXN/i },
  { name: 'Yes Bank', pattern: /\bYes Bank\b|YESBNK/i },
  { name: 'IDFC FIRST', pattern: /\bIDFC\b|IDFCFB/i },
  { name: 'IndusInd', pattern: /\bIndusInd\b|INDUSB/i },
  { name: 'Federal', pattern: /\bFederal Bank\b|FEDBNK/i },
  { name: 'Canara', pattern: /\bCanara\b|CANBNK/i },
  { name: 'Union Bank', pattern: /\bUnion Bank\b|UNIONB/i },
];

var AMOUNT = '([\\d,]+(?:\\.\\d{1,2})?)';
var CURRENCY = '(?:rs\\.?|inr|₹)';
var VPA = /([a-z0-9][\w.\-]*@[a-z][a-z0-9]*)/i;

function parseUpiSms(text, sender) {
  if (!text) return null;
  var sms = String(text).replace(/\s+/g, ' ').trim();

  for (var i = 0; i < NOT_A_TRANSACTION.length; i++) {
    if (NOT_A_TRANSACTION[i].test(sms)) return null;
  }

  var type = detectType_(sms);
  if (!type) return null;

  var amount = detectAmount_(sms);
  if (amount === null) return null;

  return {
    type: type,
    amount: amount,
    counterparty: detectCounterparty_(sms),
    bank: detectBank_(sms, sender),
    account: detectAccount_(sms),
    upiRef: detectUpiRef_(sms),
  };
}

// Whichever of the debit or credit words comes first decides the type, so
// "A/c XX12 debited for Rs 250; SWIGGY credited" is a debit.
function detectType_(sms) {
  var debit = firstIndex_(DEBIT_WORDS, sms);
  var credit = firstIndex_(CREDIT_WORDS, sms);
  if (debit < 0 && credit < 0) return null;
  if (credit < 0) return 'debit';
  if (debit < 0) return 'credit';
  return debit < credit ? 'debit' : 'credit';
}

function firstIndex_(re, s) {
  re.lastIndex = 0;
  var m = re.exec(s);
  re.lastIndex = 0;
  return m ? m.index : -1;
}

function detectAmount_(sms) {
  var patterns = [
    // "debited by Rs 250", "credited with INR 500.00", "Sent Rs.250.00"
    new RegExp('\\b(?:debited|credited|sent|received|paid|spent)\\s+(?:by|with|for|of)?\\s*' + CURRENCY + '\\s*' + AMOUNT, 'i'),
    // SBI leaves out the currency: "debited by 250.0"
    new RegExp('\\b(?:debited|credited)\\s+(?:by|with|for)\\s+' + AMOUNT, 'i'),
    // "Rs.250.00 debited", "INR 500.00 credited", first amount in the text
    new RegExp(CURRENCY + '\\s*' + AMOUNT, 'i'),
  ];
  for (var i = 0; i < patterns.length; i++) {
    var m = sms.match(patterns[i]);
    if (m) {
      var n = parseFloat(m[1].replace(/,/g, ''));
      if (!isNaN(n) && n > 0) return n;
    }
  }
  return null;
}

function detectAccount_(sms) {
  var m = sms.match(/\b(?:a\/c|ac|acct|account)(?:\s*no\.?)?\s*[:.]?\s*[x*]*\s*(\d{3,4})\b/i);
  return m ? m[1] : '';
}

function detectUpiRef_(sms) {
  var patterns = [
    /UPI\/P2[AMP]\/(\d{9,})/i, // Axis: UPI/P2M/123456789012/NAME
    /\b(?:UPI\s*)?Ref(?:erence)?\.?\s*(?:No\.?|Number)?\s*[:.\-]?\s*(\d{9,})/i,
    /\bRefno\s*[:.\-]?\s*(\d{9,})/i,
    /\bUPI\s*[:\-]?\s*(\d{9,})/i, // ICICI: UPI:123456789012, HDFC: (UPI 123...)
  ];
  for (var i = 0; i < patterns.length; i++) {
    var m = sms.match(patterns[i]);
    if (m) return m[1];
  }
  return '';
}

function detectCounterparty_(sms) {
  var m;

  // Axis: UPI/P2M/123456789012/SWIGGY
  m = sms.match(/UPI\/P2[AMP]\/\d+\/([^\/\n]+?)(?:\/|\s+(?:Not you|-|Axis)|$)/i);
  if (m) return clean_(m[1]);

  // A UPI ID right after to/from/by/VPA
  m = sms.match(new RegExp('\\b(?:to|from|by|vpa)\\s+(?:vpa\\s+)?' + VPA.source, 'i'));
  if (m) return clean_(m[1]);

  // SBI: "trf to SWIGGY Refno ..."
  m = sms.match(/\btrf to\s+(.+?)\s+(?:Ref|UPI|on\b)/i);
  if (m) return clean_(m[1]);

  // ICICI debit: "...; SWIGGY credited."
  m = sms.match(/;\s*(.+?)\s+credited\b/i);
  if (m) return clean_(m[1]);

  // Generic "to NAME on ..." / "from NAME. UPI..." that is not your own account
  m = sms.match(/\b(?:to|from)\s+(?!(?:your|ur|a\/c|ac|acct|account|hdfc|icici|sbi|axis|kotak)\b)(.+?)(?:\s+on\b|\s*\(|\.\s|\s+ref\b|\s+upi\b|\.?$)/i);
  if (m) return clean_(m[1]);

  return '';
}

function detectBank_(sms, sender) {
  // UPI IDs like swiggy@icici name the merchant's bank, not yours.
  var text = sms.replace(new RegExp(VPA.source, 'gi'), ' ');
  var haystacks = [sender || '', text];
  for (var h = 0; h < haystacks.length; h++) {
    var best = null;
    for (var i = 0; i < BANKS.length; i++) {
      var m = BANKS[i].pattern.exec(haystacks[h]);
      if (m && (best === null || m.index < best.index)) best = { name: BANKS[i].name, index: m.index };
    }
    if (best) return best.name;
  }
  return '';
}

function clean_(s) {
  return String(s).replace(/[.,;:]+$/, '').replace(/\s+/g, ' ').trim();
}
