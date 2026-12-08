/* HC-17.08: one plain-language wording for failures, used by every live view.
   Network failures ("Failed to fetch", offline, timeouts) never show the raw browser error.
   Muse fixes: CH_errText(e, "read") is for loading a screen. A read never says "check the form", and a
   signed-in visitor is never told to sign in: when the session could not be confirmed (the auth server
   was too slow to refresh it), the wording says so and asks for a retry. */
window.CH_SESSION_TEXT = "CreatorsHire couldn\u2019t confirm your sign-in just now because it is slow to answer. You are still signed in. Wait a minute, then try again.";
window.CH_errText = function (e, mode) {
  var m = (e && (e.message || e.error_description)) || (typeof e === "string" ? e : "");
  var code = String((e && e.code) || "");
  var read = mode === "read";
  var A = window.CH_AUTH, signedIn = !!(A && A.user && !A.demo);
  if (!m) return read ? "This didn\u2019t load. Try again." : "Something went wrong. Try again.";
  // The request was held back because the session could not be read or refreshed (see guardedFetch below).
  if (code === "CH_SESSION" || /CH_SESSION/.test(m)) return window.CH_SESSION_TEXT;
  // HC-18.14: an overloaded or restarting database/API (statement timeout, 5xx gateway pages) is never shown raw.
  if (/statement timeout|canceling statement|57014|upstream (connect|request|timeout)|bad gateway|service unavailable|gateway time-?out|<html|\b50[234]\b|too many connections|connection refused|could not connect|PGRST00[0-3]|could not query the database for the schema cache/i.test(m + " " + code))
    return "CreatorsHire is busy right now. Wait a moment, then try again.";
  if (/failed to fetch|networkerror|load failed|network request failed|err_internet|internetdisconnected|timed? ?out|fetch failed|aborterror|signal is aborted/i.test(m))
    return "CreatorsHire can\u2019t be reached right now. Check your connection, then try again.";
  // HC-17.07: database/API wording is never shown raw.
  if (/jwt expired|invalid jwt|refresh token|session (has )?expired|auth session missing|PGRST30[0-3]/i.test(m + " " + code))
    return signedIn ? window.CH_SESSION_TEXT : "Your session ended. Sign in again, then retry.";
  // A server function that found no signed-in user ("Sign in to ...") while this page has one: the request
  // reached the server without the session, so it is a session problem, not a reason to sign in again.
  if (signedIn && /^\s*sign in\b/i.test(m)) return window.CH_SESSION_TEXT;
  if (/permission denied|not allowed to|row-level security|42501/i.test(m + " " + code)) return read ? "This account can\u2019t see this. If you think it should, try again in a moment." : "This account isn\u2019t allowed to do that.";
  if (/violates (check|foreign key|unique|not-null) constraint|duplicate key|invalid input syntax|value too long|out of range|PGRST\d+|22P02|23\d{3}/i.test(m))
    return read ? "CreatorsHire couldn\u2019t read this right now. Try again in a moment." : "Some details weren\u2019t accepted. Check the form and try again.";
  if (/rate limit|too many requests|429/i.test(m)) return "Too many tries in a short time. Wait a minute, then try again.";
  return m;
};

/* Muse fixes: a loading screen that is still waiting after `ms` says so and offers a retry, instead of an
   endless "Loading…". Returns a function that cancels the note (call it when the read settles). */
window.CH_slowNote = function (el, onRetry, ms) {
  if (!el) return function () {};
  var t = setTimeout(function () {
    if (!el.isConnected || el.querySelector("[data-ch-slow]")) return;
    var p = document.createElement("p");
    p.className = "small muted ch-slow"; p.setAttribute("role", "status"); p.setAttribute("data-ch-slow", "");
    p.textContent = "Still loading. CreatorsHire is slow to answer right now. ";
    if (onRetry) {
      var b = document.createElement("button"); b.type = "button"; b.className = "btn small ghost"; b.textContent = "Try again";
      b.setAttribute("data-ch-slow-retry", "");
      b.addEventListener("click", function () { b.disabled = true; b.textContent = "Trying again\u2026"; onRetry(); });
      p.appendChild(b);
    }
    el.appendChild(p);
  }, ms || window.CH_SLOW_MS || 12000);
  return function () { clearTimeout(t); };
};

/* One Supabase client for the whole site (auth page, app guard).

   Needs the Supabase JS CDN (see auth.html) and js/auth-config.js loaded first. */

(function () {

  var cfg = window.CH_AUTH_CONFIG || {};

  var configured = !!(cfg.url && cfg.publishableKey && window.supabase && window.supabase.createClient);

  var client = null;

  if (configured) {

    // Muse fixes: supabase-js sends a request with the publishable (signed-out) key when getSession()
    // comes back empty, which happens while a slow auth server fails to refresh the token. For a page that
    // is signed in, that request would run as a signed-out visitor and fail with "permission denied" or
    // "Sign in to ...". Hold it back instead and answer with a CH_SESSION error the views explain honestly.
    var guardedFetch = function (input, init) {
      try {
        var A = window.CH_AUTH;
        var url = typeof input === 'string' ? input : (input && input.url) || String(input || '');
        if (A && A.user && !A.demo && url.indexOf(cfg.url) === 0 && !/\/auth\/v1\//.test(url)) {
          var h = (init && init.headers) || (input && input.headers) || null, auth = '';
          if (h) auth = typeof h.get === 'function' ? (h.get('Authorization') || '') : (h.Authorization || h.authorization || '');
          if (auth === 'Bearer ' + cfg.publishableKey) {
            return Promise.resolve(new Response(JSON.stringify({ code: 'CH_SESSION', message: 'CH_SESSION: the sign-in could not be confirmed', details: null, hint: null }),
              { status: 401, headers: { 'Content-Type': 'application/json' } }));
          }
        }
      } catch (e) {}
      return window.fetch(input, init);
    };

    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {

      global: { fetch: guardedFetch },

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
