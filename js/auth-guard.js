/* Locks the app until someone is signed in with Supabase Auth.

   Load in <head> after auth-client.js. The page stays hidden until a session is confirmed;
   with no session (or no Supabase connection yet) it goes to the log-in page.

   This only hides screens. What actually protects data is Row Level Security on the
   Supabase tables, which checks the signed-in user on every request. */

(function () {

  var A = window.CH_AUTH;

  document.documentElement.classList.add('ch-locked');

  var leaving = false;

  function toLogin() {

    if (leaving) return; leaving = true;

    if (A.accountDeleted) { location.replace(A.authUrl + '?deleted=1'); return; } // HC-03.12: after delete_my_account

    var next = A.safeNext(location.hash);

    location.replace(A.authUrl + '?view=login' + (next !== '#/feed' ? '&next=' + encodeURIComponent(next) : ''));

  }

  // Explicit prototype-only demo access. Never grants an authenticated session.
  // A partially configured or fully configured backend must always fail closed.
  // The demo path opens ONLY when url AND key are both empty strings; the site
  // is login-only once any backend configuration exists.

  var cfg = window.CH_AUTH_CONFIG;

  var demoRequested = new URLSearchParams(location.search).get('demo') === '1';

  if (cfg && cfg.url === '' && cfg.publishableKey === '' && !A.configured && demoRequested) {

    function openDemo() {

      A.demo = true;

      document.querySelectorAll('[data-auth-signout]').forEach(function (b) { b.hidden = true; });

      var notice = document.createElement('div');

      notice.setAttribute('role', 'status');

      notice.textContent = 'Demo access, Fictional or browser-local data only, Not signed in';

      notice.style.cssText = 'font:600 12px/1.45 system-ui,sans-serif;color:var(--deep-ocean);background:color-mix(in srgb,var(--aqua-splash) 14%,var(--cloud-white));padding:8px 16px;border:1px solid var(--aqua-splash);border-radius:8px;margin:0 0 16px;overflow-wrap:anywhere';

      var host = document.querySelector('#app') || document.querySelector('main') || document.body;

      // Reuse the app's existing disclosure instead of stacking two banners.
      // Only presentation changes: demo/session checks above are unchanged.
      var existing = document.getElementById('demoBanner');
      if (existing) {
        existing.setAttribute('role', 'status');
        existing.textContent = 'Demo access · Not signed in. Fictional samples and browser-local data only.';
      } else {
        host.prepend(notice);
      }

      document.documentElement.classList.remove('ch-locked');

    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openDemo, {once:true});

    else openDemo();

    return;

  }

  if (!A.configured) { toLogin(); return; }

  var domReady = new Promise(function (r) {

    if (document.readyState !== 'loading') r(); else document.addEventListener('DOMContentLoaded', r);

  });

  var ready = A.client.auth.getSession().then(function (res) {

    var s = res.data && res.data.session;

    if (!s) { toLogin(); return null; }

    return s.user;

  }, function () { toLogin(); return null; });

  // If the session ends (signed out here or in another tab, or refresh fails), leave the app.

  A.client.auth.onAuthStateChange(function (event, session) {

    if (event === 'SIGNED_OUT' || (!session && event !== 'INITIAL_SESSION')) toLogin();

  });

  A.signOut = function () {

    return A.client.auth.signOut().finally(toLogin);

  };

  Promise.all([ready, domReady]).then(function (r) {

    var user = r[0]; if (!user) return;

    var meta = user.user_metadata || {};

    A.user = user;

    A.name = (meta.full_name || '').trim() || user.email;

    A.role = A.appRole(user);

    // Land in the layout chosen at signup (index.html exposes setRole; other pages ignore this).

    if (A.role && typeof window.setRole === 'function') window.setRole(A.role, true);

    document.querySelectorAll('[data-auth-signout]').forEach(function (b) {

      b.hidden = false;

      b.addEventListener('click', function () { b.disabled = true; A.signOut(); });

    });

    document.documentElement.classList.remove('ch-locked');

    document.dispatchEvent(new CustomEvent('ch-auth-ready', { detail: { user: user, role: A.role } }));

    // HC-15.03: a suspended account is refused by the server on every request; say why.
    if (!A.demo && A.client && A.client.rpc) {
      A.client.rpc('my_account_status').then(function (res) {
        var s = res && !res.error && res.data && res.data[0];
        if (!s || !s.suspended || document.getElementById('ch-suspended')) return;
        var bar = document.createElement('div');
        bar.id = 'ch-suspended';
        bar.setAttribute('role', 'alert');
        bar.style.cssText = 'position:sticky;top:0;z-index:1000;background:#FFF4E5;color:#5A3200;border-bottom:2px solid #B45309;padding:12px 16px;font:500 15px/1.4 Inter,system-ui,sans-serif';
        bar.textContent = 'This account is suspended, so Creator Hub cannot load or change anything for it. Reason: ' + (s.reason || 'not given') + '. If you think this is a mistake, contact Creator Hub support.';
        document.body.insertBefore(bar, document.body.firstChild);
      }, function () {});
    }

  });

})();
