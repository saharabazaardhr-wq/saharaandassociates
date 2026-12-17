/* Sahara & Associates: analysis engine (no screen code).
   Cash flow, 90-day cash outlook, profit by party / item / category, month comparison, business ratios and the
   GST / TDS / advance-tax due-date calendar. Pure functions on the books, so they can be tested in Node.
   Everything is worked out from the same vouchers and ledgers as the other reports. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.Analysis = factory(root.Engine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { r2, num } = E;
  const isCashAcct = (a) => a.group === 'Cash-in-Hand' || a.group === 'Bank Accounts';
  const cashKeys = (state) => new Set((state.accounts || []).filter(isCashAcct).map((a) => 'a:' + a.id));
  const groupOf = (idx, key) => { if (!key) return ''; if (key[0] === 'p') return 'party'; const a = idx.acctById.get(key.slice(2)); return a ? a.group : ''; };
  const cashAt = (state, idx, keys, date) => r2([...keys].reduce((s, k) => s + E.balanceAt(idx, k, date), 0));

  // ---------- cash flow ----------
  /** What a voucher did to cash and bank, and where to show it. Returns null when cash and bank are not touched (or only moved between themselves). */
  function classify(state, idx, v, keys) {
    const P = E.postingsOf(v);
    const net = r2(P.filter((p) => keys.has(p.acct)).reduce((s, p) => s + p.dr - p.cr, 0));
    if (Math.abs(net) < 0.005) return null;
    const others = P.filter((p) => !keys.has(p.acct)).sort((a, b) => (b.dr + b.cr) - (a.dr + a.cr));
    const g = others.length ? groupOf(idx, others[0].acct) : '';
    const inflow = net > 0;
    let sec = 'op', label;
    if (v.type === 'journal') label = inflow ? 'Other receipts (journal entries)' : 'Other payments (journal entries)';
    else if (g === 'party') label = inflow ? 'Collections from customers' : 'Payments to suppliers';
    else if (g === 'Fixed Assets') { sec = 'inv'; label = inflow ? 'Sale of fixed assets' : 'Purchase of fixed assets'; }
    else if (g === 'Capital Account') { sec = 'fin'; label = inflow ? 'Capital introduced' : 'Drawings / capital withdrawn'; }
    else if (/Loans/.test(g)) { sec = 'fin'; label = inflow ? 'Loans received' : 'Loans repaid'; }
    else if (g === 'Duties & Taxes') label = inflow ? 'GST and tax refunds received' : 'GST, TDS and taxes paid';
    else if (g === 'Direct Expenses' || g === 'Indirect Expenses') label = inflow ? 'Expense refunds received' : 'Expenses paid';
    else if (g === 'Purchase Accounts') label = inflow ? 'Purchase refunds received' : 'Payments to suppliers';
    else if (g === 'Sales Accounts') label = inflow ? 'Collections from customers' : 'Sales refunds paid';
    else if (g === 'Direct Income' || g === 'Indirect Income') label = inflow ? 'Other income received' : 'Other payments';
    else label = inflow ? 'Other receipts' : 'Other payments';
    return { sec, label, inflow, amt: Math.abs(net) };
  }

  /** Direct-method cash flow for a financial year, month by month. Opening + net movement always equals closing (check = 0). */
  function cashFlow(state, idx, sy) {
    const { from, to } = E.fyRange(sy), months = E.fyMonths(sy), keys = cashKeys(state), mi = new Map(months.map((m, i) => [m.key, i]));
    const secs = { op: { title: 'Operating activities', in: new Map(), out: new Map() }, inv: { title: 'Investing activities', in: new Map(), out: new Map() }, fin: { title: 'Financing activities', in: new Map(), out: new Map() } };
    idx.vouchers.forEach((v) => {
      if (v.date < from || v.date > to) return;
      const c = classify(state, idx, v, keys); if (!c) return;
      const m = mi.get(v.date.slice(0, 7)); if (m == null) return;
      const mp = secs[c.sec][c.inflow ? 'in' : 'out'];
      if (!mp.has(c.label)) mp.set(c.label, new Array(12).fill(0));
      mp.get(c.label)[m] += c.amt;
    });
    const sum = (arr) => r2(arr.reduce((s, x) => s + x, 0));
    const rows = (mp) => [...mp.entries()].map(([label, m]) => ({ label, m: m.map(r2), total: sum(m) })).sort((a, b) => b.total - a.total);
    const add = (lists) => { const t = new Array(12).fill(0); lists.forEach((l) => l.m.forEach((x, i) => { t[i] += x; })); return t.map(r2); };
    const sections = ['op', 'inv', 'fin'].map((id) => {
      const s = secs[id], inflows = rows(s.in), outflows = rows(s.out), inM = add(inflows), outM = add(outflows);
      const netM = inM.map((x, i) => r2(x - outM[i]));
      return { id, title: s.title, inflows, outflows, inM, outM, inTotal: sum(inM), outTotal: sum(outM), netM, net: sum(netM) };
    });
    const netM = months.map((_, i) => r2(sections.reduce((s, x) => s + x.netM[i], 0)));
    const opening = cashAt(state, idx, keys, E.addDays(from, -1)), closing = cashAt(state, idx, keys, to);
    const openM = [], closeM = []; let run = opening;
    netM.forEach((n, i) => { openM.push(r2(run)); run = r2(run + n); closeM.push(run); });
    const net = sum(netM);
    return { from, to, months, sections, netM, net, opening, closing, openM, closeM, check: r2(opening + net - closing) };
  }

  // ---------- 90-day cash outlook ----------
  /** Bills still to be collected (side 'Dr') or paid (side 'Cr'), after setting off advances and credit/debit notes, oldest first. */
  function openBills(state, idx, asOf, side) {
    const out = [];
    (state.parties || []).forEach((p) => {
      const b = E.partyBills(state, idx, p.id, asOf);
      const mine = b.bills.filter((x) => x.side === side && x.out > 0.005).sort((x, y) => (x.due < y.due ? -1 : x.due > y.due ? 1 : 0));
      const opp = b.bills.filter((x) => x.side !== side).reduce((s, x) => s + x.out, 0);
      let adv = r2((side === 'Dr' ? b.advCr - b.advDr : b.advDr - b.advCr) + opp);
      mine.forEach((x) => {
        let o = x.out; if (adv > 0) { const t = Math.min(o, adv); o = r2(o - t); adv = r2(adv - t); }
        if (o > 0.005) out.push({ partyId: p.id, party: p.name, no: x.no, due: x.due, amt: o });
      });
    });
    return out;
  }

  /** Cash and bank today, bills expected to come in or go out in the next 30 / 60 / 90 days, GST due and usual expenses. */
  function forecast(state, idx, asOf) {
    const keys = cashKeys(state), opening = cashAt(state, idx, keys, asOf);
    const rec = openBills(state, idx, asOf, 'Dr'), pay = openBills(state, idx, asOf, 'Cr');
    const per = (d) => (d <= 30 ? 0 : d <= 60 ? 1 : d <= 90 ? 2 : 3);
    const zero = () => [0, 0, 0, 0];
    const rOver = zero(), rDue = zero(), pOver = zero(), pDue = zero();
    rec.forEach((b) => { const d = E.daysBetween(asOf, b.due); if (d <= 0) rOver[0] += b.amt; else rDue[per(d)] += b.amt; });
    pay.forEach((b) => { const d = E.daysBetween(asOf, b.due); if (d <= 0) pOver[0] += b.amt; else pDue[per(d)] += b.amt; });
    // GST to pay for the months not yet paid: output tax less input credit on the books today
    let gstNet = 0;
    (state.accounts || []).forEach((a) => { if (/^gst_(out|in)_/.test(a.id)) gstNet -= E.balanceAt(idx, 'a:' + a.id, asOf); });
    gstNet = r2(Math.max(0, gstNet));
    // usual running expenses: average of the last 90 days
    const keysC = keys, back = E.addDays(asOf, -90), startBooks = state.booksFrom || back;
    let spent = 0;
    idx.vouchers.forEach((v) => { if (v.date <= back || v.date > asOf) return; const c = classify(state, idx, v, keysC); if (c && !c.inflow && c.label === 'Expenses paid') spent += c.amt; });
    const covered = Math.max(30, Math.min(90, E.daysBetween(startBooks < back ? back : startBooks, asOf) + 1));
    const monthlyExp = r2(spent / (covered / 30));
    const periods = [{ label: 'Next 30 days', days: 30 }, { label: '31 to 60 days', days: 60 }, { label: '61 to 90 days', days: 90 }];
    let bal = opening; const cols = periods.map((p, i) => {
      const recv = r2(rOver[0] * (i === 0 ? 1 : 0) + rDue[i]), recvOver = i === 0 ? r2(rOver[0]) : 0, recvDue = r2(rDue[i]);
      const payOver = i === 0 ? r2(pOver[0]) : 0, payDue = r2(pDue[i]), gst = i === 0 ? gstNet : 0, exp = monthlyExp;
      const inn = r2(recvOver + recvDue), outt = r2(payOver + payDue + gst + exp);
      const start = r2(bal); bal = r2(bal + inn - outt);
      return Object.assign({}, p, { start, recvOver, recvDue, payOver, payDue, gst, exp, inn, outt, end: bal, recv });
    });
    const lowest = cols.reduce((m, c) => (c.end < m.end ? c : m), cols[0]);
    return {
      asOf, opening, cols, closing: bal, gstNet, monthlyExp, lowest, short: cols.some((c) => c.end < 0),
      later: { rec: r2(rDue[3]), pay: r2(pDue[3]) },
      recDetail: rec.sort((a, b) => (a.due < b.due ? -1 : 1)), payDetail: pay.sort((a, b) => (a.due < b.due ? -1 : 1)),
    };
  }

  // ---------- profit by party / item / category ----------
  /** Cost per unit of an item = average purchase price over the year (purchases less debit notes), else the rate in the item master. */
  function unitCosts(state, to) {
    const m = new Map();
    (state.vouchers || []).forEach((v) => {
      if (v.date > to || (v.type !== 'purchase' && v.type !== 'dnote')) return;
      const sgn = v.type === 'purchase' ? 1 : -1;
      (v.lines || []).forEach((l) => {
        const k = E.itemKey(l.desc), q = num(l.qty); if (!k || !q) return;
        const amt = l.amount != null ? num(l.amount) : E.calcLines([l], false, v.taxMode).lines[0].amount;
        const e = m.get(k) || { q: 0, a: 0 }; e.q += sgn * q; e.a += sgn * amt; m.set(k, e);
      });
    });
    return m;
  }

  /** by: 'party' | 'item' | 'group'. Profit = sale value less quantity sold x average purchase cost. Sales lines with no known cost are counted in sales but not in profit. */
  function profitBy(state, idx, sy, by) {
    const { from, to } = E.fyRange(sy), costs = unitCosts(state, to), rows = new Map();
    let unknown = 0;
    idx.vouchers.forEach((v) => {
      if (v.date < from || v.date > to || (v.type !== 'sale' && v.type !== 'cnote')) return;
      const sg = v.type === 'sale' ? 1 : -1;
      (v.lines || []).forEach((l) => {
        const it = E.findItem(state, l.desc), q = num(l.qty) * sg;
        const rev = (l.amount != null ? num(l.amount) : E.calcLines([l], false, v.taxMode).lines[0].amount) * sg;
        let key, name;
        if (by === 'party') { key = v.partyId; name = E.nameOf(idx, 'p:' + v.partyId); }
        else if (by === 'group') { key = it && it.group ? it.group : '(no group)'; name = key; }
        else { key = E.itemKey(l.desc) || '(no name)'; name = it ? it.name : String(l.desc || '(no name)'); }
        let uc = null;
        if (it && it.kind === 'service') uc = 0;
        else { const c = costs.get(E.itemKey(l.desc)); if (c && c.q > 0 && c.a > 0) uc = c.a / c.q; else if (it && num(it.purchaseRate) > 0) uc = num(it.purchaseRate); }
        const r = rows.get(key) || { key, name, qty: 0, revenue: 0, revKnown: 0, cost: 0, unknownRev: 0, bills: new Set() };
        r.qty += q; r.revenue += rev; r.bills.add(v.id);
        if (uc == null) { r.unknownRev += rev; unknown += rev; } else { r.revKnown += rev; r.cost += uc * q; }
        rows.set(key, r);
      });
    });
    const list = [...rows.values()].map((r) => {
      const profit = r2(r.revKnown - r.cost);
      return { key: r.key, name: r.name, qty: r2(r.qty), bills: r.bills.size, revenue: r2(r.revenue), cost: r2(r.cost), profit, margin: r.revKnown > 0.005 ? r2(profit / r.revKnown * 100) : null, unknownRev: r2(r.unknownRev) };
    }).sort((a, b) => b.profit - a.profit || b.revenue - a.revenue);
    const t = list.reduce((s, r) => ({ revenue: s.revenue + r.revenue, cost: s.cost + r.cost, profit: s.profit + r.profit, unknownRev: s.unknownRev + r.unknownRev }), { revenue: 0, cost: 0, profit: 0, unknownRev: 0 });
    const known = t.revenue - t.unknownRev;
    return { rows: list, total: { revenue: r2(t.revenue), cost: r2(t.cost), profit: r2(t.profit), unknownRev: r2(t.unknownRev), margin: known > 0.005 ? r2(t.profit / known * 100) : null }, from, to };
  }

  // ---------- month comparison ----------
  const EXP_GROUPS = ['Direct Expenses', 'Indirect Expenses'];
  /** Sales, purchases, expenses, receipts and payments for every month that has entries (key YYYY-MM). */
  function monthTable(state, idx) {
    const m = new Map(), get = (k) => { if (!m.has(k)) m.set(k, { sales: 0, purch: 0, exp: 0, rec: 0, pay: 0 }); return m.get(k); };
    idx.vouchers.forEach((v) => {
      const e = get(v.date.slice(0, 7));
      if (v.type === 'sale') e.sales += num(v.taxable); else if (v.type === 'cnote') e.sales -= num(v.taxable);
      else if (v.type === 'purchase') e.purch += num(v.taxable); else if (v.type === 'dnote') e.purch -= num(v.taxable);
      else if (v.type === 'receipt') e.rec += num(v.amount); else if (v.type === 'payment') e.pay += num(v.amount);
    });
    idx.rows.forEach((r) => { const a = r.acct[0] === 'a' ? idx.acctById.get(r.acct.slice(2)) : null; if (a && EXP_GROUPS.includes(a.group)) get(r.date.slice(0, 7)).exp += r.dr - r.cr; });
    m.forEach((e) => { Object.keys(e).forEach((k) => { e[k] = r2(e[k]); }); e.margin = r2(e.sales - e.purch - e.exp); });
    return m;
  }
  const shiftMonth = (ym, n) => { let y = +ym.slice(0, 4), mo = +ym.slice(5, 7) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + '-' + String(mo + 1).padStart(2, '0'); };
  const pct = (cur, prev) => (prev > 0.005 || prev < -0.005 ? r2((cur - prev) / Math.abs(prev) * 100) : null);
  /** The year month by month with the change from the month before, and a focus month against last month and the same month last year. */
  function compare(state, idx, sy, focus) {
    const tbl = monthTable(state, idx), zero = { sales: 0, purch: 0, exp: 0, rec: 0, pay: 0, margin: 0 }, at = (k) => tbl.get(k) || zero;
    const months = E.fyMonths(sy).map((mo) => {
      const cur = at(mo.key), prev = at(shiftMonth(mo.key, -1));
      return Object.assign({ key: mo.key, label: mo.label, has: tbl.has(mo.key), dSales: pct(cur.sales, prev.sales), dPurch: pct(cur.purch, prev.purch), dExp: pct(cur.exp, prev.exp) }, cur);
    });
    const f = focus || months[0].key, pick = (k) => Object.assign({ key: k, has: tbl.has(k) }, at(k));
    const tot = months.reduce((s, x) => { ['sales', 'purch', 'exp', 'rec', 'pay'].forEach((k) => { s[k] += x[k]; }); return s; }, { sales: 0, purch: 0, exp: 0, rec: 0, pay: 0 });
    Object.keys(tot).forEach((k) => { tot[k] = r2(tot[k]); }); tot.margin = r2(tot.sales - tot.purch - tot.exp);
    return { months, total: tot, focus: { key: f, cur: pick(f), prev: pick(shiftMonth(f, -1)), year: pick(shiftMonth(f, -12)) } };
  }

  // ---------- ratios ----------
  const SEC = (B, side, name) => { const s = B[side].find((x) => x.section === name); return s ? s.total : 0; };
  /** Plain business ratios for the year to date, each with a short meaning and a simple good / watch / low reading. */
  function ratios(state, idx, sy, asOf) {
    const { from, to } = E.fyRange(sy), P = E.pnl(state, idx, sy), B = E.balanceSheet(state, idx, sy);
    const end = asOf && asOf < to ? asOf : to, days = Math.max(1, E.daysBetween(from, end) + 1);
    let salesTot = 0, purchTot = 0;
    idx.vouchers.forEach((v) => { if (v.date < from || v.date > end) return; if (v.type === 'sale') salesTot += num(v.total); else if (v.type === 'cnote') salesTot -= num(v.total); else if (v.type === 'purchase') purchTot += num(v.total); else if (v.type === 'dnote') purchTot -= num(v.total); });
    const debtors = SEC(B, 'assets', 'Sundry Debtors'), creditors = SEC(B, 'liab', 'Sundry Creditors'), stock = SEC(B, 'assets', 'Closing Stock');
    const cash = SEC(B, 'assets', 'Cash-in-Hand') + SEC(B, 'assets', 'Bank Accounts');
    const ca = r2(cash + debtors + stock + SEC(B, 'assets', 'Advances to Suppliers') + SEC(B, 'assets', 'Other Current Assets') + SEC(B, 'assets', 'Duties & Taxes'));
    const cl = r2(creditors + SEC(B, 'liab', 'Current Liabilities') + SEC(B, 'liab', 'Advances from Customers') + SEC(B, 'liab', 'Duties & Taxes') + SEC(B, 'liab', 'Bank Accounts'));
    const debt = r2(SEC(B, 'liab', 'Secured Loans') + SEC(B, 'liab', 'Unsecured Loans') + SEC(B, 'liab', 'Loans (Liability)'));
    const equity = r2(SEC(B, 'liab', 'Capital Account') + SEC(B, 'liab', 'Reserves & Surplus'));
    const cogs = r2(P.opening + P.purch.reduce((s, x) => s + x.amt, 0) + P.dexp.reduce((s, x) => s + x.amt, 0) - P.closing);
    const exp = r2(P.iexp.reduce((s, x) => s + x.amt, 0));
    const lvl = (v, good, ok, higherBetter) => (v == null ? 'na' : higherBetter ? (v >= good ? 'good' : v >= ok ? 'ok' : 'watch') : (v <= good ? 'good' : v <= ok ? 'ok' : 'watch'));
    const rt = (id, name, value, unit, text, level) => ({ id, name, value: value == null ? null : r2(value), unit, text, level });
    const dd = salesTot > 0 ? debtors / salesTot * days : null, cd = purchTot > 0 ? creditors / purchTot * days : null, sd = cogs > 0 && stock > 0 ? stock / cogs * days : null;
    const out = [
      rt('gm', 'Gross margin', P.turnover > 0 ? P.gross / P.turnover * 100 : null, '%', 'Of every ₹100 of sales, this much is left after the cost of goods.', lvl(P.turnover > 0 ? P.gross / P.turnover * 100 : null, 20, 10, true)),
      rt('nm', 'Net margin', P.turnover > 0 ? P.net / P.turnover * 100 : null, '%', 'Of every ₹100 of sales, this much is your profit after all expenses.', lvl(P.turnover > 0 ? P.net / P.turnover * 100 : null, 10, 3, true)),
      rt('er', 'Expense ratio', P.turnover > 0 ? exp / P.turnover * 100 : null, '%', 'Running expenses (rent, salary and so on) as a share of sales. Lower is better.', lvl(P.turnover > 0 ? exp / P.turnover * 100 : null, 10, 20, false)),
      rt('cr', 'Current ratio', cl > 0 ? ca / cl : null, 'x', 'Short-term assets for every ₹1 of short-term dues. Above 1.5 is comfortable.', lvl(cl > 0 ? ca / cl : null, 1.5, 1, true)),
      rt('qr', 'Quick ratio', cl > 0 ? (ca - stock) / cl : null, 'x', 'Same as current ratio but without stock, since stock takes time to sell.', lvl(cl > 0 ? (ca - stock) / cl : null, 1, 0.7, true)),
      rt('wc', 'Working capital', ca - cl, '₹', 'Short-term assets less short-term dues: the money available to run the business.', ca - cl >= 0 ? 'good' : 'watch'),
      rt('dd', 'Debtor days', dd, 'days', 'Average days customers take to pay (money to receive against sales so far).', lvl(dd, 30, 60, false)),
      rt('cd', 'Creditor days', cd, 'days', 'Average days you take to pay suppliers. Longer helps cash, but keep suppliers happy.', cd == null ? 'na' : 'info'),
      rt('sd', 'Stock days', sd, 'days', 'Days of sales your stock would last at the current pace.', lvl(sd, 45, 90, false)),
      rt('de', 'Debt to equity', equity > 0 ? debt / equity : null, 'x', 'Loans for every ₹1 of owner money. Below 1 means mostly owner-funded.', lvl(equity > 0 ? debt / equity : null, 1, 2, false)),
    ];
    return { ratios: out, days, from, end, sales: r2(salesTot), purchases: r2(purchTot), ca, cl, debtors: r2(debtors), creditors: r2(creditors), stock: r2(stock), cash: r2(cash) };
  }

  // ---------- due dates ----------
  const iso = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /** The usual statutory dates between today and `days` days ahead (and a few days back, if still open). These are the standard dates; the government can extend them. */
  function dueDates(today, days, opts) {
    const o = Object.assign({ gst: true, tds: true, tax: true }, opts || {}), out = [], y0 = +today.slice(0, 4);
    const add = (date, key, title, what, area) => { out.push({ key, date, title, what, area, days: E.daysBetween(today, date) }); };
    for (let y = y0 - 1; y <= y0 + 1; y++) for (let m = 1; m <= 12; m++) {
      const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1, per = MN[pm - 1] + ' ' + py;
      if (o.gst) { add(iso(y, m, 11), 'gstr1-' + y + m, 'GSTR-1', 'Sales return for ' + per, 'GST'); add(iso(y, m, 20), 'gstr3b-' + y + m, 'GSTR-3B', 'Summary return and tax payment for ' + per, 'GST'); }
      if (o.tds) add(iso(y, m, m === 4 ? 30 : 7), 'tdsdep-' + y + m, 'TDS / TCS deposit', 'Deposit tax deducted in ' + per, 'TDS'); // March deductions: 30 April
    }
    for (let y = y0 - 1; y <= y0 + 1; y++) {
      if (o.tds) { add(iso(y, 7, 31), 'tdsret-q1-' + y, 'TDS return', 'Quarterly TDS return for April to June ' + y, 'TDS'); add(iso(y, 10, 31), 'tdsret-q2-' + y, 'TDS return', 'Quarterly TDS return for July to September ' + y, 'TDS'); add(iso(y, 1, 31), 'tdsret-q3-' + y, 'TDS return', 'Quarterly TDS return for October to December ' + (y - 1), 'TDS'); add(iso(y, 5, 31), 'tdsret-q4-' + y, 'TDS return', 'Quarterly TDS return for January to March ' + y, 'TDS'); }
      if (o.tax) { add(iso(y, 6, 15), 'adv1-' + y, 'Advance tax', 'First instalment (15%) for the year', 'Income tax'); add(iso(y, 9, 15), 'adv2-' + y, 'Advance tax', 'Second instalment (up to 45%)', 'Income tax'); add(iso(y, 12, 15), 'adv3-' + y, 'Advance tax', 'Third instalment (up to 75%)', 'Income tax'); add(iso(y, 3, 15), 'adv4-' + y, 'Advance tax', 'Last instalment (100%)', 'Income tax'); }
      if (o.gst) add(iso(y, 12, 31), 'gstr9-' + y, 'GSTR-9', 'Annual GST return for the year ending March ' + y + ' (if turnover is above ₹2 crore)', 'GST');
    }
    const seen = new Set();
    return out.filter((x) => x.days >= -3 && x.days <= days && !seen.has(x.key) && seen.add(x.key)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.title < b.title ? -1 : 1));
  }

  return { cashFlow, forecast, openBills, profitBy, monthTable, compare, ratios, dueDates, classify, shiftMonth };
});
