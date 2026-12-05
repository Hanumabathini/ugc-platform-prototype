/* Kick-off checklist before the clock starts (research idea C1, 20261203126000_kickoff_checklist.sql).
 * Deal page, just under the status card of a signed deal: five things each side confirms (brief understood or final,
 * product or assets in hand with the shipment record, access, disclosure wording, deadline). Ticks can be undone until
 * all ten are in; then kick-off is complete and the card folds to one line. If it is still open 5 days after signing,
 * both sides see a flag. The signed deadline is never moved here.
 * Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.kickoff === false) return;
  var S = { data: null, key: "", busy: false };
  var ITEMS = [
    ["brief", "Brief understood", "Brief is final", "Both sides read the same brief: hook, talking points, what not to say."],
    ["product", "Product or assets received", "Product shipped or assets shared", "Ship the product with tracking (record it under Delivery), or share the files and links the creator needs."],
    ["access", "Access in place", "Access given", "Logins, discount codes, landing pages or ad-account access, if the work needs them."],
    ["disclosure", "Disclosure wording agreed", "Disclosure wording agreed", "How the post is labelled: #ad, Paid partnership, or the platform's branded-content tag."],
    ["deadline", "Deadline confirmed", "Deadline confirmed", ""]
  ];
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function ids() { var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m ? [decodeURIComponent(m[1]), decodeURIComponent(m[2])] : null; }
  function day(d) { if (!d) return ""; var x = new Date(String(d).length === 10 ? d + "T12:00:00Z" : d); return x.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function tickOf(d, item, side) { return (d.ticks || []).filter(function (t) { return t.item === item && t.side === side; })[0]; }

  function card(d) {
    var me = d.side, them = me === "creator" ? "business" : "creator", themName = them === "creator" ? "Creator" : "Brand";
    if (d.completed_at) return '<section class="dr-card ko-card ko-done" data-kickoff="complete"><p><span class="ccx-pill completed">Kick-off complete</span> ' + esc(day(d.completed_at)) +
      ". Both sides confirmed the checklist. Deadline " + esc(day(d.deadline)) + ".</p></section>";
    var h = '<section class="dr-card ko-card" data-kickoff="open" aria-labelledby="koTitle"><header class="dr-sec"><h2 id="koTitle">Kick-off checklist</h2>' +
      '<p>Before work starts, both sides confirm these five things. It catches missing product, files or wording before a reshoot does. <b data-ko-progress>' + esc(d.done + " of " + d.total + " confirmed") + "</b></p></header>";
    if (d.stalled) h += '<p class="dr-callout ko-stalled" data-ko-stalled role="status"><b>Kick-off is still open ' + esc(d.days_since_signing) + " days after signing.</b> The signed deadline (" + esc(day(d.deadline)) +
      ") has not moved. Sort out what is missing in the deal chat, or ask for an extension if the delay is on the other side.</p>";
    h += '<table class="ccx-table ko-table"><thead><tr><th scope="col">Item</th><th scope="col">You</th><th scope="col">' + themName + "</th></tr></thead><tbody>";
    ITEMS.forEach(function (it) {
      var mine = tickOf(d, it[0], me), theirs = tickOf(d, it[0], them), label = me === "creator" ? it[1] : it[2];
      var help = it[0] === "deadline" ? "Signed deadline: " + day(d.deadline) + "." : it[3];
      if (it[0] === "product") {
        var sh = d.shipments || [];
        help += sh.length ? " " + sh.map(function (s) { return s.carrier + (s.tracking_reference ? " " + s.tracking_reference : "") + ", shipped " + day(s.shipped_on) + (s.received_at ? ", received " + day(s.received_at) : ", not marked received yet"); }).join("; ") + "." : " No shipment recorded.";
      }
      h += '<tr data-ko-item="' + esc(it[0]) + '"><th scope="row"><b>' + esc(label) + '</b><div class="ccx-muted small"' + (it[0] === "product" ? " data-ko-shipment" : "") + ">" + esc(help) + "</div></th>" +
        '<td><label class="ko-tick"><input type="checkbox" data-ko-tick="' + esc(it[0]) + '"' + (mine ? " checked" : "") + (d.can_tick ? "" : " disabled") + '> <span>' + (mine ? "Confirmed" : "Confirm") + "</span></label></td>" +
        '<td data-ko-theirs="' + esc(it[0]) + '">' + (theirs ? '<span class="ccx-pill completed">Confirmed</span>' + (theirs.note ? '<div class="ccx-muted small">\u201c' + esc(theirs.note) + "\u201d</div>" : "") : '<span class="ccx-muted">Not yet</span>') + "</td></tr>";
    });
    h += "</tbody></table>" + (d.can_tick ? "" : '<p class="ccx-muted small" data-ko-readonly>Only owners, admins and members of the brand can confirm items.</p>') + '<p class="dr-err" role="alert" data-ko-error></p></section>';
    return h;
  }
  function paint() {
    var el = document.querySelector('[data-live-ready="deal"]'), st = el && el.querySelector("[data-live-status]");
    if (!st || !S.data) return;
    var old = el.querySelector("[data-kickoff]"), html = card(S.data);
    if (old) { if (old.outerHTML !== html) old.outerHTML = html; } else st.insertAdjacentHTML("afterend", html);
  }
  function load() {
    var p = ids(); if (!p || !client() || S.busy) return;
    var key = p.join("/");
    if (S.key === key) return paint();
    S.busy = true;
    rpc("kickoff_status", { target_brief: p[0], target_creator: p[1] }).then(function (d) { S.busy = false; S.key = key; S.data = d; paint(); }, function () { S.busy = false; S.key = key; });
  }
  var t = 0;
  function soon() { if (t) return; t = setTimeout(function () { t = 0; var el = document.querySelector('[data-live-ready="deal"]'); if (!el || el.querySelector("[data-kickoff]")) return; if (S.key && S.key !== (ids() || []).join("/")) { S.data = null; S.key = ""; } load(); }, 60); }
  document.addEventListener("change", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-ko-tick]"); if (!b) return;
    var p = ids(), item = b.getAttribute("data-ko-tick"), done = b.checked, er = document.querySelector("[data-ko-error]");
    b.disabled = true; if (er) er.textContent = "";
    rpc("confirm_kickoff", { target_brief: p[0], target_creator: p[1], target_item: item, done: done, note: "" }).then(function (d) { S.data = d; paint(); }, function (e) {
      b.disabled = false; b.checked = !done; var e2 = document.querySelector("[data-ko-error]"); if (e2) e2.textContent = errText(e);
    });
  });
  root.addEventListener("hashchange", function () { S.data = null; S.key = ""; });
  // A fresh render of the deal (after any action) reads the checklist again.
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest('[data-live="live-latest"]')) { S.data = null; S.key = ""; } }, true);
  document.addEventListener("ch-live-change", function () { S.data = null; S.key = ""; });
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  soon();
})(window);
