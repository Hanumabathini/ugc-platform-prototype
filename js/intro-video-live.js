/* Intro video link on the profile and on applications (research idea E1, switch "intro_video").
 * Server: 20261203136000_intro_video.sql. Creator Hub stores only a link to a hosted video (YouTube, Vimeo, Loom,
 * TikTok or Instagram), 30 to 60 seconds; nothing is embedded or uploaded, and the link opens on the host's site.
 *   Own profile (#/profile, signed-in creator): an "Intro video" card to add, change or remove the link.
 *   Public profile (#/in/<id>): the intro, when the viewer may see the profile.
 *   Open briefs (creator desk): "Add an intro video" on each Apply form: attach the profile intro or another link.
 *     Sent right after the application (attach_application_intro_video); a refusal says the application is in.
 *   Business desk: each applicant with an intro shows "Intro video" with the host and length.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.intro_video === false) return;
  var HOSTS = [[/^https:\/\/(www\.|m\.)?youtube\.com\/(watch\?v=|shorts\/|embed\/)[A-Za-z0-9_-]{6,}/i, "YouTube"], [/^https:\/\/youtu\.be\/[A-Za-z0-9_-]{6,}/i, "YouTube"],
    [/^https:\/\/(www\.|player\.)?vimeo\.com\/(video\/)?[0-9]{5,}/i, "Vimeo"], [/^https:\/\/(www\.)?loom\.com\/(share|embed)\/[A-Za-z0-9]{8,}/i, "Loom"],
    [/^https:\/\/(www\.|m\.)?tiktok\.com\/@[A-Za-z0-9._-]+\/video\/[0-9]{6,}/i, "TikTok"], [/^https:\/\/(www\.)?instagram\.com\/(reel|reels|p)\/[A-Za-z0-9_-]{5,}/i, "Instagram"]];
  var mine = null, mineAt = 0, mineP = null, pend = {}, notes = {}, pub = {}, briefCache = {}, wrapped = false, t = 0;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function host(u) { u = String(u || "").trim(); if (u.length > 500 || /[\s<>"'\\]/.test(u)) return null; for (var i = 0; i < HOSTS.length; i++) if (HOSTS[i][0].test(u)) return HOSTS[i][1]; return null; }
  function valid(v) { return v && typeof v === "object" && typeof v.url === "string" && host(v.url); }
  function check(url, secs) {
    if (!host(url)) return "Use an https link to a video on YouTube, Vimeo, Loom, TikTok or Instagram.";
    if (!(secs >= 30 && secs <= 60)) return "An intro video is 30 to 60 seconds long.";
    return "";
  }
  function link(v, label) {
    return '<a class="iv-link" href="' + esc(v.url) + '" target="_blank" rel="noopener nofollow noreferrer" data-iv-link>' + esc(label || "Watch the intro") + "</a>" +
      ' <span class="ccx-muted small">' + esc(host(v.url)) + " · " + esc(v.seconds) + " s" + (v.caption ? " · " + esc(v.caption) : "") + "</span>";
  }
  function loadMine(force) {
    if (!force && mineP && Date.now() - mineAt < 30000) return mineP;
    mineAt = Date.now();
    mineP = rpc("my_intro_video").then(function (v) { mine = valid(v) ? v : null; return mine; }, function () { mine = null; return null; });
    return mineP;
  }

  // Own profile
  function ownCard(el) {
    var v = mine;
    el.innerHTML = '<h2>Intro video</h2><p class="muted">Optional: a 30 to 60 second hello, as a link to a video on YouTube, Vimeo, Loom, TikTok or Instagram. Brands see it on your profile and you can attach it when you apply. It opens on that site; Creator Hub only keeps the link.</p>' +
      (v ? '<p data-iv-current>' + link(v, "Your intro") + "</p>" : '<p class="muted" data-iv-none>No intro video yet.</p>') +
      '<form class="iv-form" data-iv-form novalidate><label>Video link <input name="url" type="url" inputmode="url" maxlength="500" placeholder="https://www.loom.com/share/…" value="' + esc(v ? v.url : "") + '"></label>' +
      '<label>Length (seconds) <input name="seconds" type="number" min="30" max="60" step="1" value="' + esc(v ? v.seconds : 45) + '"></label>' +
      '<label class="iv-wide">Caption (optional) <input name="caption" maxlength="140" placeholder="Skincare creator, natural light" value="' + esc(v ? v.caption : "") + '"></label>' +
      '<div class="iv-row"><button class="pf-btn primary sm" type="submit">' + (v ? "Save" : "Add intro video") + "</button>" + (v ? ' <button class="pf-btn sm" type="button" data-iv-remove>Remove</button>' : "") + "</div>" +
      '<p class="iv-msg" role="status" data-iv-msg></p></form>';
  }
  function mountOwn() {
    var pf = document.getElementById("pfRoot");
    if (!pf || !/^#\/profile\b/.test(location.hash || "") || !(root.ProfileLive && root.ProfileLive.enabled && root.ProfileLive.enabled())) return;
    if (pf.querySelector("[data-iv-own]")) return;
    var first = pf.querySelector(".pf-card"); if (!first) return;
    first.insertAdjacentHTML("afterend", '<section class="pf-card pf-sec iv-sec" data-iv-own aria-live="polite"><p class="muted">Loading your intro video…</p></section>');
    var el = pf.querySelector("[data-iv-own]");
    loadMine(true).then(function () { if (el.isConnected) ownCard(el); });
  }
  // Public profile
  function mountPublic() {
    var m = /^#\/in\/([0-9a-f-]{36})/i.exec(location.hash || ""), pf = document.getElementById("pfRoot");
    if (!m || !pf || !pf.querySelector('[data-pl-public="ready"]') || pf.querySelector("[data-iv-public]")) return;
    var id = m[1].toLowerCase(), anchor = pf.querySelector("[data-track-profile]") || pf.querySelector('[data-pl-public="ready"]');
    anchor.insertAdjacentHTML("afterend", '<section class="pf-card pf-sec iv-sec" data-iv-public="' + esc(id) + '" hidden></section>');
    var el = pf.querySelector("[data-iv-public]");
    var show = function (v) { if (!el.isConnected || !valid(v)) return; el.innerHTML = '<h2>Intro video</h2><p>' + link(v) + "</p>"; el.hidden = false; };
    if (pub[id] && Date.now() - pub[id].at < 30000) { show(pub[id].v); return; }
    rpc("creator_intro_videos", { target_creators: [id] }).then(function (rows) { var v = (rows || [])[0] || null; pub[id] = { v: v, at: Date.now() }; show(v); }, function () {});
  }
  // Apply forms (creator desk)
  function applyBox(f) {
    if (f.querySelector("[data-iv-apply]")) return;
    var b = f.getAttribute("data-brief");
    f.insertAdjacentHTML("beforeend", '<details class="iv-apply" data-iv-apply><summary>Add an intro video (optional)</summary>' +
      (mine ? '<label class="iv-check"><input type="checkbox" name="ivProfile" data-iv-use-profile> Attach my profile intro (' + esc(host(mine.url)) + ", " + esc(mine.seconds) + " s)</label>" : "") +
      '<label>' + (mine ? "Or another link" : "Video link") + ' <input name="ivUrl" type="url" inputmode="url" maxlength="500" placeholder="https://www.loom.com/share/…"></label>' +
      '<label>Seconds <input name="ivSeconds" type="number" min="30" max="60" step="1" value="45"></label>' +
      '<p class="ccx-muted small">30 to 60 seconds on YouTube, Vimeo, Loom, TikTok or Instagram. Only the brand on this brief sees it.</p></details>');
    if (notes[b]) f.insertAdjacentHTML("afterend", notes[b]);
  }
  function wrapApply() {
    var api = root.DealData && root.DealData.live; if (wrapped || !api || !api.apply) return;
    wrapped = true;
    var orig = api.apply;
    api.apply = function (briefId) {
      var p = pend[briefId]; delete pend[briefId];
      return orig.apply(this, arguments).then(function (res) {
        if (!p) return res;
        return rpc("attach_application_intro_video", { target_brief: briefId, video_url: p.url || "", video_seconds: p.seconds || null, use_profile: !!p.profile })
          .then(function (v) { notes[briefId] = '<p class="iv-note" role="status" data-iv-sent>Intro video attached' + (valid(v) ? ": " + esc(host(v.url)) + ", " + esc(v.seconds) + " s" : "") + ".</p>"; },
            function (e) { notes[briefId] = '<p class="iv-note iv-err" role="alert" data-iv-err>You applied, but the intro video was not attached: ' + esc(e.message) + "</p>"; })
          .then(function () { return res; });
      });
    };
  }
  function placeNotes() {
    Object.keys(notes).forEach(function (b) {
      var slot = document.querySelector('[data-live-open] [data-track-b="' + b + '"]'); if (!slot) return;
      var li = slot.closest("li"); if (!li || li.querySelector("[data-iv-sent], [data-iv-err]")) return;
      li.insertAdjacentHTML("beforeend", notes[b]);
    });
  }
  // Business desk applicants
  function applicants() {
    var rows = [].slice.call(document.querySelectorAll("[data-live-briefs] > li")), ids = [];
    rows.forEach(function (li) { var x = li.querySelector("[data-brief]"); if (x && li.querySelector(":scope > ul > li [data-track-c]")) ids.push(x.getAttribute("data-brief")); });
    var need = ids.filter(function (id, i) { return ids.indexOf(id) === i && !(briefCache[id] && Date.now() - briefCache[id].at < 30000); });
    var paint = function () {
      rows.forEach(function (li) {
        var x = li.querySelector("[data-brief]"), c = x && briefCache[x.getAttribute("data-brief")]; if (!c) return;
        [].forEach.call(li.querySelectorAll(":scope > ul > li"), function (row) {
          if (row.querySelector("[data-iv-applicant]")) return;
          var tc = row.querySelector("[data-track-c]"), v = tc && c.by[tc.getAttribute("data-track-c")];
          if (v) tc.insertAdjacentHTML("beforebegin", '<span class="iv-app" data-iv-applicant>' + link(v, "Intro video") + "</span><br>");
        });
      });
    };
    if (!need.length) { paint(); return; }
    need.forEach(function (id) { briefCache[id] = { at: Date.now(), by: {} }; });
    rpc("brief_intro_videos", { target_briefs: need.slice(0, 50) }).then(function (list) {
      (list || []).forEach(function (v) { if (briefCache[v.brief_id] && valid(v)) briefCache[v.brief_id].by[v.creator_id] = v; });
      paint();
    }, function () {});
  }

  function scan() {
    if (!client()) return;
    mountOwn(); mountPublic();
    var forms = document.querySelectorAll('form[data-live-form="apply"]');
    if (forms.length) { wrapApply(); loadMine(false).then(function () { [].forEach.call(document.querySelectorAll('form[data-live-form="apply"]'), applyBox); placeNotes(); }); }
    if (document.querySelector("[data-live-briefs]")) applicants();
  }
  if (typeof document !== "undefined") {
    document.addEventListener("submit", function (ev) {
      var f = ev.target;
      if (f.matches && f.matches("[data-iv-form]")) {
        ev.preventDefault();
        var msg = f.querySelector("[data-iv-msg]"), url = f.url.value.trim(), secs = parseInt(f.seconds.value, 10), err = check(url, secs);
        if (err) { msg.textContent = err; return; }
        f.querySelector("button[type=submit]").disabled = true;
        rpc("set_intro_video", { video_url: url, video_seconds: secs, video_caption: f.caption.value.trim() }).then(function () {
          return loadMine(true);
        }).then(function () { var el = f.closest("[data-iv-own]"); ownCard(el); el.querySelector("[data-iv-msg]").textContent = "Saved. Brands see it on your profile."; },
          function (e) { f.querySelector("button[type=submit]").disabled = false; msg.textContent = e.message; });
        return;
      }
      if (f.matches && f.matches('form[data-live-form="apply"]') && f.querySelector("[data-iv-apply]")) {
        var b = f.getAttribute("data-brief"), prof = f.querySelector("[data-iv-use-profile]"), u = (f.elements.ivUrl.value || "").trim(), s = parseInt(f.elements.ivSeconds.value, 10);
        delete pend[b];
        if (u) {
          var e2 = check(u, s);
          if (e2) { ev.preventDefault(); ev.stopImmediatePropagation(); var d = f.querySelector("[data-iv-apply]"); d.open = true;
            var m = d.querySelector("[data-iv-apply-err]"); if (!m) { d.insertAdjacentHTML("beforeend", '<p class="iv-err" role="alert" data-iv-apply-err></p>'); m = d.querySelector("[data-iv-apply-err]"); } m.textContent = e2; return; }
          pend[b] = { url: u, seconds: s };
        } else if (prof && prof.checked) pend[b] = { profile: true };
      }
    }, true);
    document.addEventListener("click", function (ev) {
      var r = ev.target.closest && ev.target.closest("[data-iv-remove]"); if (!r) return;
      var el = r.closest("[data-iv-own]"); r.disabled = true;
      rpc("set_intro_video", { video_url: "", video_seconds: null, video_caption: "" }).then(function () { return loadMine(true); })
        .then(function () { ownCard(el); el.querySelector("[data-iv-msg]").textContent = "Removed."; }, function (e) { r.disabled = false; el.querySelector("[data-iv-msg]").textContent = e.message; });
    });
  }
  function soon() { if (t) return; t = setTimeout(function () { t = 0; scan(); }, 90); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].type === "attributes") { soon(); return; }
          for (var j = 0; j < list[i].addedNodes.length; j++) {
            var n = list[i].addedNodes[j];
            if (n.nodeType !== 1 || (n.closest && n.closest("[data-iv-own], [data-iv-public], [data-iv-apply], [data-iv-applicant], [data-iv-sent], [data-iv-err]"))) continue;
            soon(); return;
          }
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-pl-public", "data-live-ready"] });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
    root.addEventListener && root.addEventListener("hashchange", soon);
  }
  root.CH_INTRO_VIDEO = { host: host };
})(typeof window !== "undefined" ? window : this);
