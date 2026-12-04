/* HC-17.08: one plain-language wording for failures, used by every live view.
   Network failures ("Failed to fetch", offline, timeouts) never show the raw browser error. */
window.CH_errText = function (e) {
  var m = (e && (e.message || e.error_description)) || (typeof e === "string" ? e : "");
  if (!m) return "Something went wrong. Try again.";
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
