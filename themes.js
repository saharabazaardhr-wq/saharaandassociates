/* Sahara & Associates: theme module.
   Look (palette): Classic, Fintech Clean, Aurora, Ivory & Gold, Teal Pro. Mode: Auto / Light / Dark.
   Saved on this device (localStorage "sa_theme"). index.html applies it before the page paints, so there is no flash.
   The palettes' CSS lives in themes.css; Classic is the original look in style.css. */
(function () {
  'use strict';
  const A = window.A, { esc } = A.u;
  const KEY = 'sa_theme';

  // id, name, line shown to the user, preview colours: [background, sidebar, card, accent, second], browser bar colour
  const PALETTES = [
    { id: 'classic', name: 'Classic', note: 'Original green sidebar, warm cream', pv: ['#f4eee4', '#1f4a3a', '#fcfaf5', '#23503f', '#e7a3a8'], bar: '#1f4a3a' },
    { id: 'fintech', name: 'Fintech Clean', note: 'White cards, thin borders, indigo', pv: ['#f6f7fb', '#ffffff', '#ffffff', '#4f46e5', '#a5b4fc'], bar: '#4f46e5' },
    { id: 'aurora', name: 'Aurora', note: 'Soft gradient, frosted glass cards', pv: ['#eaf1ff', '#f6f3ff', '#ffffffb3', '#5b6cf0', '#ff9bb3'], bar: '#5b6cf0' },
    { id: 'ivory', name: 'Ivory & Gold', note: 'Premium ivory, navy and gold lines', pv: ['#faf6ec', '#fffdf8', '#fffdf8', '#1f3a7a', '#c9a24a'], bar: '#1f3a7a' },
    { id: 'teal', name: 'Teal Pro', note: 'Crisp teal, colour bar on each card', pv: ['#f1f8f8', '#f9fdfc', '#ffffff', '#0f9b8e', '#f08a7e'], bar: '#0f9b8e' },
  ];
  const MODES = [['auto', 'Auto (device)'], ['light', 'Light'], ['dark', 'Dark']];
  const ids = PALETTES.map((p) => p.id);

  function read() {
    let t = {}; try { t = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { t = {}; }
    return { p: ids.includes(t.p) ? t.p : 'classic', m: ['auto', 'light', 'dark'].includes(t.m) ? t.m : 'auto' };
  }
  function write(t) { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) { /* private mode: still applies for this visit */ } }

  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const dark = (m) => m === 'dark' || (m === 'auto' && !!(mq && mq.matches));

  function apply(t) {
    const r = document.documentElement;
    if (t.p === 'classic') r.removeAttribute('data-palette'); else r.setAttribute('data-palette', t.p);
    const d = dark(t.m);
    r.setAttribute('data-theme', d ? 'dark' : 'light');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', d ? '#0d1612' : (PALETTES.find((p) => p.id === t.p) || PALETTES[0]).bar);
  }
  A.theme = { get: read, apply, palettes: PALETTES };
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { const t = read(); if (t.m === 'auto') { apply(t); if (A.render) A.render(); } });

  function preview(p) {
    const [bg, side, card, acc, two] = p.pv;
    return '<span class="thp" style="background:' + bg + '"><i class="thps" style="background:' + side + ';border-right:1px solid rgba(0,0,0,.08)"></i>'
      + '<b class="thpc" style="background:' + card + ';border-top:3px solid ' + acc + '"></b><b class="thpc" style="background:' + card + ';border-top:3px solid ' + two + '"></b>'
      + '<u class="thpb" style="background:' + acc + '"></u></span>';
  }

  function body() {
    const t = read();
    return '<p class="muted thnote">Look chuniye, turant lag jayega. Ye sirf is device par save hota hai. Print aur PDF par asar nahi padta.</p>'
      + '<div class="thgrid" role="radiogroup" aria-label="Look">' + PALETTES.map((p) =>
        '<button type="button" class="thc' + (t.p === p.id ? ' on' : '') + '" role="radio" aria-checked="' + (t.p === p.id) + '" data-act="themePick" data-v="' + p.id + '">'
        + preview(p) + '<span class="thn">' + esc(p.name) + (t.p === p.id ? ' <em>✓</em>' : '') + '</span><span class="thd">' + esc(p.note) + '</span></button>').join('') + '</div>'
      + '<h3 class="thh">Mode</h3><div class="segs" role="radiogroup" aria-label="Mode">' + MODES.map((m) =>
        '<button type="button" class="seg' + (t.m === m[0] ? ' on' : '') + '" role="radio" aria-checked="' + (t.m === m[0]) + '" data-act="themeMode" data-v="' + m[0] + '">' + m[1] + '</button>').join('') + '</div>'
      + '<p class="muted thnote">Dark mode mein ek hi dark look rehta hai (Look ka rang sirf Light mode mein dikhta hai).</p>';
  }

  function refreshModal() { const b = document.querySelector('.dlg .thgrid'); if (!b) return; const db = b.closest('.dbody'); if (db) db.innerHTML = body(); }
  function pick(patch) { const t = Object.assign(read(), patch); write(t); apply(t); refreshModal(); if (A.render) A.render(); }

  A.H.themeOpen = () => { if (document.querySelector('.dlg .thgrid')) return; A.openModal({ title: 'Theme', size: 'md', body: body() }); };
  A.H.themePick = (el) => pick({ p: el.dataset.v });
  A.H.themeMode = (el) => pick({ m: el.dataset.v });

  apply(read()); // keep in step with what index.html already applied
})();
