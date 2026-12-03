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
    var next = A.safeNext(location.hash);
    location.replace(A.authUrl + '?view=login' + (next !== '#/feed' ? '&next=' + encodeURIComponent(next) : ''));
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
  });
})();
