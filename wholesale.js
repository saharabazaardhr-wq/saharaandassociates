/* Sahara & Associates: Wholesale & Distributor page.
   Shows, for the chosen financial year, what the wholesale / distributor parties bought and sold:
   cartons, pieces, free pieces, trade discount, scheme discount and margin. Numbers come from Engine.wsReport.
   The bill itself (cartons, free pieces, schemes) is in forms.js; the party flag and item packing are on their own forms. */
(function () {
  'use strict';
  const A = window.A, E = window.Engine, { esc, fmt, panel, pageHead, chip, tile } = A.u;
  const r2 = E.r2, f2 = (n) => r2(n).toFixed(2);
  const rs = (n) => '₹ ' + fmt(n);
  const pc = (x) => (x == null ? '<span class="muted">–</span>' : x.toFixed(1) + '%');
  const TT = { Normal: 'Normal', Wholesale: 'Wholesale', Retail: 'Retail', Supply: 'Supply' };
  const rep = () => E.wsReport(A.S, A.ui.fy);
  const q = (n) => (Math.round(n * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }); // quantities: no .00
  const nz = (n) => (n ? fmt(n) : '<span class="muted">–</span>');
  const nq = (n) => (n ? q(n) : '<span class="muted">–</span>');
  const bl = (n) => n + (n === 1 ? ' bill' : ' bills');
  const side = (e) => '<td class="n">' + e.bills + '</td><td class="n">' + nq(e.ctn) + '</td><td class="n">' + nq(e.loose) + '</td><td class="n">' + nq(e.free) + '</td><td class="n">' + nz(e.td) + '</td><td class="n">' + nz(e.scheme) + '</td><td class="n">' + nz(e.freeVal) + '</td><td class="n"><b>' + nz(e.benefit) + '</b></td><td class="n">' + nz(e.taxable) + '</td>';
  const HEAD = '<th class="n">Bills</th><th class="n">Cartons</th><th class="n">Loose pcs</th><th class="n">Free pcs</th><th class="n">Trade disc ₹</th><th class="n">Scheme disc ₹</th><th class="n">Free goods ₹</th><th class="n">Total benefit ₹</th><th class="n">Taxable ₹</th>';

  A.pages.wholesale = function () {
    const S = A.S, R = rep(), wsParties = S.parties.filter((p) => p.tradeType === 'Wholesale');
    const nudge = !wsParties.length
      ? '<div class="note imp"><b>No wholesale party yet.</b> Open a party, set <b>Trade type</b> to <b>Wholesale / Distributor</b>, and every sale or purchase bill with that party shows cartons, free pieces, schemes and discounts. Other parties keep the normal bill. <button type="button" class="lnk" data-act="newParty">＋ New party</button></div>' : '';
    const tiles = '<div class="tiles t4">'
      + tile('Wholesale sales', rs(R.sale.taxable), bl(R.sale.bills) + ' · before GST')
      + tile('Cartons and pieces sold', q(R.sale.ctn) + ' ctn', q(R.sale.loose) + ' loose pcs · ' + q(R.sale.free) + ' free pcs given')
      + tile('Scheme and discount given', rs(R.sale.benefit), 'Trade ' + rs(R.sale.td) + ' · scheme ' + rs(R.sale.scheme) + ' · free goods ' + rs(R.sale.freeVal))
      + tile('Your margin on wholesale sales', R.sale.margin == null ? '—' : R.sale.margin.toFixed(1) + '%', 'Over purchase cost, where cost is known')
      + tile('Wholesale purchases', rs(R.purchase.taxable), bl(R.purchase.bills) + ' · before GST')
      + tile('Cartons and pieces bought', q(R.purchase.ctn) + ' ctn', q(R.purchase.loose) + ' loose pcs · ' + q(R.purchase.free) + ' free pcs received')
      + tile('Scheme and discount received', rs(R.purchase.benefit), 'Trade ' + rs(R.purchase.td) + ' · scheme ' + rs(R.purchase.scheme) + ' · free goods ' + rs(R.purchase.freeVal))
      + tile('Wholesale parties', String(wsParties.length), 'Marked in Party Profiles') + '</div>';
    const types = R.types.length
      ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>Side</th><th>Trade type</th><th class="n">Bills</th><th class="n">Taxable ₹</th><th class="n">Total ₹</th></tr></thead><tbody>' + R.types.map((t) => '<tr><td>' + (t.side === 'sale' ? 'Sales' : 'Purchases') + '</td><td>' + chip(esc(TT[t.tt] || t.tt), t.tt === 'Wholesale' ? 'good' : '') + '</td><td class="n">' + t.bills + '</td><td class="n">' + fmt(t.taxable) + '</td><td class="n">' + fmt(t.total) + '</td></tr>').join('') + '</tbody></table></div>'
      : '<div class="empty">No sales or purchases in this year.</div>';
    const partyTbl = (key, label) => {
      const rows = R.parties.filter((p) => p[key].bills);
      if (!rows.length) return panel(label, '<div class="empty">No wholesale ' + (key === 'sale' ? 'sales' : 'purchases') + ' in this year.</div>');
      const T = R[key];
      return panel(label, '<div class="scroll"><table class="tbl"><thead><tr><th>Party</th>' + HEAD + '<th class="n">Margin</th></tr></thead><tbody>' + rows.map((p) => '<tr><td><a class="lnk b" href="#party-' + p.id + '">' + esc(p.name) + '</a></td>' + side(p[key]) + '<td class="n">' + (key === 'sale' ? pc(p[key].margin) : '<span class="muted">–</span>') + '</td></tr>').join('') + '</tbody><tfoot><tr class="grand"><td>Total</td>' + side(T) + '<td class="n">' + (key === 'sale' ? pc(T.margin) : '') + '</td></tr></tfoot></table></div>',
        '<button type="button" class="btn sm" data-act="csv" data-k="ws-parties">Download CSV</button>');
    };
    const items = R.items.length
      ? '<div class="scroll"><table class="tbl"><thead><tr><th>Item</th><th class="n">Pcs / ctn</th><th class="n">Sold ctn</th><th class="n">Sold pcs</th><th class="n">Free given</th><th class="n">Sale margin</th><th class="n">Bought ctn</th><th class="n">Bought pcs</th><th class="n">Free received</th></tr></thead><tbody>'
        + R.items.map((i) => '<tr><td class="b">' + esc(i.name) + '</td><td class="n">' + nq(i.per) + '</td><td class="n">' + nq(i.sale.ctn) + '</td><td class="n">' + nq(i.sale.pcs) + '</td><td class="n">' + nq(i.sale.free) + '</td><td class="n">' + (i.sale.bills ? pc(i.sale.margin) : '<span class="muted">–</span>') + '</td><td class="n">' + nq(i.purchase.ctn) + '</td><td class="n">' + nq(i.purchase.pcs) + '</td><td class="n">' + nq(i.purchase.free) + '</td></tr>').join('') + '</tbody></table></div>'
      : '<div class="empty">No wholesale bills in this year yet.</div>';
    return pageHead('Wholesale & Distributor', 'Cartons, free pieces, schemes and discounts on wholesale parties · FY ' + E.fyLabel(A.ui.fy),
      '<button type="button" class="btn pri" data-act="newV" data-t="sale">＋ Sale invoice</button><button type="button" class="btn" data-act="newV" data-t="purchase">＋ Purchase bill</button>')
      + nudge + tiles + panel('Sales and purchases by trade type', types) + partyTbl('sale', 'Wholesale sales by party') + partyTbl('purchase', 'Wholesale purchases by party')
      + panel('Wholesale items', items, '<button type="button" class="btn sm" data-act="csv" data-k="ws-items">Download CSV</button>');
  };

  A.csvExtra = A.csvExtra || {};
  A.csvExtra['ws-parties'] = () => {
    const R = rep(), o = [['Side', 'Party', 'Bills', 'Cartons', 'Loose pcs', 'Free pcs', 'Trade discount', 'Scheme discount', 'Free goods value', 'Total benefit', 'Taxable', 'Total with GST']];
    ['sale', 'purchase'].forEach((k) => R.parties.filter((p) => p[k].bills).forEach((p) => { const e = p[k]; o.push([k === 'sale' ? 'Sales' : 'Purchases', p.name, e.bills, f2(e.ctn), f2(e.loose), f2(e.free), f2(e.td), f2(e.scheme), f2(e.freeVal), f2(e.benefit), f2(e.taxable), f2(e.total)]); }));
    return o;
  };
  A.csvExtra['ws-items'] = () => {
    const R = rep(), o = [['Item', 'Pcs per carton', 'Sold cartons', 'Sold pcs', 'Free pcs given', 'Sale margin %', 'Bought cartons', 'Bought pcs', 'Free pcs received']];
    R.items.forEach((i) => o.push([i.name, i.per || '', f2(i.sale.ctn), f2(i.sale.pcs), f2(i.sale.free), i.sale.margin == null ? '' : f2(i.sale.margin), f2(i.purchase.ctn), f2(i.purchase.pcs), f2(i.purchase.free)]));
    return o;
  };
})();
