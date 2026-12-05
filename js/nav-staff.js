/* HC-17.03: the sidebar "Admin" link is for platform staff only. It stays hidden for creators and
 * businesses; it shows in the fictional demo (so the walkthrough can reach the sample console) and for a
 * signed-in account whose server-side platform role (public.platform_role()) is admin or moderator.
 * Links carry class staff-only; html.ch-staff reveals them. The console itself still refuses everyone else on the server. This only removes a dead end from the nav. */
(function () {
  'use strict';
  var done = false;
  function show(on) { document.documentElement.classList.toggle('ch-staff', !!on); }
  function check() {
    var A = window.CH_AUTH;
    if (!A || done) return;
    if (A.demo) { done = true; show(true); return; }
    if (!A.user || !A.client || !A.client.rpc) return;
    done = true;
    A.client.rpc('platform_role').then(function (r) { show(!r.error && !!r.data); }, function () { show(false); });
  }
  document.addEventListener('ch-auth-ready', check);
  /* The demo opens on DOMContentLoaded (registered by auth-guard.js first, so it has already run). */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
})();
