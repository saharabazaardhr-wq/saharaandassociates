/* Sahara & Associates: keeps the screen up to date with the server.
   - every minute (and when you come back to the app, or the internet returns) the books are read again from the server;
   - on a phone, pull the page down from the top to refresh; there is also a Refresh button in the top bar;
   - nothing is replaced while a form is open, a field is being typed in, or a save is still going on;
   - when a newer version of the app has been installed, a bar offers "Update now". */
(function () {
  'use strict';
  const A = window.A;
  const EVERY = 60 * 1000, BACK_AFTER = 20 * 1000, PULL_AT = 60;
  const sync = A.sync = { last: 0, busy: false, snap: '', seqAtApply: -1 };

  // same data, same text: object keys are sorted so the order the server returns them in does not matter
  const canon = (v) => {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  };
  const byId = (a) => a.slice().sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const signature = (R) => canon([R.meta, byId(R.parties), byId(R.pos), byId(R.vouchers)]);

  const modalOpen = () => !!document.querySelector('#modalRoot .ov, #modalRoot .dlg');
  const typing = () => { const e = document.activeElement; return !!(e && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && e.closest('#view, #modalRoot')); };

  /** Why a refresh cannot happen right now ('' = it can). */
  function why(manual) {
    const S = A.S, st = A.store;
    if (!S || S.demo) return 'This is sample data, nothing to refresh.';
    if (!st || st.mode !== 'cloud' || st.kind !== 'server' || !st.base) return 'Your books are saved only in this browser, so there is nothing to refresh from the server.';
    if (st.pending > 0) return 'Saving is still going on. Try again in a moment.';
    if (st.failed > 0) return 'Some changes were not saved yet. Reload the page after checking them.';
    if (modalOpen()) return 'Close the open form first.';
    if (A.ui && A.ui.tally) return 'Finish the Tally import first.';
    if (!manual && (document.hidden || typing())) return 'busy';
    return '';
  }

  function spin(on) { const b = document.getElementById('refreshBtn'); if (b) b.classList.toggle('spin', !!on); }

  function apply(R) {
    const S = A.S, m = R.meta;
    Object.assign(S, {
      booksFrom: m.booksFrom || S.booksFrom, company: m.company || S.company, tax: m.tax || S.tax, accounts: (m.accounts && m.accounts.length) ? m.accounts : S.accounts,
      stock: m.stock || S.stock, items: m.items || [], recon: m.recon || {}, assets: m.assets || [], lockedUpto: m.lockedUpto || '', lockLog: m.lockLog || [],
      parties: R.parties, pos: R.pos, vouchers: R.vouchers,
    });
    A.store.shardOf = R.shardOf;
    A.store.writeLocal(S);
    const main = document.getElementById('main'), y = main ? main.scrollTop : 0;
    if (A.fyList().indexOf(A.ui.fy) < 0) A.ui.fy = A.fyList()[A.fyList().length - 1];
    A.refresh();
    if (main) main.scrollTop = y;
  }

  sync.run = async function (manual) {
    if (sync.busy) return;
    const w = why(manual);
    if (w) { if (manual && w !== 'busy') A.toast(w); return; }
    sync.busy = true; spin(true);
    const seq = A.store.seq || 0;
    try {
      const R = await A.store.fetchRemote();
      if (!R) { if (manual) A.toast('Nothing to refresh yet.'); return; }
      // something was saved, opened or typed while we were reading: leave the screen alone, the next round will catch up
      if ((A.store.seq || 0) !== seq || why(manual)) { if (manual) A.toast('Something changed while loading. Pull down again.'); return; }
      const sig = signature(R);
      if (sig === sync.snap && (A.store.seq || 0) === sync.seqAtApply) { if (manual) A.toast('Already up to date'); return; }
      apply(R);
      sync.snap = sig; sync.seqAtApply = A.store.seq || 0;
      if (manual) A.toast('Updated');
    } catch (e) {
      if (manual) A.toast('Could not refresh. Check the internet and try again.', 'bad');
    } finally {
      sync.busy = false; sync.last = Date.now(); spin(false);
      const s = document.getElementById('saveStat'); if (s) s.title = 'Last refreshed ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (manual) checkVersion();
  };
  A.H.syncNow = () => sync.run(true);

  // ---- automatic refresh ----
  function tick() { if (!document.hidden) { sync.run(false); checkVersion(); } }
  function start() {
    setInterval(tick, EVERY);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - sync.last > BACK_AFTER) { sync.run(false); checkVersion(); } });
    window.addEventListener('online', () => sync.run(false));
    window.addEventListener('focus', () => { if (Date.now() - sync.last > BACK_AFTER) sync.run(false); });
  }

  // ---- pull down from the top to refresh (phones) ----
  function pull() {
    const main = document.getElementById('main'); if (!main) return;
    const bar = document.createElement('div'); bar.id = 'ptr'; bar.setAttribute('aria-hidden', 'true'); bar.textContent = 'Pull down to refresh'; document.body.appendChild(bar);
    let y0 = null, dist = 0;
    const reset = () => { y0 = null; dist = 0; bar.classList.remove('on'); bar.style.transform = ''; };
    main.addEventListener('touchstart', (e) => { y0 = (main.scrollTop <= 0 && e.touches.length === 1 && !modalOpen()) ? e.touches[0].clientY : null; dist = 0; }, { passive: true });
    main.addEventListener('touchmove', (e) => {
      if (y0 == null) return;
      const dy = e.touches[0].clientY - y0;
      if (dy <= 0 || main.scrollTop > 0) { reset(); return; }
      dist = Math.min(dy * 0.5, 90);
      bar.classList.add('on'); bar.style.transform = 'translate(-50%, ' + Math.round(dist - 40) + 'px)';
      bar.textContent = dist >= PULL_AT ? 'Release to refresh' : 'Pull down to refresh';
    }, { passive: true });
    const end = () => { const go = y0 != null && dist >= PULL_AT; reset(); if (go) sync.run(true); };
    main.addEventListener('touchend', end, { passive: true });
    main.addEventListener('touchcancel', reset, { passive: true });
  }

  // ---- a newer version of the app was installed in the background ----
  function showUpdate() {
    if (document.getElementById('updBar')) return;
    const b = document.createElement('div'); b.id = 'updBar'; b.setAttribute('role', 'status');
    b.innerHTML = '<span>A new version of the app is ready.</span><button type="button" class="btn sm pri">Update now</button>';
    b.querySelector('button').addEventListener('click', () => location.reload());
    document.body.appendChild(b);
  }
  function checkVersion() {
    try { if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then((r) => { if (r) r.update().catch(() => {}); }).catch(() => {}); } catch (e) { /* ignore */ }
  }
  function watchVersion() {
    if (!('serviceWorker' in navigator)) return;
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) showUpdate(); });
  }

  const init = () => { pull(); start(); watchVersion(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
