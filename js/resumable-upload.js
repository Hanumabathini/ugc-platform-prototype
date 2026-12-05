/* Resumable uploads (TUS 1.0) to Supabase Storage — js/resumable-upload.js (HC-10.04)
 *
 * Used for large deal files (videos up to 50 MB). The file goes up in 6 MB chunks (the chunk size
 * Supabase Storage requires). If the connection drops, each chunk is retried with a growing pause,
 * after asking the server how much it already has, so nothing is sent twice. While the browser is
 * offline it waits for the connection to come back. If it still cannot finish, the upload address
 * is kept in this browser for 24 hours (as long as Storage keeps a partial upload): choosing the
 * same file again continues from where it stopped, even after a reload.
 *
 * The same storage rules apply as for a single upload: the bucket's Row Level Security decides
 * whether this account may write that path, and the server still checks the bytes afterwards. */
(function (root) {
  "use strict";
  var CHUNK = 6 * 1024 * 1024;
  var KEEP_MS = 23 * 3600 * 1000;
  var API = { PAUSES: [1000, 2000, 4000, 8000, 15000] }; // waits between tries of one chunk

  function cfg() { var c = root.CH_AUTH_CONFIG || {}; return { url: String(c.url || "").replace(/\/$/, ""), key: c.publishableKey || "" }; }
  function uid() { var A = root.CH_AUTH; return (A && A.user && A.user.id) || "anon"; }
  function storeKey(k) { return "creatorhub.u." + uid() + ".upload." + k; }
  function b64(s) { return btoa(unescape(encodeURIComponent(String(s)))); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function online() {
    if (root.navigator && root.navigator.onLine !== false) return Promise.resolve();
    return new Promise(function (r) {
      var done = function () { root.removeEventListener("online", done); r(); };
      root.addEventListener("online", done); setTimeout(done, 120000);
    });
  }
  function token() {
    var c = root.CH_AUTH && root.CH_AUTH.client;
    if (!c) return Promise.reject(new Error("Sign in first."));
    return c.auth.getSession().then(function (r) {
      var t = r && r.data && r.data.session && r.data.session.access_token;
      if (!t) throw new Error("Your session ended. Sign in again, then choose the file again to continue.");
      return t;
    });
  }
  function headers(t, extra) {
    var h = { "Tus-Resumable": "1.0.0", authorization: "Bearer " + t, apikey: cfg().key };
    for (var k in extra) h[k] = extra[k];
    return h;
  }

  function saved(key) {
    try {
      var v = JSON.parse(root.localStorage.getItem(storeKey(key)) || "null");
      if (v && v.at && Date.now() - v.at < KEEP_MS) return v;
      if (v) root.localStorage.removeItem(storeKey(key));
    } catch (e) {}
    return null;
  }
  function save(key, v) { try { v.at = v.at || Date.now(); root.localStorage.setItem(storeKey(key), JSON.stringify(v)); } catch (e) {} }
  function forget(key) { try { root.localStorage.removeItem(storeKey(key)); } catch (e) {} }

  /* How many bytes the server has for an upload address; null when the address is gone. */
  function offsetOf(loc) {
    return token().then(function (t) {
      return fetch(loc, { method: "HEAD", headers: headers(t, {}), cache: "no-store" });
    }).then(function (r) {
      if (r.status === 404 || r.status === 410 || r.status === 403) return null;
      if (!r.ok) throw new Error("status " + r.status);
      var o = parseInt(r.headers.get("Upload-Offset"), 10);
      return isNaN(o) ? null : o;
    });
  }

  function create(o) {
    var meta = ["bucketName " + b64(o.bucket), "objectName " + b64(o.path), "contentType " + b64(o.file.type || "application/octet-stream"), "cacheControl " + b64("0")].join(",");
    return token().then(function (t) {
      return fetch(cfg().url + "/storage/v1/upload/resumable", { method: "POST",
        headers: headers(t, { "Upload-Length": String(o.file.size), "Upload-Metadata": meta, "x-upsert": "false" }) });
    }).then(function (r) {
      if (r.status !== 201) return r.text().then(function (b) { var m = ""; try { m = JSON.parse(b).message || JSON.parse(b).error; } catch (e) { m = b; }
        var e = new Error(m || ("The upload could not start (status " + r.status + ").")); e.status = r.status; if (r.status >= 400 && r.status < 500) e.fatal = true; throw e; });
      var loc = r.headers.get("Location");
      if (!loc) throw new Error("The upload could not start.");
      return /^https?:/i.test(loc) ? loc : cfg().url + loc;
    });
  }

  function patch(loc, file, offset) {
    var end = Math.min(offset + CHUNK, file.size);
    return token().then(function (t) {
      return fetch(loc, { method: "PATCH", body: file.slice(offset, end),
        headers: headers(t, { "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" }) });
    }).then(function (r) {
      if (r.status === 204) { var n = parseInt(r.headers.get("Upload-Offset"), 10); return isNaN(n) ? end : n; }
      var e = new Error("status " + r.status); e.status = r.status;
      if (r.status === 404 || r.status === 410 || r.status === 403 || r.status === 413) e.fatal = true;
      throw e;
    });
  }

  /* upload({ bucket, path, file, key, onProgress(sent, total, resumedFrom) }) -> { resumedFrom }
     key identifies this file for resuming (kept in this browser only). */
  function upload(o) {
    var key = o.key, file = o.file, report = o.onProgress || function () {};
    var prior = key ? saved(key) : null;
    var start = prior && prior.path === o.path && prior.size === file.size && prior.url
      ? offsetOf(prior.url).then(function (off) { return off == null ? null : { url: prior.url, offset: off }; }, function () { return { url: prior.url, offset: null }; })
      : Promise.resolve(null);
    return start.then(function (r) {
      if (r) return r;
      return create(o).then(function (loc) { if (key) save(key, { url: loc, path: o.path, size: file.size, extra: o.extra || null }); return { url: loc, offset: 0 }; });
    }).then(function (st) {
      var resumedFrom = st.offset || 0, offset = st.offset, confirmed = st.offset || 0;
      report(offset || 0, file.size, resumedFrom);
      function step(tries) {
        if (offset != null && offset >= file.size) return Promise.resolve();
        var go = offset == null ? offsetOf(st.url).then(function (n) { if (n == null) { var e = new Error("gone"); e.fatal = true; throw e; } offset = confirmed = n; return offset; }) : Promise.resolve(offset);
        return go.then(function (off) {
          if (off >= file.size) return null;
          return patch(st.url, file, off).then(function (n) { offset = confirmed = n; report(n, file.size, resumedFrom); return step(0); });
        }).catch(function (e) {
          if (e.fatal) { if (key) forget(key); throw e; }
          if (tries >= API.PAUSES.length) {
            var err = new Error("“" + file.name + "” stopped at " + mb(confirmed) + " of " + mb(file.size) + ". Check your connection, then choose the same file again to continue from there.");
            err.paused = true; err.sent = confirmed; throw err;
          }
          offset = null; // ask the server how much arrived before sending again
          return online().then(function () { return wait(API.PAUSES[tries]); }).then(function () { return step(tries + 1); });
        });
      }
      return step(0).then(function () { if (key) forget(key); return { resumedFrom: resumedFrom }; });
    });
  }
  function mb(n) { return (Math.round(n / 104857.6) / 10) + " MB"; }

  API.upload = upload; API.saved = saved; API.forget = forget; API.CHUNK = CHUNK; API.mb = mb;
  root.CH_RESUMABLE = API;
})(window);
