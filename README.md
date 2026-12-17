# Sahara & Associates

B2B accounting web app: sales, purchases, receipts, payments, expenses, contra, party ledger,
sundry debtors/creditors, balance sheet, profit & loss, company/party profile and GST/TDS details.

Static site (no build step). Open `index.html` or deploy the folder as-is.

## Server database (live data)
The website logs in with e-mail + password (Supabase Auth) and keeps the books in `public.sa_docs` (JSON documents:
`meta/books`, `parties/*`, `vch_<fy>/*`). Only e-mails listed in `public.sa_allowed` can read or write (row level security).
`supabase/sa_schema.sql` has the schema. To give someone access: `insert into public.sa_allowed(email) values ('x@y.com');`
and that person needs a Supabase Auth user with the same e-mail. "Bina login" keeps the old browser-only mode.


## Data safety
- Every overwrite or delete of a record on the server is copied to `sa_docs_history` by a database trigger, so nothing is lost.
- Backup & Data > *Server safe copy* lists recent changes (restore any old copy) and restores deleted records for a chosen time window.
- Erase / Restore-from-file download a backup file first. Sample data can never hold bills: creating one asks to start your own books.
- A signed-in server with no books starts empty (never sample data).

## Credit notes, debit notes and journal vouchers

- **Credit note** (sales return / price reduction given to a customer) reduces sales, output GST and the customer's balance. **Debit note** (purchase return to a supplier) reduces purchases, input credit and the supplier's balance. Both are created from the *New voucher* menu or the Credit Notes / Debit Notes pages.
- Tick *Goods returned — update stock* when items physically come back (credit note) or go back (debit note). Untick it for pure rate or discount adjustments.
- Notes appear as unallocated credit/debit in party ledgers and ageing, count against GST summaries (net of returns) and print/download as CREDIT NOTE / DEBIT NOTE.
- **Journal voucher** posts balanced debit/credit lines to any ledgers or parties; the form refuses an unbalanced entry.
- Two system ledgers, *Sales Returns* and *Purchase Returns*, are added automatically to existing books.

## GSTR-1 and GSTR-3B

Taxation → **GSTR-1** / **GSTR-3B** (pick the month). GSTR-1 shows B2B, B2C large, B2C small (state-wise, net of credit notes), credit notes (registered/unregistered), nil-rated, HSN summary and documents issued, with warnings for missing HSN or party state. Download as CSV, or as JSON in the GST offline-tool layout. GSTR-3B shows 3.1, 3.2, ITC, and the 6.1 set-off (IGST/CGST/SGST rules) with carry-forward from earlier months of the same year. Opening credit from the previous year, interest, late fee and RCM are not calculated: treat the output as a working sheet and verify on the portal.

## Bank reconciliation and fixed assets

- **Bank Reconciliation** (Accounts menu): pick a bank ledger and a date, tick the entries the bank has cleared (with the date it cleared), and compare the computed bank balance with the closing balance on your statement. Import a bank-statement CSV (any column order; Date plus Debit/Credit or Amount columns) and matching amounts within 7 days are ticked automatically; lines not found in your books are listed. Download the BRS as CSV. Ticks are saved with the company data.
- **Fixed Assets**: register with cost, date, method (written-down value or straight line), rate, residual value, depreciation already provided and sale date. *Post depreciation* creates one journal (Dr Depreciation, Cr asset ledgers) for the selected financial year; part-year assets are charged by days. Delete that journal to recalculate.

## Purchase orders

Transactions > *Purchase Orders* (or ＋ New voucher > Purchase order). Orders are stored in their own `pos` collection, so they never touch accounts, stock or GST. Print / PDF go to the supplier. *Receive goods* opens a purchase bill pre-filled with the pending quantity; status (Open, Partly received, Received) follows from the bills raised against the order. Orders can be closed, cancelled or reopened.

## Look and feel
Forest-green sidebar with icons and a books-health box, cream background, pastel stat cards, serif headings (Fraunces + DM Sans). Dashboard: welcome header with quick add, six KPI cards with mini charts, sales trend, expense donut, top customers, alerts (overdue, payables, out of stock), GST flow and customer overview.

## Quotations, payment reminders, roles and activity log

- **Quotations** (`#quotes`, *New voucher → Quotation*): price offers to customers, numbered `QT/<FY>/0001`, stored beside purchase orders (type `quote`) so they never touch accounts, stock or GST. Statuses: Open, Accepted, Rejected, Expired (past "Valid until"), Converted. **Make invoice** opens a sale invoice pre-filled from the quotation and marks the quotation Converted once the invoice is saved. Print and PDF carry the title QUOTATION and "not a tax invoice".
- **Payment reminders** (`#reminders`): overdue customers with their overdue bills; the WhatsApp button opens `wa.me/91<phone>` with an editable message ({name} {overdue} {total} {bills} {company} {upi}). Nothing is sent automatically. The date of the last reminder is kept on the party.
- **Roles**: Admin (everything + users), Accountant (stored as `user`: enters and edits books), Viewer (read only). Enforced by the database (`sa_can_write()` policies on `sa_docs`) and by the `sa-admin` function; the screen also hides every write button for a viewer.
- **Activity log** (`#activity`, admin only): table `sa_audit` is filled by a trigger on `sa_docs` with who / when / what for every add, change and delete (company setup is skipped). The trigger swallows its own errors so it can never block saving.

## Keyboard shortcuts (like Tally)
Press F1 or the ⌨ button in the top bar to see the list. Main keys: F4 Contra, F5 Payment, F6 Receipt, F7 Journal, F8 Sale, F9 Purchase, Ctrl+F8 Credit note, Ctrl+F9 Debit note, Alt+O Purchase order, Alt+Q Quotation, Alt+C new entry on this page, Alt+G or Ctrl+K go to any page, F2 financial year, / search. In a form: Enter next field, Ctrl+Enter save, Esc close. F5 does not refresh any more; use Ctrl+R.

## Version history

- **2.0.0** (Dec 2026): accounting complete: credit/debit notes, journal, GSTR-1/3B, bank reconciliation, fixed assets, quotations, payment reminders, roles, activity log.
- **1.x**: books, GST invoices, purchase orders, stock, server login and safe copy.

The number is `A.VERSION` in `ui.js`; it shows at the bottom of the left menu. Change it with every release.
