# paisa-de-ping

Every UPI ping, straight into your spending sheet.

Every time your bank texts you about a UPI payment, your iPhone sends that SMS to a small Google Apps Script web app, which reads it and adds a row to a Google Sheet.

```
Bank SMS  ──►  iOS Shortcuts automation  ──►  Apps Script web app  ──►  Google Sheet
              (message contains "UPI")        (parse + categorise)      (one row per payment)
```

Each row has:

| Timestamp | Type | Amount | Category | Counterparty | Bank | Account | UPI Ref | Raw SMS |
|---|---|---|---|---|---|---|---|---|
| 16/12/2026 13:45 | debit | 250 | food | SWIGGY | HDFC | 1234 | 612345678901 | Sent Rs.250.00 From HDFC Bank… |

- Debits and credits are both tracked.
- The parser understands the usual UPI alert formats of HDFC, ICICI, SBI, Axis and Kotak, and spots the names of several other banks.
- Categories (food, groceries, travel, shopping, bills, entertainment, health, transfers, income, other) come from simple rules you can edit.
- If iOS runs the automation twice for the same SMS, the repeat is skipped using the UPI reference.
- Messages that aren't a finished transaction (OTPs, autopay reminders, collect requests, failed payments) don't become rows. Anything the parser can't read goes to an **Unparsed** tab, so nothing is lost.

## What's in the repo

| File | What it does |
|---|---|
| `src/Code.js` | The web app: `doPost` checks the secret, parses the SMS and appends the row. Also `setup()` and `testRecordSms()` to run from the editor. |
| `src/Parser.js` | `parseUpiSms(text, sender)`: turns an SMS into `{type, amount, counterparty, bank, account, upiRef}`. |
| `src/Categories.js` | `categorize(txn)`: the category rules. |
| `src/appsscript.json` | Apps Script manifest (Asia/Kolkata time zone, V8). |
| `tests/` | Node tests with made-up sample messages. No dependencies. |

---

## Setup

You need about 15 minutes, a Google account and your iPhone.

### 1. Create the Google Sheet

1. Go to [sheets.new](https://sheets.new) and name the sheet, for example **Spending**.
2. Keep it private. It will hold your raw bank SMS.

### 2. Add the Apps Script

1. In the Sheet, open **Extensions → Apps Script**.
2. Rename the project, for example **paisa-de-ping**.
3. The editor opens with a file called `Code.gs`. Replace its contents with `src/Code.js` from this repo.
4. Click **+ → Script** to add a file named `Parser` and paste `src/Parser.js`. Do the same for `Categories` with `src/Categories.js`.
5. Optional: under **Project Settings (gear icon)**, tick **Show "appsscript.json" manifest file in editor**, then paste `src/appsscript.json` into it. If you skip this, set the time zone to **(GMT+05:30) India Standard Time** in Project Settings.
6. Save (⌘S).

### 3. Set the shared secret

The web app URL works for anyone who has it, so the Shortcut sends a secret with every request and the script rejects anything without it.

1. Make up a long random string, for example from a password manager. Don't reuse a real password.
2. In **Project Settings → Script Properties**, click **Add script property**.
   - Property: `SHARED_SECRET`
   - Value: your random string
3. Save.

### 4. Create the tabs and try it once

1. In the editor's function dropdown, pick **setup** and click **Run**.
2. Google asks you to authorise the script. Pick your account. You'll see "Google hasn't verified this app" because it's your own script: click **Advanced → Go to paisa-de-ping (unsafe)** → **Allow**. It only gets access to this spreadsheet.
3. Back in the Sheet you'll see two tabs, **Transactions** and **Unparsed**.
4. Pick **testRecordSms** and click **Run**. A made-up ₹1 row appears in **Transactions**. Delete that row afterwards.

### 5. Deploy it as a web app

1. Click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set:
   - Description: `v1`
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
5. Open that URL in a browser. You should see `{"ok":true,"status":"running"}`.

Optional check from a computer (replace the URL and secret):

```bash
curl -L -H 'Content-Type: application/json' \
  -d '{"token":"YOUR_SECRET","message":"Sent Rs.1.00 From HDFC Bank A/C *0000 To TEST On 16/12/26 Ref 000000000002","sender":"AX-HDFCBK"}' \
  'https://script.google.com/macros/s/XXXX/exec'
```

### 6. Build the iPhone automation

These steps are for iOS 17 or later.

1. Open the **Shortcuts** app and go to the **Automation** tab.
2. Tap **+** (or **New Automation**) and choose **Message**.
3. Set **Message Contains** to `UPI`. Leave **Sender** empty, because bank sender IDs aren't contacts.
4. Choose **Run Immediately** and turn off **Notify When Run**. Tap **Next**.
5. Tap **New Blank Automation**, then **Add Action**, search for **Get Contents of URL** and add it.
6. Tap the **URL** field and paste your web app URL.
7. Tap the arrow (or **Show More**) on the action and set:
   - **Method**: `POST`
   - **Request Body**: `JSON`
8. Add four fields with **Add new field → Text**:

   | Key | Value |
   |---|---|
   | `token` | your secret from step 3 |
   | `message` | tap the field, choose **Shortcut Input**, then tap the blue **Shortcut Input** token and pick **Content** |
   | `sender` | **Shortcut Input**, then pick **Sender** |
   | `receivedAt` | **Current Date**, then tap it and set **Date Format** to **ISO 8601** |

9. Tap **Done**.

Your next UPI payment should show up in the Sheet within a few seconds.

**Which word to trigger on.** Every format in the tests contains "UPI", so one automation on `UPI` catches both debits and credits. If your bank's alert doesn't say "UPI", add more automations the same way with **Message Contains** set to `debited`, then `credited` (and `Sent Rs` / `Received Rs` for HDFC's and Kotak's newer formats). Overlapping automations are fine, because repeats with the same UPI reference are skipped.

---

## Day to day

- **A row is missing or wrong.** Look in the **Unparsed** tab for the raw SMS. Then add that message (with the numbers changed) to `tests/parser.test.js`, run `npm test`, and adjust the patterns in `src/Parser.js` until it passes.
- **A merchant is in the wrong category.** Add its name to a pattern in `src/Categories.js`, for example `|dunzo` in the food rule. You can add a new category by adding a line to `CATEGORY_RULES`. Categories are written when the row is added, so older rows keep their old category; edit those by hand.
- **After changing any code**, paste the new file into the Apps Script editor, then **Deploy → Manage deployments → pencil icon → Version: New version → Deploy**. This keeps the same URL, so the Shortcut doesn't need changing. (A **New deployment** gives you a new URL instead.)
- **If the secret leaks**, change `SHARED_SECRET` in Script Properties and update the `token` field in the Shortcut.

## Running the tests

Needs Node 18 or later. No packages to install.

```bash
npm test
```

The tests load the `src/` files into one shared scope the way Apps Script does, and use a fake spreadsheet for the web app tests.

## Privacy

- The Sheet holds the full text of your bank SMS. Keep it private and don't share its link.
- The script runs as you and only touches the spreadsheet it's attached to.
- All sample messages in `tests/` are made up.

## Ideas for later

- A weekly summary email from a time-driven trigger (`ScriptApp.newTrigger`).
- A monthly budget per category with an alert when you cross it.
- A Categories tab in the Sheet so rules can be edited without touching code.
- Asking questions about your spending ("how much on food this month?") with an LLM over the Sheet.
