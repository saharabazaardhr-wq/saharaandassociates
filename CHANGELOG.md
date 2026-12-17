# Changelog

Every release has one version number: MAJOR.MINOR.PATCH.
Write each change under "Unreleased" while you work. `tools/release.sh` turns it into a dated version.

## Unreleased

(nothing yet)

## 2.4.0 (2026-12-18)

- Theme module: a "Theme" button in the top bar opens a picker with 5 looks: Classic (the original green), Fintech Clean (white cards, indigo), Aurora (soft gradient, frosted glass), Ivory & Gold (premium ivory, navy and gold lines) and Teal Pro (teal, colour bar on each card). Each look changes the whole app: sidebar, cards, buttons, tables, charts, dialogs and the login screen. Also a Mode choice: Auto (follows the device), Light or Dark. The choice applies at once, is saved on that device and is applied before the page paints, so nothing flashes. Print and PDF are not affected. Dark mode keeps its one dark look. On the dashboard the six summary cards sit in one row in the new looks.
- Click "Sahara & Associates" (the logo and name at the top left) to go to the Dashboard from any page. It is a real link, so Enter works too, and on a phone it also closes the menu.

## 2.3.0 (2026-12-18)

- Item profile: create an item once with all its details. Basic (name, code, barcode, group, brand, goods or service, active or inactive), tax (HSN/SAC, tax applicability taxable / nil rated / exempt / non-GST, GST rate, cess), rates (selling rate, purchase rate, MRP, margin shown) and stock control (unit, opening stock, minimum, maximum, reorder quantity, rack). "Save & add another" for entering many items.
- Item profile page (click an item in Inventory): stock in hand, stock value, rates, margin, sold and bought this year, all details, recent movement, a low-stock note with the suggested order quantity, and a note when HSN or group is missing.
- Inventory list: shows group, code and brand under the name, GST or Nil/Exempt, Low stock / Out of stock tags, and filters (All, Low stock, Inactive, Needs details) plus a group filter. Search works on name, HSN, code, barcode, group and brand.
- Bills, quotations and purchase orders: type or scan the item name, code or barcode and the item fills in with its HSN, unit, GST and rate. A look-alike name (different case, dashes, spaces) is changed to the one item master, so no repeat items are made. Inactive items are hidden in vouchers; services show no stock warning; items that are nil rated, exempt or non-GST get 0% GST automatically.
- No duplicate masters, fully blocked: two items, parties or ledgers (tax ledgers and expense heads included) with the same name, ignoring case, spaces, dashes, dots and commas; a party and a ledger sharing a name; the same GSTIN on two parties; the same item code or barcode on two items. Bills are not limited: any number of bills, receipts and payments a day, even the same party and items. Only the old rule stays, that one supplier bill number cannot be entered twice for the same supplier.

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
