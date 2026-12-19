/* Review scores by named dimension, with abuse exclusion (research idea D1, switch "review_dimensions").
 * Server: 20261203135000_review_dimensions.sql. js/reviews-live.js is unchanged; this file adds to what it draws.
 *   Deal review form: three named 1-5 scores (brand on a creator: content quality, professionalism, followed the brief;
 *     creator on a brand: brief clarity, replied on time, paid as agreed). Optional, but all three or none; they are
 *     saved right after the review (submit_review_scores) and cannot be changed.
 *   Rating summaries ([data-review-c] / [data-review-o]): the average per dimension underneath.
 *   Review lists: each review's scores; a review by an account flagged for abuse is marked "Not counted".
 *   Admin console: flag an account for review abuse with a reason, see open flags, clear one.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.review_dimensions === false) return;
  var DIMS = { business: [["content_quality", "Content quality"], ["professionalism", "Professionalism"], ["followed_brief", "Followed the brief"]],
    creator: [["brief_clarity", "Brief clarity"], ["replied_on_time", "Replied on time"], ["paid_as_agreed", "Paid as agreed"]] };
  var LABEL = {}; DIMS.business.concat(DIMS.creator).forEach(function (d) { LABEL[d[0]] = d[1]; });
  var pending = null, t = 0, dimCache = { c: {}, o: {} }, detCache = {}, busy = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args, c) { c = c || client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function scoreLine(map) { var k = Object.keys(map || {}); return k.length ? k.sort().map(function (d) { return esc(LABEL[d] || d) + " " + esc(map[d]); }).join(" · ") : ""; }

  // Deal review form
  function enhanceForm(f) {
    if (f.querySelector("[data-rd-form]")) return;
    var legend = (f.querySelector("legend") || {}).textContent || "", side = /for the brand/i.test(legend) ? "creator" : "business";
    var fs = f.querySelector(".rv-pick") || f.firstChild;
    fs.insertAdjacentHTML("afterend", '<fieldset class="rd-dims" data-rd-form="' + side + '"><legend>Scores (optional; all three or none)</legend>' + DIMS[side].map(function (d) {
      return '<div class="rd-dim" role="radiogroup" aria-label="' + esc(d[1]) + '"><span>' + esc(d[1]) + "</span>" + [1, 2, 3, 4, 5].map(function (n) {
        return '<label><input type="radio" name="rd_' + d[0] + '" value="' + n + '"> ' + n + "</label>"; }).join(" ") + "</div>"; }).join("") + "</fieldset>");
  }
  function readDims(f) {
    var box = f.querySelector("[data-rd-form]"); if (!box) return null;
    var out = {}, n = 0; DIMS[box.getAttribute("data-rd-form")].forEach(function (d) { var x = f.querySelector('input[name="rd_' + d[0] + '"]:checked'); if (x) { out[d[0]] = Number(x.value); n++; } });
    return { n: n, scores: out };
  }
  function afterSubmit() {
    if (!pending || busy) return;
    var sec = document.querySelector('[data-review-deal][data-brief="' + pending.brief + '"][data-creator="' + pending.creator + '"]');
    if (!sec || !sec.querySelector("[data-review-mine]")) return;
    var p = pending; pending = null; busy = true;
    rpc("submit_review_scores", { target_brief: p.brief, target_creator: p.creator, scores: p.scores }).then(function (x) {
      busy = false; var mine = sec.querySelector("[data-review-mine]");
      if (mine) mine.insertAdjacentHTML("beforeend", '<br><span class="rd-scores" data-rd-mine>' + scoreLine(x && x.scores) + "</span>");
    }, function (e) { busy = false; var m = sec.querySelector("[data-review-msg]"); if (m) m.insertAdjacentHTML("afterend", '<p class="rd-err" role="alert" data-rd-err>Your review is saved, but the scores were not: ' + esc(e.message) + "</p>"); });
  }

  // Averages under summaries
  function summaries() {
    [["c", "data-review-c", "creator_review_dimensions", "target_creators", "creator_id"], ["o", "data-review-o", "org_review_dimensions", "target_orgs", "org_id"]].forEach(function (k) {
      var nodes = [].slice.call(document.querySelectorAll("[" + k[1] + '][data-review-done="1"]')).filter(function (n) { return !n.nextElementSibling || !n.nextElementSibling.hasAttribute("data-rd-sum"); });
      if (!nodes.length) return;
      var ids = nodes.map(function (n) { return n.getAttribute(k[1]); }).filter(function (id, i, a) { return a.indexOf(id) === i; });
      var need = ids.filter(function (id) { return !dimCache[k[0]][id]; }).slice(0, 100);
      nodes.forEach(function (n) { n.insertAdjacentHTML("afterend", '<span class="rd-sum small" data-rd-sum="' + esc(n.getAttribute(k[1])) + '"></span>'); });
      var fill = function () { nodes.forEach(function (n) { var s = n.nextElementSibling, m = dimCache[k[0]][n.getAttribute(k[1])]; if (s && m && m.line) s.innerHTML = " " + m.line; }); };
      if (!need.length) { fill(); return; }
      var a = {}; a[k[3]] = need;
      rpc(k[2], a).then(function (rows) {
        need.forEach(function (id) { dimCache[k[0]][id] = { line: "" }; });
        var by = {}; (rows || []).forEach(function (r) { (by[r[k[4]]] = by[r[k[4]]] || {})[r.dimension] = r.average_score; });
        Object.keys(by).forEach(function (id) { dimCache[k[0]][id] = { line: scoreLine(by[id]) }; });
        fill();
      }, function () {});
    });
  }
  // Scores on each review in a list
  function lists() {
    var lis = [].slice.call(document.querySelectorAll("[data-review-list-c] li[data-review-id], [data-review-list-b] li[data-review-id], [data-review-theirs] li[data-review-id]"))
      .filter(function (li) { return !li.querySelector("[data-rd-item]"); });
    if (!lis.length) return;
    var ids = lis.map(function (li) { return li.getAttribute("data-review-id"); }), need = ids.filter(function (id, i) { return ids.indexOf(id) === i && !detCache[id]; }).slice(0, 100);
    lis.forEach(function (li) { (li.querySelector("div") || li).insertAdjacentHTML("beforeend", '<span data-rd-item></span>'); });
    var fill = function () { lis.forEach(function (li) { var d = detCache[li.getAttribute("data-review-id")], s = li.querySelector("[data-rd-item]"); if (!d || !s) return;
      s.innerHTML = (scoreLine(d.scores) ? '<br><span class="rd-scores">' + scoreLine(d.scores) + "</span>" : "") + (d.counted === false && !li.querySelector("[data-review-hidden]") ? ' <span class="ccx-pill warn" data-rd-uncounted title="Written by an account flagged for review abuse. Still shown, not counted in averages.">Not counted</span>' : ""); }); };
    if (!need.length) { fill(); return; }
    rpc("review_score_details", { target_reviews: need }).then(function (rows) {
      need.forEach(function (id) { detCache[id] = { scores: {}, counted: true }; });
      (rows || []).forEach(function (r) { detCache[r.review_id] = r; }); fill();
    }, function () {});
  }

  // Admin console
  function mountAdmin(wrap, c) {
    if (wrap.querySelector("#live-review-abuse")) return;
    var anchor = wrap.querySelector("#live-reviews") || wrap.querySelector("#live-moderation"); if (!anchor) return;
    anchor.insertAdjacentHTML("afterend", '<section class="admin-section" id="live-review-abuse" aria-labelledby="live-review-abuse-title">' +
      '<h2 id="live-review-abuse-title"><i class="ch-ico i-star" aria-hidden="true"></i>Review abuse</h2>' +
      '<p class="admin-section-intro">Flag an account whose reviews are abusive (for example revenge or swapped reviews). Its reviews stay visible, marked "Not counted", and are left out of the other side\'s averages until the flag is cleared. Every change is in the audit log.</p>' +
      '<form class="admin-live-inline" data-rd-flag><label class="admin-field">Account id<input name="user" required pattern="[0-9a-fA-F-]{36}" autocomplete="off"></label>' +
      '<label class="admin-field">Reason<input name="reason" required minlength="10" maxlength="500" autocomplete="off"></label><button class="admin-btn" type="submit">Flag account</button></form>' +
      '<p class="admin-count" id="live-review-abuse-msg" role="status"></p><ul class="admin-live-queue" id="live-review-abuse-list"></ul></section>');
    var nav = wrap.querySelector('.admin-sections a[href="#live-reviews"]') || wrap.querySelector('.admin-sections a[href="#live-moderation"]');
    if (nav) nav.insertAdjacentHTML("afterend", '<a href="#live-review-abuse">Review abuse</a>');
    var el = wrap.querySelector("#live-review-abuse"), msg = el.querySelector("#live-review-abuse-msg");
    function say(m, bad) { msg.textContent = m; msg.classList.toggle("admin-live-error", !!bad); }
    function reload(keep) {
      return rpc("admin_review_abuse_flags", { only_open: true }, c).then(function (rows) {
        rows = rows || [];
        el.querySelector("#live-review-abuse-list").innerHTML = rows.map(function (r) {
          return '<li class="admin-live-item" data-rd-flagged="' + esc(r.user_id) + '"><p><strong>' + esc(r.display_name || r.user_id) + "</strong> · " + esc(r.reviews_written) + " review(s) written · flagged " + esc(String(r.flagged_at).slice(0, 10)) + "<br>" + esc(r.reason) + "</p>" +
            '<form class="admin-live-inline" data-rd-clear="' + esc(r.user_id) + '"><label class="admin-field">Note<input name="note" maxlength="500" autocomplete="off"></label><button class="admin-btn" type="submit">Clear flag</button></form></li>'; }).join("") || '<li class="admin-live-item">No accounts flagged.</li>';
        if (!keep) say(rows.length + " flagged account" + (rows.length === 1 ? "" : "s") + ".");
        el.setAttribute("data-rd-ready", "1");
      }, function (e) { say(e.message, true); el.setAttribute("data-rd-ready", "error"); });
    }
    el.addEventListener("submit", function (ev) {
      var f = ev.target; ev.preventDefault(); var btn = f.querySelector("button"); btn.disabled = true;
      var p = f.hasAttribute("data-rd-flag") ? rpc("admin_flag_review_abuse", { target_user: f.user.value.trim(), flag_reason: f.reason.value.trim() }, c)
        : rpc("admin_clear_review_abuse", { target_user: f.getAttribute("data-rd-clear"), note: f.note.value.trim() }, c);
      p.then(function () { say(f.hasAttribute("data-rd-flag") ? "Flagged. Their reviews no longer count." : "Cleared. Their reviews count again."); if (f.hasAttribute("data-rd-flag")) f.reset(); btn.disabled = false; return reload(true); },
        function (e) { btn.disabled = false; say(e.message, true); });
    });
    reload(false);
  }
  function admin() {
    var wrap = document.getElementById("admin-live"), c = root.CH_AUTH && root.CH_AUTH.client; if (!wrap || !c) return;
    var role = wrap.getAttribute("data-live-ready"); if (role === "admin" || role === "moderator") mountAdmin(wrap, c);
  }
  function scan() {
    if (document.getElementById("admin-live")) { admin(); return; }
    if (!client()) return;
    [].forEach.call(document.querySelectorAll("form[data-review-form]"), enhanceForm);
    afterSubmit(); summaries(); lists();
  }
  if (typeof document !== "undefined") {
    // Capture phase: runs before reviews-live.js sends the review.
    document.addEventListener("submit", function (ev) {
      var f = ev.target; if (!f.matches || !f.matches("form[data-review-form]")) return;
      var d = readDims(f), sec = f.closest("[data-review-deal]"); if (!d || !sec) return;
      if (d.n && d.n < 3) {
        ev.preventDefault(); ev.stopImmediatePropagation();
        var m = sec.querySelector("[data-review-msg]"); if (m) m.textContent = "Give all three scores, or none."; return;
      }
      pending = d.n === 3 ? { brief: sec.getAttribute("data-brief"), creator: sec.getAttribute("data-creator"), scores: d.scores } : null;
    }, true);
  }
  function soon() { if (t) return; t = setTimeout(function () { t = 0; scan(); }, 90); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var m = list[i];
          if (m.type === "attributes") { soon(); return; }
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType !== 1 || (n.closest && n.closest("[data-rd-form], [data-rd-sum], [data-rd-item], [data-rd-mine], #live-review-abuse"))) continue;
            soon(); return;
          }
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-review-done", "data-live-ready"] });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
  }
})(typeof window !== "undefined" ? window : this);
