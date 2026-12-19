/* Sahara & Associates — accounting engine (pure logic, no DOM). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const pad = (n, l) => String(n).padStart(l, '0');

  const STATES = [['01', 'Jammu & Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'], ['26', 'Dadra & Nagar Haveli and Daman & Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'], ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman & Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory']];
  const stateName = (code) => { const s = STATES.find((x) => x[0] === code); return s ? s[1] : ''; };

  const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
  const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;

  // ---------- dates ----------
  const fyStartYear = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 4 ? y : y - 1; };
  const fyRange = (sy) => ({ from: sy + '-04-01', to: (sy + 1) + '-03-31' });
  const fyLabel = (sy) => sy + '-' + String(sy + 1).slice(2);
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fyMonths = (sy) => { const out = []; for (let i = 0; i < 12; i++) { const m = ((3 + i) % 12) + 1; const y = m >= 4 ? sy : sy + 1; out.push({ key: y + '-' + pad(m, 2), label: MONTHS[m - 1] + ' ' + String(y).slice(2) }); } return out; };

  // ---------- chart of accounts ----------
  const GROUPS = {
    'Cash-in-Hand': { kind: 'real', nature: 'A' },
    'Bank Accounts': { kind: 'real', nature: 'M' },
    'Fixed Assets': { kind: 'real', nature: 'A' },
    'Other Current Assets': { kind: 'real', nature: 'A' },
    'Duties & Taxes': { kind: 'real', nature: 'M' },
    'Current Liabilities': { kind: 'real', nature: 'L' },
    'Loans (Liability)': { kind: 'real', nature: 'L' },
    'Secured Loans': { kind: 'real', nature: 'L' },
    'Unsecured Loans': { kind: 'real', nature: 'L' },
    'Capital Account': { kind: 'real', nature: 'L' },
    'Sales Accounts': { kind: 'nominal', side: 'income', sec: 'trading' },
    'Direct Income': { kind: 'nominal', side: 'income', sec: 'trading' },
    'Purchase Accounts': { kind: 'nominal', side: 'expense', sec: 'trading' },
    'Direct Expenses': { kind: 'nominal', side: 'expense', sec: 'trading' },
    'Indirect Income': { kind: 'nominal', side: 'income', sec: 'pl' },
    'Indirect Expenses': { kind: 'nominal', side: 'expense', sec: 'pl' },
  };
  const GROUP_ORDER = Object.keys(GROUPS);
  const isNominal = (g) => !!GROUPS[g] && GROUPS[g].kind === 'nominal';

  function defaultAccounts() {
    const A = (id, name, group, sys) => ({ id, name, group, opening: 0, openingType: 'Dr', sys: !!sys });
    return [
      A('cash', 'Cash', 'Cash-in-Hand', 1),
      A('bank1', 'Bank Account', 'Bank Accounts'),
      A('sales', 'Sales', 'Sales Accounts', 1),
      A('purchase', 'Purchases', 'Purchase Accounts', 1),
      A('sales_ret', 'Sales Returns', 'Sales Accounts', 1),
      A('purch_ret', 'Purchase Returns', 'Purchase Accounts', 1),
      A('gst_out_cgst', 'Output CGST', 'Duties & Taxes', 1),
      A('gst_out_sgst', 'Output SGST', 'Duties & Taxes', 1),
      A('gst_out_igst', 'Output IGST', 'Duties & Taxes', 1),
      A('gst_in_cgst', 'Input CGST', 'Duties & Taxes', 1),
      A('gst_in_sgst', 'Input SGST', 'Duties & Taxes', 1),
      A('gst_in_igst', 'Input IGST', 'Duties & Taxes', 1),
      A('tds_pay', 'TDS Payable', 'Duties & Taxes', 1),
      A('tds_rec', 'TDS Receivable', 'Other Current Assets', 1),
      A('round', 'Round Off', 'Indirect Expenses', 1),
      A('depreciation', 'Depreciation', 'Indirect Expenses', 1),
      A('capital', 'Capital Account', 'Capital Account', 1),
      A('fixed', 'Furniture & Equipment', 'Fixed Assets'),
      A('advances', 'Loans & Advances (Asset)', 'Other Current Assets'),
      A('loan', 'Unsecured Loan', 'Unsecured Loans'),
      A('freight_in', 'Freight Inward', 'Direct Expenses'),
      A('wages', 'Wages & Labour', 'Direct Expenses'),
      A('rent', 'Rent', 'Indirect Expenses'),
      A('salary', 'Salaries', 'Indirect Expenses'),
      A('electricity', 'Electricity', 'Indirect Expenses'),
      A('telephone', 'Telephone & Internet', 'Indirect Expenses'),
      A('office', 'Office Expenses', 'Indirect Expenses'),
      A('travel', 'Travelling & Conveyance', 'Indirect Expenses'),
      A('bankchg', 'Bank Charges', 'Indirect Expenses'),
      A('prof', 'Professional Fees', 'Indirect Expenses'),
      A('repairs', 'Repairs & Maintenance', 'Indirect Expenses'),
      A('advert', 'Advertisement', 'Indirect Expenses'),
      A('interest_paid', 'Interest Paid', 'Indirect Expenses'),
      A('misc', 'Miscellaneous Expenses', 'Indirect Expenses'),
      A('int_rec', 'Interest Received', 'Indirect Income'),
      A('disc_rec', 'Discount Received', 'Indirect Income'),
      A('other_inc', 'Other Income', 'Indirect Income'),
    ];
  }

  function defaultState(todayISO) {
    const sy = fyStartYear(todayISO);
    return {
      v: 1,
      recon: {},
      assets: [],
      booksFrom: fyRange(sy).from,
      company: {
        name: 'Sahara & Associates', legalName: '', constitution: '', address: '', city: '', state: 'Haryana', stateCode: '06', pin: '',
        phone: '', email: '', website: '', bankName: '', bankAcc: '', ifsc: '', branch: '', upi: '',
        invPrefix: 'INV', signatory: '',
        terms: '1. Goods once sold will not be taken back.\n2. Interest at 18% p.a. is chargeable on overdue payments.\n3. Subject to local jurisdiction.',
      },
      tax: { gstin: '', pan: '', tan: '', regType: 'Regular', filing: 'Monthly', regDate: '', defaultGst: 18 },
      accounts: defaultAccounts(),
      parties: [],
      vouchers: [],
      pos: [],
      stock: { opening: 0, closing: {} },
      items: [],
    };
  }

  // ---------- invoice math ----------
  /** taxMode 'excl' (default): rates are before GST. 'incl': rates already include GST. */
  function calcLines(lines, interstate, taxMode) {
    const incl = taxMode === 'incl';
    let taxable = 0, cgst = 0, sgst = 0, igst = 0, gross = 0, disc = 0, tdSum = 0, scSum = 0;
    const out = (lines || []).map((l) => {
      const base = r2(num(l.qty) * num(l.rate));
      // wholesale: trade discount %, then scheme discount % on what is left, then a flat scheme amount (all before GST in "excl" mode)
      const dv1 = r2(base * num(l.disc) / 100), a1 = r2(base - dv1);
      const dv2 = r2(a1 * Math.min(100, num(l.disc2)) / 100), a2 = r2(a1 - dv2);
      const dv3 = r2(Math.min(Math.max(0, num(l.schAmt)), a2));
      const dv = r2(dv1 + dv2 + dv3);
      const tv = r2(base - dv);
      const g = num(l.gst);
      let c = 0, s = 0, i = 0, tvx = tv, gl = base, dl = dv, k = 1;
      if (incl) {
        tvx = r2(tv / (1 + g / 100)); k = 1 / (1 + g / 100);
        const tx = r2(tv - tvx);
        gl = r2(base / (1 + g / 100)); dl = r2(gl - tvx);
        if (interstate) i = tx; else { c = r2(tx / 2); s = r2(tx - c); }
      } else if (interstate) i = r2(tv * g / 100); else { c = r2(tv * g / 200); s = r2(tv * g / 200); }
      const td = r2(dv1 * k), sc = r2(dl - td);
      gross += gl; disc += dl; taxable += tvx; cgst += c; sgst += s; igst += i; tdSum += td; scSum += sc;
      return Object.assign({}, l, { amount: tvx, discAmt: dl, tdAmt: td, schemeAmt: sc, cgst: c, sgst: s, igst: i, lineTotal: r2(tvx + c + s + i) });
    });
    taxable = r2(taxable); cgst = r2(cgst); sgst = r2(sgst); igst = r2(igst);
    const tax = r2(cgst + sgst + igst);
    const subtotal = r2(taxable + tax);
    const total = Math.round(subtotal);
    return { lines: out, gross: r2(gross), disc: r2(disc), td: r2(tdSum), scheme: r2(scSum), taxable, cgst, sgst, igst, tax, subtotal, roundOff: r2(total - subtotal), total };
  }

  function calcExpense(amount, rate, interstate) {
    const a = r2(num(amount)), g = num(rate);
    let cgst = 0, sgst = 0, igst = 0;
    if (interstate) igst = r2(a * g / 100); else { cgst = r2(a * g / 200); sgst = r2(a * g / 200); }
    const tax = r2(cgst + sgst + igst);
    return { cgst, sgst, igst, tax, total: r2(a + tax) };
  }

  function isInterstate(state, party) {
    const mine = state.company.stateCode;
    if (!party || !party.stateCode || !mine) return false;
    return party.stateCode !== mine;
  }

  /** Build a complete sale / purchase voucher from form values. */
  function buildInvoice(state, base) {
    const party = state.parties.find((p) => p.id === base.partyId);
    const inter = base.interstate != null ? !!base.interstate : isInterstate(state, party);
    const c = calcLines(base.lines, inter, base.taxMode);
    const out = Object.assign({}, base, {
      taxMode: base.taxMode === 'incl' ? 'incl' : 'excl', interstate: inter, lines: c.lines, gross: c.gross, disc: c.disc, taxable: c.taxable,
      cgst: c.cgst, sgst: c.sgst, igst: c.igst, tax: c.tax, roundOff: c.roundOff, total: c.total,
    });
    if (base.trade === 'Wholesale') Object.assign(out, wsTotals(c));
    return out;
  }

  // ---------- wholesale / distributor ----------
  /** Pieces in one line: paid pieces plus free (scheme) pieces. Stock moves by this. */
  const lineQty = (l) => r2(num(l.qty) + num(l.free));
  /** Totals for a wholesale bill: cartons, loose pieces, free pieces, trade discount, scheme discount and the value of free goods. */
  function wsTotals(c) {
    let ctn = 0, loose = 0, pcs = 0, free = 0, freeVal = 0;
    c.lines.forEach((l) => {
      const q = num(l.qty), per = num(l.per);
      let ct = num(l.ctn), lo = num(l.pcs);
      if (!ct && !lo && q) { if (per > 0) { ct = Math.floor(q / per); lo = r2(q - ct * per); } else lo = q; }
      ctn += ct; loose += lo; pcs += q; free += num(l.free);
      freeVal += r2(num(l.free) * num(l.rate));
    });
    return { wsCtn: r2(ctn), wsLoose: r2(loose), wsPcs: r2(pcs), wsFree: r2(free), wsFreeVal: r2(freeVal), wsTd: c.td, wsScheme: c.scheme, wsBenefit: r2(c.td + c.scheme + freeVal) };
  }
  /** Per-piece cost and margins for one wholesale line (GST excluded). Returns nulls where something is not known. */
  function wsMetrics(state, l, isSale) {
    const it = findItem(state, l.desc), q = num(l.qty) + num(l.free), g = num(l.gst);
    if (!q || l.amount == null) return { eff: null, mrpEx: null, mine: null, retailer: null };
    const eff = num(l.amount) / q;
    const mrpEx = num(l.mrp) > 0 ? num(l.mrp) / (1 + g / 100) : null;
    const cost = it && num(it.purchaseRate) > 0 ? num(it.purchaseRate) : null;
    const mrpM = mrpEx ? (mrpEx - eff) / mrpEx * 100 : null;
    return { eff: r2(eff), mrpEx: mrpEx ? r2(mrpEx) : null, mine: isSale ? (cost && eff > 0 ? (eff - cost) / eff * 100 : null) : mrpM, retailer: isSale ? mrpM : null };
  }
  /** Cartons and loose pieces of one line (works for old lines that only have a total quantity). */
  function packParts(l) {
    const q = num(l.qty), per = num(l.per); let ct = num(l.ctn), lo = num(l.pcs);
    if (!ct && !lo && q) { if (per > 0) { ct = Math.floor(q / per); lo = r2(q - ct * per); } else lo = q; }
    return { ct, lo };
  }
  /** Wholesale & distributor figures for one financial year: by trade type, by party and by item, sales and purchase side by side. */
  function wsReport(state, sy) {
    const { from, to } = fyRange(sy), mk = () => ({ bills: 0, ctn: 0, loose: 0, pcs: 0, free: 0, td: 0, scheme: 0, freeVal: 0, taxable: 0, total: 0, cost: 0 });
    const add = (e, v, l) => {
      const pp = packParts(l), fq = num(l.free);
      e.ctn += pp.ct; e.loose += pp.lo; e.pcs += num(l.qty); e.free += fq; e.td += num(l.tdAmt); e.scheme += num(l.schemeAmt);
      e.freeVal += fq * num(l.rate); e.taxable += num(l.amount);
      const it = findItem(state, l.desc); if (it && num(it.purchaseRate) > 0) e.cost += num(it.purchaseRate) * lineQty(l);
    };
    const fin = (e) => { Object.keys(e).forEach((k) => { if (typeof e[k] === 'number') e[k] = r2(e[k]); }); e.benefit = r2(e.td + e.scheme + e.freeVal); e.margin = e.taxable > 0 && e.cost > 0 ? r2((e.taxable - e.cost) / e.taxable * 100) : null; return e; };
    const types = new Map(), parties = new Map(), items = new Map(), tot = { sale: mk(), purchase: mk() };
    const pById = new Map((state.parties || []).map((p) => [p.id, p]));
    (state.vouchers || []).forEach((v) => {
      if ((v.type !== 'sale' && v.type !== 'purchase') || v.date < from || v.date > to) return;
      const p = pById.get(v.partyId), tt = v.trade || (p && p.tradeType) || 'Normal', side = v.type;
      const te = types.get(side + '|' + tt) || Object.assign(mk(), { side, tt }); te.bills++; te.taxable += num(v.taxable); te.total += num(v.total); types.set(side + '|' + tt, te);
      if (v.trade !== 'Wholesale') return;
      const pe = parties.get(v.partyId) || { id: v.partyId, name: p ? p.name : '(deleted party)', sale: mk(), purchase: mk() }; parties.set(v.partyId, pe);
      pe[side].bills++; pe[side].total += num(v.total); tot[side].bills++; tot[side].total += num(v.total);
      (v.lines || []).forEach((l) => {
        const k = itemKey(l.desc); if (!k) return;
        const ie = items.get(k) || { name: l.desc, per: 0, sale: mk(), purchase: mk() }; items.set(k, ie);
        if (num(l.per) > 0) ie.per = num(l.per);
        add(pe[side], v, l); add(tot[side], v, l); add(ie[side], v, l); ie[side].bills++;
      });
    });
    const list = (m, f) => [...m.values()].map((e) => { fin(e.sale); fin(e.purchase); return e; }).sort(f);
    const rows = [...types.values()].map(fin).sort((a, b) => (a.side === b.side ? a.tt.localeCompare(b.tt) : a.side < b.side ? 1 : -1));
    return { types: rows, parties: list(parties, (a, b) => (b.sale.taxable + b.purchase.taxable) - (a.sale.taxable + a.purchase.taxable)), items: list(items, (a, b) => a.name.localeCompare(b.name)), sale: fin(tot.sale), purchase: fin(tot.purchase) };
  }
  /** "2 Ctn + 6 Pcs" for a line. */
  function packText(l) {
    const q = num(l.qty), per = num(l.per); let ct = num(l.ctn), lo = num(l.pcs);
    if (!ct && !lo && q) { if (per > 0) { ct = Math.floor(q / per); lo = r2(q - ct * per); } else lo = q; }
    return [ct ? ct + ' Ctn' : '', lo || !ct ? (lo || 0) + ' Pcs' : ''].filter(Boolean).join(' + ');
  }

  function buildExpense(base) {
    const c = calcExpense(base.amount, base.gst, base.interstate);
    return Object.assign({}, base, { amount: r2(num(base.amount)), cgst: c.cgst, sgst: c.sgst, igst: c.igst, tax: c.tax, total: c.total });
  }

  // ---------- double entry ----------
  function postingsOf(v) {
    const P = [];
    const add = (acct, dr, cr) => { dr = r2(dr); cr = r2(cr); if (acct && (dr || cr)) P.push({ acct, dr, cr }); };
    const taxIn = () => { add('a:gst_in_cgst', v.cgst, 0); add('a:gst_in_sgst', v.sgst, 0); add('a:gst_in_igst', v.igst, 0); };
    switch (v.type) {
      case 'sale':
        add('p:' + v.partyId, v.total, 0);
        add('a:sales', 0, v.taxable);
        add('a:gst_out_cgst', 0, v.cgst); add('a:gst_out_sgst', 0, v.sgst); add('a:gst_out_igst', 0, v.igst);
        if (v.roundOff > 0) add('a:round', 0, v.roundOff); else if (v.roundOff < 0) add('a:round', -v.roundOff, 0);
        break;
      case 'purchase': {
        const itc = v.itc !== false;
        add('a:purchase', num(v.taxable) + (itc ? 0 : num(v.tax)), 0);
        if (itc) taxIn();
        add('p:' + v.partyId, 0, v.total);
        if (v.roundOff > 0) add('a:round', v.roundOff, 0); else if (v.roundOff < 0) add('a:round', 0, -v.roundOff);
        break;
      }
      case 'expense': {
        const itc = v.itc !== false;
        add(v.head, num(v.amount) + (itc ? 0 : num(v.tax)), 0);
        if (itc) taxIn();
        add(v.paidFrom, 0, v.total);
        break;
      }
      case 'receipt':
        add(v.mode, v.amount, 0); add('a:tds_rec', v.tds, 0); add(v.counter, 0, num(v.amount) + num(v.tds));
        break;
      case 'payment':
        add(v.counter, num(v.amount) + num(v.tds), 0); add(v.mode, 0, v.amount); add('a:tds_pay', 0, v.tds);
        break;
      case 'contra':
        add(v.to, v.amount, 0); add(v.from, 0, v.amount);
        break;
      case 'cnote': // credit note to a customer: reverses a sale
        add('a:sales_ret', v.taxable, 0);
        add('a:gst_out_cgst', v.cgst, 0); add('a:gst_out_sgst', v.sgst, 0); add('a:gst_out_igst', v.igst, 0);
        add('p:' + v.partyId, 0, v.total);
        if (v.roundOff > 0) add('a:round', v.roundOff, 0); else if (v.roundOff < 0) add('a:round', 0, -v.roundOff);
        break;
      case 'dnote': { // debit note to a supplier: reverses a purchase
        const itc = v.itc !== false;
        add('p:' + v.partyId, v.total, 0);
        add('a:purch_ret', 0, num(v.taxable) + (itc ? 0 : num(v.tax)));
        if (itc) { add('a:gst_in_cgst', 0, v.cgst); add('a:gst_in_sgst', 0, v.sgst); add('a:gst_in_igst', 0, v.igst); }
        if (v.roundOff > 0) add('a:round', 0, v.roundOff); else if (v.roundOff < 0) add('a:round', -v.roundOff, 0);
        break;
      }
      case 'journal':
        (v.entries || []).forEach((e) => add(e.acct, num(e.dr), num(e.cr)));
        break;
    }
    return P;
  }

  /** Adds system ledgers introduced after a company's books were first created. */
  function ensureAccounts(state) {
    let ch = false;
    if (!Array.isArray(state.accounts)) state.accounts = [];
    defaultAccounts().forEach((a) => { if (a.sys && !state.accounts.some((x) => x.id === a.id)) { state.accounts.push(a); ch = true; } });
    return ch;
  }

  function buildIndex(state) {
    const vouchers = state.vouchers.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0)));
    const rows = [], byAcct = new Map();
    vouchers.forEach((v) => {
      const P = postingsOf(v);
      P.forEach((p) => {
        const row = { date: v.date, vid: v.id, type: v.type, no: v.no, acct: p.acct, dr: p.dr, cr: p.cr, v, P };
        rows.push(row);
        if (!byAcct.has(p.acct)) byAcct.set(p.acct, []);
        byAcct.get(p.acct).push(row);
      });
    });
    return {
      rows, byAcct, vouchers,
      partyById: new Map(state.parties.map((p) => [p.id, p])),
      acctById: new Map(state.accounts.map((a) => [a.id, a])),
    };
  }

  const nameOf = (idx, key) => {
    if (!key) return '';
    if (key[0] === 'p') { const p = idx.partyById.get(key.slice(2)); return p ? p.name : '(deleted party)'; }
    const a = idx.acctById.get(key.slice(2)); return a ? a.name : '(deleted ledger)';
  };

  const openingOf = (idx, key) => {
    if (key[0] === 'p') { const p = idx.partyById.get(key.slice(2)); return p ? (p.openingType === 'Cr' ? -1 : 1) * num(p.opening) : 0; }
    const a = idx.acctById.get(key.slice(2));
    if (!a || isNominal(a.group)) return 0;
    return (a.openingType === 'Cr' ? -1 : 1) * num(a.opening);
  };

  const sumRange = (idx, key, from, to) => {
    let dr = 0, cr = 0;
    for (const r of idx.byAcct.get(key) || []) {
      if (from && r.date < from) continue;
      if (to && r.date > to) continue;
      dr += r.dr; cr += r.cr;
    }
    return { dr: r2(dr), cr: r2(cr) };
  };
  const balanceAt = (idx, key, to) => { const s = sumRange(idx, key, null, to); return r2(openingOf(idx, key) + s.dr - s.cr); };

  function counterName(idx, row, key) {
    const side = row.dr > 0 ? 'cr' : 'dr';
    let best = null;
    row.P.forEach((p) => { if (p.acct !== key && p[side] > 0 && (!best || p[side] > best[side])) best = p; });
    return best ? nameOf(idx, best.acct) : '';
  }

  /** Statement for one ledger (party or account) between from..to. */
  function ledger(state, idx, key, from, to) {
    // a profit and loss ledger (sales, purchases, expenses) starts again with each financial year; a balance sheet ledger carries its balance forward
    const acc = key[0] === 'a' ? idx.acctById.get(key.slice(2)) : null;
    const nomFrom = acc && isNominal(acc.group) && from ? fyRange(fyStartYear(from)).from : null;
    const before = from ? sumRange(idx, key, nomFrom, addDays(from, -1)) : { dr: 0, cr: 0 };
    const opening = r2(openingOf(idx, key) + before.dr - before.cr);
    let run = opening, dr = 0, cr = 0;
    const rows = [];
    for (const r of idx.byAcct.get(key) || []) {
      if (from && r.date < from) continue;
      if (to && r.date > to) continue;
      run = r2(run + r.dr - r.cr); dr += r.dr; cr += r.cr;
      rows.push({ date: r.date, vid: r.vid, type: r.type, no: r.v.refNo && r.type === 'purchase' ? r.no + ' / ' + r.v.refNo : r.no, particulars: counterName(idx, r, key), narration: r.v.narration || '', dr: r.dr, cr: r.cr, bal: run });
    }
    return { opening, rows, dr: r2(dr), cr: r2(cr), closing: run };
  }

  // ---------- bills, allocations, ageing ----------
  function allocMap(state, asOf) {
    const m = new Map();
    state.vouchers.forEach((v) => {
      if ((v.type === 'receipt' || v.type === 'payment') && v.alloc && (!asOf || v.date <= asOf)) v.alloc.forEach((a) => m.set(a.ref, (m.get(a.ref) || 0) + num(a.amt)));
    });
    return m;
  }

  function partyBills(state, idx, partyId, asOf) {
    const p = idx.partyById.get(partyId), key = 'p:' + partyId, all = [];
    if (p && num(p.opening) > 0 && (!asOf || state.booksFrom <= asOf)) all.push({ ref: 'open:' + partyId, date: state.booksFrom, due: state.booksFrom, no: 'Opening balance', amount: num(p.opening), side: p.openingType === 'Cr' ? 'Cr' : 'Dr', type: 'opening' });
    state.vouchers.forEach((v) => {
      if (asOf && v.date > asOf) return;
      if (v.type === 'sale' && v.partyId === partyId) all.push({ ref: v.id, date: v.date, due: v.dueDate || v.date, no: v.no, amount: v.total, side: 'Dr', type: 'sale' });
      else if (v.type === 'purchase' && v.partyId === partyId) all.push({ ref: v.id, date: v.date, due: v.dueDate || v.date, no: v.refNo || v.no, amount: v.total, side: 'Cr', type: 'purchase' });
      else if (v.type === 'cnote' && v.partyId === partyId) all.push({ ref: v.id, date: v.date, due: v.date, no: v.no + ' (credit note)', amount: v.total, side: 'Cr', type: 'cnote' });
      else if (v.type === 'dnote' && v.partyId === partyId) all.push({ ref: v.id, date: v.date, due: v.date, no: v.no + ' (debit note)', amount: v.total, side: 'Dr', type: 'dnote' });
      else if (v.type === 'expense' && v.paidFrom === key) all.push({ ref: v.id, date: v.date, due: v.dueDate || v.date, no: v.refNo || v.no, amount: v.total, side: 'Cr', type: 'expense' });
    });
    const am = allocMap(state, asOf);
    all.forEach((b) => { b.paid = r2(am.get(b.ref) || 0); b.out = r2(b.amount - b.paid); });
    const refs = new Set(all.map((b) => b.ref));
    let advCr = 0, advDr = 0;
    state.vouchers.forEach((v) => {
      if (asOf && v.date > asOf) return;
      if ((v.type === 'receipt' || v.type === 'payment') && v.counter === key) {
        const settle = r2(num(v.amount) + num(v.tds));
        const used = (v.alloc || []).filter((a) => refs.has(a.ref)).reduce((s, a) => s + num(a.amt), 0);
        const un = r2(settle - used);
        if (v.type === 'receipt') advCr += un; else advDr += un;
      }
      else if (v.type === 'journal') (v.entries || []).forEach((e) => { if (e.acct === key) { advCr += num(e.cr); advDr += num(e.dr); } });
    });
    return { all, bills: all.filter((b) => b.out > 0.004), advCr: r2(advCr), advDr: r2(advDr) };
  }

  function ageing(state, idx, partyId, kind, asOf) {
    const b = partyBills(state, idx, partyId, asOf);
    const buckets = [0, 0, 0, 0, 0];
    b.bills.filter((x) => x.side === kind).forEach((x) => {
      const d = daysBetween(x.due, asOf);
      buckets[d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4] += x.out;
    });
    const opp = b.bills.filter((x) => x.side !== kind).reduce((s, x) => s + x.out, 0);
    const advance = r2((kind === 'Dr' ? b.advCr - b.advDr : b.advDr - b.advCr) + opp);
    const gross = r2(buckets.reduce((s, x) => s + x, 0));
    return { buckets: buckets.map(r2), gross, advance, net: r2(gross - advance), overdue: r2(buckets[1] + buckets[2] + buckets[3] + buckets[4]) };
  }

  function autoAllocate(bills, amount) {
    let left = r2(amount); const out = [];
    bills.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach((b) => {
      if (left <= 0) return;
      const t = r2(Math.min(left, b.out));
      if (t > 0) { out.push({ ref: b.ref, amt: t }); left = r2(left - t); }
    });
    return out;
  }

  const partyKind = (p, bal) => (p.type === 'Customer' ? 'debtor' : p.type === 'Supplier' ? 'creditor' : (bal >= 0 ? 'debtor' : 'creditor'));

  // ---------- stock ----------
  const stockOpening = (state, sy) => {
    if (sy <= fyStartYear(state.booksFrom)) return num(state.stock.opening);
    return stockClosing(state, sy - 1);
  };
  const stockClosing = (state, sy) => { const c = state.stock.closing[sy]; return c != null && c !== '' ? num(c) : stockOpening(state, sy); };

  // ---------- statements ----------
  function nominalNet(state, idx, group, from, to) {
    // returns net (credit-positive for income, debit-positive for expense) per ledger
    return state.accounts.filter((a) => a.group === group).map((a) => {
      const s = sumRange(idx, 'a:' + a.id, from, to);
      const amt = GROUPS[group].side === 'income' ? s.cr - s.dr : s.dr - s.cr;
      return { id: a.id, name: a.name, amt: r2(amt) };
    }).filter((l) => Math.abs(l.amt) > 0.004);
  }
  const tot = (lines) => r2(lines.reduce((s, l) => s + l.amt, 0));

  function pnl(state, idx, sy) {
    const { from, to } = fyRange(sy);
    const g = (n) => nominalNet(state, idx, n, from, to);
    const sales = g('Sales Accounts'), dinc = g('Direct Income'), purch = g('Purchase Accounts'), dexp = g('Direct Expenses');
    const iinc = g('Indirect Income'), iexp = g('Indirect Expenses');
    const opening = stockOpening(state, sy), closing = stockClosing(state, sy);
    const trDr = r2(opening + tot(purch) + tot(dexp)), trCr = r2(tot(sales) + tot(dinc) + closing);
    const gross = r2(trCr - trDr);
    const net = r2(gross + tot(iinc) - tot(iexp));
    const turnover = r2(tot(sales));
    return { sales, dinc, purch, dexp, iinc, iexp, opening, closing, trDr, trCr, gross, net, turnover, grossPct: turnover ? r2(gross / turnover * 100) : 0, netPct: turnover ? r2(net / turnover * 100) : 0, closingEntered: state.stock.closing[sy] != null && state.stock.closing[sy] !== '' };
  }

  function priorProfit(state, idx, sy) {
    const { from } = fyRange(sy);
    let np = 0;
    state.accounts.forEach((a) => {
      if (!isNominal(a.group)) return;
      const s = sumRange(idx, 'a:' + a.id, null, addDays(from, -1));
      np += s.cr - s.dr;
    });
    return r2(np);
  }

  function openingDifference(state, idx) {
    let d0 = 0;
    state.accounts.forEach((a) => { d0 += openingOf(idx, 'a:' + a.id); });
    state.parties.forEach((p) => { d0 += openingOf(idx, 'p:' + p.id); });
    return { d0: r2(d0), diff: r2(d0 + num(state.stock.opening)) };
  }

  const L_ORDER = ['Capital Account', 'Reserves & Surplus', 'Secured Loans', 'Unsecured Loans', 'Loans (Liability)', 'Current Liabilities', 'Sundry Creditors', 'Advances from Customers', 'Duties & Taxes', 'Bank Accounts', 'Difference in opening balances'];
  const A_ORDER = ['Fixed Assets', 'Closing Stock', 'Sundry Debtors', 'Advances to Suppliers', 'Other Current Assets', 'Duties & Taxes', 'Cash-in-Hand', 'Bank Accounts'];

  function balanceSheet(state, idx, sy) {
    const { from, to } = fyRange(sy);
    const L = new Map(), A = new Map();
    const put = (side, sec, name, amt, extra) => {
      if (Math.abs(amt) < 0.005) return;
      const m = side === 'L' ? L : A;
      if (!m.has(sec)) m.set(sec, []);
      m.get(sec).push(Object.assign({ name, amt: r2(amt) }, extra || {}));
    };
    state.accounts.forEach((a) => {
      const gr = GROUPS[a.group];
      if (!gr || gr.kind !== 'real') return;
      const bal = balanceAt(idx, 'a:' + a.id, to);
      if (gr.nature === 'A') put('A', a.group, a.name, bal, { key: 'a:' + a.id });
      else if (gr.nature === 'L') put('L', a.group, a.name, -bal, { key: 'a:' + a.id });
      else if (bal >= 0) put('A', a.group, a.name, bal, { key: 'a:' + a.id });
      else put('L', a.group, a.name, -bal, { key: 'a:' + a.id });
    });
    const grp = { 'Sundry Debtors': 0, 'Advances to Suppliers': 0, 'Sundry Creditors': 0, 'Advances from Customers': 0 };
    const cnt = { 'Sundry Debtors': 0, 'Advances to Suppliers': 0, 'Sundry Creditors': 0, 'Advances from Customers': 0 };
    state.parties.forEach((p) => {
      const bal = balanceAt(idx, 'p:' + p.id, to);
      if (Math.abs(bal) < 0.005) return;
      const sec = bal > 0 ? (p.type === 'Supplier' ? 'Advances to Suppliers' : 'Sundry Debtors') : (p.type === 'Customer' ? 'Advances from Customers' : 'Sundry Creditors');
      grp[sec] += Math.abs(bal); cnt[sec]++;
    });
    Object.keys(grp).forEach((sec) => {
      const side = (sec === 'Sundry Debtors' || sec === 'Advances to Suppliers') ? 'A' : 'L';
      put(side, sec, sec + ' (' + cnt[sec] + (cnt[sec] === 1 ? ' party)' : ' parties)'), grp[sec], { link: sec });
    });
    const P = pnl(state, idx, sy);
    put('A', 'Closing Stock', 'Closing stock', P.closing, { go: 'inventory' });
    const bf = r2(priorProfit(state, idx, sy) + stockOpening(state, sy) - num(state.stock.opening));
    put('L', 'Reserves & Surplus', 'Profit & Loss A/c (brought forward)', bf);
    put('L', 'Reserves & Surplus', P.net >= 0 ? 'Net profit for the year' : 'Net loss for the year', P.net, { go: 'pnl' });
    const od = openingDifference(state, idx);
    put('L', 'Difference in opening balances', 'Opening balances do not tally', od.diff);
    const pack = (m, order) => order.filter((s) => m.has(s)).map((s) => ({ section: s, lines: m.get(s), total: tot(m.get(s)) }));
    const liab = pack(L, L_ORDER), assets = pack(A, A_ORDER);
    const lt = r2(liab.reduce((s, x) => s + x.total, 0)), at = r2(assets.reduce((s, x) => s + x.total, 0));
    return { liab, assets, liabTotal: lt, assetTotal: at, tally: Math.abs(lt - at) < 0.01, openingDiff: od.diff, pnl: P, from, to };
  }

  function trialBalance(state, idx, sy) {
    const { from, to } = fyRange(sy);
    const rows = [];
    state.accounts.forEach((a) => {
      const key = 'a:' + a.id;
      let bal;
      if (isNominal(a.group)) { const s = sumRange(idx, key, from, to); bal = r2(s.dr - s.cr); } else bal = balanceAt(idx, key, to);
      if (Math.abs(bal) > 0.004) rows.push({ group: a.group, name: a.name, dr: bal > 0 ? bal : 0, cr: bal < 0 ? -bal : 0, key });
    });
    const pg = { 'Sundry Debtors': { dr: 0, cr: 0, n: 0 }, 'Sundry Creditors': { dr: 0, cr: 0, n: 0 } };
    state.parties.forEach((p) => {
      const bal = balanceAt(idx, 'p:' + p.id, to);
      if (Math.abs(bal) < 0.005) return;
      const sec = partyKind(p, bal) === 'debtor' ? 'Sundry Debtors' : 'Sundry Creditors';
      if (bal > 0) pg[sec].dr += bal; else pg[sec].cr += -bal;
      pg[sec].n++;
    });
    Object.keys(pg).forEach((sec) => { if (pg[sec].n) rows.push({ group: sec, name: sec + ' (' + pg[sec].n + ')', dr: r2(pg[sec].dr), cr: r2(pg[sec].cr), link: sec }); });
    const order = GROUP_ORDER.concat(['Sundry Debtors', 'Sundry Creditors']);
    rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
    const so = stockOpening(state, sy);
    if (so) rows.push({ group: 'Stock-in-hand', name: 'Opening stock', dr: so, cr: 0, go: 'inventory' });
    const bf = r2(priorProfit(state, idx, sy) + so - num(state.stock.opening));
    if (Math.abs(bf) > 0.004) rows.push({ group: 'Capital Account', name: 'Profit & Loss A/c (brought forward)', dr: bf < 0 ? -bf : 0, cr: bf > 0 ? bf : 0 });
    const od = openingDifference(state, idx).diff;
    if (Math.abs(od) > 0.004) rows.push({ group: 'Difference', name: 'Difference in opening balances', dr: od < 0 ? -od : 0, cr: od > 0 ? od : 0 });
    const dr = r2(rows.reduce((s, r) => s + r.dr, 0)), cr = r2(rows.reduce((s, r) => s + r.cr, 0));
    return { rows, dr, cr, tally: Math.abs(dr - cr) < 0.01 };
  }

  // ---------- taxation ----------
  function gstSummary(state, sy) {
    const months = fyMonths(sy).map((m) => ({ key: m.key, label: m.label, sTaxable: 0, oC: 0, oS: 0, oI: 0, pTaxable: 0, iC: 0, iS: 0, iI: 0 }));
    const byKey = new Map(months.map((m) => [m.key, m]));
    state.vouchers.forEach((v) => {
      const m = byKey.get(v.date.slice(0, 7));
      if (!m) return;
      if (v.type === 'sale') { m.sTaxable += v.taxable; m.oC += v.cgst; m.oS += v.sgst; m.oI += v.igst; }
      else if (v.type === 'cnote') { m.sTaxable -= v.taxable; m.oC -= v.cgst; m.oS -= v.sgst; m.oI -= v.igst; }
      else if (v.type === 'dnote' && v.itc !== false) { m.pTaxable -= v.taxable; m.iC -= v.cgst; m.iS -= v.sgst; m.iI -= v.igst; }
      else if ((v.type === 'purchase' || v.type === 'expense') && v.itc !== false && v.tax > 0) {
        m.pTaxable += v.type === 'purchase' ? v.taxable : v.amount; m.iC += v.cgst; m.iS += v.sgst; m.iI += v.igst;
      }
    });
    months.forEach((m) => { ['sTaxable', 'oC', 'oS', 'oI', 'pTaxable', 'iC', 'iS', 'iI'].forEach((k) => { m[k] = r2(m[k]); }); m.out = r2(m.oC + m.oS + m.oI); m.inp = r2(m.iC + m.iS + m.iI); m.net = r2(m.out - m.inp); });
    const total = { label: 'Total' };
    ['sTaxable', 'oC', 'oS', 'oI', 'pTaxable', 'iC', 'iS', 'iI', 'out', 'inp', 'net'].forEach((k) => { total[k] = r2(months.reduce((s, m) => s + m[k], 0)); });
    return { months, total };
  }

  function rateSummary(state, sy, type) {
    const { from, to } = fyRange(sy);
    const m = new Map();
    state.vouchers.forEach((v) => {
      const sg = v.type === type ? 1 : (type === 'sale' && v.type === 'cnote') || (type === 'purchase' && v.type === 'dnote') ? -1 : 0;
      if (!sg || v.date < from || v.date > to) return;
      (v.lines || []).forEach((l) => {
        const k = num(l.gst);
        const e = m.get(k) || { rate: k, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
        e.taxable += sg * l.amount; e.cgst += sg * l.cgst; e.sgst += sg * l.sgst; e.igst += sg * l.igst; m.set(k, e);
      });
    });
    return [...m.values()].sort((a, b) => a.rate - b.rate).map((e) => ({ rate: e.rate, taxable: r2(e.taxable), cgst: r2(e.cgst), sgst: r2(e.sgst), igst: r2(e.igst), tax: r2(e.cgst + e.sgst + e.igst) }));
  }

  function hsnSummary(state, sy) {
    const { from, to } = fyRange(sy);
    const m = new Map();
    state.vouchers.forEach((v) => {
      const sg = v.type === 'sale' ? 1 : v.type === 'cnote' ? -1 : 0, qsg = v.type === 'cnote' && v.stockEffect === false ? 0 : sg;
      if (!sg || v.date < from || v.date > to) return;
      (v.lines || []).forEach((l) => {
        const k = (l.hsn || '—') + '|' + num(l.gst) + '|' + (l.unit || '');
        const e = m.get(k) || { hsn: l.hsn || '—', gst: num(l.gst), unit: l.unit || '', qty: 0, taxable: 0, tax: 0 };
        e.qty += qsg * lineQty(l); e.taxable += sg * l.amount; e.tax += sg * (l.cgst + l.sgst + l.igst); m.set(k, e);
      });
    });
    return [...m.values()].map((e) => ({ hsn: e.hsn, gst: e.gst, unit: e.unit, qty: r2(e.qty), taxable: r2(e.taxable), tax: r2(e.tax) })).sort((a, b) => (a.hsn < b.hsn ? -1 : 1));
  }

  // ---------- GSTR-1 / GSTR-3B ----------
  const UQC = { Nos: 'NOS', Pcs: 'PCS', Kg: 'KGS', MT: 'MTS', Ltr: 'LTR', Mtr: 'MTR', Box: 'BOX', Set: 'SET', Pair: 'PAR', Hrs: 'OTH', Job: 'OTH' };
  const uqcOf = (u) => (UQC[u] ? UQC[u] + '-' + String(u).toUpperCase() : 'OTH-OTHERS');
  const isGstin = (g) => !!g && GSTIN_RE.test(String(g).toUpperCase());

  /** Month (YYYY-MM) of outward-supply data in the shape of GSTR-1. */
  function gstr1(state, month) {
    const from = month + '-01', to = month + '-31', co = state.company || {}, own = state.tax && state.tax.gstin ? state.tax.gstin.slice(0, 2) : co.stateCode || '';
    const P = (id) => (state.parties || []).find((x) => x.id === id) || {};
    const out = { month, b2b: [], b2cl: [], b2cs: [], cdnr: [], cdnur: [], nil: [], hsn: [], docs: [], warnings: [] };
    const bs = new Map(), nilm = new Map(), hs = new Map();
    const rows = [];
    const inM = (v) => v.date >= from && v.date <= to;
    const vouchers = (state.vouchers || []).filter((v) => (v.type === 'sale' || v.type === 'cnote') && inM(v)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.no < b.no ? -1 : 1));
    const byRate = (v) => {
      const m = new Map();
      (v.lines || []).forEach((l) => { const k = num(l.gst), e = m.get(k) || { rt: k, txval: 0, iamt: 0, camt: 0, samt: 0 }; e.txval += l.amount; e.iamt += l.igst; e.camt += l.cgst; e.samt += l.sgst; m.set(k, e); });
      return [...m.values()].map((e) => ({ rt: e.rt, txval: r2(e.txval), iamt: r2(e.iamt), camt: r2(e.camt), samt: r2(e.samt) })).sort((a, b) => a.rt - b.rt);
    };
    vouchers.forEach((v) => {
      const p = P(v.partyId), reg = isGstin(p.gstin), pos = p.stateCode || (p.gstin ? p.gstin.slice(0, 2) : '') || own, inter = !!v.interstate, note = v.type === 'cnote', sg = note ? -1 : 1;
      const itmsAll = byRate(v), itms = itmsAll.filter((it) => it.rt > 0), val = r2(v.total); // rate 0 lines go to the nil-rated table, not B2B/B2C
      const base = { no: v.no, date: v.date, party: p.name || '(deleted party)', gstin: reg ? String(p.gstin).toUpperCase() : '', pos, val, itms, inter, ref: v.refNo || '' };
      if (!pos) out.warnings.push((note ? 'Credit note ' : 'Invoice ') + v.no + ': place of supply (party state) is missing.');
      if (p.gstin && !reg) out.warnings.push((note ? 'Credit note ' : 'Invoice ') + v.no + ': GSTIN of ' + (p.name || 'party') + ' looks invalid, treated as unregistered.');
      if (!itms.length) { /* only nil-rated lines: reported in table 8 */ }
      else if (note) {
        if (reg) out.cdnr.push(base);
        else if (inter && val > 250000) out.cdnur.push(Object.assign(base, { typ: 'B2CL' }));
        // other unregistered credit notes are netted off in B2CS below
      } else if (reg) out.b2b.push(base);
      else if (inter && val > 250000) out.b2cl.push(base);
      if (itms.length && !reg && !(inter && val > 250000)) {
        itms.forEach((it) => {
          const k = (inter ? 'INTER' : 'INTRA') + '|' + pos + '|' + it.rt, e = bs.get(k) || { sply: inter ? 'INTER' : 'INTRA', pos, rt: it.rt, txval: 0, iamt: 0, camt: 0, samt: 0 };
          e.txval += sg * it.txval; e.iamt += sg * it.iamt; e.camt += sg * it.camt; e.samt += sg * it.samt; bs.set(k, e);
        });
      }
      // nil rated / exempt (rate 0), by registered/unregistered and inter/intra
      itmsAll.filter((it) => it.rt === 0).forEach((it) => {
        const k = (inter ? 'Inter' : 'Intra') + '|' + (reg ? 'R' : 'U'), e = nilm.get(k) || { inter, reg, txval: 0 }; e.txval += sg * it.txval; nilm.set(k, e);
      });
      (v.lines || []).forEach((l) => {
        const key = (l.hsn || '—') + '|' + num(l.gst) + '|' + (l.unit || ''), e = hs.get(key) || { hsn: l.hsn || '', desc: '', unit: l.unit || 'Nos', rt: num(l.gst), qty: 0, txval: 0, iamt: 0, camt: 0, samt: 0 };
        const q = note && v.stockEffect === false ? 0 : sg * lineQty(l);
        e.qty += q; e.txval += sg * l.amount; e.iamt += sg * l.igst; e.camt += sg * l.cgst; e.samt += sg * l.sgst; hs.set(key, e);
        if (!l.hsn) out.warnings.push((note ? 'Credit note ' : 'Invoice ') + v.no + ': item "' + l.desc + '" has no HSN/SAC.');
      });
    });
    out.b2cs = [...bs.values()].map((e) => ({ sply: e.sply, pos: e.pos, rt: e.rt, txval: r2(e.txval), iamt: r2(e.iamt), camt: r2(e.camt), samt: r2(e.samt) })).filter((e) => e.txval || e.iamt || e.camt || e.samt).sort((a, b) => (a.pos + a.rt < b.pos + b.rt ? -1 : 1));
    out.nil = [...nilm.values()].map((e) => ({ label: (e.inter ? 'Inter-state' : 'Intra-state') + ' supplies to ' + (e.reg ? 'registered' : 'unregistered') + ' persons', txval: r2(e.txval) })).filter((e) => e.txval);
    out.hsn = [...hs.values()].map((e) => ({ hsn: e.hsn || '—', unit: e.unit, uqc: uqcOf(e.unit), rt: e.rt, qty: r2(e.qty), txval: r2(e.txval), iamt: r2(e.iamt), camt: r2(e.camt), samt: r2(e.samt), val: r2(e.txval + e.iamt + e.camt + e.samt) })).sort((a, b) => (a.hsn < b.hsn ? -1 : a.hsn > b.hsn ? 1 : a.rt - b.rt));
    // documents issued
    const series = (type) => {
      const vs = (state.vouchers || []).filter((v) => v.type === type && inM(v)).sort((a, b) => (a.no < b.no ? -1 : 1));
      return vs.length ? { from: vs[0].no, to: vs[vs.length - 1].no, total: vs.length, cancelled: 0 } : null;
    };
    const di = series('sale'), dc = series('cnote');
    if (di) out.docs.push(Object.assign({ name: 'Invoices for outward supply' }, di));
    if (dc) out.docs.push(Object.assign({ name: 'Credit notes' }, dc));
    const sum = (arr, k) => r2(arr.reduce((t, x) => t + x[k], 0));
    const all = (a) => a.reduce((t, x) => t + x.itms.reduce((u, i) => u + i.txval, 0), 0);
    out.totals = {
      b2b: { n: out.b2b.length, txval: r2(all(out.b2b)), tax: r2(out.b2b.reduce((t, x) => t + x.itms.reduce((u, i) => u + i.iamt + i.camt + i.samt, 0), 0)) },
      b2cl: { n: out.b2cl.length, txval: r2(all(out.b2cl)), tax: r2(out.b2cl.reduce((t, x) => t + x.itms.reduce((u, i) => u + i.iamt + i.camt + i.samt, 0), 0)) },
      b2cs: { n: out.b2cs.length, txval: sum(out.b2cs, 'txval'), tax: r2(sum(out.b2cs, 'iamt') + sum(out.b2cs, 'camt') + sum(out.b2cs, 'samt')) },
      cdnr: { n: out.cdnr.length + out.cdnur.length, txval: r2(-(all(out.cdnr) + all(out.cdnur))), tax: r2(-(out.cdnr.concat(out.cdnur).reduce((t, x) => t + x.itms.reduce((u, i) => u + i.iamt + i.camt + i.samt, 0), 0))) },
    };
    return out;
  }

  /** GSTR-1 as the JSON understood by the GST portal's offline tool (verify before upload). */
  function gstr1Json(state, month) {
    const g = gstr1(state, month), gstin = (state.tax && state.tax.gstin) || '', d = (iso) => iso.slice(8, 10) + '-' + iso.slice(5, 7) + '-' + iso.slice(0, 4);
    const itm = (its) => its.map((i, n) => ({ num: n + 1, itm_det: { txval: i.txval, rt: i.rt, iamt: i.iamt, camt: i.camt, samt: i.samt, csamt: 0 } }));
    const grp = (arr, key) => { const m = new Map(); arr.forEach((x) => { if (!m.has(x[key])) m.set(x[key], []); m.get(x[key]).push(x); }); return m; };
    const j = { gstin, fp: month.slice(5, 7) + month.slice(0, 4), version: 'GST3.0.4', hash: 'hash', gt: 0, cur_gt: 0 };
    if (g.b2b.length) j.b2b = [...grp(g.b2b, 'gstin')].map(([ctin, a]) => ({ ctin, inv: a.map((x) => ({ inum: x.no, idt: d(x.date), val: x.val, pos: x.pos, rchrg: 'N', inv_typ: 'R', itms: itm(x.itms) })) }));
    if (g.b2cl.length) j.b2cl = [...grp(g.b2cl, 'pos')].map(([pos, a]) => ({ pos, inv: a.map((x) => ({ inum: x.no, idt: d(x.date), val: x.val, itms: itm(x.itms) })) }));
    if (g.b2cs.length) j.b2cs = g.b2cs.map((x) => ({ sply_ty: x.sply, pos: x.pos, typ: 'OE', rt: x.rt, txval: x.txval, iamt: x.iamt, camt: x.camt, samt: x.samt, csamt: 0 }));
    if (g.cdnr.length) j.cdnr = [...grp(g.cdnr, 'gstin')].map(([ctin, a]) => ({ ctin, nt: a.map((x) => ({ ntty: 'C', nt_num: x.no, nt_dt: d(x.date), val: x.val, pos: x.pos, rchrg: 'N', inv_typ: 'R', itms: itm(x.itms) })) }));
    if (g.cdnur.length) j.cdnur = g.cdnur.map((x) => ({ typ: 'B2CL', ntty: 'C', nt_num: x.no, nt_dt: d(x.date), val: x.val, pos: x.pos, itms: itm(x.itms) }));
    if (g.hsn.length) j.hsn = { data: g.hsn.map((h, n) => ({ num: n + 1, hsn_sc: h.hsn === '—' ? '' : h.hsn, desc: '', uqc: h.uqc.split('-')[0], qty: h.qty, val: h.val, txval: h.txval, iamt: h.iamt, camt: h.camt, samt: h.samt, csamt: 0, rt: h.rt })) };
    if (g.docs.length) j.doc_issue = { doc_det: g.docs.map((x, n) => ({ doc_num: x.name === 'Credit notes' ? 5 : 1, doc_typ: x.name, docs: [{ num: 1, from: x.from, to: x.to, totnum: x.total, cancel: x.cancelled, net_issue: x.total - x.cancelled }] })) };
    return j;
  }

  /** GSTR-3B figures for one month, carrying unused input credit forward from earlier months of the same year. */
  function gstr3b(state, month) {
    const y = +month.slice(0, 4), m = +month.slice(5, 7), sy = m >= 4 ? y : y - 1;
    const keys = fyMonths(sy).map((x) => x.key).filter((k) => k <= month);
    const empty = () => ({ txval: 0, iamt: 0, camt: 0, samt: 0 });
    const add = (t, a, sg) => { t.txval += sg * a.txval; t.iamt += sg * a.iamt; t.camt += sg * a.camt; t.samt += sg * a.samt; };
    let carry = { i: 0, c: 0, s: 0 }, res = null;
    keys.forEach((key) => {
      const from = key + '-01', to = key + '-31', P = (id) => (state.parties || []).find((x) => x.id === id) || {};
      const out = empty(), nil = { txval: 0 }, inter = new Map(), itc = empty(), inelig = empty(), nonGst = { txval: 0 };
      (state.vouchers || []).forEach((v) => {
        if (v.date < from || v.date > to) return;
        const sgS = v.type === 'sale' ? 1 : v.type === 'cnote' ? -1 : 0;
        if (sgS) {
          const p = P(v.partyId), reg = isGstin(p.gstin);
          (v.lines || []).forEach((l) => {
            const a = { txval: l.amount, iamt: l.igst, camt: l.cgst, samt: l.sgst };
            if (num(l.gst) === 0) nil.txval += sgS * l.amount; else add(out, a, sgS);
            if (v.interstate && !reg && num(l.gst) > 0) { const k = p.stateCode || '', e = inter.get(k) || empty(); add(e, a, sgS); inter.set(k, e); }
          });
          return;
        }
        const sgP = v.type === 'purchase' || v.type === 'expense' ? 1 : v.type === 'dnote' ? -1 : 0;
        if (!sgP) return;
        const a = v.type === 'expense' ? { txval: v.amount, iamt: v.igst || 0, camt: v.cgst || 0, samt: v.sgst || 0 } : { txval: v.taxable, iamt: v.igst, camt: v.cgst, samt: v.sgst };
        if (!(v.tax > 0)) return;
        if (v.itc !== false) add(itc, a, sgP); else add(inelig, a, sgP);
      });
      const open = { i: carry.i, c: carry.c, s: carry.s };
      // set-off: IGST credit -> IGST, CGST, SGST ; CGST credit -> CGST, IGST ; SGST credit -> SGST, IGST
      const avail = { i: itc.iamt + open.i, c: itc.camt + open.c, s: itc.samt + open.s }, liab = { i: out.iamt, c: out.camt, s: out.samt };
      const used = { ii: 0, ic: 0, is: 0, cc: 0, ci: 0, ss: 0, si: 0 }, take = (have, need) => Math.max(0, Math.min(have, need));
      used.ii = take(avail.i, liab.i); avail.i -= used.ii; liab.i -= used.ii;
      used.ic = take(avail.i, liab.c); avail.i -= used.ic; liab.c -= used.ic;
      used.is = take(avail.i, liab.s); avail.i -= used.is; liab.s -= used.is;
      used.cc = take(avail.c, liab.c); avail.c -= used.cc; liab.c -= used.cc;
      used.ci = take(avail.c, liab.i); avail.c -= used.ci; liab.i -= used.ci;
      used.ss = take(avail.s, liab.s); avail.s -= used.ss; liab.s -= used.ss;
      used.si = take(avail.s, liab.i); avail.s -= used.si; liab.i -= used.si;
      carry = { i: Math.max(0, r2(avail.i)), c: Math.max(0, r2(avail.c)), s: Math.max(0, r2(avail.s)) };
      res = { month: key, out, nil, inter, itc, inelig, open, used, cash: { i: r2(liab.i), c: r2(liab.c), s: r2(liab.s) }, carry, liab: { i: out.iamt, c: out.camt, s: out.samt }, negative: [out.iamt, out.camt, out.samt, itc.iamt, itc.camt, itc.samt].some((x) => x < -0.004) };
    });
    ['out', 'itc', 'inelig'].forEach((k) => { Object.keys(res[k]).forEach((f) => { res[k][f] = r2(res[k][f]); }); });
    res.nil.txval = r2(res.nil.txval);
    res.inter = [...res.inter].map(([k, e]) => ({ pos: k, txval: r2(e.txval), iamt: r2(e.iamt) })).filter((e) => e.txval || e.iamt);
    Object.keys(res.used).forEach((k) => { res.used[k] = r2(res.used[k]); });
    res.cashTotal = r2(res.cash.i + res.cash.c + res.cash.s);
    return res;
  }

  /** Flat rows of GSTR-1 (all tables one under another) for CSV. */
  function gstr1Rows(state, month) {
    const g = gstr1(state, month), f = (n) => r2(n).toFixed(2), rows = [];
    const sec = (t, head) => { if (rows.length) rows.push([]); rows.push([t]); rows.push(head); };
    const inv = (arr, withCtin, note) => arr.forEach((x) => x.itms.forEach((i) => rows.push([].concat(withCtin ? [x.gstin, x.party] : [x.party], [x.no, x.date, f(x.val), x.pos, i.rt, f(i.txval), f(i.iamt), f(i.camt), f(i.samt)], note ? [x.ref] : []))));
    rows.push(['GSTR-1 working', month, 'Generated from Sahara & Associates']);
    sec('4A/4B  B2B invoices (registered customers)', ['GSTIN', 'Customer', 'Invoice no', 'Date', 'Invoice value', 'Place of supply', 'Rate %', 'Taxable', 'IGST', 'CGST', 'SGST']); inv(g.b2b, true);
    sec('5  B2C Large (inter-state, unregistered, above 2.5 lakh)', ['Customer', 'Invoice no', 'Date', 'Invoice value', 'Place of supply', 'Rate %', 'Taxable', 'IGST', 'CGST', 'SGST']); inv(g.b2cl, false);
    sec('7  B2C Small (net of credit notes)', ['Supply', 'Place of supply', 'Rate %', 'Taxable', 'IGST', 'CGST', 'SGST']); g.b2cs.forEach((x) => rows.push([x.sply, x.pos, x.rt, f(x.txval), f(x.iamt), f(x.camt), f(x.samt)]));
    sec('9B  Credit notes - registered', ['GSTIN', 'Customer', 'Note no', 'Date', 'Note value', 'Place of supply', 'Rate %', 'Taxable', 'IGST', 'CGST', 'SGST', 'Against']); inv(g.cdnr, true, true);
    sec('9B  Credit notes - unregistered (B2CL)', ['Customer', 'Note no', 'Date', 'Note value', 'Place of supply', 'Rate %', 'Taxable', 'IGST', 'CGST', 'SGST', 'Against']); inv(g.cdnur, false, true);
    sec('8  Nil rated / exempt supplies', ['Description', 'Taxable value']); g.nil.forEach((x) => rows.push([x.label, f(x.txval)]));
    sec('12  HSN summary', ['HSN/SAC', 'UQC', 'Quantity', 'Rate %', 'Total value', 'Taxable', 'IGST', 'CGST', 'SGST']); g.hsn.forEach((h) => rows.push([h.hsn, h.uqc, h.qty, h.rt, f(h.val), f(h.txval), f(h.iamt), f(h.camt), f(h.samt)]));
    sec('13  Documents issued', ['Document', 'From', 'To', 'Total', 'Cancelled']); g.docs.forEach((x) => rows.push([x.name, x.from, x.to, x.total, x.cancelled]));
    return rows;
  }

  function gstr3bRows(state, month) {
    const t = gstr3b(state, month), f = (n) => r2(n).toFixed(2);
    return [['GSTR-3B working', month, 'Generated from Sahara & Associates'], [],
      ['3.1  Outward supplies', 'Taxable value', 'IGST', 'CGST', 'SGST'],
      ['(a) Taxable supplies (net of credit notes)', f(t.out.txval), f(t.out.iamt), f(t.out.camt), f(t.out.samt)],
      ['(c) Nil rated / exempt', f(t.nil.txval), '', '', ''], [],
      ['3.2  Inter-state supplies to unregistered persons', 'Place of supply', 'Taxable value', 'IGST']].concat(t.inter.map((x) => ['', x.pos, f(x.txval), f(x.iamt)])).concat([[],
      ['4  Eligible ITC', 'Taxable value', 'IGST', 'CGST', 'SGST'],
      ['(A)(5) All other ITC (net of debit notes)', f(t.itc.txval), f(t.itc.iamt), f(t.itc.camt), f(t.itc.samt)],
      ['Brought forward from earlier months', '', f(t.open.i), f(t.open.c), f(t.open.s)],
      ['(B)(2) ITC not claimed (blocked)', f(t.inelig.txval), f(t.inelig.iamt), f(t.inelig.camt), f(t.inelig.samt)], [],
      ['6.1  Payment of tax', 'IGST', 'CGST', 'SGST', 'Total'],
      ['Tax payable', f(t.liab.i), f(t.liab.c), f(t.liab.s), f(t.liab.i + t.liab.c + t.liab.s)],
      ['Paid through ITC - IGST', f(t.used.ii), f(t.used.ic), f(t.used.is), ''],
      ['Paid through ITC - CGST', f(t.used.ci), f(t.used.cc), '', ''],
      ['Paid through ITC - SGST', f(t.used.si), '', f(t.used.ss), ''],
      ['Payable in cash', f(t.cash.i), f(t.cash.c), f(t.cash.s), f(t.cashTotal)],
      ['ITC carried forward', f(t.carry.i), f(t.carry.c), f(t.carry.s), f(t.carry.i + t.carry.c + t.carry.s)]]);
  }

  // ---------- bank reconciliation ----------
  /** Every posting on one ledger as a line the bank can clear. Opening balance is treated as already cleared. */
  function bankEntries(state, acctId, asOf) {
    const key = 'a:' + acctId, out = [];
    (state.vouchers || []).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0))).forEach((v) => {
      if (asOf && v.date > asOf) return;
      postingsOf(v).forEach((p, i) => { if (p.acct === key) out.push({ key: v.id + ':' + i, vid: v.id, date: v.date, no: v.no, type: v.type, refNo: v.refNo || '', dr: p.dr, cr: p.cr }); });
    });
    return out;
  }
  function reconSummary(state, acctId, asOf) {
    const acct = (state.accounts || []).find((a) => a.id === acctId) || {}, r = (state.recon && state.recon[acctId]) || {}, cl = r.cleared || {};
    const open = (acct.openingType === 'Cr' ? -1 : 1) * num(acct.opening), ents = bankEntries(state, acctId, asOf);
    const isCleared = (e) => cl[e.key] && cl[e.key] <= asOf;
    let books = open, depT = 0, chqT = 0;
    ents.forEach((e) => { books += e.dr - e.cr; if (!isCleared(e)) { depT += e.dr; chqT += e.cr; } });
    const bank = r2(books - depT + chqT);
    return { opening: r2(open), books: r2(books), uncDr: r2(depT), uncCr: r2(chqT), bank, entries: ents.map((e) => Object.assign({ cleared: cl[e.key] || '', done: !!isCleared(e) }, e)), stmtBal: r.stmtBal === undefined || r.stmtBal === '' ? null : num(r.stmtBal), diff: r.stmtBal === undefined || r.stmtBal === '' ? null : r2(num(r.stmtBal) - bank) };
  }

  const MON3 = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function parseDate(x) {
    const t = String(x == null ? '' : x).trim().replace(/\s+/g, ' ');
    if (!t) return '';
    let m, d, mo, y;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})[-/. ]([A-Za-z]{3})[A-Za-z]*[-/. ,]+(\d{2,4})/.exec(t))) { d = +m[1]; mo = MON3[m[2].toLowerCase()] || 0; y = +m[3]; }
    else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(t))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else return '';
    if (y < 100) y += 2000;
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return '';
    return y + '-' + pad(mo, 2) + '-' + pad(d, 2);
  }
  const parseAmt = (x) => { const t = String(x == null ? '' : x).replace(/[₹,\s]/g, '').replace(/^\((.*)\)$/, '-$1'); const n = parseFloat(t); return isNaN(n) ? 0 : n; };
  function csvRows(text) {
    const rows = []; let row = [], cur = '', q = false; const t = String(text).replace(/^\ufeff/, '');
    const delim = (t.split('\n')[0].match(/\t/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    row.push(cur); if (row.some((x) => x.trim() !== '')) rows.push(row);
    return rows;
  }
  /** Reads a bank statement CSV (any column order) into {date, desc, ref, dep, wd, bal} rows. */
  function parseStatement(text) {
    const rows = csvRows(text); let hi = -1, col = {};
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const h = rows[i].map((x) => x.trim().toLowerCase());
      const find = (re) => h.findIndex((x) => re.test(x));
      const d = find(/^(txn\s*date|transaction\s*date|value\s*date|post(ing)?\s*date|date)$|date/);
      const w = find(/withdraw|debit|dr\b|paid out|money out/), c = find(/deposit|credit|cr\b|paid in|money in/), a = find(/^amount|amount\s*\(|txn amount/);
      if (d >= 0 && (w >= 0 || c >= 0 || a >= 0)) {
        hi = i; col = { date: d, wd: w, dep: c, amt: a, desc: find(/narration|description|particular|remark|details/), ref: find(/chq|cheque|ref|utr|instrument/), bal: find(/balance/), type: find(/^(dr\/cr|type|cr\/dr)$/) };
        break;
      }
    }
    if (hi < 0) return { rows: [], error: 'Could not find the Date and Debit/Credit columns in this file.' };
    const out = [];
    rows.slice(hi + 1).forEach((r) => {
      const date = parseDate(r[col.date]); if (!date) return;
      let wd = col.wd >= 0 ? Math.abs(parseAmt(r[col.wd])) : 0, dep = col.dep >= 0 ? Math.abs(parseAmt(r[col.dep])) : 0;
      if (col.amt >= 0 && !wd && !dep) {
        const a = parseAmt(r[col.amt]), ty = col.type >= 0 ? String(r[col.type]).trim().toLowerCase() : '';
        if (/^(dr|d|debit|w)/.test(ty)) wd = Math.abs(a); else if (/^(cr|c|credit|dep)/.test(ty)) dep = Math.abs(a); else if (a < 0) wd = -a; else dep = a;
      }
      if (!wd && !dep) return;
      out.push({ date, desc: col.desc >= 0 ? String(r[col.desc] || '').trim() : '', ref: col.ref >= 0 ? String(r[col.ref] || '').trim() : '', dep: r2(dep), wd: r2(wd), bal: col.bal >= 0 && String(r[col.bal] || '').trim() !== '' ? parseAmt(r[col.bal]) : null });
    });
    return { rows: out, error: out.length ? '' : 'No transactions found in this file.' };
  }
  /** Pairs statement lines with ledger entries of the same amount and side, nearest date first (cheque numbers win). */
  function matchStatement(entries, stmt, days) {
    days = days == null ? 7 : days;
    const used = new Set(), matched = [], un = [];
    const free = entries.filter((e) => !e.done);
    stmt.forEach((s, si) => {
      const amt = s.dep || s.wd, isDep = !!s.dep; let best = null, bs = 1e9;
      free.forEach((e) => {
        if (used.has(e.key) || (isDep ? e.dr : e.cr) !== amt) return;
        const dd = Math.abs(daysBetween(e.date, s.date));
        const refHit = e.refNo && s.ref + ' ' + s.desc !== ' ' && (String(s.ref + ' ' + s.desc).toLowerCase().includes(String(e.refNo).toLowerCase()));
        if (dd > days && !refHit) return;
        const sc = (refHit ? -100 : 0) + dd;
        if (sc < bs) { bs = sc; best = e; }
      });
      if (best) { used.add(best.key); matched.push({ si, key: best.key, date: s.date }); } else un.push(si);
    });
    return { matched, unmatched: un };
  }

  // ---------- fixed assets & depreciation ----------
  /** Year-by-year schedule for one asset up to financial year `upto`. WDV: rate on the written-down value, SLM: rate on (cost - residual). Part-year assets are pro-rated by days. */
  function assetSchedule(asset, upto, booksFrom) {
    const cost = num(asset.cost), res = Math.max(0, num(asset.residual)), rate = num(asset.rate) / 100, rows = [];
    if (!asset.purchaseDate || !(cost > 0)) return rows;
    const first = Math.max(fyStartYear(asset.purchaseDate), booksFrom ? fyStartYear(booksFrom) : 0);
    let wdv = cost - num(asset.accDep);
    for (let y = first; y <= upto; y++) {
      const r = fyRange(y), start = asset.purchaseDate > r.from ? asset.purchaseDate : r.from;
      let end = asset.disposedDate && asset.disposedDate < r.to ? asset.disposedDate : r.to;
      if (asset.disposedDate && asset.disposedDate < r.from) break;
      const yd = daysBetween(r.from, r.to) + 1, used = start > end ? 0 : daysBetween(start, end) + 1, f = used / yd;
      let dep = asset.method === 'SLM' ? (cost - res) * rate * f : (y === first && asset.purchaseDate >= r.from ? cost : wdv) * rate * f;
      dep = Math.max(0, Math.min(dep, wdv - res)); dep = r2(dep);
      rows.push({ sy: y, open: r2(wdv), dep, close: r2(wdv - dep), days: used });
      wdv = r2(wdv - dep);
    }
    return rows;
  }
  /** Register for one year: opening / addition / depreciation / closing book value per asset, plus depreciation already posted. */
  function assetRegister(state, sy) {
    const posted = (state.vouchers || []).filter((v) => v.type === 'journal' && v.dep && v.dep.sy === sy);
    const postedAmt = new Map(); posted.forEach((v) => (v.dep.items || []).forEach((i) => postedAmt.set(i.assetId, (postedAmt.get(i.assetId) || 0) + num(i.amt))));
    const rows = (state.assets || []).map((a) => {
      const sch = assetSchedule(a, sy, state.booksFrom), cur = sch.find((x) => x.sy === sy), prev = sch.filter((x) => x.sy < sy).reduce((t, x) => t + x.dep, 0);
      const inYear = a.purchaseDate >= fyRange(sy).from && a.purchaseDate <= fyRange(sy).to;
      return { asset: a, cost: num(a.cost), accOpen: r2(num(a.accDep) + prev), dep: cur ? cur.dep : 0, open: cur ? cur.open : 0, close: cur ? cur.close : (a.purchaseDate > fyRange(sy).to ? 0 : r2(num(a.cost) - num(a.accDep) - prev)), added: inYear, posted: r2(postedAmt.get(a.id) || 0), active: !!cur };
    });
    return { rows, posted, total: r2(rows.reduce((t, r) => t + r.dep, 0)), totalPosted: r2(rows.reduce((t, r) => t + r.posted, 0)) };
  }
  /** The journal that books the year's depreciation: Dr Depreciation, Cr each asset ledger. */
  function buildDepreciationJournal(state, sy, date, no) {
    const reg = assetRegister(state, sy), items = reg.rows.filter((r) => r.dep > 0.004 && r.posted === 0 && r.asset.acct).map((r) => ({ assetId: r.asset.id, amt: r.dep }));
    if (!items.length) return null;
    const by = new Map(); items.forEach((i) => { const a = state.assets.find((x) => x.id === i.assetId); by.set(a.acct, r2((by.get(a.acct) || 0) + i.amt)); });
    const total = r2(items.reduce((t, i) => t + i.amt, 0));
    const entries = [{ acct: 'a:depreciation', dr: total, cr: 0 }].concat([...by].map(([acct, amt]) => ({ acct: 'a:' + acct, dr: 0, cr: amt })));
    return { id: 'v' + uid(), ts: Date.now(), type: 'journal', date, no, entries, narration: 'Depreciation for FY ' + fyLabel(sy), dep: { sy, items } };
  }

  // ---------- misc ----------
  const PREFIX = { sale: 'INV', purchase: 'PUR', receipt: 'RCT', payment: 'PAY', expense: 'EXP', contra: 'CNT', cnote: 'CN', dnote: 'DN', journal: 'JV' };
  const TYPE_LABEL = { sale: 'Sales', purchase: 'Purchase', receipt: 'Receipt', payment: 'Payment', expense: 'Expense', contra: 'Contra', cnote: 'Credit Note', dnote: 'Debit Note', journal: 'Journal' };

  function nextNo(state, type, date) {
    const sy = fyStartYear(date), { from, to } = fyRange(sy);
    let max = 0;
    state.vouchers.forEach((v) => {
      if (v.type !== type || v.date < from || v.date > to) return;
      const m = /(\d+)$/.exec(v.no || ''); if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    const prefix = type === 'sale' ? (state.company.invPrefix || 'INV') : PREFIX[type];
    return prefix + '/' + fyLabel(sy) + '/' + pad(max + 1, 4);
  }

  // ---------- purchase orders (kept apart from vouchers: no effect on accounts, stock or GST) ----------
  function nextPoNo(state, date) {
    const sy = fyStartYear(date), { from, to } = fyRange(sy);
    let max = 0;
    (state.pos || []).forEach((o) => {
      if (o.type === 'quote' || o.date < from || o.date > to) return;
      const m = /(\d+)$/.exec(o.no || ''); if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return 'PO/' + fyLabel(sy) + '/' + pad(max + 1, 4);
  }
  // ---------- quotations (stored beside purchase orders, type 'quote'; no effect on accounts, stock or GST) ----------
  function nextQuoteNo(state, date) {
    const sy = fyStartYear(date), { from, to } = fyRange(sy);
    let max = 0;
    (state.pos || []).forEach((o) => {
      if (o.type !== 'quote' || o.date < from || o.date > to) return;
      const m = /(\d+)$/.exec(o.no || ''); if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return 'QT/' + fyLabel(sy) + '/' + pad(max + 1, 4);
  }
  function buildQuote(state, base) { return buildInvoice(state, Object.assign({}, base, { type: 'quote' })); }
  function validateQuote(state, o) {
    const e = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date || '')) e.push('Enter a valid quotation date.');
    if (o.expected && !/^\d{4}-\d{2}-\d{2}$/.test(o.expected)) e.push('Enter a valid "valid until" date.');
    else if (o.expected && o.date && o.expected < o.date) e.push('"Valid until" cannot be before the quotation date.');
    if (!o.no) e.push('Quotation number is required.');
    else if ((state.pos || []).some((x) => x.no === o.no && x.id !== o.id)) e.push('Number ' + o.no + ' is already used. Change it.');
    if (!o.partyId) e.push('Select a customer.');
    if (!(o.lines || []).some((l) => num(l.qty) > 0)) e.push('Add at least one item with quantity.');
    return e;
  }
  /** Open / Accepted / Rejected / Expired / Converted. */
  function quoteStatus(q, todayStr) {
    if (q.state === 'converted') return 'Converted';
    if (q.state === 'accepted') return 'Accepted';
    if (q.state === 'rejected') return 'Rejected';
    if (q.expected && todayStr && q.expected < todayStr) return 'Expired';
    return 'Open';
  }
  function buildPO(state, base) { return buildInvoice(state, Object.assign({}, base, { type: 'po' })); }
  function validatePO(state, o) {
    const e = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date || '')) e.push('Enter a valid PO date.');
    if (o.expected && !/^\d{4}-\d{2}-\d{2}$/.test(o.expected)) e.push('Enter a valid expected delivery date.');
    else if (o.expected && o.date && o.expected < o.date) e.push('Expected delivery cannot be before the PO date.');
    if (!o.no) e.push('PO number is required.');
    else if ((state.pos || []).some((x) => x.no === o.no && x.id !== o.id)) e.push('PO number ' + o.no + ' is already used. Change it.');
    if (!o.partyId) e.push('Select a supplier.');
    if (!(o.lines || []).some((l) => num(l.qty) > 0)) e.push('Add at least one item with quantity.');
    return e;
  }
  /** How much of a PO has arrived, from the purchase bills raised against it (matched by item name). */
  function poProgress(state, o) {
    const got = new Map();
    state.vouchers.forEach((v) => { if (v.type === 'purchase' && v.poId === o.id) (v.lines || []).forEach((l) => { const k = itemKey(l.desc); got.set(k, (got.get(k) || 0) + num(l.qty)); }); });
    let ordered = 0, received = 0;
    const lines = (o.lines || []).map((l) => {
      const k = itemKey(l.desc), ord = num(l.qty), have = got.get(k) || 0, take = Math.min(have, ord);
      got.set(k, have - take); ordered += ord; received += take;
      return { desc: l.desc, ordered: ord, received: r2(take), pending: r2(ord - take) };
    });
    const bills = state.vouchers.filter((v) => v.type === 'purchase' && v.poId === o.id);
    let status = 'Open';
    if (o.state === 'cancelled') status = 'Cancelled';
    else if (ordered > 0 && received >= ordered - 1e-9) status = 'Received';
    else if (o.state === 'closed') status = 'Closed';
    else if (received > 0) status = 'Partly received';
    return { lines, ordered: r2(ordered), received: r2(received), pct: ordered ? Math.round(received * 100 / ordered) : 0, status, bills, live: status === 'Open' || status === 'Partly received' };
  }

  const settleOf = (v) => r2(num(v.amount) + num(v.tds));
  const voucherAmount = (v) => (v.type === 'journal' ? r2((v.entries || []).reduce((s, e) => s + num(e.dr), 0)) : v.type === 'sale' || v.type === 'purchase' || v.type === 'expense' || v.type === 'cnote' || v.type === 'dnote' ? num(v.total) : num(v.amount));

  // ---------- closing the books (period lock) ----------
  // state.lockedUpto = 'YYYY-MM-DD': no voucher dated on or before it can be added, changed or deleted until an admin reopens the books.
  const fmtLockDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? (+m[3]) + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1] : String(d || ''); };
  function isLocked(state, date) { const u = state && state.lockedUpto; return !!(u && date && String(date) <= u); }
  const lockText = (state, what) => 'Books are closed up to ' + fmtLockDate(state.lockedUpto) + '. ' + what + ' An admin must reopen the books (Setup > Company Profile) first.';
  /** Text if saving voucher v (it may replace an older copy with the same id) would touch a closed month, else ''. */
  function lockProblem(state, v) {
    if (!state || !state.lockedUpto || !v) return '';
    const old = (state.vouchers || []).find((x) => x.id === v.id);
    if (isLocked(state, v.date) || (old && isLocked(state, old.date))) return lockText(state, 'An entry dated up to then cannot be added or changed.');
    return '';
  }
  /** Text if deleting voucher id would touch a closed month (the entry itself, or an entry matched to it), else ''. */
  function lockDeleteProblem(state, id) {
    if (!state || !state.lockedUpto) return '';
    const v = (state.vouchers || []).find((x) => x.id === id); if (!v) return '';
    if (isLocked(state, v.date)) return lockText(state, 'This entry cannot be deleted.');
    const m = (state.vouchers || []).find((x) => isLocked(state, x.date) && (x.alloc || []).some((a) => a.ref === id));
    if (m) return lockText(state, (TYPE_LABEL[m.type] || 'An entry') + ' ' + m.no + ' in a closed month is matched to this entry, so it cannot be deleted.');
    return '';
  }
  /** Text if removing purchase order poId would change a purchase bill in a closed month, else ''. */
  function lockPoProblem(state, poId) {
    if (!state || !state.lockedUpto) return '';
    const v = (state.vouchers || []).find((x) => x.poId === poId && isLocked(state, x.date));
    return v ? lockText(state, 'Purchase bill ' + v.no + ' in a closed month is linked to this order.') : '';
  }
  /** Text if renaming an item would rewrite a voucher in a closed month, else ''. */
  function lockItemProblem(state, itemName) {
    if (!state || !state.lockedUpto) return '';
    const k = itemKey(itemName);
    return (state.vouchers || []).some((x) => isLocked(state, x.date) && (x.lines || []).some((l) => itemKey(l.desc) === k)) ? lockText(state, 'This item is used in closed months, so it cannot be renamed.') : '';
  }

  function validateVoucher(state, v) {
    const e = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || '')) e.push('Enter a valid date.');
    { const lk = lockProblem(state, v); if (lk) e.push(lk); }
    if (!v.no) e.push('Voucher number is required.');
    else if (state.vouchers.some((x) => x.type === v.type && x.no === v.no && x.id !== v.id)) e.push('Voucher number ' + v.no + ' is already used. Change it.');
    if (v.type === 'journal') {
      const en = (v.entries || []).filter((x) => x.acct && (num(x.dr) || num(x.cr)));
      if (en.length < 2) e.push('A journal needs at least two lines.');
      const d = r2(en.reduce((s, x) => s + num(x.dr), 0)), c = r2(en.reduce((s, x) => s + num(x.cr), 0));
      if (Math.abs(d - c) > 0.004) e.push('Debit (' + d + ') and credit (' + c + ') are not equal.');
      if (en.some((x) => num(x.dr) && num(x.cr))) e.push('A line cannot have both debit and credit.');
    } else if (v.type === 'sale' || v.type === 'purchase' || v.type === 'cnote' || v.type === 'dnote') {
      if (!v.partyId) e.push('Select a ' + (v.type === 'sale' || v.type === 'cnote' ? 'customer' : 'supplier') + '.');
      if (!(v.lines || []).some((l) => num(l.qty) > 0 && num(l.rate) > 0)) e.push('Add at least one item with quantity and rate.');
      if (v.total <= 0) e.push((v.type === 'cnote' || v.type === 'dnote' ? 'Note' : 'Invoice') + ' total must be above zero.');
    } else if (v.type === 'receipt' || v.type === 'payment') {
      if (!v.counter) e.push('Select ' + (v.type === 'receipt' ? 'who paid you' : 'who you paid') + '.');
      if (!v.mode) e.push('Select cash or bank account.');
      if (!(num(v.amount) > 0)) e.push('Enter an amount above zero.');
      if (num(v.tds) < 0) e.push('TDS cannot be negative.');
      const used = (v.alloc || []).reduce((s, a) => s + num(a.amt), 0);
      if (used > settleOf(v) + 0.005) e.push('Allocated bills exceed the amount (including TDS).');
    } else if (v.type === 'expense') {
      if (!v.head) e.push('Select an expense head.');
      if (!v.paidFrom) e.push('Select how it was paid.');
      if (!(num(v.amount) > 0)) e.push('Enter an amount above zero.');
    } else if (v.type === 'contra') {
      if (!v.from || !v.to) e.push('Select both accounts.');
      else if (v.from === v.to) e.push('From and To accounts must differ.');
      if (!(num(v.amount) > 0)) e.push('Enter an amount above zero.');
    }
    return e;
  }

  function numToWords(n) {
    n = r2(num(n));
    const rupees = Math.floor(n), paise = Math.round((n - rupees) * 100);
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = (x) => (x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : ''));
    const three = (x) => (x >= 100 ? ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + two(x % 100) : '') : two(x));
    const words = (x) => {
      if (x === 0) return 'Zero';
      const parts = [];
      const cr = Math.floor(x / 10000000); x %= 10000000;
      const la = Math.floor(x / 100000); x %= 100000;
      const th = Math.floor(x / 1000); x %= 1000;
      if (cr) parts.push(three(cr) + ' Crore');
      if (la) parts.push(two(la) + ' Lakh');
      if (th) parts.push(two(th) + ' Thousand');
      if (x) parts.push(three(x));
      return parts.join(' ');
    };
    return 'Rupees ' + words(rupees) + (paise ? ' and ' + words(paise) + ' Paise' : '') + ' Only';
  }

  function toCSV(rows) {
    return rows.map((r) => r.map((c) => { const s = c == null ? '' : String(c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  }

  // ---------- sample data (clearly demo) ----------

  // ---------- stock items ----------
  const itemKey = (name) => String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  /** Strong name key: ignores case, spaces, dashes, dots, commas and underscores, so "Basmati-Rice 25 kg" and "basmati rice 25kg" clash. */
  const nameKey = (name) => String(name || '').toLowerCase().replace(/[\s\-_.,]+/g, '');
  /** A party or ledger name that is already used by another party or ledger (they share the ledger list). Returns the clashing record or null. */
  function ledgerClash(state, name, selfId) {
    const k = nameKey(name); if (!k) return null;
    const a = (state.accounts || []).find((x) => x.id !== selfId && nameKey(x.name) === k);
    if (a) return { kind: 'ledger', name: a.name };
    const p = (state.parties || []).find((x) => x.id !== selfId && nameKey(x.name) === k);
    return p ? { kind: 'party', name: p.name } : null;
  }
  /** Find a stock item by exact name, a look-alike name, item code or barcode. */
  // One 6-digit code per item (100001, 100002, ...). Never reused, never two items on one code.
  function nextItemCode(state) {
    const used = new Set((state.items || []).map((i) => String(i.code || '').trim().toLowerCase()));
    let n = 100000;
    (state.items || []).forEach((i) => { const c = String(i.code || '').trim(); if (/^\d{6}$/.test(c) && +c > n) n = +c; });
    do { n += 1; } while (used.has(String(n)) && n < 999999);
    return String(n);
  }
  function ensureItemCode(state, it) { if (it && !String(it.code || '').trim()) { it.code = nextItemCode(state); return true; } return false; }
  function findItemLoose(state, text) {
    const t = String(text || '').trim(); if (!t) return null;
    const ex = findItem(state, t); if (ex) return ex;
    const k = nameKey(t), low = t.toLowerCase();
    return (state.items || []).find((i) => nameKey(i.name) === k || (i.code && String(i.code).toLowerCase() === low) || (i.barcode && String(i.barcode).toLowerCase() === low)) || null;
  }
  /** Message when this supplier bill number is already recorded for the same supplier, else ''. Any number of different bills a day is fine. */
  function dupVoucher(state, v) {
    if (v.type === 'purchase' && v.partyId && v.refNo) {
      const ref = String(v.refNo).trim().toLowerCase();
      const h = (state.vouchers || []).find((x) => x.id !== v.id && x.type === 'purchase' && x.partyId === v.partyId && String(x.refNo || '').trim().toLowerCase() === ref);
      if (h) return 'Supplier bill ' + v.refNo + ' is already recorded for this supplier as ' + h.no + '.';
    }
    return '';
  }
  const findItem = (state, name) => { const k = itemKey(name); return k ? (state.items || []).find((i) => itemKey(i.name) === k) : null; };
  /** Quantity movement per item: purchased, sold and stock in hand. exclude = voucher id to ignore (when editing). */
  const STOCK_TYPES = ['sale', 'purchase', 'cnote', 'dnote'];
  function itemStock(state, exclude) {
    const m = new Map();
    (state.items || []).forEach((i) => m.set(itemKey(i.name), { open: num(i.openQty), inQty: 0, outQty: 0 }));
    (state.vouchers || []).forEach((v) => {
      if (v.id === exclude || !STOCK_TYPES.includes(v.type) || v.stockEffect === false) return;
      (v.lines || []).forEach((l) => { const e = m.get(itemKey(l.desc)); if (!e) return; if (v.type === 'purchase' || v.type === 'cnote') e.inQty += lineQty(l); else e.outQty += lineQty(l); });
    });
    m.forEach((e) => { e.inQty = r2(e.inQty); e.outQty = r2(e.outQty); e.onHand = r2(e.open + e.inQty - e.outQty); });
    return m;
  }
  /** Item-wise stock movements: opening, then every purchase (in) and sale (out) in date order with a running balance. */
  function itemMoves(state, name) {
    const key = itemKey(name), it = findItem(state, name); let bal = it ? num(it.openQty) : 0; const open = bal, rows = [];
    (state.vouchers || []).filter((v) => STOCK_TYPES.includes(v.type) && v.stockEffect !== false).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0))).forEach((v) => {
      (v.lines || []).forEach((l) => {
        if (itemKey(l.desc) !== key) return;
        const q = lineQty(l), isIn = v.type === 'purchase' || v.type === 'cnote'; bal = r2(bal + (isIn ? q : -q));
        rows.push({ date: v.date, vid: v.id, type: v.type, no: v.type === 'purchase' ? (v.refNo || v.no) : v.no, partyId: v.partyId, inQty: isIn ? q : 0, outQty: isIn ? 0 : q, bal });
      });
    });
    return { open, rows, onHand: bal };
  }
  /** Add / refresh stock items from the lines of a sale or purchase. Returns true when the item list changed. */
  function syncItems(state, v, canon) {
    if (!v || (v.type !== 'sale' && v.type !== 'purchase')) return false;
    state.items = state.items || [];
    let changed = false;
    (v.lines || []).forEach((l) => {
      const name = String(l.desc || '').trim(); if (!name) return;
      const g = num(l.gst), exRate = v.taxMode === 'incl' ? r2(num(l.rate) / (1 + g / 100)) : r2(num(l.rate));
      let it = findItem(state, name) || (canon ? findItemLoose(state, name) : null);
      if (it && it.name !== name) { l.desc = it.name; changed = true; } // look-alike name, code or barcode: use the one item master
      if (!it) {
        it = { id: 'i' + uid(), name, code: nextItemCode(state), hsn: l.hsn || '', unit: l.unit || 'Nos', gst: g, saleRate: 0, purchaseRate: 0, openQty: 0 };
        state.items.push(it); changed = true;
      }
      if (!it.hsn && l.hsn) { it.hsn = l.hsn; changed = true; }
      if (v.trade === 'Wholesale' && num(l.per) > 0 && !num(it.pcsPerCarton)) { it.pcsPerCarton = num(l.per); changed = true; }
      if (v.trade === 'Wholesale' && num(l.mrp) > 0 && !num(it.mrp)) { it.mrp = num(l.mrp); changed = true; }
      // wholesale purchase: cost per piece is what we really paid after discounts and free pieces
      const effCost = v.trade === 'Wholesale' && v.type === 'purchase' && l.amount != null && lineQty(l) > 0 ? r2(num(l.amount) / lineQty(l)) : exRate;
      if (v.type === 'purchase' && effCost > 0 && it.purchaseRate !== effCost) { it.purchaseRate = effCost; changed = true; }
      if (v.type === 'sale' && exRate > 0 && !num(it.saleRate)) { it.saleRate = exRate; changed = true; }
    });
    return changed;
  }
  function syncAll(state) {
    let ch = false;
    (state.vouchers || []).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0))).forEach((v) => { if (syncItems(state, v)) ch = true; });
    return ch;
  }

  function sampleData(todayISO) {
    const st = defaultState(todayISO);
    const sy = fyStartYear(todayISO), start = fyRange(sy).from;
    const elapsed = Math.max(40, Math.min(300, daysBetween(start, todayISO)));
    const D = (d) => addDays(start, Math.min(elapsed, Math.floor(d * elapsed / 190)));
    st.company.name = 'Sahara & Associates';
    st.company.city = 'Dharuhera'; st.company.pin = '123106'; st.company.address = 'Sample address — edit in Company Profile';
    st.company.phone = '0000000000'; st.company.email = 'accounts@example.com';
    st.tax.gstin = '06AAAFS0000A1Z5'; st.tax.pan = 'AAAFS0000A';
    st.accounts.find((a) => a.id === 'cash').opening = 25000;
    st.accounts.find((a) => a.id === 'bank1').opening = 410000;
    st.accounts.find((a) => a.id === 'fixed').opening = 150000;
    const cap = st.accounts.find((a) => a.id === 'capital'); cap.opening = 946000; cap.openingType = 'Cr';
    st.stock.opening = 320000;
    const P = (name, type, gstin, stCode, city, opening, ot, credit, phone, person) => ({
      id: 'x' + uid(), name, type, gstin, pan: gstin ? gstin.slice(2, 12) : '', stateCode: stCode, state: stateName(stCode), city, address: 'Sample address', pin: '', phone, email: '', contactPerson: person,
      creditDays: credit, creditLimit: 500000, opening, openingType: ot, bankName: '', bankAcc: '', ifsc: '', notes: 'Sample party',
    });
    const c1 = P('Northstar Industries Pvt Ltd', 'Customer', '06AABCN4521K1Z7', '06', 'Gurugram', 125000, 'Dr', 30, '9800000001', 'Anil Verma');
    const c2 = P('Rao Engineering Works', 'Customer', '07AAGFR7766M1Z2', '07', 'New Delhi', 0, 'Dr', 45, '9800000002', 'S. Rao');
    const c3 = P('Bharat Auto Components', 'Customer', '09AAECB1190P1Z9', '09', 'Noida', 0, 'Dr', 30, '9800000003', 'Meena Gupta');
    const c4 = P('Kapoor Traders', 'Customer', '06AAAPK3345L1ZQ', '06', 'Rewari', 0, 'Dr', 15, '9800000004', 'R. Kapoor');
    const s1 = P('Shree Steel Suppliers', 'Supplier', '06AAJFS8812C1Z3', '06', 'Bahadurgarh', 84000, 'Cr', 30, '9800000011', 'M. Goyal');
    const s2 = P('Metro Packaging Co.', 'Supplier', '03AAKCM5502R1Z8', '03', 'Ludhiana', 0, 'Cr', 30, '9800000012', 'P. Singh');
    const s3 = P('Delta Power Tools', 'Supplier', '27AABCD9034N1ZB', '27', 'Pune', 0, 'Cr', 45, '9800000013', 'V. Kulkarni');
    st.parties.push(c1, c2, c3, c4, s1, s2, s3);
    let seq = 0;
    const push = (v) => { v.id = 'x' + uid() + seq; v.ts = Date.now() + (seq++); if (!v.no) v.no = nextNo(st, v.type, v.date); st.vouchers.push(v); return v; };
    const L = (desc, hsn, qty, unit, rate, disc, gst) => ({ desc, hsn, qty, unit, rate, disc, gst });
    const sale = (d, p, lines, extra) => push(buildInvoice(st, Object.assign({ type: 'sale', date: D(d), partyId: p.id, lines, dueDate: addDays(D(d), p.creditDays), narration: '' }, extra || {})));
    const buy = (d, p, lines, ref, extra) => push(buildInvoice(st, Object.assign({ type: 'purchase', date: D(d), partyId: p.id, lines, refNo: ref, itc: true, dueDate: addDays(D(d), p.creditDays), narration: '' }, extra || {})));
    const settle = (type, d, p, amount, mode, tds, ref) => {
      const date = D(d);
      const bills = partyBills(st, buildIndex(st), p.id, date).bills.filter((b) => b.side === (type === 'receipt' ? 'Dr' : 'Cr'));
      return push({ type, date, counter: 'p:' + p.id, mode, amount, tds: tds || 0, refNo: ref || '', narration: '', alloc: autoAllocate(bills, amount + (tds || 0)) });
    };
    const exp = (d, head, paidFrom, amount, gst, extra) => push(buildExpense(Object.assign({ type: 'expense', date: D(d), head: 'a:' + head, paidFrom, amount, gst, interstate: false, itc: gst > 0, narration: '' }, extra || {})));

    buy(3, s1, [L('MS Sheet 2mm (IS 2062)', '7208', 12, 'MT', 52000, 0, 18)], 'SS/0412');
    buy(8, s2, [L('Corrugated cartons 5-ply', '4819', 1200, 'Nos', 38, 0, 12)], 'MP/2291');
    sale(10, c1, [L('MS Sheet 2mm cut to size', '7208', 5, 'MT', 61500, 0, 18), L('Corrugated cartons 5-ply', '4819', 300, 'Nos', 52, 5, 12)], { refNo: 'PO-1182' });
    sale(18, c2, [L('Industrial power drill 750W', '8467', 24, 'Nos', 3450, 0, 18)]);
    exp(20, 'rent', 'a:bank1', 35000, 18);
    settle('receipt', 24, c1, 125000, 'a:bank1', 0, 'NEFT 88123');
    buy(30, s3, [L('Industrial power drill 750W', '8467', 70, 'Nos', 2580, 0, 18)], 'DP/7781');
    sale(38, c3, [L('MS Sheet 2mm cut to size', '7208', 4, 'MT', 62000, 2, 18)], { refNo: 'PO-5521' });
    exp(42, 'electricity', 'a:bank1', 8400, 0);
    push({ type: 'contra', date: D(45), from: 'a:cash', to: 'a:bank1', amount: 15000, refNo: '', narration: 'Cash deposited' });
    settle('payment', 48, s1, 400000, 'a:bank1', 0, 'RTGS 4410');
    sale(55, c4, [L('Corrugated cartons 5-ply', '4819', 800, 'Nos', 54, 0, 12), L('Industrial power drill 750W', '8467', 6, 'Nos', 3500, 0, 18)]);
    sale(70, c1, [L('MS Sheet 2mm cut to size', '7208', 5, 'MT', 61800, 0, 18)], { refNo: 'PO-1204' });
    exp(72, 'salary', 'a:bank1', 62000, 0);
    settle('receipt', 80, c2, 90000, 'a:bank1', 0, 'UPI 5521');
    buy(90, s1, [L('MS Sheet 2mm (IS 2062)', '7208', 10, 'MT', 52500, 0, 18)], 'SS/0577');
    settle('receipt', 96, c3, 200000, 'a:bank1', 2000, 'NEFT 90421');
    exp(100, 'telephone', 'a:cash', 1695, 18);
    sale(112, c2, [L('Industrial power drill 750W', '8467', 30, 'Nos', 3400, 0, 18)]);
    buy(118, s2, [L('Corrugated cartons 5-ply', '4819', 2000, 'Nos', 37, 0, 12)], 'MP/2410');
    settle('receipt', 120, c1, 300000, 'a:bank1', 0, 'RTGS 7731');
    settle('payment', 124, s3, 90000, 'a:bank1', 0, 'NEFT 2290');
    sale(135, c3, [L('MS Sheet 2mm cut to size', '7208', 4, 'MT', 62400, 0, 18)], { refNo: 'PO-5602' });
    exp(140, 'rent', 'a:bank1', 35000, 18);
    exp(150, 'travel', 'a:cash', 3200, 0);
    settle('receipt', 158, c4, 40000, 'a:cash', 0, '');
    sale(165, c1, [L('Corrugated cartons 5-ply', '4819', 1500, 'Nos', 53, 0, 12), L('Industrial power drill 750W', '8467', 10, 'Nos', 3450, 0, 18)]);
    push({ type: 'contra', date: D(170), from: 'a:bank1', to: 'a:cash', amount: 20000, refNo: '', narration: 'Cash withdrawn for petty expenses' });
    settle('payment', 174, s2, 40000, 'a:bank1', 0, 'UPI 7712');
    sale(180, c4, [L('Corrugated cartons 5-ply', '4819', 600, 'Nos', 54, 0, 12)]);
    sale(186, c2, [L('Industrial power drill 750W', '8467', 12, 'Nos', 3450, 0, 18)]);
    // sample purchase orders: one fully received through a bill, one waiting for delivery
    const po = (d, p, lines, extra) => { const o = buildPO(st, Object.assign({ id: 'x' + uid() + 'p' + st.pos.length, ts: Date.now() + st.pos.length, date: D(d), partyId: p.id, lines, state: 'open', narration: '' }, extra || {})); o.no = nextPoNo(st, o.date); st.pos.push(o); return o; };
    const po1 = po(86, s1, [L('MS Sheet 2mm (IS 2062)', '7208', 10, 'MT', 52500, 0, 18)], { expected: D(89), terms: 'Payment within 30 days of delivery' });
    st.vouchers.forEach((v) => { if (v.type === 'purchase' && v.refNo === 'SS/0577') v.poId = po1.id; });
    po(184, s3, [L('Industrial power drill 750W', '8467', 40, 'Nos', 2600, 0, 18)], { expected: addDays(todayISO, 7), terms: 'Delivery at our godown, Dharuhera', refNo: 'Quote DP/Q-318' });
    st.stock.closing[sy] = 520000;
    syncAll(st);
    const mv = itemStock(st);
    st.items.forEach((i) => { const m = mv.get(itemKey(i.name)); if (m && m.outQty > m.inQty) i.openQty = Math.ceil(m.outQty - m.inQty); });
    return st;
  }

  return {
    r2, num, uid, pad, STATES, stateName, GSTIN_RE, PAN_RE, GROUPS, GROUP_ORDER, isNominal, TYPE_LABEL, PREFIX,
    fyStartYear, fyRange, fyLabel, addDays, daysBetween, fyMonths, MONTHS, isLocked, lockProblem, lockDeleteProblem, lockPoProblem, lockItemProblem, fmtLockDate,
    itemKey, findItem, nextItemCode, ensureItemCode, nameKey, ledgerClash, findItemLoose, dupVoucher, itemStock, itemMoves, syncItems, syncAll, defaultAccounts, defaultState, calcLines, calcExpense, isInterstate, buildInvoice, buildExpense,
    postingsOf, buildIndex, nameOf, openingOf, sumRange, balanceAt, ledger,
    allocMap, partyBills, ageing, autoAllocate, partyKind,
    stockOpening, stockClosing, pnl, priorProfit, openingDifference, balanceSheet, trialBalance,
    nextQuoteNo, buildQuote, validateQuote, quoteStatus, ensureAccounts, bankEntries, reconSummary, parseDate, parseStatement, matchStatement, assetSchedule, assetRegister, buildDepreciationJournal, gstr1, gstr1Json, gstr1Rows, gstr3b, gstr3bRows, gstSummary, rateSummary, hsnSummary, nextNo, nextPoNo, lineQty, wsTotals, wsMetrics, packText, packParts, wsReport, buildPO, validatePO, poProgress, settleOf, voucherAmount, validateVoucher, numToWords, toCSV, sampleData,
  };
});
