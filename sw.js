/* Creator Hub service worker (platform upgrade 7).
 * Caching: ONLY this site's own static files (HTML, CSS, JS, images, fonts, the manifest), network first, so a
 * deploy is picked up on the next load and the last copy still opens offline. It never touches:
 *   - any other origin (the Supabase API, storage, auth, Edge Functions and Realtime are all on another origin),
 *   - any non-GET request, any request carrying an Authorization header,
 *   - any response that is not a plain 200 from this origin, or that is JSON.
 * So no API answer, signed file link or account data is ever written to the cache.
 * Push: shows the title/body sent by the send-push Edge Function and opens its in-app link on click. */
"use strict";
var VERSION = "ch-static-v1";
var STATIC = /\.(?:html|css|js|svg|png|jpe?g|webp|woff2?|webmanifest)$/i;
var NEVER = /\/(?:rest|auth|storage|functions|realtime)\/v1\//;

function cacheable(req) {
  if (req.method !== "GET") return false;
  var u = new URL(req.url);
  if (u.origin !== self.location.origin) return false;
  if (NEVER.test(u.pathname) || u.search.indexOf("token=") >= 0) return false;
  if (req.headers.get("authorization")) return false;
  if (req.mode === "navigate") return true;
  return STATIC.test(u.pathname) || u.pathname.endsWith("/");
}
function storable(res) {
  if (!res || res.status !== 200 || res.type !== "basic") return false;
  var ct = res.headers.get("content-type") || "";
  return ct.indexOf("json") < 0 || /manifest/.test(ct);
}

self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("ch-static-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (!cacheable(req)) return; // the browser handles it as if there were no service worker
  e.respondWith(fetch(req).then(function (res) {
    if (storable(res)) { var copy = res.clone(); caches.open(VERSION).then(function (c) { return c.put(req, copy); }); }
    return res;
  }, function () {
    return caches.match(req, { ignoreSearch: req.mode === "navigate" }).then(function (hit) {
      if (hit) return hit;
      if (req.mode === "navigate") return caches.match(new URL("index.html", self.registration.scope).href);
      return Response.error();
    });
  }));
});
self.addEventListener("message", function (e) {
  if (e.data === "ch-clear-cache") e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf("ch-static-") === 0; }).map(function (k) { return caches.delete(k); })); }));
});

function safeUrl(u) {
  try { var x = new URL(u || "#/notifications", self.registration.scope); return x.origin === self.location.origin ? x.href : new URL("index.html#/notifications", self.registration.scope).href; }
  catch (err) { return new URL("index.html#/notifications", self.registration.scope).href; }
}
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : "" }; }
  var link = d.url && d.url.charAt(0) === "#" ? "index.html" + d.url : d.url;
  e.waitUntil(self.registration.showNotification(String(d.title || "Creator Hub").slice(0, 120), {
    body: String(d.body || "You have a new notification.").slice(0, 240),
    icon: "img/app/icon.svg", badge: "img/app/icon.svg", tag: d.tag || undefined,
    data: { url: safeUrl(link) }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || safeUrl("index.html#/notifications");
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf(self.registration.scope) === 0 && "focus" in list[i]) { list[i].navigate(url); return list[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
