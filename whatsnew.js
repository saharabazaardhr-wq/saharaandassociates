/* Sahara & Associates: "What's new" release-note window.
   A small window at the bottom right whose text keeps scrolling from bottom to top.
   Notes come from CHANGELOG.md (released versions only), so every release updates it by itself. */
(function () {
  'use strict';
  const A = window.A, { esc } = A.u;
  const KEEP = 3; // latest versions shown

  function parse(md) {
    const out = []; let cur = null;
    md.split(/\r?\n/).forEach((ln) => {
      const h = ln.match(/^##\s+(\d+\.\d+\.\d+)\s*(?:\(([^)]*)\))?/);
      if (h) { cur = { v: h[1], date: h[2] || '', items: [] }; out.push(cur); return; }
      if (/^##\s/.test(ln)) { cur = null; return; } // Unreleased and anything else is skipped
      if (!cur) return;
      const b = ln.match(/^[-*]\s+(.*)$/);
      if (b) cur.items.push(b[1]);
      else if (ln.trim() && !/^#/.test(ln) && !cur.items.length) cur.items.push(ln.trim());
    });
    return out.slice(0, KEEP);
  }
  const plain = (t) => t.replace(/[`*_]/g, '');
  let notes = null, timer = null;

  async function load() {
    if (notes) return notes;
    try { const r = await fetch('CHANGELOG.md', { cache: 'no-cache' }); if (!r.ok) throw new Error('x'); notes = parse(await r.text()); }
    catch (e) { notes = []; }
    return notes;
  }

  function close() { const w = document.getElementById('wnWin'); if (w) w.remove(); }

  async function show() {
    if (document.getElementById('loginOv') || document.getElementById('wnWin')) return;
    const list = await load(); if (!list.length) return;
    const body = list.map((n) => '<h4>Version ' + esc(n.v) + (n.date ? ' · ' + esc(n.date) : '') + '</h4><ul>' + n.items.map((i) => '<li>' + esc(plain(i)) + '</li>').join('') + '</ul>').join('');
    const w = document.createElement('aside'); w.id = 'wnWin'; w.className = 'wn'; w.setAttribute('aria-label', 'What is new');
    w.innerHTML = '<header><b>★ What’s new · v' + esc(A.VERSION) + '</b><button type="button" class="wnx" aria-label="Close what is new">✕</button></header><div class="wnv"><div class="wnt">' + body + '</div></div><footer>Roke ke padhne ke liye mouse upar rakhein</footer>';
    document.body.appendChild(w);
    w.querySelector('.wnx').addEventListener('click', close);
    // scroll speed follows the text length (about 28 px a second)
    const t = w.querySelector('.wnt'), v = w.querySelector('.wnv');
    const px = t.offsetHeight + v.offsetHeight;
    t.style.animationDuration = Math.max(20, Math.round(px / 28)) + 's';
  }

  A.H.whatsNew = () => { close(); show(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const w = document.getElementById('wnWin'); if (w && !document.querySelector('.ov')) close(); } });

  // open once the app is ready, on every fresh start
  let tries = 0;
  timer = setInterval(() => { tries++; if (window.__booted === true) { clearInterval(timer); setTimeout(show, 1200); } else if (tries > 80) clearInterval(timer); }, 250);
})();
