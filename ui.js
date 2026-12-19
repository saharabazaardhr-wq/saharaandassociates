/* UI core: helpers, shell, router, pages. */
(function () {
  'use strict';
  const E = window.Engine, { r2, num } = E;
  const A = window.A = window.A || {};
  A.S = null; A.idx = null; A.H = {}; A.pages = {}; A.forms = {};
  A.ui = { fy: null, flt: {}, led: { key: null, from: null, to: null }, tax: 'reg', partyQ: '', partyT: 'all', dayType: 'all' };

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IN = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt = (n) => { n = r2(n); return IN.format(Math.abs(n) < 0.005 ? 0 : n); };
  const dc = (bal) => (Math.abs(bal) < 0.005 ? '0.00' : fmt(Math.abs(bal)) + '<span class="dc">' + (bal > 0 ? 'Dr' : 'Cr') + '</span>');
  const short = (n) => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 1e7 ? s + (a / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? s + (a / 1e5).toFixed(2) + ' L' : a >= 1e3 ? s + (a / 1e3).toFixed(1) + ' K' : s + Math.round(a); };
  const fdate = (iso) => (iso ? +iso.slice(8, 10) + ' ' + E.MONTHS[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4) : '');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + E.pad(d.getMonth() + 1, 2) + '-' + E.pad(d.getDate(), 2); };
  const opts = (list, sel) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('');
  const field = (label, inner, cls, hint) => '<label class="fld ' + (cls || '') + '"><span>' + label + '</span>' + inner + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
  const fields = (spec, obj) => spec.map((f) => {
    const val = obj[f.k] == null ? '' : obj[f.k];
    let inner;
    if (f.t === 'select') inner = '<select name="' + f.k + '"' + (f.a || '') + '>' + opts(f.o, val) + '</select>';
    else if (f.t === 'textarea') inner = '<textarea name="' + f.k + '" rows="' + (f.rows || 3) + '"' + (f.a || '') + '>' + esc(val) + '</textarea>';
    else inner = '<input name="' + f.k + '" type="' + (f.t || 'text') + '" value="' + esc(val) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (f.t === 'number' ? ' step="any" min="0" inputmode="decimal"' : '') + (f.a || '') + '>';
    return field(f.l, inner, f.c, f.h);
  }).join('');
  const read = (root) => {
    const o = {};
    root.querySelectorAll('[name]').forEach((el) => { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
    return o;
  };
  const stateOpts = () => E.STATES.map((s) => [s[0], s[1] + ' (' + s[0] + ')']);
  A.VERSION = '2.10.0'; A.RELEASED = '2026-12-19';
  A.u = { esc, fmt, dc, short, fdate, today, opts, field, fields, read, stateOpts };

  // ---------- chrome: modal, toast, confirm, files ----------
  A.modals = [];
  A.openModal = function ({ title, body, foot, size, onClose }) {
    const ov = document.createElement('div'); ov.className = 'ov';
    ov.innerHTML = '<div class="dlg ' + (size || 'md') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header><h2>' + esc(title) + '</h2><button type="button" class="x" data-act="mClose" aria-label="Close">×</button></header><div class="dbody">' + body + '</div>' + (foot ? '<footer>' + foot + '</footer>' : '') + '</div>';
    document.getElementById('modalRoot').appendChild(ov);
    A.modals.push({ el: ov, onClose });
    document.body.classList.add('noscroll');
    const f = ov.querySelector('.dbody input:not([type=hidden]), .dbody select'); if (f) f.focus();
    return ov;
  };
  A.closeModal = function () {
    const m = A.modals.pop(); if (!m) return;
    m.el.remove(); if (m.onClose) m.onClose();
    if (!A.modals.length) document.body.classList.remove('noscroll');
  };
  A.confirm = function (msg, okLabel, danger) {
    return new Promise((resolve) => {
      const ov = document.createElement('div'); ov.className = 'ov ovtop';
      ov.innerHTML = '<div class="dlg sm" role="alertdialog" aria-modal="true"><div class="dbody"><p class="cmsg">' + msg + '</p></div><footer><button type="button" class="btn" data-c="0">Cancel</button><button type="button" class="btn ' + (danger ? 'dng' : 'pri') + '" data-c="1">' + esc(okLabel || 'OK') + '</button></footer></div>';
      ov.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; ov.remove(); resolve(b.dataset.c === '1'); });
      document.getElementById('modalRoot').appendChild(ov);
      ov.querySelector('[data-c="1"]').focus();
    });
  };
  let toastT;
  A.toast = function (msg, kind) {
    const t = document.getElementById('toast'); t.className = 'toast show ' + (kind || ''); t.textContent = msg;
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, 3600);
  };
  const browserSave = (name, data) => {
    const isCsv = /\.csv$/i.test(name), blob = data instanceof Blob ? data : new Blob([isCsv ? '\ufeff' : '', data], { type: isCsv ? 'text/csv;charset=utf-8' : 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); A.toast('Downloaded ' + name);
  };
  A.deliver = async function (name, data) {
    const dl = await A.use('downloads');
    if (dl) {
      try { await dl.save({ filename: name, data }); A.toast('Saved ' + name); return; } catch (e) { if (e && e.code === 'declined') return; }
    }
    if (!window.claude) { browserSave(name, data); return; }
    if (typeof data !== 'string') { A.toast('Downloads are not available in this view.', 'bad'); return; }
    A.openModal({ title: name, size: 'md', body: '<p class="muted">Downloads are not available in this view. Copy the text below instead.</p><textarea id="copyTa" class="mono" rows="14" readonly>' + esc(data) + '</textarea>', foot: '<button type="button" class="btn" data-act="mClose">Close</button><button type="button" class="btn pri" data-act="copyTa">Copy</button>' });
  };
  const libs = {};
  A.loadScript = (src) => libs[src] || (libs[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete libs[src]; rej(new Error('load ' + src)); }; document.head.appendChild(s); }));

  // ---------- derived data ----------
  A.fyList = function () {
    const first = E.fyStartYear(A.S.booksFrom), t = E.fyStartYear(today());
    let last = Math.max(t, first);
    A.S.vouchers.forEach((v) => { last = Math.max(last, E.fyStartYear(v.date)); });
    const out = []; for (let y = first; y <= last; y++) out.push(y);
    return out;
  };
  A.defaultDate = () => { const t = today(), r = E.fyRange(A.ui.fy); return t < r.from ? r.from : t > r.to ? r.to : t; };
  A.asOf = () => { const t = today(), r = E.fyRange(A.ui.fy); return t < r.from ? r.from : t > r.to ? r.to : t; };
  A.partyName = (id) => { const p = A.idx.partyById.get(id); return p ? p.name : '—'; };
  A.cashBank = () => A.S.accounts.filter((a) => a.group === 'Cash-in-Hand' || a.group === 'Bank Accounts');
  A.billOut = function () {
    const am = E.allocMap(A.S), m = new Map();
    A.S.vouchers.forEach((v) => { if (v.type === 'sale' || v.type === 'purchase' || (v.type === 'expense' && (v.paidFrom || '').startsWith('p:'))) m.set(v.id, { out: r2(v.total - (am.get(v.id) || 0)), paid: r2(am.get(v.id) || 0) }); });
    return m;
  };
  A.stats = function () {
    const c = A._stats; if (c && c.idx === A.idx && c.fy === A.ui.fy) return c;
    const S = A.S, idx = A.idx, sy = A.ui.fy, { from, to } = E.fyRange(sy), asOf = A.asOf();
    const P = E.pnl(S, idx, sy);
    const parties = S.parties.map((p) => { const bal = E.balanceAt(idx, 'p:' + p.id, to); return { p, bal, kind: E.partyKind(p, bal) }; });
    const receivable = r2(parties.filter((x) => x.kind === 'debtor').reduce((s, x) => s + x.bal, 0));
    const payable = r2(-parties.filter((x) => x.kind === 'creditor').reduce((s, x) => s + x.bal, 0));
    const cashBank = r2(A.cashBank().reduce((s, a) => s + E.balanceAt(idx, 'a:' + a.id, to), 0));
    const gst = E.gstSummary(S, sy);
    const months = E.fyMonths(sy).map((m) => ({ key: m.key, label: m.label, sales: 0, purch: 0 }));
    const mk = new Map(months.map((m) => [m.key, m]));
    S.vouchers.forEach((v) => { const m = mk.get(v.date.slice(0, 7)); if (!m) return; if (v.type === 'sale') m.sales += v.taxable; else if (v.type === 'cnote') m.sales -= v.taxable; else if (v.type === 'dnote') m.purch -= v.taxable; else if (v.type === 'purchase') m.purch += v.taxable; });
    A._stats = { idx, fy: sy, P, parties, receivable, payable, cashBank, gst, months, asOf, from, to };
    return A._stats;
  };

  // ---------- small components ----------
  const tile = (label, value, sub, cls) => '<div class="tile ' + (cls || '') + '"><div class="tl">' + label + '</div><div class="tv">' + value + '</div>' + (sub ? '<div class="ts">' + sub + '</div>' : '') + '</div>';
  const panel = (title, body, actions, cls) => '<section class="panel ' + (cls || '') + '">' + (title || actions ? '<header class="ph"><h3>' + (title || '') + '</h3><div class="pa">' + (actions || '') + '</div></header>' : '') + '<div class="pb">' + body + '</div></section>';
  const empty = (msg) => '<div class="empty">' + msg + '</div>';
  // Tally-style key shown beside voucher names (menu and page heading)
  const KEY_ROUTE = { quotes: 'Alt+Q', sales: 'F8', purchases: 'F9', po: 'Alt+O', receipts: 'F6', payments: 'F5', contra: 'F4', cnotes: 'Ctrl+F8', dnotes: 'Ctrl+F9', journals: 'F7' };
  const KEY_TITLE = { Quotations: 'Alt+Q', Sales: 'F8', Purchases: 'F9', 'Purchase Orders': 'Alt+O', Receipts: 'F6', Payments: 'F5', Contra: 'F4', 'Credit Notes': 'Ctrl+F8', 'Debit Notes': 'Ctrl+F9', 'Journal Vouchers': 'F7' };
  A.KEY_ROUTE = KEY_ROUTE;
  const pageHead = (title, sub, actions) => '<div class="phead"><div><h1>' + title + (KEY_TITLE[title] ? ' <kbd class="hk" title="Shortcut key">' + KEY_TITLE[title] + '</kbd>' : '') + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div><div class="pact">' + (actions || '') + '</div></div>';
  const chip = (txt, cls) => '<span class="chip ' + (cls || '') + '">' + txt + '</span>';
  // a statement line you can open, like Tally: ledger (k), group of ledgers (g, scope bs or tb) or another page (r). See drill.js.
  const dl = (label, o) => '<button type="button" class="lnk dl" data-act="drill"' + (o.k ? ' data-k="' + esc(o.k) + '"' : '') + (o.g ? ' data-g="' + esc(o.g) + '" data-scope="' + (o.scope || 'bs') + '"' : '') + (o.r ? ' data-r="' + o.r + '"' : '') + ' title="Open">' + label + '</button>';
  A.u.chip = chip; A.u.panel = panel; A.u.pageHead = pageHead;
  const typeChip = (t) => chip(E.TYPE_LABEL[t], 't-' + t);
  A.u.tile = tile; A.u.panel = panel; A.u.chip = chip;
  const fyTxt = () => 'FY ' + E.fyLabel(A.ui.fy);
  A.u.empty = empty; A.u.fyTxt = fyTxt;
  const viewBtn = (id, label) => '<button type="button" class="lnk" data-act="vView" data-id="' + id + '">' + esc(label) + '</button>';
  const partyLink = (id) => { const p = A.idx.partyById.get(id); return p ? '<a href="#party-' + id + '" class="lnk">' + esc(p.name) + '</a>' : '<span class="muted">(deleted party)</span>'; };

  // ---------- Dashboard ----------
  const LEAF = '<svg class="leaf" viewBox="0 0 64 76" aria-hidden="true"><path d="M32 74V38" stroke="#23503f" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M32 40C14 36 8 22 10 8c14 2 24 12 22 32z" fill="#7aa98c"/><path d="M32 46c16-3 24-14 24-28-14 1-25 10-24 28z" fill="#a9c7b2"/><path d="M32 58C20 56 14 48 14 38c10 1 18 8 18 20z" fill="#3b7a5c"/><path d="M32 40c-6-8-10-18-10-28" stroke="#fff" stroke-opacity=".45" stroke-width="1.4" fill="none"/></svg>';
  const kIc = {
    sales: '<path d="M3 17l6-6 4 4 8-9"/><path d="M15 6h6v6"/>', purchases: '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    profit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5c0-1 1-1.8 2.5-1.8s2.5.8 2.5 1.8-1 1.6-2.5 1.9-2.5.9-2.5 1.9 1 1.8 2.5 1.8 2.5-.8 2.5-1.8"/>',
    recv: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8.5 12.5L12 16l3.5-3.5"/>', pay: '<circle cx="12" cy="12" r="9"/><path d="M12 16V8M8.5 11.5L12 8l3.5 3.5"/>',
    cash: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v.01M17.5 14.5v.01"/>',
    out: '<path d="M12 3v12M7 8l5-5 5 5M4 20h16"/>', inp: '<path d="M12 21V9M7 16l5 5 5-5M4 4h16"/>', net: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  };
  const kico = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (kIc[k] || '') + '</svg>';
  const sparkBars = (vals, label) => {
    const W = 100, H = 30, n = vals.length, bw = W / n, mx = Math.max(1, ...vals);
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + label + '">' + vals.map((v, i) => { const h = Math.max(2, (H - 2) * v / mx); return '<rect class="fl' + (i === n - 1 ? ' last' : '') + '" x="' + (i * bw + bw * 0.16) + '" y="' + (H - h) + '" width="' + (bw * 0.68) + '" height="' + h + '" rx="1.6"/>'; }).join('') + '</svg>';
  };
  const delta = (cur, prev) => { if (!(prev > 0)) return ''; const d = (cur - prev) / prev * 100; return '<span class="' + (d >= 0 ? 'up' : 'dn') + '"><b>' + (d >= 0 ? '▲' : '▼') + ' ' + Math.abs(d).toFixed(0) + '%</b></span> vs last month'; };
  const dcol = (i) => (getComputedStyle(document.documentElement).getPropertyValue('--d' + (i % 7)).trim() || COLS[i % COLS.length]); // palettes set --d0..--d6
  const COLS = ['#23503f', '#e7a3a8', '#d4a94a', '#8fb59a', '#c9786f', '#b9c9a8', '#7e9db3'];
  const donut = (rows) => {
    const tot = rows.reduce((a, r) => a + r.amt, 0) || 1; let off = 0;
    const segs = rows.map((r, i) => { const pc = r.amt / tot * 100; const e = '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="' + dcol(i) + '" stroke-width="6.2" stroke-dasharray="' + pc.toFixed(3) + ' ' + (100 - pc).toFixed(3) + '" stroke-dashoffset="' + (-off).toFixed(3) + '" transform="rotate(-90 21 21)"><title>' + esc(r.name) + ' ₹' + fmt(r.amt) + '</title></circle>'; off += pc; return e; }).join('');
    return '<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Expense breakdown"><circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--line2)" stroke-width="6.2"/>' + segs + '<text x="21" y="20.5" text-anchor="middle" class="c">₹' + short(tot) + '</text><text x="21" y="26" text-anchor="middle" class="c2">total</text></svg>';
  };

  A.pages.dashboard = function () {
    const S = A.S, st = A.stats(), P = st.P;
    const tot = (l) => r2(l.reduce((t, x) => t + x.amt, 0));
    const fm0 = (n) => Math.round(n).toLocaleString('en-IN');
    const quick = '<div class="qa"><div class="qh">Quick add</div>' + [['sale', 'New sale'], ['purchase', 'Purchase'], ['receipt', 'Receipt'], ['payment', 'Payment'], ['expense', 'Expense']].map((x) => '<button type="button" class="btn" data-act="newV" data-t="' + x[0] + '">＋ ' + x[1] + '</button>').join('') + '</div>';
    const rng = E.fyRange(A.ui.fy);
    const head = '<div class="welcome"><div class="wl">' + LEAF + '<div><h1>Welcome back!</h1><p>Here’s your business at a glance</p><div class="co">' + esc(S.company.name || '') + ' · ' + fyTxt() + ' · ' + fdate(rng.from) + ' – ' + fdate(rng.to) + '</div></div></div>' + quick + '</div>';
    if (!S.vouchers.length && !S.parties.length) {
      return head + panel('Start your books', '<ol class="steps"><li><b>Company Profile</b> — name, address, bank details and invoice settings.</li><li><b>Taxation</b> — GSTIN, PAN and filing frequency.</li><li><b>Party Profiles</b> — add your customers and suppliers with opening balances.</li><li><b>Record vouchers</b> — sales, purchases, receipts, payments, expenses and contra entries.</li></ol><div class="row"><a class="btn pri" href="#company">Open Company Profile</a><button type="button" class="btn" data-act="newParty">Add first party</button><button type="button" class="btn" data-act="loadSample">Load sample data</button></div>');
    }
    // current month window
    const mons = st.months, tk = today().slice(0, 7);
    let ci = mons.findIndex((m) => m.key === tk);
    if (ci < 0) { ci = -1; mons.forEach((m, i) => { if (m.sales || m.purch) ci = i; }); if (ci < 0) ci = mons.length - 1; }
    const win = mons.slice(Math.max(0, ci - 5), ci + 1);
    const cur = mons[ci], prev = ci > 0 ? mons[ci - 1] : null;
    // overdue receivables
    const odAll = st.parties.filter((x) => x.kind === 'debtor').map((x) => ({ x, a: E.ageing(S, A.idx, x.p.id, 'Dr', st.asOf) })).filter((r) => r.a.overdue > 0.5).sort((a, b) => b.a.overdue - a.a.overdue);
    const odTot = r2(odAll.reduce((t, r) => t + r.a.overdue, 0));
    const payAll = st.parties.filter((x) => x.kind === 'creditor');
    const margin = P.turnover ? Math.max(0, Math.min(100, P.netPct)) : 0;
    const kpi = (cls, ic, label, val, dline, foot, neg) => '<div class="kpi ' + cls + '"><div class="kh">' + kico(ic) + label + '</div><div class="kv2' + (neg ? ' neg' : '') + '">' + val + '</div><div class="kd">' + dline + '</div><div class="ks">' + foot + '</div></div>';
    const KP = {};
    KP.sales = kpi('sage', 'sales', 'Sales', '₹' + fm0(P.turnover), delta(cur.sales, prev ? prev.sales : 0) || 'Before GST, ' + fyTxt(), sparkBars(win.map((m) => m.sales), 'Sales, last months') + '<div class="lbl">Last ' + win.length + ' months</div>');
    KP.purchases = kpi('blush', 'purchases', 'Purchases', '₹' + fm0(tot(P.purch)), delta(cur.purch, prev ? prev.purch : 0) || 'Before GST, ' + fyTxt(), sparkBars(win.map((m) => m.purch), 'Purchases, last months') + '<div class="lbl">Last ' + win.length + ' months</div>');
    KP.profit = kpi('sage', 'profit', 'Net profit', '₹' + fm0(P.net), P.turnover ? '<b>' + P.netPct.toFixed(1) + '%</b> margin on sales' : 'No sales yet', '<div class="meter"><i style="width:' + margin.toFixed(1) + '%"></i></div><div class="mt">Net margin</div>', P.net < 0);
    KP.recv = kpi('butter', 'recv', 'To receive', '₹' + fm0(st.receivable), odTot > 0.5 ? '<b class="dn">₹' + fm0(odTot) + '</b> overdue' : 'Nothing overdue', '<div class="meter"><i style="width:' + (st.receivable > 0 ? Math.min(100, odTot / st.receivable * 100).toFixed(1) : 0) + '%"></i></div><div class="mt">Overdue share of debtors</div>');
    KP.pay = kpi('blush', 'pay', 'To pay', '₹' + fm0(st.payable), payAll.length + ' supplier' + (payAll.length === 1 ? '' : 's') + ' to pay', '<div class="meter"><i style="width:' + (st.receivable + st.payable > 0 ? (st.payable / (st.receivable + st.payable) * 100).toFixed(1) : 0) + '%"></i></div><div class="mt">Payables vs receivables</div>');
    KP.cash = kpi('sky', 'cash', 'Cash &amp; bank', '₹' + fm0(st.cashBank), 'Closing balance', '<div class="mt">As on ' + fdate(st.to < today() ? st.to : today()) + '</div>', st.cashBank < 0);
    const kpis = (ids) => '<div class="kpis">' + ids.map((i) => KP[i]).join('') + '</div>';
    // sales trend chart: bars + margin line
    const maxV = Math.max(1, ...mons.map((m) => Math.max(m.sales, m.purch)));
    const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(maxV))); const f = maxV / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; })();
    const W = 640, H = 270, L = 50, B = 28, T = 12, R = 8, cw = (W - L - R) / 12, ch = H - B - T;
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="Monthly sales, purchases and margin">';
    for (let i = 0; i <= 4; i++) { const y = T + ch - ch * i / 4; svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" class="grid"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="ax">' + short(nice * i / 4) + '</text>'; }
    let pts = [];
    mons.forEach((m, i) => {
      const x = L + i * cw, bw = cw * 0.32, hs = ch * m.sales / nice, hp = ch * m.purch / nice, mg = Math.max(0, m.sales - m.purch);
      svg += '<rect x="' + (x + cw * 0.14) + '" y="' + (T + ch - hs) + '" width="' + bw + '" height="' + hs + '" class="b-s"><title>' + m.label + ' sales ₹' + fmt(m.sales) + '</title></rect>';
      svg += '<rect x="' + (x + cw * 0.14 + bw + 2) + '" y="' + (T + ch - hp) + '" width="' + bw + '" height="' + hp + '" class="b-p"><title>' + m.label + ' purchases ₹' + fmt(m.purch) + '</title></rect>';
      svg += '<text x="' + (x + cw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="ax">' + m.label.slice(0, 3) + '</text>';
      if (m.sales || m.purch) pts.push([x + cw / 2, T + ch - ch * mg / nice, m]);
    });
    if (pts.length > 1) svg += '<polyline fill="none" stroke="var(--c-g)" stroke-width="2.2" stroke-linejoin="round" points="' + pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ') + '"/>';
    pts.forEach((q) => { svg += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3" fill="var(--panel)" stroke="var(--c-g)" stroke-width="2"><title>' + q[2].label + ' margin ₹' + fmt(q[2].sales - q[2].purch) + '</title></circle>'; });
    svg += '</svg>';
    const trend = panel('Sales trend · ' + fyTxt(), svg + '<div class="legend"><span><i class="sw s"></i>Sales</span><span><i class="sw p"></i>Purchases</span><span><i class="sw g"></i>Margin (sales − purchases)</span></div>');
    // expense donut
    let ex = [{ name: 'Purchases', amt: tot(P.purch) }].concat(P.dexp.map((r) => ({ name: r.name, amt: r.amt })), P.iexp.map((r) => ({ name: r.name, amt: r.amt }))).filter((r) => r.amt > 0.5).sort((a, b) => b.amt - a.amt);
    if (ex.length > 6) { const rest = ex.slice(5).reduce((t, r) => t + r.amt, 0); ex = ex.slice(0, 5).concat([{ name: 'Other', amt: rest }]); }
    const exT = ex.reduce((t, r) => t + r.amt, 0) || 1;
    const expo = panel('Expense breakdown', ex.length ? '<div class="donutw">' + donut(ex) + '<ul class="dleg">' + ex.map((r, i) => '<li><i style="background:' + dcol(i) + '"></i><span class="nm">' + esc(r.name) + '</span><b>' + (r.amt / exT * 100).toFixed(0) + '%</b></li>').join('') + '</ul></div>' : empty('No expenses or purchases yet.'));
    // top customers
    const by = new Map(); S.vouchers.forEach((v) => { if (v.type === 'sale' && v.date >= rng.from && v.date <= rng.to) { const e = by.get(v.partyId) || { n: 0, amt: 0 }; e.n++; e.amt += v.taxable; by.set(v.partyId, e); } });
    const custs = [...by.entries()].map(([id, e]) => ({ id, n: e.n, amt: r2(e.amt) })).sort((a, b) => b.amt - a.amt);
    const cTot = custs.reduce((t, c) => t + c.amt, 0) || 1;
    const topP = panel('Top customers', custs.length ? '<table class="tbl top5"><thead><tr><th>Customer</th><th class="n">Sales</th><th>Share</th></tr></thead><tbody>' + custs.slice(0, 5).map((c) => '<tr><td class="nm">' + partyLink(c.id) + '</td><td class="n">' + fmt(c.amt) + '</td><td><div class="share"><div class="meter"><i style="width:' + (c.amt / cTot * 100).toFixed(1) + '%"></i></div><small>' + (c.amt / cTot * 100).toFixed(0) + '%</small></div></td></tr>').join('') + '</tbody></table>' : empty('No sales yet.'));
    // alerts
    const ageChip = (a) => (a.buckets[3] + a.buckets[4] > 0.5 ? '<span class="pill bad">60+ days</span>' : a.buckets[2] > 0.5 ? '<span class="pill warn">31–60 days</span>' : '<span class="pill">1–30 days</span>');
    const alRows = odAll.slice(0, 5).map((r) => '<tr><td class="nm">' + partyLink(r.x.p.id) + '</td><td class="n">' + fmt(r.a.overdue) + '</td><td>' + ageChip(r.a) + '</td></tr>').join('');
    const pay5 = payAll.map((x) => ({ x, a: E.ageing(S, A.idx, x.p.id, 'Cr', st.asOf) })).filter((r) => r.a.net > 0.5).sort((a, b) => b.a.net - a.a.net).slice(0, 4);
    let outSt = []; try { const im = E.itemStock(S); outSt = (S.items || []).map((i) => ({ name: i.name, q: (im.get(E.itemKey ? E.itemKey(i.name) : i.name) || {}).onHand })).filter((i) => i.q != null && i.q <= 0).slice(0, 4); } catch (e) { outSt = []; }
    const poLive = (S.pos || []).filter((o) => o.type !== 'quote').map((o) => ({ o, pr: E.poProgress(S, o) })).filter((r) => r.pr.live).sort((a, b) => ((a.o.expected || '9') < (b.o.expected || '9') ? -1 : 1));
    const alerts = panel('Alerts', '<div class="altsec">Overdue receivables</div>' + (alRows ? '<table class="tbl top5"><thead><tr><th>Party</th><th class="n">Overdue ₹</th><th>Age</th></tr></thead><tbody>' + alRows + '</tbody></table>' : '<div class="empty">No overdue receivables.</div>')
      + (pay5.length ? '<div class="altsec">Largest payables</div><table class="tbl top5"><tbody>' + pay5.map((r) => '<tr><td class="nm">' + partyLink(r.x.p.id) + '</td><td class="n">' + fmt(r.a.net) + '</td></tr>').join('') + '</tbody></table>' : '')
      + (poLive.length ? '<div class="altsec">Purchase orders waiting</div><table class="tbl top5"><tbody>' + poLive.slice(0, 4).map((r) => '<tr><td class="nm"><a href="#po" class="lnk">' + esc(r.o.no) + '</a> <small class="muted">' + esc((A.idx.partyById.get(r.o.partyId) || {}).name || '') + '</small></td><td class="n">' + (r.o.expected ? fdate(r.o.expected) : '—') + '</td><td>' + (r.o.expected && r.o.expected < today() ? '<span class="pill bad">Late</span>' : r.pr.status === 'Partly received' ? '<span class="pill warn">Partly</span>' : '<span class="pill">Open</span>') + '</td></tr>').join('') + '</tbody></table>' : '')
      + (outSt.length ? '<div class="altsec">Out of stock</div><table class="tbl top5"><tbody>' + outSt.map((i) => '<tr><td class="nm">' + esc(i.name) + '</td><td class="n"><span class="pill bad">Out of stock</span></td></tr>').join('') + '</tbody></table>' : ''),
      '<a class="lnk" href="#debtors">All debtors</a>');
    // gst flow
    const g = st.gst.total, gn = g.net;
    const stp = (cls, ic, lbl, v) => '<div class="st ' + cls + '"><i>' + kico(ic) + '</i>' + lbl + '<b>₹' + short(v) + '</b></div>';
    const gstP = panel('GST at a glance', '<div class="flow">' + stp('', 'out', 'Output tax', g.out) + stp('', 'inp', 'Input credit', g.inp) + stp(gn >= 0 ? 'hot' : 'neg', 'net', gn >= 0 ? 'Payable' : 'Credit', Math.abs(gn)) + '</div><div class="altsec" style="margin-top:14px">Output less input, ' + fyTxt() + '</div><div class="row" style="margin-top:6px"><a class="btn sm" href="#taxation">Open Taxation</a></div>');
    // customer overview
    const nCust = S.parties.filter((p) => p.type !== 'Supplier').length;
    const nSales = custs.reduce((t, c) => t + c.n, 0);
    const avgInv = nSales ? r2(custs.reduce((t, c) => t + c.amt, 0) / nSales) : 0;
    const repeat = custs.filter((c) => c.n > 1).length;
    const topC = custs[0];
    const custP = panel('Customer overview', '<div class="cust"><div><b>' + nCust + '</b><span>Customers</span></div><div><b>' + repeat + '</b><span>Repeat buyers</span></div><div><b>₹' + short(avgInv) + '</b><span>Avg invoice</span></div></div>' + (topC ? '<div class="topc"><span class="star">★</span><div><small>Top customer</small>' + esc(A.partyName(topC.id)) + '</div><b>₹ ' + fmt(topC.amt) + '</b></div>' : ''));
    const recent = A.idx.vouchers.slice().reverse().slice(0, 8);
    const rt = '<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Particulars</th><th class="n">Amount</th></tr></thead><tbody>' + recent.map((v) => '<tr><td>' + fdate(v.date) + '</td><td>' + typeChip(v.type) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + esc(voucherParticulars(v)) + '</td><td class="n">' + fmt(E.voucherAmount(v)) + '</td></tr>').join('') + '</tbody></table></div>';
    const PN = { trend, expo, top: topP, alerts, gst: gstP, cust: custP, recent: panel('Recent vouchers', rt, '<a class="lnk" href="#daybook">Day Book</a>') };
    if (A.dashExtra) Object.assign(PN, A.dashExtra()); // Cash outlook and Upcoming dates (insights.js)
    const lay = A.dash ? A.dash.layout() : { kpis: ['sales', 'purchases', 'profit', 'recv', 'pay', 'cash'], panels: ['trend', 'expo', 'top', 'alerts', 'gst', 'cust', 'recent'] };
    const rows = []; let buf = [];
    const flush = () => { if (buf.length) { rows.push('<div class="drow ' + (rows.length === 0 && buf.length === 3 ? 'r2' : buf.length === 3 ? 'r3' : 'c' + buf.length) + '">' + buf.join('') + '</div>'); buf = []; } };
    lay.panels.forEach((id) => { if (!PN[id]) return; if (id === 'recent') { flush(); rows.push(PN[id]); } else { buf.push(PN[id]); if (buf.length === 3) flush(); } });
    flush();
    const custBtn = A.dash ? '<div class="dcrow"><button type="button" class="btn sm" data-act="dashCustom">⚙ Customize</button></div>' : '';
    return head + custBtn + (lay.kpis.length ? kpis(lay.kpis) : '') + rows.join('');
  };

  function voucherParticulars(v) {
    const n = (k) => E.nameOf(A.idx, k);
    switch (v.type) {
      case 'sale': case 'purchase': case 'cnote': case 'dnote': return A.partyName(v.partyId);
      case 'journal': return (v.entries || []).slice(0, 2).map((e) => n(e.acct)).join(', ') + ((v.entries || []).length > 2 ? ' …' : '');
      case 'receipt': return 'From ' + n(v.counter);
      case 'payment': return 'To ' + n(v.counter);
      case 'expense': return n(v.head) + (v.paidFrom && v.paidFrom[0] === 'p' ? ' · ' + n(v.paidFrom) : '');
      case 'contra': return n(v.from) + ' → ' + n(v.to);
    }
    return '';
  }
  A.voucherParticulars = voucherParticulars;

  // ---------- Voucher lists ----------
  const TYPE_BY_ROUTE = { sales: 'sale', purchases: 'purchase', receipts: 'receipt', payments: 'payment', expenses: 'expense', contra: 'contra', cnotes: 'cnote', dnotes: 'dnote', journals: 'journal' };
  const LIST_TITLE = { sale: 'Sales', purchase: 'Purchases', receipt: 'Receipts', payment: 'Payments', expense: 'Expenses', contra: 'Contra', cnote: 'Credit Notes', dnote: 'Debit Notes', journal: 'Journal Vouchers' };
  const NEW_LABEL = { sale: 'New sale invoice', purchase: 'New purchase bill', receipt: 'New receipt', payment: 'New payment', expense: 'New expense', contra: 'New contra entry', cnote: 'New credit note', dnote: 'New debit note', journal: 'New journal' };
  const LIST_SUB = { cnote: 'Sales returns and price adjustments given to customers. Reduces sales and GST payable.', dnote: 'Purchase returns and adjustments sent to suppliers. Reduces purchases and input credit.', journal: 'Adjustment entries between any ledgers or parties.', sale: 'Tax invoices raised to customers.', purchase: 'Bills received from suppliers, with input tax credit.', receipt: 'Money received from customers and others.', payment: 'Money paid to suppliers and others.', expense: 'Day-to-day business expenses.', contra: 'Cash deposits, withdrawals and bank-to-bank transfers.' };

  function listVouchers(type) {
    const f = A.ui.flt[type] || (A.ui.flt[type] = { q: '', party: '', month: '', status: '' });
    const { from, to } = E.fyRange(A.ui.fy);
    const bo = A.billOut(), t = today();
    let vs = A.idx.vouchers.filter((v) => v.type === type && v.date >= from && v.date <= to);
    if (f.month) vs = vs.filter((v) => v.date.slice(0, 7) === f.month);
    if (f.party) vs = vs.filter((v) => v.partyId === f.party || v.counter === 'p:' + f.party || v.paidFrom === 'p:' + f.party);
    if (f.q) { const q = f.q.toLowerCase(); vs = vs.filter((v) => (v.no + ' ' + (v.refNo || '') + ' ' + voucherParticulars(v) + ' ' + (v.narration || '')).toLowerCase().includes(q)); }
    if (f.status && bo.size) vs = vs.filter((v) => { const b = bo.get(v.id); if (!b) return false; return f.status === 'paid' ? b.out <= 0.005 : b.out > 0.005; });
    vs = vs.slice().reverse();
    const statusCell = (v) => {
      const b = bo.get(v.id); if (!b) return '';
      if (b.out <= 0.005) return chip('Paid', 'good');
      const late = v.dueDate && v.dueDate < t ? E.daysBetween(v.dueDate, t) : 0;
      return (b.paid > 0 ? chip('Partly paid', 'warn') : chip('Unpaid', '')) + (late ? ' ' + chip(late + 'd overdue', 'bad') : '');
    };
    const act = (v) => {
      const b = bo.get(v.id), open = b && b.out > 0.005;
      return '<div class="ra">' + (open && (v.type === 'sale' || v.type === 'purchase') ? '<button type="button" class="lnk" data-act="vSettle" data-id="' + v.id + '">' + (v.type === 'sale' ? 'Receive' : 'Pay') + '</button>' : '') + '<button type="button" class="lnk" data-act="vView" data-id="' + v.id + '">View</button><button type="button" class="lnk" data-act="vEdit" data-id="' + v.id + '">Edit</button><button type="button" class="lnk dng" data-act="vDel" data-id="' + v.id + '">Delete</button></div>';
    };
    let head, row;
    if (type === 'sale') { head = '<th>Date</th><th>Invoice no.</th><th>Customer</th><th class="n">Taxable</th><th class="n">GST</th><th class="n">Total</th><th>Status</th><th></th>'; row = (v) => '<td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + partyLink(v.partyId) + '</td><td class="n">' + fmt(v.taxable) + '</td><td class="n">' + fmt(v.tax) + '</td><td class="n b">' + fmt(v.total) + '</td><td>' + statusCell(v) + '</td><td>' + act(v) + '</td>'; }
    else if (type === 'purchase') { head = '<th>Date</th><th>Our ref</th><th>Supplier bill</th><th>Supplier</th><th class="n">Taxable</th><th class="n">GST</th><th class="n">Total</th><th>Status</th><th></th>'; row = (v) => '<td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + esc(v.refNo || '—') + '</td><td>' + partyLink(v.partyId) + '</td><td class="n">' + fmt(v.taxable) + '</td><td class="n">' + fmt(v.tax) + (v.itc === false ? ' <span class="muted" title="No input credit claimed">*</span>' : '') + '</td><td class="n b">' + fmt(v.total) + '</td><td>' + statusCell(v) + '</td><td>' + act(v) + '</td>'; }
    else if (type === 'receipt' || type === 'payment') { head = '<th>Date</th><th>Voucher no.</th><th>' + (type === 'receipt' ? 'Received from' : 'Paid to') + '</th><th>' + (type === 'receipt' ? 'Deposited in' : 'Paid from') + '</th><th>Reference</th><th class="n">TDS</th><th class="n">Amount</th><th></th>'; row = (v) => '<td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + (v.counter[0] === 'p' ? partyLink(v.counter.slice(2)) : esc(E.nameOf(A.idx, v.counter))) + '</td><td>' + esc(E.nameOf(A.idx, v.mode)) + '</td><td>' + esc(v.refNo || '—') + '</td><td class="n">' + (num(v.tds) ? fmt(v.tds) : '—') + '</td><td class="n b">' + fmt(v.amount) + '</td><td>' + act(v) + '</td>'; }
    else if (type === 'expense') { head = '<th>Date</th><th>Voucher no.</th><th>Expense head</th><th>Paid via</th><th class="n">Amount</th><th class="n">GST</th><th class="n">Total</th><th>Status</th><th></th>'; row = (v) => '<td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + esc(E.nameOf(A.idx, v.head)) + '</td><td>' + (v.paidFrom[0] === 'p' ? partyLink(v.paidFrom.slice(2)) : esc(E.nameOf(A.idx, v.paidFrom))) + '</td><td class="n">' + fmt(v.amount) + '</td><td class="n">' + fmt(v.tax) + '</td><td class="n b">' + fmt(v.total) + '</td><td>' + statusCell(v) + '</td><td>' + act(v) + '</td>'; }
    else if (type === 'cnote' || type === 'dnote') { head = '<th>Date</th><th>Note no.</th><th>' + (type === 'cnote' ? 'Customer' : 'Supplier') + '</th><th>Against</th><th class="n">Taxable</th><th class="n">GST</th><th class="n">Total</th><th></th>'; row = (v) => '<td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + partyLink(v.partyId) + '</td><td>' + esc(v.refNo || '—') + '</td><td class="n">' + fmt(v.taxable) + '</td><td class="n">' + fmt(v.tax) + '</td><td class="n b">' + fmt(v.total) + '</td><td>' + act(v) + '</td>'; }
    else if (type === 'journal') { head = '<th>Date</th><th>Voucher no.</th><th>Particulars</th><th>Narration</th><th class="n">Amount</th><th></th>'; row = (v) => '<td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + esc(voucherParticulars(v)) + '</td><td>' + esc(v.narration || '—') + '</td><td class="n b">' + fmt(E.voucherAmount(v)) + '</td><td>' + act(v) + '</td>'; }
    else { head = '<th>Date</th><th>Voucher no.</th><th>From</th><th>To</th><th>Reference</th><th class="n">Amount</th><th></th>'; row = (v) => '<td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + esc(E.nameOf(A.idx, v.from)) + '</td><td>' + esc(E.nameOf(A.idx, v.to)) + '</td><td>' + esc(v.refNo || v.narration || '—') + '</td><td class="n b">' + fmt(v.amount) + '</td><td>' + act(v) + '</td>'; }
    const total = r2(vs.reduce((s, v) => s + E.voucherAmount(v), 0));
    if (!vs.length) return empty('No ' + LIST_TITLE[type].toLowerCase() + ' found for ' + fyTxt() + (f.q || f.party || f.month || f.status ? ' with these filters' : '') + '.');
    return '<div class="listsum">' + vs.length + ' voucher' + (vs.length === 1 ? '' : 's') + ' · total <b>₹ ' + fmt(total) + '</b></div><div class="scroll"><table class="tbl"><thead><tr>' + head + '</tr></thead><tbody>' + vs.map((v) => '<tr>' + row(v) + '</tr>').join('') + '</tbody></table></div>';
  }

  function pVoucherList(type) {
    const f = A.ui.flt[type] || (A.ui.flt[type] = { q: '', party: '', month: '', status: '' });
    const partyType = type === 'sale' || type === 'cnote' ? 'Customer' : type === 'purchase' || type === 'dnote' ? 'Supplier' : null;
    const plist = A.S.parties.filter((p) => !partyType || p.type === partyType || p.type === 'Both').sort((a, b) => a.name.localeCompare(b.name));
    const hasStatus = type === 'sale' || type === 'purchase' || type === 'expense';
    const filters = '<div class="filters"><input type="search" id="f-q" data-f="q" data-t="' + type + '" placeholder="Search number, party or note" value="' + esc(f.q) + '" aria-label="Search">'
      + (type !== 'contra' && type !== 'expense' && type !== 'journal' ? '<select data-f="party" data-t="' + type + '" aria-label="Party"><option value="">All parties</option>' + opts(plist.map((p) => [p.id, p.name]), f.party) + '</select>' : '')
      + '<select data-f="month" data-t="' + type + '" aria-label="Month"><option value="">All months</option>' + opts(E.fyMonths(A.ui.fy).map((m) => [m.key, m.label]), f.month) + '</select>'
      + (hasStatus ? '<select data-f="status" data-t="' + type + '" aria-label="Status"><option value="">Any status</option>' + opts([['open', 'Outstanding'], ['paid', 'Settled']], f.status) + '</select>' : '') + '</div>';
    return pageHead(LIST_TITLE[type], LIST_SUB[type] + ' · ' + fyTxt(), '<button type="button" class="btn pri" data-act="newV" data-t="' + type + '">＋ ' + NEW_LABEL[type] + '</button>' + (type === 'purchase' || type === 'expense' ? '<button type="button" class="btn" data-act="scanBill">📷 Scan bill</button>' : '')) + panel('', filters + '<div id="listArea">' + listVouchers(type) + '</div>');
  }
  Object.keys(TYPE_BY_ROUTE).forEach((r) => { A.pages[r] = () => pVoucherList(TYPE_BY_ROUTE[r]); });
  // ---------- purchase orders ----------
  const PO_CHIP = { Open: '', 'Partly received': 'warn', Received: 'good', Closed: '', Cancelled: 'bad' };
  A.poStatusChip = (o, pr) => { const t = today(); const late = pr.live && o.expected && o.expected < t ? E.daysBetween(o.expected, t) : 0; return chip(pr.status, PO_CHIP[pr.status]) + (late ? ' ' + chip(late + 'd late', 'bad') : ''); };
  function listPOs() {
    const f = A.ui.flt.po || (A.ui.flt.po = { q: '', party: '', status: '' });
    const { from, to } = E.fyRange(A.ui.fy);
    let rows = (A.S.pos || []).filter((o) => o.type !== 'quote' && o.date >= from && o.date <= to).map((o) => ({ o, pr: E.poProgress(A.S, o) }));
    if (f.party) rows = rows.filter((r) => r.o.partyId === f.party);
    if (f.q) { const q = f.q.toLowerCase(); rows = rows.filter((r) => (r.o.no + ' ' + (r.o.refNo || '') + ' ' + (A.idx.partyById.get(r.o.partyId) || {}).name + ' ' + (r.o.narration || '') + ' ' + r.o.lines.map((l) => l.desc).join(' ')).toLowerCase().includes(q)); }
    if (f.status) rows = rows.filter((r) => (f.status === 'live' ? r.pr.live : r.pr.status === f.status));
    rows.sort((a, b) => (a.o.date < b.o.date ? 1 : a.o.date > b.o.date ? -1 : (a.o.ts || 0) < (b.o.ts || 0) ? 1 : -1));
    if (!rows.length) return empty('No purchase orders found for ' + fyTxt() + (f.q || f.party || f.status ? ' with these filters' : '') + '.');
    const live = rows.filter((r) => r.pr.live), pend = r2(live.reduce((s, r) => s + r.o.total * (1 - r.pr.pct / 100), 0)), total = r2(rows.reduce((s, r) => s + r.o.total, 0));
    const act = (r) => '<div class="ra"><button type="button" class="lnk" data-act="poView" data-id="' + r.o.id + '">View</button>' + (r.pr.live ? '<button type="button" class="lnk" data-act="poRecv" data-id="' + r.o.id + '">Receive</button>' : '') + '<button type="button" class="lnk" data-act="poEdit" data-id="' + r.o.id + '">Edit</button><button type="button" class="lnk dng" data-act="poDel" data-id="' + r.o.id + '">Delete</button></div>';
    return '<div class="listsum">' + rows.length + ' order' + (rows.length === 1 ? '' : 's') + ' · total <b>₹ ' + fmt(total) + '</b> · waiting for delivery <b>' + live.length + '</b> (≈ ₹ ' + fmt(pend) + ')</div><div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>PO no.</th><th>Supplier</th><th>Expected</th><th class="n">Total</th><th>Received</th><th>Status</th><th></th></tr></thead><tbody>'
      + rows.map((r) => '<tr><td>' + fdate(r.o.date) + '</td><td><button type="button" class="lnk" data-act="poView" data-id="' + r.o.id + '">' + esc(r.o.no) + '</button></td><td>' + partyLink(r.o.partyId) + '</td><td>' + (r.o.expected ? fdate(r.o.expected) : '—') + '</td><td class="n b">' + fmt(r.o.total) + '</td><td><div class="share"><div class="meter"><i style="width:' + r.pr.pct + '%"></i></div><small>' + r.pr.pct + '%</small></div></td><td>' + A.poStatusChip(r.o, r.pr) + '</td><td>' + act(r) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  A.pages.po = function () {
    const f = A.ui.flt.po || (A.ui.flt.po = { q: '', party: '', status: '' });
    const plist = A.S.parties.filter((p) => p.type === 'Supplier' || p.type === 'Both').sort((a, b) => a.name.localeCompare(b.name));
    const filters = '<div class="filters"><input type="search" data-f="q" data-t="po" placeholder="Search PO number, supplier or item" value="' + esc(f.q) + '" aria-label="Search">'
      + '<select data-f="party" data-t="po" aria-label="Supplier"><option value="">All suppliers</option>' + opts(plist.map((p) => [p.id, p.name]), f.party) + '</select>'
      + '<select data-f="status" data-t="po" aria-label="Status"><option value="">Any status</option>' + opts([['live', 'Waiting for delivery'], ['Received', 'Received'], ['Closed', 'Closed'], ['Cancelled', 'Cancelled']], f.status) + '</select></div>';
    return pageHead('Purchase Orders', 'Orders sent to suppliers · no effect on accounts until the bill arrives · ' + fyTxt(), '<button type="button" class="btn pri" data-act="newPO">＋ New purchase order</button>') + panel('', filters + '<div id="listArea">' + listPOs() + '</div>');
  };
  A.listArea = (type) => (type === 'po' ? listPOs() : listVouchers(type));

  // ---------- Day book ----------
  A.pages.daybook = function () {
    const f = A.ui.flt.day || (A.ui.flt.day = { q: '', month: '' });
    const chips = ['all', 'sale', 'purchase', 'receipt', 'payment', 'expense', 'contra', 'cnote', 'dnote', 'journal'].map((t) => '<button type="button" class="seg ' + (A.ui.dayType === t ? 'on' : '') + '" data-act="dayType" data-t="' + t + '">' + (t === 'all' ? 'All' : E.TYPE_LABEL[t]) + '</button>').join('');
    const filters = '<div class="filters"><input type="search" data-f="q" data-t="day" placeholder="Search number, party or note" value="' + esc(f.q) + '" aria-label="Search"><select data-f="month" data-t="day" aria-label="Month"><option value="">All months</option>' + opts(E.fyMonths(A.ui.fy).map((m) => [m.key, m.label]), f.month) + '</select></div><div class="segs">' + chips + '</div>';
    return pageHead('Day Book', 'Every voucher in date order · ' + fyTxt(), '') + panel('', filters + '<div id="listArea">' + dayList() + '</div>');
  };
  function dayList() {
    const f = A.ui.flt.day || {}, { from, to } = E.fyRange(A.ui.fy);
    let vs = A.idx.vouchers.filter((v) => v.date >= from && v.date <= to);
    if (A.ui.dayType !== 'all') vs = vs.filter((v) => v.type === A.ui.dayType);
    if (f.month) vs = vs.filter((v) => v.date.slice(0, 7) === f.month);
    if (f.q) { const q = f.q.toLowerCase(); vs = vs.filter((v) => (v.no + ' ' + (v.refNo || '') + ' ' + voucherParticulars(v) + ' ' + (v.narration || '')).toLowerCase().includes(q)); }
    if (!vs.length) return empty('No vouchers match.');
    const total = r2(vs.reduce((s, v) => s + E.voucherAmount(v), 0));
    return '<div class="listsum">' + vs.length + ' vouchers · total value <b>₹ ' + fmt(total) + '</b></div><div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Voucher no.</th><th>Particulars</th><th class="n">Amount</th><th></th></tr></thead><tbody>' + vs.slice().reverse().map((v) => '<tr><td>' + fdate(v.date) + '</td><td>' + typeChip(v.type) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + esc(voucherParticulars(v)) + '</td><td class="n b">' + fmt(E.voucherAmount(v)) + '</td><td><div class="ra"><button type="button" class="lnk" data-act="vEdit" data-id="' + v.id + '">Edit</button><button type="button" class="lnk dng" data-act="vDel" data-id="' + v.id + '">Delete</button></div></td></tr>').join('') + '</tbody></table></div>';
  }
  A.dayList = dayList;

  // ---------- Parties ----------
  const TRADE_LABEL = { Wholesale: 'Wholesale', Retail: 'Retail', Supply: 'Supply' };
  const tradeChip = (p) => (p && p.tradeType ? ' ' + chip(TRADE_LABEL[p.tradeType] || p.tradeType, p.tradeType === 'Wholesale' ? 'good' : '') : '');
  A.tradeChip = tradeChip;
  function partyListHTML() {
    const q = A.ui.partyQ.toLowerCase(), t = A.ui.partyT, st = A.stats();
    let ps = st.parties.filter((x) => (t === 'all' || (t === 'ws' ? x.p.tradeType === 'Wholesale' : t === 'cust' ? x.p.type !== 'Supplier' : x.p.type !== 'Customer')) && (!q || (x.p.name + ' ' + x.p.gstin + ' ' + x.p.city + ' ' + x.p.phone).toLowerCase().includes(q)));
    ps = ps.sort((a, b) => a.p.name.localeCompare(b.p.name));
    if (!ps.length) return empty(A.S.parties.length ? 'No party matches.' : 'No parties yet. Add your first customer or supplier.');
    return '<div class="scroll"><table class="tbl"><thead><tr><th>Party</th><th>Type</th><th>GSTIN</th><th>City</th><th>Phone</th><th class="n">Credit days</th><th class="n">Balance</th><th></th></tr></thead><tbody>' + ps.map((x) => '<tr><td><a class="lnk b" href="#party-' + x.p.id + '">' + esc(x.p.name) + '</a></td><td>' + chip(x.p.type, x.p.type === 'Customer' ? 'cust' : x.p.type === 'Supplier' ? 'supp' : '') + tradeChip(x.p) + '</td><td class="mono">' + esc(x.p.gstin || '—') + '</td><td>' + esc(x.p.city || '—') + '</td><td>' + esc(x.p.phone || '—') + '</td><td class="n">' + num(x.p.creditDays) + '</td><td class="n">' + dc(x.bal) + '</td><td><div class="ra"><a class="lnk" href="#party-' + x.p.id + '">Profile</a><button type="button" class="lnk" data-act="goLedger" data-id="' + x.p.id + '">Ledger</button></div></td></tr>').join('') + '</tbody></table></div>';
  }
  A.partyList = partyListHTML;
  A.pages.parties = function () {
    const seg = (v, l) => '<button type="button" class="seg ' + (A.ui.partyT === v ? 'on' : '') + '" data-act="partyT" data-t="' + v + '">' + l + '</button>';
    return pageHead('Party Profiles', 'Customers and suppliers with GST, credit terms and balances.', '<button type="button" class="btn pri" data-act="newParty">＋ New party</button>')
      + panel('', '<div class="filters"><input type="search" data-f="partyQ" placeholder="Search name, GSTIN, city or phone" value="' + esc(A.ui.partyQ) + '" aria-label="Search parties"></div><div class="segs">' + seg('all', 'All') + seg('cust', 'Customers') + seg('supp', 'Suppliers') + seg('ws', 'Wholesale') + '</div><div id="listArea">' + partyListHTML() + '</div>');
  };

  A.pages.partyProfile = function (id) {
    const S = A.S, p = A.idx.partyById.get(id);
    if (!p) return pageHead('Party not found', '', '<a class="btn" href="#parties">Back to parties</a>');
    const { from, to } = E.fyRange(A.ui.fy), asOf = A.asOf(), key = 'p:' + id;
    const bal = E.balanceAt(A.idx, key, to);
    const kind = E.partyKind(p, bal) === 'debtor' ? 'Dr' : 'Cr';
    const ag = E.ageing(S, A.idx, id, kind, asOf);
    const inFY = (v) => v.date >= from && v.date <= to;
    const sum = (type, fn) => r2(S.vouchers.filter((v) => v.type === type && inFY(v) && fn(v)).reduce((s, v) => s + E.voucherAmount(v), 0));
    const sales = sum('sale', (v) => v.partyId === id), purch = sum('purchase', (v) => v.partyId === id), rec = sum('receipt', (v) => v.counter === key), pay = sum('payment', (v) => v.counter === key);
    const bills = E.partyBills(S, A.idx, id, asOf).bills;
    const bt = bills.length ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th>Type</th><th class="n">Bill amount</th><th class="n">Outstanding</th><th>Age</th></tr></thead><tbody>' + bills.sort((a, b) => (a.date < b.date ? -1 : 1)).map((b) => { const d = E.daysBetween(b.due, asOf); return '<tr><td>' + (b.type === 'opening' ? esc(b.no) : viewBtn(b.ref, b.no)) + '</td><td>' + fdate(b.date) + '</td><td>' + fdate(b.due) + '</td><td>' + chip(b.side === 'Dr' ? 'Receivable' : 'Payable', b.side === 'Dr' ? 'cust' : 'supp') + '</td><td class="n">' + fmt(b.amount) + '</td><td class="n b">' + fmt(b.out) + '</td><td>' + (d > 0 ? chip(d + 'd overdue', 'bad') : chip('Not due', 'good')) + '</td></tr>'; }).join('') + '</tbody></table></div>' : empty('No outstanding bills.');
    const recent = A.idx.rows.filter((r) => r.acct === key).slice(-8).reverse();
    const rt = recent.length ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>Date</th><th>Type</th><th>No.</th><th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>' + recent.map((r) => '<tr><td>' + fdate(r.date) + '</td><td>' + typeChip(r.type) + '</td><td>' + viewBtn(r.vid, r.no) + '</td><td class="n">' + (r.dr ? fmt(r.dr) : '') + '</td><td class="n">' + (r.cr ? fmt(r.cr) : '') + '</td></tr>').join('') + '</tbody></table></div>' : empty('No transactions yet.');
    const kv = (k, v) => v ? '<div class="kv"><dt>' + k + '</dt><dd>' + v + '</dd></div>' : '';
    const addr = [p.address, [p.city, p.state, p.pin].filter(Boolean).join(', ')].filter(Boolean).map(esc).join('<br>');
    const det = '<dl class="kvs">' + kv('GSTIN', p.gstin ? '<span class="mono">' + esc(p.gstin) + '</span>' : '') + kv('PAN', p.pan ? '<span class="mono">' + esc(p.pan) + '</span>' : '') + kv('State', p.state ? esc(p.state) + ' (' + esc(p.stateCode) + ')' : '') + kv('Contact', esc(p.contactPerson)) + kv('Phone', esc(p.phone)) + kv('Email', esc(p.email)) + kv('Address', addr) + kv('Trade type', p.tradeType ? esc(TRADE_LABEL[p.tradeType] || p.tradeType) + (p.tradeType === 'Wholesale' && (num(p.defTd) || num(p.defSch)) ? ' · default trade discount ' + num(p.defTd) + '%, scheme ' + num(p.defSch) + '%' : '') : '') + kv('Credit terms', num(p.creditDays) + ' days' + (num(p.creditLimit) ? ' · limit ₹ ' + fmt(p.creditLimit) : '')) + kv('Opening balance', num(p.opening) ? fmt(p.opening) + ' ' + p.openingType : '') + kv('Bank', [p.bankName, p.bankAcc, p.ifsc].filter(Boolean).map(esc).join(' · ')) + kv('Notes', esc(p.notes)) + '</dl>';
    const over = p.creditLimit && kind === 'Dr' && bal > num(p.creditLimit);
    const acts = '<button type="button" class="btn" data-act="goLedger" data-id="' + id + '">Open ledger</button><button type="button" class="btn" data-act="partyStatement" data-id="' + id + '">⬇ Statement PDF</button>' + (p.type !== 'Supplier' ? '<button type="button" class="btn" data-act="newVParty" data-t="sale" data-id="' + id + '">New sale</button><button type="button" class="btn" data-act="newVParty" data-t="receipt" data-id="' + id + '">Receipt</button>' : '') + (p.type !== 'Customer' ? '<button type="button" class="btn" data-act="newVParty" data-t="purchase" data-id="' + id + '">New purchase</button><button type="button" class="btn" data-act="newVParty" data-t="payment" data-id="' + id + '">Payment</button>' : '') + '<button type="button" class="btn pri" data-act="editParty" data-id="' + id + '">Edit profile</button>';
    return '<a class="back" href="#parties">‹ Party Profiles</a>' + pageHead(esc(p.name), chip(p.type, p.type === 'Customer' ? 'cust' : p.type === 'Supplier' ? 'supp' : '') + (p.gstin ? ' <span class="mono">' + esc(p.gstin) + '</span>' : ' <span class="muted">No GSTIN</span>') + (over ? ' ' + chip('Over credit limit', 'bad') : ''), acts)
      + '<div class="tiles">' + tile('Closing balance', dc(bal), fyTxt() + (bal > 0 ? ' · receivable' : bal < 0 ? ' · payable' : ''))
      + tile('Overdue', '₹ ' + fmt(ag.overdue), ag.overdue ? 'Past due as on ' + fdate(asOf) : 'Nothing overdue', ag.overdue ? 'neg' : '')
      + tile(p.type === 'Supplier' ? 'Purchases' : 'Sales', '₹ ' + fmt(p.type === 'Supplier' ? purch : sales), fyTxt() + ' · incl. GST')
      + tile(p.type === 'Supplier' ? 'Paid' : 'Received', '₹ ' + fmt(p.type === 'Supplier' ? pay : rec), fyTxt()) + '</div>'
      + '<div class="cols2 prof">' + panel('Details', det) + '<div class="stack">' + panel('Outstanding bills', bt) + panel('Recent transactions', rt, '<button type="button" class="lnk" data-act="goLedger" data-id="' + id + '">Full ledger</button>') + '</div></div>';
  };

  // ---------- Ledger ----------
  A.ledgerOptions = function (sel) {
    const S = A.S;
    const ps = (type) => S.parties.filter((p) => type(p)).sort((a, b) => a.name.localeCompare(b.name)).map((p) => ['p:' + p.id, p.name]);
    let h = '<optgroup label="Customers">' + opts(ps((p) => p.type === 'Customer'), sel) + '</optgroup><optgroup label="Suppliers">' + opts(ps((p) => p.type === 'Supplier'), sel) + '</optgroup><optgroup label="Both">' + opts(ps((p) => p.type === 'Both'), sel) + '</optgroup>';
    E.GROUP_ORDER.forEach((g) => { const l = S.accounts.filter((a) => a.group === g).map((a) => ['a:' + a.id, a.name]); if (l.length) h += '<optgroup label="' + esc(g) + '">' + opts(l, sel) + '</optgroup>'; });
    return h;
  };
  A.pages.ledger = function () {
    const S = A.S, L = A.ui.led, r = E.fyRange(A.ui.fy);
    if (!L.key || (L.key[0] === 'p' ? !A.idx.partyById.has(L.key.slice(2)) : !A.idx.acctById.has(L.key.slice(2)))) {
      const withTx = S.parties.find((p) => A.idx.byAcct.has('p:' + p.id)) || S.parties[0];
      L.key = withTx ? 'p:' + withTx.id : 'a:cash';
    }
    if (!L.from || L.fy !== A.ui.fy) { L.from = r.from; L.to = r.to; L.fy = A.ui.fy; }
    const controls = '<div class="filters"><label class="fld grow"><span>Ledger</span><select data-f="ledKey" id="ledKey">' + A.ledgerOptions(L.key) + '</select></label><label class="fld"><span>From</span><input type="date" data-f="ledFrom" value="' + L.from + '"></label><label class="fld"><span>To</span><input type="date" data-f="ledTo" value="' + L.to + '"></label></div>';
    return pageHead('Party Ledger', 'Account statement with running balance. Choose a party or any ledger.', '<button type="button" class="btn pri" data-act="ledPdf">⬇ Download PDF</button><button type="button" class="btn" data-act="ledPrint">🖨 Print</button><button type="button" class="btn" data-act="ledWa">WhatsApp</button><button type="button" class="btn" data-act="csv" data-k="ledger">Download Excel (CSV)</button>') + panel('', controls + '<div id="listArea">' + ledgerHTML() + '</div>');
  };
  function ledgerHTML() {
    const L = A.ui.led, S = A.S, key = L.key;
    const led = E.ledger(S, A.idx, key, L.from, L.to);
    const isP = key[0] === 'p', p = isP ? A.idx.partyById.get(key.slice(2)) : null;
    const head = p ? '<div class="ledhead"><b>' + esc(p.name) + '</b>' + tradeChip(p) + (p.gstin ? ' · <span class="mono">' + esc(p.gstin) + '</span>' : '') + (p.phone ? ' · ' + esc(p.phone) : '') + (p.city ? ' · ' + esc(p.city) : '') + '</div>' : '<div class="ledhead"><b>' + esc(E.nameOf(A.idx, key)) + '</b></div>';
    const rows = led.rows.map((r) => '<tr><td>' + fdate(r.date) + '</td><td>' + esc(r.particulars) + (r.narration ? '<div class="muted sm">' + esc(r.narration) + '</div>' : '') + '</td><td>' + typeChip(r.type) + '</td><td>' + viewBtn(r.vid, r.no) + '</td><td class="n">' + (r.dr ? fmt(r.dr) : '') + '</td><td class="n">' + (r.cr ? fmt(r.cr) : '') + '</td><td class="n">' + dc(r.bal) + '</td></tr>').join('');
    return head + '<div class="scroll"><table class="tbl ledger"><thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>Voucher</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Balance</th></tr></thead><tbody><tr class="open"><td></td><td colspan="5"><i>Opening balance</i></td><td class="n">' + dc(led.opening) + '</td></tr>' + (rows || '<tr><td colspan="7">' + empty('No transactions in this period.') + '</td></tr>') + '</tbody><tfoot><tr><td></td><td colspan="3">Total for period</td><td class="n">' + fmt(led.dr) + '</td><td class="n">' + fmt(led.cr) + '</td><td></td></tr><tr class="grand"><td></td><td colspan="5">Closing balance</td><td class="n">' + dc(led.closing) + '</td></tr></tfoot></table></div>';
  }
  A.ledgerHTML = ledgerHTML;

  // ---------- Debtors / Creditors ----------
  function outstandingRows(kind) {
    const S = A.S, st = A.stats(), asOf = st.asOf;
    return st.parties.filter((x) => (kind === 'Dr' ? x.kind === 'debtor' : x.kind === 'creditor')).map((x) => ({ p: x.p, bal: x.bal, a: E.ageing(S, A.idx, x.p.id, kind, asOf) })).filter((r) => Math.abs(r.bal) > 0.004 || r.a.gross > 0.004).sort((a, b) => b.a.net - a.a.net);
  }
  function pOutstanding(kind) {
    const rows = outstandingRows(kind), st = A.stats();
    const T = { b: [0, 0, 0, 0, 0], adv: 0, net: 0, over: 0 };
    rows.forEach((r) => { r.a.buckets.forEach((x, i) => { T.b[i] += x; }); T.adv += r.a.advance; T.net += r.a.net; T.over += r.a.overdue; });
    const deb = kind === 'Dr', title = deb ? 'Sundry Debtors' : 'Sundry Creditors';
    const breach = deb ? rows.filter((r) => num(r.p.creditLimit) && r.a.net > num(r.p.creditLimit)).length : 0;
    const bar = T.b.reduce((s, x) => s + x, 0) > 0 ? '<div class="agebar" role="img" aria-label="Ageing split">' + T.b.map((x, i) => '<i class="ag' + i + '" style="flex:' + Math.max(x, 0) + '" title="' + ['Not due', '1-30 days', '31-60 days', '61-90 days', 'Over 90 days'][i] + ': ₹' + fmt(x) + '"></i>').join('') + '</div><div class="legend ageleg"><span><i class="sw ag0"></i>Not due</span><span><i class="sw ag1"></i>1–30</span><span><i class="sw ag2"></i>31–60</span><span><i class="sw ag3"></i>61–90</span><span><i class="sw ag4"></i>90+ days</span></div>' : '';
    const body = rows.length ? '<div class="scroll"><table class="tbl"><thead><tr><th>Party</th><th class="n">Not due</th><th class="n">1–30</th><th class="n">31–60</th><th class="n">61–90</th><th class="n">90+</th><th class="n">' + (deb ? 'Advance / on a/c' : 'Advance paid') + '</th><th class="n">Net ' + (deb ? 'receivable' : 'payable') + '</th><th></th></tr></thead><tbody>' + rows.map((r) => '<tr><td><a class="lnk b" href="#party-' + r.p.id + '">' + esc(r.p.name) + '</a>' + (deb && num(r.p.creditLimit) && r.a.net > num(r.p.creditLimit) ? ' ' + chip('Over limit', 'bad') : '') + '<div class="muted sm">' + num(r.p.creditDays) + ' days credit</div></td>' + r.a.buckets.map((x, i) => '<td class="n' + (i >= 3 && x ? ' red' : '') + '">' + (x ? fmt(x) : '—') + '</td>').join('') + '<td class="n">' + (r.a.advance ? fmt(r.a.advance) : '—') + '</td><td class="n b">' + fmt(r.a.net) + '</td><td><div class="ra"><button type="button" class="lnk" data-act="goLedger" data-id="' + r.p.id + '">Ledger</button><button type="button" class="lnk" data-act="newVParty" data-t="' + (deb ? 'receipt' : 'payment') + '" data-id="' + r.p.id + '">' + (deb ? 'Receive' : 'Pay') + '</button></div></td></tr>').join('') + '</tbody><tfoot><tr class="grand"><td>Total</td><td></td>' + T.b.map((x) => '<td class="n">' + fmt(x) + '</td>').join('') + '<td class="n">' + fmt(T.adv) + '</td><td class="n">' + fmt(T.net) + '</td><td></td></tr></tfoot></table></div>' : empty('No outstanding ' + (deb ? 'receivables' : 'payables') + '.');
    return pageHead(title, 'Ageing by due date as on ' + fdate(st.asOf) + '. Customers get credit days from their profile.', A.repBtns(deb ? 'debtors' : 'creditors') + '<button type="button" class="btn" data-act="csv" data-k="' + (deb ? 'debtors' : 'creditors') + '">Download CSV</button>')
      + '<div class="tiles t4">' + tile(deb ? 'Total receivable' : 'Total payable', '₹ ' + fmt(T.net), rows.length + ' part' + (rows.length === 1 ? 'y' : 'ies')) + tile('Overdue', '₹ ' + fmt(T.over), T.net > 0 ? Math.round(T.over / T.net * 100) + '% of total' : '', T.over ? 'neg' : '') + tile('Over 90 days', '₹ ' + fmt(T.b[4]), '', T.b[4] ? 'neg' : '') + (deb ? tile('Over credit limit', String(breach), 'parties', breach ? 'neg' : '') : tile('Not yet due', '₹ ' + fmt(T.b[0]), 'Can wait')) + '</div>'
      + panel('', bar + body);
  }
  A.pages.debtors = () => pOutstanding('Dr');
  A.pages.creditors = () => pOutstanding('Cr');
  A.outstandingRows = outstandingRows;

  // ---------- Profit & Loss ----------
  A.pages.pnl = function () {
    const P = E.pnl(A.S, A.idx, A.ui.fy);
    const ln = (l) => '<tr class="l"><td class="in">' + dl(esc(l.name), { k: 'a:' + l.id }) + '</td><td class="n">' + fmt(l.amt) + '</td></tr>';
    const sub = (t, a, cls) => '<tr class="sub ' + (cls || '') + '"><td>' + t + '</td><td class="n">' + fmt(a) + '</td></tr>';
    const hd = (t) => '<tr class="sec"><td colspan="2">' + t + '</td></tr>';
    const stockRow = (label, val) => '<tr class="l"><td class="in">' + dl(label, { r: 'inventory' }) + '</td><td class="n">' + fmt(val) + '</td></tr>';
    const trading = '<table class="tbl stmt"><tbody>' + hd('Income')
      + P.sales.map(ln).join('') + P.dinc.map(ln).join('') + stockRow('Closing stock', P.closing) + sub('Total income', P.trCr)
      + hd('Cost of goods')
      + stockRow('Opening stock', P.opening) + P.purch.map(ln).join('') + P.dexp.map(ln).join('') + sub('Total cost', P.trDr)
      + sub(P.gross >= 0 ? 'Gross profit' : 'Gross loss', P.gross, 'grand') + '</tbody></table>';
    const iTotal = r2(P.iexp.reduce((s, l) => s + l.amt, 0)), iInc = r2(P.iinc.reduce((s, l) => s + l.amt, 0));
    const pl = '<table class="tbl stmt"><tbody>' + sub('Gross profit brought down', P.gross)
      + (P.iinc.length ? hd('Other income') + P.iinc.map(ln).join('') + sub('Total other income', iInc) : '')
      + hd('Operating expenses') + (P.iexp.length ? P.iexp.map(ln).join('') : '<tr class="l"><td class="in muted">No expenses recorded</td><td></td></tr>') + sub('Total expenses', iTotal)
      + sub(P.net >= 0 ? 'Net profit' : 'Net loss', P.net, 'grand') + '</tbody></table>';
    const stock = '<div class="stockbox"><label class="fld"><span>Closing stock value on ' + fdate(E.fyRange(A.ui.fy).to) + '</span><input type="number" step="any" id="closingStock" data-f="closingStock" value="' + (P.closingEntered ? A.S.stock.closing[A.ui.fy] : '') + '" placeholder="' + fmt(P.closing) + '"></label><small>Count your stock at year end and enter its value. Left blank, it is assumed equal to opening stock (' + fmt(P.opening) + ').</small></div>';
    return pageHead('Profit & Loss', 'Trading and profit and loss account · ' + fyTxt(), A.repBtns('pnl') + '<button type="button" class="btn" data-act="csv" data-k="pnl">Download CSV</button>')
      + '<div class="tiles t4">' + tile('Turnover', '₹ ' + fmt(P.turnover), 'Sales before GST') + tile('Gross profit', '₹ ' + fmt(P.gross), P.grossPct.toFixed(1) + '% of sales', P.gross < 0 ? 'neg' : '') + tile('Operating expenses', '₹ ' + fmt(iTotal), 'Indirect expenses') + tile(P.net >= 0 ? 'Net profit' : 'Net loss', '₹ ' + fmt(P.net), P.netPct.toFixed(1) + '% of sales', P.net < 0 ? 'neg' : '') + '</div>'
      + panel('Stock', stock) + '<div class="cols2">' + panel('Trading account', trading) + panel('Profit and loss account', pl) + '</div>';
  };

  // ---------- Balance sheet ----------
  A.pages['balance-sheet'] = function () {
    const B = E.balanceSheet(A.S, A.idx, A.ui.fy);
    const side = (secs, total, label) => '<table class="tbl stmt"><thead><tr><th>' + label + '</th><th class="n">₹</th></tr></thead><tbody>' + (secs.length ? secs.map((s) => '<tr class="sec"><td>' + (E.GROUPS[s.section] ? dl(esc(s.section), { g: s.section, scope: 'bs' }) : esc(s.section)) + '</td><td class="n">' + (s.lines.length > 1 ? fmt(s.total) : '') + '</td></tr>' + s.lines.map((l) => '<tr class="l"><td class="in">' + (l.key ? dl(esc(l.name), { k: l.key }) : l.link ? dl(esc(l.name), { g: l.link, scope: 'bs' }) : l.go ? dl(esc(l.name), { r: l.go }) : esc(l.name)) + '</td><td class="n">' + fmt(l.amt) + '</td></tr>').join('')).join('') : '<tr><td colspan="2">' + empty('Nothing to show.') + '</td></tr>') + '</tbody><tfoot><tr class="grand"><td>Total</td><td class="n">' + fmt(total) + '</td></tr></tfoot></table>';
    const status = B.tally ? chip('Balance sheet tallies', 'good') : chip('Difference ' + fmt(B.liabTotal - B.assetTotal), 'bad');
    const warn = Math.abs(B.openingDiff) > 0.005 ? '<div class="note bad">Opening balances do not tally by ₹ ' + fmt(Math.abs(B.openingDiff)) + '. The difference is shown on the liabilities side. Correct it in Ledgers (capital or opening balances) or in Company Profile (opening stock).</div>' : '';
    return pageHead('Balance Sheet', 'As on ' + fdate(B.to) + ' · ' + fyTxt() + ' ' + status, A.repBtns('bs') + '<button type="button" class="btn" data-act="csv" data-k="bs">Download CSV</button>') + warn
      + '<div class="cols2">' + panel('', side(B.liab, B.liabTotal, 'Liabilities and capital')) + panel('', side(B.assets, B.assetTotal, 'Assets')) + '</div>';
  };

  // ---------- Trial balance ----------
  A.pages['trial-balance'] = function () {
    const T = E.trialBalance(A.S, A.idx, A.ui.fy);
    let g = null, rows = '';
    T.rows.forEach((r) => { if (r.group !== g) { g = r.group; rows += '<tr class="sec"><td colspan="3">' + (E.GROUPS[g] || g === 'Sundry Debtors' || g === 'Sundry Creditors' ? dl(esc(g), { g, scope: 'tb' }) : esc(g)) + '</td></tr>'; } rows += '<tr class="l"><td class="in">' + (r.key ? dl(esc(r.name), { k: r.key }) : r.link ? dl(esc(r.name), { g: r.link, scope: 'tb' }) : r.go ? dl(esc(r.name), { r: r.go }) : esc(r.name)) + '</td><td class="n">' + (r.dr ? fmt(r.dr) : '') + '</td><td class="n">' + (r.cr ? fmt(r.cr) : '') + '</td></tr>'; });
    return pageHead('Trial Balance', 'Debit and credit totals of every ledger · ' + fyTxt() + ' ' + (T.tally ? chip('Debits equal credits', 'good') : chip('Does not tally', 'bad')), A.repBtns('tb') + '<button type="button" class="btn" data-act="csv" data-k="tb">Download CSV</button>')
      + panel('', '<div class="scroll"><table class="tbl stmt"><thead><tr><th>Ledger</th><th class="n">Debit ₹</th><th class="n">Credit ₹</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr class="grand"><td>Total</td><td class="n">' + fmt(T.dr) + '</td><td class="n">' + fmt(T.cr) + '</td></tr></tfoot></table></div>');
  };

  // ---------- Taxation ----------
  const TAX_TABS = [['reg', 'Registration'], ['gst', 'GST summary'], ['gstr1', 'GSTR-1'], ['gstr3b', 'GSTR-3B'], ['sreg', 'Sales register'], ['preg', 'Purchase register'], ['hsn', 'Rates & HSN'], ['tds', 'TDS']];
  A.pages.taxation = function () {
    const tabs = '<div class="segs">' + TAX_TABS.map((t) => '<button type="button" class="seg ' + (A.ui.tax === t[0] ? 'on' : '') + '" data-act="taxTab" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
    return pageHead('Taxation', 'GST and TDS details · ' + fyTxt(), A.ui.tax === 'reg' ? '' : A.ui.tax === 'gstr1' || A.ui.tax === 'gstr3b' ? '<button type="button" class="btn" data-act="gstrCsv" data-t="' + A.ui.tax + '">Download CSV</button>' + (A.ui.tax === 'gstr1' ? '<button type="button" class="btn" data-act="gstrJson">Download JSON</button>' : '') : A.repBtns('tax-' + A.ui.tax) + '<button type="button" class="btn" data-act="csv" data-k="tax-' + A.ui.tax + '">Download CSV</button>') + tabs + '<div id="taxBody">' + taxBody() + '</div>';
  };
  function taxBody() {
    const S = A.S, sy = A.ui.fy, { from, to } = E.fyRange(sy), tab = A.ui.tax;
    if (tab === 'reg') {
      const t = S.tax, st = E.stateName(S.company.stateCode);
      const spec = [
        { k: 'gstin', l: 'GSTIN', ph: '06ABCDE1234F1Z5', a: ' maxlength="15" autocapitalize="characters"', h: 'Printed on your invoices. 15 characters.' },
        { k: 'pan', l: 'PAN', ph: 'ABCDE1234F', a: ' maxlength="10" autocapitalize="characters"' },
        { k: 'tan', l: 'TAN', ph: 'DELA12345B', a: ' maxlength="10" autocapitalize="characters"', h: 'Needed to deduct and deposit TDS.' },
        { k: 'regType', l: 'GST registration type', t: 'select', o: ['Regular', 'Composition', 'Unregistered'] },
        { k: 'filing', l: 'Return filing frequency', t: 'select', o: ['Monthly', 'Quarterly (QRMP)'] },
        { k: 'regDate', l: 'GST registration date', t: 'date' },
        { k: 'defaultGst', l: 'Default GST rate on new items', t: 'select', o: [['0', '0%'], ['5', '5%'], ['12', '12%'], ['18', '18%'], ['28', '28%']] },
      ];
      return panel('Registration details', '<form id="taxForm" autocomplete="off"><div class="grid g3">' + fields(spec, t) + '</div><div class="note">Place of supply is decided from the state of your company (<b>' + esc(st || 'not set') + '</b>) against the party’s state. Different state means IGST; same state means CGST + SGST. Change your state in Company Profile.</div><div class="row"><button type="submit" class="btn pri">Save tax details</button></div></form>');
    }
    if (tab === 'gst') {
      const g = E.gstSummary(S, sy);
      const rw = (m, c) => '<tr class="' + (c || '') + '"><td>' + m.label + '</td><td class="n">' + fmt(m.sTaxable) + '</td><td class="n">' + fmt(m.oC) + '</td><td class="n">' + fmt(m.oS) + '</td><td class="n">' + fmt(m.oI) + '</td><td class="n">' + fmt(m.pTaxable) + '</td><td class="n">' + fmt(m.iC) + '</td><td class="n">' + fmt(m.iS) + '</td><td class="n">' + fmt(m.iI) + '</td><td class="n b">' + fmt(m.net) + '</td></tr>';
      const T = g.total;
      return '<div class="tiles t4">' + tile('Output GST', '₹ ' + fmt(T.out), 'Collected on sales') + tile('Input tax credit', '₹ ' + fmt(T.inp), 'Paid on purchases and expenses') + tile(T.net >= 0 ? 'Net GST payable' : 'Net credit', '₹ ' + fmt(Math.abs(T.net)), 'Before credit set-off rules', T.net > 0 ? 'neg' : '') + tile('Sales (taxable)', '₹ ' + fmt(T.sTaxable), '') + '</div>'
        + panel('Month-wise GST (GSTR-3B view)', '<div class="scroll"><table class="tbl"><thead><tr><th rowspan="2">Month</th><th colspan="4" class="c">Outward supplies</th><th colspan="4" class="c">Input tax credit</th><th rowspan="2" class="n">Net payable</th></tr><tr><th class="n">Taxable</th><th class="n">CGST</th><th class="n">SGST</th><th class="n">IGST</th><th class="n">Taxable</th><th class="n">CGST</th><th class="n">SGST</th><th class="n">IGST</th></tr></thead><tbody>' + g.months.map((m) => rw(m)).join('') + '</tbody><tfoot>' + rw(T, 'grand') + '</tfoot></table></div><div class="note">IGST credit is used first against IGST, then CGST and SGST. This table shows simple output minus input; apply the set-off order when you file.</div>');
    }
    if (tab === 'gstr1' || tab === 'gstr3b') return gstrBody(tab);
    if (tab === 'sreg' || tab === 'preg') {
      const type = tab === 'sreg' ? 'sale' : 'purchase';
      const vs = A.idx.vouchers.filter((v) => v.type === type && v.date >= from && v.date <= to);
      if (!vs.length) return panel('', empty('No ' + (type === 'sale' ? 'sales' : 'purchases') + ' in ' + fyTxt() + '.'));
      const T = { t: 0, c: 0, s: 0, i: 0, tot: 0 };
      const rows = vs.map((v) => { const p = A.idx.partyById.get(v.partyId) || {}; T.t += v.taxable; T.c += v.cgst; T.s += v.sgst; T.i += v.igst; T.tot += v.total; return '<tr><td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, type === 'sale' ? v.no : (v.refNo || v.no)) + '</td><td>' + esc(p.name || '') + '</td><td class="mono">' + esc(p.gstin || 'Unregistered') + '</td><td>' + esc(p.state || '') + '</td><td class="n">' + fmt(v.taxable) + '</td><td class="n">' + fmt(v.cgst) + '</td><td class="n">' + fmt(v.sgst) + '</td><td class="n">' + fmt(v.igst) + '</td><td class="n b">' + fmt(v.total) + '</td>' + (type === 'purchase' ? '<td>' + (v.itc === false ? chip('Not claimed', 'warn') : chip('Eligible', 'good')) + '</td>' : '') + '</tr>'; }).join('');
      return panel(type === 'sale' ? 'Sales register (GSTR-1 B2B / B2C view)' : 'Purchase register (input tax credit)', '<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>' + (type === 'sale' ? 'Invoice' : 'Supplier bill') + '</th><th>Party</th><th>GSTIN</th><th>State</th><th class="n">Taxable</th><th class="n">CGST</th><th class="n">SGST</th><th class="n">IGST</th><th class="n">Total</th>' + (type === 'purchase' ? '<th>ITC</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody><tfoot><tr class="grand"><td colspan="5">Total</td><td class="n">' + fmt(T.t) + '</td><td class="n">' + fmt(T.c) + '</td><td class="n">' + fmt(T.s) + '</td><td class="n">' + fmt(T.i) + '</td><td class="n">' + fmt(T.tot) + '</td>' + (type === 'purchase' ? '<td></td>' : '') + '</tr></tfoot></table></div>');
    }
    if (tab === 'hsn') {
      const rs = E.rateSummary(S, sy, 'sale'), rp = E.rateSummary(S, sy, 'purchase'), h = E.hsnSummary(S, sy);
      const rt = (rows) => rows.length ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>GST rate</th><th class="n">Taxable</th><th class="n">CGST</th><th class="n">SGST</th><th class="n">IGST</th><th class="n">Total tax</th></tr></thead><tbody>' + rows.map((r) => '<tr><td>' + r.rate + '%</td><td class="n">' + fmt(r.taxable) + '</td><td class="n">' + fmt(r.cgst) + '</td><td class="n">' + fmt(r.sgst) + '</td><td class="n">' + fmt(r.igst) + '</td><td class="n b">' + fmt(r.tax) + '</td></tr>').join('') + '</tbody></table></div>' : empty('No data.');
      const ht = h.length ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>HSN / SAC</th><th>Unit</th><th class="n">Quantity</th><th class="n">GST rate</th><th class="n">Taxable value</th><th class="n">Tax</th></tr></thead><tbody>' + h.map((r) => '<tr><td class="mono">' + esc(r.hsn) + '</td><td>' + esc(r.unit) + '</td><td class="n">' + r.qty + '</td><td class="n">' + r.gst + '%</td><td class="n">' + fmt(r.taxable) + '</td><td class="n">' + fmt(r.tax) + '</td></tr>').join('') + '</tbody></table></div>' : empty('No sales yet.');
      return '<div class="cols2">' + panel('Sales by GST rate', rt(rs)) + panel('Purchases by GST rate', rt(rp)) + '</div>' + panel('HSN summary of outward supplies (GSTR-1)', ht);
    }
    // tds
    const rows = S.vouchers.filter((v) => (v.type === 'receipt' || v.type === 'payment') && num(v.tds) > 0 && v.date >= from && v.date <= to);
    const rec = r2(rows.filter((v) => v.type === 'receipt').reduce((s, v) => s + num(v.tds), 0)), pay = r2(rows.filter((v) => v.type === 'payment').reduce((s, v) => s + num(v.tds), 0));
    const tb = rows.length ? '<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Voucher</th><th>Type</th><th>Party</th><th class="n">Amount paid / received</th><th class="n">TDS</th></tr></thead><tbody>' + rows.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map((v) => '<tr><td>' + fdate(v.date) + '</td><td>' + viewBtn(v.id, v.no) + '</td><td>' + chip(v.type === 'receipt' ? 'Deducted by customer' : 'Deducted by us', v.type === 'receipt' ? 'cust' : 'supp') + '</td><td>' + esc(E.nameOf(A.idx, v.counter)) + '</td><td class="n">' + fmt(v.amount) + '</td><td class="n b">' + fmt(v.tds) + '</td></tr>').join('') + '</tbody></table></div>' : empty('No TDS entries in ' + fyTxt() + '. Enter TDS on a receipt or payment voucher.');
    return '<div class="tiles t3">' + tile('TDS receivable', '₹ ' + fmt(E.balanceAt(A.idx, 'a:tds_rec', to)), 'Deducted by customers, claim in your return') + tile('TDS payable', '₹ ' + fmt(-E.balanceAt(A.idx, 'a:tds_pay', to)), 'Deducted by you, deposit with the government', '') + tile('TAN', S.tax.tan ? '<span class="mono">' + esc(S.tax.tan) + '</span>' : '<span class="muted">Not set</span>', '') + '</div>' + panel('TDS entries · ' + fyTxt() + ' (receivable ₹ ' + fmt(rec) + ' · payable ₹ ' + fmt(pay) + ')', tb);
  }
  A.taxBody = taxBody;

  // ---------- Bank reconciliation ----------
  const banks = () => A.S.accounts.filter((a) => a.group === 'Bank Accounts');
  A.rc = function () {
    const rc = A.ui.rc || (A.ui.rc = { acct: '', asOn: '', filter: 'pending' }), bs = banks();
    if (!rc.acct || !bs.some((b) => b.id === rc.acct)) rc.acct = bs.length ? bs[0].id : '';
    const r = E.fyRange(A.ui.fy); if (!rc.asOn || rc.asOn < r.from || rc.asOn > r.to) rc.asOn = today() < r.from ? r.from : today() > r.to ? r.to : today();
    return rc;
  };
  A.pages.recon = function () {
    const rc = A.rc(), bs = banks();
    if (!bs.length) return pageHead('Bank Reconciliation', 'Match your books with the bank statement', '') + panel('', empty('Add a ledger in the group “Bank Accounts” first (Setup → Ledgers).'));
    const sm = E.reconSummary(A.S, rc.acct, rc.asOn), n = (x) => '<td class="n">' + fmt(x) + '</td>';
    let ents = sm.entries; if (rc.filter === 'pending') ents = ents.filter((e) => !e.done); else if (rc.filter === 'cleared') ents = ents.filter((e) => e.done);
    const rows = ents.map((e) => { const v = A.S.vouchers.find((x) => x.id === e.vid) || {}; return '<tr class="' + (e.done ? 'dim' : '') + '"><td><input type="checkbox" data-act="rcTick" data-k="' + esc(e.key) + '" data-d="' + e.date + '" ' + (e.cleared ? 'checked' : '') + ' aria-label="Cleared in bank"></td><td>' + fdate(e.date) + '</td><td>' + viewBtn(e.vid, e.no) + '</td><td>' + esc(voucherParticulars(v)) + (e.refNo ? ' <span class="muted">· ' + esc(e.refNo) + '</span>' : '') + '</td><td class="n">' + (e.dr ? fmt(e.dr) : '') + '</td><td class="n">' + (e.cr ? fmt(e.cr) : '') + '</td><td>' + (e.cleared ? '<input type="date" data-f="rcDate" data-k="' + esc(e.key) + '" value="' + e.cleared + '" aria-label="Date in bank">' : '') + '</td></tr>'; }).join('');
    const table = rows ? '<div class="scroll"><table class="tbl compact"><thead><tr><th></th><th>Date</th><th>Voucher</th><th>Particulars</th><th class="n">Deposit</th><th class="n">Withdrawal</th><th>Cleared on</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : empty(rc.filter === 'pending' ? 'Everything up to ' + fdate(rc.asOn) + ' is cleared.' : 'No entries.');
    const st = A.ui.stmt && A.ui.stmt.acct === rc.acct ? A.ui.stmt : null;
    const stPanel = st ? panel('Bank statement import · ' + st.name, '<p class="muted">' + st.total + ' lines read, <b>' + st.matched + '</b> matched with your books, <b>' + st.un.length + '</b> not found in books.</p>' + (st.un.length ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>Date</th><th>Description</th><th>Ref</th><th class="n">Deposit</th><th class="n">Withdrawal</th></tr></thead><tbody>' + st.un.map((x) => '<tr><td>' + fdate(x.date) + '</td><td>' + esc(x.desc) + '</td><td>' + esc(x.ref) + '</td><td class="n">' + (x.dep ? fmt(x.dep) : '') + '</td><td class="n">' + (x.wd ? fmt(x.wd) : '') + '</td></tr>').join('') + '</tbody></table></div><p class="muted sm">These are in the bank but not in your books (charges, interest, missed entries). Record them as a receipt, payment, expense or contra entry, then match again.</p>' : '')) : '';
    const bsel = '<select data-f="rcAcct" aria-label="Bank account">' + opts(bs.map((b) => [b.id, b.name]), rc.acct) + '</select>';
    const diff = sm.diff === null ? '' : Math.abs(sm.diff) < 0.005 ? chip('Reconciled', 'good') : chip('Difference ₹ ' + fmt(Math.abs(sm.diff)), 'bad');
    return pageHead('Bank Reconciliation', 'Tick what the bank has cleared · ' + fyTxt(), '<button type="button" class="btn" data-act="rcImport">⇧ Import bank statement</button><input type="file" id="rcFile" accept=".csv,.txt,text/csv" hidden><button type="button" class="btn" data-act="rcBrs">Download BRS</button>')
      + '<div class="filters">' + bsel + '<label class="inl">As on <input type="date" data-f="rcAsOn" value="' + rc.asOn + '"></label><select data-f="rcFilter" aria-label="Show">' + opts([['pending', 'Not yet cleared'], ['all', 'All entries'], ['cleared', 'Cleared only']], rc.filter) + '</select></div>'
      + '<div class="tiles t4">' + tile('Balance as per books', '₹ ' + fmt(sm.books), 'Ledger balance on ' + fdate(rc.asOn)) + tile('Less: deposits not in bank', '₹ ' + fmt(sm.uncDr), 'Received, bank has not credited yet') + tile('Add: payments not cleared', '₹ ' + fmt(sm.uncCr), 'Cheques issued, not presented') + tile('Balance as per bank', '₹ ' + fmt(sm.bank), 'Should match your statement') + '</div>'
      + panel('Check with your statement', '<div class="row"><label class="inl">Closing balance on bank statement ₹ <input type="number" step="0.01" data-f="rcStmtBal" value="' + (sm.stmtBal === null ? '' : sm.stmtBal) + '" placeholder="as printed"></label> ' + diff + '</div>' + (sm.diff !== null && Math.abs(sm.diff) >= 0.005 ? '<p class="muted sm">Difference means an entry is missing or wrongly ticked. Import the statement to see lines that are not in your books.</p>' : ''))
      + stPanel
      + panel('Entries in ' + esc(A.S.accounts.find((a) => a.id === rc.acct).name), table, '<button type="button" class="btn sm" data-act="rcAll">Tick all shown</button><button type="button" class="btn sm" data-act="rcNone">Untick all shown</button>');
  };
  A.brsCsv = function () {
    const rc = A.rc(), sm = E.reconSummary(A.S, rc.acct, rc.asOn), f2 = (x) => r2(x).toFixed(2), nm = A.S.accounts.find((a) => a.id === rc.acct).name;
    const rows = [['Bank reconciliation statement', nm, 'as on ' + rc.asOn], [], ['Balance as per books', f2(sm.books)], ['Less: deposits not yet credited by bank', f2(sm.uncDr)], ['Add: payments not yet cleared by bank', f2(sm.uncCr)], ['Balance as per bank', f2(sm.bank)]];
    if (sm.stmtBal !== null) rows.push(['Balance as per bank statement', f2(sm.stmtBal)], ['Difference', f2(sm.diff)]);
    rows.push([], ['Uncleared entries'], ['Date', 'Voucher', 'Particulars', 'Deposit', 'Withdrawal']);
    sm.entries.filter((e) => !e.done).forEach((e) => { const v = A.S.vouchers.find((x) => x.id === e.vid) || {}; rows.push([e.date, e.no, voucherParticulars(v), e.dr ? f2(e.dr) : '', e.cr ? f2(e.cr) : '']); });
    return rows;
  };

  // ---------- Fixed assets & depreciation ----------
  A.pages.assets = function () {
    const sy = A.ui.fy, reg = E.assetRegister(A.S, sy), rows = reg.rows.filter((r) => r.active || r.close > 0 || r.dep > 0), n = (x) => '<td class="n">' + fmt(x) + '</td>';
    const gross = r2(reg.rows.reduce((t, r) => t + (r.asset.purchaseDate <= E.fyRange(sy).to ? r.cost : 0), 0)), acc = r2(reg.rows.reduce((t, r) => t + r.accOpen + r.dep, 0)), net = r2(reg.rows.reduce((t, r) => t + r.close, 0));
    const pending = reg.rows.filter((r) => r.dep > 0.004 && r.posted === 0).length;
    const body = A.S.assets.length ? '<div class="scroll"><table class="tbl"><thead><tr><th>Asset</th><th>Ledger</th><th>Bought</th><th>Method</th><th class="n">Cost</th><th class="n">Depn. up to start</th><th class="n">Depn. this year</th><th class="n">Book value</th><th>Status</th><th></th></tr></thead><tbody>'
      + reg.rows.map((r) => { const a = r.asset, ac = A.S.accounts.find((x) => x.id === a.acct); return '<tr><td><b>' + esc(a.name) + '</b>' + (a.disposedDate ? ' ' + chip('Sold ' + fdate(a.disposedDate), '') : '') + '</td><td>' + esc(ac ? ac.name : '— not linked —') + '</td><td>' + fdate(a.purchaseDate) + '</td><td>' + (a.method === 'SLM' ? 'Straight line' : 'Written down') + ' ' + num(a.rate) + '%</td>' + n(r.cost) + n(r.accOpen) + n(r.dep) + n(r.close) + '<td>' + (r.dep <= 0.004 && !r.posted ? '' : r.posted > 0 ? chip('Posted', 'good') : chip('Not posted', 'warn')) + '</td><td><div class="ra"><button type="button" class="lnk" data-act="assetEdit" data-id="' + a.id + '">Edit</button><button type="button" class="lnk dng" data-act="assetDel" data-id="' + a.id + '">Delete</button></div></td></tr>'; }).join('') + '<tr class="tot"><td colspan="4"><b>Total</b></td>' + n(gross) + n(reg.rows.reduce((t, r) => t + r.accOpen, 0)) + n(reg.total) + n(net) + '<td colspan="2"></td></tr></tbody></table></div>' : empty('No assets yet. Add your furniture, computers, machinery or vehicles to calculate depreciation.');
    return pageHead('Fixed Assets', 'Register and yearly depreciation · ' + fyTxt(), '<button type="button" class="btn pri" data-act="assetAdd">＋ Add asset</button><button type="button" class="btn" data-act="depPost">Post depreciation</button>')
      + '<div class="tiles t4">' + tile('Gross block', '₹ ' + fmt(gross), 'Cost of assets') + tile('Depreciation this year', '₹ ' + fmt(reg.total), pending ? pending + ' asset' + (pending > 1 ? 's' : '') + ' not posted yet' : (reg.total ? 'All posted' : 'Nothing due'), pending ? 'neg' : '') + tile('Accumulated depreciation', '₹ ' + fmt(acc), 'Till end of ' + fyTxt()) + tile('Net block (book value)', '₹ ' + fmt(net), 'After depreciation') + '</div>'
      + panel('Asset register', body)
      + '<div class="note">Depreciation is posted as a journal: debit <b>Depreciation</b>, credit the asset’s ledger, so the ledger shows the written-down value. The cost itself must already be in that ledger (opening balance, or tick “Record the purchase now” when adding the asset; if the bill has GST, enter it as a purchase bill instead). Assets bought part-way through a year are charged for the days owned.</div>';
  };
  A.gstMonth = function () {
    const ms = E.fyMonths(A.ui.fy).map((m) => m.key);
    if (!A.ui.gstMonth || ms.indexOf(A.ui.gstMonth) < 0) { const t = today().slice(0, 7); A.ui.gstMonth = ms.indexOf(t) >= 0 ? t : ms[ms.length - 1]; }
    return A.ui.gstMonth;
  };
  function gstrBody(tab) {
    const S = A.S, month = A.gstMonth();
    const pick = '<div class="filters"><select data-f="gstMonth" aria-label="Return month">' + opts(E.fyMonths(A.ui.fy).map((m) => [m.key, m.label]), month) + '</select><span class="muted">Return period · figures come straight from your vouchers</span></div>';
    const noGstin = !S.tax.gstin ? '<div class="note" style="margin-bottom:10px"><b>The firm’s GSTIN is not filled in.</b> Enter it in the Registration tab so it appears in the JSON and return.</div>' : '';
    const n = (x) => '<td class="n">' + fmt(x) + '</td>';
    const th = (a) => '<thead><tr>' + a.map((h, i) => '<th' + (h[0] === '#' ? ' class="n"' : '') + '>' + h.replace(/^#/, '') + '</th>').join('') + '</tr></thead>';
    const tbl = (head, rows) => rows ? '<div class="scroll"><table class="tbl compact">' + th(head) + '<tbody>' + rows + '</tbody></table></div>' : empty('Nothing in this table for the month.');
    if (tab === 'gstr1') {
      const g = E.gstr1(S, month), T = g.totals;
      const invRows = (arr, ctin, note) => arr.map((x) => x.itms.map((i, k) => '<tr>' + (ctin ? '<td class="mono">' + esc(x.gstin) + '</td>' : '') + '<td>' + (k ? '' : esc(x.party)) + '</td><td>' + (k ? '' : viewBtn(A.S.vouchers.find((v) => v.no === x.no && (v.type === 'sale' || v.type === 'cnote')) ? A.S.vouchers.find((v) => v.no === x.no && (v.type === 'sale' || v.type === 'cnote')).id : '', x.no)) + '</td><td>' + (k ? '' : fdate(x.date)) + '</td>' + (k ? '<td></td>' : n(x.val)) + '<td>' + esc(x.pos) + '</td><td class="n">' + i.rt + '%</td>' + n(i.txval) + n(i.iamt) + n(i.camt) + n(i.samt) + (note ? '<td>' + (k ? '' : esc(x.ref || '—')) + '</td>' : '') + '</tr>').join('')).join('');
      const H = (ctin, note, w) => [].concat(ctin ? ['GSTIN'] : [], ['Party', w, 'Date', '#Value', 'POS', '#Rate', '#Taxable', '#IGST', '#CGST', '#SGST'], note ? ['Against'] : []);
      const tiles = '<div class="tiles t4">' + tile('B2B invoices', String(T.b2b.n), '₹ ' + fmt(T.b2b.txval) + ' taxable') + tile('B2C large / small', T.b2cl.n + ' / ' + g.b2cs.length, '₹ ' + fmt(T.b2cl.txval + T.b2cs.txval) + ' taxable') + tile('Credit notes', String(T.cdnr.n), '₹ ' + fmt(T.cdnr.txval) + ' taxable') + tile('Tax in return', '₹ ' + fmt(T.b2b.tax + T.b2cl.tax + T.b2cs.tax - T.cdnr.tax), 'Net of credit notes') + '</div>';
      const warn = g.warnings.length ? '<div class="note" style="margin-bottom:10px"><b>Check before filing:</b><br>' + g.warnings.slice(0, 8).map(esc).join('<br>') + (g.warnings.length > 8 ? '<br>… and ' + (g.warnings.length - 8) + ' more' : '') + '</div>' : '';
      return pick + noGstin + warn + tiles
        + panel('B2B invoices · table 4', tbl(H(true, false, 'Invoice'), invRows(g.b2b, true, false)))
        + panel('B2C large · table 5 (inter-state, above ₹2.5 lakh)', tbl(H(false, false, 'Invoice'), invRows(g.b2cl, false, false)))
        + panel('B2C small · table 7 (state-wise, net of credit notes)', tbl(['Supply', 'POS', '#Rate', '#Taxable', '#IGST', '#CGST', '#SGST'], g.b2cs.map((x) => '<tr><td>' + x.sply + '</td><td>' + esc(x.pos) + ' ' + esc(E.stateName(x.pos)) + '</td><td class="n">' + x.rt + '%</td>' + n(x.txval) + n(x.iamt) + n(x.camt) + n(x.samt) + '</tr>').join('')))
        + panel('Credit notes · table 9B', tbl(H(true, true, 'Note'), invRows(g.cdnr, true, true) + invRows(g.cdnur, false, true).replace(/<tr>/g, '<tr>' + '<td></td>'))) 
        + panel('Nil rated / exempt · table 8', tbl(['Description', '#Taxable value'], g.nil.map((x) => '<tr><td>' + esc(x.label) + '</td>' + n(x.txval) + '</tr>').join('')))
        + panel('HSN summary · table 12', tbl(['HSN/SAC', 'UQC', '#Qty', '#Rate', '#Total value', '#Taxable', '#IGST', '#CGST', '#SGST'], g.hsn.map((h) => '<tr><td class="mono">' + esc(h.hsn) + '</td><td>' + esc(h.uqc) + '</td><td class="n">' + h.qty + '</td><td class="n">' + h.rt + '%</td>' + n(h.val) + n(h.txval) + n(h.iamt) + n(h.camt) + n(h.samt) + '</tr>').join('')))
        + panel('Documents issued · table 13', tbl(['Document', 'From', 'To', '#Total', '#Cancelled'], g.docs.map((x) => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.from) + '</td><td>' + esc(x.to) + '</td><td class="n">' + x.total + '</td><td class="n">' + x.cancelled + '</td></tr>').join('')))
        + '<div class="note">JSON follows the GST portal offline-tool layout. Import it there, check the totals against this page, then upload. Credit-note links to the original invoice use the “Against” text you typed.</div>';
    }
    const t = E.gstr3b(S, month);
    const row4 = (l, a) => '<tr><td>' + l + '</td>' + a.map(n).join('') + '</tr>';
    const neg = t.negative ? '<div class="note" style="margin-bottom:10px">Credit notes are larger than sales (or debit notes larger than purchases) this month, so a line shows a negative amount. Adjust it in the portal as per its rules.</div>' : '';
    const tiles = '<div class="tiles t4">' + tile('Output tax', '₹ ' + fmt(t.liab.i + t.liab.c + t.liab.s), 'On ₹ ' + fmt(t.out.txval) + ' taxable') + tile('ITC available', '₹ ' + fmt(t.itc.iamt + t.itc.camt + t.itc.samt + t.open.i + t.open.c + t.open.s), 'This month + carried forward') + tile('Pay in cash', '₹ ' + fmt(t.cashTotal), 'After ITC set-off', t.cashTotal > 0 ? 'neg' : '') + tile('ITC carried forward', '₹ ' + fmt(t.carry.i + t.carry.c + t.carry.s), 'For next month') + '</div>';
    return pick + noGstin + neg + tiles
      + panel('3.1 Outward supplies', tbl(['Nature', '#Taxable value', '#IGST', '#CGST', '#SGST'], row4('(a) Taxable (net of credit notes)', [t.out.txval, t.out.iamt, t.out.camt, t.out.samt]) + row4('(c) Nil rated / exempt', [t.nil.txval, 0, 0, 0])))
      + panel('3.2 Inter-state supplies to unregistered persons', tbl(['Place of supply', '#Taxable value', '#IGST'], t.inter.map((x) => '<tr><td>' + esc(x.pos) + ' ' + esc(E.stateName(x.pos)) + '</td>' + n(x.txval) + n(x.iamt) + '</tr>').join('')))
      + panel('4 Eligible ITC', tbl(['Detail', '#Taxable value', '#IGST', '#CGST', '#SGST'], row4('(A)(5) All other ITC (net of debit notes)', [t.itc.txval, t.itc.iamt, t.itc.camt, t.itc.samt]) + row4('Brought forward from earlier months', [0, t.open.i, t.open.c, t.open.s]) + row4('(B)(2) Credit not claimed (blocked)', [t.inelig.txval, t.inelig.iamt, t.inelig.camt, t.inelig.samt])))
      + panel('6.1 Payment of tax', tbl(['Detail', '#IGST', '#CGST', '#SGST', '#Total'], row4('Tax payable', [t.liab.i, t.liab.c, t.liab.s, t.liab.i + t.liab.c + t.liab.s]) + row4('Paid through IGST credit', [t.used.ii, t.used.ic, t.used.is, t.used.ii + t.used.ic + t.used.is]) + row4('Paid through CGST credit', [t.used.ci, t.used.cc, 0, t.used.ci + t.used.cc]) + row4('Paid through SGST credit', [t.used.si, 0, t.used.ss, t.used.si + t.used.ss]) + '<tr class="g"><td><b>Payable in cash</b></td>' + [t.cash.i, t.cash.c, t.cash.s, t.cashTotal].map((x) => '<td class="n b">' + fmt(x) + '</td>').join('') + '</tr>' + row4('ITC carried forward', [t.carry.i, t.carry.c, t.carry.s, t.carry.i + t.carry.c + t.carry.s])))
      + '<div class="note">Credit is carried forward only from earlier months of this financial year; opening credit from last year’s return is not included. Interest, late fee and RCM are not calculated. Use this as a working sheet and confirm on the portal.</div>';
  }

  // ---------- Company profile ----------
  A.pages.company = function () {
    const c = A.S.company;
    const id = [
      { k: 'name', l: 'Business name', c: 'w2' }, { k: 'legalName', l: 'Legal name (if different)', c: 'w2' },
      { k: 'constitution', l: 'Constitution', t: 'select', o: ['', 'Proprietorship', 'Partnership', 'LLP', 'Private Limited', 'Public Limited', 'Other'] },
      { k: 'phone', l: 'Phone' }, { k: 'email', l: 'Email', t: 'email' }, { k: 'website', l: 'Website' },
    ];
    const ad = [{ k: 'address', l: 'Address', t: 'textarea', rows: 2, c: 'w2' }, { k: 'city', l: 'City' }, { k: 'stateCode', l: 'State', t: 'select', o: stateOpts() }, { k: 'pin', l: 'PIN code', a: ' inputmode="numeric" maxlength="6"' }];
    const poa = [{ k: 'poBillTo', l: 'Bill to (invoice address)', t: 'textarea', rows: 3, c: 'w2' }, { k: 'poShipTo', l: 'Ship to (delivery address)', t: 'textarea', rows: 3, c: 'w2' }];
    const bk = [{ k: 'bankName', l: 'Bank name' }, { k: 'branch', l: 'Branch' }, { k: 'bankAcc', l: 'Account number' }, { k: 'ifsc', l: 'IFSC', a: ' autocapitalize="characters"' }, { k: 'upi', l: 'UPI ID' }];
    const iv = [{ k: 'invPrefix', l: 'Invoice number prefix', h: 'Numbers look like INV/2026-27/0001' }, { k: 'signatory', l: 'Authorised signatory' }, { k: 'terms', l: 'Terms and conditions on invoice', t: 'textarea', rows: 4, c: 'w3' }];
    const books = '<div class="grid g3"><label class="fld"><span>Books begin on</span><input type="date" name="booksFrom" value="' + A.S.booksFrom + '"><small>First day of the financial year you start with. Opening balances are as on this date.</small></label><label class="fld"><span>Opening stock value</span><input type="number" step="any" name="openingStock" value="' + (A.S.stock.opening || '') + '" placeholder="0.00"><small>Stock in hand on the day books begin.</small></label></div>';
    const lk = A.S.lockedUpto, canLock = !A.role || A.role === 'admin', t0 = today(), lastEnd = E.addDays(t0.slice(0, 8) + '01', -1);
    const lockLog = (A.S.lockLog || []).slice(-5).reverse().map((l) => '<tr><td>' + fdate((l.at || '').slice(0, 10)) + '</td><td>' + esc(l.by || '') + '</td><td>' + (l.to ? 'Closed up to ' + fdate(l.to) : 'Reopened (was closed up to ' + fdate(l.from) + ')') + '</td></tr>').join('');
    const lockPanel = panel('Close the books', '<p class="muted sm">After a month’s accounts and GST return are final, close the books up to the last day of that month. No voucher dated on or before the closing date can then be added, changed or deleted, even by an admin, until the books are reopened. Quotations and purchase orders are not affected.</p>'
      + (lk ? '<div class="note"><b>Books are closed up to ' + fdate(lk) + '.</b></div>' : '<div class="note">Books are open for every date.</div>')
      + (canLock ? '<div class="row" style="margin-top:10px;gap:10px;align-items:flex-end"><label class="fld" style="max-width:220px"><span>Close books up to</span><input type="date" id="lockDate" value="' + (lk || lastEnd) + '"></label><button type="button" class="btn pri" data-act="lockSet">Close books up to this date</button>' + (lk ? '<button type="button" class="btn" data-act="lockOpen">Reopen the books</button>' : '') + '</div>' : '<p class="muted sm">Only an admin can close or reopen the books.</p>')
      + (lockLog ? '<div class="scroll" style="margin-top:12px"><table class="tbl"><thead><tr><th>Date</th><th>By</th><th>What happened</th></tr></thead><tbody>' + lockLog + '</tbody></table></div>' : ''));
    return pageHead('Company Profile', 'These details appear on your invoices and statements.', '')
      + '<form id="coForm" autocomplete="off">' + panel('Identity and contact', '<div class="grid g4">' + fields(id, c) + '</div>') + panel('Address', '<div class="grid g4">' + fields(ad, c) + '</div>') + panel('Purchase order addresses', '<p class="muted sm">Printed on every purchase order as Bill to and Ship to. You can still change them on each order. Leave blank to use the address above.</p><div class="grid g4">' + fields(poa, c) + '</div>') + panel('Bank details for invoices', '<div class="grid g3">' + fields(bk, c) + '</div>') + panel('Invoice settings', '<div class="grid g3">' + fields(iv, c) + '</div>') + panel('Books', books)
      + lockPanel
      + '<div class="stickybar"><button type="submit" class="btn pri">Save company profile</button></div></form>';
  };

  // ---------- Ledgers (chart of accounts) ----------
  // ---------- stock items ----------
  A.itemArea = function () {
    const S = A.S, mv = E.itemStock(S), q = (A.ui.itemQ || '').toLowerCase();
    const list = (S.items || []).filter((i) => !q || i.name.toLowerCase().includes(q) || (i.hsn || '').includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    let val = 0;
    const rows = list.map((i) => {
      const m = mv.get(E.itemKey(i.name)) || { open: 0, inQty: 0, outQty: 0, onHand: 0 }, v = r2(Math.max(0, m.onHand) * num(i.purchaseRate)); val += v;
      return '<tr><td class="b"><button type="button" class="lnk" data-act="itemLedger" data-id="' + i.id + '">' + esc(i.name) + '</button></td><td class="mono">' + esc(i.hsn || '—') + '</td><td>' + esc(i.unit || '') + '</td><td class="n">' + num(i.gst) + '%</td><td class="n">' + (num(i.saleRate) ? fmt(i.saleRate) : '—') + '</td><td class="n">' + (num(i.purchaseRate) ? fmt(i.purchaseRate) : '—') + '</td><td class="n">' + m.open + '</td><td class="n">' + m.inQty + '</td><td class="n">' + m.outQty + '</td><td class="n ' + (m.onHand < 0 ? 'red' : '') + '"><b>' + m.onHand + '</b></td><td class="n">' + fmt(v) + '</td><td><div class="ra"><button type="button" class="lnk" data-act="editItem" data-id="' + i.id + '">Edit</button></div></td></tr>';
    }).join('');
    const table = list.length ? '<div class="scroll"><table class="tbl"><thead><tr><th>Item</th><th>HSN</th><th>Unit</th><th class="n">GST</th><th class="n">Sale rate</th><th class="n">Buy rate</th><th class="n">Opening</th><th class="n">In</th><th class="n">Out</th><th class="n">Stock</th><th class="n">Value ₹</th><th></th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><td colspan="10">Stock value at purchase rate</td><td class="n">' + fmt(val) + '</td><td></td></tr></tfoot></table></div>' : '<div class="empty">' + ((S.items || []).length ? 'No item matches your search.' : 'No stock items yet. Items are added automatically when you save a purchase bill or sale invoice, or add one here.') + '</div>';
    return table + '<div class="note">Stock = opening + purchased − sold, counted across all years. It does not change the closing stock value used in Profit &amp; Loss. Enter that on the Profit &amp; Loss page.</div>';
  };
  A.pages.items = function () {
    const filt = '<div class="filters"><input type="search" data-f="itemQ" placeholder="Search item or HSN" value="' + esc(A.ui.itemQ || '') + '" aria-label="Search items"></div>';
    return pageHead('Inventory', 'Stock goes up with every purchase bill and down with every sale invoice. Click an item to see its stock ledger.', '<button type="button" class="btn pri" data-act="newItem">＋ New item</button>') + panel('', filt + '<div id="itemArea">' + A.itemArea() + '</div>');
  };

  A.pages.accounts = function () {
    const S = A.S, to = E.fyRange(A.ui.fy).to, { from } = E.fyRange(A.ui.fy);
    let h = '';
    E.GROUP_ORDER.forEach((g) => {
      const list = S.accounts.filter((a) => a.group === g);
      if (!list.length) return;
      h += '<tr class="sec"><td colspan="3">' + esc(g) + ' <span class="muted sm">' + (E.isNominal(g) ? 'Income / expense' : 'Balance sheet') + '</span></td><td></td></tr>';
      list.forEach((a) => {
        const key = 'a:' + a.id; let bal;
        if (E.isNominal(g)) { const s = E.sumRange(A.idx, key, from, to); bal = r2(s.dr - s.cr); } else bal = E.balanceAt(A.idx, key, to);
        h += '<tr class="l"><td class="in">' + esc(a.name) + (a.sys ? ' <span class="muted sm" title="Used by the system">system</span>' : '') + '</td><td class="n">' + (E.isNominal(g) ? '—' : (num(a.opening) ? fmt(a.opening) + ' ' + a.openingType : '—')) + '</td><td class="n">' + dc(bal) + '</td><td><div class="ra"><button type="button" class="lnk" data-act="goLedger" data-id="a:' + a.id + '">Ledger</button><button type="button" class="lnk" data-act="editAcct" data-id="' + a.id + '">Edit</button></div></td></tr>';
      });
    });
    return pageHead('Ledgers', 'Chart of accounts. Add bank accounts, expense heads and other ledgers.', '<button type="button" class="btn pri" data-act="newAcct">＋ New ledger</button>') + panel('', '<div class="scroll"><table class="tbl stmt"><thead><tr><th>Ledger</th><th class="n">Opening</th><th class="n">Balance (' + fyTxt() + ')</th><th></th></tr></thead><tbody>' + h + '</tbody></table></div><div class="note">Customers and suppliers are kept under Party Profiles and appear in the trial balance as Sundry Debtors and Sundry Creditors.</div>');
  };

  // ---------- Backup & data ----------
  // ---------- Tally import ----------
  A.tallyReport = function (D, rep, open) {
    const S = A.S, li = (a) => '<li>' + a + '</li>', n = (x) => '<b>' + x + '</b>';
    const vt = rep.vouchers, labels = { sale: 'Sales', purchase: 'Purchases', receipt: 'Receipts', payment: 'Payments', expense: 'Expenses', contra: 'Contra' };
    const vlist = Object.keys(vt).map((k) => n(vt[k]) + ' ' + labels[k].toLowerCase()).join(', ');
    const skipped = Object.keys(rep.skipped).map((k) => li(n(rep.skipped[k]) + ' ' + esc(k))).join('');
    const nothing = !D.ledgers.length && !D.items.length && !D.vouchers.length;
    const hasWork = rep.imported || rep.parties.added || rep.accounts.added || rep.items.added;
    return '<div class="note ' + (nothing ? 'bad' : '') + '">' + (nothing ? 'No Tally data found in these files. Export from Tally Prime in the XML (Data Interchange) format and try again.' : 'Found ' + n(D.ledgers.length) + ' ledgers, ' + n(D.items.length) + ' stock items and ' + n(D.vouchers.length) + ' vouchers.') + '</div>'
      + (nothing ? '' : '<div class="cols2"><div><h4>Will be added</h4><ul class="plain">'
        + li(n(rep.parties.added) + ' new parties (' + rep.parties.matched + ' already in your books)')
        + li(n(rep.accounts.added) + ' new ledgers, ' + n(rep.items.added) + ' new stock items')
        + li(rep.imported ? n(rep.imported) + ' vouchers: ' + vlist : 'No new vouchers')
        + (rep.duplicates ? li(n(rep.duplicates) + ' vouchers were already imported earlier and are left as they are') : '')
        + (rep.booksFrom ? li('Books will start from ' + n(A.u.fdate(rep.booksFrom)) + ' so the old vouchers show in reports') : '')
        + '</ul></div><div><h4>Not imported</h4><ul class="plain">' + (skipped || li('Nothing skipped')) + '</ul>' + (rep.skipped['journal vouchers'] ? '<small class="muted">Journal vouchers, credit notes and debit notes are not supported yet.</small>' : '') + '</div></div>'
        + (!D.ledgers.length ? '<div class="note">No ledger list found. Parties and bank or cash accounts are guessed from voucher names. For best results also export <b>Masters</b> (Ledgers, Groups, Stock Items) and pick that file together with the vouchers file.</div>' : '')
        + (rep.warnings.length ? '<div class="note"><b>Please check</b><ul class="plain">' + rep.warnings.map((w) => li(esc(w))).join('') + '</ul>' + (rep.warningsMore ? '<small>and ' + rep.warningsMore + ' more.</small>' : '') + '</div>' : '')
        + '<div class="row"><button type="button" class="btn" data-act="tallyToggleOpen">Opening balances from Tally: ' + (open ? 'ON' : 'OFF') + '</button><small class="muted">Turn OFF if your Tally file starts mid-year or your opening balances are already entered here.</small></div>'
        + '<div class="row">' + (S.demo ? '<div class="err">You are looking at sample data. Use Start my own books first, then import.</div><button type="button" class="btn" data-act="startFresh">Start my own books</button>' : '<button type="button" class="btn pri" data-act="tallyGo"' + (hasWork ? '' : ' disabled') + '>Import into my books</button>') + '</div>');
  };
  A.pages.tally = function () {
    return pageHead('Import from Tally', 'Bring parties, ledgers, stock items and vouchers from Tally Prime into these books.', '')
      + panel('Step 1. Export from Tally Prime', '<ol class="plain"><li>In Tally Prime press <b>Alt+E</b> (Export) and choose <b>Masters</b>. Pick Ledgers, Groups and Stock Items. Format: <b>XML (Data Interchange)</b>.</li><li>Press <b>Alt+E</b> again and choose <b>Vouchers</b> for the period you want. Format: <b>XML (Data Interchange)</b>.</li><li>You get two XML files. Keep them on this device.</li></ol>')
      + panel('Step 2. Choose the files', '<label class="fld"><span>Tally XML files (select both together)</span><input type="file" id="tallyFiles" accept=".xml,.txt,text/xml,application/xml" multiple></label><div class="row"><button type="button" class="btn pri" data-act="tallyRead">Read files</button></div><div id="tallyOut" class="tallyout"></div>')
      + '<div class="note">Importing again later is safe. Vouchers that are already here are skipped. Sales, receipts and payments are matched bill by bill. Tally GST ledgers are mapped to the GST accounts in these books.</div>';
  };

  A.pages.data = function () {
    const S = A.S, m = A.store.mode;
    const where = m === 'cloud' ? (A.store.kind === 'server' ? 'Your books are saved on the server. Log in on any device to open them.' : 'Your books are stored in your Claude account and open on any device you sign in to.') : m === 'local' ? 'Your books are stored in this browser only. Download a backup regularly.' : 'Your books are not being stored right now.';
    const empty0 = !S.vouchers.length && !S.parties.length;
    return pageHead('Backup & Data', where, '')
      + '<div class="cols2">' + panel('Backup', '<p>Download everything (company, parties, ledgers, vouchers) as one JSON file.</p><div class="row"><button type="button" class="btn pri" data-act="exportJSON">Download backup</button></div><p class="muted sm">' + S.parties.length + ' parties · ' + S.vouchers.length + ' vouchers · ' + S.accounts.length + ' ledgers</p>')
      + panel('Restore', '<p>Restore a backup file. This replaces all current data.</p><label class="fld"><span>Backup file (.json)</span><input type="file" id="importFile" accept=".json,application/json"></label><div class="row"><button type="button" class="btn" data-act="importJSON">Restore from file</button></div>') + '</div>'
      + (A.store.kind === 'server' && m === 'cloud' ? panel('Server safe copy', '<p>Before every change and delete, the server keeps the old copy aside. If something is removed by mistake, you can bring it back from here.</p><div class="row"><button type="button" class="btn" data-act="histLoad">Show recent changes</button><select id="histWin" class="sel"><option value="">Last deleted batch</option><option value="24">Last 24 hours</option><option value="168">Last 7 days</option><option value="all">Everything ever deleted</option></select><button type="button" class="btn" data-act="histRestoreAll">Restore deleted records</button></div><div id="histOut"></div>') : '')
      + panel('Start over', '<div class="row">' + (empty0 ? '<button type="button" class="btn" data-act="loadSample">Load sample data</button>' : '') + '<button type="button" class="btn dng" data-act="clearAll">Erase all data</button></div><p class="muted sm">Sample data is for trying the app. Erasing removes every party, voucher and ledger setting and cannot be undone, so download a backup first.</p>');
  };

  // ---------- CSV ----------
  A.csvFor = function (k) {
    if (A.csvExtra && A.csvExtra[k]) return A.csvExtra[k]();
    const S = A.S, sy = A.ui.fy, idx = A.idx, { from, to } = E.fyRange(sy);
    const f2 = (n) => r2(n).toFixed(2);
    if (k === 'ledger') {
      const L = A.ui.led, led = E.ledger(S, idx, L.key, L.from, L.to);
      return [E.nameOf(idx, L.key) + ' ledger', ['Date', 'Particulars', 'Type', 'Voucher', 'Debit', 'Credit', 'Balance (Dr+/Cr-)'], ['', 'Opening balance', '', '', '', '', f2(led.opening)]].concat(led.rows.map((r) => [r.date, r.particulars, r.type, r.no, r.dr || '', r.cr || '', f2(r.bal)]), [['', 'Closing balance', '', '', f2(led.dr), f2(led.cr), f2(led.closing)]]);
    }
    if (k === 'debtors' || k === 'creditors') {
      const rows = outstandingRows(k === 'debtors' ? 'Dr' : 'Cr');
      return [['Party', 'GSTIN', 'Credit days', 'Not due', '1-30', '31-60', '61-90', '90+', 'Advance', 'Net']].concat(rows.map((r) => [r.p.name, r.p.gstin, r.p.creditDays].concat(r.a.buckets.map(f2), [f2(r.a.advance), f2(r.a.net)])));
    }
    if (k === 'pnl') {
      const P = E.pnl(S, idx, sy), out = [['Particulars', 'Amount']];
      const add = (t, l) => { out.push([t, '']); l.forEach((x) => out.push(['  ' + x.name, f2(x.amt)])); };
      add('Sales', P.sales); add('Direct income', P.dinc); out.push(['Closing stock', f2(P.closing)], ['Opening stock', f2(P.opening)]); add('Purchases', P.purch); add('Direct expenses', P.dexp); out.push(['Gross profit', f2(P.gross)]); add('Other income', P.iinc); add('Operating expenses', P.iexp); out.push(['Net profit', f2(P.net)]);
      return out;
    }
    if (k === 'bs') {
      const B = E.balanceSheet(S, idx, sy), out = [['Side', 'Section', 'Particulars', 'Amount']];
      B.liab.forEach((s) => s.lines.forEach((l) => out.push(['Liabilities', s.section, l.name, f2(l.amt)]))); out.push(['Liabilities', '', 'Total', f2(B.liabTotal)]);
      B.assets.forEach((s) => s.lines.forEach((l) => out.push(['Assets', s.section, l.name, f2(l.amt)]))); out.push(['Assets', '', 'Total', f2(B.assetTotal)]);
      return out;
    }
    if (k === 'tb') { const T = E.trialBalance(S, idx, sy); return [['Group', 'Ledger', 'Debit', 'Credit']].concat(T.rows.map((r) => [r.group, r.name, r.dr ? f2(r.dr) : '', r.cr ? f2(r.cr) : '']), [['', 'Total', f2(T.dr), f2(T.cr)]]); }
    if (k === 'tax-gst') { const g = E.gstSummary(S, sy); return [['Month', 'Sales taxable', 'Output CGST', 'Output SGST', 'Output IGST', 'Purchase taxable', 'Input CGST', 'Input SGST', 'Input IGST', 'Net payable']].concat(g.months.concat([g.total]).map((m) => [m.label, m.sTaxable, m.oC, m.oS, m.oI, m.pTaxable, m.iC, m.iS, m.iI, m.net].map((x, i) => (i ? f2(x) : x)))); }
    if (k === 'tax-sreg' || k === 'tax-preg') {
      const type = k === 'tax-sreg' ? 'sale' : 'purchase';
      return [['Date', 'Invoice no', 'Supplier bill no', 'Party', 'GSTIN', 'State', 'Taxable', 'CGST', 'SGST', 'IGST', 'Round off', 'Total']].concat(idx.vouchers.filter((v) => v.type === type && v.date >= from && v.date <= to).map((v) => { const p = idx.partyById.get(v.partyId) || {}; return [v.date, v.no, v.refNo || '', p.name, p.gstin, p.state, f2(v.taxable), f2(v.cgst), f2(v.sgst), f2(v.igst), f2(v.roundOff), f2(v.total)]; }));
    }
    if (k === 'tax-hsn') return [['HSN/SAC', 'Unit', 'Quantity', 'GST rate', 'Taxable value', 'Tax']].concat(E.hsnSummary(S, sy).map((r) => [r.hsn, r.unit, r.qty, r.gst, f2(r.taxable), f2(r.tax)]));
    if (k === 'tax-tds') return [['Date', 'Voucher', 'Type', 'Party', 'Amount', 'TDS']].concat(S.vouchers.filter((v) => (v.type === 'receipt' || v.type === 'payment') && num(v.tds) > 0 && v.date >= from && v.date <= to).map((v) => [v.date, v.no, v.type === 'receipt' ? 'Deducted by customer' : 'Deducted by us', E.nameOf(idx, v.counter), f2(v.amount), f2(v.tds)]));
    return [[]];
  };

  // ---------- shell & router ----------
  const NAV = [
    ['Overview', [['dashboard', 'Dashboard']]],
    ['Transactions', [['quotes', 'Quotations'], ['sales', 'Sales'], ['purchases', 'Purchases'], ['po', 'Purchase Orders'], ['receipts', 'Receipts'], ['payments', 'Payments'], ['expenses', 'Expenses'], ['contra', 'Contra'], ['cnotes', 'Credit Notes'], ['dnotes', 'Debit Notes'], ['journals', 'Journal'], ['daybook', 'Day Book']]],
    ['Stock', [['items', 'Inventory'], ['wholesale', 'Wholesale & Distributor']]],
    ['Parties', [['parties', 'Party Profiles'], ['ledger', 'Party Ledger'], ['debtors', 'Sundry Debtors'], ['reminders', 'Payment Reminders'], ['creditors', 'Sundry Creditors']]],
    ['Statements', [['insights', 'Insights'], ['pnl', 'Profit & Loss'], ['balance-sheet', 'Balance Sheet'], ['trial-balance', 'Trial Balance']]],
    ['Accounts', [['recon', 'Bank Reconciliation'], ['assets', 'Fixed Assets']]],
    ['Compliance', [['taxation', 'Taxation (GST, TDS)']]],
    ['Setup', [['company', 'Company Profile'], ['accounts', 'Ledgers'], ['tally', 'Import from Tally'], ['data', 'Backup & Data'], ['security', 'Security'], ['activity', 'Activity Log']]],
  ];
  const routeName = () => (location.hash || '#dashboard').slice(1) || 'dashboard';
  const IC = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.6"/><rect x="14" y="3" width="7" height="5" rx="1.6"/><rect x="14" y="12" width="7" height="9" rx="1.6"/><rect x="3" y="16" width="7" height="5" rx="1.6"/>',
    sales: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    purchases: '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    recon: '<path d="M4 7h16M4 12h10M4 17h7"/><path d="M16 15l2 2 3-4"/>',
    assets: '<rect x="3" y="10" width="18" height="10" rx="1.6"/><path d="M7 10V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4"/>',
    quotes: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 14l2 2 4-4"/>',
    reminders: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    po: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    cnotes: '<path d="M9 14l-4-4 4-4"/><path d="M5 10h9a5 5 0 0 1 0 10h-3"/>',
    dnotes: '<path d="M15 14l4-4-4-4"/><path d="M19 10h-9a5 5 0 0 0 0 10h3"/>',
    journals: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M9 9h6M9 13h6"/>',
    receipts: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8.5 12.5L12 16l3.5-3.5"/>',
    payments: '<circle cx="12" cy="12" r="9"/><path d="M12 16V8M8.5 11.5L12 8l3.5 3.5"/>',
    expenses: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
    contra: '<path d="M17 3l4 4-4 4"/><path d="M3 11V9a2 2 0 0 1 2-2h16"/><path d="M7 21l-4-4 4-4"/><path d="M21 13v2a2 2 0 0 1-2 2H3"/>',
    daybook: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M9 4v16M12.5 9h4"/>',
    wholesale: '<rect x="2" y="8" width="12" height="9" rx="1.4"/><path d="M14 11h4l3 3v3h-7"/><circle cx="6" cy="18.5" r="1.8"/><circle cx="17" cy="18.5" r="1.8"/><path d="M6 8V5h5v3"/>',
    items: '<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5v-9z"/><path d="M3 7.5L12 12l9-4.5M12 12v9"/>',
    parties: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    ledger: '<path d="M7 3h8l4 4v14H7V3z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>',
    debtors: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6"/>',
    creditors: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20a6.5 6.5 0 0 1 13 0M16 11h6"/>',
    pnl: '<path d="M5 20V11M11 20V4M17 20v-6M2 20h20"/>',
    insights: '<path d="M3 17l5-5 4 3 8-9"/><path d="M15 6h5v5"/><path d="M4 21h16"/>',
    'balance-sheet': '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    'trial-balance': '<path d="M12 3v18M6 21h12M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7z"/>',
    taxation: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    company: '<path d="M4 21V5l8-2v18"/><path d="M12 9l8 2v10M2 21h20M8 8v.01M8 12v.01M8 16v.01M16 15v.01M16 18v.01"/>',
    accounts: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    tally: '<path d="M12 3v12M7 11l5 5 5-5M4 20h16"/>',
    data: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    security: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  };
  A.icon = (k, cls) => '<svg class="' + (cls || 'ni') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[k] || '') + '</svg>';
  A.buildNav = function () {
    document.getElementById('nav').innerHTML = NAV.map((g) => [g[0], g[1].filter((i) => !A.routeAllowed || A.routeAllowed(i[0]))]).filter((g) => g[1].length).map((g) => '<div class="ng"><div class="nl">' + g[0] + '</div>' + g[1].map((i) => '<a href="#' + i[0] + '" data-r="' + i[0] + '">' + A.icon(i[0]) + '<span>' + i[1] + '</span>' + (KEY_ROUTE[i[0]] ? '<kbd class="nk">' + KEY_ROUTE[i[0]] + '</kbd>' : '') + '</a>').join('') + '</div>').join('');
  };
  A.chrome = function () {
    const S = A.S; if (!S) return;
    document.getElementById('coName').textContent = S.company.name || 'Your company';
    const sub = document.getElementById('coSub'); if (sub) sub.textContent = 'Books of account · FY ' + E.fyLabel(A.ui.fy);
    const sf = document.getElementById('sideFoot');
    if (sf) {
      let ok = true; try { ok = E.trialBalance(S, A.idx, A.ui.fy).tally; } catch (e) { ok = true; }
      const last = S.vouchers.reduce((m, v) => (v.date > m ? v.date : m), '');
      sf.hidden = false;
      sf.innerHTML = '<div class="sf-h">BOOKS HEALTH</div><div class="sf-s' + (ok ? '' : ' bad') + '"><i></i>' + (ok ? 'Trial balance tallies' : 'Trial balance differs') + '</div><div class="sf-d">LATEST ENTRY<b>' + (last ? fdate(last) : 'No entries yet') + '</b></div><div class="sf-v">Version ' + A.VERSION + ' · ' + fdate(A.RELEASED) + '</div>';
    }
    const fy = document.getElementById('fySel');
    fy.innerHTML = A.fyList().map((y) => '<option value="' + y + '"' + (y === A.ui.fy ? ' selected' : '') + '>FY ' + E.fyLabel(y) + '</option>').join('');
    const b = document.getElementById('banner');
    b.hidden = !S.demo;
    b.innerHTML = S.demo ? '<span><b>Sample data.</b> You are exploring a demo company. Changes here are not saved.</span><button type="button" class="btn pri sm" data-act="startFresh">Start my own books</button>' : '';
    if (A.store.loadError) { b.hidden = false; b.innerHTML = A.store.fellBack ? '<span><b>Could not connect to the server.</b> For now changes stay in this browser only; when the internet is back, reload the page to get the option to upload them.</span>' : '<span><b>Could not reach your saved books.</b> Working from this browser’s storage for now.</span>'; }
    A.setStatus();
  };
  A.render = function () {
    if (!A.S) return;
    let r = routeName();
    if (A.routeAllowed && !A.routeAllowed(r)) {          // Data Entry Operator: other pages are closed
      const was = r; r = A.opHome || 'sales'; history.replaceState(null, '', '#' + r);
      if (was !== 'dashboard') A.toast('This page is not available for your role.', 'bad');
    }
    let html, nav = r;
    if (r.startsWith('party-')) { html = A.pages.partyProfile(r.slice(6)); nav = 'parties'; }
    else if (r.startsWith('item-')) { html = A.pages.itemProfile(r.slice(5)); nav = 'items'; }
    else if (A.pages[r]) html = A.pages[r]();
    else { r = 'dashboard'; nav = r; html = A.pages.dashboard(); }
    document.getElementById('view').innerHTML = html;
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === nav));
    document.title = 'Sahara & Associates — Books';
  };
  A.refresh = function () { A.idx = E.buildIndex(A.S); A._stats = null; A.chrome(); A.render(); };
  A.go = (r) => { if (location.hash === '#' + r) A.render(); else location.hash = r; };
  document.getElementById('brandHome').addEventListener('click', () => { document.getElementById('side').classList.remove('open'); if ((location.hash || '#dashboard') === '#dashboard') { A.render(); document.getElementById('main').scrollTo(0, 0); } }); // already on the Dashboard: just refresh and scroll up
  window.addEventListener('hashchange', () => { document.getElementById('side').classList.remove('open'); A.render(); document.getElementById('main').scrollTo(0, 0); });
  A.routeName = routeName;
})();
