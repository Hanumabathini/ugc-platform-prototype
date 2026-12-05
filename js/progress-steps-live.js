/* Progress steps with Ask for an update, and a halfway check-in (research idea C3, switch "progress_steps").
 * Server: 20261203134000_progress_steps.sql (add_progress_steps, ask_milestone_update, answer_halfway_checkin, deal_progress).
 * Extends Working milestones on the deal page (js/milestones-live.js, unchanged; its mount is wrapped to reload it):
 *   creator: "Add progress steps" picks 2 to 4 of script, shoot, edit and deliver, dated evenly up to the deadline;
 *   a step past its date shows as Overdue (existing); the other side taps "Ask for an update", which sends a
 *     template message in the thread (once a day per step);
 *   from the halfway day each side answers once: On track, or Need to talk (with an optional note).
 * Nothing here changes the signed terms, payments or deadlines.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.progress_steps === false) return;
  var STEPS = [["script", "Script or talking points"], ["shoot", "Shoot"], ["edit", "Edit"], ["deliver", "Deliver"]];
  var last = null, wrapped = false, prog = {}, t = 0;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function day(iso) { var d = new Date(String(iso).slice(0, 10) + "T12:00:00"); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function hash() { var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m && { brief: m[1], creator: m[2], key: m[1] + "/" + m[2] }; }
  function wrap() {
    var M = root.MilestonesLive; if (wrapped || !M || !M.mount) return;
    var orig = M.mount; wrapped = true;
    M.mount = function (el, o) { last = { el: el, o: o, orig: orig }; return orig.apply(this, arguments); };
  }
  function reloadMilestones() {
    if (!last || !last.el || !last.el.isConnected) return;
    var fresh = last.el.cloneNode(false); last.el.parentNode.replaceChild(fresh, last.el);
    last.orig(fresh, last.o); last.el = fresh;
  }
  function side() { var h = hash(), p = h && prog[h.key]; return p && p.x ? p.x.my_side : null; }
  function render(box, x) {
    if (!x) { box.innerHTML = '<p class="ccx-muted">Progress steps and the halfway check-in start once both sides sign.</p>'; return; }
    var h = '<header class="dr-sec"><h2 id="psH">Progress</h2><p>Steps and a halfway check-in inside the signed deal. They never change the signed terms or deadlines.</p></header>';
    if (x.can_add_steps) {
      h += '<form data-ps-add class="ps-add"><fieldset><legend>Add progress steps (2 to 4)</legend>' + STEPS.map(function (s) {
        return '<label><input type="checkbox" name="step" value="' + s[0] + '"' + (s[0] !== "edit" ? " checked" : "") + "> " + esc(s[1]) + "</label>"; }).join("") +
        '</fieldset><p class="ccx-muted small">Dated evenly from today to the delivery deadline (' + esc(day(x.deadline)) + '); deliver lands on the deadline. You can edit each one afterwards.</p>' +
        '<div class="dr-row"><button class="ccx-btn small" type="submit">Add progress steps</button></div></form>';
    }
    var mine = (x.checkins || []).filter(function (c) { return c.side === x.my_side; })[0];
    h += '<div class="ps-half" data-ps-half><h3>Halfway check-in</h3>';
    if (!x.halfway_on) h += '<p class="ccx-muted">Opens halfway between signing and the deadline.</p>';
    else if (!x.checkin_open) h += '<p class="ccx-muted" data-ps-opens>Opens ' + esc(day(x.halfway_on)) + ", halfway between signing and the deadline.</p>";
    else if (x.can_answer) h += '<form data-ps-checkin class="ps-checkin"><p>Halfway point (' + esc(day(x.halfway_on)) + "). How is it going?</p>" +
      '<label>Note (optional) <input name="note" maxlength="300" placeholder="One line for the other side"></label>' +
      '<div class="dr-row"><button class="ccx-btn small" type="submit" value="on_track">On track</button> <button class="ccx-btn small ghost" type="submit" value="need_to_talk">Need to talk</button></div></form>';
    h += (x.checkins || []).length ? '<ul class="ccx-list" data-ps-answers>' + x.checkins.map(function (c) {
      return '<li data-ps-answer="' + esc(c.side) + '"><b>' + esc(c.side === x.my_side ? "You" : c.side === "creator" ? "Creator" : "Brand") + ":</b> " + (c.answer === "on_track" ? '<span class="ps-ok">On track</span>' : '<span class="ps-talk">Need to talk</span>') + (c.note ? " · " + esc(c.note) : "") + "</li>"; }).join("") + "</ul>" :
      x.checkin_open && !mine && !x.can_answer ? '<p class="ccx-muted">No answers yet.</p>' : "";
    h += "</div>";
    box.innerHTML = h + '<p class="ccx-muted" role="status" aria-live="polite" data-ps-msg></p>';
  }
  function load(box, h, force) {
    var c = prog[h.key];
    if (!force && c && Date.now() - c.at < 10000) { render(box, c.x); decorate(); return; }
    rpc("deal_progress", { target_brief: h.brief, target_creator: h.creator }).then(function (x) { prog[h.key] = { x: x, at: Date.now() }; if (box.isConnected) render(box, x); decorate(); },
      function (e) { if (box.isConnected) box.innerHTML = '<p class="ccx-muted">Progress could not be loaded: ' + esc(e.message) + "</p>"; });
  }
  function decorate() {
    var h = hash(), c = h && prog[h.key], x = c && c.x; if (!x) return;
    [].forEach.call(document.querySelectorAll("[data-milestones-live] [data-ms-id]"), function (li) {
      var id = li.getAttribute("data-ms-id");
      if (x.steps[id] && !li.querySelector("[data-ps-step]")) { var b = li.querySelector("b"); if (b) b.insertAdjacentHTML("afterend", ' <span class="ccx-pill ps-pill" data-ps-step>Step</span>'); }
      if (li.querySelector("[data-ps-ask], [data-ps-asked]") || li.getAttribute("data-ms-state") !== "overdue" || !x.my_side || x.closed) return;
      var by = (/added by (you|the creator|the brand)/.exec(li.textContent) || [])[1];
      if (!by || by === "you" || (by === "the creator" ? "creator" : "business") === x.my_side) return;
      var asked = x.asked[id] && Date.now() - new Date(x.asked[id]).getTime() < 86400000;
      li.insertAdjacentHTML("beforeend", asked ? '<p class="ccx-muted small" data-ps-asked>Update asked ' + esc(day(x.asked[id])) + ". You can ask again after 24 hours.</p>" :
        '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-ps-ask="' + esc(id) + '">Ask for an update</button></div>');
    });
  }
  function scan() {
    if (!client()) return; wrap();
    var h = hash(), ms = document.querySelector("[data-milestones-live]"); if (!h || !ms) return;
    if (!ms.parentNode.querySelector("[data-ps]")) {
      ms.insertAdjacentHTML("afterend", '<section class="dr-card ps" data-ps aria-labelledby="psH"><p class="ccx-muted">Loading progress…</p></section>');
      load(ms.parentNode.querySelector("[data-ps]"), h, false);
    } else decorate();
  }
  function say(m, bad) { var s = document.querySelector("[data-ps] [data-ps-msg]"); if (s) { s.textContent = m; s.classList.toggle("ps-err", !!bad); } }
  if (typeof document !== "undefined") {
    document.addEventListener("submit", function (ev) {
      var f = ev.target, h = hash(); if (!f.matches || !h) return;
      if (f.matches("[data-ps-add]")) {
        ev.preventDefault(); var btn = f.querySelector("button"); btn.disabled = true;
        var steps = [].slice.call(f.querySelectorAll('input[name="step"]:checked')).map(function (x) { return x.value; });
        if (steps.length < 2 || steps.length > 4) { btn.disabled = false; say("Pick 2 to 4 steps.", true); return; }
        rpc("add_progress_steps", { target_brief: h.brief, target_creator: h.creator, steps: steps }).then(function (n) {
          reloadMilestones(); load(document.querySelector("[data-ps]"), h, true); setTimeout(function () { say("Added " + n + " steps to Working milestones. The brand has been told."); }, 50);
        }, function (e) { btn.disabled = false; say(e.message, true); });
      } else if (f.matches("[data-ps-checkin]")) {
        ev.preventDefault(); var ans = ev.submitter && ev.submitter.value; if (!ans) return;
        [].forEach.call(f.querySelectorAll("button"), function (b) { b.disabled = true; });
        rpc("answer_halfway_checkin", { target_brief: h.brief, target_creator: h.creator, answer: ans, note: String(f.elements.note.value || "").trim() }).then(function (x) {
          prog[h.key] = { x: x, at: Date.now() }; render(document.querySelector("[data-ps]"), x); say(ans === "on_track" ? "Sent: on track." : "Sent: the other side knows you would like to talk. Use Messages to follow up.");
        }, function (e) { [].forEach.call(f.querySelectorAll("button"), function (b) { b.disabled = false; }); say(e.message, true); });
      }
    }, true);
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-ps-ask]"); if (!b) return;
      ev.preventDefault(); var id = b.getAttribute("data-ps-ask"), h = hash(); b.disabled = true;
      rpc("ask_milestone_update", { target_milestone: id }).then(function () {
        var c = h && prog[h.key]; if (c && c.x) c.x.asked[id] = new Date().toISOString();
        var row = b.closest(".dr-row"); row.outerHTML = '<p class="small" data-ps-asked role="status">Asked. A short message is in the thread and the other side has been told.</p>';
      }, function (e) { b.disabled = false; b.insertAdjacentHTML("afterend", ' <span class="ps-err" role="alert">' + esc(e.message) + "</span>"); });
    });
  }
  function soon() { if (t) return; t = setTimeout(function () { t = 0; scan(); }, 80); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
          var n = list[i].addedNodes[j];
          if (n.nodeType !== 1 || (n.closest && n.closest("[data-ps], [data-ps-step], [data-ps-asked]")) || (n.matches && n.matches(".dr-row") && n.querySelector("[data-ps-ask]"))) continue;
          soon(); return;
        }
      }).observe(document.body, { childList: true, subtree: true });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
  }
  wrap();
})(typeof window !== "undefined" ? window : this);
