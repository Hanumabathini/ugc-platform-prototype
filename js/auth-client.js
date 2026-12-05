/* HC-17.08: one plain-language wording for failures, used by every live view.
   Network failures ("Failed to fetch", offline, timeouts) never show the raw browser error. */
window.CH_errText = function (e) {
  var m = (e && (e.message || e.error_description)) || (typeof e === "string" ? e : "");
  if (!m) return "Something went wrong. Try again.";
  // HC-18.14: an overloaded or restarting database/API (statement timeout, 5xx gateway pages) is never shown raw.
  if (/statement timeout|canceling statement|57014|upstream (connect|request|timeout)|bad gateway|service unavailable|gateway time-?out|<html|\b50[234]\b|too many connections|connection refused|could not connect|PGRST00[0-3]/i.test(m))
    return "Creator Hub is busy right now. Wait a moment, then try again.";
  if (/failed to fetch|networkerror|load failed|network request failed|err_internet|internetdisconnected|timed? ?out|fetch failed/i.test(m))
    return "Creator Hub can\u2019t be reached right now. Check your connection, then try again.";
  // HC-17.07: database/API wording is never shown raw.
  if (/jwt expired|invalid jwt|refresh token|session (has )?expired/i.test(m)) return "Your session ended. Sign in again, then retry.";
  if (/permission denied|not allowed to|row-level security|42501/i.test(m)) return "This account isn\u2019t allowed to do that.";
  if (/violates (check|foreign key|unique|not-null) constraint|duplicate key|invalid input syntax|value too long|out of range|PGRST\d+|22P02|23\d{3}/i.test(m)) return "Some details weren\u2019t accepted. Check the form and try again.";
  if (/rate limit|too many requests|429/i.test(m)) return "Too many tries in a short time. Wait a minute, then try again.";
  return m;
};

/* One Supabase client for the whole site (auth page, app guard).

   Needs the Supabase JS CDN (see auth.html) and js/auth-config.js loaded first. */

(function () {

  var cfg = window.CH_AUTH_CONFIG || {};

  var configured = !!(cfg.url && cfg.publishableKey && window.supabase && window.supabase.createClient);

  var client = null;

  if (configured) {

    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {

      auth: {

        flowType: 'pkce',          // links come back as ?code=…, never tokens in the URL

        persistSession: true,

        autoRefreshToken: true,

        detectSessionInUrl: true

      }

    });

  }

  // HC-15.10 / HC-19.06: when an API call made through client.rpc comes back with an error for a
  // signed-in account, record the function, error code, short message and route (the server strips
  // ids and email addresses and keeps at most 60 per account per hour). Fire-and-forget; never
  // changes what the caller receives. Admins see the totals in admin.html > Monitoring.
  if (client && typeof client.rpc === 'function') {
    var origRpc = client.rpc.bind(client), logged = 0, recent = {};
    var noteRefusal = function (fn, err) {
      try {
        var A = window.CH_AUTH;
        if (!A || A.demo || !A.user || logged >= 30) return;
        var msg = String((err && (err.message || err.error_description)) || ''), code = String((err && err.code) || '');
        if (!code && /failed to fetch|networkerror|load failed|network request failed/i.test(msg)) code = 'network';
        var key = fn + '|' + code + '|' + msg, now = Date.now();
        if (recent[key] && now - recent[key] < 5000) return;
        recent[key] = now; logged++;
        origRpc('log_client_refusal', { fn_name: fn, err_code: code.slice(0, 12), err_message: msg.slice(0, 240), at_route: String(location.pathname.split('/').pop() + location.hash).slice(0, 80) })
          .then(function () {}, function () {});
      } catch (e) {}
    };
    client.rpc = function (fn, args, opts) {
      var b = origRpc(fn, args, opts);
      if (fn === 'log_client_refusal' || !b || typeof b.then !== 'function') return b;
      var then = b.then;
      b.then = function (ok, bad) {
        return then.call(b, function (r) { if (r && r.error) noteRefusal(fn, r.error); return r; }).then(ok, bad);
      };
      return b;
    };
  }
  // Folder the site is served from (works on GitHub Pages sub-paths and locally).

  var base = new URL('.', location.href).href;

  // The account role is chosen at signup and kept in the user's metadata.
  // The app's own name for the business layout is 'brand'.

  function appRole(user) {

    var r = user && user.user_metadata && user.user_metadata.role;

    return r === 'creator' ? 'creator' : r === 'business' ? 'brand' : null;

  }

  // Only allow returning to an in-app route like "#/network", never another site.

  function safeNext(n) {

    return typeof n === 'string' && /^#\/[A-Za-z0-9\/_-]*$/.test(n) ? n : '#/feed';

  }

  window.CH_AUTH = {

    configured: configured,

    client: client,

    base: base,

    appUrl: base + 'index.html',

    authUrl: base + 'auth.html',

    appRole: appRole,

    safeNext: safeNext

  };

})();
