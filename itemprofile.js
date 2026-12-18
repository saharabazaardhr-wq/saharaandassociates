/* Sahara & Associates: item master profile.
   One place to create an item with all its details (group, HSN, GST, tax applicability, rates, stock limits),
   an inventory list that uses them, and a profile page per item at #item-<id>. */
(function () {
  'use strict';
  const E = window.Engine, A = window.A, { r2, num } = E;
  const { esc, fmt, fdate, opts, field, read, chip, tile, panel, pageHead } = A.u;
  const UNITS = ['Nos', 'Pcs', 'Kg', 'Gm', 'MT', 'Ltr', 'Ml', 'Mtr', 'Box', 'Carton', 'Bag', 'Dozen', 'Set', 'Pair', 'Hrs', 'Job'];
  const GST_RATES = [0, 5, 12, 18, 28];
  const TAXT = [['taxable', 'Taxable (GST applies)'], ['nil', 'Nil rated (0%)'], ['exempt', 'Exempt from GST'], ['nongst', 'Non-GST supply']];
  const TAXL = { taxable: 'Taxable', nil: 'Nil rated', exempt: 'Exempt', nongst: 'Non-GST' };
  const STOCK_TYPES = ['sale', 'purchase', 'cnote', 'dnote'];
  const isSvc = (it) => !!it && it.kind === 'service';

  /** GST rate to use on a voucher line for this item (0 unless the item is taxable). */
  A.itemGst = (it) => (it && it.taxType && it.taxType !== 'taxable' ? 0 : num(it && it.gst));
  A.itemGroups = () => { const m = new Map(); (A.S.items || []).forEach((i) => { const t = String(i.group || '').trim().replace(/\s+/g, ' '); if (t && !m.has(t.toLowerCase())) m.set(t.toLowerCase(), t); }); return [...m.values()].sort((a, b) => a.localeCompare(b)); };
  A.itemIsService = isSvc;
  const gstText = (it) => (it.taxType && it.taxType !== 'taxable' ? TAXL[it.taxType] : num(it.gst) + '%');
  const stockOf = (mv, it) => mv.get(E.itemKey(it.name)) || { open: 0, inQty: 0, outQty: 0, onHand: 0 };
  /** '' | 'low' | 'out' | 'over' */
  const stockState = (it, m) => {
    if (isSvc(it) || it.active === false) return '';
    const min = num(it.minQty), max = num(it.maxQty);
    if (min > 0 && m.onHand <= 0) return 'out';
    if (min > 0 && m.onHand <= min) return 'low';
    if (max > 0 && m.onHand > max) return 'over';
    return '';
  };
  const stateChip = (s) => (s === 'out' ? chip('Out of stock', 'bad') : s === 'low' ? chip('Low stock', 'warn') : s === 'over' ? chip('Above maximum', '') : '');
  const missing = (it) => { const m = []; if (!String(it.hsn || '').trim()) m.push(isSvc(it) ? 'SAC' : 'HSN'); if (!String(it.group || '').trim()) m.push('group'); return m; };
  const reorderQty = (it, m) => { const rq = num(it.reorderQty); if (rq > 0) return rq; const mx = num(it.maxQty); return mx > m.onHand ? r2(mx - m.onHand) : 0; };

  // ---------- the form ----------
  A.forms.item = function (id, prefill, o) {
    o = o || {};
    if (A.readOnly) { A.readOnlyNotice(); return; }
    const S = A.S;
    const base = { name: '', code: '', barcode: '', group: '', brand: '', kind: 'goods', active: true, hsn: '', taxType: 'taxable', gst: S.tax.defaultGst, cess: '', unit: 'Nos', saleRate: '', purchaseRate: '', mrp: '', openQty: '', minQty: '', maxQty: '', reorderQty: '', location: '', notes: '', pcsPerBox: '', pcsPerCarton: '', wsRate: '', schBuy: '', schBuyUnit: 'pcs', schFree: '', schDisc: '' };
    const it = id ? S.items.find((x) => x.id === id) : Object.assign(base, prefill || {});
    if (!it) return;
    const f = Object.assign({}, base, it, { taxType: it.taxType || 'taxable', kind: it.kind || 'goods' });
    const autoCode = E.nextItemCode(S);
    const key = E.itemKey(it.name);
    const used = id && S.vouchers.some((v) => STOCK_TYPES.includes(v.type) && (v.lines || []).some((l) => E.itemKey(l.desc) === key));
    const sec = (t) => '<h4 class="fsec">' + t + '</h4>';
    const ov = A.openModal({
      title: id ? 'Edit item · ' + it.name : 'New item', size: 'lg',
      body: '<form id="itemForm" autocomplete="off"><div class="err" id="itErr" hidden></div>'
        + sec('1. Basic details') + '<div class="grid g3">'
        + field('Item name', '<input name="name" value="' + esc(f.name) + '" required>', 'w2')
        + field('Goods or service', '<select name="kind">' + opts([['goods', 'Goods (stock item)'], ['service', 'Service (no stock)']], f.kind) + '</select>')
        + field('Group / category', '<input name="group" list="itGroupList" value="' + esc(f.group) + '" placeholder="e.g. Grocery, Pipes, Stationery">', '', 'Pick one or type a new group')
        + field('Item code (auto)', '<input name="code" class="mono" value="' + esc(f.code || autoCode) + '" readonly aria-readonly="true">', '', 'Made automatically, 6 digits. One item has one code. Search by it in bills.')
        + field('Barcode', '<input name="barcode" class="mono" inputmode="numeric" value="' + esc(f.barcode) + '">')
        + field('Brand', '<input name="brand" value="' + esc(f.brand) + '">')
        + field('Status', '<select name="active">' + opts([['1', 'Active'], ['0', 'Inactive (hidden in vouchers)']], f.active === false ? '0' : '1') + '</select>')
        + '</div><datalist id="itGroupList">' + A.itemGroups().map((g) => '<option value="' + esc(g) + '">').join('') + '</datalist>'
        + sec('2. Tax') + '<div class="grid g4">'
        + field('<span id="lbHsn">HSN code</span>', '<input name="hsn" class="mono" maxlength="8" inputmode="numeric" value="' + esc(f.hsn) + '">', '', '4, 6 or 8 digits')
        + field('Tax applicability', '<select name="taxType">' + opts(TAXT, f.taxType) + '</select>')
        + field('GST rate', '<select name="gst">' + opts(GST_RATES.map((r) => [String(r), r + '%']), String(num(f.gst))) + '</select>')
        + field('Cess %', '<input name="cess" type="number" step="any" min="0" value="' + esc(f.cess || '') + '">', '', 'Only if the item attracts cess')
        + '</div>'
        + sec('3. Rates') + '<div class="grid g4">'
        + field('Selling rate ₹ (before GST)', '<input name="saleRate" type="number" step="any" min="0" value="' + esc(f.saleRate || '') + '">', '', 'Fills in sale invoices')
        + field('Purchase rate ₹ (before GST)', '<input name="purchaseRate" type="number" step="any" min="0" value="' + esc(f.purchaseRate || '') + '">', '', 'Fills in purchase bills')
        + field('MRP ₹', '<input name="mrp" type="number" step="any" min="0" value="' + esc(f.mrp || '') + '">')
        + field('Margin', '<div class="mono" id="itMargin" style="padding:9px 0">—</div>', '', 'On selling rate')
        + '</div>'
        + '<div id="wsSec">' + sec('4. Wholesale packing and scheme <small class="muted">(for wholesale / distributor bills)</small>') + '<div class="grid g4">'
        + field('Pieces in one box', '<input name="pcsPerBox" type="number" step="any" min="0" value="' + esc(f.pcsPerBox || '') + '">', '', 'Inner pack, if any')
        + field('Pieces in one carton', '<input name="pcsPerCarton" type="number" step="any" min="0" value="' + esc(f.pcsPerCarton || '') + '">', '', 'Used to bill in cartons')
        + field('Wholesale rate ₹ per piece', '<input name="wsRate" type="number" step="any" min="0" value="' + esc(f.wsRate || '') + '">', '', 'Used for wholesale parties; blank = selling rate')
        + field('Scheme discount %', '<input name="schDisc" type="number" step="any" min="0" max="100" value="' + esc(f.schDisc || '') + '">', '', 'Fills the Scheme % in wholesale sales')
        + field('Scheme: buy', '<div class="inl"><input name="schBuy" type="number" step="any" min="0" value="' + esc(f.schBuy || '') + '"><select name="schBuyUnit">' + opts([['pcs', 'pieces'], ['ctn', 'cartons']], f.schBuyUnit || 'pcs') + '</select></div>', '', 'e.g. buy 10 cartons')
        + field('Scheme: get free (pieces)', '<input name="schFree" type="number" step="any" min="0" value="' + esc(f.schFree || '') + '">', '', 'e.g. 12 pieces free for every 10 cartons')
        + '</div></div>'
        + '<div id="stockSec">' + sec('5. Stock control') + '<div class="grid g4">'
        + field('Unit', '<select name="unit">' + opts(UNITS, f.unit || 'Nos') + '</select>')
        + field('Opening stock (qty)', '<input name="openQty" type="number" step="any" value="' + esc(f.openQty) + '">', '', 'Quantity in hand when books begin')
        + field('Minimum stock', '<input name="minQty" type="number" step="any" min="0" value="' + esc(f.minQty || '') + '">', '', 'At or below this shows Low stock')
        + field('Maximum stock', '<input name="maxQty" type="number" step="any" min="0" value="' + esc(f.maxQty || '') + '">')
        + field('Reorder quantity', '<input name="reorderQty" type="number" step="any" min="0" value="' + esc(f.reorderQty || '') + '">', '', 'How much to order when low')
        + field('Rack / location', '<input name="location" value="' + esc(f.location) + '">', 'w3')
        + '</div></div>'
        + '<div class="grid g2" style="margin-top:6px">' + field('Notes', '<textarea name="notes" rows="2">' + esc(f.notes) + '</textarea>', 'w2') + '</div>'
        + '</form>',
      foot: (id ? '<button type="button" class="btn dng left" data-act="delItem" data-id="' + id + '"' + (used ? ' disabled title="Used in invoices"' : '') + '>Delete</button>' : '')
        + '<button type="button" class="btn" data-act="mClose">Cancel</button>'
        + (id || o.onSaved ? '' : '<button type="button" class="btn" id="itemSaveNew">Save &amp; add another</button>')
        + '<button type="button" class="btn pri" id="itemSave">Save item</button>',
    });
    const form = ov.querySelector('#itemForm'), el = (n) => form.elements[n];
    const sync = () => {
      const svc = el('kind').value === 'service', taxable = el('taxType').value === 'taxable';
      ov.querySelector('#stockSec').hidden = svc; ov.querySelector('#wsSec').hidden = svc; ov.querySelector('#lbHsn').textContent = svc ? 'SAC code' : 'HSN code';
      el('gst').disabled = !taxable; el('cess').disabled = !taxable;
      const sr = num(el('saleRate').value), pr = num(el('purchaseRate').value);
      ov.querySelector('#itMargin').textContent = sr > 0 && pr > 0 ? (((sr - pr) / sr) * 100).toFixed(1) + '%  (₹ ' + fmt(sr - pr) + ' per ' + (el('unit').value || 'unit') + ')' : '—';
    };
    form.addEventListener('input', sync); form.addEventListener('change', sync); sync();
    const submit = (again) => {
      const d = read(form), eb = ov.querySelector('#itErr'), bad = (m) => { eb.hidden = false; eb.textContent = m; eb.scrollIntoView({ block: 'nearest' }); };
      d.name = d.name.trim().replace(/\s+/g, ' ');
      if (!d.name) return bad('Enter the item name.');
      { const same = S.items.find((x) => x.id !== id && E.nameKey(x.name) === E.nameKey(d.name)); if (same) return bad('An item named “' + same.name + '” already exists. Use that one instead of making it again.'); }
      { const c = d.code.trim().toLowerCase(), bc = d.barcode.trim().toLowerCase();
        const byCode = c && S.items.find((x) => x.id !== id && String(x.code || '').toLowerCase() === c); if (byCode) return bad('Item code ' + d.code.trim() + ' is already used by “' + byCode.name + '”.');
        const byBar = bc && S.items.find((x) => x.id !== id && String(x.barcode || '').toLowerCase() === bc); if (byBar) return bad('This barcode is already used by “' + byBar.name + '”.'); }
      const hsn = String(d.hsn || '').trim();
      if (hsn && !/^\d{4}$|^\d{6}$|^\d{8}$/.test(hsn)) return bad('HSN / SAC should be 4, 6 or 8 digits.');
      const svc = d.kind === 'service', taxable = d.taxType === 'taxable';
      const minQ = num(d.minQty), maxQ = num(d.maxQty);
      if (!svc && maxQ > 0 && minQ > maxQ) return bad('Minimum stock cannot be more than maximum stock.');
      if (['saleRate', 'purchaseRate', 'mrp', 'cess', 'minQty', 'maxQty', 'reorderQty', 'pcsPerBox', 'pcsPerCarton', 'wsRate', 'schBuy', 'schFree', 'schDisc'].some((k) => num(d[k]) < 0)) return bad('Rates and limits cannot be negative.');
      const rec = Object.assign({}, it, {
        name: d.name, code: d.code.trim(), barcode: d.barcode.trim(), group: d.group.trim().replace(/\s+/g, ' '), brand: d.brand.trim(), kind: svc ? 'service' : 'goods', active: d.active !== '0',
        hsn, taxType: d.taxType, gst: taxable ? num(d.gst) : 0, cess: taxable ? r2(num(d.cess)) : 0,
        saleRate: r2(num(d.saleRate)), purchaseRate: r2(num(d.purchaseRate)), mrp: r2(num(d.mrp)),
        unit: svc ? (d.unit || 'Nos') : d.unit, openQty: svc ? 0 : num(d.openQty), minQty: svc ? 0 : minQ, maxQty: svc ? 0 : maxQ, reorderQty: svc ? 0 : num(d.reorderQty),
        location: d.location.trim(), notes: d.notes.trim(),
        pcsPerBox: svc ? 0 : num(d.pcsPerBox), pcsPerCarton: svc ? 0 : num(d.pcsPerCarton), wsRate: svc ? 0 : r2(num(d.wsRate)), schBuy: svc ? 0 : num(d.schBuy), schBuyUnit: d.schBuyUnit === 'ctn' ? 'ctn' : 'pcs', schFree: svc ? 0 : num(d.schFree), schDisc: svc ? 0 : num(d.schDisc),
      });
      if (num(d.schBuy) > 0 && !(num(d.schFree) > 0) && !(num(d.schDisc) > 0)) return bad('A scheme needs free pieces. Fill “get free” or clear “buy”.');
      if (d.schBuyUnit === 'ctn' && num(d.schBuy) > 0 && !(num(d.pcsPerCarton) > 0)) return bad('A scheme counted in cartons needs “Pieces in one carton”.');
      if (num(d.pcsPerBox) > 0 && num(d.pcsPerCarton) > 0 && num(d.pcsPerCarton) < num(d.pcsPerBox)) return bad('A carton cannot hold fewer pieces than one box.');
      if (num(d.schDisc) > 100) return bad('Scheme discount cannot be more than 100%.');
      if (id && E.itemKey(it.name) !== E.itemKey(d.name)) { const lp = E.lockItemProblem(S, it.name); if (lp) return bad(lp); }
      if (id) {
        if (E.itemKey(it.name) !== E.itemKey(d.name)) S.vouchers.forEach((v) => { if (STOCK_TYPES.includes(v.type) && (v.lines || []).some((l) => E.itemKey(l.desc) === key)) { v.lines.forEach((l) => { if (E.itemKey(l.desc) === key) l.desc = d.name; }); A.store.enqueue({ kind: 'voucher', id: v.id }); } });
        S.items[S.items.findIndex((x) => x.id === id)] = rec;
      } else { rec.id = 'i' + E.uid(); if (!rec.code || S.items.some((x) => String(x.code || '') === rec.code)) rec.code = E.nextItemCode(S); S.items.push(rec); }
      A.saveMeta(); A.closeModal(); A.refresh(); A.toast('Item saved');
      if (o.onSaved) o.onSaved(rec);
      if (again) setTimeout(() => A.forms.item(null, { group: rec.group, brand: rec.brand, kind: rec.kind, taxType: rec.taxType, gst: rec.gst, unit: rec.unit }), 60);
    };
    ov.querySelector('#itemSave').addEventListener('click', () => submit(false));
    const sn = ov.querySelector('#itemSaveNew'); if (sn) sn.addEventListener('click', () => submit(true));
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(false); });
  };

  // ---------- inventory list ----------
  const NOGRP = '\u0000none';
  const itemView = () => { if (A.ui.itemView) return A.ui.itemView; let v = ''; try { v = localStorage.getItem('sa_itemview') || ''; } catch (e) { /* private mode */ } return (A.ui.itemView = v === 'flat' ? 'flat' : 'group'); };
  const FILTERS = [['all', 'All'], ['low', 'Low stock'], ['inactive', 'Inactive'], ['incomplete', 'Needs details']];
  A.itemArea = function () {
    const S = A.S, mv = E.itemStock(S), q = (A.ui.itemQ || '').toLowerCase().trim(), g = A.ui.itemG || '', fl = A.ui.itemF || 'all';
    const all = S.items || [];
    const list = all.filter((i) => {
      if (q && ![i.name, i.hsn, i.code, i.barcode, i.group, i.brand].some((x) => String(x || '').toLowerCase().includes(q))) return false;
      if (g && String(i.group || '').trim().toLowerCase() !== g.trim().toLowerCase()) return false;
      if (fl === 'low') return ['low', 'out'].includes(stockState(i, stockOf(mv, i)));
      if (fl === 'inactive') return i.active === false;
      if (fl === 'incomplete') return missing(i).length > 0;
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
    const rowOf = (i) => {
      const m = stockOf(mv, i), svc = isSvc(i), st = stockState(i, m), v = svc ? 0 : r2(Math.max(0, m.onHand) * num(i.purchaseRate));
      const sub = [i.group, i.code && 'Code ' + i.code, i.brand].filter(Boolean).map(esc).join(' · ');
      return { v, low: st === 'low' || st === 'out', html: '<tr class="irow' + (i.active === false ? ' dim' : '') + '"><td class="b">' + (A.isOperator() ? '<span>' + esc(i.name) + '</span>' : '<a class="lnk" href="#item-' + i.id + '">' + esc(i.name) + '</a>') + (svc ? ' <span class="muted sm">service</span>' : '') + (i.active === false ? ' <span class="muted sm">inactive</span>' : '') + (sub ? '<div class="muted sm">' + sub + '</div>' : '') + '</td>'
        + '<td class="mono">' + esc(i.hsn || '—') + '</td><td>' + esc(i.unit || '') + '</td><td class="n">' + gstText(i) + '</td>'
        + '<td class="n">' + (num(i.saleRate) ? fmt(i.saleRate) : '—') + '</td><td class="n opx">' + (num(i.purchaseRate) ? fmt(i.purchaseRate) : '—') + '</td>'
        + '<td class="n ' + (m.onHand < 0 && !svc ? 'red' : '') + '">' + (svc ? '—' : '<b>' + m.onHand + '</b>') + (st ? '<div>' + stateChip(st) + '</div>' : '') + '</td>'
        + '<td class="n">' + (svc || !num(i.minQty) ? '—' : num(i.minQty)) + '</td><td class="n opx">' + (svc ? '—' : fmt(v)) + '</td>'
        + '<td><div class="ra"><button type="button" class="lnk" data-act="editItem" data-id="' + i.id + '">Edit</button></div></td></tr>' };
    };
    const view = itemView();
    let val = 0, lowN = 0, body = '', ngroups = 0;
    if (view === 'flat') {
      list.forEach((i) => { const r = rowOf(i); val += r.v; if (r.low) lowN++; body += r.html; });
    } else {
      // one heading per group; click it to open or close the items under it
      const gm = new Map();
      const label = new Map();                         // "Rice" and "rice " are one group
      list.forEach((i) => { const t = String(i.group || '').trim().replace(/\s+/g, ' '), k = t ? t.toLowerCase() : NOGRP; if (!gm.has(k)) { gm.set(k, []); label.set(k, t); } gm.get(k).push(i); });
      const keys = [...gm.keys()].sort((x, y) => (x === NOGRP) - (y === NOGRP) || x.localeCompare(y, undefined, { sensitivity: 'base' }));
      ngroups = keys.length;
      const auto = !!(q || g || fl !== 'all');           // searching or filtering: show what matched, already open
      const open = A.ui.itemOpen || (A.ui.itemOpen = {});
      keys.forEach((k) => {
        const rs = gm.get(k).map(rowOf), gv = rs.reduce((t, r) => r2(t + r.v), 0), gl = rs.filter((r) => r.low).length, inc = gm.get(k).filter((i) => missing(i).length).length;
        const isOpen = open[k] === undefined ? auto : open[k];
        val += gv; lowN += gl;
        body += '<tr class="grow' + (isOpen ? ' gopen' : '') + '"><td colspan="10"><button type="button" class="gbtn" data-act="itemGrp" data-g="' + esc(k) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '"><span class="car">' + (isOpen ? '▾' : '▸') + '</span><b class="gn">' + esc(k === NOGRP ? 'No group' : label.get(k)) + '</b>'
          + '<span class="gc">' + rs.length + ' item' + (rs.length === 1 ? '' : 's') + '</span>'
          + (gl ? '<span class="gchip bad">' + gl + ' low</span>' : '') + (inc ? '<span class="gchip warn">' + inc + ' need details</span>' : '')
          + '<span class="gv opx">₹ ' + fmt(gv) + '</span></button></td></tr>' + (isOpen ? rs.map((r) => r.html).join('') : '');
      });
    }
    const none = all.length ? 'No item matches.' : 'No items yet. Add an item once with all its details, or they appear when you make a sale or purchase.';
    const head = '<thead><tr><th>Item</th><th>HSN</th><th>Unit</th><th class="n">GST</th><th class="n">Sale rate</th><th class="n opx">Buy rate</th><th class="n">Stock</th><th class="n">Min</th><th class="n opx">Value ₹</th><th></th></tr></thead>';
    const cnt = list.length + ' item' + (list.length === 1 ? '' : 's') + (view === 'group' ? ' in ' + ngroups + ' group' + (ngroups === 1 ? '' : 's') : '');
    const table = list.length ? '<div class="scroll"><table class="tbl itbl">' + head + '<tbody>' + body + '</tbody><tfoot><tr><td colspan="8">' + cnt + (A.isOperator() ? '' : ' · Stock value at purchase rate') + (lowN ? ' · ' + lowN + ' item' + (lowN === 1 ? '' : 's') + ' low' : '') + '</td><td class="n opx">' + fmt(val) + '</td><td></td></tr></tfoot></table></div>' : '<div class="empty">' + none + '</div>';
    return table + '<div class="note">Stock = opening + purchased − sold, counted across all years.' + (A.isOperator() ? '' : ' Click an item name for its full profile. It does not change the closing stock value used in Profit &amp; Loss. Enter that on the Profit &amp; Loss page.') + '</div>';
  };
  A.pages.items = function () {
    const groups = A.itemGroups(), g = A.ui.itemG || '', fl = A.ui.itemF || 'all';
    const filt = '<div class="filters"><input type="search" data-f="itemQ" placeholder="Search name, HSN, code, barcode, group or brand" value="' + esc(A.ui.itemQ || '') + '" aria-label="Search items">'
      + (groups.length ? '<select id="itemG" aria-label="Group"><option value="">All groups</option>' + opts(groups, g) + '</select>' : '') + '</div>'
      + '<div class="segs">' + FILTERS.map((f) => '<button type="button" class="seg ' + (fl === f[0] ? 'on' : '') + '" data-act="itemF" data-v="' + f[0] + '">' + f[1] + '</button>').join('')
      + '<span class="segsp"></span>' + [['group', 'By group'], ['flat', 'Full list']].map((f) => '<button type="button" class="seg ' + (itemView() === f[0] ? 'on' : '') + '" data-act="itemView" data-v="' + f[0] + '">' + f[1] + '</button>').join('')
      + (itemView() === 'group' ? '<button type="button" class="seg" data-act="itemOpenAll" data-v="1">Open all</button><button type="button" class="seg" data-act="itemOpenAll" data-v="0">Close all</button>' : '') + '</div>';
    const nocode = (A.S.items || []).filter((i) => !String(i.code || '').trim()).length;
    const codeBar = nocode ? '<div class="note imp"><b>' + nocode + ' item' + (nocode === 1 ? '' : 's') + '</b> ' + (nocode === 1 ? 'has' : 'have') + ' no item code yet. <button type="button" class="lnk" data-act="itemCodes">Give each a 6-digit code</button></div>' : '';
    return pageHead('Inventory', 'One profile per item: group, HSN, GST, rates and stock limits.' + (A.isOperator() ? '' : ' Click an item to see everything about it.') + '', '<button type="button" class="btn pri" data-act="newItem">＋ New item</button>') + panel('', codeBar + filt + '<div id="itemArea">' + A.itemArea() + '</div>');
  };
  A.H.itemF = (el) => { A.ui.itemF = el.dataset.v; A.render(); };
  A.H.itemCodes = () => {
    if (A.readOnly) { A.readOnlyNotice(); return; }
    const todo = (A.S.items || []).filter((i) => !String(i.code || '').trim()).sort((a, b) => a.name.localeCompare(b.name));
    todo.forEach((i) => E.ensureItemCode(A.S, i));
    A.saveMeta(); A.render(); A.toast(todo.length + ' item code' + (todo.length === 1 ? '' : 's') + ' made');
  };
  const redraw = () => { const ia = document.getElementById('itemArea'); if (ia) ia.innerHTML = A.itemArea(); };
  A.H.itemView = (el) => { A.ui.itemView = el.dataset.v === 'flat' ? 'flat' : 'group'; try { localStorage.setItem('sa_itemview', A.ui.itemView); } catch (e) { /* private mode */ } A.render(); };
  A.H.itemGrp = (el) => {
    const open = A.ui.itemOpen || (A.ui.itemOpen = {}), k = el.dataset.g, was = el.getAttribute('aria-expanded') === 'true';
    open[k] = !was; redraw();
    const b = [...document.querySelectorAll('#itemArea .gbtn')].find((x) => x.dataset.g === k); if (b) b.focus();
  };
  A.H.itemOpenAll = (el) => {
    const open = A.ui.itemOpen = {}, on = el.dataset.v === '1';
    (A.S.items || []).forEach((i) => { const t = String(i.group || '').trim().replace(/\s+/g, ' '); open[t ? t.toLowerCase() : NOGRP] = on; });
    redraw();
  };
  document.addEventListener('change', (e) => { if (e.target.id === 'itemG') { A.ui.itemG = e.target.value; const ia = document.getElementById('itemArea'); if (ia) ia.innerHTML = A.itemArea(); } });

  // ---------- profile page ----------
  A.pages.itemProfile = function (id) {
    const S = A.S, it = (S.items || []).find((x) => x.id === id);
    if (!it) return pageHead('Item not found', '', '<a class="btn" href="#items">Back to inventory</a>');
    const mv = E.itemStock(S), m = stockOf(mv, it), svc = isSvc(it), st = stockState(it, m), { from, to } = E.fyRange(A.ui.fy), key = E.itemKey(it.name);
    let sQty = 0, sVal = 0, pQty = 0, pVal = 0;
    S.vouchers.forEach((v) => {
      if ((v.type !== 'sale' && v.type !== 'purchase') || v.date < from || v.date > to) return;
      const c = E.calcLines(v.lines || [], false, v.taxMode);
      (v.lines || []).forEach((l, i) => { if (E.itemKey(l.desc) !== key) return; const a = c.lines[i] ? num(c.lines[i].amount) : 0; if (v.type === 'sale') { sQty += E.lineQty(l); sVal += a; } else { pQty += E.lineQty(l); pVal += a; } });
    });
    const sr = num(it.saleRate), pr = num(it.purchaseRate), unit = esc(it.unit || '');
    const margin = sr > 0 && pr > 0 ? (((sr - pr) / sr) * 100).toFixed(1) + '%' : '—';
    const miss = missing(it), rq = reorderQty(it, m);
    const head = pageHead(esc(it.name), [it.group, it.code && 'Code ' + it.code, it.brand].filter(Boolean).map(esc).join(' · ') + ' ' + (svc ? chip('Service', '') : '') + (it.active === false ? ' ' + chip('Inactive', '') : '') + ' ' + stateChip(st),
      '<a class="btn" href="#items">← Inventory</a>' + (svc ? '' : '<button type="button" class="btn" data-act="itemLedger" data-id="' + id + '">Stock ledger</button>') + '<button type="button" class="btn pri" data-act="editItem" data-id="' + id + '">Edit item</button>');
    const nudge = miss.length ? '<div class="note imp">This item still needs: <b>' + miss.join(', ') + '</b>. <button type="button" class="lnk" data-act="editItem" data-id="' + id + '">Add details</button></div>' : '';
    const low = (st === 'low' || st === 'out') ? '<div class="note imp">Stock is ' + (st === 'out' ? 'finished' : 'low') + ': ' + m.onHand + ' ' + unit + ' in hand, minimum ' + num(it.minQty) + '.' + (rq ? ' Suggested order: <b>' + rq + ' ' + unit + '</b>.' : '') + '</div>' : '';
    const tiles = '<div class="tiles t4">'
      + (svc ? tile('Type', 'Service', 'No stock kept') : tile('Stock in hand', m.onHand + ' ' + unit, (num(it.pcsPerCarton) > 0 && m.onHand >= 0 ? Math.floor(m.onHand / num(it.pcsPerCarton)) + ' ctn + ' + r2(m.onHand % num(it.pcsPerCarton)) + ' pcs · ' : '') + 'Opening ' + m.open + ' · in ' + m.inQty + ' · out ' + m.outQty, m.onHand < 0 ? 'neg' : ''))
      + (svc ? '' : tile('Stock value', '₹ ' + fmt(Math.max(0, m.onHand) * pr), 'At purchase rate'))
      + tile('Selling rate', sr ? '₹ ' + fmt(sr) : '—', it.mrp ? 'MRP ₹ ' + fmt(it.mrp) : 'Before GST')
      + tile('Purchase rate', pr ? '₹ ' + fmt(pr) : '—', 'Margin ' + margin)
      + tile('Sold · FY ' + E.fyLabel(A.ui.fy), sQty + ' ' + unit, '₹ ' + fmt(sVal) + ' before GST')
      + tile('Bought · FY ' + E.fyLabel(A.ui.fy), pQty + ' ' + unit, '₹ ' + fmt(pVal) + ' before GST') + '</div>';
    const kv = (k, v) => '<div class="kv"><dt>' + k + '</dt><dd>' + (v === '' || v == null ? '<span class="muted">—</span>' : v) + '</dd></div>';
    const cards = '<div class="grid g3">'
      + panel('Basic details', '<dl class="kvs">' + kv('Item code', esc(it.code)) + kv('Barcode', esc(it.barcode)) + kv('Group', esc(it.group)) + kv('Brand', esc(it.brand)) + kv('Type', svc ? 'Service' : 'Goods') + kv('Status', it.active === false ? 'Inactive' : 'Active') + kv('Notes', esc(it.notes)) + '</dl>')
      + panel('Tax', '<dl class="kvs">' + kv(svc ? 'SAC' : 'HSN', esc(it.hsn)) + kv('Applicability', TAXL[it.taxType || 'taxable']) + kv('GST rate', gstText(it)) + kv('Cess', num(it.cess) ? num(it.cess) + '%' : '') + '</dl>')
      + panel('Stock control', svc ? '<p class="muted">Services have no stock.</p>' : '<dl class="kvs">' + kv('Unit', unit) + kv('Minimum stock', num(it.minQty) ? num(it.minQty) + ' ' + unit : '') + kv('Maximum stock', num(it.maxQty) ? num(it.maxQty) + ' ' + unit : '') + kv('Reorder qty', num(it.reorderQty) ? num(it.reorderQty) + ' ' + unit : '') + kv('Rack / location', esc(it.location)) + '</dl>')
      + (!svc && (num(it.pcsPerCarton) || num(it.pcsPerBox) || num(it.wsRate) || num(it.schFree) || num(it.schDisc)) ? panel('Wholesale packing and scheme', '<dl class="kvs">' + kv('Pieces per box', num(it.pcsPerBox) || '') + kv('Pieces per carton', num(it.pcsPerCarton) || '') + kv('Wholesale rate', num(it.wsRate) ? '₹ ' + fmt(it.wsRate) + ' per ' + unit : '') + kv('Scheme', num(it.schFree) ? 'Buy ' + num(it.schBuy) + ' ' + (it.schBuyUnit === 'ctn' ? 'cartons' : 'pieces') + ', get ' + num(it.schFree) + ' pieces free' : '') + kv('Scheme discount', num(it.schDisc) ? num(it.schDisc) + '%' : '') + '</dl>') : '')
      + '</div>';
    const mvs = svc ? { rows: [] } : E.itemMoves(S, it.name);
    const rows = mvs.rows.slice().reverse().slice(0, 15).map((r) => { const p = A.idx.partyById.get(r.partyId); return '<tr><td>' + fdate(r.date) + '</td><td><button type="button" class="lnk" data-act="vView" data-id="' + r.vid + '">' + esc(r.no) + '</button></td><td>' + esc(E.TYPE_LABEL[r.type] || r.type) + '</td><td>' + (p ? '<a class="lnk" href="#party-' + p.id + '">' + esc(p.name) + '</a>' : '—') + '</td><td class="n">' + (r.inQty || '') + '</td><td class="n">' + (r.outQty || '') + '</td><td class="n">' + r.bal + '</td></tr>'; }).join('');
    const hist = svc ? '' : panel('Recent movement', rows ? '<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Voucher</th><th>Type</th><th>Party</th><th class="n">In</th><th class="n">Out</th><th class="n">Balance</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (mvs.rows.length > 15 ? '<p class="muted sm">Latest 15 of ' + mvs.rows.length + '. Open Stock ledger for all.</p>' : '') : '<div class="empty">No purchase or sale of this item yet.</div>');
    return head + nudge + low + tiles + cards + hist;
  };
})();
