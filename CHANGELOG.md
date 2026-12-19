# Changelog

Every release has one version number: MAJOR.MINOR.PATCH.
Write each change under "Unreleased" while you work. `tools/release.sh` turns it into a dated version.

## Unreleased

(nothing yet)

## 2.10.0 (2026-12-19)

- Open any line of the Balance Sheet, Profit & Loss (trading account too) and Trial Balance, the way Tally does. A group heading (Sundry Debtors, Current Liabilities, Sales Accounts...) opens a Group Summary with every ledger's opening, debit, credit and closing; a ledger line opens its Ledger with all vouchers; a voucher opens in the viewer. Opening/closing stock lines open Inventory and the net profit line opens Profit & Loss.
- A "Back to ..." bar with a clickable path (Balance Sheet > Sundry Debtors > party) shows on the pages you reach this way. Esc also goes back one level (an open voucher or form closes first).
- Ledgers of income and expense accounts (sales, purchases, expenses) now start at zero on 1 April of each financial year, so their ledger total matches the Profit & Loss line. Balance sheet ledgers still carry their balance forward.

## 2.9.1 (2026-12-19)

- Security page: the list of people who can open the books no longer runs off the screen. Each user is a card (email, role, account type, and the Reset password, Role and Remove access controls that wrap to fit), with a short "What each role can do" guide. Two Hindi texts on the page are now English.
- Refresh that works on the phone. The phone's own pull-down refresh was switched off in the app, so nothing happened when you tried it. Now: pull the page down from the top and release to refresh; a Refresh button sits next to Menu on every screen; and every minute (also when you return to the app or the internet comes back) the books are read again from the server, so changes made by someone else show up by themselves. Nothing is replaced while a form is open, a field is being typed in, or a save is still going on; the scroll position is kept. When a newer version of the app has been installed, a bar offers "Update now". (New file sync.js.)

## 2.9.0 (2026-12-19)

- Data Entry Operator limits are now enforced by the database, not only on screen. An operator can still add and edit vouchers and purchase orders, add a new party and item, and add an expense ledger, but the database now refuses deleting records, editing or deleting an existing party, and changing the company setup, tax details, stock or existing ledgers, even if someone calls the database directly. Admin, Accountant and Viewer are not changed. (Needs the database script supabase/sa_operator_limits.sql, applied when this version goes live.)
- Close the books (month-close lock). Setup > Company Profile has a new "Close the books" box (admin only). Pick the last day of a finished month and press "Close books up to this date": no voucher dated on or before that day can be added, changed or deleted, by anyone, not even an admin, until the admin reopens the books. This covers all voucher forms, Tally import, deleting, moving a voucher to another date, an asset purchase entry, and renaming an item that already has closed vouchers. Quotations and purchase orders are not locked. Every close and reopen is recorded (date, who, what) in the box. The database enforces it too (supabase/sa_period_lock.sql, to be applied together with supabase/sa_operator_limits.sql when the version goes live): only an admin can change the closing date, and nobody else can touch a closed voucher even by a direct database call.

## 2.8.0 (2026-12-18)

- New module: Wholesale & Distributor. Menu Stock > Wholesale & Distributor shows, for the financial year, wholesale sales and purchases, cartons and pieces, free pieces, trade discount, scheme discount, free goods value, total scheme benefit and your margin, by trade type, by party and by item, with Download CSV.
- Party Profile has a new "Trade type": Normal, Wholesale / Distributor, Retail or Supply. Only a Wholesale party gets the distributor bill; every other party keeps the normal bill. A Wholesale party can carry a default trade discount % and scheme discount % that fill each bill line. The trade type shows as a tag in the party list, the party profile and the party ledger, and the party list has a Wholesale filter.
- Item profile has a new section "Wholesale packing and scheme": pieces per box, pieces per carton, wholesale rate, scheme discount %, and a free-pieces scheme (for example buy 10 cartons, get 12 pieces free). The item page shows stock in cartons and pieces.
- Sale invoice and purchase bill for a Wholesale party: enter cartons and loose pieces (total pieces are worked out from pieces per carton), free pieces, MRP, rate per piece, trade discount %, scheme discount % and a flat scheme amount. The scheme free pieces and discounts fill in by themselves from the item and the party, and you can change them. Each line shows your margin (on cost for a sale, on MRP for a purchase) and, on a sale, the retailer's margin on MRP. Your margin is never printed on the customer's bill.
- The wholesale bill (on screen, print and PDF) shows Qty as cartons + pieces, Free pcs, MRP, Rate per piece, Trade disc, Scheme and Disc amount per line, the Gross value, Trade discount and Scheme discount in the totals, and a "Quantity and scheme summary" (cartons, loose pieces, total pieces, free pieces, trade discount, scheme discount, free goods value, total scheme benefit).
- Stock moves by billed plus free pieces. A wholesale purchase sets the item's purchase rate to what you really paid per piece after discounts and free pieces. GST is charged on the taxable value after discounts; free pieces carry no value. Please confirm the treatment of free goods and schemes with your CA.
- Fixed: the keyboard shortcut help showed the word "ya" in place of "or".

## 2.7.1 (2026-12-18)

- Purchase orders now show three boxes: Supplier, Bill to and Ship to (the way Tally prints them), on screen, in print and in the PDF. Each order has a "Bill to (invoice address)" and a "Ship to (deliver goods here)" box. Blank Bill to uses the company address; blank Ship to repeats the Bill to address.
- Company Profile has a new "Purchase order addresses" panel. Whatever you save there (for example the Gurugram Manesar bill-to address and the Dharuhera delivery address) is filled into every new purchase order, and you can still change it on any order. Older orders that only had a delivery address still print correctly.

## 2.7.0 (2026-12-18)

- New user role: Data Entry Operator. In Security > Users, "New user" now offers Admin, Accountant, Data Entry Operator and Viewer, and the role of an existing user can be changed to any of them.
- A Data Entry Operator sees only the Transactions pages (Quotations, Sales, Purchases, Purchase Orders, Receipts, Payments, Expenses, Contra, Credit and Debit Notes, Journal, Day Book) and Inventory. Dashboard, Parties, Statements, Accounts, Compliance and Setup are hidden, and opening them by link or shortcut returns to Sales. The operator can enter and edit vouchers and add a new party or item from a bill, but cannot delete records, open item profiles, see buy rates and stock value, or change setup, users, backup or import.
- Viewer role fix: the database now accepts the Viewer and Data Entry Operator roles (earlier it accepted only Admin and Accountant, so creating a Viewer failed).
- All on-screen text is now plain English (the earlier Hindi-style wording in messages, notes, buttons, WhatsApp and reminder texts has been replaced).
- Phone and installed-app view: the whole screen is larger (about 12-18 percent), buttons and menu items are bigger to tap, input text is 16 px so the phone does not zoom in when typing, and the screen respects the notch and bottom bar. The F1 shortcut button is hidden on phones.

## 2.6.2 (2026-12-18)

- Item search in bills, quotations, purchase orders and credit/debit notes is now a proper filtering list under the Description box (like Tally). Type "R" and every item with a word starting with R shows, sorted A to Z, with HSN, stock and rate. It also searches code, barcode, brand and group, and Up/Down + Enter, mouse click or barcode scan + Enter all work. The browser's own long list at the bottom of the screen is gone.
- "＋ New item" at the bottom of that list opens the item profile with the typed name filled in. After you save, the item is placed on the line with its HSN, GST and rate, and it is found in the list from then on.
- Inventory now opens grouped: one heading per item group (Dry Fruits, Pulses, Rice, Whole Spices…) showing the number of items, low-stock and needs-details counts and the stock value of that group. Click a heading to open or close the items under it. "Open all" and "Close all" are next to it, and "Full list" brings back the old single list (your choice is remembered). Searching or using a filter opens the matching groups by itself. "Rice" and "rice" are treated as one group.
- Every item now gets its own 6-digit item code (100001, 100002 …) by itself, whether you make it in Inventory, from the "＋ New item" in a bill, or it is made from a bill line or a Tally import. One item has one code, the code is locked once made, and no two items can share a code. A different brand or pack size is a different item, so it gets its own code. Type the code in a bill (or scan it) and press Enter to pick that item. Items that have no code yet show a bar on Inventory with one button that gives each a code (items that already have a code keep it).
- The item dropdown in bills now shows the code and the brand of each item in every row, and brand names can be searched.

## 2.6.0 (2026-12-18)

- Insights page (Statements > Insights) with five tabs. Cash flow: a month-by-month cash flow statement (operating, investing, financing; opening plus movement always equals closing) and a 90-day cash outlook (cash and bank today, customer bills to collect and supplier bills to pay by due date, GST payable, usual expenses) that warns when cash may run short. Profit analysis: profit by item, by customer and by item category at the average purchase cost, with margin, loss tags and a "cost missing" flag instead of guessing. Month compare: a chosen month against last month and the same month last year, plus a month-by-month table and chart. Business ratios: gross and net margin, expense ratio, current and quick ratio, working capital, debtor, creditor and stock days, debt to equity, each with a plain meaning and a Good / OK / Watch reading. Due dates: GST (GSTR-1, GSTR-3B, GSTR-9), TDS deposit and return, and advance tax dates with days left, area filters and "Mark done" ticks (saved with the books). The dates are the usual statutory ones and the page says to confirm on the portal.
- PDF, Print and CSV for every Insights tab and for the cash outlook, the same as the other reports.
- Dashboard: two new sections (Cash outlook for 90 days, Upcoming due dates) and a "Customize" button to show or hide each top card and section and to set their order. Saved on this device. Reset puts the original layout back.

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
