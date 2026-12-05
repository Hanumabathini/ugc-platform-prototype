/* Verified business badge (research idea A3, switch "verified_business"). A legitimacy check, not payment
 * verification. Server: 20261203129000_verified_business.sql.
 *   Brand desk: a "Verified business" card under the workspace card. Owners and admins verify at once with a
 *     sign-in email on the website's domain, or ask an admin to check with a short note (edge cases such as a
 *     parent-company domain). Pending, refused (with the reason) and withdrawn (website changed) states show.
 *   Creators: a "Verified business" badge next to the brand on open briefs (brief_business_badges, one batched call).
 *   Admin console: a "Business verification" queue (approve, refuse with a reason, revoke a verified business).
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.verified_business === false) return;
  var cache = {}, pending = false, card = { org: null, data: null, busy: false, msg: "", bad: false };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(c, name, args) { return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function badge(domain) {
    return '<span class="vb-badge" data-vb-verified title="Verified business' + (domain ? ": " + esc(domain) : "") + '"><span class="ch-ico i-check" aria-hidden="true"></span>Verified business' + (domain ? ' <span class="vb-dom">' + esc(domain) + "</span>" : "") + "</span>";
  }

  /* ---------- Badges on briefs ---------- */
  function badges(scope) {
    var c = client(); if (!c) return Promise.resolve();
    Array.prototype.forEach.call(scope.querySelectorAll("[data-track-b]"), function (n) {
      if (n.parentNode.querySelector('[data-vb-b="' + n.getAttribute("data-track-b") + '"]')) return;
      n.insertAdjacentHTML("beforebegin", '<span class="vb-slot" data-vb-b="' + esc(n.getAttribute("data-track-b")) + '"></span>');
    });
    var nodes = Array.prototype.slice.call(scope.querySelectorAll("[data-vb-b]:not([data-vb-done])"));
    if (!nodes.length) return Promise.resolve();
    nodes.forEach(function (n) { n.setAttribute("data-vb-done", "loading"); });
    var ids = nodes.map(function (n) { return n.getAttribute("data-vb-b"); }).filter(function (id, i, a) { return a.indexOf(id) === i && !(id in cache); });
    var chunks = []; for (var i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
    return Promise.all(chunks.map(function (part) {
      return rpc(c, "brief_business_badges", { target_briefs: part }).then(function (rows) {
        part.forEach(function (id) { cache[id] = null; });
        (Array.isArray(rows) ? rows : []).forEach(function (r) { cache[r.brief_id] = r; });
      });
    })).then(function () {
      nodes.forEach(function (n) { var r = cache[n.getAttribute("data-vb-b")]; n.innerHTML = r && r.verified ? badge(r.domain) + " " : ""; n.setAttribute("data-vb-done", r && r.verified ? "1" : "none"); });
    }, function () { nodes.forEach(function (n) { n.setAttribute("data-vb-done", "error"); }); });
  }

  /* ---------- Brand desk card ---------- */
  function cardHtml(v) {
    var h = '<header class="dr-sec"><h2 id="vbTitle"><span class="ch-ico i-check" aria-hidden="true"></span>Verified business</h2><p>Creators see a Verified business badge on your briefs once your website domain is confirmed. It checks who you are, not payments.</p></header>';
    if (!v) return h + '<p class="ccx-muted">Loading…</p>';
    var site = v.website_domain, st = v.status;
    if (st === "verified") {
      h += '<p data-vb-state="verified">' + badge(v.domain) + ' <span class="ccx-muted">' + (v.method === "work_email" ? "Confirmed with a work email" : "Checked by an admin") + (v.verified_at ? " on " + esc(day(v.verified_at)) : "") + ". Changing the website to another domain withdraws the badge.</span></p>";
    } else if (st === "pending") {
      h += '<p data-vb-state="pending"><span class="ccx-pill">Waiting for an admin</span> <span class="ccx-muted">Asked' + (v.requested_at ? " " + esc(day(v.requested_at)) : "") + " for " + esc(v.domain || site) + ". You will get a notification with the answer.</span></p>";
    } else {
      if (v.review_note) h += '<p class="vb-note" data-vb-note>' + (st === "rejected" ? "An admin needs another look: " : "") + esc(v.review_note) + "</p>";
      if (!site) h += '<p data-vb-state="no-website" class="ccx-muted">Add the company website first (Post a brief shows the website field). The badge is tied to that domain.</p>';
      else if (!v.can_request) h += '<p data-vb-state="not-allowed" class="ccx-muted">Not verified yet. Owners and admins can verify the business.</p>';
      else if (v.email_matches) h += '<p data-vb-state="ready">Your sign-in email is on <b>' + esc(v.email_domain) + "</b>, which matches <b>" + esc(site) + '</b>.</p><div class="dr-row"><button type="button" class="ccx-btn" data-vb-request>Verify with your work email</button></div>';
      else h += '<p data-vb-state="review">Your sign-in email' + (v.email_domain ? " is on <b>" + esc(v.email_domain) + "</b>, not" : " is not on") + " <b>" + esc(site) + "</b>. Sign in with a work email on that domain to verify at once, or ask an admin to check.</p>" +
        '<form class="vb-form" data-vb-form><label>How you are connected to ' + esc(site) + ' <textarea name="note" rows="2" maxlength="500" required minlength="10" placeholder="For example: our team uses the parent company domain, see its team page"></textarea></label>' +
        '<div class="dr-row"><button class="ccx-btn" type="submit">Ask an admin to check</button></div></form>';
    }
    if (card.msg) h += '<p class="' + (card.bad ? "ccx-error" : "ccx-ok") + '" role="' + (card.bad ? "alert" : "status") + '" data-vb-msg>' + esc(card.msg) + "</p>";
    return h;
  }
  function sig(v) { return JSON.stringify([v, card.msg, card.bad]); }
  function drawCard(sec) { var s = sig(card.data); if (sec.getAttribute("data-sig") === s) return; sec.setAttribute("data-sig", s); sec.innerHTML = cardHtml(card.data); }
  function desk() {
    var c = client(), own = document.querySelector("[data-live-ready='desk'] [data-track-own] [data-track-o]");
    if (!c || !own) return;
    var host = own.closest("section"), org = own.getAttribute("data-track-o");
    var sec = document.querySelector("[data-vb-card]");
    if (!sec || sec.getAttribute("data-org") !== org) {
      if (sec) sec.remove();
      host.insertAdjacentHTML("afterend", '<section class="dr-card" data-vb-card aria-labelledby="vbTitle" data-org="' + esc(org) + '"></section>');
      sec = document.querySelector("[data-vb-card]");
      if (card.org !== org) { card = { org: org, data: null, busy: false, msg: "", bad: false }; }
      drawCard(sec);
      load(c, sec);
    } else drawCard(sec);
  }
  function load(c, sec) {
    var org = card.org;
    return rpc(c, "my_org_verification", { target_org: org }).then(function (v) { if (card.org !== org) return; card.data = v; drawCard(sec); },
      function (e) { card.msg = e.message; card.bad = true; drawCard(sec); });
  }
  function request(note) {
    var c = client(), sec = document.querySelector("[data-vb-card]"); if (!c || !sec || card.busy) return;
    card.busy = true;
    Array.prototype.forEach.call(sec.querySelectorAll("button"), function (b) { b.disabled = true; });
    rpc(c, "request_org_verification", { target_org: card.org, note: note || "" }).then(function (v) {
      card.busy = false; card.data = v; card.bad = false;
      card.msg = v.status === "verified" ? "Verified. Creators now see the badge on your briefs." : "Sent. An admin will check and you will be notified.";
      drawCard(sec);
    }, function (e) { card.busy = false; card.msg = e.message; card.bad = true; sec.removeAttribute("data-sig"); drawCard(sec); });
  }
  if (typeof document !== "undefined") document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-vb-request]"); if (!b) return;
    ev.preventDefault(); ev.stopPropagation(); request("");
  }, true);
  if (typeof document !== "undefined") document.addEventListener("submit", function (ev) {
    var f = ev.target; if (!f.matches || !f.matches("[data-vb-form]")) return;
    ev.preventDefault(); ev.stopPropagation();
    var n = String(f.elements.note.value || "").trim();
    if (n.length < 10) { card.msg = "Say how you are connected to the domain (10 characters or more)."; card.bad = true; var sec = document.querySelector("[data-vb-card]"); if (sec) { var keep = n; drawCard(sec); var t = sec.querySelector("textarea"); if (t) t.value = keep; } return; }
    request(n);
  }, true);

  /* ---------- Admin console ---------- */
  function adminItem(r) {
    return '<li class="admin-live-item" data-vb-q="' + esc(r.org_id) + '"><p><strong>' + esc(r.org_name) + "</strong> · " + esc(r.domain || "") + (r.website ? ' · <a href="' + esc(r.website) + '" target="_blank" rel="noopener nofollow noreferrer">Open the website</a>' : "") +
      " · asked " + esc(day(r.requested_at)) + " by " + esc(r.requested_by_name || "a member") + "</p>" +
      '<p class="admin-fineprint">' + esc(r.members) + " member" + (r.members === 1 ? "" : "s") + ", " + esc(r.briefs) + " brief" + (r.briefs === 1 ? "" : "s") + ". Their note: " + esc(r.request_note || "none") + "</p>" +
      '<form class="admin-live-inline" data-vb-review="' + esc(r.org_id) + '"><label class="admin-field">Reason (to refuse or revoke)<input name="note" maxlength="500" placeholder="What is missing"></label>' +
      (r.status === "pending" ? '<button type="submit" class="admin-btn" value="approve">Verify</button> <button type="submit" class="admin-btn" value="reject">Refuse</button>' : '<button type="submit" class="admin-btn" value="reject">Revoke</button>') + "</form></li>";
  }
  function mountAdmin(wrap, c) {
    if (wrap.querySelector("#live-business")) return;
    var anchor = wrap.querySelector("#live-moderation"); if (!anchor) return;
    anchor.insertAdjacentHTML("afterend", '<section class="admin-section" id="live-business" aria-labelledby="live-business-title"><h2 id="live-business-title">Business verification</h2>' +
      '<p class="admin-section-intro">Businesses whose sign-in email is on their website domain are verified automatically. These are the edge cases. Open the website, check the note (for example a parent-company domain) and verify, or refuse with a reason. A verified business can be revoked. You cannot review a workspace you belong to.</p>' +
      '<div class="admin-filters"><label class="admin-field">Show<select id="live-business-status"><option value="pending">Waiting for review</option><option value="verified">Verified</option></select></label></div>' +
      '<p class="admin-count" id="live-business-msg" role="status"></p><ul class="admin-live-queue" id="live-business-list"></ul></section>');
    var nav = wrap.querySelector('.admin-sections a[href="#live-moderation"]');
    if (nav) nav.insertAdjacentHTML("afterend", '<a href="#live-business">Businesses</a>');
    var el = wrap.querySelector("#live-business"), msg = el.querySelector("#live-business-msg"), list = el.querySelector("#live-business-list"), sel = el.querySelector("#live-business-status");
    function say(t, bad) { msg.textContent = t; msg.classList.toggle("admin-live-error", !!bad); }
    function reload(keep) {
      return rpc(c, "admin_org_verification_queue", { queue_status: sel.value }).then(function (rows) {
        rows = rows || []; list.innerHTML = rows.map(adminItem).join("");
        if (!keep) say(rows.length ? rows.length + (sel.value === "pending" ? " waiting for review." : " verified.") : "Nothing here.");
      }).catch(function (e) { say(e.message, true); });
    }
    sel.addEventListener("change", function () { reload(false); });
    el.addEventListener("submit", function (ev) {
      var f = ev.target; if (!f.matches("[data-vb-review]")) return;
      ev.preventDefault();
      var approve = !!ev.submitter && ev.submitter.value === "approve", note = String(f.elements.note.value || "").trim();
      if (!approve && note.length < 3) { say("Say what is missing before refusing or revoking (3 characters or more).", true); return; }
      Array.prototype.forEach.call(f.querySelectorAll("button"), function (x) { x.disabled = true; });
      rpc(c, "admin_review_org", { target_org: f.getAttribute("data-vb-review"), approve: approve, note: note || null }).then(function (st) {
        say(st === "verified" ? "Verified. The business was notified." : "Done. The business was told why."); return reload(true);
      }).catch(function (e) { Array.prototype.forEach.call(f.querySelectorAll("button"), function (x) { x.disabled = false; }); say(e.message, true); });
    });
    return reload(false);
  }
  function admin() {
    var wrap = document.getElementById("admin-live"), c = root.CH_AUTH && root.CH_AUTH.client;
    if (!wrap || !c) return;
    var role = wrap.getAttribute("data-live-ready");
    if (role === "admin" || role === "moderator") mountAdmin(wrap, c);
  }

  function run() { pending = false; if (document.getElementById("admin-live")) { admin(); return; } badges(document); desk(); }
  function schedule() { if (pending) return; pending = true; setTimeout(run, 60); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var m = list[i];
          if (m.type === "attributes") { schedule(); return; }
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType !== 1) continue;
            if (n.closest && n.closest("[data-vb-card], [data-vb-b], #live-business")) continue;
            if (n.hasAttribute("data-vb-card") || n.hasAttribute("data-vb-b")) continue;
            schedule(); return;
          }
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-live-ready"] });
      schedule();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", schedule);
  }
  root.CH_VERIFIED_BUSINESS = { badge: badge, cardHtml: cardHtml, mountAdmin: mountAdmin };
})(typeof window !== "undefined" ? window : this);
