/* Quotations, WhatsApp payment reminders, user roles (admin / accountant / viewer) and the activity log. */
(function () {
  'use strict';
  const E = window.Engine, A = window.A, U = A.u, { r2, num } = E;
  const { esc, fmt, fdate, today, opts, chip, empty, pageHead, panel, tile } = U;

  // =====================================================================
  // Roles: admin (everything + users) · accountant (stored as "user": enters and edits books) · viewer (read only)
  //        · operator (Data Entry Operator: only the Transactions pages and Inventory, no deleting or setup)
  // The database also refuses writes from a viewer, this part only makes the screen honest about it.
  // =====================================================================
  A.ROLE_LABEL = { admin: 'Admin', user: 'Accountant', viewer: 'Viewer', operator: 'Data Entry Operator' };
  const WRITE_ACTS = ['lockSet', 'lockOpen', 'itemCodes', 'dueDone', 'newV', 'newVParty', 'vEdit', 'vEdit2', 'vDel', 'vSettle', 'newPO', 'poEdit', 'poEdit2', 'poRecv', 'poRecv2', 'poState', 'poDel',
    'newQuote', 'qtEdit', 'qtEdit2', 'qtState', 'qtDel', 'qtConvert', 'qtConvert2', 'newParty', 'editParty', 'delParty', 'newItem', 'editItem', 'delItem',
    'newAcct', 'editAcct', 'delAcct', 'rcTick', 'rcAll', 'rcNone', 'rcImport', 'assetAdd', 'assetEdit', 'assetDel', 'depPost', 'importJSON', 'startFresh',
    'loadSample', 'clearAll', 'histRestore', 'histRestoreAll', 'scanBill', 'tallyRead', 'tallyGo', 'secAdd', 'secReset', 'secRole', 'secRemove', 'ifNewParty'];
  A.WRITE_ACTS = new Set(WRITE_ACTS);
  A.role = null; A.readOnly = false;
  A.isAdmin = () => A.role === 'admin';
  A.isOperator = () => A.role === 'operator';

  // Data Entry Operator: sees the Transactions pages and Inventory only. These screens are hidden and blocked here;
  // the books data itself still loads on the device like for every login.
  const OP_ROUTES = new Set(['quotes', 'sales', 'purchases', 'po', 'receipts', 'payments', 'expenses', 'contra', 'cnotes', 'dnotes', 'journals', 'daybook', 'items']);
  const OP_BLOCK = ['lockSet', 'lockOpen', 'vDel', 'poDel', 'qtDel', 'delParty', 'delItem', 'delAcct', 'newAcct', 'editAcct', 'editParty', 'assetAdd', 'assetEdit', 'assetDel', 'depPost', 'rcTick', 'rcAll', 'rcNone', 'rcImport',
    'importJSON', 'startFresh', 'loadSample', 'clearAll', 'histRestore', 'histRestoreAll', 'tallyRead', 'tallyGo', 'secAdd', 'secReset', 'secRole', 'secRemove', 'itemCodes', 'dueDone'];
  A.OP_BLOCK = new Set(OP_BLOCK);
  A.opHome = 'sales';
  A.routeAllowed = (r) => !A.isOperator() || OP_ROUTES.has(r);
  A.opNotice = () => A.toast('This action is not allowed for a Data Entry Operator. Please ask an admin.', 'bad');

  A.readOnlyNotice = () => A.toast('You are a Viewer: you can look at the books but not change them.', 'bad');

  A.applyRole = function (role) {
    A.role = role || null; A.readOnly = A.role === 'viewer';
    document.body.classList.toggle('viewer', A.readOnly);
    document.body.classList.toggle('operator', A.isOperator());
    let st = document.getElementById('viewerCss');
    if (A.readOnly || A.isOperator()) {
      if (!st) { st = document.createElement('style'); st.id = 'viewerCss'; document.head.appendChild(st); }
      st.textContent = A.readOnly
        ? 'body.viewer #newMenuBtn, body.viewer ' + WRITE_ACTS.map((a) => '[data-act="' + a + '"]').join(', body.viewer ') + ' { display: none !important; }'
        : 'body.operator ' + OP_BLOCK.map((a) => '[data-act="' + a + '"]').join(', body.operator ') + ', body.operator #sideFoot, body.operator .opx { display: none !important; }';
    } else if (st) st.textContent = '';
    let bar = document.getElementById('viewerBar');
    const msg = A.readOnly ? 'Viewer access: you can look at the books but not change them.' : A.isOperator() ? 'Data Entry Operator: you can use Transactions and Inventory only.' : '';
    if (msg) {
      if (!bar) { bar = document.createElement('div'); bar.id = 'viewerBar'; bar.className = 'viewerbar'; document.body.insertBefore(bar, document.body.firstChild); }
      bar.textContent = msg;
    } else if (bar) bar.remove();
    if (A.buildNav) A.buildNav();
  };

  A.initRole = async function () {
    let role = null;
    try {
      if (A.cloud && A.cloud.enabled() && A.store && A.store.kind === 'server' && A.store.mode === 'cloud') {
        const me = await A.cloud.admin('me');
        role = me && me.role ? me.role : 'user';
      }
    } catch (e) { role = null; }
    A.applyRole(role);
  };

  // =====================================================================
  // Quotations (kept beside purchase orders as type 'quote'; no effect on accounts, stock or GST until converted)
  // =====================================================================
  const Q_CHIP = { Open: 'warn', Accepted: 'good', Converted: 'good', Rejected: 'bad', Expired: '' };
  const quotes = () => (A.S.pos || []).filter((o) => o.type === 'quote');
  const statusOf = (q) => E.quoteStatus(q, today());
  A.quoteChip = (q) => { const s = statusOf(q); return chip(s, Q_CHIP[s]); };

  function listQuotes() {
    const f = A.ui.flt.qt || (A.ui.flt.qt = { q: '', party: '', status: '' });
    const { from, to } = E.fyRange(A.ui.fy);
    let rows = quotes().filter((o) => o.date >= from && o.date <= to).map((o) => ({ o, s: statusOf(o) }));
    if (f.party) rows = rows.filter((r) => r.o.partyId === f.party);
    if (f.q) { const q = f.q.toLowerCase(); rows = rows.filter((r) => (r.o.no + ' ' + (r.o.refNo || '') + ' ' + ((A.idx.partyById.get(r.o.partyId) || {}).name || '') + ' ' + (r.o.narration || '') + ' ' + r.o.lines.map((l) => l.desc).join(' ')).toLowerCase().includes(q)); }
    if (f.status) rows = rows.filter((r) => r.s === f.status);
    rows.sort((a, b) => (a.o.date < b.o.date ? 1 : a.o.date > b.o.date ? -1 : (a.o.ts || 0) < (b.o.ts || 0) ? 1 : -1));
    if (!rows.length) return empty('No quotations found for ' + U.fyTxt() + (f.q || f.party || f.status ? ' with these filters' : '') + '.');
    const open = rows.filter((r) => r.s === 'Open'), total = r2(rows.reduce((s, r) => s + r.o.total, 0)), openV = r2(open.reduce((s, r) => s + r.o.total, 0));
    const act = (r) => '<div class="ra"><button type="button" class="lnk" data-act="qtView" data-id="' + r.o.id + '">View</button>'
      + (r.s !== 'Converted' ? '<button type="button" class="lnk" data-act="qtConvert" data-id="' + r.o.id + '">Make invoice</button>' : '')
      + '<button type="button" class="lnk" data-act="qtEdit" data-id="' + r.o.id + '">Edit</button><button type="button" class="lnk dng" data-act="qtDel" data-id="' + r.o.id + '">Delete</button></div>';
    return '<div class="listsum">' + rows.length + ' quotation' + (rows.length === 1 ? '' : 's') + ' · total <b>₹ ' + fmt(total) + '</b> · open <b>' + open.length + '</b> (₹ ' + fmt(openV) + ')</div><div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Quotation no.</th><th>Customer</th><th>Valid until</th><th class="n">Total</th><th>Status</th><th></th></tr></thead><tbody>'
      + rows.map((r) => '<tr><td>' + fdate(r.o.date) + '</td><td><button type="button" class="lnk" data-act="qtView" data-id="' + r.o.id + '">' + esc(r.o.no) + '</button></td><td><a class="lnk" href="#party-' + r.o.partyId + '">' + esc((A.idx.partyById.get(r.o.partyId) || {}).name || '(deleted party)') + '</a></td><td>' + (r.o.expected ? fdate(r.o.expected) : '—') + '</td><td class="n b">' + fmt(r.o.total) + '</td><td>' + chip(r.s, Q_CHIP[r.s]) + '</td><td>' + act(r) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  const baseListArea = A.listArea;
  A.listArea = (t) => (t === 'qt' ? listQuotes() : baseListArea(t));

  A.pages.quotes = function () {
    const f = A.ui.flt.qt || (A.ui.flt.qt = { q: '', party: '', status: '' });
    const plist = A.S.parties.filter((p) => p.type === 'Customer' || p.type === 'Both').sort((a, b) => a.name.localeCompare(b.name));
    const filters = '<div class="filters"><input type="search" data-f="q" data-t="qt" placeholder="Search quotation number, customer or item" value="' + esc(f.q) + '" aria-label="Search">'
      + '<select data-f="party" data-t="qt" aria-label="Customer"><option value="">All customers</option>' + opts(plist.map((p) => [p.id, p.name]), f.party) + '</select>'
      + '<select data-f="status" data-t="qt" aria-label="Status"><option value="">Any status</option>' + opts(['Open', 'Accepted', 'Converted', 'Rejected', 'Expired'].map((s) => [s, s]), f.status) + '</select></div>';
    return pageHead('Quotations', 'Price offers to customers · no effect on accounts until you make the invoice · ' + U.fyTxt(), '<button type="button" class="btn pri" data-act="newQuote">＋ New quotation</button>') + panel('', filters + '<div id="listArea">' + listQuotes() + '</div>');
  };

  A.forms.viewQuote = function (id) {
    const o = quotes().find((x) => x.id === id); if (!o) return;
    const s = statusOf(o);
    const inv = o.invoiceId ? A.S.vouchers.find((v) => v.id === o.invoiceId) : null;
    const note = '<p class="muted" style="margin:8px 0 0">Status: ' + chip(s, Q_CHIP[s]) + (s === 'Converted' ? (inv ? ' · Invoice <button type="button" class="lnk" data-act="vView" data-id="' + inv.id + '">' + esc(inv.no) + '</button>' : ' · (invoice was deleted)') : '') + '</p>';
    const st = s === 'Converted' ? ''
      : s === 'Accepted' || s === 'Rejected' ? '<button type="button" class="btn" data-act="qtState" data-s="open" data-id="' + id + '">Reopen</button>'
        : '<button type="button" class="btn" data-act="qtState" data-s="accepted" data-id="' + id + '">Mark accepted</button><button type="button" class="btn" data-act="qtState" data-s="rejected" data-id="' + id + '">Mark rejected</button>';
    A.openModal({ title: 'Quotation · ' + o.no, size: 'xl', body: A.invoiceHTML(o) + note,
      foot: '<button type="button" class="btn left" data-act="qtEdit2" data-id="' + id + '">Edit</button>' + st + '<button type="button" class="btn" data-act="printInv" data-id="' + id + '">🖨 Print</button><button type="button" class="btn" data-act="pdfInv" data-id="' + id + '">⇩ Download PDF</button>'
        + (s !== 'Converted' ? '<button type="button" class="btn pri" data-act="qtConvert2" data-id="' + id + '">Make invoice →</button>' : '') + '<button type="button" class="btn" data-act="mClose">Close</button>' });
  };

  A.quoteConverted = function (quoteId, invoiceId) {
    const q = quotes().find((x) => x.id === quoteId); if (!q) return;
    A.upsertPO(Object.assign({}, q, { state: 'converted', invoiceId }));
  };
  A.convertQuote = function (id) {
    const q = quotes().find((x) => x.id === id); if (!q) return;
    const lines = q.lines.map((l) => ({ desc: l.desc, hsn: l.hsn || '', qty: l.qty, unit: l.unit || 'Nos', rate: l.rate, disc: l.disc || 0, gst: l.gst }));
    A.newVoucher('sale', { partyId: q.partyId, lines, quoteId: q.id, narration: 'Against quotation ' + q.no, taxMode: q.taxMode });
  };
  A.newQuote = async function () {
    if (await A.demoStop()) return;
    if (!A.S.parties.some((p) => p.type !== 'Supplier')) A.toast('Add a customer first, or use ＋ New inside the form.');
    A.forms.invoice('quote');
  };

  A.H.newQuote = () => A.newQuote();
  A.H.qtView = (el) => A.forms.viewQuote(el.dataset.id);
  A.H.qtEdit = (el) => A.forms.invoice('quote', el.dataset.id);
  A.H.qtEdit2 = (el) => { A.closeModal(); A.forms.invoice('quote', el.dataset.id); };
  A.H.qtConvert = (el) => A.convertQuote(el.dataset.id);
  A.H.qtConvert2 = (el) => { A.closeModal(); A.convertQuote(el.dataset.id); };
  A.H.qtState = (el) => {
    const q = quotes().find((x) => x.id === el.dataset.id); if (!q) return;
    A.upsertPO(Object.assign({}, q, { state: el.dataset.s })); A.closeModal(); A.toast('Quotation ' + q.no + ' → ' + el.dataset.s); A.forms.viewQuote(q.id);
  };
  A.H.qtDel = async (el) => {
    const q = quotes().find((x) => x.id === el.dataset.id); if (!q) return;
    if (!(await A.confirm('Quotation <b>' + esc(q.no) + '</b>?', 'Delete', true))) return;
    A.deletePO(q.id); A.toast('Quotation deleted');
  };

  // =====================================================================
  // WhatsApp payment reminders for overdue customers
  // =====================================================================
  const DEFAULT_TPL = 'Dear {name},\nThis is a friendly reminder from {company} that ₹{overdue} is overdue on your account.\n{bills}\nPlease arrange the payment at your earliest convenience. If you have already paid, please ignore this message.\nThank you.';
  const tplOf = () => (A.S.company && A.S.company.remTemplate) || DEFAULT_TPL;
  const waNumber = (ph) => {
    let d = String(ph || '').replace(/\D/g, '');
    if (d.length > 10 && d.startsWith('0')) d = d.replace(/^0+/, '');
    if (d.length === 10) d = '91' + d;
    return d.length >= 11 ? d : '';
  };
  function remRows() {
    const S = A.S, asOf = A.asOf();
    const f = A.ui.rem || (A.ui.rem = { min: 0, q: '' });
    return S.parties.map((p) => {
      if (p.type === 'Supplier') return null;
      const a = E.ageing(S, A.idx, p.id, 'Dr', asOf);
      if (a.overdue <= 0.5) return null;
      const bills = E.partyBills(S, A.idx, p.id, asOf).bills.filter((b) => b.side === 'Dr' && E.daysBetween(b.due, asOf) > 0 && b.out > 0.004).sort((x, y) => (x.due < y.due ? -1 : 1));
      const oldest = bills.length ? E.daysBetween(bills[0].due, asOf) : 0;
      return { p, a, bills, oldest };
    }).filter((r) => r && r.oldest >= num(f.min) && (!f.q || r.p.name.toLowerCase().includes(f.q.toLowerCase()))).sort((x, y) => y.a.overdue - x.a.overdue);
  }
  function remMessage(r, tpl) {
    const c = A.S.company;
    const lines = r.bills.slice(0, 6).map((b) => '• ' + (b.no || b.ref || 'Bill') + ' (' + fdate(b.date) + '): ₹' + fmt(b.out) + ', ' + E.daysBetween(b.due, A.asOf()) + ' din late');
    if (r.bills.length > 6) lines.push('• aur ' + (r.bills.length - 6) + ' bills');
    return String(tpl || tplOf()).replace(/\{name\}/g, r.p.name).replace(/\{overdue\}/g, fmt(r.a.overdue)).replace(/\{total\}/g, fmt(r.a.net)).replace(/\{bills\}/g, lines.join('\n')).replace(/\{company\}/g, c.name || c.legalName || '').replace(/\{upi\}/g, c.upi || '');
  }
  function remTable() {
    const rows = remRows();
    if (!rows.length) return empty('No overdue customers. All good.');
    const tot = r2(rows.reduce((s, r) => s + r.a.overdue, 0));
    return '<div class="listsum">' + rows.length + ' customer' + (rows.length === 1 ? '' : 's') + ' · overdue total <b>₹ ' + fmt(tot) + '</b></div><div class="scroll"><table class="tbl"><thead><tr><th>Customer</th><th>Phone</th><th class="n">Overdue</th><th class="n">Oldest (days)</th><th>Last reminded</th><th></th></tr></thead><tbody>'
      + rows.map((r) => { const wa = waNumber(r.p.phone); return '<tr><td><a class="lnk b" href="#party-' + r.p.id + '">' + esc(r.p.name) + '</a></td><td>' + (r.p.phone ? esc(r.p.phone) : '<span class="muted">—</span>') + '</td><td class="n b">' + fmt(r.a.overdue) + '</td><td class="n">' + r.oldest + '</td><td>' + (r.p.lastReminded ? fdate(r.p.lastReminded) : '<span class="muted">Never</span>') + '</td><td><div class="ra">'
        + (wa ? '<button type="button" class="btn sm pri" data-act="remSend" data-id="' + r.p.id + '">WhatsApp</button>' : '<button type="button" class="btn sm" disabled title="Enter a valid phone number in the party profile">No phone</button>')
        + '<button type="button" class="lnk" data-act="remCopy" data-id="' + r.p.id + '">Copy message</button></div></td></tr>'; }).join('') + '</tbody></table></div>';
  }
  A.pages.reminders = function () {
    const f = A.ui.rem || (A.ui.rem = { min: 0, q: '' });
    const filters = '<div class="filters"><input type="search" data-f="remQ" placeholder="Search customer" value="' + esc(f.q) + '" aria-label="Search">'
      + '<select data-f="remMin" aria-label="Minimum days late">' + opts([['0', 'Any overdue'], ['30', 'More than 30 days'], ['60', 'More than 60 days'], ['90', 'More than 90 days']], String(f.min)) + '</select></div>';
    const tpl = '<details class="entries" ' + (A.S.company.remTemplate ? '' : '') + '><summary>Message format (you can change it)</summary><textarea id="remTpl" rows="6" style="width:100%" aria-label="Message template">' + esc(tplOf()) + '</textarea>'
      + '<p class="muted sm">These words are filled in automatically: {name} {overdue} {total} {bills} {company} {upi}. After editing, click outside the box to save.</p><button type="button" class="btn sm" data-act="remTplReset">Default format</button></details>';
    return pageHead('Payment Reminders', 'Remind overdue customers on WhatsApp · as on ' + fdate(A.asOf()), '')
      + panel('', filters + tpl + '<div id="remArea">' + remTable() + '</div>')
      + '<div class="note">The WhatsApp button opens the message in your phone or WhatsApp Web; you press send yourself. No message is sent to the customer automatically.</div>';
  };
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'remTpl') {
      if (A.readOnly) { A.readOnlyNotice(); t.value = tplOf(); return; }
      A.S.company.remTemplate = t.value.trim() === DEFAULT_TPL ? '' : t.value; A.saveMeta(); A.toast('Message format saved');
    } else if (t.dataset && t.dataset.f === 'remMin') { (A.ui.rem || (A.ui.rem = { min: 0, q: '' })).min = +t.value; const a = document.getElementById('remArea'); if (a) a.innerHTML = remTable(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.f === 'remQ') { (A.ui.rem || (A.ui.rem = { min: 0, q: '' })).q = t.value; const a = document.getElementById('remArea'); if (a) a.innerHTML = remTable(); }
  });
  const remRow = (id) => remRows().find((r) => r.p.id === id) || (() => { const p = A.S.parties.find((x) => x.id === id); if (!p) return null; const a = E.ageing(A.S, A.idx, id, 'Dr', A.asOf()); return { p, a, bills: [], oldest: 0 }; })();
  const markReminded = (p) => { if (A.readOnly) return; p.lastReminded = today(); A.store.enqueue({ kind: 'party', id: p.id }); const a = document.getElementById('remArea'); if (a) a.innerHTML = remTable(); };
  A.H.remTplReset = () => { A.S.company.remTemplate = ''; A.saveMeta(); A.render(); };
  A.H.remSend = (el) => {
    const r = remRow(el.dataset.id); if (!r) return;
    const wa = waNumber(r.p.phone); if (!wa) { A.toast('This party’s phone number is not valid.', 'bad'); return; }
    window.open('https://wa.me/' + wa + '?text=' + encodeURIComponent(remMessage(r)), '_blank', 'noopener');
    markReminded(r.p);
  };
  A.H.remCopy = async (el) => {
    const r = remRow(el.dataset.id); if (!r) return;
    const text = remMessage(r);
    try { await navigator.clipboard.writeText(text); A.toast('Message copied'); } catch (e) { window.prompt('Copy the message:', text); }
  };

  // =====================================================================
  // Activity log (server audit table; admins only)
  // =====================================================================
  const KIND = { sale: 'Sale invoice', purchase: 'Purchase bill', receipt: 'Receipt', payment: 'Payment', expense: 'Expense', contra: 'Contra', cnote: 'Credit note', dnote: 'Debit note', journal: 'Journal', po: 'Purchase order', quote: 'Quotation' };
  const OPT = { INSERT: ['Added', 'good'], UPDATE: ['Changed', 'warn'], DELETE: ['Deleted', 'bad'] };
  let act = { rows: null, err: '', busy: false, limit: 100 };
  const what = (r) => (r.coll === 'parties' ? 'Party' : KIND[r.kind] || (r.coll.startsWith('vch_') ? 'Voucher' : r.coll === 'pos' ? 'Order / quotation' : r.coll));
  A.pages.activity = function () {
    const head = pageHead('Activity Log', 'Who added, changed or deleted what, and when (only an admin can see this)', '<button type="button" class="btn" data-act="actReload">↻ Refresh</button>');
    if (!A.cloud || !A.cloud.enabled() || !A.store || A.store.kind !== 'server' || A.store.mode !== 'cloud') return head + panel('', '<p class="muted">The activity log works only on the live website, with a login (saharaandassociates.vercel.app).</p>');
    if (A.role && A.role !== 'admin') return head + panel('', '<p class="muted">Only an admin can see the activity log. Your role: <b>' + esc(A.ROLE_LABEL[A.role] || A.role) + '</b>.</p>');
    if (act.rows === null && !act.busy) setTimeout(loadActivity, 0);
    return head + panel('', '<div id="actArea">' + actHTML() + '</div>');
  };
  function actHTML() {
    if (act.err) return '<div class="err">' + esc(act.err) + '</div>';
    if (act.rows === null) return '<p class="muted">Loading…</p>';
    if (!act.rows.length) return '<p class="muted">No activity recorded yet. New changes will show up here.</p>';
    return '<div class="scroll"><table class="tbl compact"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Record</th><th>Action</th><th class="n">Amount</th></tr></thead><tbody>'
      + act.rows.map((r) => { const o = OPT[r.op] || [r.op, '']; return '<tr><td>' + esc(new Date(r.at).toLocaleString('en-IN')) + '</td><td>' + esc(r.actor || '') + '</td><td>' + esc(what(r)) + '</td><td>' + esc(r.label || r.id) + '</td><td>' + chip(o[0], o[1]) + '</td><td class="n">' + (r.amount != null && r.amount !== '' ? fmt(num(r.amount)) : '') + '</td></tr>'; }).join('')
      + '</tbody></table></div><p class="muted sm">Pichhli ' + act.rows.length + ' entries. Small company setup changes are not listed.</p>';
  }
  async function loadActivity() {
    if (act.busy) return; act.busy = true; act.err = '';
    try { act.rows = await A.cloud.audit(act.limit); } catch (e) { act.err = (e && e.message) || 'Could not load the activity'; act.rows = []; }
    act.busy = false;
    const a = document.getElementById('actArea'); if (a) a.innerHTML = actHTML();
  }
  A.H.actReload = () => { act.rows = null; A.render(); };
})();
