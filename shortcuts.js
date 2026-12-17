/* Sahara & Associates: Tally-style keyboard shortcuts.
   F4-F9 open vouchers, Ctrl+Enter saves, Enter moves to the next field, Alt+G jumps to any page, F1 shows the list. */
(function () {
  'use strict';
  const A = window.A, { esc } = A.u;
  const VOUCHER = { F4: ['contra', 'Contra'], F5: ['payment', 'Payment'], F6: ['receipt', 'Receipt'], F7: ['journal', 'Journal'], F8: ['sale', 'Sale invoice'], F9: ['purchase', 'Purchase bill'] };
  const CTRLV = { F8: ['cnote', 'Credit note'], F9: ['dnote', 'Debit note'] };
  const ALTV = { o: ['po', 'Purchase order'], q: ['quote', 'Quotation'] };
  const NEWBTN = '[data-act="newV"],[data-act="newPO"],[data-act="newQuote"],[data-act="newParty"],[data-act="newItem"],[data-act="newAcct"]';
  const FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled])';

  const locked = () => !!document.getElementById('loginOv');
  const overlays = () => document.querySelectorAll('#modalRoot .ov');
  const topOv = () => { const o = overlays(); return o.length ? o[o.length - 1] : null; };
  const typing = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const route = () => (location.hash || '#dashboard').slice(1) || 'dashboard';

  function openVoucher(kind) {
    if (A.readOnly) { A.readOnlyNotice(); return; }
    if (topOv()) { A.toast('Pehle ye form save karein (Ctrl+Enter) ya band karein (Esc).'); return; }
    if (kind === 'po') A.newPO(); else if (kind === 'quote') { const b = document.querySelector('#newMenu [data-act="newQuote"]'); if (b) b.click(); }
    else A.newVoucher(kind);
  }

  // ---------- Go To (Alt+G) ----------
  function goItems() {
    const items = [];
    document.querySelectorAll('#nav a[data-r]').forEach((a) => items.push({ label: (a.querySelector('span') || a).textContent.trim(), hint: 'Page', run: () => { location.hash = '#' + a.dataset.r; } }));
    document.querySelectorAll('#newMenu button').forEach((b) => items.push({ label: 'New: ' + Array.from(b.childNodes).filter((n) => !(n.nodeType === 1 && n.classList.contains('mk'))).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim(), hint: 'Create', write: true, run: () => b.click() }));
    return items;
  }
  function openGoTo() {
    if (topOv()) return;
    const all = goItems(); let shown = all, sel = 0;
    const ov = A.openModal({ title: 'Go to', size: 'sm', body: '<input type="search" id="gtQ" placeholder="Page ya voucher ka naam likhein" autocomplete="off" aria-label="Go to"><div class="gtlist" id="gtList" role="listbox"></div>' });
    const q = ov.querySelector('#gtQ'), list = ov.querySelector('#gtList');
    const draw = () => { list.innerHTML = shown.length ? shown.map((it, i) => '<button type="button" class="gti' + (i === sel ? ' on' : '') + '" data-i="' + i + '" role="option"><span>' + esc(it.label) + '</span><small>' + it.hint + '</small></button>').join('') : '<p class="muted">Kuch nahi mila</p>'; const on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' }); };
    const go = (i) => { const it = shown[i]; if (!it) return; if (it.write && A.readOnly) { A.readOnlyNotice(); return; } A.closeModal(); it.run(); };
    q.addEventListener('input', () => { const t = q.value.trim().toLowerCase(); shown = t ? all.filter((it) => it.label.toLowerCase().includes(t)) : all; sel = 0; draw(); });
    q.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(sel); }
    });
    list.addEventListener('click', (e) => { const b = e.target.closest('.gti'); if (b) go(Number(b.dataset.i)); });
    draw(); q.focus();
  }

  // ---------- Help (F1) ----------
  const HELP = [
    ['Naya voucher', [['F4', 'Contra'], ['F5', 'Payment'], ['F6', 'Receipt'], ['F7', 'Journal'], ['F8', 'Sale invoice'], ['F9', 'Purchase bill'], ['Ctrl+F8', 'Credit note'], ['Ctrl+F9', 'Debit note'], ['Alt+O', 'Purchase order'], ['Alt+Q', 'Quotation'], ['Alt+C', 'Is page ka naya entry (voucher, party, item, ledger)']]],
    ['Form ke andar', [['Enter', 'Agle field par jao'], ['Ctrl+Enter ya Ctrl+S', 'Save'], ['Esc', 'Band karo']]],
    ['Kahin bhi', [['Alt+G ya Ctrl+K', 'Kisi bhi page par jao'], ['F2', 'Financial year badlo'], ['/', 'Search box par jao'], ['F1 ya ?', 'Ye list']]],
  ];
  function openHelp() {
    if (topOv()) return;
    A.openModal({ title: 'Keyboard shortcuts', size: 'md', body: HELP.map((g) => '<h3 class="kbh">' + g[0] + '</h3><table class="kbt"><tbody>' + g[1].map((r) => '<tr><td>' + r[0].split(' ya ').map((k) => '<kbd>' + esc(k) + '</kbd>').join(' ya ') + '</td><td>' + esc(r[1]) + '</td></tr>').join('') + '</tbody></table>').join('') + '<p class="muted">F5 ab refresh nahi karta (Payment kholta hai). Page refresh ke liye Ctrl+R use karein.</p>', foot: '<button type="button" class="btn pri" data-act="mClose">Close</button>' });
  }
  A.H.kbHelp = openHelp;

  // ---------- one key handler ----------
  document.addEventListener('keydown', (e) => {
    if (locked() || e.isComposing || e.repeat && e.key !== 'Enter') return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, alt = e.altKey, shift = e.shiftKey, t = e.target, ov = topOv();

    // Tally voucher keys
    if (/^F\d+$/.test(k) && !alt && !shift) {
      if (ctrl && CTRLV[k]) { e.preventDefault(); openVoucher(CTRLV[k][0]); return; }
      if (!ctrl && VOUCHER[k]) { e.preventDefault(); openVoucher(VOUCHER[k][0]); return; }
      if (!ctrl && k === 'F2') { e.preventDefault(); const s = document.getElementById('fySel'); if (s && !ov) { s.focus(); A.toast('Financial year: upar neeche key se chunein.'); } return; }
      if (!ctrl && k === 'F1') { e.preventDefault(); openHelp(); return; }
    }

    // save the open form
    if ((k === 'Enter' && ctrl) || (ctrl && !alt && (k === 's' || k === 'S'))) {
      e.preventDefault();
      if (ov && !ov.classList.contains('ovtop')) {
        const b = ov.querySelector('footer .btn.pri:not([disabled])');
        if (b && b.dataset.act !== 'mClose') { if (typing(document.activeElement)) document.activeElement.blur(); b.click(); }
      }
      return;
    }

    // jump anywhere
    if ((alt && !ctrl && (k === 'g' || k === 'G')) || (ctrl && !alt && !shift && (k === 'k' || k === 'K'))) { e.preventDefault(); openGoTo(); return; }

    // new entry on this page, purchase order, quotation
    if (alt && !ctrl && !shift && (k === 'c' || k === 'C')) {
      e.preventDefault();
      if (ov) return;
      if (A.readOnly) { A.readOnlyNotice(); return; }
      const b = route() === 'dashboard' ? null : Array.from(document.querySelectorAll('#view ' + NEWBTN.split(',').join(',#view '))).find(visible);
      if (b) b.click(); else A.toast('Is page par naya entry nahi hai. F8 se sale, F9 se purchase.');
      return;
    }
    if (alt && !ctrl && !shift && ALTV[k.toLowerCase()]) { e.preventDefault(); openVoucher(ALTV[k.toLowerCase()][0]); return; }

    // Enter moves to the next field inside a form
    if (k === 'Enter' && !ctrl && !alt && !shift && !e.defaultPrevented && ov && !ov.classList.contains('ovtop') && t && t.tagName !== 'TEXTAREA' && t.closest && t.closest('.dbody') && t.matches && t.matches('input,select') && !t.matches('[type=checkbox],[type=radio],[type=button],[type=file],[type=submit]') && t.id !== 'gtQ') {
      const fields = Array.from(ov.querySelectorAll('.dbody ' + FIELD.split(',').join(',.dbody '))).filter(visible);
      const i = fields.indexOf(t);
      if (i >= 0 && i < fields.length - 1) { e.preventDefault(); const n = fields[i + 1]; n.focus(); if (n.select && n.tagName === 'INPUT' && n.type !== 'date') { try { n.select(); } catch (x) { /* some input types cannot select */ } } }
      return;
    }

    // plain keys, only when not typing and nothing is open
    if (!ctrl && !alt && !typing(t) && !ov) {
      if (k === '/') { const s = document.querySelector('#view input[type=search]'); if (s) { e.preventDefault(); s.focus(); s.select(); } return; }
      if (k === '?') { e.preventDefault(); openHelp(); }
    }
  });

  // show the keys next to the New voucher menu items
  const KEY_OF = { sale: 'F8', purchase: 'F9', cnote: 'Ctrl+F8', dnote: 'Ctrl+F9', journal: 'F7', receipt: 'F6', payment: 'F5', contra: 'F4' };
  document.querySelectorAll('#newMenu button').forEach((b) => {
    const key = b.dataset.act === 'newPO' ? 'Alt+O' : b.dataset.act === 'newQuote' ? 'Alt+Q' : b.dataset.act === 'newV' ? KEY_OF[b.dataset.t] : '';
    if (key) b.insertAdjacentHTML('beforeend', '<kbd class="mk">' + key + '</kbd>');
  });
})();
