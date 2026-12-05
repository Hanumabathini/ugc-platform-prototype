/* Recommended creators on a brief — js/brief-recs-live.js (platform upgrade 1)
 *
 * On the brand desk, under each open brief: a collapsed "Recommended creators" that loads when opened. Up to 10 listed creators,
 * ranked on the server by niche fit with the brief, on-time delivery on Creator Hub, brand reviews and rate against the budget per
 * deliverable. Every pick shows its reasons; nothing uses follower counts, views or ad spend. One click invites (invite_creator),
 * which starts the same private deal as inviting an applicant.
 * Server: 20261203117000_brief_recommendations.sql (brief_recommendations). js/deal-live.js only renders the hook. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.brief_recs === false) return;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see recommendations."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function dealHref(b, c) { return "#/deal-room/live/" + encodeURIComponent(b) + "/" + encodeURIComponent(c); }
  var FIT = { fits: ["Fits your budget", "completed"], close: ["Close to budget", "review"], above: ["Above budget", ""], not_compared: ["Rate in USD", ""], no_rate: ["No rate listed", ""] };
  // Research idea E3 (CH_FEATURES.match_reasons): "Available now" joins the reasons when the creator is marked available.
  function why(r) {
    var w = (r.reasons || []).slice();
    if (!(root.CH_FEATURES && root.CH_FEATURES.match_reasons === false) && r.availability === "available") w.push("Available now");
    return w;
  }
  function card(r, brief) {
    var f = FIT[r.rate_fit] || ["", ""];
    var av = root.CH_IMG ? root.CH_IMG.avatar(r.name) : "";
    return '<li class="rc-card" data-rec="' + esc(r.creator_id) + '"><div class="rc-head">' + av + '<div><b><a href="#/in/' + esc(r.creator_id) + '">' + esc(r.name) + "</a></b>" +
      (r.headline ? '<br><span class="ccx-muted">' + esc(r.headline) + "</span>" : "") + "</div>" +
      '<span class="rc-score" title="Match score out of 100" data-rec-score>' + esc(r.score) + "</span></div>" +
      '<ul class="rc-why" aria-label="Why this creator">' + why(r).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      '<p class="rc-foot">' + (f[0] ? '<span class="ccx-pill ' + f[1] + '" data-rec-fit="' + esc(r.rate_fit) + '">' + esc(f[0]) + "</span> " : "") +
      '<span class="ccx-muted">' + esc(r.portfolio_count) + " portfolio piece" + (Number(r.portfolio_count) === 1 ? "" : "s") + "</span> " +
      '<button type="button" class="ccx-btn small" data-rec-invite="' + esc(r.creator_id) + '" data-brief="' + esc(brief) + '">Invite to deal</button></p></li>';
  }
  function render(box, rows, brief) {
    if (!rows.length) { box.innerHTML = '<p class="ccx-muted" data-rec-empty>No listed creator matches this brief yet. Naming the product, niche and format in the brief helps; you can also search Find creators.</p>'; return; }
    box.innerHTML = '<p class="ccx-muted">Ranked by fit with your brief, on-time record, brand reviews and rate against your budget per deliverable. Follower counts are never used. Creators who applied or were invited are not repeated here.</p>' +
      '<ul class="rc-list" data-rec-list>' + rows.map(function (r) { return card(r, brief); }).join("") + "</ul>";
    Array.prototype.forEach.call(box.querySelectorAll("[data-rec-invite]"), function (btn) {
      btn.addEventListener("click", function () {
        var c = btn.getAttribute("data-rec-invite"), li = btn.closest("[data-rec]"), msg;
        btn.disabled = true; btn.textContent = "Inviting…";
        rpc("invite_creator", { target_brief: brief, target_creator: c }).then(function () {
          btn.outerHTML = '<span class="ccx-pill completed" data-rec-invited>Invited</span> <a href="' + dealHref(brief, c) + '">Open deal</a>';
        }, function (e) {
          btn.disabled = false; btn.textContent = "Invite to deal";
          msg = li.querySelector("[data-rec-error]") || li.appendChild(root.document.createElement("p"));
          msg.className = "dr-err"; msg.setAttribute("data-rec-error", ""); msg.setAttribute("role", "alert"); msg.textContent = errText(e);
        });
      });
    });
  }
  function bind(d) {
    d.setAttribute("data-rec-bound", "1");
    d.addEventListener("toggle", function () {
      if (!d.open || d.getAttribute("data-rec-done")) return;
      d.setAttribute("data-rec-done", "loading");
      var box = d.querySelector("[data-rec-body]") || d, brief = d.getAttribute("data-recs-b");
      rpc("brief_recommendations", { target_brief: brief }).then(function (rows) { render(box, rows || [], brief); d.setAttribute("data-rec-done", "1"); },
        function (e) { box.innerHTML = '<p class="dr-err" data-rec-load-error>' + esc(errText(e)) + "</p>"; d.removeAttribute("data-rec-done"); });
    });
  }
  function scan() {
    var doc = root.document; if (!doc) return;
    Array.prototype.forEach.call(doc.querySelectorAll("details[data-recs-b]:not([data-rec-bound])"), bind);
  }
  if (root.document) {
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 50); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.BriefRecsLive = { scan: scan };
})(typeof window !== "undefined" ? window : globalThis);
