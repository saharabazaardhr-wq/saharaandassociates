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

## Purchase orders

Transactions > *Purchase Orders* (or ＋ New voucher > Purchase order). Orders are stored in their own `pos` collection, so they never touch accounts, stock or GST. Print / PDF go to the supplier. *Receive goods* opens a purchase bill pre-filled with the pending quantity; status (Open, Partly received, Received) follows from the bills raised against the order. Orders can be closed, cancelled or reopened.

## Look and feel
Forest-green sidebar with icons and a books-health box, cream background, pastel stat cards, serif headings (Fraunces + DM Sans). Dashboard: welcome header with quick add, six KPI cards with mini charts, sales trend, expense donut, top customers, alerts (overdue, payables, out of stock), GST flow and customer overview.
