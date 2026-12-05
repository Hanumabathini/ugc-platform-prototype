/* Verified socials (platform upgrade 6, 20261203122000_verified_socials.sql).
 *   Own profile (#/profile, creators): "Social accounts" lists linked handles with followers and engagement as the creator
 *   reports them; add / edit / remove; verify each by putting a one-time code in the bio, or by uploading a screenshot
 *   (private bucket social-proofs). A Creator Hub admin reviews it (admin.html, js/admin-socials-live.js).
 *   Someone else's profile (#/in/<uuid>): read-only accounts with a Verified badge; numbers are labelled
 *   "self-reported" or "checked by Creator Hub" with their date. No number comes from a platform API.
 * Platforms are named in text; no platform logos are used. Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.verified_socials === false) return;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var P = [["tiktok", "TikTok"], ["instagram", "Instagram"], ["youtube", "YouTube"], ["x", "X"], ["pinterest", "Pinterest"], ["facebook", "Facebook"]];
  var URLS = { tiktok: "https://www.tiktok.com/@", instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/@", x: "https://x.com/", pinterest: "https://www.pinterest.com/", facebook: "https://www.facebook.com/" };
  var S = { data: null, editing: null };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function isCreator() { return !!(root.ProfileLive && root.ProfileLive.enabled && root.ProfileLive.enabled()); }
  function label(p) { var x = P.filter(function (y) { return y[0] === p; })[0]; return x ? x[1] : p; }
  function link(s) { return (URLS[s.platform] || "#") + encodeURIComponent(s.handle) + (/instagram|pinterest/.test(s.platform) ? "/" : ""); }
  function num(n) { n = Number(n); if (n >= 1e6) return (Math.round(n / 1e5) / 10) + "M"; if (n >= 1e5) return Math.round(n / 1e3) + "K"; if (n >= 1e3) return (Math.round(n / 100) / 10) + "K"; return String(n); }
  function day(d) { try { return new Date(d + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return d; } }
  function stats(s) {
    var bits = [];
    if (s.followers != null) bits.push('<b data-sv-followers>' + esc(num(s.followers)) + "</b> followers");
    if (s.engagement_pct != null) bits.push('<b data-sv-engagement>' + esc(Number(s.engagement_pct)) + "%</b> engagement");
    if (!bits.length) return '<span class="ccx-muted small">No numbers shared</span>';
    var src = s.stats_source === "admin_checked" ? "checked by Creator Hub" : "self-reported";
    return '<span class="sv-stats">' + bits.join(" · ") + ' <span class="ccx-muted small" data-sv-source="' + esc(s.stats_source) + '">(' + src + (s.stats_as_of ? ", " + esc(day(s.stats_as_of)) : "") + ")</span></span>";
  }
  function badge(s) { return s.verified ? '<span class="sv-badge" data-sv-verified title="Creator Hub checked this account belongs to the creator"><span class="ch-ico i-check" aria-hidden="true"></span>Verified</span>' : ""; }
  function acct(s) {
    return '<span class="sv-plat">' + esc(label(s.platform)) + '</span> <a href="' + esc(link(s)) + '" target="_blank" rel="noopener nofollow">@' + esc(s.handle) + "</a> " + badge(s);
  }

  /* ---- public view ---- */
  function mountView(anchor, id) {
    anchor.insertAdjacentHTML("afterend", '<div class="pf-card pf-sec sv-sec" data-socials-view="' + esc(id) + '" hidden><h2><span class="ch-ico i-globe" aria-hidden="true"></span>Social accounts</h2><ul class="sv-list" data-sv-body></ul>' +
      '<p class="small muted">Verified means Creator Hub checked the account belongs to this creator. Numbers are as the creator reported them unless marked as checked.</p></div>');
    var box = document.querySelector('[data-socials-view="' + id + '"]');
    rpc("creator_socials_of", { target: id }).then(function (list) {
      list = list || []; if (!list.length) return;
      box.querySelector("[data-sv-body]").innerHTML = list.map(function (s) { return '<li data-sv="' + esc(s.platform) + '">' + acct(s) + "<br>" + stats(s) + "</li>"; }).join("");
      box.hidden = false;
    }, function () { /* the profile itself shows any access error */ });
  }

  /* ---- own editor ---- */
  function statusHtml(s, methods) {
    if (s.status === "verified") return '<p class="small" data-sv-status="verified">Verified ' + (s.verified_at ? esc(day(String(s.verified_at).slice(0, 10))) : "") + ". Changing the handle removes the badge.</p>";
    if (s.status === "pending") return '<p class="small" data-sv-status="pending"><span class="ch-ico i-clock" aria-hidden="true"></span> Waiting for review (' + esc(s.method === "screenshot" ? "screenshot" : "code in bio") + ")." +
      (s.method === "bio_code" ? " Keep <code>" + esc(s.bio_code) + "</code> in your bio until it is verified." : "") + "</p>";
    var m = (methods || []).map(function (x) { return x.key; });
    var h = (s.status === "rejected" ? '<p class="dr-err" data-sv-status="rejected">Not verified: ' + esc(s.review_note || "try again") + "</p>" : '<p class="small ccx-muted" data-sv-status="unverified">Not verified yet.</p>') + '<div class="sv-verify">';
    if (m.indexOf("bio_code") >= 0) h += '<div class="sv-way"><b>Code in your bio</b><p class="small">Add <code data-sv-code>' + esc(s.bio_code) + "</code> to your " + esc(label(s.platform)) + ' bio, then ask for review. You can remove it once verified.</p><button type="button" class="ccx-btn small" data-sv-req="bio_code" data-sv-id="' + esc(s.id) + '">I added the code</button></div>';
    if (m.indexOf("screenshot") >= 0) h += '<div class="sv-way"><b>Screenshot</b><p class="small">A screenshot of your profile while signed in, showing the handle and follower count. Only Creator Hub reviewers see it.</p><label class="ccx-btn small ghost sv-file">Upload screenshot<input type="file" accept="image/png,image/jpeg,image/webp" data-sv-shot="' + esc(s.id) + '" hidden></label></div>';
    return h + '</div><p class="dr-err" role="alert" data-sv-error="' + esc(s.id) + '"></p>';
  }
  function formHtml(s) {
    s = s || {};
    return '<form data-sv-form class="sv-form"><label>Platform <select name="platform"' + (s.platform ? " disabled" : "") + ">" + P.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === s.platform ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
      '<label>Handle <input name="handle" required maxlength="51" placeholder="@yourname" value="' + esc(s.handle ? "@" + s.handle : "") + '"></label>' +
      '<label>Followers <span class="ccx-muted">(optional)</span><input name="followers" type="number" min="0" step="1" value="' + esc(s.followers != null ? s.followers : "") + '"></label>' +
      '<label>Engagement % <span class="ccx-muted">(optional)</span><input name="engagement" type="number" min="0" max="100" step="0.01" value="' + esc(s.engagement_pct != null ? Number(s.engagement_pct) : "") + '"></label>' +
      '<div class="dr-row"><button type="submit" class="ccx-btn small">Save</button> <button type="button" class="ccx-btn small ghost" data-sv-cancel>Cancel</button></div><p class="dr-err" role="alert" data-sv-form-error></p></form>';
  }
  function editorHtml() {
    var d = S.data || { socials: [], methods: [] };
    var list = d.socials.map(function (s) {
      if (S.editing === s.id) return '<li data-sv="' + esc(s.platform) + '">' + formHtml(s) + "</li>";
      return '<li data-sv="' + esc(s.platform) + '"><div class="sv-row">' + acct(s) + ' <span class="sv-acts"><button type="button" class="ccx-btn small ghost" data-sv-edit="' + esc(s.id) + '">Edit</button> <button type="button" class="ccx-btn small ghost" data-sv-remove="' + esc(s.id) + '">Remove</button></span></div>' + stats(s) + statusHtml(s, d.methods) + "</li>";
    }).join("");
    return '<h2><span class="ch-ico i-globe" aria-hidden="true"></span>Social accounts</h2>' +
      '<p class="small muted">Link the accounts you post on. Brands see the handle, a Verified badge once Creator Hub checks it, and the numbers you enter, labelled as self-reported.</p>' +
      (list ? '<ul class="sv-list">' + list + "</ul>" : '<p class="ccx-muted" data-sv-empty>No accounts linked yet.</p>') +
      (S.editing === "new" ? formHtml(null) : d.socials.length < 6 ? '<button type="button" class="ccx-btn small" data-sv-add>Add an account</button>' : "") +
      '<p class="dr-err" role="alert" data-sv-top-error></p>';
  }
  function repaint() { var sec = document.querySelector("[data-socials]"); if (sec) sec.innerHTML = editorHtml(); }
  function load() {
    return rpc("my_socials").then(function (d) { S.data = { socials: (d && d.socials) || [], methods: (d && d.methods) || [] }; repaint(); },
      function (e) { var sec = document.querySelector("[data-socials]"); if (sec) sec.innerHTML = '<h2>Social accounts</h2><p class="dr-err" data-sv-load-error>' + esc(errText(e)) + "</p>"; });
  }
  function mountEditor(hero) {
    hero.insertAdjacentHTML("afterend", '<section class="pf-card pf-sec sv-sec" data-socials><h2>Social accounts</h2><p class="muted">Loading…</p></section>');
    load();
  }
  function scan() {
    if (!client()) return;
    var h = String(location.hash || "");
    if (/^#\/profile/.test(h) && isCreator()) {
      var hero = document.querySelector("#pfRoot .pf-creator .pf-hero");
      if (hero && !document.querySelector("[data-socials]")) mountEditor(hero);
    }
    var m = h.match(/^#\/in\/([0-9a-f-]{36})/i);
    if (m && UUID.test(m[1])) {
      var ready = document.querySelector('[data-pl-public="ready"]');
      if (ready && !document.querySelector('[data-socials-view="' + m[1] + '"]')) mountView(document.querySelector("[data-review-profile]") || ready, m[1]);
    }
  }
  function find(id) { return ((S.data && S.data.socials) || []).filter(function (s) { return s.id === id; })[0]; }
  function setErr(sel, msg) { var el = document.querySelector(sel); if (el) el.textContent = msg; }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t || !t.closest("[data-socials]")) return;
    if (t.closest("[data-sv-add]")) { S.editing = "new"; repaint(); var i = document.querySelector("[data-sv-form] [name=handle]"); if (i) i.focus(); return; }
    if (t.closest("[data-sv-cancel]")) { S.editing = null; repaint(); return; }
    var ed = t.closest("[data-sv-edit]"); if (ed) { S.editing = ed.getAttribute("data-sv-edit"); repaint(); return; }
    var rm = t.closest("[data-sv-remove]");
    if (rm) {
      var s = find(rm.getAttribute("data-sv-remove"));
      if (!root.confirm("Remove " + label(s.platform) + " @" + s.handle + "?" + (s.status === "verified" ? " Its Verified badge goes too." : ""))) return;
      rpc("remove_social", { target_social: s.id }).then(load, function (x) { setErr("[data-sv-top-error]", errText(x)); });
      return;
    }
    var rq = t.closest("[data-sv-req]");
    if (rq) {
      var id = rq.getAttribute("data-sv-id"); rq.disabled = true;
      rpc("request_social_verification", { target_social: id, verify_method: rq.getAttribute("data-sv-req") }).then(load,
        function (x) { rq.disabled = false; setErr('[data-sv-error="' + id + '"]', errText(x)); });
    }
  });
  document.addEventListener("change", function (e) {
    var inp = e.target; if (!inp.matches || !inp.matches("[data-sv-shot]")) return;
    var id = inp.getAttribute("data-sv-shot"), f = inp.files && inp.files[0]; if (!f) return;
    var ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" })[f.type];
    var eSel = '[data-sv-error="' + id + '"]';
    if (!ext) { setErr(eSel, "Upload a PNG, JPG or WebP screenshot."); return; }
    if (f.size > 5 * 1024 * 1024) { setErr(eSel, "The screenshot must be 5 MB or smaller."); return; }
    setErr(eSel, ""); inp.disabled = true;
    var wrap = inp.closest(".sv-way"); if (wrap) wrap.insertAdjacentHTML("beforeend", '<p class="small ccx-muted" data-sv-uploading>Uploading…</p>');
    rpc("start_social_proof", { target_social: id, file_ext: ext }).then(function (path) {
      return client().storage.from("social-proofs").upload(path, f, { contentType: f.type, upsert: false }).then(function (r) { if (r.error) throw new Error(r.error.message || "Upload failed."); });
    }).then(function () { return rpc("request_social_verification", { target_social: id, verify_method: "screenshot" }); })
      .then(load, function (x) { inp.disabled = false; var u = document.querySelector("[data-sv-uploading]"); if (u) u.remove(); setErr(eSel, errText(x)); });
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.matches || !f.matches("[data-sv-form]")) return;
    e.preventDefault();
    var g = function (n) { return String(f.elements[n].value || "").trim(); };
    var cur = S.editing !== "new" ? find(S.editing) : null;
    var handle = g("handle").replace(/^@/, "");
    if (!/^[A-Za-z0-9._-]{1,50}$/.test(handle)) { f.querySelector("[data-sv-form-error]").textContent = "Enter the handle without spaces (letters, numbers, . _ -)."; return; }
    if (cur && cur.status === "verified" && handle.toLowerCase() !== cur.handle && !root.confirm("Changing the handle removes the Verified badge. Continue?")) return;
    var fl = g("followers"), en = g("engagement");
    f.querySelector('button[type="submit"]').disabled = true;
    rpc("save_social", { social_platform: cur ? cur.platform : g("platform"), social_handle: handle, follower_count: fl === "" ? null : parseInt(fl, 10), engagement: en === "" ? null : parseFloat(en) })
      .then(function () { S.editing = null; return load(); }, function (x) { f.querySelector('button[type="submit"]').disabled = false; f.querySelector("[data-sv-form-error]").textContent = errText(x); });
  });
  var queued = false;
  function soon() { if (queued) return; queued = true; (root.requestAnimationFrame || setTimeout)(function () { queued = false; scan(); }); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("ch-auth-ready", soon);
  root.addEventListener("hashchange", function () { S.editing = null; soon(); });
  root.SocialsLive = { _state: S };
})(typeof window !== "undefined" ? window : this);
