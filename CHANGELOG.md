# Changelog

Every release has one version number: MAJOR.MINOR.PATCH.
Write each change under "Unreleased" while you work. `tools/release.sh` turns it into a dated version.

## Unreleased

(nothing yet)

## 2.2.0 (2026-12-18)

- "What's new" release-note window: a small window at the bottom right shows the latest release notes, scrolling from bottom to top. Mouse over it to pause, X to close, and the "★ New" button in the top bar opens it again. It reads CHANGELOG.md, so every release updates it by itself. Hidden on phones and while printing.
- Shortcut keys now show next to the voucher names, like Tally: in the left menu (Sales F8, Purchases F9, Receipts F6, Payments F5, Contra F4, Journal F7, Credit Notes Ctrl+F8, Debit Notes Ctrl+F9, Purchase Orders Alt+O, Quotations Alt+Q) and beside the page heading of each voucher list. The key tags are hidden on phones.
- Fixed: the "Go to" list (Alt+G / Ctrl+K) showed labels like "Credit noteCtrl+" for some New voucher entries; now clean names.

## 2.1.0 (2026-12-18)

- PDF and Print buttons on Sundry Debtors, Sundry Creditors, Profit & Loss, Balance Sheet, Trial Balance and the GST summary, sales register, purchase register, HSN summary and TDS tabs. They use the same rows as the CSV, so numbers always match.
- Party statement: Download PDF, Print and WhatsApp on the Party Ledger page, and a Statement PDF button on every party profile. The PDF has the company header, party details, opening balance, every entry with running balance, totals, closing balance in words and bank details when money is due. CSV button now says Download Excel (CSV).
- Keyboard shortcuts like Tally: F4 Contra, F5 Payment, F6 Receipt, F7 Journal, F8 Sale, F9 Purchase, Ctrl+F8 Credit note, Ctrl+F9 Debit note, Alt+O Purchase order, Alt+Q Quotation, Alt+C new entry on the current page.
- In every form: Enter moves to the next field, Ctrl+Enter or Ctrl+S saves, Esc closes.
- Alt+G (or Ctrl+K) opens Go to: type any page or voucher name and press Enter. F2 changes the financial year, / jumps to the search box, F1 or the ⌨ button lists all keys.
- Keys are shown next to the New voucher menu items. Viewers get the read-only message instead of a form.
- F5 no longer refreshes the page (it opens Payment, as in Tally). Use Ctrl+R to refresh.

## 2.0.0 (2026-12-18)

Accounting complete.
- Credit note, debit note, journal voucher.
- GSTR-1 and GSTR-3B sheets with CSV and JSON export.
- Bank reconciliation with statement import, fixed asset register and depreciation.
- Quotations, WhatsApp payment reminders, user roles (admin, accountant, viewer), activity log.
- Version number shown in the left menu.

## 1.0.0

Books, GST invoices, purchase orders, stock, server login and safe copy.
