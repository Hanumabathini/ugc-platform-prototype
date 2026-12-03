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
