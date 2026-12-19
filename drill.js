/* Sahara & Associates: open any line of a statement, the way Tally does.
   Balance Sheet, Profit & Loss (trading account too) and Trial Balance lines are clickable:
     group heading  ->  Group Summary (every ledger in the group with opening, debit, credit, closing)
     ledger line    ->  Ledger (every voucher, running balance)
     voucher        ->  the voucher itself (existing viewer, with Edit)
   "Back" (or the Esc key) goes up one level; the path shown at the top ("Balance Sheet › Sundry Debtors › Rao") can be clicked too.
   Numbers come from Engine.ledger and Engine.balanceAt, the same functions the statements and the Party Ledger use. */
(function () {
  'use strict';
  const A = window.A, E = window.Engine, { esc, fmt, dc, fdate, panel, pageHead, tile } = A.u;
  const STMT = { pnl: 'Profit & Loss', 'balance-sheet': 'Balance Sheet', 'trial-balance': 'Trial Balance' };
  const DRILL = new Set(['group', 'ledger']);
  A.ui.trail = A.ui.trail || [];
  A.ui.grp = A.ui.grp || { name: '', scope: 'bs' };

  // forget the path when you leave the statements for another page
  const render0 = A.render;
  A.render = function () {
    const r = A.routeName();
    if (!STMT[r] && !DRILL.has(r)) A.ui.trail = [];
    return render0.apply(this, arguments);
  };

  const here = () => {
    const r = A.routeName();
    if (STMT[r]) return { r, name: STMT[r] };
    if (r === 'group') return { r, name: A.ui.grp.name, grp: { name: A.ui.grp.name, scope: A.ui.grp.scope } };
    if (r === 'ledger') return { r, name: E.nameOf(A.idx, A.ui.led.key), key: A.ui.led.key };
    return { r, name: r };
  };

  A.H.drill = (el) => {
    const d = el.dataset, cur = here();
    if (d.k) {
      A.ui.trail.push(cur);
      A.ui.led.key = d.k; A.ui.led.fy = null;       // fy null: the ledger starts again at the first day of the chosen financial year
      A.go('ledger');
    } else if (d.g) {
      A.ui.trail.push(cur);
      A.ui.grp = { name: d.g, scope: d.scope === 'tb' ? 'tb' : 'bs' };
      A.go('group');
    } else if (d.r) {
      if (STMT[A.routeName()]) A.ui.trail.push(cur);
      A.go(d.r);
    }
  };

  function restore(t) {
    if (t.grp) A.ui.grp = { name: t.grp.name, scope: t.grp.scope };
    if (t.key) { A.ui.led.key = t.key; A.ui.led.fy = null; }
    A.go(t.r);
  }
  A.H.drillBack = () => { const t = A.ui.trail.pop(); if (t) restore(t); };
  A.H.drillTo = (el) => { const i = Number(el.dataset.i), t = A.ui.trail[i]; if (!t) return; A.ui.trail.length = i; restore(t); };

  // capture phase: runs before forms.js closes a modal, so an open voucher/form takes the Esc first and the page stays where it is
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !A.ui.trail.length) return;
    if ((A.modals && A.modals.length) || document.querySelector('.ov') || document.getElementById('loginOv')) return;
    const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    e.preventDefault(); A.H.drillBack();
  }, true);

  /** The "Back / path" bar shown above a page reached from a statement. */
  A.drillBar = function (currentName) {
    const tr = A.ui.trail; if (!tr.length) return '';
    const crumbs = tr.map((t, i) => '<button type="button" class="lnk" data-act="drillTo" data-i="' + i + '">' + esc(t.name) + '</button>').join('<span class="sepc">›</span>') + '<span class="sepc">›</span><b>' + esc(currentName) + '</b>';
    return '<nav class="trail" aria-label="Where you came from"><button type="button" class="btn sm" data-act="drillBack">← Back to ' + esc(tr[tr.length - 1].name) + '</button><span class="crumbs">' + crumbs + '</span><small class="muted">Esc goes back</small></nav>';
  };

  // the Party Ledger page gets the bar when it was opened from a statement
  const ledger0 = A.pages.ledger;
  A.pages.ledger = function () {
    const html = ledger0.apply(this, arguments);
    return A.drillBar(E.nameOf(A.idx, A.ui.led.key)) + html;
  };

  // ---------- Group Summary ----------
  const partyKind = E.partyKind;
  function partyGroup(p, bal, scope) {
    if (scope === 'tb') return partyKind(p, bal) === 'debtor' ? 'Sundry Debtors' : 'Sundry Creditors';
    return bal > 0 ? (p.type === 'Supplier' ? 'Advances to Suppliers' : 'Sundry Debtors') : (p.type === 'Customer' ? 'Advances from Customers' : 'Sundry Creditors');
  }
  function members(g) {
    const S = A.S, idx = A.idx, { from, to } = E.fyRange(A.ui.fy);
    const row = (key, name) => { const L = E.ledger(S, idx, key, from, to); return { key, name, open: L.opening, dr: L.dr, cr: L.cr, close: L.closing }; };
    if (E.GROUPS[g.name]) {
      return S.accounts.filter((a) => a.group === g.name).sort((a, b) => a.name.localeCompare(b.name)).map((a) => row('a:' + a.id, a.name))
        .filter((r) => Math.abs(r.open) > 0.004 || Math.abs(r.dr) > 0.004 || Math.abs(r.cr) > 0.004 || Math.abs(r.close) > 0.004);
    }
    const out = [];
    S.parties.forEach((p) => {
      const bal = E.balanceAt(idx, 'p:' + p.id, to); if (Math.abs(bal) < 0.005) return;
      if (partyGroup(p, bal, g.scope) === g.name) out.push(row('p:' + p.id, p.name));
    });
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  A.pages.group = function () {
    const g = A.ui.grp, { from, to } = E.fyRange(A.ui.fy);
    if (!g.name) return pageHead('Group Summary', '', '') + panel('', '<div class="empty">Open a group from the Balance Sheet, Profit &amp; Loss or Trial Balance.</div>');
    const nominal = !!E.GROUPS[g.name] && E.isNominal(g.name);
    const rows = members(g), T = rows.reduce((t, r) => { t.open += r.open; t.dr += r.dr; t.cr += r.cr; t.close += r.close; return t; }, { open: 0, dr: 0, cr: 0, close: 0 });
    const body = rows.length
      ? '<div class="scroll"><table class="tbl stmt"><thead><tr><th>Ledger</th>' + (nominal ? '' : '<th class="n">Opening</th>') + '<th class="n">Debit</th><th class="n">Credit</th><th class="n">' + (nominal ? 'Net' : 'Closing') + '</th></tr></thead><tbody>'
        + rows.map((r) => '<tr class="l"><td class="in"><button type="button" class="lnk dl" data-act="drill" data-k="' + esc(r.key) + '" title="Open ledger">' + esc(r.name) + '</button></td>' + (nominal ? '' : '<td class="n">' + dc(r.open) + '</td>') + '<td class="n">' + (r.dr ? fmt(r.dr) : '') + '</td><td class="n">' + (r.cr ? fmt(r.cr) : '') + '</td><td class="n b">' + dc(r.close) + '</td></tr>').join('')
        + '</tbody><tfoot><tr class="grand"><td>Total (' + rows.length + ')</td>' + (nominal ? '' : '<td class="n">' + dc(E.r2(T.open)) + '</td>') + '<td class="n">' + fmt(T.dr) + '</td><td class="n">' + fmt(T.cr) + '</td><td class="n">' + dc(E.r2(T.close)) + '</td></tr></tfoot></table></div>'
      : '<div class="empty">No ledgers with a balance or entries in this group for ' + 'FY ' + esc(E.fyLabel(A.ui.fy)) + '.</div>';
    return A.drillBar(g.name) + pageHead(esc(g.name), 'Group Summary · ' + fdate(from) + ' to ' + fdate(to) + ' · click a ledger to see its vouchers', '')
      + '<div class="tiles t3">' + tile('Ledgers', String(rows.length), '') + tile('Total debit', '₹ ' + fmt(T.dr), '') + tile('Total credit', '₹ ' + fmt(T.cr), '') + '</div>'
      + panel('', body);
  };
})();
