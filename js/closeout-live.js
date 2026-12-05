/* Applicant close-out: reasons, expiry and a template message (research idea A4, 20261203127000_applicant_closeout.sql).
 *   Brand desk, under each brief: every applicant shows where they stand (Open, with the date it turns into No response;
 *     Closed with the reason; No response; Brief closed; Invited; Withdrew). "Close" (one applicant) and "Close all open"
 *     (for example when the brief is filled) take a short reason and an editable, polite template message; each creator
 *     is told once. Invited, withdrawn and already closed applicants are skipped.
 *   Creator desk: "Your applications" lists every application with its status and the reason and message, if any.
 * Status only: nothing is deleted, and inviting someone later still works. Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.closeout === false) return;
  var REASONS = [
    ["filled", "Brief filled", "Thanks for applying. We have filled this brief, and we would be glad to see you apply to our next one."],
    ["budget", "Over budget", "Thanks for applying. Your rate is fair, but it is more than this brief can pay. We will keep you in mind for bigger briefs."],
    ["not_a_fit", "Not the right fit", "Thanks for applying. We went with a different style for this one. It is not a judgement on your work."],
    ["timing", "Timing", "Thanks for applying. The timing did not line up this time."],
    ["other", "Other", "Thanks for applying. We have closed applications for this brief."]
  ];
  var WHY = { filled: "The brief was filled.", budget: "Over the brief's budget.", not_a_fit: "They went with a different fit.", timing: "The timing did not work out.", other: "Closed by the brand." };
  var S = { states: {}, busy: {}, mine: null, mineBusy: false };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function day(d) { if (!d) return ""; var x = new Date(String(d).length === 10 ? d + "T12:00:00Z" : d); return x.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function pill(t, tone, st) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '" data-co-state="' + esc(st) + '">' + esc(t) + "</span>"; }
  var CLOSABLE = { open: 1, no_response: 1, brief_closed: 1 };
  function stateHtml(x, side) {
    var st = x.state;
    if (st === "open") return pill("Open", "", st) + ' <span class="ccx-muted small">' + (side === "creator" ? "No reply by " + esc(day(x.expires_on)) + " reads as No response." : "Reads as No response after " + esc(day(x.expires_on)) + ".") + "</span>";
    if (st === "closed") return pill("Closed", "warn", st) + ' <span class="ccx-muted small" data-co-reason="' + esc(x.reason) + '">' + esc(WHY[x.reason] || "") + (x.decided_at ? " " + esc(day(x.decided_at)) : "") + "</span>" + (x.message ? '<div class="co-msg" data-co-message>\u201c' + esc(x.message) + "\u201d</div>" : "");
    if (st === "no_response") return pill("No response", "warn", st) + ' <span class="ccx-muted small">No action within 30 days.</span>';
    if (st === "brief_closed") return pill("Brief closed", "warn", st) + ' <span class="ccx-muted small">The brief closed without a reply to this application.</span>';
    if (st === "invited") return pill("Invited", "completed", st);
    if (st === "withdrawn") return pill("Withdrew", "", st);
    return pill(st, "", st);
  }
  function form(brief, app) {
    return '<form class="co-form" data-co-form data-brief="' + esc(brief) + '"' + (app ? ' data-app="' + esc(app) + '"' : "") + '><label><span>Reason</span><select name="reason">' +
      REASONS.map(function (r) { return '<option value="' + r[0] + '">' + esc(r[1]) + "</option>"; }).join("") + "</select></label>" +
      '<label class="co-wide"><span>Message to ' + (app ? "the creator" : "each open applicant") + ' (edit as you like)</span><textarea name="message" rows="2" maxlength="1000">' + esc(REASONS[0][2]) + "</textarea></label>" +
      '<div class="dr-row"><button type="submit" class="ccx-btn small">' + (app ? "Send close-out" : "Close all open applicants") + '</button> <button type="button" class="ccx-btn small ghost" data-co-cancel>Cancel</button></div><p class="dr-err" role="alert" data-co-error></p></form>';
  }
  function paintBrief(li) {
    var id = li.getAttribute("data-brief-row"), rows = S.states[id]; if (!rows) return;
    var open = 0;
    rows.forEach(function (x) {
      var a = li.querySelector('li[data-applicant="' + x.application_id + '"]'); if (!a) return;
      if (CLOSABLE[x.state]) open++;
      var slot = a.querySelector(":scope > [data-co-slot]");
      var sig = [x.state, x.reason || "", x.decided_at || "", !!a.querySelector("[data-co-form]")].join("|");
      var html = '<div class="co-slot" data-co-slot="" data-sig="' + esc(sig) + '">' + stateHtml(x, "business") + (CLOSABLE[x.state] && !a.querySelector("[data-co-form]") ? ' <button type="button" class="ccx-btn small ghost" data-co-one="' + esc(x.application_id) + '">Close</button>' : "") + "</div>";
      if (slot) { if (slot.getAttribute("data-sig") !== sig && !slot.contains(document.activeElement)) slot.outerHTML = html; } else a.insertAdjacentHTML("beforeend", html);
    });
    var bar = li.querySelector(":scope > [data-co-bar]");
    var bh = open ? '<p class="co-bar" data-co-bar=""><button type="button" class="ccx-btn small ghost" data-co-all="' + esc(id) + '">Close all open applicants (' + open + ")</button> " +
      '<span class="ccx-muted small">For example when the brief is filled. Each gets a short reason and your message.</span></p>' : "";
    bh = bh || '<span data-co-bar="" hidden=""></span>';
    if (bar) { if (bar.getAttribute("data-n") !== String(open) && !li.querySelector(":scope > [data-co-form]")) bar.outerHTML = bh.replace("data-co-bar=\"\"", 'data-co-bar="" data-n="' + open + '"'); }
    else { var ul = li.querySelector(":scope > ul"); if (ul) ul.insertAdjacentHTML("afterend", bh.replace("data-co-bar=\"\"", 'data-co-bar="" data-n="' + open + '"')); }
  }
  function loadBrief(li, force) {
    var id = li.getAttribute("data-brief-row");
    if (!li.querySelector("li[data-applicant]")) return;
    if (S.states[id] && !force) return paintBrief(li);
    if (S.busy[id]) return; S.busy[id] = 1;
    rpc("brief_applicant_states", { target_brief: id }).then(function (rows) { delete S.busy[id]; S.states[id] = rows || []; var l2 = document.querySelector('[data-brief-row="' + id + '"]'); if (l2) paintBrief(l2); }, function () { delete S.busy[id]; });
  }
  function mineHtml(rows) {
    var h = '<section class="dr-card co-mine" data-co-mine aria-labelledby="coMine"><header class="dr-sec"><h2 id="coMine">Your applications</h2><p>Where each application stands. Brands close applications with a short reason; one with no action after 30 days reads as No response.</p></header>';
    if (!rows.length) return h + '<p class="ccx-muted">No applications yet.</p></section>';
    return h + '<ul class="ccx-list">' + rows.slice(0, 50).map(function (x) {
      return '<li data-co-app="' + esc(x.application_id) + '"><b>' + esc(x.title) + '</b> <span class="ccx-muted">' + esc(x.org_name) + " · applied " + esc(day(x.applied_at)) + "</span><br>" + stateHtml(x, "creator") + "</li>";
    }).join("") + "</ul></section>";
  }
  function mountMine(desk) {
    var anchor = desk.querySelector("[data-track-mine-slot]"); anchor = anchor && anchor.closest("section");
    if (!anchor || desk.querySelector("[data-co-mine]")) return;
    if (S.mine) { anchor.insertAdjacentHTML("afterend", mineHtml(S.mine)); return; }
    if (S.mineBusy) return; S.mineBusy = true;
    rpc("my_applications", {}).then(function (rows) { S.mineBusy = false; S.mine = rows || []; var d = document.querySelector('[data-live-ready="desk"]'); if (d) mountMine(d); }, function () { S.mineBusy = false; });
  }
  function mount() {
    if (!client()) return;
    var desk = document.querySelector('[data-live-ready="desk"]'); if (!desk) return;
    Array.prototype.forEach.call(desk.querySelectorAll("li[data-brief-row]"), function (li) { loadBrief(li, false); });
    mountMine(desk);
  }
  var t = 0;
  function soon() { if (t) return; t = setTimeout(function () { t = 0; try { mount(); } catch (e) { /* never break the page */ } }, 80); }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-co-one], [data-co-all], [data-co-cancel]"); if (!b) return;
    var li = b.closest("li[data-brief-row]"); if (!li) return;
    if (b.hasAttribute("data-co-cancel")) { var f0 = b.closest("[data-co-form]"); if (f0) f0.remove(); paintBrief(li); return; }
    Array.prototype.forEach.call(li.querySelectorAll("[data-co-form]"), function (f) { f.remove(); });
    var app = b.getAttribute("data-co-one");
    var at = app ? b.closest("[data-co-slot]") : b.closest("[data-co-bar]");
    (at || b).insertAdjacentHTML("afterend", form(li.getAttribute("data-brief-row"), app));
    paintBrief(li);
    var f = li.querySelector("[data-co-form]"); if (f) f.elements.reason.focus();
  });
  document.addEventListener("change", function (ev) {
    var s = ev.target; if (!s.closest || s.name !== "reason" || !s.closest("[data-co-form]")) return;
    var f = s.closest("[data-co-form]"), ta = f.elements.message, cur = String(ta.value || "").trim();
    // Swap the template only if it was not edited.
    if (!cur || REASONS.some(function (r) { return r[2] === cur; })) ta.value = (REASONS.filter(function (r) { return r[0] === s.value; })[0] || REASONS[0])[2];
  });
  document.addEventListener("submit", function (ev) {
    var f = ev.target.closest && ev.target.closest("[data-co-form]"); if (!f) return;
    ev.preventDefault();
    var brief = f.getAttribute("data-brief"), app = f.getAttribute("data-app"), btn = f.querySelector('[type="submit"]'), er = f.querySelector("[data-co-error]");
    btn.disabled = true; er.textContent = "";
    rpc("close_applications", { target_brief: brief, target_applications: app ? [app] : null, close_reason: f.elements.reason.value, close_message: String(f.elements.message.value || "").trim() })
      .then(function (n) {
        var li = f.closest("li[data-brief-row]"); f.remove();
        if (li) { li.querySelectorAll("[data-co-done]").forEach(function (x) { x.remove(); }); var ul = li.querySelector(":scope > ul"); if (ul) ul.insertAdjacentHTML("beforebegin", '<p class="ir-ok" role="status" data-co-done>' + esc(n === 1 ? "1 applicant told." : n + " applicants told.") + "</p>"); loadBrief(li, true); }
      }, function (e) { btn.disabled = false; er.textContent = errText(e); });
  });
  root.addEventListener("hashchange", function () { S.states = {}; S.mine = null; });
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  soon();
})(window);
