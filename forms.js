/* Forms, voucher view, event handlers, boot. */
(function () {
  'use strict';
  const E = window.Engine, A = window.A, { r2, num } = E;
  const { esc, fmt, fdate, today, opts, field, fields, read, stateOpts, chip } = A.u;
  const UNITS = ['Nos', 'Pcs', 'Kg', 'MT', 'Ltr', 'Mtr', 'Box', 'Set', 'Pair', 'Hrs', 'Job'];
  const GST_RATES = [0, 5, 12, 18, 28];

  // ---------- data mutations ----------
  A.upsertVoucher = function (v) {
    { const lk = E.lockProblem(A.S, v); if (lk) { A.toast(lk, 'bad'); return; } }
    const i = A.S.vouchers.findIndex((x) => x.id === v.id);
    if (i >= 0) A.S.vouchers[i] = v; else A.S.vouchers.push(v);
    A.store.enqueue({ kind: 'voucher', id: v.id });
    A.refresh();
  };
  A.deleteVoucher = function (id) {
    { const lk = E.lockDeleteProblem(A.S, id); if (lk) { A.toast(lk, 'bad'); return; } }
    A.S.vouchers.forEach((x) => { if (x.alloc && x.alloc.some((a) => a.ref === id)) { x.alloc = x.alloc.filter((a) => a.ref !== id); A.store.enqueue({ kind: 'voucher', id: x.id }); } });
    A.S.vouchers = A.S.vouchers.filter((x) => x.id !== id);
    A.store.enqueue({ kind: 'voucher', id });
    A.refresh();
  };
  A.upsertPO = function (o) {
    if (!Array.isArray(A.S.pos)) A.S.pos = [];
    const i = A.S.pos.findIndex((x) => x.id === o.id);
    if (i >= 0) A.S.pos[i] = o; else A.S.pos.push(o);
    A.store.enqueue({ kind: 'po', id: o.id });
    A.refresh();
  };
  A.deletePO = function (id) {
    A.S.pos = (A.S.pos || []).filter((x) => x.id !== id);
    A.S.vouchers.forEach((v) => { if (v.poId === id) { delete v.poId; A.store.enqueue({ kind: 'voucher', id: v.id }); } });
    A.store.enqueue({ kind: 'po', id });
    A.refresh();
  };
  A.saveMeta = () => { A.store.enqueue({ kind: 'meta' }); };

  // ---------- party form ----------
  const PARTY_SPEC = [
    { k: 'name', l: 'Party name', c: 'w2', a: ' required' },
    { k: 'type', l: 'Type', t: 'select', o: [['Customer', 'Customer (we sell to)'], ['Supplier', 'Supplier (we buy from)'], ['Both', 'Both']] },
    { k: 'contactPerson', l: 'Contact person' },
    { k: 'phone', l: 'Phone' }, { k: 'email', l: 'Email', t: 'email' },
    { k: 'gstin', l: 'GSTIN', a: ' maxlength="15" autocapitalize="characters" placeholder="Leave empty if unregistered"', h: '<span id="gstHint"></span>' },
    { k: 'pan', l: 'PAN', a: ' maxlength="10" autocapitalize="characters"' },
    { k: 'address', l: 'Address', t: 'textarea', rows: 2, c: 'w2' },
    { k: 'city', l: 'City' }, { k: 'stateCode', l: 'State', t: 'select', o: [['', 'Select state']].concat(stateOpts()) }, { k: 'pin', l: 'PIN code', a: ' inputmode="numeric" maxlength="6"' },
    { k: 'tradeType', l: 'Trade type', t: 'select', o: [['', 'Normal'], ['Wholesale', 'Wholesale / Distributor'], ['Retail', 'Retail'], ['Supply', 'Supply (institutional)']], h: 'Wholesale parties get the distributor bill: cartons, free pieces, schemes and discounts' },
    { k: 'defTd', l: 'Default trade discount %', t: 'number', c: 'wsf', h: 'Fills each bill line for this party' },
    { k: 'defSch', l: 'Default scheme discount %', t: 'number', c: 'wsf', h: 'Fills each bill line for this party' },
    { k: 'creditDays', l: 'Credit days', t: 'number', h: 'Due date = invoice date + credit days' },
    { k: 'creditLimit', l: 'Credit limit (₹)', t: 'number' },
    { k: 'opening', l: 'Opening balance (₹)', t: 'number', h: 'As on the day books begin' },
    { k: 'openingType', l: 'Opening is', t: 'select', o: [['Dr', 'Dr — they owe us'], ['Cr', 'Cr — we owe them']] },
    { k: 'bankName', l: 'Bank name' }, { k: 'bankAcc', l: 'Account number' }, { k: 'ifsc', l: 'IFSC' },
    { k: 'notes', l: 'Notes', t: 'textarea', rows: 2, c: 'w2' },
  ];
  A.forms.party = async function (id, o) {
    if (A.S.demo) { if (await A.confirm('<b>Sample data</b> is open. Parties made here are not saved.<br>Start your own empty books?', 'Start my books')) A.startFresh(); return; }
    o = o || {};
    const p = id ? A.S.parties.find((x) => x.id === id) : Object.assign({ type: o.type || 'Customer', creditDays: 30, opening: '', openingType: o.type === 'Supplier' ? 'Cr' : 'Dr', stateCode: A.S.company.stateCode }, {});
    const used = id && (A.S.vouchers.some((v) => v.partyId === id || v.counter === 'p:' + id || v.paidFrom === 'p:' + id));
    const ov = A.openModal({
      title: id ? 'Edit party' : 'New party', size: 'lg',
      body: '<form id="partyForm" autocomplete="off"><div class="err" id="pfErr" hidden></div><div class="grid g4">' + fields(PARTY_SPEC, p) + '</div></form>',
      foot: (id ? '<button type="button" class="btn dng left" data-act="delParty" data-id="' + id + '"' + (used ? ' disabled title="Has transactions"' : '') + '>Delete</button>' : '') + '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="partySave">Save party</button>',
    });
    const form = ov.querySelector('#partyForm'), g = (n) => form.elements[n];
    const hint = () => {
      const v = g('gstin').value.trim().toUpperCase(), h = ov.querySelector('#gstHint');
      if (!v) { h.textContent = ''; h.className = ''; return; }
      if (E.GSTIN_RE.test(v)) { h.textContent = 'Valid format · ' + (E.stateName(v.slice(0, 2)) || 'unknown state'); h.className = 'ok'; } else { h.textContent = 'Check the format (15 characters)'; h.className = 'bad'; }
    };
    g('gstin').addEventListener('input', () => { g('gstin').value = g('gstin').value.toUpperCase(); hint(); const v = g('gstin').value; if (E.GSTIN_RE.test(v)) { g('stateCode').value = v.slice(0, 2); if (!g('pan').value) g('pan').value = v.slice(2, 12); } });
    hint();
    { const tt = () => { const w = g('tradeType').value === 'Wholesale'; form.querySelectorAll('.wsf').forEach((el) => { el.hidden = !w; }); }; g('tradeType').addEventListener('change', tt); tt(); }
    const submit = () => {
      const d = read(form), err = [];
      d.name = d.name.trim(); d.gstin = d.gstin.trim().toUpperCase(); d.pan = d.pan.trim().toUpperCase();
      if (!d.name) err.push('Enter the party name.');
      { const c = E.ledgerClash(A.S, d.name, id); if (c) err.push(c.kind === 'party' ? 'A party named “' + c.name + '” already exists. Use that one instead of making it again.' : 'A ledger named “' + c.name + '” already exists, so this name cannot be used for a party.'); }
      if (d.gstin && A.S.parties.some((x) => x.id !== id && String(x.gstin || '').toUpperCase() === d.gstin)) err.push('This GSTIN is already saved for another party (' + A.S.parties.find((x) => x.id !== id && String(x.gstin || '').toUpperCase() === d.gstin).name + ').');
      if (d.gstin && !E.GSTIN_RE.test(d.gstin)) err.push('GSTIN format is not valid.');
      if (d.pan && !E.PAN_RE.test(d.pan)) err.push('PAN format is not valid.');
      if (!d.stateCode && d.type !== 'Supplier') err.push('Select the state so GST can be split correctly (CGST + SGST or IGST).');
      const eb = ov.querySelector('#pfErr');
      if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); eb.scrollIntoView({ block: 'nearest' }); return; }
      const rec = Object.assign({}, p || {}, d, { id: id || ('p' + E.uid()), state: E.stateName(d.stateCode), creditDays: num(d.creditDays), creditLimit: num(d.creditLimit), opening: r2(num(d.opening)), tradeType: d.tradeType || '', defTd: d.tradeType === 'Wholesale' ? num(d.defTd) : 0, defSch: d.tradeType === 'Wholesale' ? num(d.defSch) : 0 });
      if (id) A.S.parties[A.S.parties.findIndex((x) => x.id === id)] = rec; else A.S.parties.push(rec);
      A.store.enqueue({ kind: 'party', id: rec.id });
      A.closeModal(); A.refresh(); A.toast('Party saved');
      if (o.onSaved) o.onSaved(rec);
    };
    ov.querySelector('#partySave').addEventListener('click', submit);
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  };

  // ---------- ledger (account) form ----------
  A.forms.account = function (id, preset) {
    const a = id ? A.S.accounts.find((x) => x.id === id) : Object.assign({ name: '', group: 'Indirect Expenses', opening: '', openingType: 'Dr' }, preset || {});
    const posted = id && A.idx.byAcct.has('a:' + id);
    const spec = [
      { k: 'name', l: 'Ledger name', c: 'w2', a: ' required' },
      { k: 'group', l: 'Group', t: 'select', o: E.GROUP_ORDER, a: a.sys ? ' disabled' : '' },
      { k: 'opening', l: 'Opening balance (₹)', t: 'number', h: 'Balance-sheet ledgers only' },
      { k: 'openingType', l: 'Opening is', t: 'select', o: ['Dr', 'Cr'] },
    ];
    const ov = A.openModal({
      title: id ? 'Edit ledger' : 'New ledger', size: 'md',
      body: '<form id="acctForm" autocomplete="off"><div class="err" id="afErr" hidden></div><div class="grid g2">' + fields(spec, a) + '</div><div class="note">Bank accounts go under “Bank Accounts”. They then appear in receipts, payments and contra entries.</div></form>',
      foot: (id && !a.sys ? '<button type="button" class="btn dng left" data-act="delAcct" data-id="' + id + '"' + (posted ? ' disabled title="Has transactions"' : '') + '>Delete</button>' : '') + '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="acctSave">Save ledger</button>',
    });
    const form = ov.querySelector('#acctForm');
    const sync = () => { const nom = E.isNominal(form.elements.group.value); form.elements.opening.disabled = nom; form.elements.openingType.disabled = nom; };
    form.elements.group.addEventListener('change', sync); sync();
    ov.querySelector('#acctSave').addEventListener('click', () => {
      const d = read(form), eb = ov.querySelector('#afErr'); d.name = d.name.trim();
      const group = a.sys ? a.group : d.group;
      const err = [];
      if (!d.name) err.push('Enter a ledger name.');
      { const c = E.ledgerClash(A.S, d.name, id); if (c) err.push(c.kind === 'ledger' ? 'A ledger named “' + c.name + '” already exists. Use that one instead of making it again.' : 'A party named “' + c.name + '” already exists, so this name cannot be used for a ledger.'); }
      if (id && posted && E.isNominal(a.group) !== E.isNominal(group)) err.push('This ledger has transactions, so its group cannot change between balance sheet and profit and loss.');
      if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); return; }
      const rec = Object.assign({}, a, { name: d.name, group, opening: E.isNominal(group) ? 0 : r2(num(d.opening)), openingType: d.openingType || 'Dr' });
      if (id) A.S.accounts[A.S.accounts.findIndex((x) => x.id === id)] = rec; else { rec.id = 'x' + E.uid(); A.S.accounts.push(rec); }
      A.saveMeta(); A.closeModal(); A.refresh(); A.toast('Ledger saved');
    });
  };

  // ---------- invoice form (sale / purchase) ----------
  A.forms.invoice = function (type, id, preset) {
    const S = A.S, isQT = type === 'quote', isSale = type === 'sale' || type === 'cnote' || isQT, isPO = type === 'po' || isQT, isNote = type === 'cnote' || type === 'dnote', isCN = type === 'cnote';
    const old = id ? (isPO ? S.pos : S.vouchers).find((x) => x.id === id) : null;
    const date0 = old ? old.date : A.defaultDate();
    const f = old ? JSON.parse(JSON.stringify(old)) : { type, date: date0, no: isQT ? E.nextQuoteNo(S, date0) : isPO ? E.nextPoNo(S, date0) : E.nextNo(S, type, date0), partyId: (preset && preset.partyId) || '', refNo: '', dueDate: '', narration: '', itc: true, expected: '', terms: '', shipTo: isPO && !isQT ? (S.company.poShipTo || '') : '', billTo: isPO && !isQT ? (S.company.poBillTo || '') : '', poId: (preset && preset.poId) || undefined, quoteId: (preset && preset.quoteId) || undefined, lines: (preset && preset.lines) || [{ desc: '', hsn: '', qty: '', unit: 'Nos', rate: '', disc: 0, gst: S.tax.defaultGst }] };
    const SC = !old && preset && preset.scan;
    if (SC) { if (SC.date) f.date = SC.date; f.refNo = SC.refNo || ''; f.lines = SC.lines; f.no = E.nextNo(S, type, f.date); f.narration = 'Scanned bill'; }
    if (!old && preset && preset.narration) f.narration = preset.narration;
    if (!old && preset && preset.taxMode) f.taxMode = preset.taxMode;
    f.taxMode = f.taxMode === 'incl' ? 'incl' : 'excl';
    f.dueManual = !!old; f.interManual = old ? true : false;
    // wholesale / distributor bill: cartons, free pieces, schemes. Only for a sale or purchase with a party marked Wholesale.
    const canWS = type === 'sale' || type === 'purchase';
    const tradeOf = (pid) => { const q = S.parties.find((x) => x.id === pid); return q ? q.tradeType || '' : ''; };
    let ws = canWS && (old ? old.trade === 'Wholesale' : tradeOf(f.partyId) === 'Wholesale');
    const parties = () => S.parties.filter((p) => p.type === (isSale ? 'Customer' : 'Supplier') || p.type === 'Both' || p.id === f.partyId).sort((a, b) => a.name.localeCompare(b.name));
    const stockMap = E.itemStock(S, old ? old.id : null);
    const impCands = (() => {
      if (!isSale) return [];
      const list = []; S.vouchers.filter((v) => v.type === 'purchase').sort((a, b) => (a.date < b.date ? 1 : -1)).forEach((v) => {
        const p = S.parties.find((x) => x.id === v.partyId), lbl = (p ? p.name : '—') + ' · ' + fdate(v.date) + ' · ₹ ' + fmt(v.total);
        [v.refNo, v.no].filter((x, i, a) => x && a.indexOf(x) === i).forEach((no) => list.push({ no, v, label: lbl, sup: p ? p.name : '' }));
      });
      const cnt = {}; list.forEach((c) => { const k = c.no.toLowerCase(); cnt[k] = (cnt[k] || 0) + 1; });
      list.forEach((c) => { c.value = cnt[c.no.toLowerCase()] > 1 ? c.no + ' · ' + c.sup : c.no; });
      return list;
    })();
    const itemRate = (it) => { const ex = num(isSale ? (ws && num(it.wsRate) ? it.wsRate : it.saleRate) : it.purchaseRate); return f.taxMode === 'incl' ? r2(ex * (1 + (A.itemGst ? A.itemGst(it) : num(it.gst)) / 100)) : ex; };
    const wsRow = (l, i) => {
      const pp = l.ctn == null && l.pcs == null ? E.packParts(l) : { ct: l.ctn, lo: l.pcs }, n0 = (v) => (num(v) ? esc(v) : '');
      const inp = (c, v, extra) => '<td><input class="' + c + ' n" type="number" step="any" min="0" value="' + v + '"' + (extra || '') + '></td>';
      return '<tr data-i="' + i + '" class="wsr"><td class="sn">' + (i + 1) + '</td><td><input class="ln-desc" autocomplete="off" value="' + esc(l.desc) + '" placeholder="Item" aria-label="Description"><small class="stk"></small><small class="wsinfo"></small></td><td><input class="ln-hsn mono" value="' + esc(l.hsn) + '" maxlength="8" inputmode="numeric" aria-label="HSN"></td>'
        + '<td><input class="ln-ctn n" type="number" step="any" min="0" value="' + n0(pp.ct) + '" aria-label="Cartons"><input class="ln-per n" type="number" step="any" min="0" value="' + n0(l.per) + '" placeholder="pcs/ctn" title="Pieces in one carton" aria-label="Pieces per carton"></td>'
        + inp('ln-pcs', n0(pp.lo), ' aria-label="Loose pieces"') + '<td><input class="ln-qty n" type="number" readonly tabindex="-1" value="' + esc(l.qty) + '" aria-label="Total pieces"><input type="hidden" class="ln-unit" value="' + esc(l.unit || 'Nos') + '"></td>'
        + inp('ln-free', n0(l.free), ' aria-label="Free pieces"' + (num(l.free) ? ' data-man="1"' : '')) + inp('ln-mrp', n0(l.mrp), ' aria-label="MRP"') + inp('ln-rate', esc(l.rate), ' aria-label="Rate per piece"')
        + inp('ln-disc', n0(l.disc), ' max="100" aria-label="Trade discount percent"') + inp('ln-disc2', n0(l.disc2), ' max="100" aria-label="Scheme discount percent"') + inp('ln-sch', n0(l.schAmt), ' aria-label="Scheme amount"')
        + '<td><select class="ln-gst" aria-label="GST rate">' + opts(GST_RATES.map((r) => [String(r), r + '%']), String(num(l.gst))) + '</select></td><td class="n"><input class="ln-amt n" type="number" readonly tabindex="-1" aria-label="Line amount"></td><td class="n mg"></td><td><button type="button" class="x sm" data-act="lnDel" aria-label="Remove line">×</button></td></tr>';
    };
    const headHtml = () => (ws ? '<tr><th>#</th><th>Item</th><th>HSN</th><th class="n">Cartons · pcs/ctn</th><th class="n">Loose pcs</th><th class="n">Total pcs</th><th class="n">Free pcs</th><th class="n">MRP ₹</th><th class="n" id="thRate">Rate ₹/pc</th><th class="n">Trade disc %</th><th class="n">Scheme %</th><th class="n">Scheme ₹</th><th>GST</th><th class="n" id="thAmt">Amount ₹</th><th class="n" title="' + (isSale ? 'Your margin over cost (not printed). Under it: the retailer’s margin on MRP.' : 'Your margin on MRP') + '">Margin %</th><th></th></tr>'
      : '<tr><th>#</th><th>Description</th><th>HSN / SAC</th><th class="n">Qty</th><th>Unit</th><th class="n" id="thRate">Rate ₹</th><th class="n">Disc %</th><th>GST</th><th class="n" id="thAmt">Amount ₹</th><th></th></tr>');
    const lineRow = (l, i) => ws ? wsRow(l, i) : '<tr data-i="' + i + '"><td class="sn">' + (i + 1) + '</td><td><input class="ln-desc" autocomplete="off" value="' + esc(l.desc) + '" placeholder="Item or service" aria-label="Description"><small class="stk"></small></td><td><input class="ln-hsn mono" value="' + esc(l.hsn) + '" maxlength="8" inputmode="numeric" aria-label="HSN"></td><td><input class="ln-qty n" type="number" step="any" min="0" value="' + esc(l.qty) + '" aria-label="Quantity"></td><td><select class="ln-unit" aria-label="Unit">' + opts(UNITS, l.unit || 'Nos') + '</select></td><td><input class="ln-rate n" type="number" step="any" min="0" value="' + esc(l.rate) + '" aria-label="Rate"></td><td><input class="ln-disc n" type="number" step="any" min="0" max="100" value="' + esc(l.disc) + '" aria-label="Discount percent"></td><td><select class="ln-gst" aria-label="GST rate">' + opts(GST_RATES.map((r) => [String(r), r + '%']), String(num(l.gst))) + '</select></td><td class="n"><input class="ln-amt n" type="number" step="any" min="0" aria-label="Line amount"></td><td><button type="button" class="x sm" data-act="lnDel" aria-label="Remove line">×</button></td></tr>';
    const body = '<form id="invForm" autocomplete="off">' + (!S.tax.gstin ? '<div class="note" style="margin-bottom:10px"><b>Your firm’s GSTIN is not filled in yet</b>, so it will not print on this document. Enter it under <a href="#taxation" class="lnk" data-act="mClose">Taxation (GST, TDS) → Registration</a>.</div>' : '') + (SC ? A.scan.notice(SC, (SC.addedSupplier ? ' New supplier added: <b>' + esc(S.parties.find((p) => p.id === f.partyId).name) + '</b>.' : '') + (f.partyId ? '' : ' Supplier not found. Choose or add one.')) : '') + '<div class="err" id="ifErr" hidden></div>'
      + '<div class="grid g4">'
      + field(isSale ? 'Customer' : 'Supplier', '<div class="inl"><select name="partyId" id="ifParty"><option value="">Select…</option>' + opts(parties().map((p) => [p.id, p.name]), f.partyId) + '</select><button type="button" class="btn sm" data-act="ifNewParty">＋ New</button></div>', 'w2')
      + field('Date', '<input type="date" name="date" value="' + f.date + '">')
      + field(isQT ? 'Quotation number' : isPO ? 'PO number' : isNote ? (isCN ? 'Credit note number' : 'Debit note number') : isSale ? 'Invoice number' : 'Our reference', '<input name="no" value="' + esc(f.no) + '">')
      + field(isQT ? 'Customer enquiry / reference' : isPO ? 'Quotation / reference' : isNote ? 'Against invoice no. / reason' : isSale ? 'Customer PO / reference' : 'Supplier’s invoice number', '<input name="refNo" value="' + esc(f.refNo || '') + '">')
      + (isPO ? field(isQT ? 'Valid until' : 'Expected delivery', '<input type="date" name="expected" value="' + (f.expected || '') + '">') : isNote ? '<input type="hidden" name="dueDate" value="">' : field('Due date', '<input type="date" name="dueDate" value="' + (f.dueDate || '') + '">'))
      + '</div><div class="pos" id="ifPos"></div>'
      + (type === 'sale' ? '<div class="note imp" id="impBox" hidden><b>Import items from a purchase bill</b><div class="inl"><input id="impNo" list="impList" placeholder="Type or pick purchase bill number" autocomplete="off"><button type="button" class="btn pri sm" data-act="impGo">Import all items</button></div><small id="impMsg" class="muted"></small><datalist id="impList">' + impCands.map((c) => '<option value="' + esc(c.value) + '" label="' + esc(c.label) + '">').join('') + '</datalist></div>' : '')
      + '<div class="scroll"><table class="lines' + (ws ? ' ws' : '') + '" id="lineTbl"><thead id="lineHead">' + headHtml() + '</thead><tbody id="lineBody">' + f.lines.map(lineRow).join('') + '</tbody></table></div><div class="wsbar" id="ifWs"' + (ws ? '' : ' hidden') + '></div>'
      + (A.itemPick && ((mk) => A.itemPick.set((S.items || []).filter((it) => it.active !== false).map(mk), mk))((it) => { const m = stockMap.get(E.itemKey(it.name)), st = m ? m.onHand : 0; return { name: it.name, code: it.code || '', barcode: it.barcode || '', brand: it.brand || '', group: it.group || '', hsn: it.hsn || '', unit: it.unit || '', kind: it.kind, stock: st, low: type === 'sale' && it.kind !== 'service' && st <= 0, rate: itemRate(it), sub: [it.code && 'Code ' + it.code, it.brand, it.group].filter(Boolean).join(' · ') }; }), '')
      + '<div class="row between"><div class="row"><button type="button" class="btn sm" data-act="lnAdd">＋ Add item</button>' + (type === 'sale' ? '<button type="button" class="btn sm" data-act="impOpen">⇩ Import from purchase bill</button>' : '') + '</div><div class="totbox" id="ifTot"></div></div>'
      + '<div class="grid g3">' + field(isQT ? 'Notes' : isPO ? 'Notes to supplier' : 'Narration / notes', '<textarea name="narration" rows="2">' + esc(f.narration || '') + '</textarea>', 'w2') + (isPO ? (isQT ? '' : field('Bill to (invoice address)', '<textarea name="billTo" rows="3" placeholder="Blank = our company address">' + esc(f.billTo || '') + '</textarea>') + field('Ship to (deliver goods here)', '<textarea name="shipTo" rows="3" placeholder="Blank = same as Bill to">' + esc(f.shipTo || '') + '</textarea>')) + field(isQT ? 'Terms (price validity, payment, delivery)' : 'Payment & delivery terms', '<textarea name="terms" rows="2" placeholder="' + (isQT ? 'e.g. 50% advance, balance on delivery. Prices valid for 15 days.' : 'e.g. Payment within 30 days of delivery') + '">' + esc(f.terms || '') + '</textarea>', 'w2') : (isNote ? '<label class="chk"><input type="checkbox" name="stockEffect"' + (f.stockEffect !== false ? ' checked' : '') + '><span>Goods returned — update stock<small>Untick for a rate or discount adjustment with no goods coming back.</small></span></label>' : '') + (isSale ? '' : '<label class="chk"><input type="checkbox" name="itc"' + (f.itc !== false ? ' checked' : '') + '><span>Claim input tax credit on this bill<small>Untick if credit is blocked; GST then becomes part of the purchase cost.</small></span></label>')) + '</div></form>';
    const ov = A.openModal({ title: (old ? 'Edit ' : 'New ') + (isQT ? 'quotation' : isPO ? 'purchase order' : type === 'cnote' ? 'credit note' : type === 'dnote' ? 'debit note' : isSale ? 'sale invoice' : 'purchase bill'), size: 'xl', body, foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="invSave">Save ' + (isQT ? 'quotation' : isPO ? 'purchase order' : isCN ? 'credit note' : type === 'dnote' ? 'debit note' : isSale ? 'invoice' : 'bill') + '</button>' });
    const form = ov.querySelector('#invForm'), tb = ov.querySelector('#lineBody');
    const g = (n) => form.elements[n];
    const party = () => S.parties.find((p) => p.id === g('partyId').value);
    const readLines = () => [...tb.querySelectorAll('tr')].map((tr) => {
      const l = { desc: tr.querySelector('.ln-desc').value.trim(), hsn: tr.querySelector('.ln-hsn').value.trim(), qty: tr.querySelector('.ln-qty').value, unit: tr.querySelector('.ln-unit').value, rate: tr.querySelector('.ln-rate').value, disc: tr.querySelector('.ln-disc').value || 0, gst: tr.querySelector('.ln-gst').value };
      if (tr.querySelector('.ln-ctn')) { const v = (c) => tr.querySelector(c).value; Object.assign(l, { ctn: v('.ln-ctn'), per: v('.ln-per'), pcs: v('.ln-pcs'), free: v('.ln-free'), mrp: v('.ln-mrp'), disc2: v('.ln-disc2') || 0, schAmt: v('.ln-sch') }); }
      return l;
    });
    const blank = () => ({ desc: '', hsn: '', qty: '', unit: 'Nos', rate: '', disc: 0, gst: S.tax.defaultGst });
    const redraw = (ls) => { ov.querySelector('#lineHead').innerHTML = headHtml(); ov.querySelector('#lineTbl').classList.toggle('ws', ws); ov.querySelector('#ifWs').hidden = !ws; tb.innerHTML = ls.map(lineRow).join(''); };
    /** wholesale: total pieces from cartons x pcs/ctn + loose, and the scheme (free pieces) the item carries */
    const wsQty = (tr) => {
      const per = num(tr.querySelector('.ln-per').value), ct = num(tr.querySelector('.ln-ctn').value), lo = num(tr.querySelector('.ln-pcs').value);
      const q = (per > 0 ? ct * per : 0) + lo; tr.querySelector('.ln-qty').value = q ? String(r2(q)) : '';
      const it = E.findItem(S, tr.querySelector('.ln-desc').value), fr = tr.querySelector('.ln-free');
      if (isSale && it && num(it.schBuy) > 0 && num(it.schFree) > 0 && fr.dataset.man !== '1') {
        const buy = it.schBuyUnit === 'ctn' ? num(it.schBuy) * (per || num(it.pcsPerCarton)) : num(it.schBuy);
        fr.value = buy > 0 ? String(Math.floor(q / buy) * num(it.schFree) || '') : '';
      }
    };
    const inter = () => (f.interManual ? f.interstate : E.isInterstate(S, party()));
    const recalc = () => {
      const incl = f.taxMode === 'incl';
      const c = E.calcLines(readLines(), inter(), f.taxMode);
      tb.querySelectorAll('tr').forEach((tr, i) => { const el = tr.querySelector('.ln-amt'); if (el !== document.activeElement) { const x = incl ? c.lines[i].lineTotal : c.lines[i].amount; el.value = (num(tr.querySelector('.ln-qty').value) || num(tr.querySelector('.ln-rate').value)) ? x.toFixed(2) : ''; } });
      tb.querySelectorAll('tr').forEach((tr) => {
        const it = E.findItem(S, tr.querySelector('.ln-desc').value), hint = tr.querySelector('.stk'); if (!hint) return;
        if (!it || it.kind === 'service') { hint.textContent = ''; hint.className = 'stk'; return; }
        const m = stockMap.get(E.itemKey(it.name)), avail = m ? m.onHand : 0, q = num(tr.querySelector('.ln-qty').value);
        const low = type === 'sale' && q > avail;
        hint.className = 'stk' + (low || avail < 0 ? ' bad' : ''); hint.textContent = (low ? 'Only ' : 'In stock: ') + avail + ' ' + (it.unit || '') + (low ? ' in stock' : '');
      });
      ov.querySelector('#thRate').textContent = (ws ? 'Rate ₹/pc (' : 'Rate ₹ (') + (incl ? 'incl.' : 'excl.') + ' GST)'; ov.querySelector('#thAmt').textContent = 'Amount ₹ (' + (incl ? 'incl.' : 'excl.') + ' GST)';
      if (ws) {
        let cost = 0, known = 0; const wt = E.wsTotals(c);
        tb.querySelectorAll('tr').forEach((tr, i) => {
          const cl = c.lines[i], mg = tr.querySelector('.mg'), it = E.findItem(S, cl.desc), per = num(tr.querySelector('.ln-per').value) || (it ? num(it.pcsPerCarton) : 0);
          const m = E.wsMetrics(S, cl, isSale), pc = (x) => (x == null || !isFinite(x) ? '—' : x.toFixed(1) + '%');
          mg.innerHTML = m.eff == null ? '' : '<b class="' + (m.mine != null && m.mine < 0 ? 'red' : '') + '">' + pc(m.mine) + '</b>' + (isSale ? '<small>Retailer ' + pc(m.retailer) + '</small>' : '') + '<small>' + fmt(m.eff) + '/pc net</small>';
          if (isSale && it && num(it.purchaseRate) > 0) { cost += num(it.purchaseRate) * E.lineQty(cl); known += num(cl.amount); }
          const wi = tr.querySelector('.wsinfo'); const bits = [];
          if (it && num(it.pcsPerBox)) bits.push(num(it.pcsPerBox) + ' pcs/box'); if (per) bits.push(per + ' pcs/ctn'); if (num(cl.rate) && per) bits.push('₹ ' + fmt(r2(num(cl.rate) * per)) + '/ctn');
          wi.textContent = bits.join(' · ');
          if (num(tr.querySelector('.ln-ctn').value) && !per) wi.textContent = 'Enter pcs per carton to count cartons';
        });
        ov.querySelector('#ifWs').innerHTML = '<span><b>' + wt.wsCtn + '</b> cartons</span><span><b>' + wt.wsLoose + '</b> loose pcs</span><span><b>' + wt.wsPcs + '</b> pcs billed</span><span><b>' + wt.wsFree + '</b> free pcs</span><span>Trade discount <b>₹ ' + fmt(wt.wsTd) + '</b></span><span>Scheme discount <b>₹ ' + fmt(wt.wsScheme) + '</b></span><span>Free goods <b>₹ ' + fmt(wt.wsFreeVal) + '</b></span><span class="grand">Total scheme benefit <b>₹ ' + fmt(wt.wsBenefit) + '</b></span>' + (isSale && known ? '<span class="mine">Your margin (not printed) <b>₹ ' + fmt(r2(known - cost)) + ' · ' + (known ? ((known - cost) / known * 100).toFixed(1) : 0) + '%</b></span>' : '');
      }
      const p = party(), cs = S.company;
      const supply = isSale ? (p && p.state ? p.state : 'select a customer') : (cs.state || 'your state');
      ov.querySelector('#ifPos').innerHTML = (ws ? '<span class="chip good">Wholesale / Distributor bill</span>' : '') + '<span>Place of supply: <b>' + esc(supply) + '</b></span><label class="chk inline"><input type="checkbox" id="ifInter"' + (inter() ? ' checked' : '') + '><span>Inter-state supply (IGST)</span></label><span class="muted">' + (inter() ? 'IGST applies' : 'CGST + SGST apply') + '</span><label class="chk inline">Rates are <select id="ifMode" aria-label="Tax mode">' + opts([['excl', 'Exclusive of GST'], ['incl', 'Inclusive of GST']], f.taxMode) + '</select></label>';
      ov.querySelector('#ifMode').onchange = (e) => { f.taxMode = e.target.value; recalc(); };
      ov.querySelector('#ifInter').onchange = (e) => { f.interManual = true; f.interstate = e.target.checked; recalc(); };
      if (SC) ov.querySelector('#scanCmp').innerHTML = A.scan.compare(SC, c.total);
      ov.querySelector('#ifTot').innerHTML = '<table><tbody>' + (ws ? '<tr><td>Gross value</td><td class="n">' + fmt(c.gross) + '</td></tr><tr><td>Trade discount</td><td class="n">− ' + fmt(c.td) + '</td></tr><tr><td>Scheme discount</td><td class="n">− ' + fmt(c.scheme) + '</td></tr>' : '') + '<tr><td>Taxable value</td><td class="n">' + fmt(c.taxable) + '</td></tr>' + (inter() ? '<tr><td>IGST</td><td class="n">' + fmt(c.igst) + '</td></tr>' : '<tr><td>CGST</td><td class="n">' + fmt(c.cgst) + '</td></tr><tr><td>SGST</td><td class="n">' + fmt(c.sgst) + '</td></tr>') + '<tr><td>Round off</td><td class="n">' + fmt(c.roundOff) + '</td></tr><tr class="grand"><td>Total</td><td class="n">₹ ' + fmt(c.total) + '</td></tr></tbody></table><div class="words">' + esc(E.numToWords(c.total)) + '</div>';
      return c;
    };
    const autoDue = () => { if (isPO || f.dueManual) return; const p = party(); g('dueDate').value = E.addDays(g('date').value || date0, p ? num(p.creditDays) : 0); };
    if (!old) autoDue();
    recalc();
    if (!isPO) g('dueDate').addEventListener('change', () => { f.dueManual = true; });
    g('date').addEventListener('change', autoDue);
    g('partyId').addEventListener('change', () => {
      f.interManual = false; autoDue();
      if (canWS) {
        const pp = party(), np = !!pp && pp.tradeType === 'Wholesale';
        if (np !== ws) { const ls = readLines(); ws = np; redraw(ls); }
        if (ws && pp) tb.querySelectorAll('tr').forEach((tr) => {
          const q = (c) => tr.querySelector(c), it = E.findItem(S, q('.ln-desc').value);
          if (!num(q('.ln-disc').value) && num(pp.defTd)) q('.ln-disc').value = pp.defTd; if (!num(q('.ln-disc2').value) && num(pp.defSch)) q('.ln-disc2').value = pp.defSch;
          if (it) { // items already on the bill: pick up pack size, MRP and the wholesale rate
            if (!q('.ln-per').value && num(it.pcsPerCarton)) q('.ln-per').value = it.pcsPerCarton; if (!q('.ln-mrp').value && num(it.mrp)) q('.ln-mrp').value = it.mrp;
            if (isSale && num(it.wsRate) && Math.abs(num(q('.ln-rate').value) - itemRate(Object.assign({}, it, { wsRate: 0 }))) < 0.005) q('.ln-rate').value = String(itemRate(it));
            wsQty(tr);
          }
        });
      }
      recalc();
    });
    form.addEventListener('input', (e) => {
      const t = e.target;
      if (t.classList.contains('ln-free')) t.dataset.man = t.value === '' ? '' : '1';
      if (t.classList.contains('ln-amt') && !ws) {
        const tr = t.closest('tr'), qEl = tr.querySelector('.ln-qty'); let q = num(qEl.value); if (!q) { q = 1; qEl.value = '1'; }
        const den = q * (1 - num(tr.querySelector('.ln-disc').value) / 100);
        if (den > 0) tr.querySelector('.ln-rate').value = String(+(num(t.value) / den).toFixed(6));
      }
      if (t.classList.contains('ln-desc')) {
        const it = E.findItem(S, t.value) || E.findItemLoose(S, t.value);
        if (it && t.value !== it.name && it.active !== false) t.value = it.name;
        if (it) {
          const tr = t.closest('tr');
          if (!tr.querySelector('.ln-hsn').value) tr.querySelector('.ln-hsn').value = it.hsn || '';
          const r = itemRate(it); if (!tr.querySelector('.ln-rate').value && r) tr.querySelector('.ln-rate').value = String(r);
          tr.querySelector('.ln-unit').value = it.unit || 'Nos'; tr.querySelector('.ln-gst').value = String(A.itemGst ? A.itemGst(it) : num(it.gst));
          if (ws) {
            const pp = party(), per = tr.querySelector('.ln-per'), q = (c) => tr.querySelector(c);
            if (!per.value && num(it.pcsPerCarton)) per.value = it.pcsPerCarton;
            if (!q('.ln-mrp').value && num(it.mrp)) q('.ln-mrp').value = it.mrp;
            if (!num(q('.ln-disc').value) && pp && num(pp.defTd)) q('.ln-disc').value = pp.defTd;
            if (!num(q('.ln-disc2').value)) { const sd = isSale && num(it.schDisc) ? it.schDisc : pp && num(pp.defSch) ? pp.defSch : ''; if (sd) q('.ln-disc2').value = sd; }
            if (!q('.ln-ctn').value && !q('.ln-pcs').value) { if (num(per.value)) q('.ln-ctn').value = '1'; else q('.ln-pcs').value = '1'; }
          } else if (!tr.querySelector('.ln-qty').value) tr.querySelector('.ln-qty').value = '1';
        }
      }
      if (ws && t.closest('tr')) wsQty(t.closest('tr'));
      recalc();
    });
    form.addEventListener('change', (e) => { if (e.target.classList.contains('ln-gst') || e.target.classList.contains('ln-unit')) recalc(); });
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'impOpen') { const bx = ov.querySelector('#impBox'); bx.hidden = !bx.hidden; if (!bx.hidden) ov.querySelector('#impNo').focus(); e.stopPropagation(); return; }
      if (b.dataset.act === 'impGo') {
        e.stopPropagation(); const inp = ov.querySelector('#impNo'), msg = ov.querySelector('#impMsg'), q = inp.value.trim().toLowerCase();
        if (!q) { msg.textContent = 'Enter a purchase bill number.'; return; }
        let hit = impCands.filter((c) => c.value.toLowerCase() === q);
        if (!hit.length) hit = impCands.filter((c) => c.no.toLowerCase() === q);
        const vs = [...new Set(hit.map((c) => c.v))];
        if (!vs.length) { msg.textContent = 'No purchase bill found with this number.'; return; }
        if (vs.length > 1) { msg.textContent = 'More than one supplier has this bill number. Pick one from the list.'; return; }
        const pv = vs[0], taken = readLines().filter((l) => l.desc || num(l.qty) || num(l.rate)); let noRate = 0;
        const add = (pv.lines || []).filter((l) => l.desc).map((l) => {
          const it = E.findItem(S, l.desc), q0 = num(l.qty), d0 = num(l.disc), g0 = num(l.gst);
          const exBuy = q0 && l.amount != null ? r2(num(l.amount) / (q0 * (1 - d0 / 100))) : (pv.taxMode === 'incl' ? r2(num(l.rate) / (1 + g0 / 100)) : num(l.rate));
          let ex = it && num(it.saleRate) ? num(it.saleRate) : (noRate++, exBuy);
          return { desc: it ? it.name : l.desc, hsn: l.hsn || (it && it.hsn) || '', qty: E.lineQty(l), per: l.per, mrp: l.mrp, unit: l.unit || 'Nos', rate: f.taxMode === 'incl' ? r2(ex * (1 + g0 / 100)) : ex, disc: 0, gst: g0 };
        });
        if (!add.length) { msg.textContent = 'This bill has no items.'; return; }
        tb.innerHTML = taken.concat(add).map(lineRow).join(''); recalc();
        msg.textContent = add.length + ' item(s) imported from ' + (pv.refNo || pv.no) + '.' + (noRate ? ' ' + noRate + ' line(s) show the purchase rate. Change them to your selling rate.' : ''); inp.value = '';
        return;
      }
      if (b.dataset.act === 'lnAdd') { const ls = readLines(); ls.push(blank()); tb.innerHTML = ls.map(lineRow).join(''); recalc(); tb.querySelector('tr:last-child .ln-desc').focus(); e.stopPropagation(); }
      else if (b.dataset.act === 'lnDel') { const ls = readLines(); const i = [...tb.children].indexOf(b.closest('tr')); if (ls.length > 1) ls.splice(i, 1); else ls[0] = blank(); tb.innerHTML = ls.map(lineRow).join(''); recalc(); e.stopPropagation(); }
      else if (b.dataset.act === 'ifNewParty') { A.forms.party(null, { type: isSale ? 'Customer' : 'Supplier', onSaved: (p) => { const sel = g('partyId'); sel.innerHTML = '<option value="">Select…</option>' + opts(parties().map((x) => [x.id, x.name]), p.id); sel.value = p.id; f.interManual = false; autoDue(); recalc(); } }); e.stopPropagation(); }
    });
    ov.querySelector('#invSave').addEventListener('click', () => {
      const lines = readLines().filter((l) => l.desc || num(l.qty) || num(l.rate));
      if (isPO) {
        const eb0 = ov.querySelector('#ifErr');
        const o = (isQT ? E.buildQuote : E.buildPO)(S, Object.assign({}, old || {}, { id: old ? old.id : 'o' + E.uid(), ts: old ? old.ts : Date.now(), state: old ? old.state : 'open', date: g('date').value, no: g('no').value.trim(), partyId: g('partyId').value, refNo: g('refNo').value.trim(), expected: g('expected').value, narration: g('narration').value.trim(), shipTo: g('shipTo') ? g('shipTo').value.trim() : '', billTo: g('billTo') ? g('billTo').value.trim() : '', terms: g('terms').value.trim(), lines, interstate: inter(), taxMode: f.taxMode }));
        const err0 = (isQT ? E.validateQuote : E.validatePO)(S, o);
        lines.forEach((l, i) => { if (!l.desc) err0.push('Item ' + (i + 1) + ' needs a description.'); });
        if (err0.length) { eb0.hidden = false; eb0.innerHTML = err0.map(esc).join('<br>'); eb0.scrollIntoView({ block: 'nearest' }); return; }
        A.upsertPO(o); A.closeModal(); A.toast((isQT ? 'Quotation ' : 'Purchase order ') + o.no + ' saved');
        if (!old) (isQT ? A.forms.viewQuote : A.forms.viewPO)(o.id);
        return;
      }
      const base = Object.assign({}, old || {}, { id: old ? old.id : 'v' + E.uid(), ts: old ? old.ts : Date.now(), type, date: g('date').value, no: g('no').value.trim(), partyId: g('partyId').value, refNo: g('refNo').value.trim(), dueDate: g('dueDate').value, narration: g('narration').value.trim(), itc: isSale ? undefined : g('itc').checked, stockEffect: isNote ? g('stockEffect').checked : undefined, lines, interstate: inter(), taxMode: f.taxMode, trade: ws ? 'Wholesale' : undefined });
      if (!old && f.poId) base.poId = f.poId;
      if (!old && f.quoteId) base.quoteId = f.quoteId;
      const v = E.buildInvoice(S, base);
      const err = E.validateVoucher(S, v);
      { const dm = E.dupVoucher(S, v); if (dm) err.push(dm); }
      lines.forEach((l, i) => { if (!l.desc) err.push('Item ' + (i + 1) + ' needs a description.'); });
      if (ws) lines.forEach((l, i) => { if (num(l.free) < 0 || num(l.disc2) < 0 || num(l.disc2) > 100 || num(l.disc) > 100 || num(l.schAmt) < 0) err.push('Item ' + (i + 1) + ': free pieces, discounts and scheme cannot be negative, and a percent cannot be above 100.'); });
      const eb = ov.querySelector('#ifErr');
      if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); eb.scrollIntoView({ block: 'nearest' }); return; }
      if (old && old.alloc) v.alloc = old.alloc;
      if (E.syncItems(S, v, true)) A.saveMeta();
      A.upsertVoucher(v); if (!old && f.quoteId) A.quoteConverted(f.quoteId, v.id); A.closeModal(); A.toast((isNote ? (isCN ? 'Credit note ' : 'Debit note ') : isSale ? 'Invoice ' : 'Bill ') + v.no + ' saved');
      if ((isSale || isNote) && !old) A.forms.view(v.id);
    });
  };


  // ---------- stock item form ----------
  A.forms.item = function (id) {
    const S = A.S, it = id ? S.items.find((x) => x.id === id) : { name: '', hsn: '', unit: 'Nos', gst: S.tax.defaultGst, saleRate: '', purchaseRate: '', openQty: '' };
    if (!it) return;
    const used = id && S.vouchers.some((v) => (v.type === 'sale' || v.type === 'purchase') && (v.lines || []).some((l) => E.itemKey(l.desc) === E.itemKey(it.name)));
    const ov = A.openModal({
      title: id ? 'Edit stock item' : 'New stock item', size: 'md',
      body: '<form id="itemForm" autocomplete="off"><div class="err" id="itErr" hidden></div><div class="grid g2">'
        + field('Item name', '<input name="name" value="' + esc(it.name) + '" required>', 'w2')
        + field('HSN / SAC', '<input name="hsn" class="mono" maxlength="8" inputmode="numeric" value="' + esc(it.hsn) + '">')
        + field('Unit', '<select name="unit">' + opts(UNITS, it.unit || 'Nos') + '</select>')
        + field('GST rate', '<select name="gst">' + opts(GST_RATES.map((r) => [String(r), r + '%']), String(num(it.gst))) + '</select>')
        + field('Opening stock (qty)', '<input name="openQty" type="number" step="any" value="' + esc(it.openQty) + '">', '', 'Quantity in hand when your books begin')
        + field('Selling rate ₹ (before GST)', '<input name="saleRate" type="number" step="any" min="0" value="' + esc(it.saleRate || '') + '">', '', 'Fills automatically in sale invoices')
        + field('Purchase rate ₹ (before GST)', '<input name="purchaseRate" type="number" step="any" min="0" value="' + esc(it.purchaseRate || '') + '">', '', 'Fills automatically in purchase bills')
        + '</div></form>',
      foot: (id ? '<button type="button" class="btn dng left" data-act="delItem" data-id="' + id + '"' + (used ? ' disabled title="Used in invoices"' : '') + '>Delete</button>' : '') + '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="itemSave">Save item</button>',
    });
    const form = ov.querySelector('#itemForm');
    const submit = () => {
      const d = read(form), eb = ov.querySelector('#itErr'); d.name = d.name.trim().replace(/\s+/g, ' ');
      if (!d.name) { eb.hidden = false; eb.textContent = 'Enter the item name.'; return; }
      if (S.items.some((x) => x.id !== id && E.itemKey(x.name) === E.itemKey(d.name))) { eb.hidden = false; eb.textContent = 'An item with this name already exists.'; return; }
      if (id && E.itemKey(it.name) !== E.itemKey(d.name)) { const lp = E.lockItemProblem(S, it.name); if (lp) { eb.hidden = false; eb.textContent = lp; return; } }
      const rec = Object.assign({}, it, { name: d.name, hsn: d.hsn.trim(), unit: d.unit, gst: num(d.gst), openQty: num(d.openQty), saleRate: r2(num(d.saleRate)), purchaseRate: r2(num(d.purchaseRate)) });
      if (id) {
        if (E.itemKey(it.name) !== E.itemKey(d.name)) S.vouchers.forEach((v) => { if ((v.type === 'sale' || v.type === 'purchase') && (v.lines || []).some((l) => E.itemKey(l.desc) === E.itemKey(it.name))) { v.lines.forEach((l) => { if (E.itemKey(l.desc) === E.itemKey(it.name)) l.desc = d.name; }); A.store.enqueue({ kind: 'voucher', id: v.id }); } });
        S.items[S.items.findIndex((x) => x.id === id)] = rec;
      } else { rec.id = 'i' + E.uid(); rec.code = rec.code || E.nextItemCode(S); S.items.push(rec); }
      A.saveMeta(); A.closeModal(); A.refresh(); A.toast('Item saved');
    };
    ov.querySelector('#itemSave').addEventListener('click', submit);
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  };


  A.forms.itemLedger = function (id) {
    const S = A.S, it = S.items.find((x) => x.id === id); if (!it) return;
    const mv = E.itemMoves(S, it.name), unit = esc(it.unit || '');
    const rows = mv.rows.map((r) => { const p = S.parties.find((x) => x.id === r.partyId); return '<tr><td>' + fdate(r.date) + '</td><td><button type="button" class="lnk" data-act="vView" data-id="' + r.vid + '">' + esc(r.no) + '</button></td><td>' + (r.type === 'purchase' ? 'Purchase' : 'Sale') + '</td><td>' + esc(p ? p.name : '—') + '</td><td class="n">' + (r.inQty || '') + '</td><td class="n">' + (r.outQty || '') + '</td><td class="n ' + (r.bal < 0 ? 'red' : '') + '"><b>' + r.bal + '</b></td></tr>'; }).join('');
    A.openModal({ title: 'Stock ledger · ' + it.name, size: 'lg', body: '<div class="note">Purchases add to stock and sales reduce it. Unit: <b>' + unit + '</b>. Stock in hand now: <b>' + mv.onHand + '</b></div><div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Bill no</th><th>Type</th><th>Party</th><th class="n">In</th><th class="n">Out</th><th class="n">Balance</th></tr></thead><tbody><tr><td colspan="6">Opening stock</td><td class="n"><b>' + mv.open + '</b></td></tr>' + rows + '</tbody></table></div>', foot: '<button type="button" class="btn" data-act="mClose">Close</button>' });
  };
  // ---------- receipt / payment form ----------
  A.forms.settle = function (type, id, preset) {
    const S = A.S, isR = type === 'receipt', old = id ? S.vouchers.find((x) => x.id === id) : null;
    preset = preset || {};
    const cb = A.cashBank();
    const f = old ? JSON.parse(JSON.stringify(old)) : { type, date: A.defaultDate(), no: E.nextNo(S, type, A.defaultDate()), counter: preset.counter || '', mode: cb.some((a) => a.id === 'bank1') ? 'a:bank1' : 'a:' + cb[0].id, amount: preset.amount || '', tds: '', refNo: '', narration: '', alloc: preset.alloc || [], auto: !old && !preset.alloc };
    const cpOpts = () => {
      const ps = S.parties.slice().sort((a, b) => a.name.localeCompare(b.name));
      const sel = f.counter;
      const mk = (list) => opts(list.map((p) => ['p:' + p.id, p.name]), sel);
      const first = isR ? ['Customer', 'Both', 'Supplier'] : ['Supplier', 'Both', 'Customer'];
      const okGroups = isR ? ['Capital Account', 'Secured Loans', 'Unsecured Loans', 'Loans (Liability)', 'Current Liabilities', 'Fixed Assets', 'Other Current Assets', 'Duties & Taxes', 'Direct Income', 'Indirect Income'] : ['Capital Account', 'Secured Loans', 'Unsecured Loans', 'Loans (Liability)', 'Current Liabilities', 'Fixed Assets', 'Other Current Assets', 'Duties & Taxes'];
      const other = S.accounts.filter((a) => okGroups.includes(a.group) || 'a:' + a.id === f.counter).map((a) => ['a:' + a.id, a.name + ' · ' + a.group]);
      return '<option value="">Select…</option>' + first.map((t) => (ps.some((p) => p.type === t) ? '<optgroup label="' + (t === 'Both' ? 'Customer and supplier' : t + 's') + '">' + mk(ps.filter((p) => p.type === t)) + '</optgroup>' : '')).join('') + '<optgroup label="Other ledgers">' + opts(other, sel) + '</optgroup>';
    };
    const ov = A.openModal({
      title: (old ? 'Edit ' : 'New ') + (isR ? 'receipt' : 'payment'), size: 'lg',
      body: '<form id="stForm" autocomplete="off"><div class="err" id="stErr" hidden></div><div class="grid g4">'
        + field(isR ? 'Received from' : 'Paid to', '<select name="counter" id="stCounter">' + cpOpts() + '</select>', 'w2')
        + field('Date', '<input type="date" name="date" value="' + f.date + '">')
        + field('Voucher number', '<input name="no" value="' + esc(f.no) + '">')
        + field(isR ? 'Deposited in' : 'Paid from', '<select name="mode">' + opts(cb.map((a) => ['a:' + a.id, a.name]), f.mode) + '</select>')
        + field('Amount ₹', '<input name="amount" id="stAmt" type="number" step="any" min="0" value="' + esc(f.amount) + '">')
        + field(isR ? 'TDS deducted by customer ₹' : 'TDS deducted by you ₹', '<input name="tds" id="stTds" type="number" step="any" min="0" value="' + esc(f.tds || '') + '">', '', 'Optional')
        + field('Cheque / UTR / reference', '<input name="refNo" value="' + esc(f.refNo || '') + '">')
        + '</div><div id="stBills"></div>' + field('Narration', '<textarea name="narration" rows="2">' + esc(f.narration || '') + '</textarea>') + '</form>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="stSave">Save ' + (isR ? 'receipt' : 'payment') + '</button>',
    });
    const form = ov.querySelector('#stForm'), g = (n) => form.elements[n], box = ov.querySelector('#stBills');
    const settleVal = () => r2(num(g('amount').value) + num(g('tds').value));
    const billsFor = () => {
      const c = g('counter').value; if (!c || c[0] !== 'p') return null;
      const st2 = Object.assign({}, S, { vouchers: S.vouchers.filter((v) => v.id !== (old && old.id)) });
      return E.partyBills(st2, A.idx, c.slice(2), g('date').value || null).bills.filter((b) => b.side === (isR ? 'Dr' : 'Cr'));
    };
    const allocFromDOM = () => [...box.querySelectorAll('input[data-ref]')].map((i) => ({ ref: i.dataset.ref, amt: r2(num(i.value)) })).filter((a) => a.amt > 0);
    const renderBills = (keep) => {
      const bills = billsFor();
      if (!bills) { box.innerHTML = g('counter').value ? '<div class="note">This is a ledger entry, not a party, so there are no bills to match.</div>' : ''; return; }
      const sv = settleVal();
      if (f.auto) f.alloc = E.autoAllocate(bills, sv); else if (keep) f.alloc = allocFromDOM();
      const am = new Map(f.alloc.map((a) => [a.ref, a.amt]));
      const t = today();
      box.innerHTML = '<div class="allochead"><b>Settle bills</b><label class="chk inline"><input type="checkbox" id="stAuto"' + (f.auto ? ' checked' : '') + '><span>Match to oldest bills automatically</span></label></div>' + (bills.length ? '<div class="scroll"><table class="tbl compact"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th class="n">Outstanding</th><th class="n">Settle now</th></tr></thead><tbody>' + bills.sort((a, b) => (a.date < b.date ? -1 : 1)).map((b) => '<tr><td>' + esc(b.no) + '</td><td>' + fdate(b.date) + '</td><td>' + fdate(b.due) + (b.due < t ? ' ' + chip('overdue', 'bad') : '') + '</td><td class="n">' + fmt(b.out) + '</td><td class="n"><input type="number" step="any" min="0" class="al" data-ref="' + b.ref + '" value="' + (am.get(b.ref) || '') + '" ' + (f.auto ? 'readonly' : '') + ' aria-label="Settle ' + esc(b.no) + '"></td></tr>').join('') + '</tbody></table></div>' : '<div class="note">No open bills for this party. The full amount will be kept as an advance on account.</div>') + '<div class="allocsum" id="stSum"></div>';
      sumUpd();
    };
    const sumUpd = () => { const used = r2(allocFromDOM().reduce((s, a) => s + a.amt, 0)), sv = settleVal(); const el = box.querySelector('#stSum'); if (el) el.innerHTML = '<span>Amount + TDS <b>' + fmt(sv) + '</b></span><span>Matched to bills <b>' + fmt(used) + '</b></span><span class="' + (used > sv + 0.005 ? 'bad' : '') + '">' + (used > sv + 0.005 ? 'Over by ' + fmt(used - sv) : 'Kept on account <b>' + fmt(Math.max(0, sv - used)) + '</b>') + '</span>'; };
    g('counter').addEventListener('change', () => { f.alloc = []; f.auto = true; renderBills(); });
    g('date').addEventListener('change', () => renderBills(true));
    form.addEventListener('input', (e) => { if (e.target.matches('#stAmt, #stTds')) renderBills(true); else if (e.target.classList.contains('al')) { f.auto = false; sumUpd(); } });
    box.addEventListener('change', (e) => { if (e.target.id === 'stAuto') { f.auto = e.target.checked; if (f.auto) f.alloc = []; renderBills(!f.auto); } });
    renderBills();
    ov.querySelector('#stSave').addEventListener('click', () => {
      const v = Object.assign({}, old || {}, { id: old ? old.id : 'v' + E.uid(), ts: old ? old.ts : Date.now(), type, date: g('date').value, no: g('no').value.trim(), counter: g('counter').value, mode: g('mode').value, amount: r2(num(g('amount').value)), tds: r2(num(g('tds').value)), refNo: g('refNo').value.trim(), narration: g('narration').value.trim(), alloc: g('counter').value[0] === 'p' ? allocFromDOM() : [] });
      const err = E.validateVoucher(S, v), eb = ov.querySelector('#stErr');
      if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); eb.scrollIntoView({ block: 'nearest' }); return; }
      A.upsertVoucher(v); A.closeModal(); A.toast((isR ? 'Receipt ' : 'Payment ') + v.no + ' saved');
    });
  };

  // ---------- expense form ----------
  A.forms.expense = function (id, preset) {
    const S = A.S, old = id ? S.vouchers.find((x) => x.id === id) : null;
    const SC = !old && preset && preset.scan;
    const f = old ? JSON.parse(JSON.stringify(old)) : { type: 'expense', date: A.defaultDate(), no: E.nextNo(S, 'expense', A.defaultDate()), head: '', paidFrom: S.accounts.some((a) => a.id === 'cash') ? 'a:cash' : '', amount: '', gst: 0, itc: true, interstate: false, refNo: '', narration: '' };
    if (SC) { if (SC.date) { f.date = SC.date; f.no = E.nextNo(S, 'expense', f.date); } f.refNo = SC.refNo || ''; f.amount = SC.amount; f.gst = SC.gst; f.narration = SC.narration || ''; }
    const heads = S.accounts.filter((a) => a.group === 'Direct Expenses' || a.group === 'Indirect Expenses').filter((a) => a.id !== 'round');
    const headOpts = '<option value="">Select…</option>' + ['Direct Expenses', 'Indirect Expenses'].map((gname) => '<optgroup label="' + gname + '">' + opts(heads.filter((a) => a.group === gname).map((a) => ['a:' + a.id, a.name]), f.head) + '</optgroup>').join('') + '<option value="__new__">＋ Create new expense head…</option>';
    const paidOpts = '<option value="">Select…</option><optgroup label="Paid now from">' + opts(A.cashBank().map((a) => ['a:' + a.id, a.name]), f.paidFrom) + '</optgroup><optgroup label="On credit, payable to">' + opts(S.parties.slice().sort((a, b) => a.name.localeCompare(b.name)).map((p) => ['p:' + p.id, p.name]), f.paidFrom) + '</optgroup>';
    const ov = A.openModal({
      title: old ? 'Edit expense' : 'New expense', size: 'lg',
      body: '<form id="exForm" autocomplete="off">' + (SC ? A.scan.notice(SC, SC.mixedGst ? ' The bill has more than one GST rate. Only one rate can be entered here, so use a purchase bill if you need the split.' : '') : '') + '<div class="err" id="exErr" hidden></div><div class="grid g4">'
        + field('Expense head', '<select name="head" id="exHead">' + headOpts + '</select><input name="newHead" id="exNew" placeholder="New head name" hidden>', 'w2')
        + field('Date', '<input type="date" name="date" value="' + f.date + '">') + field('Voucher number', '<input name="no" value="' + esc(f.no) + '">')
        + field('Paid from', '<select name="paidFrom" id="exPaid">' + paidOpts + '</select>', 'w2', 'Choose a party if you have not paid yet. It then shows in their outstanding bills.')
        + field('Vendor bill number', '<input name="refNo" value="' + esc(f.refNo || '') + '">')
        + field('Due date', '<input type="date" name="dueDate" value="' + (f.dueDate || '') + '">', '')
        + field('Amount before GST ₹', '<input name="amount" type="number" step="any" min="0" value="' + esc(f.amount) + '">')
        + field('GST rate', '<select name="gst">' + opts(GST_RATES.map((r) => [String(r), r + '%']), String(num(f.gst))) + '</select>')
        + '<label class="chk"><input type="checkbox" name="interstate"' + (f.interstate ? ' checked' : '') + '><span>Inter-state (IGST)</span></label><label class="chk"><input type="checkbox" name="itc"' + (f.itc !== false ? ' checked' : '') + '><span>Claim input tax credit</span></label>'
        + '</div><div class="totbox right" id="exTot"></div>' + field('Narration', '<textarea name="narration" rows="2">' + esc(f.narration || '') + '</textarea>') + '</form>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="exSave">Save expense</button>',
    });
    const form = ov.querySelector('#exForm'), g = (n) => form.elements[n];
    const upd = () => { const c = E.calcExpense(g('amount').value, g('gst').value, g('interstate').checked); ov.querySelector('#exTot').innerHTML = '<table><tbody><tr><td>Amount</td><td class="n">' + fmt(num(g('amount').value)) + '</td></tr><tr><td>GST</td><td class="n">' + fmt(c.tax) + '</td></tr><tr class="grand"><td>Total</td><td class="n">₹ ' + fmt(c.total) + '</td></tr></tbody></table>'; };
    const dueSync = () => { const v = g('paidFrom').value, d = g('dueDate'); d.closest('label').hidden = !(v && v[0] === 'p'); if (v && v[0] === 'p' && !d.value) { const p = S.parties.find((x) => x.id === v.slice(2)); d.value = E.addDays(g('date').value, p ? num(p.creditDays) : 0); } };
    if (SC && SC.head) {
      const hn = SC.head.trim().toLowerCase(), hit = heads.find((a) => a.name.toLowerCase() === hn) || heads.find((a) => a.name.toLowerCase().includes(hn) || hn.includes(a.name.toLowerCase()));
      if (hit) g('head').value = 'a:' + hit.id; else { g('head').value = '__new__'; const ne = ov.querySelector('#exNew'); ne.hidden = false; ne.value = SC.head.trim(); }
    }
    const cmp = () => { if (SC) { const c = E.calcExpense(g('amount').value, g('gst').value, g('interstate').checked); ov.querySelector('#scanCmp').innerHTML = A.scan.compare(SC, c.total); } };
    form.addEventListener('input', () => { upd(); cmp(); }); form.addEventListener('change', () => { upd(); cmp(); }); cmp();
    g('head').addEventListener('change', () => { ov.querySelector('#exNew').hidden = g('head').value !== '__new__'; });
    g('paidFrom').addEventListener('change', dueSync); dueSync(); upd();
    ov.querySelector('#exSave').addEventListener('click', () => {
      let head = g('head').value;
      const eb = ov.querySelector('#exErr');
      let newAcct = null;
      if (head === '__new__') {
        const nm = g('newHead').value.trim();
        if (!nm) { eb.hidden = false; eb.textContent = 'Enter a name for the new expense head.'; return; }
        const ex = S.accounts.find((a) => E.nameKey(a.name) === E.nameKey(nm)), pc = !ex && E.ledgerClash(S, nm);
        if (pc) { eb.hidden = false; eb.textContent = 'A party named “' + pc.name + '” already exists, so this name cannot be used for an expense head.'; return; }
        if (ex) head = 'a:' + ex.id; else { newAcct = { id: 'x' + E.uid(), name: nm, group: 'Indirect Expenses', opening: 0, openingType: 'Dr' }; head = 'a:' + newAcct.id; }
      }
      const base = Object.assign({}, old || {}, { id: old ? old.id : 'v' + E.uid(), ts: old ? old.ts : Date.now(), type: 'expense', date: g('date').value, no: g('no').value.trim(), head, paidFrom: g('paidFrom').value, amount: g('amount').value, gst: num(g('gst').value), interstate: g('interstate').checked, itc: g('itc').checked, refNo: g('refNo').value.trim(), dueDate: g('paidFrom').value[0] === 'p' ? g('dueDate').value : '', narration: g('narration').value.trim() });
      const v = E.buildExpense(base);
      if (!(num(v.gst) > 0)) v.itc = false;
      const err = E.validateVoucher(S, v);
      if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); return; }
      if (newAcct) { S.accounts.push(newAcct); A.saveMeta(); }
      if (old && old.alloc) v.alloc = old.alloc;
      A.upsertVoucher(v); A.closeModal(); A.toast('Expense ' + v.no + ' saved');
    });
  };

  // ---------- contra form ----------
  A.forms.contra = function (id) {
    const S = A.S, old = id ? S.vouchers.find((x) => x.id === id) : null, cb = A.cashBank();
    const f = old || { date: A.defaultDate(), no: E.nextNo(S, 'contra', A.defaultDate()), from: 'a:cash', to: cb.find((a) => a.group === 'Bank Accounts') ? 'a:' + cb.find((a) => a.group === 'Bank Accounts').id : '', amount: '', refNo: '', narration: '' };
    const o = cb.map((a) => ['a:' + a.id, a.name]);
    const ov = A.openModal({
      title: old ? 'Edit contra entry' : 'New contra entry', size: 'md',
      body: '<form id="ctForm" autocomplete="off"><div class="err" id="ctErr" hidden></div><div class="grid g2">' + field('Date', '<input type="date" name="date" value="' + f.date + '">') + field('Voucher number', '<input name="no" value="' + esc(f.no) + '">') + field('Money goes from', '<select name="from">' + opts(o, f.from) + '</select>') + field('Money goes to', '<select name="to">' + opts(o, f.to) + '</select>') + field('Amount ₹', '<input name="amount" type="number" step="any" min="0" value="' + esc(f.amount) + '">') + field('Reference', '<input name="refNo" value="' + esc(f.refNo || '') + '">') + '</div>' + field('Narration', '<textarea name="narration" rows="2" placeholder="e.g. Cash deposited in bank">' + esc(f.narration || '') + '</textarea>') + '<div class="note">Contra moves money between your own cash and bank accounts. It does not affect profit.</div></form>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="ctSave">Save entry</button>',
    });
    const form = ov.querySelector('#ctForm'), g = (n) => form.elements[n];
    ov.querySelector('#ctSave').addEventListener('click', () => {
      const v = Object.assign({}, old || {}, { id: old ? old.id : 'v' + E.uid(), ts: old ? old.ts : Date.now(), type: 'contra', date: g('date').value, no: g('no').value.trim(), from: g('from').value, to: g('to').value, amount: r2(num(g('amount').value)), refNo: g('refNo').value.trim(), narration: g('narration').value.trim() });
      const err = E.validateVoucher(S, v), eb = ov.querySelector('#ctErr');
      if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); return; }
      A.upsertVoucher(v); A.closeModal(); A.toast('Contra ' + v.no + ' saved');
    });
  };

  // ---------- journal voucher ----------
  A.forms.journal = function (id) {
    const S = A.S, old = id ? S.vouchers.find((x) => x.id === id) : null;
    const f = old || { date: A.defaultDate(), no: E.nextNo(S, 'journal', A.defaultDate()), narration: '', entries: [{ acct: '', dr: '', cr: '' }, { acct: '', dr: '', cr: '' }] };
    const optsHtml = (sel) => '<option value="">Select ledger…</option><optgroup label="Ledgers">' + S.accounts.filter((x) => !x.sys || !/^gst_|^round$/.test(x.id) || true).map((x) => '<option value="a:' + x.id + '"' + (sel === 'a:' + x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</optgroup><optgroup label="Parties">' + S.parties.map((x) => '<option value="p:' + x.id + '"' + (sel === 'p:' + x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</optgroup>';
    const row = (e) => '<tr><td><select class="jl-acct">' + optsHtml(e.acct) + '</select></td><td><input class="jl-dr n" type="number" step="0.01" min="0" value="' + (num(e.dr) || '') + '" placeholder="Debit"></td><td><input class="jl-cr n" type="number" step="0.01" min="0" value="' + (num(e.cr) || '') + '" placeholder="Credit"></td><td><button type="button" class="lnk dng" data-act="jlDel" title="Remove line">✕</button></td></tr>';
    const ov = A.openModal({
      title: old ? 'Edit journal voucher' : 'New journal voucher', size: 'lg',
      body: '<form id="jvForm" autocomplete="off"><div class="err" id="jvErr" hidden></div><div class="grid g2">' + field('Date', '<input type="date" name="date" value="' + f.date + '">') + field('Voucher number', '<input name="no" value="' + esc(f.no) + '">') + '</div>'
        + '<div class="scroll"><table class="tbl compact" id="jvTbl"><thead><tr><th>Ledger / party</th><th class="n">Debit ₹</th><th class="n">Credit ₹</th><th></th></tr></thead><tbody>' + f.entries.map(row).join('') + '</tbody><tfoot><tr><td class="b">Total</td><td class="n b" id="jvD">0.00</td><td class="n b" id="jvC">0.00</td><td></td></tr></tfoot></table></div>'
        + '<div class="row between"><button type="button" class="btn sm" data-act="jlAdd">＋ Add line</button><div id="jvDiff" class="muted"></div></div>'
        + '<div class="grid g1">' + field('Narration', '<textarea name="narration" rows="2" placeholder="Why this adjustment is needed">' + esc(f.narration || '') + '</textarea>') + '</div>'
        + '<div class="note">Use a journal for adjustments that are not a sale, purchase, receipt or payment, e.g. provisions, write-offs, transfers between ledgers, correcting a wrong head.</div></form>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="jvSave">Save journal</button>',
    });
    const form = ov.querySelector('#jvForm'), g = (n) => form.elements[n], tb = ov.querySelector('#jvTbl tbody');
    const read = () => [...tb.querySelectorAll('tr')].map((tr) => ({ acct: tr.querySelector('.jl-acct').value, dr: r2(num(tr.querySelector('.jl-dr').value)), cr: r2(num(tr.querySelector('.jl-cr').value)) }));
    const sum = () => {
      const en = read(), d = r2(en.reduce((x, y) => x + y.dr, 0)), c = r2(en.reduce((x, y) => x + y.cr, 0));
      ov.querySelector('#jvD').textContent = fmt(d); ov.querySelector('#jvC').textContent = fmt(c);
      const df = r2(d - c); ov.querySelector('#jvDiff').innerHTML = Math.abs(df) < 0.005 ? '<span class="ok">✓ Balanced</span>' : 'Difference ₹ ' + fmt(Math.abs(df)) + (df > 0 ? ' (credit short)' : ' (debit short)');
    };
    form.addEventListener('input', (e) => {
      const tr = e.target.closest('tr'); if (tr && e.target.classList.contains('jl-dr') && num(e.target.value)) tr.querySelector('.jl-cr').value = '';
      if (tr && e.target.classList.contains('jl-cr') && num(e.target.value)) tr.querySelector('.jl-dr').value = '';
      sum();
    });
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'jlAdd') { tb.insertAdjacentHTML('beforeend', row({ acct: '', dr: '', cr: '' })); sum(); }
      else if (b.dataset.act === 'jlDel') { if (tb.querySelectorAll('tr').length > 2) { b.closest('tr').remove(); sum(); } }
    });
    sum();
    ov.querySelector('#jvSave').addEventListener('click', () => {
      const en = read().filter((x) => x.acct || x.dr || x.cr);
      const v = Object.assign({}, old || {}, { id: old ? old.id : 'v' + E.uid(), ts: old ? old.ts : Date.now(), type: 'journal', date: g('date').value, no: g('no').value.trim(), entries: en, narration: g('narration').value.trim() });
      const err = E.validateVoucher(S, v), eb = ov.querySelector('#jvErr');
      if (en.some((x) => !x.acct)) err.push('Select a ledger on every line.');
      if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); return; }
      A.upsertVoucher(v); A.closeModal(); A.toast('Journal ' + v.no + ' saved');
    });
  };

  const demoStop = A.demoStop = async () => {
    if (!A.S.demo) return false;
    if (await A.confirm('<b>Sample data</b> is open. Bills made here are not saved.<br>Start your own empty books?', 'Start my books')) A.startFresh();
    return true;
  };
  A.newVoucher = async function (type, preset) {
    if (await demoStop()) return;
    if (!A.S.accounts.length) return;
    if (type === 'journal') return A.forms.journal();
    if (type === 'sale' || type === 'purchase' || type === 'cnote' || type === 'dnote') {
      if (type === 'cnote' || type === 'dnote') return A.forms.invoice(type, null, preset);
      if (!A.S.parties.some((p) => (type === 'sale' ? p.type !== 'Supplier' : p.type !== 'Customer'))) { A.toast('Add a ' + (type === 'sale' ? 'customer' : 'supplier') + ' first, or use ＋ New inside the form.'); }
      return A.forms.invoice(type, null, preset);
    }
    if (type === 'receipt' || type === 'payment') return A.forms.settle(type, null, preset);
    if (type === 'expense') return A.forms.expense();
    return A.forms.contra();
  };
  A.newPO = async function () {
    if (await demoStop()) return;
    if (!A.S.parties.some((p) => p.type !== 'Customer')) A.toast('Add a supplier first, or use ＋ New inside the form.');
    A.forms.invoice('po');
  };
  A.editVoucher = function (id) {
    const v = A.S.vouchers.find((x) => x.id === id); if (!v) return;
    if (E.isLocked(A.S, v.date)) { A.toast(E.lockProblem(A.S, v), 'bad'); return; }
    if (v.type === 'journal') A.forms.journal(id);
    else if (v.type === 'sale' || v.type === 'purchase' || v.type === 'cnote' || v.type === 'dnote') A.forms.invoice(v.type, id);
    else if (v.type === 'receipt' || v.type === 'payment') A.forms.settle(v.type, id);
    else if (v.type === 'expense') A.forms.expense(id); else A.forms.contra(id);
  };

  // ---------- voucher view / invoice ----------
  // ---------- invoice design (one source of CSS for the preview, print and saved HTML) ----------
  const INVC = [
    '.inv{font:12.5px/1.45 Arial,Helvetica,sans-serif;color:#1a1a1a;background:#fff;border:1px solid #cfd6d9;border-radius:4px;-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box;aspect-ratio:210/297;display:flex;flex-direction:column;padding-bottom:6px}',
    '.inv *{box-sizing:border-box}.inv .bar{height:8px;background:#0f4c5c;border-radius:3px 3px 0 0}',
    '.inv .ihead{display:flex;justify-content:space-between;gap:16px;padding:14px 18px 10px}',
    '.inv .co h2{margin:0 0 3px;font-size:21px;color:#0f4c5c;letter-spacing:.02em}.inv .co p{margin:0;color:#444;font-size:11.5px}.inv .co p b{color:#1a1a1a}',
    '.inv .ttl{background:#0f4c5c;color:#fff;padding:9px 16px;text-align:center;min-width:190px;border-radius:3px;align-self:flex-start}',
    '.inv .ttl b{display:block;font-size:18px;letter-spacing:.1em}.inv .ttl small{color:#cfe3e8;font-size:9.5px;letter-spacing:.07em;text-transform:uppercase}',
    '.inv .strip{display:grid;grid-template-columns:repeat(4,1fr);margin:0 18px;border:1px solid #c9d3d6;background:#f1f6f7}',
    '.inv .strip>div{padding:6px 10px;border-right:1px solid #c9d3d6}.inv .strip>div:last-child{border-right:0}',
    '.inv .strip small{display:block;color:#5b6b71;font-size:9.5px;text-transform:uppercase;letter-spacing:.07em}.inv .strip b{font-size:13px}',
    '.inv .parties{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 18px 0}.inv .parties.p3{grid-template-columns:1fr 1fr 1fr;gap:8px;font-size:12px}',
    '.inv .box{border:1px solid #c9d3d6;border-radius:3px;overflow:hidden}.inv .box h4{margin:0;padding:4px 10px;background:#e3edef;color:#0f4c5c;font-size:10px;text-transform:uppercase;letter-spacing:.08em}.inv .box>div{padding:7px 10px}',
    '.inv .tw{margin:12px 18px 0;overflow-x:auto;flex:1 1 auto;display:flex;flex-direction:column}.inv .items{width:100%;min-width:560px;border-collapse:collapse;flex:1 1 auto}.inv .items tr.fill td{height:100%;padding:0;border-top:0;background:#fff!important}',
    '.inv .items th{background:#0f4c5c;color:#fff;font-size:10.5px;padding:6px;text-align:left;border:1px solid #0f4c5c}.inv .items td{padding:5px 6px;border:1px solid #c9d3d6;vertical-align:top}',
    '.inv .items tbody tr:nth-child(even) td{background:#f8fafb}.inv .items tr:hover td{background:inherit}',
    '.inv .n,.inv .items th.n{text-align:right;font-variant-numeric:tabular-nums}.inv td small{display:block;color:#6a797f;font-size:9.5px}',
    '.inv .sum{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin:12px 18px 0;align-items:start}',
    '.inv .wd{border:1px dashed #9fb3b9;padding:7px 10px;border-radius:3px;background:#fbfdfd}.inv .wd small{display:block;color:#5b6b71;font-size:9.5px;text-transform:uppercase;letter-spacing:.07em}',
    '.inv .hsn{width:100%;border-collapse:collapse;margin-top:10px;font-size:11px}.inv .hsn th{background:#e3edef;color:#0f4c5c;font-size:10px;padding:3px 6px;text-align:left;border:1px solid #c9d3d6}.inv .hsn td{padding:3px 6px;border:1px solid #c9d3d6}.inv .hsn th.n{text-align:right}',
    '.inv .tot{width:100%;border-collapse:collapse}.inv .tot td{padding:4px 8px;border-bottom:1px solid #e1e8ea}.inv .tot .g td{background:#0f4c5c;color:#fff;font-size:15px;font-weight:700;border:0}',
    '.inv .foot{display:grid;grid-template-columns:1.3fr 1fr;gap:14px;margin:14px 18px 0}.inv .foot h4{margin:0 0 3px;font-size:10px;color:#0f4c5c;text-transform:uppercase;letter-spacing:.08em}.inv .foot p{margin:0 0 8px;font-size:11.5px}',
    '.inv .sign{text-align:right;border:1px solid #c9d3d6;border-radius:3px;padding:8px 10px;min-height:96px;display:flex;flex-direction:column;justify-content:space-between}.inv .sign .ln{border-top:1px solid #555;padding-top:3px;font-size:11.5px}',
    '.inv .decl{margin:12px 18px 8px;font-size:10.5px;color:#555}.inv .cg{margin:auto 0 0;padding:6px;text-align:center;font-size:10px;color:#6a797f;border-top:1px solid #e1e8ea}.inv small{color:#5b6b71}',
    '.inv.ws .items{min-width:820px;font-size:10.5px}.inv.ws .items th{font-size:9.5px;padding:5px 4px}.inv.ws .items td{padding:4px}.inv .wsum{margin-top:8px}.inv .wsum th{background:#0f4c5c;color:#fff}',
    '@media(max-width:560px){.inv .strip{grid-template-columns:1fr 1fr}.inv .parties,.inv .parties.p3,.inv .sum,.inv .foot{grid-template-columns:1fr}.inv .ihead{flex-direction:column}}',
  ].join('');
  const INV_CSS = 'body{font:13px/1.45 Arial,Helvetica,sans-serif;margin:0;padding:24px;background:#fff}.inv{max-width:820px;margin:0 auto}' + INVC;
  (function () { const s = document.createElement('style'); s.id = 'invCss'; s.textContent = INVC; document.head.appendChild(s); })();

  function partyBlock(p, c, t, isCompany) {
    const name = isCompany ? (c.legalName || c.name) : p.name, a = isCompany ? c : p;
    const gst = isCompany ? t.gstin : p.gstin, pan = isCompany ? t.pan : p.pan;
    const lines = [a.address, [a.city, a.state, a.pin].filter(Boolean).join(', '), a.stateCode && 'State code: ' + a.stateCode, a.phone && 'Phone: ' + a.phone, isCompany && c.email];
    return '<b>' + esc(name) + '</b><br>' + lines.filter(Boolean).map(esc).join('<br>') + (gst ? '<br>GSTIN: <b>' + esc(gst) + '</b>' : isCompany ? '' : '<br><small>GSTIN: Unregistered</small>') + (pan ? '<br>PAN: ' + esc(pan) : '');
  }
  const docById = (id) => A.S.vouchers.find((x) => x.id === id) || (A.S.pos || []).find((x) => x.id === id) || null;
  const docLabel = (v) => (v.type === 'quote' ? 'Quotation ' : v.type === 'po' ? 'Purchase order ' : v.type === 'sale' ? 'Invoice ' : v.type === 'cnote' ? 'Credit note ' : v.type === 'dnote' ? 'Debit note ' : 'Bill ');
  const docFile = (v) => (v.type === 'quote' ? 'Quotation_' : v.type === 'po' ? 'PO_' : v.type === 'sale' ? 'Invoice_' : v.type === 'cnote' ? 'CreditNote_' : v.type === 'dnote' ? 'DebitNote_' : 'Bill_');
  // Purchase order: "Bill to" (invoice address) and "Ship to" (delivery address), the way Tally prints them.
  const poAddr = (v, c, t) => {
    const co = c.legalName || c.name, split = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const comp = [c.address, [c.city, c.state, c.pin].filter(Boolean).join(', '), c.stateCode && 'State code: ' + c.stateCode].filter(Boolean);
    // typed address: its first line is the name (bold); blank: our company name and address
    const block = (typed, fallbackAddr) => { const a = split(typed); return a.length ? [{ s: a[0], b: 1 }].concat(a.slice(1)) : [{ s: co, b: 1 }].concat(fallbackAddr); };
    const L = (a) => a.filter(Boolean).map((s) => (typeof s === 'string' ? { s } : s));
    const bill = block(v.billTo, comp), ship = block(v.shipTo, v.billTo ? split(v.billTo).slice(1) : comp);
    return {
      bill: L(bill.concat([c.phone && 'Phone: ' + c.phone, c.email, t.gstin && 'GSTIN: ' + t.gstin, t.pan && 'PAN: ' + t.pan])),
      ship: L(ship.concat([c.phone && 'Phone: ' + c.phone])),
    };
  };
  const poHtml = (a) => a.map((l) => (l.b ? '<b>' + esc(l.s) + '</b>' : esc(l.s))).join('<br>');
  function invoiceHTML(v) {
    const S = A.S, c = S.company, t = S.tax, p = S.parties.find((x) => x.id === v.partyId) || { name: '(deleted party)' };
    const po = v.type === 'po', qt = v.type === 'quote', isCN = v.type === 'cnote', isDN = v.type === 'dnote';
    const sale = v.type === 'sale' || isCN || qt, inter = !!v.interstate, incl = v.taxMode === 'incl';
    const hasDisc = v.lines.some((l) => num(l.disc));
    const ws = v.trade === 'Wholesale' && (v.type === 'sale' || v.type === 'purchase');
    const wt = ws ? E.wsTotals({ lines: v.lines, td: v.lines.reduce((a, l) => a + num(l.tdAmt), 0), scheme: v.lines.reduce((a, l) => a + num(l.schemeAmt), 0) }) : null;
    const schTxt = (l) => [num(l.disc2) ? num(l.disc2) + '%' : '', num(l.schAmt) ? '₹ ' + fmt(l.schAmt) : ''].filter(Boolean).join(' + ');
    const pos = sale ? p : c, posTxt = [pos.state, pos.stateCode && '(' + pos.stateCode + ')'].filter(Boolean).join(' ') || '—';
    const half = (g) => num(g) / 2;
    const rows = v.lines.map((l, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(l.desc) + '</td><td>' + esc(l.hsn) + '</td><td class="n">' + (ws ? esc(E.packText(l)) + '<small>' + num(l.qty) + ' pcs' + (num(l.per) ? ' · ' + num(l.per) + '/ctn' : '') + '</small>' : num(l.qty) + ' ' + esc(l.unit || '')) + '</td>' + (ws ? '<td class="n">' + (num(l.free) ? num(l.free) : '') + '</td><td class="n">' + (num(l.mrp) ? fmt(l.mrp) : '') + '</td>' : '') + '<td class="n">' + fmt(l.rate) + '</td>'
      + (ws ? '<td class="n">' + (num(l.disc) ? num(l.disc) + '%' : '') + '</td><td class="n">' + esc(schTxt(l)) + '</td><td class="n">' + (num(l.discAmt) ? fmt(l.discAmt) : '') + '</td>' : '') + (hasDisc && !ws ? '<td class="n">' + (num(l.disc) ? num(l.disc) + '%' : '') + '</td>' : '') + '<td class="n">' + fmt(l.amount) + '</td>'
      + (inter ? '<td class="n">' + fmt(l.igst) + '<small>' + num(l.gst) + '%</small></td>' : '<td class="n">' + fmt(l.cgst) + '<small>' + half(l.gst) + '%</small></td><td class="n">' + fmt(l.sgst) + '<small>' + half(l.gst) + '%</small></td>')
      + '<td class="n"><b>' + fmt(r2(l.amount + l.cgst + l.sgst + l.igst)) + '</b></td></tr>').join('') + '<tr class="fill">' + '<td></td>'.repeat(ws ? 12 + (inter ? 1 : 2) - 1 + 1 : 5 + (hasDisc ? 1 : 0) + 1 + (inter ? 1 : 2) + 1) + '</tr>';
    const hs = new Map();
    v.lines.forEach((l) => { const k = (l.hsn || '—') + '|' + num(l.gst), e = hs.get(k) || { hsn: l.hsn || '—', g: num(l.gst), t: 0, c: 0, s: 0, i: 0 }; e.t += l.amount; e.c += l.cgst; e.s += l.sgst; e.i += l.igst; hs.set(k, e); });
    const hrows = [...hs.values()].map((e) => '<tr><td>' + esc(e.hsn) + '</td><td class="n">' + fmt(e.t) + '</td><td class="n">' + e.g + '%</td>' + (inter ? '<td class="n">' + fmt(e.i) + '</td>' : '<td class="n">' + fmt(e.c) + '</td><td class="n">' + fmt(e.s) + '</td>') + '<td class="n">' + fmt(r2(e.c + e.s + e.i)) + '</td></tr>').join('');
    const addr = [c.address, [c.city, c.state, c.pin].filter(Boolean).join(', ')].filter(Boolean).join(', ');
    const contact = [c.phone && 'Phone: ' + c.phone, c.email, c.website].filter(Boolean).join('  ·  ');
    const ids = [t.gstin && 'GSTIN: <b>' + esc(t.gstin) + '</b>', t.pan && 'PAN: <b>' + esc(t.pan) + '</b>'].filter(Boolean).join('  ·  ');
    const head = '<div class="bar"></div><div class="ihead"><div class="co"><h2>' + esc(c.legalName || c.name) + '</h2>' + (addr ? '<p>' + esc(addr) + '</p>' : '') + (contact ? '<p>' + esc(contact) + '</p>' : '') + (ids ? '<p>' + ids + '</p>' : '') + '</div>'
      + '<div class="ttl"><b>' + (po ? 'PURCHASE ORDER' : qt ? 'QUOTATION' : isCN ? 'CREDIT NOTE' : isDN ? 'DEBIT NOTE' : sale ? 'TAX INVOICE' : 'PURCHASE BILL') + '</b><small>' + (po ? 'Order to supplier' : qt ? 'Not a tax invoice' : isCN ? 'Issued to customer' : isDN ? 'Issued to supplier' : sale ? 'Original for recipient' : 'Supplier bill record') + '</small></div></div>';
    const cell = (k, val) => '<div><small>' + k + '</small><b>' + val + '</b></div>';
    const strip = qt ? '<div class="strip">' + cell('Quotation no', esc(v.no)) + cell('Date', fdate(v.date)) + cell('Valid until', v.expected ? fdate(v.expected) : '—') + cell('Place of supply', esc(posTxt)) + '</div>' : po ? '<div class="strip">' + cell('PO no', esc(v.no)) + cell('Date', fdate(v.date)) + cell('Expected delivery', v.expected ? fdate(v.expected) : '—') + cell('Supplier ref', esc(v.refNo || '—')) + '</div>' : '<div class="strip">' + (isCN ? cell('Credit note no', esc(v.no)) + cell('Date', fdate(v.date)) + cell('Against invoice / reason', esc(v.refNo || '—')) + cell('Place of supply', esc(posTxt)) : isDN ? cell('Debit note no', esc(v.no)) + cell('Date', fdate(v.date)) + cell('Against bill / reason', esc(v.refNo || '—')) + cell('Goods returned', v.stockEffect === false ? 'No' : 'Yes') : (sale ? cell('Invoice no', esc(v.no)) : cell('Supplier invoice', esc(v.refNo || '—'))) + cell('Date', fdate(v.date)) + cell('Due date', v.dueDate ? fdate(v.dueDate) : '—') + (sale ? cell('Place of supply', esc(posTxt)) : cell('Our ref', esc(v.no)))) + '</div>';
    const supply = 'Supply type: <b>' + (inter ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)') + '</b><br>' + (sale ? '' : 'Place of supply: <b>' + esc(posTxt) + '</b><br>') + 'Reverse charge: <b>No</b>' + (sale && !isCN && v.refNo ? '<br>Customer PO / ref: <b>' + esc(v.refNo) + '</b>' : '') + (v.narration ? '<br>' + esc(v.narration) : '');
    const pa = po ? poAddr(v, c, t) : null;
    const parties = po ? '<div class="parties p3"><div class="box"><h4>Supplier</h4><div>' + partyBlock(p, c, t, false) + '</div></div><div class="box"><h4>Bill to</h4><div>' + poHtml(pa.bill) + '</div></div><div class="box"><h4>Ship to (deliver goods here)</h4><div>' + poHtml(pa.ship) + '</div></div></div>' : '<div class="parties"><div class="box"><h4>' + (sale ? 'Bill to' : 'Supplier') + '</h4><div>' + partyBlock(p, c, t, false) + '</div></div><div class="box"><h4>' + (sale ? 'Supply details' : 'Billed to (us)') + '</h4><div>' + (sale ? supply : partyBlock(p, c, t, true) + '<br>' + supply.replace(/<br>Reverse charge[\s\S]*$/, '')) + '</div></div></div>';
    const items = '<div class="tw"><table class="items"><thead><tr><th>#</th><th>Description</th><th>HSN/SAC</th><th class="n">' + (ws ? 'Qty (ctn + pcs)' : 'Qty') + '</th>' + (ws ? '<th class="n">Free pcs</th><th class="n">MRP</th>' : '') + '<th class="n">Rate' + (ws ? '/pc' : '') + (incl ? ' (incl. GST)' : '') + '</th>' + (ws ? '<th class="n">Trade disc</th><th class="n">Scheme</th><th class="n">Disc ₹</th>' : hasDisc ? '<th class="n">Disc</th>' : '') + '<th class="n">Taxable</th>' + (inter ? '<th class="n">IGST</th>' : '<th class="n">CGST</th><th class="n">SGST</th>') + '<th class="n">Total</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    const tot = '<table class="tot"><tbody>' + (ws ? '<tr><td>Gross value</td><td class="n">' + fmt(v.gross) + '</td></tr><tr><td>Trade discount</td><td class="n">− ' + fmt(wt.wsTd) + '</td></tr><tr><td>Scheme discount</td><td class="n">− ' + fmt(wt.wsScheme) + '</td></tr>' : '') + '<tr><td>Taxable value</td><td class="n">' + fmt(v.taxable) + '</td></tr>' + (inter ? '<tr><td>IGST</td><td class="n">' + fmt(v.igst) + '</td></tr>' : '<tr><td>CGST</td><td class="n">' + fmt(v.cgst) + '</td></tr><tr><td>SGST</td><td class="n">' + fmt(v.sgst) + '</td></tr>') + (v.roundOff ? '<tr><td>Round off</td><td class="n">' + fmt(v.roundOff) + '</td></tr>' : '') + '<tr class="g"><td>Grand total</td><td class="n">₹ ' + fmt(v.total) + '</td></tr></tbody></table>';
    const sum = '<div class="sum"><div><div class="wd"><small>Amount in words</small><b>' + esc(E.numToWords(v.total)) + '</b></div><table class="hsn"><thead><tr><th>HSN/SAC</th><th class="n">Taxable</th><th class="n">Rate</th>' + (inter ? '<th class="n">IGST</th>' : '<th class="n">CGST</th><th class="n">SGST</th>') + '<th class="n">Total tax</th></tr></thead><tbody>' + hrows + '</tbody></table>' + (ws ? '<table class="hsn wsum"><thead><tr><th colspan="2">Quantity and scheme summary</th></tr></thead><tbody><tr><td>Cartons</td><td class="n">' + wt.wsCtn + '</td></tr><tr><td>Loose pieces</td><td class="n">' + wt.wsLoose + '</td></tr><tr><td>Total pieces billed</td><td class="n">' + wt.wsPcs + '</td></tr><tr><td>Free pieces (scheme)</td><td class="n">' + wt.wsFree + '</td></tr><tr><td>Trade discount</td><td class="n">₹ ' + fmt(wt.wsTd) + '</td></tr><tr><td>Scheme discount</td><td class="n">₹ ' + fmt(wt.wsScheme) + '</td></tr><tr><td>Free goods value</td><td class="n">₹ ' + fmt(wt.wsFreeVal) + '</td></tr><tr><td><b>Total scheme benefit</b></td><td class="n"><b>₹ ' + fmt(wt.wsBenefit) + '</b></td></tr></tbody></table>' : '') + '</div><div>' + tot + '</div></div>';
    const bank = (v.type === 'sale' || qt) && (c.bankName || c.bankAcc || c.upi) ? '<h4>Bank details</h4><p>' + [c.bankName, c.branch, c.bankAcc && 'A/c no: ' + c.bankAcc, c.ifsc && 'IFSC: ' + c.ifsc, c.upi && 'UPI: ' + c.upi].filter(Boolean).map(esc).join('<br>') + '</p>' : '';
    const terms = (v.type === 'sale' || qt) && (qt ? (v.terms || c.terms) : c.terms) ? '<h4>Terms &amp; conditions</h4><p>' + esc(qt ? (v.terms || c.terms) : c.terms).replace(/\n/g, '<br>') + '</p>' : '';
    const poTerms = po ? '<h4>Terms &amp; conditions</h4><p>' + esc(v.terms || 'Please quote the PO number on your invoice and delivery challan.').replace(/\n/g, '<br>') + (v.narration ? '</p><h4>Notes</h4><p>' + esc(v.narration).replace(/\n/g, '<br>') : '') + '</p>' : '';
    const foot = po ? '<div class="foot"><div>' + poTerms + '</div><div class="sign"><span>For <b>' + esc(c.legalName || c.name) + '</b></span><span class="ln">' + esc(c.signatory || 'Authorised signatory') + '</span></div></div><div class="decl">Please deliver the goods as per the quantities and rates above. Rates are subject to the GST shown; this order is not a tax invoice.</div>' : sale ? '<div class="foot"><div>' + bank + terms + '</div><div class="sign"><span>For <b>' + esc(c.legalName || c.name) + '</b></span><span class="ln">' + esc(c.signatory || 'Authorised signatory') + '</span></div></div><div class="decl">' + (qt ? 'This quotation is not a tax invoice. Rates and taxes are as shown and are valid until the date above.' : 'We declare that this invoice shows the actual price of the goods / services described and that all particulars are true and correct.') + '</div>' : '';
    return '<div class="inv' + (ws ? ' ws' : '') + '">' + head + strip + parties + items + sum + foot + '<div class="cg">This is a computer generated ' + (po ? 'purchase order' : qt ? 'quotation' : isCN ? 'credit note' : isDN ? 'debit note' : 'invoice') + '</div></div>';
  }
  const INVT = ['sale', 'purchase', 'cnote', 'dnote'];
  A.invoiceHTML = invoiceHTML;
  A.forms.view = function (id) {
    const v = A.S.vouchers.find((x) => x.id === id); if (!v) return;
    const ent = E.postingsOf(v);
    const tdr = r2(ent.reduce((s, p) => s + p.dr, 0)), tcr = r2(ent.reduce((s, p) => s + p.cr, 0));
    const entries = '<details class="entries" ' + (INVT.includes(v.type) ? '' : 'open') + '><summary>Accounting entries</summary><table class="tbl compact"><thead><tr><th>Account</th><th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>' + ent.map((p) => '<tr><td>' + esc(E.nameOf(A.idx, p.acct)) + '</td><td class="n">' + (p.dr ? fmt(p.dr) : '') + '</td><td class="n">' + (p.cr ? fmt(p.cr) : '') + '</td></tr>').join('') + '</tbody><tfoot><tr class="grand"><td>Total</td><td class="n">' + fmt(tdr) + '</td><td class="n">' + fmt(tcr) + '</td></tr></tfoot></table></details>';
    let main;
    if (INVT.includes(v.type)) main = invoiceHTML(v);
    else {
      const kv = (k, val) => (val ? '<div class="kv"><dt>' + k + '</dt><dd>' + val + '</dd></div>' : '');
      const al = (v.alloc || []).filter((a) => a.amt > 0).map((a) => { const bv = A.S.vouchers.find((x) => x.id === a.ref); return esc(bv ? (bv.refNo && bv.type === 'purchase' ? bv.refNo : bv.no) : (a.ref.startsWith('open:') ? 'Opening balance' : '(deleted bill)')) + ' · ' + fmt(a.amt); }).join('<br>');
      main = '<dl class="kvs wide">' + kv('Voucher', '<b>' + esc(v.no) + '</b> ' + chip(E.TYPE_LABEL[v.type], 't-' + v.type)) + kv('Date', fdate(v.date)) + kv('Particulars', esc(A.voucherParticulars(v))) + kv(v.type === 'receipt' ? 'Deposited in' : v.type === 'payment' ? 'Paid from' : '', v.mode ? esc(E.nameOf(A.idx, v.mode)) : '') + kv('Amount', '<b>₹ ' + fmt(E.voucherAmount(v)) + '</b>') + kv('TDS', num(v.tds) ? fmt(v.tds) : '') + kv('GST', v.tax ? fmt(v.tax) : '') + kv('Reference', esc(v.refNo)) + kv('Matched bills', al) + kv('Narration', esc(v.narration)) + '</dl>';
    }
    const dl = INVT.includes(v.type) ? '<button type="button" class="btn" data-act="printInv" data-id="' + id + '">🖨 Print</button><button type="button" class="btn" data-act="pdfInv" data-id="' + id + '">⇩ Download PDF</button>' : '';
    A.openModal({ title: E.TYPE_LABEL[v.type] + ' · ' + v.no, size: INVT.includes(v.type) ? 'xl' : 'md', body: main + entries, foot: '<button type="button" class="btn left" data-act="vEdit2" data-id="' + id + '">Edit</button>' + dl + '<button type="button" class="btn pri" data-act="mClose">Close</button>' });
  };
  A.forms.viewPO = function (id) {
    const o = (A.S.pos || []).find((x) => x.id === id); if (!o) return;
    const pr = E.poProgress(A.S, o);
    const prog = '<details class="entries" open><summary>Delivery status · ' + pr.status + ' (' + pr.pct + '% received)</summary><table class="tbl compact"><thead><tr><th>Item</th><th class="n">Ordered</th><th class="n">Received</th><th class="n">Pending</th></tr></thead><tbody>'
      + pr.lines.map((l) => '<tr><td>' + esc(l.desc) + '</td><td class="n">' + l.ordered + '</td><td class="n">' + l.received + '</td><td class="n ' + (l.pending > 0 ? 'b' : '') + '">' + l.pending + '</td></tr>').join('') + '</tbody></table>'
      + (pr.bills.length ? '<p class="muted" style="margin:8px 0 0">Purchase bills against this order: ' + pr.bills.map((b) => '<button type="button" class="lnk" data-act="vView" data-id="' + b.id + '">' + esc(b.no) + (b.refNo ? ' (' + esc(b.refNo) + ')' : '') + '</button>').join(', ') + '</p>' : '<p class="muted" style="margin:8px 0 0">No purchase bill has been raised against this order yet.</p>') + '</details>';
    const st = o.state === 'cancelled' || o.state === 'closed' ? '<button type="button" class="btn" data-act="poState" data-s="open" data-id="' + id + '">Reopen</button>'
      : '<button type="button" class="btn" data-act="poState" data-s="closed" data-id="' + id + '" title="Stop waiting for the remaining items">Close order</button><button type="button" class="btn" data-act="poState" data-s="cancelled" data-id="' + id + '">Cancel order</button>';
    A.openModal({ title: 'Purchase order · ' + o.no, size: 'xl', body: invoiceHTML(o) + prog,
      foot: '<button type="button" class="btn left" data-act="poEdit2" data-id="' + id + '">Edit</button>' + st + '<button type="button" class="btn" data-act="printInv" data-id="' + id + '">🖨 Print</button><button type="button" class="btn" data-act="pdfInv" data-id="' + id + '">⇩ Download PDF</button>' + (pr.live ? '<button type="button" class="btn pri" data-act="poRecv2" data-id="' + id + '">Receive goods → purchase bill</button>' : '<button type="button" class="btn pri" data-act="mClose">Close</button>') });
  };
  /** Opens a purchase bill pre-filled with whatever is still pending on the order. */
  A.receivePO = function (id) {
    const o = (A.S.pos || []).find((x) => x.id === id); if (!o) return;
    const pr = E.poProgress(A.S, o);
    const lines = o.lines.map((l, i) => ({ l, pend: pr.lines[i].pending })).filter((x) => x.pend > 0).map((x) => ({ desc: x.l.desc, hsn: x.l.hsn || '', qty: x.pend, unit: x.l.unit || 'Nos', rate: x.l.rate, disc: x.l.disc || 0, gst: x.l.gst }));
    if (!lines.length) { A.toast('All goods on this order have been received.'); return; }
    A.newVoucher('purchase', { partyId: o.partyId, lines, poId: o.id, narration: 'Against ' + o.no, taxMode: o.taxMode });
  };
  A.invoiceFile = function (id) {
    const v = docById(id); if (!v) return;
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(docLabel(v) + v.no) + '</title><style>' + INV_CSS + '@media print{body{padding:0}}</style></head><body>' + invoiceHTML(v) + '</body></html>';
    A.deliver(docFile(v) + v.no.replace(/[^A-Za-z0-9-]+/g, '-') + '.html', html);
  };


  A.printInvoice = function (id) {
    const v = docById(id); if (!v) return;
    const fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:718px;height:1100px;border:0';
    document.body.appendChild(fr);
    const d = fr.contentWindow.document; d.open(); d.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(docLabel(v) + v.no) + '</title><style>' + INV_CSS + '@page{size:A4;margin:10mm}body{padding:0}@media print{body{padding:0}}</style></head><body>' + invoiceHTML(v) + '</body></html>'); d.close();
    setTimeout(() => {
      try {
        // shrink the invoice until it fits one A4 page (277 mm usable height)
        const inv = d.querySelector('.inv'), avail = 1024; let z = 1; inv.style.zoom = 1;
        while (inv.getBoundingClientRect().height > avail && z > 0.45) { z = Math.round((z - 0.03) * 100) / 100; inv.style.zoom = z; }
        fr.contentWindow.focus(); fr.contentWindow.print();
      } catch (e) { A.toast('Printing is not available here. Use Download PDF.', 'bad'); }
      setTimeout(() => fr.remove(), 60000);
    }, 300);
  };
  A.invoicePDF = async function (id) {
    const v = docById(id); if (!v) return;
    try { await A.loadScript('lib/jspdf.umd.min.js'); await A.loadScript('lib/jspdf.plugin.autotable.min.js'); } catch (e) { A.toast('The PDF tool could not load. Use Print and choose Save as PDF.', 'bad'); return; }
    const S = A.S, c = S.company, t = S.tax, p = S.parties.find((x) => x.id === v.partyId) || { name: '(deleted party)' }, isCN = v.type === 'cnote', isDN = v.type === 'dnote', qt = v.type === 'quote', sale = v.type === 'sale' || isCN || qt, po = v.type === 'po', inter = !!v.interstate, incl = v.taxMode === 'incl';
    const ACC = [15, 76, 92], SOFT = [227, 237, 239], LINE = [201, 211, 214], hasDisc = v.lines.some((l) => num(l.disc));
    const ws = v.trade === 'Wholesale' && (v.type === 'sale' || v.type === 'purchase');
    const wt = ws ? E.wsTotals({ lines: v.lines, td: v.lines.reduce((a, l) => a + num(l.tdAmt), 0), scheme: v.lines.reduce((a, l) => a + num(l.schemeAmt), 0) }) : null;
    const R = (n) => 'Rs. ' + fmt(n), half = (g) => num(g) / 2;
    const pos = sale ? p : c, posTxt = [pos.state, pos.stateCode && '(' + pos.stateCode + ')'].filter(Boolean).join(' ') || '-';
    const W = 210, M = 12;
    const who = (isCo) => { const a = isCo ? c : p, gst = isCo ? t.gstin : p.gstin, pan = isCo ? t.pan : p.pan;
      return [{ b: 1, s: isCo ? (c.legalName || c.name) : p.name }, a.address, [a.city, a.state, a.pin].filter(Boolean).join(', '), a.stateCode && 'State code: ' + a.stateCode, a.phone && 'Phone: ' + a.phone, isCo && c.email, gst ? 'GSTIN: ' + gst : isCo ? '' : 'GSTIN: Unregistered', pan && 'PAN: ' + pan].filter(Boolean).map((l) => (typeof l === 'string' ? { s: l } : l)); };

    /** Draw the whole invoice at scale k (1 = normal, smaller = tighter so more items fit on one page). */
    const build = (k, extra) => {
      const f = (n) => n * k; extra = extra || 0;
      const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }); let y = 0;
      const txt = (s, x, yy, o) => doc.text(String(s), x, yy, o);
      const need = (h) => { if (y + h > 282) { doc.addPage(); y = 14; } };
      // top bar + header
      doc.setFillColor(...ACC); doc.rect(0, 0, W, 3.2, 'F'); y = f(12);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(f(16)); doc.setTextColor(...ACC); txt(c.legalName || c.name, M, y + f(2));
      doc.setFont('helvetica', 'normal'); doc.setFontSize(f(8.5)); doc.setTextColor(70);
      const info = [[c.address, [c.city, c.state, c.pin].filter(Boolean).join(', ')].filter(Boolean).join(', '), [c.phone && 'Phone: ' + c.phone, c.email, c.website].filter(Boolean).join('   |   '), [t.gstin && 'GSTIN: ' + t.gstin, t.pan && 'PAN: ' + t.pan].filter(Boolean).join('   |   ')].filter(Boolean);
      let iy = y + f(7); info.forEach((l) => doc.splitTextToSize(l, 120).forEach((x) => { txt(x, M, iy); iy += f(4); }));
      doc.setFillColor(...ACC); doc.roundedRect(W - M - 54, y - f(3), 54, f(14), 1.2, 1.2, 'F');
      doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(f(13)); txt(po ? 'PURCHASE ORDER' : qt ? 'QUOTATION' : isCN ? 'CREDIT NOTE' : isDN ? 'DEBIT NOTE' : sale ? 'TAX INVOICE' : 'PURCHASE BILL', W - M - 27, y + f(3.6), { align: 'center' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(f(6.5)); txt(po ? 'ORDER TO SUPPLIER' : qt ? 'NOT A TAX INVOICE' : isCN ? 'ISSUED TO CUSTOMER' : isDN ? 'ISSUED TO SUPPLIER' : sale ? 'ORIGINAL FOR RECIPIENT' : 'SUPPLIER BILL RECORD', W - M - 27, y + f(8), { align: 'center' }); doc.setTextColor(0);
      y = Math.max(iy, y + f(14)) + f(2);
      // info strip
      const cells = qt ? [['QUOTATION NO', v.no], ['DATE', fdate(v.date)], ['VALID UNTIL', v.expected ? fdate(v.expected) : '-'], ['PLACE OF SUPPLY', posTxt]] : po ? [['PO NO', v.no], ['DATE', fdate(v.date)], ['EXPECTED DELIVERY', v.expected ? fdate(v.expected) : '-'], ['SUPPLIER REF', v.refNo || '-']] : isCN ? [['CREDIT NOTE NO', v.no], ['DATE', fdate(v.date)], ['AGAINST INVOICE / REASON', v.refNo || '-'], ['PLACE OF SUPPLY', posTxt]] : isDN ? [['DEBIT NOTE NO', v.no], ['DATE', fdate(v.date)], ['AGAINST BILL / REASON', v.refNo || '-'], ['GOODS RETURNED', v.stockEffect === false ? 'No' : 'Yes']] : sale ? [['INVOICE NO', v.no], ['DATE', fdate(v.date)], ['DUE DATE', v.dueDate ? fdate(v.dueDate) : '-'], ['PLACE OF SUPPLY', posTxt]] : [['SUPPLIER INVOICE', v.refNo || '-'], ['DATE', fdate(v.date)], ['DUE DATE', v.dueDate ? fdate(v.dueDate) : '-'], ['OUR REF', v.no]];
      const cw = (W - 2 * M) / 4, sh = f(11); doc.setFillColor(241, 246, 247); doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.rect(M, y, W - 2 * M, sh, 'FD');
      cells.forEach((q, i) => { const x = M + i * cw; if (i) doc.line(x, y, x, y + sh); doc.setFont('helvetica', 'normal'); doc.setFontSize(f(6.5)); doc.setTextColor(100); txt(q[0], x + 2.5, y + f(4)); doc.setFont('helvetica', 'bold'); doc.setFontSize(f(9)); doc.setTextColor(0); txt(doc.splitTextToSize(String(q[1]), cw - 5)[0], x + 2.5, y + f(8.6)); });
      y += sh + f(4);
      // parties
      const bw = (W - 2 * M - 4) / 2, lh = f(4.2);
      const supply = ['Supply type: ' + (inter ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)')].concat(sale ? ['Reverse charge: No'] : ['Place of supply: ' + posTxt]).concat(sale && !isCN && v.refNo ? ['Customer PO / ref: ' + v.refNo] : []).concat(v.narration ? [v.narration] : []).map((s) => ({ s }));
      const mk = (x, head, lines, bwid) => { bwid = bwid || bw; doc.setFontSize(f(9)); const w = []; lines.forEach((l) => doc.splitTextToSize(String(l.s), bwid - 6).forEach((s) => w.push({ s, b: l.b }))); return { x, head, w, bw: bwid, h: f(8) + w.length * lh + f(2) }; };
      const pa = po ? poAddr(v, c, t) : null, b3 = (W - 2 * M - 8) / 3;
      const boxes = po ? [mk(M, 'Supplier', who(false), b3), mk(M + b3 + 4, 'Bill to', pa.bill, b3), mk(M + 2 * (b3 + 4), 'Ship to (deliver goods here)', pa.ship, b3)]
        : [mk(M, sale ? 'Bill to' : 'Supplier', who(false)), mk(M + bw + 4, sale ? 'Supply details' : 'Billed to (us)', sale ? supply : who(true).concat(supply.slice(0, 1)))];
      const bh = Math.max(...boxes.map((b) => b.h)); need(bh);
      boxes.forEach((bx) => { doc.setDrawColor(...LINE); doc.rect(bx.x, y, bx.bw, bh); doc.setFillColor(...SOFT); doc.rect(bx.x, y, bx.bw, f(5.6), 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(f(7)); doc.setTextColor(...ACC); txt(bx.head.toUpperCase(), bx.x + 3, y + f(3.9)); doc.setTextColor(0); doc.setFontSize(f(9));
        bx.w.forEach((l, i) => { doc.setFont('helvetica', l.b ? 'bold' : 'normal'); txt(l.s, bx.x + 3, y + f(10.4) + i * lh); }); });
      y += bh + f(5);
      // items (tax rate is shown under the amount only while there is room; the HSN summary always carries the rates)
      const twoLine = k >= 0.85;
      const colHead = (ws ? ['#', 'Description', 'HSN/SAC', 'Qty (ctn + pcs)', 'Free', 'MRP', 'Rate/pc' + (incl ? ' (incl.)' : ''), 'Trade %', 'Scheme', 'Disc'] : ['#', 'Description', 'HSN/SAC', 'Qty', 'Rate' + (incl ? ' (incl.)' : '')].concat(hasDisc ? ['Disc'] : [])).concat(['Taxable'], inter ? ['IGST'] : ['CGST', 'SGST'], ['Total']);
      const tx = (amt, g) => (twoLine ? fmt(amt) + '\n' + g + '%' : fmt(amt));
      const body = v.lines.map((l, i) => (ws ? [i + 1, l.desc, l.hsn || '', E.packText(l) + '\n(' + num(l.qty) + ' pcs' + (num(l.per) ? ', ' + num(l.per) + '/ctn' : '') + ')', num(l.free) || '', num(l.mrp) ? fmt(l.mrp) : '', fmt(l.rate), num(l.disc) ? num(l.disc) + '%' : '', [num(l.disc2) ? num(l.disc2) + '%' : '', num(l.schAmt) ? 'Rs.' + fmt(l.schAmt) : ''].filter(Boolean).join(' + '), num(l.discAmt) ? fmt(l.discAmt) : ''] : [i + 1, l.desc, l.hsn || '', num(l.qty) + ' ' + (l.unit || ''), fmt(l.rate)].concat(hasDisc ? [num(l.disc) ? num(l.disc) + '%' : ''] : [])).concat([fmt(l.amount)], inter ? [tx(l.igst, num(l.gst))] : [tx(l.cgst, half(l.gst)), tx(l.sgst, half(l.gst))], [fmt(r2(l.amount + l.cgst + l.sgst + l.igst))]));
      const cs = { 0: { cellWidth: ws ? 6 : 7 }, 2: { cellWidth: ws ? 14 : 17 } }; const WSW = { 'Qty (ctn + pcs)': 20, Free: 9, MRP: 12, 'Trade %': 10, Scheme: 14, Disc: 12, Taxable: 16, CGST: 13, SGST: 13, IGST: 15, Total: 17 }; for (let i = 3; i < colHead.length; i++) { cs[i] = { halign: 'right', cellWidth: ws ? (WSW[colHead[i]] || 14) : colHead[i] === 'Disc' ? 11 : colHead[i] === 'Total' ? 22 : colHead[i] === 'Qty' ? 17 : 20 }; }
      doc.autoTable({ startY: y, margin: { left: M, right: M, top: 14 }, rowPageBreak: 'avoid', theme: 'grid', styles: { fontSize: f(ws ? 7 : 8.3), cellPadding: f(ws ? 1.1 : 1.5), lineColor: LINE, lineWidth: 0.2, textColor: 20 }, headStyles: { fillColor: ACC, textColor: 255, fontStyle: 'bold', lineColor: ACC }, alternateRowStyles: { fillColor: [248, 250, 251] },
        head: [colHead], body, columnStyles: cs, didParseCell: (d) => { if (d.section === 'head' && d.column.index >= 3) d.cell.styles.halign = 'right'; if (d.section === 'body' && d.column.index === colHead.length - 1) d.cell.styles.fontStyle = 'bold'; } });
      y = doc.lastAutoTable.finalY;
      if (extra > 1 && doc.getNumberOfPages() === 1) {
        // empty part of the items box, so the totals and signature sit at the bottom of the A4 page
        const cols = doc.lastAutoTable.columns; let x = M; doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.rect(M, y, W - 2 * M, extra);
        cols.forEach((q, i) => { x += q.width; if (i < cols.length - 1) doc.line(x, y, x, y + extra); });
        y += extra;
      }
      y += f(5);
      // words + HSN summary (left), totals (right)
      const hs = new Map(); v.lines.forEach((l) => { const q = (l.hsn || '-') + '|' + num(l.gst), e = hs.get(q) || { h: l.hsn || '-', g: num(l.gst), t: 0, c: 0, s: 0, i: 0 }; e.t += l.amount; e.c += l.cgst; e.s += l.sgst; e.i += l.igst; hs.set(q, e); });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(f(8.8)); const words = doc.splitTextToSize(E.numToWords(v.total).replace(/₹/g, 'Rs.'), 94); const wh = f(7) + words.length * lh;
      need(wh + f(14) + hs.size * f(6) + f(12) + (ws ? f(48) : 0)); const y0 = y;
      doc.setDrawColor(150, 170, 176); doc.setLineDashPattern([1, 1], 0); doc.setFillColor(251, 253, 253); doc.roundedRect(M, y0, 100, wh, 1, 1, 'FD'); doc.setLineDashPattern([], 0);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(f(6.5)); doc.setTextColor(100); txt('AMOUNT IN WORDS', M + 2.5, y0 + f(3.6)); doc.setFont('helvetica', 'bold'); doc.setFontSize(f(8.8)); doc.setTextColor(0); words.forEach((l, i) => txt(l, M + 2.5, y0 + f(8) + i * lh));
      doc.autoTable({ startY: y0 + wh + f(3), margin: { left: M }, tableWidth: 100, theme: 'grid', styles: { fontSize: f(7.8), cellPadding: f(1.2), lineColor: LINE, lineWidth: 0.2, textColor: 20 }, headStyles: { fillColor: SOFT, textColor: ACC, fontStyle: 'bold' },
        head: [['HSN/SAC', 'Taxable', 'Rate'].concat(inter ? ['IGST'] : ['CGST', 'SGST'], ['Total tax'])], body: [...hs.values()].map((e) => [e.h, fmt(e.t), e.g + '%'].concat(inter ? [fmt(e.i)] : [fmt(e.c), fmt(e.s)], [fmt(r2(e.c + e.s + e.i))])),
        columnStyles: inter ? { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } } : { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
        didParseCell: (d) => { if (d.section === 'head' && d.column.index >= 1) d.cell.styles.halign = 'right'; } });
      let yl = doc.lastAutoTable.finalY;
      if (ws) {
        doc.autoTable({ startY: yl + f(3), margin: { left: M }, tableWidth: 100, theme: 'grid', styles: { fontSize: f(7.8), cellPadding: f(1), lineColor: LINE, lineWidth: 0.2, textColor: 20 }, headStyles: { fillColor: ACC, textColor: 255, fontStyle: 'bold' },
          head: [['Quantity and scheme summary', '']], columnStyles: { 1: { halign: 'right' } },
          body: [['Cartons', wt.wsCtn], ['Loose pieces', wt.wsLoose], ['Total pieces billed', wt.wsPcs], ['Free pieces (scheme)', wt.wsFree], ['Trade discount', R(wt.wsTd)], ['Scheme discount', R(wt.wsScheme)], ['Free goods value', R(wt.wsFreeVal)], ['Total scheme benefit', R(wt.wsBenefit)]],
          didParseCell: (d) => { if (d.section === 'body' && d.row.index === 7) d.cell.styles.fontStyle = 'bold'; } });
        yl = doc.lastAutoTable.finalY;
      }
      const tot = (ws ? [['Gross value', fmt(v.gross)], ['Trade discount', '- ' + fmt(wt.wsTd)], ['Scheme discount', '- ' + fmt(wt.wsScheme)]] : []).concat([['Taxable value', fmt(v.taxable)]]).concat(inter ? [['IGST', fmt(v.igst)]] : [['CGST', fmt(v.cgst)], ['SGST', fmt(v.sgst)]]).concat(v.roundOff ? [['Round off', fmt(v.roundOff)]] : []).concat([['Grand total', R(v.total)]]);
      doc.autoTable({ startY: y0, margin: { left: 118, right: M }, theme: 'plain', styles: { fontSize: f(9), cellPadding: { top: f(1.6), bottom: f(1.6), left: 2, right: 2 }, textColor: 0, lineColor: [225, 232, 234], lineWidth: { bottom: 0.2 } }, body: tot, columnStyles: { 1: { halign: 'right' } },
        didParseCell: (d) => { if (d.row.index === tot.length - 1) { d.cell.styles.fillColor = ACC; d.cell.styles.textColor = 255; d.cell.styles.fontStyle = 'bold'; d.cell.styles.fontSize = f(11); } } });
      y = Math.max(yl, doc.lastAutoTable.finalY) + f(6);
      if (sale || po) {
        const bank = po || isCN ? [] : (c.bankName || c.bankAcc || c.upi) ? [{ h: 'BANK DETAILS' }].concat([c.bankName, c.branch, c.bankAcc && 'A/c no: ' + c.bankAcc, c.ifsc && 'IFSC: ' + c.ifsc, c.upi && 'UPI: ' + c.upi].filter(Boolean).map((s) => ({ s }))) : [];
        doc.setFontSize(f(8.5)); const termsSrc = qt ? (v.terms || c.terms || '') : po ? (v.terms || 'Please quote the PO number on your invoice and delivery challan.') + (v.narration ? '\nNotes: ' + v.narration : '') : c.terms;
        const terms = termsSrc ? [{ h: 'TERMS & CONDITIONS' }].concat(String(termsSrc).split('\n').reduce((a, ln) => a.concat(doc.splitTextToSize(ln, 108)), []).map((s) => ({ s }))) : [];
        const left = bank.concat(bank.length && terms.length ? [{ s: '' }] : [], terms), fh = Math.max(left.length * lh, f(32)); need(fh + f(10));
        left.forEach((l, i) => { if (l.h) { doc.setFont('helvetica', 'bold'); doc.setFontSize(f(7)); doc.setTextColor(...ACC); txt(l.h, M, y + i * lh); doc.setTextColor(0); } else { doc.setFont('helvetica', 'normal'); doc.setFontSize(f(8.5)); txt(l.s, M, y + i * lh); } });
        doc.setDrawColor(...LINE); doc.rect(W - M - 66, y - 3, 66, f(32)); doc.setFont('helvetica', 'normal'); doc.setFontSize(f(9)); doc.setTextColor(0);
        txt('For ' + (c.legalName || c.name), W - M - 3, y + f(2), { align: 'right' }); doc.setDrawColor(90); doc.line(W - M - 60, y + f(22), W - M - 3, y + f(22)); doc.setFontSize(f(8.5)); txt(c.signatory || 'Authorised signatory', W - M - 3, y + f(26), { align: 'right' });
        y += fh + 3; need(8); doc.setFontSize(f(7.5)); doc.setTextColor(90); doc.splitTextToSize(po ? 'Please deliver the goods as per the quantities and rates above. Rates are subject to the GST shown; this order is not a tax invoice.' : qt ? 'This quotation is not a tax invoice. Rates and taxes are as shown and are valid until the date above.' : 'We declare that this invoice shows the actual price of the goods / services described and that all particulars are true and correct.', W - 2 * M).forEach((l) => { txt(l, M, y); y += f(3.6); }); doc.setTextColor(0);
      }
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(130); doc.setFont('helvetica', 'normal'); txt('This is a computer generated ' + (po ? 'purchase order' : qt ? 'quotation' : isCN ? 'credit note' : isDN ? 'debit note' : 'invoice') + (pages > 1 ? '  |  Page ' + i + ' of ' + pages : ''), W / 2, 291, { align: 'center' }); }
      return { doc, end: y };
    };

    // shrink step by step until everything sits on one page; a very long invoice falls back to normal multi-page
    let doc = null;
    for (const k of [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.65, 0.6, 0.56, 0.52]) {
      const r = build(k);
      if (r.doc.getNumberOfPages() === 1) { doc = r.doc; for (let g = 283 - r.end; g > 2; g -= 4) { const q = build(k, g).doc; if (q.getNumberOfPages() === 1) { doc = q; break; } } break; }
    }
    if (!doc) doc = build(0.85).doc;
    A.deliver(docFile(v) + v.no.replace(/[^A-Za-z0-9-]+/g, '-') + '.pdf', doc.output('blob'));
  };

  // ---------- backup helpers ----------
  /** Downloads a backup file of the current books before anything destructive. */
  A.autoBackup = function (tag) {
    try {
      const S = Object.assign({}, A.S); delete S.demo;
      if (!(S.parties || []).length && !(S.vouchers || []).length) return;
      A.deliver('sahara-books-backup-before-' + tag + '-' + today() + '.json', JSON.stringify(S, null, 1));
    } catch (e) { console.warn('auto backup failed', e); }
  };
  const fresh = () => { const S = E.defaultState(today()); return S; };
  A.startFresh = function () {
    A.S = fresh(); A.ui.fy = E.fyStartYear(today());
    A.store.persistAll(); A.refresh(); location.hash = 'company'; A.toast('Your books are ready. Start with the company profile.');
  };
  async function importFile() {
    const inp = document.getElementById('importFile'); const file = inp && inp.files[0];
    if (!file) { A.toast('Choose a backup file first.', 'bad'); return; }
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { A.toast('That file is not valid JSON.', 'bad'); return; }
    if (!data || !Array.isArray(data.accounts) || !Array.isArray(data.parties) || !Array.isArray(data.vouchers) || !data.company) { A.toast('This does not look like a Sahara books backup.', 'bad'); return; }
    if (!(await A.confirm('Replace all current data with this backup? <br><b>' + data.parties.length + ' parties, ' + data.vouchers.length + ' vouchers.</b>', 'Replace data', true))) return;
    A.autoBackup('restore');
    const prevP = A.S.parties.map((p) => p.id), prevV = A.S.vouchers.map((v) => v.id), prevO = (A.S.pos || []).map((p) => p.id);
    const S = Object.assign(fresh(), data); if (!Array.isArray(S.pos)) S.pos = []; if (!S.recon || typeof S.recon !== 'object') S.recon = {}; if (!Array.isArray(S.assets)) S.assets = []; E.ensureAccounts(S); S.demo = false; delete S.migrate;
    A.S = S; A.ui.fy = E.fyStartYear(today());
    A.store.persistAll(); A.store.purge(prevP, prevV, prevO); A.refresh(); A.toast('Backup restored');
  }

  // ---------- global events ----------
  A.H.mClose = () => A.closeModal();
  A.H.copyTa = () => { const t = document.getElementById('copyTa'); t.select(); try { navigator.clipboard.writeText(t.value); A.toast('Copied'); } catch (e) { document.execCommand && document.execCommand('copy'); } };
  A.H.newV = (el) => A.newVoucher(el.dataset.t);
  A.H.newVParty = (el) => { const id = el.dataset.id, t = el.dataset.t; A.newVoucher(t, t === 'sale' || t === 'purchase' ? { partyId: id } : { counter: 'p:' + id }); };
  A.H.vView = (el) => A.forms.view(el.dataset.id);
  A.H.vEdit = (el) => A.editVoucher(el.dataset.id);
  A.H.newPO = () => A.newPO();
  A.H.poView = (el) => A.forms.viewPO(el.dataset.id);
  A.H.poEdit = (el) => A.forms.invoice('po', el.dataset.id);
  A.H.poEdit2 = (el) => { A.closeModal(); A.forms.invoice('po', el.dataset.id); };
  A.H.poRecv = (el) => A.receivePO(el.dataset.id);
  A.H.poRecv2 = (el) => { A.closeModal(); A.receivePO(el.dataset.id); };
  A.H.poState = async (el) => {
    const o = (A.S.pos || []).find((x) => x.id === el.dataset.id); if (!o) return; const s = el.dataset.s;
    if (s === 'cancelled' && !(await A.confirm('Cancel purchase order <b>' + esc(o.no) + '</b>? Nothing is deleted; the status only changes to Cancelled.', 'Cancel order', true))) return;
    A.closeModal(); A.upsertPO(Object.assign({}, o, { state: s })); A.toast(o.no + (s === 'open' ? ' reopened' : s === 'closed' ? ' closed' : ' cancelled'));
  };
  A.H.poDel = async (el) => {
    const o = (A.S.pos || []).find((x) => x.id === el.dataset.id); if (!o) return;
    { const lk = E.lockPoProblem(A.S, o.id); if (lk) { A.toast(lk, 'bad'); return; } }
    if (await A.confirm('Delete purchase order <b>' + esc(o.no) + '</b> (₹ ' + fmt(o.total) + ')? Purchase bills made from it will stay; only the link is removed.', 'Delete', true)) { A.deletePO(o.id); A.toast('Deleted ' + o.no); }
  };
  A.H.vEdit2 = (el) => { A.closeModal(); A.editVoucher(el.dataset.id); };
  // ---------- close / reopen the books (admin only) ----------
  const lockLogAdd = (from, to) => { A.S.lockLog = (A.S.lockLog || []).concat([{ at: new Date().toISOString(), by: (A.cloud && A.cloud.email && A.cloud.email()) || 'this device', from: from || '', to: to || '' }]).slice(-50); };
  A.H.lockSet = async () => {
    if (A.role && A.role !== 'admin') { A.toast('Only an admin can close the books.', 'bad'); return; }
    const inp = document.getElementById('lockDate'), d = inp ? inp.value : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { A.toast('Pick the closing date.', 'bad'); return; }
    if (d < A.S.booksFrom) { A.toast('The closing date is before the date the books begin.', 'bad'); return; }
    if (d === A.S.lockedUpto) { A.toast('The books are already closed up to that date.'); return; }
    const prev = A.S.lockedUpto || '';
    const msg = prev && d < prev ? 'Reopen part of the period? The books will be closed only up to <b>' + fdate(d) + '</b> (now <b>' + fdate(prev) + '</b>). Entries after that date can be changed again.'
      : 'Close the books up to <b>' + fdate(d) + '</b>? No voucher dated on or before that day can be added, changed or deleted, even by an admin, until the books are reopened.';
    if (!(await A.confirm(msg, prev && d < prev ? 'Reopen part' : 'Close books', true))) return;
    A.S.lockedUpto = d; lockLogAdd(prev, d); A.saveMeta(); A.refresh(); A.toast('Books closed up to ' + fdate(d));
  };
  A.H.lockOpen = async () => {
    if (A.role && A.role !== 'admin') { A.toast('Only an admin can reopen the books.', 'bad'); return; }
    const prev = A.S.lockedUpto; if (!prev) return;
    if (!(await A.confirm('Reopen the books? Entries dated up to <b>' + fdate(prev) + '</b> can be added, changed and deleted again. The reopening is recorded.', 'Reopen books', true))) return;
    A.S.lockedUpto = ''; lockLogAdd(prev, ''); A.saveMeta(); A.refresh(); A.toast('Books reopened');
  };
  A.H.vDel = async (el) => {
    const v = A.S.vouchers.find((x) => x.id === el.dataset.id); if (!v) return;
    { const lk = E.lockDeleteProblem(A.S, v.id); if (lk) { A.toast(lk, 'bad'); return; } }
    if (await A.confirm('Delete <b>' + esc(E.TYPE_LABEL[v.type] + ' ' + v.no) + '</b> for ₹ ' + fmt(E.voucherAmount(v)) + '? Receipts or payments matched to it become advances.', 'Delete', true)) { A.deleteVoucher(v.id); A.toast('Deleted ' + v.no); }
  };
  A.H.vSettle = (el) => {
    const v = A.S.vouchers.find((x) => x.id === el.dataset.id); if (!v) return;
    const bo = A.billOut().get(v.id); const isSale = v.type === 'sale';
    A.forms.settle(isSale ? 'receipt' : 'payment', null, { counter: 'p:' + v.partyId, amount: bo ? bo.out : v.total, alloc: [{ ref: v.id, amt: bo ? bo.out : v.total }] });
  };
  A.H.dlInv = (el) => A.invoiceFile(el.dataset.id);
  A.H.printInv = (el) => A.printInvoice(el.dataset.id);
  A.H.pdfInv = (el) => A.invoicePDF(el.dataset.id);
  A.H.newParty = () => A.forms.party(null);
  A.H.editParty = (el) => A.forms.party(el.dataset.id);
  A.H.delParty = async (el) => {
    const p = A.S.parties.find((x) => x.id === el.dataset.id); if (!p) return;
    if (!(await A.confirm('Delete party <b>' + esc(p.name) + '</b>?', 'Delete', true))) return;
    A.S.parties = A.S.parties.filter((x) => x.id !== p.id); A.store.enqueue({ kind: 'party', id: p.id }); A.closeModal(); location.hash = 'parties'; A.refresh(); A.toast('Party deleted');
  };
  A.H.itemLedger = (el) => A.forms.itemLedger(el.dataset.id);
  A.H.newItem = () => A.forms.item(null);
  A.H.editItem = (el) => A.forms.item(el.dataset.id);
  A.H.delItem = async (el) => {
    const it = A.S.items.find((x) => x.id === el.dataset.id); if (!it) return;
    if (!(await A.confirm('Delete stock item <b>' + esc(it.name) + '</b>?', 'Delete', true))) return;
    A.S.items = A.S.items.filter((x) => x.id !== it.id); A.saveMeta(); A.closeModal(); A.refresh(); A.toast('Item deleted');
  };
  A.H.newAcct = () => A.forms.account(null);
  A.H.editAcct = (el) => A.forms.account(el.dataset.id);
  A.H.delAcct = async (el) => {
    const a = A.S.accounts.find((x) => x.id === el.dataset.id); if (!a) return;
    if (!(await A.confirm('Delete ledger <b>' + esc(a.name) + '</b>?', 'Delete', true))) return;
    A.S.accounts = A.S.accounts.filter((x) => x.id !== a.id); A.saveMeta(); A.closeModal(); A.refresh(); A.toast('Ledger deleted');
  };
  A.H.goLedger = (el) => { const id = el.dataset.id; A.ui.led.key = id.includes(':') ? id : 'p:' + id; A.ui.led.fy = null; A.go('ledger'); };
  A.H.partyT = (el) => { A.ui.partyT = el.dataset.t; A.render(); };
  A.H.dayType = (el) => { A.ui.dayType = el.dataset.t; A.render(); };
  // ---------- bank reconciliation handlers ----------
  const rcRec = () => { const rc = A.rc(); if (!A.S.recon) A.S.recon = {}; const r = A.S.recon[rc.acct] || (A.S.recon[rc.acct] = {}); if (!r.cleared) r.cleared = {}; return r; };
  const rcShown = () => { const rc = A.rc(), sm = E.reconSummary(A.S, rc.acct, rc.asOn); return sm.entries.filter((e) => rc.filter === 'all' || (rc.filter === 'pending' ? !e.done : e.done)); };
  A.H.rcTick = (el) => { const r = rcRec(); if (el.checked) r.cleared[el.dataset.k] = el.dataset.d; else delete r.cleared[el.dataset.k]; A.saveMeta(); A.render(); };
  A.H.rcAll = () => { const r = rcRec(); rcShown().forEach((e) => { if (!r.cleared[e.key]) r.cleared[e.key] = e.date; }); A.saveMeta(); A.render(); };
  A.H.rcNone = () => { const r = rcRec(); rcShown().forEach((e) => { delete r.cleared[e.key]; }); A.saveMeta(); A.render(); };
  A.H.rcBrs = () => { const rc = A.rc(); A.deliver('BRS_' + rc.acct + '_' + rc.asOn + '.csv', E.toCSV(A.brsCsv())); };
  A.H.rcImport = async () => { if (await demoStop()) return; const f = document.getElementById('rcFile'); if (f) { f.value = ''; f.click(); } };
  document.addEventListener('change', async (e) => {
    if (!e.target.matches || !e.target.matches('#rcFile') || !e.target.files[0]) return;
    const file = e.target.files[0], rc = A.rc(), text = await file.text(), res = E.parseStatement(text);
    if (res.error) { A.toast(res.error, 'bad'); return; }
    const sm = E.reconSummary(A.S, rc.acct, rc.asOn), m = E.matchStatement(sm.entries, res.rows, 7), r = rcRec();
    m.matched.forEach((x) => { r.cleared[x.key] = x.date; });
    const last = res.rows.filter((x) => x.bal !== null).sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
    if (last) { r.stmtBal = r2(last.bal); const dd = res.rows.map((x) => x.date).sort().pop(); if (dd >= E.fyRange(A.ui.fy).from && dd <= E.fyRange(A.ui.fy).to) rc.asOn = dd; }
    A.ui.stmt = { acct: rc.acct, name: file.name, total: res.rows.length, matched: m.matched.length, un: m.unmatched.map((i) => res.rows[i]) };
    A.saveMeta(); A.render(); A.toast(m.matched.length + ' of ' + res.rows.length + ' statement lines matched');
  });

  // ---------- fixed assets ----------
  A.forms.asset = function (id) {
    const S = A.S, old = id ? S.assets.find((x) => x.id === id) : null, fa = S.accounts.filter((a) => a.group === 'Fixed Assets');
    const f = old || { name: '', acct: fa[0] ? fa[0].id : '__new', purchaseDate: A.defaultDate(), cost: '', method: 'WDV', rate: 15, residual: 0, accDep: 0, disposedDate: '' };
    const ov = A.openModal({
      title: old ? 'Edit asset' : 'Add asset', size: 'md',
      body: '<form id="asForm" autocomplete="off"><div class="err" id="asErr" hidden></div><div class="grid g2">'
        + field('Asset name', '<input name="name" value="' + esc(f.name) + '" placeholder="e.g. Laptop, Delivery van">', 'w2')
        + field('Ledger where its cost is booked', '<select name="acct">' + opts(fa.map((a) => [a.id, a.name]).concat([['__new', '＋ New ledger (same name as asset)']]), f.acct) + '</select>')
        + field('Date put to use', '<input type="date" name="purchaseDate" value="' + f.purchaseDate + '">')
        + field('Cost ₹', '<input type="number" step="0.01" min="0" name="cost" value="' + (f.cost === '' ? '' : f.cost) + '">')
        + field('Method', '<select name="method">' + opts([['WDV', 'Written down value'], ['SLM', 'Straight line']], f.method) + '</select>')
        + field('Rate % a year', '<input type="number" step="0.01" min="0" max="100" name="rate" value="' + f.rate + '">')
        + field('Quick rate', '<select id="asQuick"><option value="">Pick a common rate…</option><option value="WDV|10">Furniture, fittings: 10% (IT Act WDV)</option><option value="WDV|15">Plant &amp; machinery, vehicles: 15%</option><option value="WDV|40">Computers, software: 40%</option><option value="WDV|10b">Buildings: 10%</option></select>')
        + field('Residual value ₹ (straight line)', '<input type="number" step="0.01" min="0" name="residual" value="' + (f.residual || 0) + '">')
        + field('Depreciation already provided before this year ₹', '<input type="number" step="0.01" min="0" name="accDep" value="' + (f.accDep || 0) + '">')
        + (old ? '' : field('Record the purchase now (optional)', '<select name="payFrom"><option value="">No — cost is already in the ledger</option><optgroup label="Paid from">' + S.accounts.filter((a) => a.group === 'Cash-in-Hand' || a.group === 'Bank Accounts').map((a) => '<option value="a:' + a.id + '">' + esc(a.name) + '</option>').join('') + '</optgroup><optgroup label="Owed to supplier">' + S.parties.filter((p) => p.type !== 'Customer').map((p) => '<option value="p:' + p.id + '">' + esc(p.name) + '</option>').join('') + '</optgroup></select>', 'w2'))
        + field('Sold / discarded on (optional)', '<input type="date" name="disposedDate" value="' + (f.disposedDate || '') + '">')
        + '</div><div class="note">For an older asset, enter its original cost and the depreciation already provided, so the book value carries on correctly.</div></form>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="asSave">Save asset</button>',
    });
    const form = ov.querySelector('#asForm'), g = (n) => form.elements[n];
    ov.querySelector('#asQuick').addEventListener('change', (e) => { const v = e.target.value; if (!v) return; g('method').value = 'WDV'; g('rate').value = parseFloat(v.split('|')[1]); });
    ov.querySelector('#asSave').addEventListener('click', () => {
      const err = [], name = g('name').value.trim(), cost = r2(num(g('cost').value)), pd = g('purchaseDate').value;
      if (!name) err.push('Enter the asset name.'); if (!(cost > 0)) err.push('Cost must be above zero.'); if (!pd) err.push('Enter the date put to use.');
      if (num(g('rate').value) <= 0 || num(g('rate').value) > 100) err.push('Rate must be between 0 and 100.');
      if (num(g('accDep').value) >= cost) err.push('Depreciation already provided must be less than the cost.');
      if (g('disposedDate').value && g('disposedDate').value < pd) err.push('Sold date is before the purchase date.');
      if (g('acct').value === '__new') { const c = E.ledgerClash(S, name); if (c) err.push('A ' + c.kind + ' named “' + c.name + '” already exists. Pick it in the ledger list instead of making a new one.'); }
      if (!old && g('payFrom') && g('payFrom').value) { const lk = E.lockProblem(S, { id: '', date: pd }); if (lk) err.push(lk); }
      const eb = ov.querySelector('#asErr'); if (err.length) { eb.hidden = false; eb.innerHTML = err.map(esc).join('<br>'); return; }
      let acct = g('acct').value;
      if (acct === '__new') { acct = 'x' + E.uid(); S.accounts.push({ id: acct, name, group: 'Fixed Assets', opening: 0, openingType: 'Dr' }); }
      const rec = Object.assign({}, old || {}, { id: old ? old.id : 'as' + E.uid(), name, acct, purchaseDate: pd, cost, method: g('method').value, rate: num(g('rate').value), residual: r2(num(g('residual').value)), accDep: r2(num(g('accDep').value)), disposedDate: g('disposedDate').value || '' });
      if (old) S.assets[S.assets.findIndex((x) => x.id === old.id)] = rec; else S.assets.push(rec);
      const pf = !old && g('payFrom') ? g('payFrom').value : '';
      if (pf) A.upsertVoucher({ id: 'v' + E.uid(), ts: Date.now(), type: 'journal', date: pd, no: E.nextNo(S, 'journal', pd), entries: [{ acct: 'a:' + acct, dr: cost, cr: 0 }, { acct: pf, dr: 0, cr: cost }], narration: 'Purchase of ' + name });
      A.saveMeta(); A.closeModal(); A.refresh(); A.toast(pf ? 'Asset saved and purchase booked' : 'Asset saved');
    });
  };
  A.H.assetAdd = async () => { if (await demoStop()) return; A.forms.asset(); };
  A.H.assetEdit = (el) => A.forms.asset(el.dataset.id);
  A.H.assetDel = async (el) => {
    const a = A.S.assets.find((x) => x.id === el.dataset.id); if (!a) return;
    const posted = A.S.vouchers.some((v) => v.type === 'journal' && v.dep && (v.dep.items || []).some((i) => i.assetId === a.id));
    if (!(await A.confirm('Delete asset <b>' + esc(a.name) + '</b> from the register?' + (posted ? '<br>Depreciation journals already posted for it stay in your books.' : ''), 'Delete', true))) return;
    A.S.assets = A.S.assets.filter((x) => x.id !== a.id); A.saveMeta(); A.refresh(); A.toast('Asset removed');
  };
  A.H.depPost = async () => {
    if (await demoStop()) return;
    const sy = A.ui.fy, reg = E.assetRegister(A.S, sy), due = reg.rows.filter((r) => r.dep > 0.004 && r.posted === 0 && r.asset.acct);
    if (!due.length) { A.toast(reg.total ? 'Depreciation for ' + fyTxtF() + ' is already posted.' : 'No depreciation is due for ' + fyTxtF() + '.'); return; }
    const date0 = E.fyRange(sy).to, total = r2(due.reduce((t, r) => t + r.dep, 0));
    const ov = A.openModal({
      title: 'Post depreciation · ' + fyTxtF(), size: 'md',
      body: '<div class="scroll"><table class="tbl compact"><thead><tr><th>Asset</th><th class="n">Depreciation</th></tr></thead><tbody>' + due.map((r) => '<tr><td>' + esc(r.asset.name) + '</td><td class="n">' + fmt(r.dep) + '</td></tr>').join('') + '<tr><td><b>Total</b></td><td class="n b">' + fmt(total) + '</td></tr></tbody></table></div>'
        + '<div class="grid g2" style="margin-top:12px">' + field('Journal date', '<input type="date" id="dpDate" value="' + date0 + '">') + '</div><div class="note">One journal is created: debit Depreciation ₹ ' + fmt(total) + ', credit the asset ledgers. Delete that journal if you want to recalculate.</div>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="dpGo">Post journal</button>',
    });
    ov.querySelector('#dpGo').addEventListener('click', () => {
      const d = ov.querySelector('#dpDate').value, r = E.fyRange(sy); if (!d || d < r.from || d > r.to) { A.toast('Pick a date inside ' + fyTxtF() + '.', 'bad'); return; }
      const v = E.buildDepreciationJournal(A.S, sy, d, E.nextNo(A.S, 'journal', d)); if (!v) { A.closeModal(); return; }
      const err = E.validateVoucher(A.S, v); if (err.length) { A.toast(err[0], 'bad'); return; }
      A.upsertVoucher(v); A.closeModal(); A.toast('Depreciation ₹ ' + fmt(total) + ' posted as ' + v.no);
    });
  };
  const fyTxtF = () => 'FY ' + E.fyLabel(A.ui.fy);
  A.H.taxTab = (el) => { A.ui.tax = el.dataset.t; A.render(); };
  A.H.gstrCsv = (el) => { const m = A.gstMonth(), t = el.dataset.t; A.deliver('Sahara_' + (t === 'gstr1' ? 'GSTR1' : 'GSTR3B') + '_' + m + '.csv', E.toCSV(t === 'gstr1' ? E.gstr1Rows(A.S, m) : E.gstr3bRows(A.S, m))); };
  A.H.gstrJson = () => { const m = A.gstMonth(); A.deliver('GSTR1_' + m.slice(5, 7) + m.slice(0, 4) + '.json', JSON.stringify(E.gstr1Json(A.S, m), null, 1)); };
  // ---------- Tally import handlers ----------
  A.tallyPreview = () => {
    const T = A.ui.tally, out = document.getElementById('tallyOut'); if (!T || !out) return;
    const clone = JSON.parse(JSON.stringify(A.S)), rep = window.Tally.apply(clone, T.D, { opening: T.open });
    T.clone = clone; T.rep = rep; out.innerHTML = A.tallyReport(T.D, rep, T.open);
  };
  A.H.tallyRead = async () => {
    const inp = document.getElementById('tallyFiles'), files = inp ? [...inp.files] : [], out = document.getElementById('tallyOut');
    if (!files.length) { A.toast('Choose the Tally XML files first.', 'bad'); return; }
    out.innerHTML = '<p class="muted">Reading ' + files.length + ' file(s). Large files can take a little while…</p>';
    await new Promise((r) => setTimeout(r, 40));
    try {
      const roots = []; for (const fl of files) roots.push(window.Tally.parseXML(window.Tally.decodeBuffer(await fl.arrayBuffer())));
      A.ui.tally = { D: window.Tally.extract(roots), open: true }; A.tallyPreview();
    } catch (e) { out.innerHTML = '<div class="err">These files could not be read. Export them from Tally Prime as XML (Data Interchange) and try again.</div>'; }
  };
  A.H.tallyToggleOpen = () => { if (!A.ui.tally) return; A.ui.tally.open = !A.ui.tally.open; A.tallyPreview(); };
  A.H.tallyGo = async () => {
    const T = A.ui.tally; if (!T || !T.clone) return;
    if (A.S.demo) { A.toast('Start your own books first.', 'bad'); return; }
    const r = T.rep; if (!(await A.confirm('Import <b>' + r.imported + ' vouchers</b>, ' + r.parties.added + ' new parties and ' + r.accounts.added + ' new ledgers into your books?', 'Import'))) return;
    A.S = T.clone; A.ui.tally = null; A.ui.fy = E.fyStartYear(A.S.vouchers.length ? A.S.vouchers.map((v) => v.date).sort().slice(-1)[0] : today());
    A.store.persistAll(); A.refresh(); location.hash = 'dashboard'; A.toast('Imported ' + r.imported + ' vouchers from Tally.');
  };

  // ----- server safe copy -----
  const histLabel = (r) => {
    const d = r.data || {};
    if (r.coll === 'meta') return 'Company setup / ledgers';
    if (r.coll === 'parties') return 'Party: ' + (d.name || r.id);
    if (/^vch_/.test(r.coll)) return (d.type ? d.type[0].toUpperCase() + d.type.slice(1) + ' ' : 'Voucher ') + (d.no || r.id) + (d.date ? ' · ' + d.date : '');
    return r.coll + ' / ' + r.id;
  };
  A.H.histLoad = async () => {
    const out = document.getElementById('histOut'); if (!out) return;
    out.innerHTML = '<p class="muted sm">Loading…</p>';
    try {
      const rows = await A.cloud.history(40);
      if (!rows.length) { out.innerHTML = '<p class="muted sm">No earlier copies yet (nothing has been changed or deleted).</p>'; return; }
      const esc = A.u.esc || ((x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
      out.innerHTML = '<div class="tblwrap"><table class="tbl"><thead><tr><th>When</th><th>By</th><th>What happened</th><th>Record</th><th></th></tr></thead><tbody>'
        + rows.map((r) => '<tr><td>' + esc(new Date(r.changed_at).toLocaleString('en-IN')) + '</td><td>' + esc(r.changed_by || '') + '</td><td>' + (r.op === 'DELETE' ? 'Deleted' : 'Changed (old copy)') + '</td><td>' + esc(histLabel(r)) + '</td><td><button type="button" class="btn sm" data-act="histRestore" data-hid="' + r.hid + '">Restore this copy</button></td></tr>').join('')
        + '</tbody></table></div>';
    } catch (e) { out.innerHTML = '<div class="err">' + (e && e.message || 'Could not load') + '</div>'; }
  };
  A.H.histRestore = async (el) => {
    if (!(await A.confirm('Restore this earlier copy? The current copy will also be kept safely in history.', 'Restore'))) return;
    try { await A.cloud.restoreVersion(el.dataset.hid); A.toast('Restored. Reloading the page…'); setTimeout(() => location.reload(), 900); }
    catch (e) { A.toast('Could not restore: ' + (e && e.message || ''), 'bad'); }
  };
  A.H.histRestoreAll = async () => {
    const sel = document.getElementById('histWin'); const w = sel ? sel.value : '';
    const since = w === 'all' ? '2000-01-01T00:00:00Z' : w ? new Date(Date.now() - Number(w) * 3600e3).toISOString() : null;
    if (!(await A.confirm('Bring back records deleted from the server (no longer in your books)? The company setup will also go back to how it was before the delete.', 'Restore deleted'))) return;
    try { const n = await A.cloud.restoreDeleted(since); A.toast(n ? n + ' records restored. Reloading the page…' : 'No deleted records found in this period.'); if (n) setTimeout(() => location.reload(), 1100); }
    catch (e) { A.toast('Could not restore: ' + (e && e.message || ''), 'bad'); }
  };

  A.H.csv = (el) => { const k = el.dataset.k; A.deliver('Sahara_' + k + '_FY' + E.fyLabel(A.ui.fy) + '.csv', E.toCSV(A.csvFor(k))); };
  A.H.exportJSON = () => { const S = Object.assign({}, A.S); delete S.demo; A.deliver('sahara-books-backup-' + today() + '.json', JSON.stringify(S, null, 1)); };
  A.H.importJSON = importFile;
  A.H.startFresh = async () => { if (await A.confirm('Remove the sample data and start with your own empty books?', 'Start my books')) A.startFresh(); };
  A.H.loadSample = async () => {
    if (A.S.vouchers.length || A.S.parties.length) { A.toast('Sample data can only load into empty books.', 'bad'); return; }
    A.S = E.sampleData(today()); A.S.demo = true; A.ui.fy = E.fyStartYear(today()); A.refresh(); A.toast('Sample data loaded. Nothing is saved until you start your own books.');
  };
  A.H.clearAll = async () => {
    if (!(await A.confirm('Erase <b>all</b> parties, vouchers and settings?<br>A backup file will download automatically, and an older copy will also stay safe on the server.', 'Erase everything', true))) return;
    A.autoBackup('erase');
    const pp = A.S.parties.map((p) => p.id), vv = A.S.vouchers.map((v) => v.id), oo = (A.S.pos || []).map((p) => p.id);
    A.S = fresh(); A.store.persistAll(); A.store.purge(pp, vv, oo); A.ui.fy = E.fyStartYear(today()); A.refresh(); A.toast('All data erased');
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const h = A.H[el.dataset.act]; if (h) { e.preventDefault(); if (A.readOnly && A.WRITE_ACTS && A.WRITE_ACTS.has(el.dataset.act)) { A.readOnlyNotice(); return; } if (A.isOperator && A.isOperator() && A.OP_BLOCK.has(el.dataset.act)) { A.opNotice(); return; } h(el, e); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && A.modals.length && !document.querySelector('.ov.ovtop')) A.closeModal(); });

  // filters (inputs outside modals)
  const refreshList = (t) => { if (t === 'item') { const ia = document.getElementById('itemArea'); if (ia) ia.innerHTML = A.itemArea(); return; } const a = document.getElementById('listArea'); if (!a) return; a.innerHTML = t === 'day' ? A.dayList() : t === 'party' ? A.partyList() : t === 'ledger' ? A.ledgerHTML() : A.listArea(t); };
  const onFilter = (e) => {
    const el = e.target.closest('[data-f]'); if (!el || el.closest('.ov')) return;
    const k = el.dataset.f, t = el.dataset.t, v = el.value;
    if (A.readOnly && (k === 'rcStmtBal' || k === 'rcDate' || k === 'closingStock')) { if (e.type === 'change') { A.readOnlyNotice(); A.render(); } return; }
    if (k === 'remQ' || k === 'remMin') return;
    if (k === 'itemQ') { A.ui.itemQ = v; A.ui.itemOpen = {}; refreshList('item'); }
    else if (k === 'partyQ') { A.ui.partyQ = v; refreshList('party'); }
    else if (k === 'ledKey') { A.ui.led.key = v; refreshList('ledger'); }
    else if (k === 'ledFrom') { A.ui.led.from = v; refreshList('ledger'); }
    else if (k === 'ledTo') { A.ui.led.to = v; refreshList('ledger'); }
    else if (k === 'gstMonth') { A.ui.gstMonth = v; const tb = document.getElementById('taxBody'); if (tb) tb.innerHTML = A.taxBody(); }
    else if (k === 'rcAcct') { A.ui.rc.acct = v; A.render(); }
    else if (k === 'rcAsOn') { if (e.type === 'change' && v) { A.ui.rc.asOn = v; A.render(); } }
    else if (k === 'rcFilter') { A.ui.rc.filter = v; A.render(); }
    else if (k === 'rcStmtBal') { if (e.type !== 'change') return; const r = rcRec(); if (v === '') delete r.stmtBal; else r.stmtBal = r2(num(v)); A.saveMeta(); A.render(); }
    else if (k === 'rcDate') { if (e.type !== 'change' || !v) return; rcRec().cleared[el.dataset.k] = v; A.saveMeta(); A.render(); }
    else if (k === 'closingStock') { if (e.type !== 'change') return; if (v === '') delete A.S.stock.closing[A.ui.fy]; else A.S.stock.closing[A.ui.fy] = r2(num(v)); A.saveMeta(); A.refresh(); }
    else if (t) { (A.ui.flt[t] || (A.ui.flt[t] = {}))[k] = v; refreshList(t); }
  };
  document.addEventListener('input', (e) => { if (e.target.matches('input[type=search], input[type=text]')) onFilter(e); });
  document.addEventListener('change', (e) => { if (e.target.matches('[data-f]')) onFilter(e); });

  // company + tax forms
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.id === 'coForm') {
      e.preventDefault();
      const d = read(f), c = A.S.company;
      if (!d.name.trim()) { A.toast('Enter the business name.', 'bad'); return; }
      ['name', 'legalName', 'constitution', 'phone', 'email', 'website', 'address', 'city', 'pin', 'bankName', 'branch', 'bankAcc', 'ifsc', 'upi', 'invPrefix', 'signatory', 'terms', 'poBillTo', 'poShipTo'].forEach((k) => { c[k] = (d[k] || '').trim(); });
      c.ifsc = c.ifsc.toUpperCase(); c.stateCode = d.stateCode; c.state = E.stateName(d.stateCode);
      if (d.booksFrom && d.booksFrom !== A.S.booksFrom) { A.S.booksFrom = d.booksFrom; A.ui.fy = Math.max(E.fyStartYear(d.booksFrom), A.ui.fy); }
      A.S.stock.opening = r2(num(d.openingStock));
      A.saveMeta(); A.refresh(); A.toast('Company profile saved');
    } else if (f.id === 'taxForm') {
      e.preventDefault();
      const d = read(f), t = A.S.tax; d.gstin = d.gstin.trim().toUpperCase(); d.pan = d.pan.trim().toUpperCase(); d.tan = d.tan.trim().toUpperCase();
      if (d.gstin && !E.GSTIN_RE.test(d.gstin)) { A.toast('GSTIN format is not valid.', 'bad'); return; }
      if (d.pan && !E.PAN_RE.test(d.pan)) { A.toast('PAN format is not valid.', 'bad'); return; }
      if (d.gstin && !d.pan) d.pan = d.gstin.slice(2, 12);
      if (d.gstin && !A.S.company.stateCode) { A.S.company.stateCode = d.gstin.slice(0, 2); A.S.company.state = E.stateName(d.gstin.slice(0, 2)); }
      Object.assign(t, { gstin: d.gstin, pan: d.pan, tan: d.tan, regType: d.regType, filing: d.filing, regDate: d.regDate, defaultGst: num(d.defaultGst) });
      A.saveMeta(); A.refresh();
      const warn = d.gstin && d.gstin.slice(0, 2) !== A.S.company.stateCode;
      A.toast(warn ? 'Saved. Note: GSTIN state code differs from the company state.' : 'Tax details saved', warn ? 'bad' : '');
    }
  });

  document.getElementById('fySel').addEventListener('change', (e) => { A.ui.fy = +e.target.value; A.refresh(); });
  document.getElementById('menuBtn').addEventListener('click', () => document.getElementById('side').classList.toggle('open'));
  document.getElementById('newMenuBtn').addEventListener('click', (e) => { e.stopPropagation(); document.getElementById('newMenu').classList.toggle('open'); });
  document.addEventListener('click', (e) => { const m = document.getElementById('newMenu'); if (m && !e.target.closest('#newMenu') && !e.target.closest('#newMenuBtn')) m.classList.remove('open'); if (e.target.closest('#newMenu [data-act]')) m.classList.remove('open'); });

  // ---------- boot ----------
  (async function boot() {
    if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    A.buildNav(); A.setStatus();
    document.getElementById('view').innerHTML = '<div class="empty">Opening your books…</div>';
    let S = null;
    try { S = await A.store.load(); } catch (e) { console.warn(e); }
    if (S) {
      const base = E.defaultState(today());
      S = Object.assign(base, S);
      if (!S.accounts || !S.accounts.length) S.accounts = E.defaultAccounts();
      if (!S.stock) S.stock = { opening: 0, closing: {} };
      if (!Array.isArray(S.items)) S.items = [];
      if (!S.recon || typeof S.recon !== 'object') S.recon = {}; if (!Array.isArray(S.assets)) S.assets = [];
      if (!Array.isArray(S.pos)) S.pos = []; const acctAdded = E.ensureAccounts(S);
      A.S = S; if (acctAdded && !S.demo) A.saveMeta();
      if (!S.items.length && S.vouchers.some((v) => v.type === 'sale' || v.type === 'purchase')) { if (E.syncAll(S)) A.saveMeta(); }
      if (S.migrate) { delete S.migrate; A.store.persistAll(); if (A.store.reconcile) { A.store.purge(A.store.reconcile.p, A.store.reconcile.v, A.store.reconcile.o); A.store.reconcile = null; } }
    } else if (A.store.kind === 'server' && A.store.mode === 'cloud') {
      A.S = fresh(); A.store.persistAll();
    } else { A.S = E.sampleData(today()); A.S.demo = true; }
    if (A.initRole) { try { await A.initRole(); } catch (e) { /* roles are best effort here; the database still enforces them */ } }
    A.ui.fy = E.fyStartYear(today());
    if (A.fyList().indexOf(A.ui.fy) < 0) A.ui.fy = A.fyList()[A.fyList().length - 1];
    A.refresh();
    window.__booted = true;
  })();
})();
