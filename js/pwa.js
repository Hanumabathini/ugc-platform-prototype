/* Installable app + push notifications (platform upgrade 7; sw.js, manifest.webmanifest, 20261203123000_web_push.sql).
 *   - Registers sw.js (static files only; it never caches API answers, see sw.js).
 *   - Install: when the browser offers it, a small "Install Creator Hub" bar (Not now hides it for 30 days); the same
 *     button sits in Notifications > "App and push". iPhone/iPad: a Share > Add to Home Screen hint.
 *   - Push: "Turn on push on this device" asks permission, subscribes with the VAPID public key
 *     (CH_AUTH_CONFIG.vapidPublicKey) and saves the endpoint (save_push_device); "Turn off" removes it.
 *     Without a key push says it is not set up yet. Sending is the send-push Edge Function (not deployed).
 * Switch: CH_FEATURES.pwa === false unregisters the worker, clears its cache and removes the manifest link. */
(function (root) {
  "use strict";
  var doc = root.document, nav = root.navigator;
  var off = root.CH_FEATURES && root.CH_FEATURES.pwa === false;
  if (off) {
    var link = doc.querySelector('link[rel="manifest"]'); if (link) link.remove();
    if (nav.serviceWorker && nav.serviceWorker.getRegistrations) nav.serviceWorker.getRegistrations().then(function (rs) {
      rs.forEach(function (r) { if (r.active && /\/sw\.js$/.test(r.active.scriptURL)) { r.active.postMessage("ch-clear-cache"); r.unregister(); } });
    }).catch(function () {});
    return;
  }
  var S = { prompt: null, reg: null, installed: false };
  var HIDE_KEY = "ch.pwa.install-hidden-until";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function standalone() { return (root.matchMedia && root.matchMedia("(display-mode: standalone)").matches) || nav.standalone === true; }
  function ios() { return /iphone|ipad|ipod/i.test(nav.userAgent || "") || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1); }
  function vapid() { return (root.CH_AUTH_CONFIG && root.CH_AUTH_CONFIG.vapidPublicKey) || ""; }
  function pushSupported() { return !!(nav.serviceWorker && root.PushManager && root.Notification); }
  function b64ToBytes(s) {
    var p = "=".repeat((4 - (s.length % 4)) % 4), raw = root.atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function bytesToB64(buf) { var b = new Uint8Array(buf), s = ""; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return root.btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }

  /* ---- service worker ---- */
  // Automated browsers (the stub test suites) skip the worker so a cached copy never hides their stubbed files;
  // tests/pwa.e2e.js opts in with window.__chPwaTest.
  if (nav.serviceWorker && root.isSecureContext && (!nav.webdriver || root.__chPwaTest)) {
    root.addEventListener("load", function () {
      nav.serviceWorker.register("sw.js").then(function (r) { S.reg = r; paintCard(); }).catch(function () {});
    });
  }

  /* ---- install ---- */
  function hidden() { try { return Number(root.localStorage.getItem(HIDE_KEY) || 0) > Date.now(); } catch (e) { return false; } }
  function showBar() {
    if (doc.querySelector("[data-pwa-bar]") || hidden() || standalone() || !S.prompt) return;
    doc.body.insertAdjacentHTML("beforeend", '<div class="pwa-bar" data-pwa-bar role="region" aria-label="Install the app"><span class="brand-mark" aria-hidden="true">CH</span>' +
      '<span class="pwa-bar-t"><b>Install Creator Hub</b><span class="small muted">Open it from your home screen or dock, like an app.</span></span>' +
      '<button type="button" class="ccx-btn small" data-pwa-install>Install</button><button type="button" class="ccx-btn small ghost" data-pwa-later>Not now</button></div>');
  }
  function hideBar() { var b = doc.querySelector("[data-pwa-bar]"); if (b) b.remove(); }
  root.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); S.prompt = e; showBar(); paintCard(); });
  root.addEventListener("appinstalled", function () { S.installed = true; S.prompt = null; hideBar(); paintCard(); });
  function install() {
    var p = S.prompt; if (!p) return;
    S.prompt = null; hideBar();
    p.prompt();
    (p.userChoice || Promise.resolve({})).then(function (c) { if (c && c.outcome === "accepted") S.installed = true; paintCard(); });
  }

  /* ---- push ---- */
  function currentSub() { return S.reg && S.reg.pushManager ? S.reg.pushManager.getSubscription() : Promise.resolve(null); }
  function turnOn() {
    if (!vapid()) return Promise.reject(new Error("Push is not set up on this server yet."));
    return root.Notification.requestPermission().then(function (perm) {
      if (perm !== "granted") throw new Error(perm === "denied" ? "Notifications are blocked for this site. Allow them in your browser settings, then try again." : "Push was not turned on.");
      return (S.reg ? Promise.resolve(S.reg) : nav.serviceWorker.ready).then(function (reg) {
        S.reg = reg;
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapid()) });
      });
    }).then(function (sub) {
      return rpc("save_push_device", { sub_endpoint: sub.endpoint, sub_p256dh: bytesToB64(sub.getKey("p256dh")), sub_auth: bytesToB64(sub.getKey("auth")), sub_user_agent: String(nav.userAgent || "").slice(0, 300) })
        .catch(function (e) { return sub.unsubscribe().then(function () { throw e; }, function () { throw e; }); });
    });
  }
  function turnOff() {
    return currentSub().then(function (sub) {
      if (!sub) return null;
      var ep = sub.endpoint;
      return sub.unsubscribe().then(function () { return rpc("delete_push_device", { sub_endpoint: ep }); });
    });
  }

  /* ---- card in Notifications ---- */
  function cardHtml(sub) {
    var h = '<div class="section-head"><h2><span class="ch-ico i-bell" aria-hidden="true"></span>App and push</h2><p>Install Creator Hub on this device and get notifications even when it is closed.</p></div><div class="card">';
    h += '<div class="pwa-row" data-pwa-install-row><b>App</b> ';
    if (standalone() || S.installed) h += '<span data-pwa-state="installed">Installed on this device.</span>';
    else if (S.prompt) h += '<button type="button" class="ccx-btn small" data-pwa-install>Install Creator Hub</button>';
    else if (ios()) h += '<span data-pwa-state="ios">On iPhone or iPad: tap Share, then <b>Add to Home Screen</b>.</span>';
    else h += '<span class="muted" data-pwa-state="unavailable">Your browser offers install from its menu when it is available (for example "Install app").</span>';
    h += "</div><div class=\"pwa-row\" data-pwa-push-row><b>Push</b> ";
    if (!pushSupported()) h += '<span class="muted" data-pwa-push="unsupported">This browser does not support push notifications' + (ios() ? " until Creator Hub is added to the Home Screen" : "") + ".</span>";
    else if (!vapid()) h += '<span class="muted" data-pwa-push="not-configured">Push is not set up on this server yet. Notifications still arrive here.</span>';
    else if (root.Notification.permission === "denied") h += '<span data-pwa-push="blocked">Blocked for this site. Allow notifications in your browser settings to turn push on.</span>';
    else if (sub) h += '<span data-pwa-push="on">On for this device.</span> <button type="button" class="ccx-btn small ghost" data-pwa-push-off>Turn off</button>';
    else h += '<button type="button" class="ccx-btn small" data-pwa-push-on>Turn on push on this device</button>';
    h += '</div><p class="small muted">Push shows the notification title and a short line, never message text, files or payment details. Your choices in Manage notifications apply to push too.</p><p class="dr-err" role="alert" data-pwa-error></p></div>';
    return h;
  }
  function paintCard() {
    var sec = doc.querySelector("[data-pwa-card]"); if (!sec) return;
    currentSub().then(function (sub) { sec.innerHTML = cardHtml(sub); }, function () { sec.innerHTML = cardHtml(null); });
  }
  function scan() {
    if (!client()) return;
    var prefs = doc.querySelector("[data-nl-prefs]");
    if (prefs && !doc.querySelector("[data-pwa-card]")) { prefs.insertAdjacentHTML("afterend", '<section class="section" data-pwa-card></section>'); paintCard(); }
  }
  doc.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    if (t.closest("[data-pwa-install]")) { install(); return; }
    if (t.closest("[data-pwa-later]")) { try { root.localStorage.setItem(HIDE_KEY, String(Date.now() + 30 * 864e5)); } catch (x) {} hideBar(); return; }
    var on = t.closest("[data-pwa-push-on]"), offB = t.closest("[data-pwa-push-off]");
    if (on || offB) {
      var b = on || offB, err = doc.querySelector("[data-pwa-error]"); b.disabled = true; if (err) err.textContent = "";
      (on ? turnOn() : turnOff()).then(paintCard, function (x) { b.disabled = false; var e2 = doc.querySelector("[data-pwa-error]"); if (e2) e2.textContent = (x && x.message) || "That did not work."; });
    }
  });
  var queued = false;
  function soon() { if (queued) return; queued = true; (root.requestAnimationFrame || setTimeout)(function () { queued = false; scan(); }); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(doc.documentElement, { childList: true, subtree: true });
  root.PwaLive = { _state: S, _b64ToBytes: b64ToBytes };
})(window);
