/* One-time "choose creator or business" step for a signed-in account that has no profile row and no role
   in its sign-up details (for example an account made before the sign-up form asked for a role).
   Without a profile the community feed, notifications and the Deal Room all fail for that account.
   The profile is the account's own row (RLS: profiles_insert_own). The type cannot be changed afterwards
   (guard_profile_identity), so the account must choose; nothing is chosen for it. */
(function () {
  var A = window.CH_AUTH;
  if (!A || !A.configured || !A.client) return;
  document.addEventListener('ch-auth-ready', function (ev) {
    var user = ev.detail && ev.detail.user;
    if (!user || A.demo || A.role) return;
    A.client.from('profiles').select('id').eq('id', user.id).limit(1).then(function (res) {
      if (res.error || (res.data && res.data.length)) return; // unreadable now, or the profile exists: do nothing
      show(user);
    }, function () {});
  });
  function show(user) {
    if (document.getElementById('ch-account-setup')) return;
    var meta = user.user_metadata || {};
    var name = String(meta.full_name || (user.email || '').split('@')[0] || 'Member').trim().slice(0, 80) || 'Member';
    var box = document.createElement('div');
    box.id = 'ch-account-setup'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'ch-as-h');
    box.style.cssText = 'visibility:visible;position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:24px;background:#FBFAF6;font:500 16px/1.5 Inter,system-ui,sans-serif;color:#123B40';
    var card = document.createElement('div');
    card.style.cssText = 'max-width:460px;background:#fff;border:1px solid #DCE3E2;border-radius:12px;padding:24px';
    card.innerHTML = '<h1 id="ch-as-h" style="font-size:20px;margin:0 0 8px">Finish setting up your account</h1>' +
      '<p style="margin:0 0 16px">Choose how you will use CreatorsHire. This is saved to your account and cannot be changed later.</p>' +
      '<p data-as-err role="alert" style="margin:0 0 12px;color:#9B2C1F" hidden></p><div style="display:flex;gap:12px;flex-wrap:wrap"></div>';
    var row = card.lastChild, err = card.querySelector('[data-as-err]');
    [['creator', 'I am a creator'], ['business', 'I am a business']].forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = o[1];
      b.style.cssText = 'font:inherit;padding:8px 16px;border-radius:8px;border:1px solid #123B40;background:#123B40;color:#fff;cursor:pointer';
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(row.children, function (x) { x.disabled = true; });
        err.hidden = true;
        A.client.from('profiles').insert({ id: user.id, account_type: o[0], display_name: name }).then(function (res) {
          if (res.error && res.error.code !== '23505') throw res.error;
          return A.client.auth.updateUser({ data: { role: o[0], full_name: name } }).catch(function () {});
        }).then(function () { location.reload(); }, function () {
          err.textContent = 'This could not be saved. Wait a moment, then try again.'; err.hidden = false;
          Array.prototype.forEach.call(row.children, function (x) { x.disabled = false; });
        });
      });
      row.appendChild(b);
    });
    box.appendChild(card); document.body.appendChild(box);
    var first = row.firstChild; if (first) first.focus();
  }
})();
