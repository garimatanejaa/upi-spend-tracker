/**
 * Categories.js
 *
 * Rule-based categories. Rules are checked top to bottom against the
 * counterparty (merchant name or UPI ID) and the raw SMS; the first match wins.
 *
 * To add a merchant, add a word to a pattern below, e.g. add "|dunzo" to food.
 * To add a category, add a new { category, pattern } line.
 */

var CATEGORY_RULES = [
  { category: 'food', pattern: /swiggy|zomato|zepto cafe|eatsure|domino|pizza|mcdonald|kfc|burger|starbucks|chai|cafe|restaurant|bakery|dhaba|biryani|haldiram/i },
  { category: 'groceries', pattern: /blinkit|zepto|bigbasket|bb ?now|instamart|dmart|jiomart|grofers|kirana|grocer|supermarket|nature'?s basket/i },
  { category: 'travel', pattern: /uber|\bola(?:cabs)?\b|rapido|irctc|indigo|air ?india|vistara|akasa|spicejet|makemytrip|goibibo|cleartrip|ixigo|redbus|metro|fastag|petrol|fuel|indian ?oil|hpcl|bpcl|shell/i },
  { category: 'shopping', pattern: /amazon|flipkart|myntra|ajio|nykaa|meesho|tata ?cliq|croma|reliance digital|decathlon|ikea|lenskart|uniqlo|h&m|zara/i },
  { category: 'bills', pattern: /airtel|jio|\bvi\b|vodafone|bsnl|electricity|bescom|tata ?power|adani|mahanagar gas|broadband|act fibernet|recharge|bill ?desk|billdesk|insurance|\blic\b|\brent\b|maintenance|society/i },
  { category: 'entertainment', pattern: /netflix|spotify|hotstar|prime video|youtube|bookmyshow|pvr|inox|district/i },
  { category: 'health', pattern: /pharmacy|apollo|1mg|pharmeasy|netmeds|hospital|clinic|diagnostic|medplus/i },
];

// UPI handles that usually belong to people rather than merchants.
var PERSONAL_HANDLES = /@(?:ok(?:axis|sbi|hdfcbank|icici)|ybl|ibl|axl|apl|paytm|upi|kotak|icici|hdfcbank|sbi|axisbank)$/i;

function categorize(txn) {
  if (!txn) return '';
  var haystack = (txn.counterparty || '') + ' ' + (txn.raw || '');

  for (var i = 0; i < CATEGORY_RULES.length; i++) {
    if (CATEGORY_RULES[i].pattern.test(haystack)) return CATEGORY_RULES[i].category;
  }

  if (txn.type === 'credit') return 'income';

  // Axis marks person-to-person payments as P2A.
  if (/UPI\/P2A\//i.test(txn.raw || '')) return 'transfers';

  // A UPI ID that is a phone number, or a person's handle at a payments app.
  var cp = txn.counterparty || '';
  if (/^\d{10}@/.test(cp)) return 'transfers';
  if (PERSONAL_HANDLES.test(cp)) return 'transfers';

  // Two or three capitalised words, e.g. "RAHUL SHARMA", is likely a person,
  // unless it has a business word in it.
  var businessWords = /\b(?:pvt|ltd|limited|llp|store|stores|mart|shop|enterprises?|services|traders|india|retail|foods|technologies|solutions)\b/i;
  if (/^[A-Z]+(?: [A-Z]+){1,2}$/.test(cp) && !businessWords.test(cp)) return 'transfers';

  return 'other';
}
