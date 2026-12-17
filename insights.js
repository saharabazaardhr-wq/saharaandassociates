/* Sahara & Associates: Insights page and dashboard customising.
   Tabs: Cash flow (statement + 90-day outlook), Profit analysis (item / customer / category), Month compare,
   Business ratios, Due dates (GST, TDS, advance tax). The numbers come from analysis.js. Also builds the two extra
   dashboard panels (Cash outlook, Upcoming dates) and the dashboard Customize window (show/hide/reorder, per device). */
(function () {
  'use strict';
  const A = window.A, E = window.Engine, AN = window.Analysis, { esc, fdate, panel, pageHead, chip, tile } = A.u;
  const fmtq = A.u.fmt; // exact, for quantities
  const fmt = (n) => { n = Math.round(n); return n === 0 ? '0' : n.toLocaleString('en-IN'); }; // whole rupees on screen; CSV keeps paise
  const r2 = E.r2, today = A.u.today;
  const f2 = (n) => r2(n).toFixed(2);
  const rs = (n) => '₹' + fmt(n);
  const neg = (n, s) => (n < -0.004 ? '<span class="insneg">' + s + '</span>' : s);
  const money = (n) => neg(n, fmt(n));
  const pctTxt = (p, inv) => (p == null ? '<span class="muted">–</span>' : Math.abs(p) < 0.5 ? '<span class="muted">no change</span>' : '<span class="' + ((p >= 0) !== !!inv ? 'insup' : 'insneg') + '">' + (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p).toFixed(0) + '%</span>');
  const pctPlain = (p) => (p == null ? '' : f2(p));

  A.ui.ins = A.ui.ins || { tab: 'cash', by: 'item', month: null, areas: { GST: true, TDS: true, 'Income tax': true } };
  const I = () => A.ui.ins;
  const TABS = [['cash', 'Cash flow'], ['profit', 'Profit analysis'], ['month', 'Month compare'], ['ratios', 'Business ratios'], ['dates', 'Due dates']];
  const inFY = () => { const t = today(), r = E.fyRange(A.ui.fy); return t >= r.from && t <= r.to; };
  const cached = {};
  const memo = (k, fn) => { const key = k + '|' + A.ui.fy + '|' + (A.S.vouchers.length) + '|' + (A.idx && A.idx.rows.length) + '|' + A.asOf(); if (!cached[k] || cached[k].key !== key) cached[k] = { key, v: fn() }; return cached[k].v; };
  const cashFlow = () => memo('cf', () => AN.cashFlow(A.S, A.idx, A.ui.fy));
  const outlook = () => memo('fc', () => AN.forecast(A.S, A.idx, A.asOf()));
  const profit = (by) => memo('pf-' + by, () => AN.profitBy(A.S, A.idx, A.ui.fy, by));
  const focusMonth = () => {
    const months = E.fyMonths(A.ui.fy).map((m) => m.key), cur = I().month;
    if (cur && months.includes(cur)) return cur;
    const tk = today().slice(0, 7); if (months.includes(tk)) return tk;
    const tbl = AN.monthTable(A.S, A.idx); const has = months.filter((k) => tbl.has(k)); return has.length ? has[has.length - 1] : months[0];
  };
  const compare = () => memo('cm-' + focusMonth(), () => AN.compare(A.S, A.idx, A.ui.fy, focusMonth()));
  const ratios = () => memo('rt', () => AN.ratios(A.S, A.idx, A.ui.fy, A.asOf()));
  const filedMap = () => (A.S.tax && A.S.tax.filed) || {};
  const dates = (days) => AN.dueDates(today(), days || 90, { gst: I().areas.GST, tds: I().areas.TDS, tax: I().areas['Income tax'] }).filter((d) => !(d.days < 0 && filedMap()[d.key]));
  const allDates = (days) => AN.dueDates(today(), days || 90);

  // ---------- CSV / PDF / print ----------
  const MN = (m) => m.label.slice(0, 3);
  A.csvExtra = A.csvExtra || {};
  A.csvExtra['ins-cash'] = () => {
    const cf = cashFlow(), out = [['Particulars'].concat(cf.months.map(MN), ['Total'])];
    const row = (label, arr, tot, sign) => out.push([label].concat(arr.map((x) => f2(sign * x)), [f2(sign * tot)]));
    out.push(['Opening cash and bank'].concat(cf.openM.map(f2), [f2(cf.opening)]));
    cf.sections.forEach((s) => {
      if (!s.inflows.length && !s.outflows.length) return;
      out.push([s.title].concat(new Array(13).fill('')));
      s.inflows.forEach((r) => row('  ' + r.label, r.m, r.total, 1)); s.outflows.forEach((r) => row('  ' + r.label, r.m, r.total, -1));
      row('Total ' + s.title.toLowerCase(), s.netM, s.net, 1);
    });
    row('Total net movement', cf.netM, cf.net, 1);
    out.push(['Closing cash and bank'].concat(cf.closeM.map(f2), [f2(cf.closing)]));
    return out;
  };
  A.csvExtra['ins-fc'] = () => {
    const fc = outlook(), c = fc.cols, o = [['Cash outlook as on ' + fdate(fc.asOf)].concat(c.map((x) => x.label))];
    const add = (l, k, s) => o.push([l].concat(c.map((x) => f2((s || 1) * x[k]))));
    add('Cash and bank at start', 'start'); add('Collections: overdue customer bills', 'recvOver'); add('Collections: bills falling due', 'recvDue'); add('Total money in', 'inn');
    add('Payments: overdue supplier bills', 'payOver', -1); add('Payments: supplier bills falling due', 'payDue', -1); add('GST to pay', 'gst', -1); add('Usual running expenses (estimate)', 'exp', -1); add('Total money out', 'outt', -1);
    add('Closing cash and bank', 'end'); return o;
  };
  const BYN = { item: 'Item', party: 'Customer', group: 'Item category' };
  A.csvExtra['ins-profit'] = () => {
    const P = profit(I().by), o = [[BYN[I().by], 'Quantity', 'Bills', 'Sales', 'Cost of goods', 'Profit', 'Margin %']];
    P.rows.forEach((r) => o.push([r.name, f2(r.qty), r.bills, f2(r.revenue), f2(r.cost), f2(r.profit), r.margin == null ? '' : f2(r.margin)]));
    o.push(['Total', '', '', f2(P.total.revenue), f2(P.total.cost), f2(P.total.profit), P.total.margin == null ? '' : f2(P.total.margin)]); return o;
  };
  A.csvExtra['ins-month'] = () => {
    const C = compare(), o = [['Month', 'Sales', 'Purchases', 'Expenses', 'Margin', 'Receipts', 'Payments', 'Sales change vs last month %']];
    C.months.forEach((m) => o.push([m.label, f2(m.sales), f2(m.purch), f2(m.exp), f2(m.margin), f2(m.rec), f2(m.pay), pctPlain(m.dSales)]));
    const t = C.total; o.push(['Total', f2(t.sales), f2(t.purch), f2(t.exp), f2(t.margin), f2(t.rec), f2(t.pay), '']); return o;
  };
  A.csvExtra['ins-ratios'] = () => [['Ratio', 'Value', 'Unit', 'Reading', 'What it means']].concat(ratios().ratios.map((r) => [r.name, r.value == null ? 'n/a' : f2(r.value), r.unit, { good: 'Good', ok: 'OK', watch: 'Watch', info: '', na: '' }[r.level] || '', r.text]));
  A.csvExtra['ins-dates'] = () => [['Due date', 'Return or payment', 'Details', 'Area', 'Days left', 'Status']].concat(dates(120).map((d) => [d.date, d.title, d.what, d.area, d.days, filedMap()[d.key] ? 'Filed ' + filedMap()[d.key] : 'Open']));
  if (A.addReport) {
    const fy = () => A.u.fyTxt();
    A.addReport('ins-cash', 'Cash Flow Statement', () => fy() + ' · direct method · ' + fdate(E.fyRange(A.ui.fy).from) + ' to ' + fdate(E.fyRange(A.ui.fy).to));
    A.addReport('ins-fc', 'Cash Outlook', () => 'Next 90 days from ' + fdate(A.asOf()));
    A.addReport('ins-profit', 'Profit Analysis', () => BYN[I().by] + '-wise · ' + fy() + ' · cost at average purchase rate');
    A.addReport('ins-month', 'Month-wise Comparison', () => fy());
    A.addReport('ins-ratios', 'Business Ratios', () => fy() + ' · as on ' + fdate(A.asOf()));
    A.addReport('ins-dates', 'Due Date Calendar', () => 'Usual dates from ' + fdate(today()) + '. Confirm on the portal; the government can extend dates.');
  }
  const btns = (k) => (A.repBtns ? A.repBtns(k) : '') + '<button type="button" class="btn" data-act="csv" data-k="' + k + '">Download CSV</button>';

  // ---------- small drawing helpers ----------
  const LEVEL = { good: ['Good', 'good'], ok: ['OK', 'warn'], watch: ['Watch', 'bad'], info: ['', ''], na: ['', ''] };
  const lineChart = (labels, vals, aria) => {
    const W = 900, H = 200, L = 60, R = 12, T = 12, B = 26, n = vals.length, lo = Math.min(0, ...vals), hi = Math.max(1, ...vals), span = hi - lo || 1;
    const x = (i) => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = (v) => T + (H - T - B) * (1 - (v - lo) / span);
    let g = ''; for (let i = 0; i <= 3; i++) { const v = lo + span * i / 3, yy = y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" class="grid"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end" class="ax">' + A.u.short(v) + '</text>'; }
    const zero = lo < 0 ? '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="var(--bad)" stroke-dasharray="4 3" stroke-width="1"/>' : '';
    const pts = vals.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="' + esc(aria) + '">' + g + zero + '<polyline fill="none" stroke="var(--c-g, var(--accent))" stroke-width="2.4" stroke-linejoin="round" points="' + pts + '"/>'
      + vals.map((v, i) => '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="3.4" fill="var(--panel)" stroke="var(--c-g, var(--accent))" stroke-width="2"><title>' + esc(labels[i]) + ': ₹' + fmt(v) + '</title></circle>').join('')
      + labels.map((l, i) => '<text x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" class="ax">' + esc(l) + '</text>').join('') + '</svg>';
  };
  const barPair = (labels, a, b, ca, cb, aria) => {
    const W = 900, H = 200, L = 60, R = 8, T = 12, B = 26, n = labels.length, mx = Math.max(1, ...a, ...b), cw = (W - L - R) / n, ch = H - T - B;
    let g = ''; for (let i = 0; i <= 3; i++) { const yy = T + ch - ch * i / 3; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" class="grid"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end" class="ax">' + A.u.short(mx * i / 3) + '</text>'; }
    let bars = ''; labels.forEach((l, i) => { const bw = cw * 0.32, x0 = L + i * cw + cw * 0.14, ha = ch * a[i] / mx, hb = ch * b[i] / mx;
      bars += '<rect x="' + x0 + '" y="' + (T + ch - ha) + '" width="' + bw + '" height="' + ha + '" fill="' + ca + '"><title>' + esc(l) + ' ₹' + fmt(a[i]) + '</title></rect><rect x="' + (x0 + bw + 2) + '" y="' + (T + ch - hb) + '" width="' + bw + '" height="' + hb + '" fill="' + cb + '"><title>' + esc(l) + ' ₹' + fmt(b[i]) + '</title></rect><text x="' + (L + i * cw + cw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="ax">' + esc(l) + '</text>'; });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="' + esc(aria) + '">' + g + bars + '</svg>';
  };

  // ---------- Cash flow tab ----------
  function outlookPanel() {
    if (!inFY()) return panel('Cash outlook · next 90 days', '<p class="muted">The outlook looks ahead from today, so it is shown for the current financial year. Switch the year at the top to ' + esc(A.u.fyTxt()) + ' to see the statement below.</p>');
    const fc = outlook(), c = fc.cols;
    const r = (label, key, sign, cls) => '<tr class="' + (cls || '') + '"><td>' + label + '</td>' + c.map((x) => '<td class="n">' + (x[key] === 0 && !cls ? '<span class="muted">–</span>' : money(sign * x[key])) + '</td>').join('') + '</tr>';
    const warn = fc.short ? '<div class="note bad"><b>Cash may run short.</b> By the ' + esc(fc.lowest.label.toLowerCase()) + ' the balance is expected to be ₹' + fmt(fc.lowest.end) + '. Chase overdue customers or plan supplier payments to avoid this.</div>' : '<div class="note">Cash looks comfortable for the next 90 days on these estimates.</div>';
    const tiles = '<div class="tiles">' + tile('Cash & bank today', rs(fc.opening), 'Cash in hand + bank', fc.opening < 0 ? 'neg' : '') + tile('Money in (90 days)', rs(c.reduce((s, x) => s + x.inn, 0)), 'Customer bills to collect') + tile('Money out (90 days)', rs(c.reduce((s, x) => s + x.outt, 0)), 'Suppliers, GST, expenses') + tile('After 90 days', rs(fc.closing), 'Expected cash & bank', fc.closing < 0 ? 'neg' : '') + '</div>';
    const chart = lineChart(['Today'].concat(c.map((x) => x.label.replace('Next ', '').replace(' days', 'd').replace(' to ', '–'))), [fc.opening].concat(c.map((x) => x.end)), 'Expected cash and bank balance');
    const tbl = '<div class="scroll"><table class="tbl compact"><thead><tr><th></th>' + c.map((x) => '<th class="n">' + esc(x.label) + '</th>').join('') + '</tr></thead><tbody>'
      + r('Cash and bank at start', 'start', 1, '') + '<tr class="sec"><td colspan="4">Money coming in</td></tr>' + r('Overdue customer bills collected', 'recvOver', 1) + r('Customer bills falling due', 'recvDue', 1)
      + '<tr class="sec"><td colspan="4">Money going out</td></tr>' + r('Overdue supplier bills paid', 'payOver', -1) + r('Supplier bills falling due', 'payDue', -1) + r('GST to pay (output less input credit)', 'gst', -1) + r('Usual running expenses (estimate)', 'exp', -1)
      + r('Closing cash and bank', 'end', 1, 'grand') + '</tbody></table></div>';
    const later = fc.later.rec || fc.later.pay ? '<p class="muted sm">Not counted (due after 90 days): to receive ' + rs(fc.later.rec) + ', to pay ' + rs(fc.later.pay) + '.</p>' : '';
    const how = '<p class="muted sm">How this is worked out: today\'s cash and bank, plus customer bills by their due date, less supplier bills by their due date, GST payable on the books, and the average monthly expenses of the last 90 days. Bills already overdue are assumed to settle in the first 30 days. It is an estimate, not a promise.</p>';
    return panel('Cash outlook · next 90 days from ' + fdate(fc.asOf), tiles + warn + '<div class="insch">' + chart + '</div>' + tbl + later + how, A.repBtns ? A.repBtns('ins-fc') + '<button type="button" class="btn" data-act="csv" data-k="ins-fc">CSV</button>' : '');
  }
  function cashTab() {
    const cf = cashFlow(), rng = E.fyRange(A.ui.fy);
    const hasAny = cf.sections.some((s) => s.inflows.length || s.outflows.length);
    const head = '<tr><th>Particulars</th>' + cf.months.map((m) => '<th class="n">' + esc(MN(m)) + '</th>').join('') + '<th class="n">Total</th></tr>';
    const line = (label, arr, tot, sign, cls) => '<tr class="' + (cls || '') + '"><' + (cls ? 'td' : 'td class="in"') + '>' + esc(label) + '</td>' + arr.map((x) => '<td class="n">' + (Math.abs(x) < 0.005 ? '<span class="muted">·</span>' : money(sign * x)) + '</td>').join('') + '<td class="n"><b>' + money(sign * tot) + '</b></td></tr>';
    let body = line('Opening cash and bank', cf.openM, cf.opening, 1, 'sub');
    cf.sections.forEach((s) => {
      if (!s.inflows.length && !s.outflows.length) return;
      body += '<tr class="sec"><td colspan="14">' + esc(s.title) + '</td></tr>';
      s.inflows.forEach((r) => { body += line(r.label, r.m, r.total, 1); }); s.outflows.forEach((r) => { body += line(r.label, r.m, r.total, -1); });
      body += line('Net from ' + s.title.toLowerCase(), s.netM, s.net, 1, 'sub');
    });
    body += line('Net movement in the year', cf.netM, cf.net, 1, 'sub') + line('Closing cash and bank', cf.closeM, cf.closing, 1, 'grand');
    const chk = Math.abs(cf.check) > 0.5 ? '<div class="note bad">The statement is off by ₹' + fmt(cf.check) + ' against the ledgers. Please check for entries that touch cash or bank in an unusual way.</div>' : '';
    const sum = '<div class="tiles">' + tile('Opening', rs(cf.opening), 'Cash & bank at ' + fdate(rng.from)) + tile('Money in', rs(cf.sections.reduce((s, x) => s + x.inTotal, 0)), 'All receipts in the year') + tile('Money out', rs(cf.sections.reduce((s, x) => s + x.outTotal, 0)), 'All payments in the year') + tile('Closing', rs(cf.closing), 'Cash & bank at ' + fdate(rng.to), cf.closing < 0 ? 'neg' : '') + '</div>';
    const chart = hasAny ? '<div class="insch">' + lineChart(cf.months.map(MN), cf.closeM, 'Closing cash and bank by month') + '<div class="legend"><span><i class="sw g"></i>Closing cash and bank at month end</span></div></div>' : '';
    const stmt = hasAny ? sum + chk + chart + '<div class="scroll"><table class="tbl compact ins-cf"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>'
      + '<p class="muted sm">Money moved between cash and bank (contra) is not shown, it only shifts the balance. Collections and payments include advances.</p>' : A.u.empty ? A.u.empty('No cash or bank entries in this year yet.') : '<p class="muted">No cash or bank entries in this year yet.</p>';
    return outlookPanel() + panel('Cash flow statement · ' + A.u.fyTxt(), stmt, '');
  }

  // ---------- Profit tab ----------
  function profitTab() {
    const by = I().by, P = profit(by), seg = (k, l) => '<button type="button" class="seg ' + (by === k ? 'on' : '') + '" data-act="insBy" data-v="' + k + '">' + l + '</button>';
    const segs = '<div class="segs">' + seg('item', 'By item') + seg('party', 'By customer') + seg('group', 'By item category') + '</div>';
    const best = P.rows.find((r) => r.profit > 0), maxP = Math.max(1, ...P.rows.map((r) => Math.abs(r.profit)));
    const tiles = '<div class="tiles">' + tile('Sales', rs(P.total.revenue), 'Before GST, after discount') + tile('Profit', rs(P.total.profit), P.total.margin == null ? 'No cost known yet' : P.total.margin.toFixed(1) + '% margin', P.total.profit < 0 ? 'neg' : '') + tile('Cost of goods', rs(P.total.cost), 'Qty sold × average purchase rate') + tile('Best ' + BYN[by].toLowerCase(), best ? esc(best.name) : '–', best ? rs(best.profit) + ' profit' : '') + '</div>';
    const rowsH = P.rows.map((r) => '<tr><td class="nm">' + esc(r.name) + (r.unknownRev > 0.5 ? ' <span class="chip warn" title="Cost not known for ₹' + fmt(r.unknownRev) + ' of sales">cost missing</span>' : '') + (r.profit < -0.5 ? ' <span class="chip bad">loss</span>' : '') + '</td><td class="n">' + fmtq(r.qty) + '</td><td class="n">' + r.bills + '</td><td class="n">' + fmt(r.revenue) + '</td><td class="n">' + fmt(r.cost) + '</td><td class="n">' + money(r.profit) + '</td><td class="n">' + (r.margin == null ? '<span class="muted">–</span>' : r.margin.toFixed(1) + '%') + '</td><td class="share"><div class="meter"><i style="width:' + Math.min(100, Math.abs(r.profit) / maxP * 100).toFixed(1) + '%' + (r.profit < 0 ? ';background:var(--bad)' : '') + '"></i></div></td></tr>').join('');
    const tbl = P.rows.length ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>' + BYN[by] + '</th><th class="n">Qty sold</th><th class="n">Bills</th><th class="n">Sales ₹</th><th class="n">Cost ₹</th><th class="n">Profit ₹</th><th class="n">Margin</th><th></th></tr></thead><tbody>' + rowsH + '</tbody><tfoot><tr><td>Total</td><td></td><td></td><td class="n">' + fmt(P.total.revenue) + '</td><td class="n">' + fmt(P.total.cost) + '</td><td class="n">' + money(P.total.profit) + '</td><td class="n">' + (P.total.margin == null ? '–' : P.total.margin.toFixed(1) + '%') + '</td><td></td></tr></tfoot></table></div>' : '<p class="muted">No sales in this year yet.</p>';
    const note = '<p class="muted sm">Profit here is sales less the cost of the goods sold, at the average purchase rate of each item (or the purchase rate saved in the item). Services have no goods cost. If an item has no purchase history and no purchase rate, its sales show as “cost missing” and are left out of profit. Running expenses are not split across items, so see Profit &amp; Loss for the net profit.' + (P.total.unknownRev > 0.5 ? ' <b>₹' + fmt(P.total.unknownRev) + '</b> of sales has no cost yet.' : '') + '</p>';
    return segs + panel('Profit by ' + BYN[by].toLowerCase() + ' · ' + A.u.fyTxt(), tiles + tbl + note, '');
  }

  // ---------- Month compare tab ----------
  function monthTab() {
    const C = compare(), f = C.focus, mons = E.fyMonths(A.ui.fy), mlabel = (k) => { const m = mons.find((x) => x.key === k); return m ? m.label : AN.shiftMonth(k, 0); };
    const nm = (k) => { const mo = +k.slice(5, 7) - 1; return E.MONTHS[mo] + ' ' + k.slice(0, 4); };
    const sel = '<div class="filters"><label class="muted sm" for="insMonth">Compare month</label><select id="insMonth" data-f="insMonth" aria-label="Month to compare">' + A.u.opts(mons.map((m) => [m.key, nm(m.key)]), f.key) + '</select></div>';
    const M = [['sales', 'Sales (before GST)', 1], ['purch', 'Purchases (before GST)', -1], ['exp', 'Expenses', -1], ['margin', 'Margin', 1], ['rec', 'Money received', 1], ['pay', 'Money paid', -1]];
    const d = (cur, prev, inv) => pctTxt(Math.abs(prev) > 0.005 ? r2((cur - prev) / Math.abs(prev) * 100) : (Math.abs(cur) < 0.005 ? 0 : null), inv);
    const rows = M.map((m) => '<tr><td class="b">' + m[1] + '</td><td class="n">' + money(f.cur[m[0]]) + '</td><td class="n">' + (f.prev.has ? money(f.prev[m[0]]) : '<span class="muted">–</span>') + '</td><td class="n">' + (f.prev.has ? d(f.cur[m[0]], f.prev[m[0]], m[2] < 0) : '') + '</td><td class="n">' + (f.year.has ? money(f.year[m[0]]) : '<span class="muted">–</span>') + '</td><td class="n">' + (f.year.has ? d(f.cur[m[0]], f.year[m[0]], m[2] < 0) : '') + '</td></tr>').join('');
    const cmp = '<div class="scroll"><table class="tbl"><thead><tr><th></th><th class="n">' + esc(nm(f.key)) + '</th><th class="n">' + esc(nm(AN.shiftMonth(f.key, -1))) + '</th><th class="n">Change</th><th class="n">' + esc(nm(AN.shiftMonth(f.key, -12))) + '</th><th class="n">Change</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      + (!f.year.has ? '<p class="muted sm">No entries for the same month last year, so that column is empty.</p>' : '');
    const tr = C.months.map((m) => '<tr class="' + (m.key === f.key ? 'hl' : '') + '"><td>' + esc(nm(m.key)) + '</td><td class="n">' + (m.has ? fmt(m.sales) : '–') + '</td><td class="n">' + (m.has ? pctTxt(m.dSales) : '') + '</td><td class="n">' + (m.has ? fmt(m.purch) : '–') + '</td><td class="n">' + (m.has ? fmt(m.exp) : '–') + '</td><td class="n">' + (m.has ? money(m.margin) : '–') + '</td><td class="n">' + (m.has ? fmt(m.rec) : '–') + '</td><td class="n">' + (m.has ? fmt(m.pay) : '–') + '</td></tr>').join('');
    const t = C.total, year = '<div class="scroll"><table class="tbl compact"><thead><tr><th>Month</th><th class="n">Sales</th><th class="n">vs last month</th><th class="n">Purchases</th><th class="n">Expenses</th><th class="n">Margin</th><th class="n">Received</th><th class="n">Paid</th></tr></thead><tbody>' + tr + '</tbody><tfoot><tr><td>Total</td><td class="n">' + fmt(t.sales) + '</td><td></td><td class="n">' + fmt(t.purch) + '</td><td class="n">' + fmt(t.exp) + '</td><td class="n">' + money(t.margin) + '</td><td class="n">' + fmt(t.rec) + '</td><td class="n">' + fmt(t.pay) + '</td></tr></tfoot></table></div>';
    const chart = '<div class="insch">' + barPair(C.months.map(MN), C.months.map((m) => m.sales), C.months.map((m) => m.purch), 'var(--c-s, var(--accent))', 'var(--c-p, var(--warn))', 'Sales and purchases by month') + '<div class="legend"><span><i class="sw s"></i>Sales</span><span><i class="sw p"></i>Purchases</span></div></div>';
    const note = '<p class="muted sm">Margin = sales − purchases − expenses of that month, before any change in closing stock, so it is a quick guide and will not match Profit &amp; Loss exactly. Credit notes reduce sales; debit notes reduce purchases.</p>';
    return panel('This month against last month and last year', sel + cmp + note, '') + panel('Month by month · ' + A.u.fyTxt(), chart + year, '');
  }

  // ---------- Ratios tab ----------
  function ratiosTab() {
    const R = ratios();
    const fmtv = (r) => (r.value == null ? '–' : r.unit === '%' ? r.value.toFixed(1) + '%' : r.unit === 'x' ? r.value.toFixed(2) : r.unit === 'days' ? Math.round(r.value) + ' days' : rs(r.value));
    const card = (r) => { const lv = LEVEL[r.level] || LEVEL.na; return '<div class="ratio ' + r.level + '"><div class="rh"><span>' + esc(r.name) + '</span>' + (lv[0] ? chip(lv[0], lv[1]) : '') + '</div><div class="rv">' + fmtv(r) + '</div><div class="rt">' + esc(r.text) + '</div></div>'; };
    const watch = R.ratios.filter((r) => r.level === 'watch');
    const sum = watch.length ? '<div class="note bad"><b>Worth a look:</b> ' + watch.map((r) => esc(r.name)).join(', ') + '.</div>' : (R.ratios.some((r) => r.value != null) ? '<div class="note">Nothing needs urgent attention on these ratios.</div>' : '');
    return panel('Business ratios · ' + A.u.fyTxt() + ' as on ' + fdate(R.end), sum + '<div class="ratios">' + R.ratios.map(card).join('') + '</div><p class="muted sm">The Good / OK / Watch reading uses common rules of thumb for a trading business. Every business is a little different, so treat them as signposts. Debtor, creditor and stock days are worked out on the sales, purchases and cost of goods so far this year (' + R.days + ' days).</p>', '');
  }

  // ---------- Due dates tab ----------
  function datesTab() {
    const areas = ['GST', 'TDS', 'Income tax'], seg = (a) => '<button type="button" class="seg ' + (I().areas[a] ? 'on' : '') + '" data-act="insArea" data-v="' + esc(a) + '">' + a + '</button>';
    const list = dates(120), fm = filedMap();
    const tr = list.map((d) => { const done = !!fm[d.key], cls = d.days < 0 ? 'bad' : d.days <= 7 ? 'warn' : ''; const when = d.days < 0 ? Math.abs(d.days) + ' day' + (Math.abs(d.days) === 1 ? '' : 's') + ' ago' : d.days === 0 ? 'Today' : 'in ' + d.days + ' day' + (d.days === 1 ? '' : 's');
      return '<tr class="' + (done ? 'open' : '') + '"><td class="nm">' + fdate(d.date) + '</td><td><b>' + esc(d.title) + '</b><div class="muted sm">' + esc(d.what) + '</div></td><td>' + chip(d.area, '') + '</td><td>' + (done ? chip('Filed ' + fdate(fm[d.key]), 'good') : chip(when, cls)) + '</td><td class="n"><button type="button" class="btn sm" data-act="dueDone" data-k="' + esc(d.key) + '">' + (done ? 'Undo' : 'Mark done') + '</button></td></tr>'; }).join('');
    const tbl = list.length ? '<div class="scroll"><table class="tbl"><thead><tr><th>Due date</th><th>What</th><th>Area</th><th>When</th><th></th></tr></thead><tbody>' + tr + '</tbody></table></div>' : '<p class="muted">Nothing due in the next 120 days for the areas selected.</p>';
    const reg = A.S.tax || {}, tip = reg.filing === 'Quarterly' ? '<div class="note">Your tax profile says <b>quarterly (QRMP)</b> filing. The monthly GSTR-1 and GSTR-3B dates below still apply to monthly filers; QRMP filers file GSTR-1 by the 13th and GSTR-3B by the 22nd or 24th after each quarter. Pay the monthly tax by the 25th.</div>' : '';
    return '<div class="segs">' + areas.map(seg).join('') + '</div>' + tip + panel('Upcoming due dates', tbl + '<p class="muted sm">These are the usual statutory dates. The government often extends them for some taxpayers or periods, and some depend on your turnover and registration, so please confirm on the official portal before relying on a date. “Mark done” only ticks it here, it does not file anything.</p>', '');
  }

  const TAB_FN = { cash: cashTab, profit: profitTab, month: monthTab, ratios: ratiosTab, dates: datesTab };
  const TAB_KEY = () => ({ cash: 'ins-cash', profit: 'ins-profit', month: 'ins-month', ratios: 'ins-ratios', dates: 'ins-dates' }[I().tab]);
  A.pages.insights = function () {
    if (!TAB_FN[I().tab]) I().tab = 'cash';
    const tabs = '<div class="segs">' + TABS.map((t) => '<button type="button" class="seg ' + (I().tab === t[0] ? 'on' : '') + '" data-act="insTab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
    return pageHead('Insights', 'Cash flow, profit, comparisons, ratios and due dates · ' + A.u.fyTxt(), btns(TAB_KEY())) + tabs + TAB_FN[I().tab]();
  };
  A.H.insTab = (el) => { I().tab = el.dataset.v; A.render(); };
  A.H.insGo = (el) => { I().tab = el.dataset.v; A.go('insights'); };
  A.H.insBy = (el) => { I().by = el.dataset.v; A.render(); };
  A.H.insArea = (el) => { const a = el.dataset.v; I().areas[a] = !I().areas[a]; A.render(); };
  A.H.dueDone = (el) => { const k = el.dataset.k, t = A.S.tax; t.filed = t.filed || {}; if (t.filed[k]) delete t.filed[k]; else t.filed[k] = today(); A.saveMeta(); A.render(); };
  document.addEventListener('change', (e) => { const el = e.target; if (el && el.matches && el.matches('[data-f="insMonth"]')) { I().month = el.value; A.render(); } });

  // ---------- Dashboard panels ----------
  A.dashExtra = function () {
    const out = {};
    let cash = '';
    if (inFY()) {
      const fc = outlook(), c = fc.cols, inn = c.reduce((s, x) => s + x.inn, 0), outt = c.reduce((s, x) => s + x.outt, 0);
      cash = '<div class="mini"><div><span>Today</span><b>' + rs(fc.opening) + '</b></div><div><span>In (90 days)</span><b class="insup">+' + rs(inn) + '</b></div><div><span>Out (90 days)</span><b class="insneg">−' + rs(outt) + '</b></div><div><span>After 90 days</span><b' + (fc.closing < 0 ? ' class="insneg"' : '') + '>' + rs(fc.closing) + '</b></div></div>'
        + (fc.short ? '<div class="note bad">Cash may run short around the ' + esc(fc.lowest.label.toLowerCase()) + '.</div>' : '<div class="note">Cash looks comfortable for the next 90 days.</div>');
    } else cash = '<p class="muted">Outlook is shown for the current financial year.</p>';
    out.cash = panel('Cash outlook · 90 days', cash, '<a class="lnk" href="#insights" data-act="insGo" data-v="cash">Details</a>');
    const nx = allDates(45).filter((d) => !filedMap()[d.key]).slice(0, 5);
    out.dates = panel('Upcoming due dates', nx.length ? '<table class="tbl top5"><tbody>' + nx.map((d) => '<tr><td class="nm"><b>' + esc(d.title) + '</b><div class="muted sm">' + esc(d.what) + '</div></td><td class="n">' + fdate(d.date) + '<div>' + chip(d.days < 0 ? Math.abs(d.days) + 'd late' : d.days === 0 ? 'Today' : d.days + 'd', d.days < 0 ? 'bad' : d.days <= 7 ? 'warn' : '') + '</div></td></tr>').join('') + '</tbody></table>' : '<p class="muted">Nothing due in the next 45 days.</p>', '<a class="lnk" href="#insights" data-act="insGo" data-v="dates">Calendar</a>');
    return out;
  };

  // ---------- Dashboard customise ----------
  const KEY = 'sa_dash';
  const KPI_ALL = [['sales', 'Sales'], ['purchases', 'Purchases'], ['profit', 'Net profit'], ['recv', 'To receive'], ['pay', 'To pay'], ['cash', 'Cash & bank']];
  const PAN_ALL = [['trend', 'Sales trend chart'], ['expo', 'Expense breakdown'], ['top', 'Top customers'], ['alerts', 'Alerts'], ['gst', 'GST at a glance'], ['cust', 'Customer overview'], ['cash', 'Cash outlook (90 days)'], ['dates', 'Upcoming due dates'], ['recent', 'Recent vouchers']];
  const readLay = () => { let t = {}; try { t = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { t = {}; } return t; };
  const writeLay = (t) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) { /* private mode */ } };
  const norm = (all, order, hide) => { const ids = all.map((x) => x[0]); const o = (Array.isArray(order) ? order : []).filter((i) => ids.includes(i)); ids.forEach((i) => { if (!o.includes(i)) o.push(i); }); return { order: o, hide: (Array.isArray(hide) ? hide : []).filter((i) => ids.includes(i)) }; };
  const state = () => { const t = readLay(); return { k: norm(KPI_ALL, t.korder, t.khide), p: norm(PAN_ALL, t.porder, t.phide) }; };
  const save = (s) => writeLay({ korder: s.k.order, khide: s.k.hide, porder: s.p.order, phide: s.p.hide });
  A.dash = {
    layout() { const s = state(); return { kpis: s.k.order.filter((i) => !s.k.hide.includes(i)), panels: s.p.order.filter((i) => !s.p.hide.includes(i)) }; },
    reset() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },
  };
  const listHTML = (g, all, s) => '<ul class="dclist">' + s.order.map((id, i) => { const nm = all.find((x) => x[0] === id)[1], on = !s.hide.includes(id);
    return '<li><label><input type="checkbox" data-act="dashToggle" data-g="' + g + '" data-id="' + id + '"' + (on ? ' checked' : '') + '> <span>' + esc(nm) + '</span></label><span class="mv"><button type="button" class="btn sm" data-act="dashMove" data-g="' + g + '" data-id="' + id + '" data-d="-1" aria-label="Move ' + esc(nm) + ' up"' + (i === 0 ? ' disabled' : '') + '>▲</button><button type="button" class="btn sm" data-act="dashMove" data-g="' + g + '" data-id="' + id + '" data-d="1" aria-label="Move ' + esc(nm) + ' down"' + (i === s.order.length - 1 ? ' disabled' : '') + '>▼</button></span></li>'; }).join('') + '</ul>';
  const customBody = () => { const s = state(); return '<div id="dashCust"><p class="muted sm">Tick what you want on the dashboard and use the arrows to set the order. Saved on this device only.</p><h4>Top cards</h4>' + listHTML('k', KPI_ALL, s.k) + '<h4>Sections</h4>' + listHTML('p', PAN_ALL, s.p) + '</div>'; };
  const redraw = () => { const b = document.getElementById('dashCust'); if (b) b.outerHTML = customBody(); };
  A.H.dashCustom = () => { if (document.getElementById('dashCust')) return; A.openModal({ title: 'Customize dashboard', size: 'md', body: customBody(), foot: '<button type="button" class="btn" data-act="dashReset">Reset to default</button><button type="button" class="btn pri" data-act="mClose">Done</button>', onClose: () => { if ((location.hash || '#dashboard') === '#dashboard') A.render(); } }); };
  A.H.dashToggle = (el) => { const s = state(), g = s[el.dataset.g], id = el.dataset.id; if (el.checked) g.hide = g.hide.filter((x) => x !== id); else if (!g.hide.includes(id)) g.hide.push(id); save(s); };
  A.H.dashMove = (el) => { const s = state(), g = s[el.dataset.g], i = g.order.indexOf(el.dataset.id), j = i + (+el.dataset.d); if (i < 0 || j < 0 || j >= g.order.length) return; [g.order[i], g.order[j]] = [g.order[j], g.order[i]]; save(s); redraw(); };
  A.H.dashReset = () => { A.dash.reset(); redraw(); };
})();
