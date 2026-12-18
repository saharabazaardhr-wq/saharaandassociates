/* Security page: change my password, and (for admins) add users, reset their passwords, change roles, remove access. */
(function () {
  'use strict';
  const A = window.A, U = A.u, esc = U.esc;
  let me = null, users = null, loadErr = '';
  const live = () => !!(A.cloud && A.cloud.enabled() && A.store && A.store.kind === 'server' && A.store.mode === 'cloud');
  const isAdmin = () => me && me.role === 'admin';
  const genPw = () => { const set = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789@#$%'; const a = new Uint32Array(12); crypto.getRandomValues(a); return [...a].map((n) => set[n % set.length]).join(''); };
  const msg = (e) => (e && e.message) || 'Something went wrong';

  A.pages.security = function () {
    const head = U.pageHead('Security', 'Login password, and the list of people who can open these books', '');
    if (!A.cloud || !A.cloud.enabled()) return head + U.panel('Login', '<p class="muted">Login and users work only on the live website (saharaandassociates.vercel.app).</p>');
    if (!live()) return head + U.panel('Login', '<p class="muted">You are working without a login or without a server connection. Log out and log in again to use this page.</p>');
    setTimeout(load, 0);
    const pw = '<form id="pwForm" autocomplete="off"><div class="err" id="pwErr" hidden></div><div class="grid g3">'
      + U.field('Current password', '<input type="password" id="pwCur" autocomplete="current-password" required>')
      + U.field('New password', '<input type="password" id="pwNew" autocomplete="new-password" minlength="8" required>', '', 'At least 8 characters')
      + U.field('Repeat new password', '<input type="password" id="pwNew2" autocomplete="new-password" required>')
      + '</div><div class="row"><button type="submit" class="btn pri" id="pwGo">Change password</button><small class="muted">Login: <b>' + esc(A.cloud.email()) + '</b></small></div></form>'
      + '<div class="note">If this login is also used in other apps (for example Sahara Enviro or Homestay), the new password applies there too.</div>';
    return head + U.panel('My password', pw) + '<div id="secUsersWrap">' + U.panel('Users', '<div class="muted">Loading…</div>') + '</div>';
  };

  async function load() {
    const wrap = document.getElementById('secUsersWrap'); if (!wrap) return;
    const f = document.getElementById('pwForm'); if (f && !f.dataset.bound) { f.dataset.bound = '1'; f.addEventListener('submit', changeMine); }
    try { me = await A.cloud.admin('me'); loadErr = ''; if (isAdmin()) users = (await A.cloud.admin('list')).users; }
    catch (e) { loadErr = msg(e); }
    draw();
  }
  function draw() {
    const wrap = document.getElementById('secUsersWrap'); if (!wrap) return;
    if (loadErr) { wrap.innerHTML = U.panel('Users', '<div class="err">' + esc(loadErr) + '</div><p class="muted">The server function is not running yet, or the internet is down.</p>'); return; }
    if (!isAdmin()) { wrap.innerHTML = U.panel('Users', '<p class="muted">Only an admin can manage users. Your role: <b>' + esc(me ? (A.ROLE_LABEL[me.role] || me.role) : '—') + '</b>.</p>'); return; }
    const cards = (users || []).map((u) => {
      const self = u.email === (A.cloud.email() || '').toLowerCase(), em = esc(u.email);
      const chip = U.chip(A.ROLE_LABEL[u.role] || 'Accountant', u.role === 'admin' ? 'good' : u.role === 'viewer' || u.role === 'operator' ? 'warn' : '');
      const acts = (u.managed ? '<button type="button" class="btn sm" data-act="secReset" data-email="' + em + '">Reset password</button>' : '')
        + (self ? '' : '<label class="ulab"><span>Role</span><select class="sm" data-act="secRoleSel" data-email="' + em + '" aria-label="Role">' + ['admin', 'user', 'operator', 'viewer'].map((r) => '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + A.ROLE_LABEL[r] + '</option>').join('') + '</select></label>'
          + '<button type="button" class="btn sm dng" data-act="secRemove" data-email="' + em + '">Remove access</button>');
      return '<div class="ucard"><div class="uhead"><div class="uav" aria-hidden="true">' + esc((u.email || '?').charAt(0).toUpperCase()) + '</div><div class="ubody"><div class="umail">' + em + (self ? ' <small class="muted">(you)</small>' : '') + '</div>'
        + '<div class="uchips">' + chip + ' <small class="muted">' + (u.managed ? 'Created here' : 'Existing account') + '</small></div></div></div>'
        + (acts ? '<div class="uact">' + acts + '</div>' : '') + '</div>';
    }).join('');
    const roles = '<div class="rolegrid">'
      + [['Admin', 'Can do everything, including managing users.'], ['Accountant', 'Can create and edit entries.'], ['Data Entry Operator', 'Can use only the Transactions pages and Inventory. Cannot delete records or change setup.'], ['Viewer', 'Can only look. The database also blocks a viewer’s changes.']]
        .map((r) => '<div class="rolec"><b>' + r[0] + '</b><span>' + r[1] + '</span></div>').join('') + '</div>';
    wrap.innerHTML = U.panel('People who can open these books', '<div class="ulist">' + cards + '</div>'
      + '<h4 class="rolehd">What each role can do</h4>' + roles
      + '<div class="note">An admin can add users, reset passwords and remove access. Removing access does not delete the login account; it only stops access to these books.</div>',
      '<button type="button" class="btn pri sm" data-act="secAdd">＋ New user</button>');
  }

  async function changeMine(e) {
    e.preventDefault();
    const err = document.getElementById('pwErr'), go = document.getElementById('pwGo');
    const cur = document.getElementById('pwCur').value, n1 = document.getElementById('pwNew').value, n2 = document.getElementById('pwNew2').value;
    const bad = (t) => { err.textContent = t; err.hidden = false; };
    err.hidden = true;
    if (n1.length < 8) return bad('The new password must be at least 8 characters.');
    if (n1 !== n2) return bad('The two new passwords do not match.');
    if (n1 === cur) return bad('The new password must be different from the old one.');
    go.disabled = true; go.textContent = 'Changing…';
    try { await A.cloud.changePassword(cur, n1); document.getElementById('pwForm').reset(); A.toast('Password changed. Use the new password the next time you log in.'); }
    catch (x) { bad(msg(x)); }
    go.disabled = false; go.textContent = 'Change password';
  }

  const pwField = (id) => U.field('Password', '<div class="row"><input type="text" id="' + id + '" autocomplete="off" minlength="8" required><button type="button" class="btn sm" data-act="secGen" data-for="' + id + '">Generate</button></div>', '', 'At least 8 characters. Send it to the user.');
  A.H.secGen = (el) => { const i = document.getElementById(el.dataset.for); if (i) { i.value = genPw(); i.select(); } };

  A.H.secAdd = () => {
    const ov = A.openModal({ title: 'New user', size: 'md',
      body: '<form id="suForm" autocomplete="off"><div class="err" id="suErr" hidden></div><div class="grid g2">'
        + U.field('Email (login ID)', '<input type="email" id="suEmail" required>', 'w2')
        + pwField('suPw') + U.field('Role', '<select id="suRole"><option value="user">Accountant (can enter and edit)</option><option value="operator">Data Entry Operator (Transactions and Inventory only)</option><option value="viewer">Viewer (view only)</option><option value="admin">Admin (also manages users)</option></select>')
        + '</div></form>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="suGo">Create user</button>' });
    const go = async () => {
      const err = ov.querySelector('#suErr'), b = ov.querySelector('#suGo'); err.hidden = true;
      const email = ov.querySelector('#suEmail').value.trim(), pw = ov.querySelector('#suPw').value;
      if (!email || pw.length < 8) { err.textContent = 'Enter an email and a password of at least 8 characters.'; err.hidden = false; return; }
      b.disabled = true; b.textContent = 'Creating…';
      try { const r = await A.cloud.admin('create', { email, password: pw, role: ov.querySelector('#suRole').value }); A.closeModal(); A.toast(r.note || 'User created'); await load(); }
      catch (x) { err.textContent = msg(x); err.hidden = false; b.disabled = false; b.textContent = 'Create user'; }
    };
    ov.querySelector('#suGo').addEventListener('click', go);
    ov.querySelector('#suForm').addEventListener('submit', (e) => { e.preventDefault(); go(); });
  };

  A.H.secReset = (el) => {
    const email = el.dataset.email;
    const ov = A.openModal({ title: 'Password reset', size: 'sm',
      body: '<form id="rsForm" autocomplete="off"><p>New password: <b>' + esc(email) + '</b></p><div class="err" id="rsErr" hidden></div>' + pwField('rsPw') + '</form>',
      foot: '<button type="button" class="btn" data-act="mClose">Cancel</button><button type="button" class="btn pri" id="rsGo">Reset</button>' });
    const go = async () => {
      const err = ov.querySelector('#rsErr'), b = ov.querySelector('#rsGo'), pw = ov.querySelector('#rsPw').value; err.hidden = true;
      if (pw.length < 8) { err.textContent = 'The password must be at least 8 characters.'; err.hidden = false; return; }
      b.disabled = true; b.textContent = 'Working…';
      try { await A.cloud.admin('password', { email, password: pw }); A.closeModal(); A.toast('Password reset done'); }
      catch (x) { err.textContent = msg(x); err.hidden = false; b.disabled = false; b.textContent = 'Reset'; }
    };
    ov.querySelector('#rsGo').addEventListener('click', go);
    ov.querySelector('#rsForm').addEventListener('submit', (e) => { e.preventDefault(); go(); });
  };

  A.H.secRole = async (el) => {
    try { await A.cloud.admin('role', { email: el.dataset.email, role: el.dataset.role }); A.toast('Role changed'); await load(); } catch (x) { A.toast(msg(x), 'bad'); }
  };
  document.addEventListener('change', async (e) => {
    const el = e.target.closest && e.target.closest('select[data-act="secRoleSel"]'); if (!el) return;
    try { await A.cloud.admin('role', { email: el.dataset.email, role: el.value }); A.toast('Role changed: ' + (A.ROLE_LABEL[el.value] || el.value)); await load(); } catch (x) { A.toast(msg(x), 'bad'); await load(); }
  });
  A.H.secRemove = async (el) => {
    const email = el.dataset.email;
    if (!(await A.confirm('<b>' + esc(email) + '</b>? This person will no longer be able to open these books.', 'Remove access', true))) return;
    try { const r = await A.cloud.admin('remove', { email }); A.toast(r.note || 'Access removed'); await load(); } catch (x) { A.toast(msg(x), 'bad'); }
  };
})();
