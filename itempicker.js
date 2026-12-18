/* Sahara & Associates: item picker for the Description box in bills, quotations, orders and notes.
   Type a few letters and a list of matching items opens right under the box (like Tally): name, HSN, stock and rate.
   Up/Down to move, Enter or a click to choose, Esc to close. Matches name first, then code, barcode, brand, group and HSN. */
(function () {
  'use strict';
  const A = window.A, esc = A.u.esc;
  let list = [], make = null, box = null, input = null, rows = [], hi = 0, LIMIT = 60;

  // forms.js hands the items over each time a voucher form opens
  A.itemPick = { set(items, maker) { list = items; make = maker || null; } };

  const norm = (s) => String(s == null ? '' : s).toLowerCase();
  const rank = (it, q, toks) => {
    const n = norm(it.name);
    if (!q) return 0;
    if (n.startsWith(q) || (q.length >= 3 && (norm(it.code).startsWith(q) || norm(it.barcode) === q))) return 0;
    if (toks.every((t) => n.split(/[\s\-_/.,()]+/).some((w) => w.startsWith(t)))) return 1;
    if (q.length >= 2 && toks.every((t) => n.includes(t))) return 2;
    const words = (n + ' ' + norm(it.code) + ' ' + norm(it.barcode) + ' ' + norm(it.brand) + ' ' + norm(it.group) + ' ' + norm(it.hsn)).split(/[\s\-_/.,()·]+/);
    if (toks.every((t) => words.some((w) => w.startsWith(t) || (t.length >= 3 && w.includes(t))))) return 3;
    return -1;
  };
  const find = (text) => {
    const q = norm(text).trim(), toks = q.split(/\s+/).filter(Boolean), out = [];
    list.forEach((it) => { const r = rank(it, q, toks); if (r >= 0) out.push([r, it]); });
    out.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, undefined, { numeric: true, sensitivity: 'base' }));
    return out.map((x) => x[1]);
  };
  const mark = (name, text) => {
    const q = text.trim(); if (!q) return esc(name);
    const i = norm(name).indexOf(norm(q));
    return i < 0 ? esc(name) : esc(name.slice(0, i)) + '<mark>' + esc(name.slice(i, i + q.length)) + '</mark>' + esc(name.slice(i + q.length));
  };
  const ensure = () => {
    if (box) return box;
    box = document.createElement('div'); box.id = 'itemPick'; box.className = 'ipick'; box.setAttribute('role', 'listbox'); box.hidden = true;
    box.addEventListener('mousedown', (e) => { e.preventDefault(); const r = e.target.closest('.ipr'); if (r) choose(+r.dataset.i); });
    box.addEventListener('mousemove', (e) => { const r = e.target.closest('.ipr'); if (r && +r.dataset.i !== hi) setHi(+r.dataset.i, false); });
    document.body.appendChild(box); return box;
  };
  const place = () => {
    if (!input || !box || box.hidden) return;
    const r = input.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    const w = Math.min(Math.max(r.width, 460), vw - 16), left = Math.max(8, Math.min(r.left, vw - w - 8));
    const below = vh - r.bottom - 10, above = r.top - 10, up = below < 200 && above > below;
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;     // phone view zooms the page
    box.style.width = (w / z) + 'px'; box.style.left = (left / z) + 'px';
    box.style.maxHeight = (Math.max(140, Math.min(320, up ? above : below)) / z) + 'px';
    if (up) { box.style.top = ''; box.style.bottom = ((vh - r.top + 4) / z) + 'px'; } else { box.style.bottom = ''; box.style.top = ((r.bottom + 4) / z) + 'px'; }
  };
  const close = () => { if (box) box.hidden = true; rows = []; };
  const setHi = (i, scroll) => {
    hi = i; box.querySelectorAll('.ipr').forEach((el, k) => { el.classList.toggle('on', k === i); el.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    if (scroll !== false) { const el = box.querySelector('.ipr.on'); if (el) el.scrollIntoView({ block: 'nearest' }); }
  };
  const draw = (showAll) => {
    ensure(); let text = input.value; if (showAll && list.some((it) => norm(it.name) === norm(text).trim())) text = '';
    const all = find(text), t = text.trim(); rows = all.slice(0, LIMIT);
    const head = rows.length ? '<div class="iph"><span>Item</span><span>HSN</span><span class="n">Stock</span><span class="n">Rate ₹</span></div>' : '<div class="ipn">' + (t ? 'No item matches “' + esc(t) + '”.' : 'No items yet.') + '</div>';
    box.innerHTML = head + rows.map((it, i) =>
      '<div class="ipr" role="option" data-i="' + i + '"><div class="ipm"><b>' + mark(it.name, text) + '</b>' + (it.code || it.brand || it.group ? '<small>' + (it.code ? '<span class="ipc">' + esc(it.code) + '</span>' : '') + (it.brand ? '<span class="ipb">' + esc(it.brand) + '</span>' : '') + (it.group ? '<span>' + esc(it.group) + '</span>' : '') + '</small>' : '') + '</div><span class="mono">' + esc(it.hsn || '–') + '</span><span class="n ' + (it.low ? 'bad' : '') + '">' + esc(it.kind === 'service' ? 'Service' : it.stock + ' ' + (it.unit || '')) + '</span><span class="n">' + (it.rate ? esc(A.u.fmt(it.rate)) : '–') + '</span></div>').join('')
      + (all.length > rows.length ? '<div class="ipn">' + (all.length - rows.length) + ' more. Type more letters to narrow down.</div>' : '')
      + (A.readOnly ? '' : '<div class="ipr ipnew" role="option" data-i="' + rows.length + '"><b>＋ New item' + (t ? ': “' + esc(t) + '”' : '') + '</b><small>Create it once with HSN, GST and rates. Next time it is found here.</small></div>');
    box.hidden = false;
    const cur = rows.findIndex((it) => norm(it.name) === norm(input.value).trim());
    setHi(rows.length ? (cur >= 0 ? cur : 0) : -1, cur > 0); place();
  };
  const createNew = () => {
    const inp = input, t = inp ? inp.value.trim() : ''; if (!inp) return; close();
    const exact = list.some((it) => norm(it.name) === norm(t));
    A.forms.item(null, exact ? {} : { name: t }, { onSaved: (rec) => {
      if (make) list.push(make(rec));
      inp.value = rec.name; inp.dispatchEvent(new Event('input', { bubbles: true }));
      const q = inp.closest('tr') && inp.closest('tr').querySelector('.ln-qty'); if (q) { q.focus(); q.select && q.select(); }
    } });
  };
  const choose = (i) => {
    if (i === rows.length) { if (!A.readOnly) createNew(); return; }
    const it = rows[i]; if (!it || !input) return;
    const inp = input; close();
    inp.value = it.name; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const q = inp.closest('tr') && inp.closest('tr').querySelector('.ln-qty'); if (q) { q.focus(); q.select && q.select(); }
  };
  const mine = (el) => el && el.classList && el.classList.contains('ln-desc') && el.closest('#invForm');
  document.addEventListener('focusin', (e) => { if (mine(e.target)) { input = e.target; draw(true); } else if (box && !box.hidden && !(box.contains(e.target))) close(); });
  document.addEventListener('input', (e) => { if (mine(e.target)) { input = e.target; draw(); } });
  document.addEventListener('click', (e) => { if (mine(e.target) && box && box.hidden) { input = e.target; draw(); } });
  document.addEventListener('keydown', (e) => {
    if (!box || box.hidden || !mine(e.target)) return;
    const k = e.key;
    const total = rows.length + (A.readOnly ? 0 : 1);
    if (k === 'ArrowDown' || k === 'ArrowUp') { if (total) { e.preventDefault(); e.stopImmediatePropagation(); setHi((hi + (k === 'ArrowDown' ? 1 : -1) + total) % total); } }
    else if (k === 'Enter') { if (hi >= 0 && hi <= rows.length && (hi < rows.length || !A.readOnly)) { e.preventDefault(); e.stopImmediatePropagation(); choose(hi); } else { const q = input.value.trim() && input.closest('tr').querySelector('.ln-qty'); close(); if (q) { e.preventDefault(); e.stopImmediatePropagation(); q.focus(); q.select && q.select(); } } }
    else if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    else if (k === 'Tab') close();
  }, true);
  document.addEventListener('focusout', (e) => { if (mine(e.target)) setTimeout(() => { if (!mine(document.activeElement)) close(); }, 120); });
  window.addEventListener('resize', place);
  document.addEventListener('scroll', place, true);
})();
