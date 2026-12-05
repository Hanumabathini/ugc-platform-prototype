/* Why this match, and recommended briefs for creators — js/match-reasons-live.js (research idea E3)
 *
 * Creator side (signed-in creator accounts):
 *   - Home feed and the live deal desk: a "Recommended briefs" card with up to 6 open briefs, each with its match score and
 *     the plain reasons behind it (your niches named in the brief, budget per deliverable against your rate, deadline
 *     against your turnaround, your availability). "See brief" scrolls to the brief in Open briefs on the desk.
 *   - Open briefs on the desk: a "Fits you" line under each brief that matches something on your profile.
 * Business side: recommended creators (js/brief-recs-live.js) add "Available now" to the reasons when the creator is.
 * Reasons use only fields on the profile and on the brief; follower counts, views and ad spend are never used.
 * Server: 20261203138000_match_reasons.sql (brief_matches). Switch: CH_FEATURES.match_reasons. */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.match_reasons === false) return;
  var KEY = "creatorhub.matchBrief";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.client && A.user && !A.demo ? A.client : null; }
  function isCreator() { var A = root.CH_AUTH, m = A && A.user && A.user.user_metadata; return !!(m && m.role === "creator"); }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see matching briefs."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e, mode) { return root.CH_errText ? root.CH_errText(e, mode) : (e && e.message) || "That did not work."; }
  function money(minor, cur) {
    var n = Math.round(Number(minor || 0) / 100);
    return (cur === "USD" ? "$" : (cur || "") + " ") + n.toLocaleString("en-US");
  }
  // reasons that count in the creator's favour (the server also says when a budget is under the rate or a deadline is tight)
  function positive(r) { return !/ is (a little )?under your | sooner than your | limited availability/.test(r); }

  var S = { recs: null, recsAt: 0, recsP: null, fits: {}, asked: {} };
  function recs() {
    if (S.recs && Date.now() - S.recsAt < 60000) return Promise.resolve(S.recs);
    if (S.recsP) return S.recsP;
    S.recsP = rpc("brief_matches", { target_briefs: null }).then(function (rows) { S.recs = Array.isArray(rows) ? rows : []; S.recsAt = Date.now(); S.recsP = null; return S.recs; },
      function (e) { S.recsP = null; throw e; });
    return S.recsP;
  }

  function card(r, where) {
    var pay = r.compensation === "paid" ? money(r.budget_minor, r.currency) + " for " + r.deliverable_count + " deliverable" + (r.deliverable_count === 1 ? "" : "s") : "Paid in product";
    return '<li class="mr-item" data-mr-brief="' + esc(r.brief_id) + '"><div class="mr-head"><div><b>' + esc(r.title) + '</b><br><span class="ccx-muted">' + esc(r.org_name) + " · " + esc(pay) +
      (r.days_left != null ? " · due in " + esc(r.days_left) + " day" + (r.days_left === 1 ? "" : "s") : "") + '</span></div><span class="mr-score" title="Match score out of 100" data-mr-score>' + esc(r.score) + "</span></div>" +
      '<ul class="mr-why" aria-label="Why this brief">' + (r.reasons || []).map(function (x) { return '<li class="' + (positive(x) ? "" : "mr-minus") + '">' + esc(x) + "</li>"; }).join("") + "</ul>" +
      (where === "desk" ? '<button type="button" class="ccx-btn small" data-mr-see="' + esc(r.brief_id) + '" data-mr-title="' + esc(r.title) + '">See brief</button>'
        : '<a class="ccx-btn small" href="#/deal-room/live" data-mr-go="' + esc(r.brief_id) + '">See brief</a>') + "</li>";
  }
  function paint(box, where) {
    box.innerHTML = '<header class="dr-sec"><h2><span class="ch-ico i-star" aria-hidden="true"></span>Recommended briefs</h2><p>Open briefs that fit your profile, with the reasons. Ranked on your niches, formats and skills named in the brief, the budget per deliverable against your rate, the deadline against your turnaround and your availability. Follower counts are never used.</p></header><p class="ccx-muted" data-mr-loading>Loading…</p>';
    recs().then(function (rows) {
      if (!box.isConnected) return;
      box.setAttribute("data-mr-ready", String(rows.length));
      var l = box.querySelector("[data-mr-loading]"); if (!l) return;
      l.outerHTML = rows.length ? '<ul class="mr-list" data-mr-list>' + rows.map(function (r) { return card(r, where); }).join("") + "</ul>"
        : '<p class="ccx-muted" data-mr-empty>No open brief matches your profile yet. Adding niches, formats, a rate and your usual turnaround to your profile helps.</p>';
    }, function (e) {
      var l = box.querySelector("[data-mr-loading]"); if (l) l.outerHTML = '<p class="dr-err" data-mr-error>' + esc(errText(e, "read")) + "</p>";
    });
  }

  function findLi(id) {
    var slot = root.document.querySelector('[data-live-open] [data-track-b="' + (root.CSS && root.CSS.escape ? root.CSS.escape(id) : id) + '"]');
    return slot ? slot.closest("li") : null;
  }
  function seeBrief(id, title) {
    var li = findLi(id);
    if (li) { li.hidden = false; li.classList.add("mr-flash"); li.setAttribute("tabindex", "-1"); li.scrollIntoView({ block: "center" }); li.focus({ preventScroll: true }); return true; }
    var f = root.document.querySelector("form[data-live-form] input[name=q]");
    if (f && title) { f.value = title; var form = f.form; if (form.requestSubmit) form.requestSubmit(); else form.submit(); return true; }
    return false;
  }

  function fitLines() {
    var slots = root.document.querySelectorAll("[data-live-open] [data-track-b]"), ids = [];
    Array.prototype.forEach.call(slots, function (s) {
      var id = s.getAttribute("data-track-b"), li = s.closest("li");
      if (!li || li.querySelector("[data-mr-fit]")) return;
      if (S.fits[id] !== undefined) { put(li, S.fits[id]); return; }
      if (!S.asked[id]) ids.push(id);
    });
    if (!ids.length) return;
    ids = ids.slice(0, 100);
    ids.forEach(function (id) { S.asked[id] = 1; });
    rpc("brief_matches", { target_briefs: ids }).then(function (rows) {
      ids.forEach(function (id) { S.fits[id] = null; });
      (Array.isArray(rows) ? rows : []).forEach(function (r) { if (r && r.brief_id) S.fits[r.brief_id] = r; });
      fitLines();
    }, function () {});
  }
  function put(li, r) {
    if (!r) return;
    var good = (r.reasons || []).filter(positive).filter(function (x) { return !/^You are marked/.test(x); });
    if (!good.length || !(r.matched && r.matched.length || r.budget_fit === "fits")) return;
    var p = root.document.createElement("p");
    p.className = "mr-fit"; p.setAttribute("data-mr-fit", r.brief_id);
    p.innerHTML = '<span class="ccx-pill completed">Fits you</span> ' + good.slice(0, 2).map(esc).join(" · ");
    var anchor = li.querySelector("[data-track-b]");
    anchor.parentNode.insertBefore(p, anchor);
  }

  function scan() {
    var doc = root.document; if (!doc || !client() || !isCreator()) return;
    var open = doc.getElementById("lvOpen"), sec = open && open.closest("section");
    if (sec && !doc.querySelector("[data-mr-desk]")) {
      var box = doc.createElement("section"); box.className = "dr-card mr-card"; box.setAttribute("data-mr-desk", ""); box.setAttribute("aria-label", "Recommended briefs");
      sec.parentNode.insertBefore(box, sec); paint(box, "desk");
    }
    if (sec) {
      fitLines();
      var want = null; try { want = root.sessionStorage.getItem(KEY); } catch (e) {}
      if (want && doc.querySelector("[data-live-open]")) { try { root.sessionStorage.removeItem(KEY); } catch (e) {} var r = (S.recs || []).filter(function (x) { return x.brief_id === want; })[0]; seeBrief(want, r && r.title); }
    }
    var feed = doc.querySelector("section[data-feed-shared]");
    if (feed && !doc.querySelector("[data-mr-home]")) {
      var hb = doc.createElement("section"); hb.className = "card mr-card"; hb.setAttribute("data-mr-home", ""); hb.setAttribute("aria-label", "Recommended briefs");
      feed.parentNode.insertBefore(hb, feed); paint(hb, "home");
    }
  }

  if (root.document) {
    root.document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-mr-see], [data-mr-go]"); if (!t) return;
      if (t.hasAttribute("data-mr-see")) { e.preventDefault(); seeBrief(t.getAttribute("data-mr-see"), t.getAttribute("data-mr-title")); return; }
      try { root.sessionStorage.setItem(KEY, t.getAttribute("data-mr-go")); } catch (x) {}
    });
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 60); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.MatchReasonsLive = { scan: scan, positive: positive };
})(typeof window !== "undefined" ? window : globalThis);
