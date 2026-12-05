/* Disclosure requirement in the brief and a delivery check (research idea B4, switch "disclosure").
 * Server: 20261203133000_disclosure.sql (set_brief_disclosure, brief_disclosure, confirm_delivery_disclosure, deal_disclosure).
 *   Post a brief: the disclosure words (default "#ad") and where they go; saved right after the brief is published
 *     (DealData.live.postBrief is wrapped). Brand brief rows: change or remove it.
 *   Creators, open briefs: "Disclosure needed" shows the words and placements, loaded when opened.
 *   Deal page: the requirement; the creator ticks each placement per round until the round is reviewed; the brand
 *     sees the ticks while reviewing. It is a record, never a gate. Guidance, not legal advice (Help, #disclosure).
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.disclosure === false) return;
  var PLACES = [["caption_start", "At the start of the caption"], ["spoken", "Said out loud in the video"], ["on_screen", "On screen as text"], ["platform_label", "The platform's paid-partnership label"]];
  var HELP = '<a href="help.html#disclosure">What counts as clear?</a>';
  var pending = null, wrapped = false, lastError = "", t = 0, deals = {};
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function label(p) { return (PLACES.filter(function (x) { return x[0] === p; })[0] || [p, p])[1]; }
  function summary(d) { return d ? "<b>" + esc(d.words) + "</b> · " + d.placements.map(function (p) { return esc(label(p).toLowerCase()); }).join(", ") + (d.note ? '<br><span class="ccx-muted">' + esc(d.note) + "</span>" : "") : ""; }
  function fields(d, prefix) {
    var on = d ? d.placements : ["caption_start", "spoken"];
    return '<label>Disclosure words <input name="' + prefix + 'Words" maxlength="120" value="' + esc(d ? d.words : "#ad") + '" placeholder="#ad or Paid partnership with your brand"></label>' +
      '<fieldset class="ds-places"><legend>Where it goes</legend>' + PLACES.map(function (p) {
        return '<label><input type="checkbox" name="' + prefix + 'Place" value="' + p[0] + '"' + (on.indexOf(p[0]) >= 0 ? " checked" : "") + "> " + esc(p[1]) + "</label>"; }).join("") + "</fieldset>" +
      '<label>Note for the creator (optional) <input name="' + prefix + 'Note" maxlength="300" value="' + esc(d ? d.note : "") + '" placeholder="For example: in the first 3 seconds"></label>' +
      '<p class="ccx-muted small">A platform label alone can be easy to miss, so add the caption, spoken or on-screen disclosure too. Guidance, not legal advice. ' + HELP + "</p>";
  }
  function read(f, prefix) {
    return { words: String((f.elements[prefix + "Words"] || {}).value || "").trim(), note: String((f.elements[prefix + "Note"] || {}).value || "").trim(),
      placements: [].slice.call(f.querySelectorAll('input[name="' + prefix + 'Place"]:checked')).map(function (x) { return x.value; }) };
  }
  function postForm() {
    var f = document.querySelector('form[data-live-form="brief"]'); if (!f || f.querySelector("[data-ds-new]")) return;
    var anchor = f.querySelector('button[type="submit"]'); anchor = anchor && (anchor.closest(".dr-row") || anchor);
    var html = '<fieldset class="ds" data-ds-new><legend>Disclosure the content needs</legend>' + fields(null, "ds") + "</fieldset>";
    if (anchor) anchor.insertAdjacentHTML("beforebegin", html); else f.insertAdjacentHTML("beforeend", html);
    if (lastError) f.insertAdjacentHTML("afterend", '<p role="alert" class="ds-err" data-ds-err>' + esc(lastError) + "</p>");
  }
  function brandRows() {
    [].forEach.call(document.querySelectorAll('[data-live-briefs] > li form[data-live-form="cap"][data-brief]'), function (cap) {
      var li = cap.closest("li"), id = cap.getAttribute("data-brief"); if (li.querySelector("[data-ds-brand]")) return;
      cap.insertAdjacentHTML("afterend", '<details class="ds" data-ds-brand="' + esc(id) + '"><summary>Disclosure</summary><div data-ds-body><p class="ccx-muted">Loading…</p></div><p class="ccx-muted" role="status" data-ds-msg></p></details>');
    });
  }
  function creatorRows() {
    [].forEach.call(document.querySelectorAll("[data-live-open] > li"), function (li) {
      if (li.querySelector("[data-ds-view]")) return;
      var a = li.querySelector("[data-track-b]"), id = a && a.getAttribute("data-track-b"); if (!id) return;
      var at = li.querySelector("[data-review-list-b]") || a;
      at.insertAdjacentHTML("afterend", '<details class="ds" data-ds-view="' + esc(id) + '"><summary>Disclosure needed</summary><div data-ds-body><p class="ccx-muted">Loading…</p></div></details>');
    });
  }
  function dealHash() { var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m && { brief: m[1], creator: m[2] }; }
  function dealCard() {
    var deal = document.querySelector('[data-live-ready="deal"]'), h = dealHash(); if (!deal || !h || deal.querySelector("[data-ds-deal]")) return;
    var st = deal.querySelector("[data-live-status]"); if (!st) return;
    st.insertAdjacentHTML("afterend", '<section class="dr-card ds-deal" data-ds-deal aria-labelledby="dsH"><header class="dr-sec"><h2 id="dsH">Disclosure</h2></header><div data-ds-body><p class="ccx-muted">Loading…</p></div><p class="ccx-muted" role="status" aria-live="polite" data-ds-msg></p></section>');
    var key = h.brief + "/" + h.creator;
    if (deals[key] && Date.now() - deals[key].at < 15000) return renderDeal(deals[key].x);
    loadDeal(h);
  }
  function loadDeal(h) {
    rpc("deal_disclosure", { target_brief: h.brief, target_creator: h.creator }).then(function (x) { deals[h.brief + "/" + h.creator] = { x: x, at: Date.now() }; renderDeal(x); },
      function (e) { var b = document.querySelector("[data-ds-deal] [data-ds-body]"); if (b) b.innerHTML = '<p class="ccx-muted">Could not load the disclosure: ' + esc(e.message) + "</p>"; });
  }
  function renderDeal(x) {
    var box = document.querySelector("[data-ds-deal] [data-ds-body]"); if (!box) return;
    if (!x || !x.disclosure) { box.innerHTML = '<p class="ccx-muted" data-ds-none>This brief sets no disclosure. The creator still follows the platform\'s rules. ' + HELP + "</p>"; return; }
    var d = x.disclosure, h = '<p data-ds-req>Needed: ' + summary(d) + "</p>";
    if (!x.rounds.length) h += '<p class="ccx-muted">' + (x.can_confirm ? "Tick each placement once you submit a round." : "The creator ticks each placement when submitting a round.") + "</p>";
    h += x.rounds.map(function (r) {
      var req = r.required || d.placements;
      if (x.can_confirm && !r.reviewed) {
        return '<form class="ds-round" data-ds-round="' + esc(r.submission_id) + '"><b>V' + esc(r.round) + "</b> · in place:" + d.placements.map(function (p) {
          return ' <label><input type="checkbox" name="place" value="' + p + '"' + (r.placements.indexOf(p) >= 0 ? " checked" : "") + "> " + esc(label(p)) + "</label>"; }).join("") +
          ' <button class="ccx-btn small ghost" type="submit">Save ticks</button></form>';
      }
      return '<p class="ds-round" data-ds-status="' + esc(r.submission_id) + '"><b>V' + esc(r.round) + "</b> · " + (r.complete ? '<span class="ds-ok">Creator confirmed every placement</span>' :
        r.placements.length ? "Creator confirmed " + r.placements.length + " of " + req.length + ": " + req.map(function (p) { return esc(label(p)) + (r.placements.indexOf(p) >= 0 ? " ✓" : " (not confirmed)"); }).join(", ") :
        '<span class="ds-miss">Not confirmed yet</span>') + (r.words && r.words !== d.words ? ' <span class="ccx-muted">(confirmed against "' + esc(r.words) + '")</span>' : "") + "</p>";
    }).join("");
    box.innerHTML = h + '<p class="ccx-muted small">A record for both sides, never a gate on submitting or approving. Guidance, not legal advice. ' + HELP + "</p>";
  }
  function openBox(det) {
    var body = det.querySelector("[data-ds-body]"), brand = det.hasAttribute("data-ds-brand"), id = det.getAttribute(brand ? "data-ds-brand" : "data-ds-view");
    rpc("brief_disclosure", { target_brief: id }).then(function (r) {
      det.setAttribute("data-ds-loaded", "");
      var d = r && r.disclosure;
      if (brand && r.can_edit) body.innerHTML = '<form data-ds-form="' + esc(id) + '">' + (d ? '<p>Now: ' + summary(d) + "</p>" : '<p class="ccx-muted">No disclosure set.</p>') + fields(d, "ds") +
        '<div class="dr-row"><button class="ccx-btn small" type="submit">Save disclosure</button>' + (d ? ' <button class="ccx-btn small ghost" type="button" data-ds-remove="' + esc(id) + '">Remove</button>' : "") + "</div></form>";
      else body.innerHTML = d ? "<p>" + summary(d) + '</p><p class="ccx-muted small">Guidance, not legal advice. ' + HELP + "</p>" : '<p class="ccx-muted">This brief sets no disclosure. Follow the platform\'s rules. ' + HELP + "</p>";
    }, function (e) { body.innerHTML = '<p class="ccx-muted">Could not load: ' + esc(e.message) + "</p>"; });
  }
  function wrap() {
    var L = root.DealData && root.DealData.live; if (!L || wrapped || !L.postBrief) return;
    var orig = L.postBrief; wrapped = true;
    L.postBrief = function () {
      var ds = pending; pending = null; lastError = "";
      return orig.apply(this, arguments).then(function (id) {
        if (!ds || !id || !ds.words) return id;
        return rpc("set_brief_disclosure", { target_brief: id, words: ds.words, placements: ds.placements, note: ds.note }).then(function () { return id; },
          function (e) { lastError = "The brief is published, but its disclosure did not save: " + e.message; return id; });
      });
    };
  }
  function scan() { if (!client()) return; wrap(); postForm(); brandRows(); creatorRows(); dealCard(); }
  function say(el, m, bad) { var s = el.querySelector("[data-ds-msg]"); if (s) { s.textContent = m; s.classList.toggle("ds-err", !!bad); } }
  if (typeof document !== "undefined") {
    document.addEventListener("toggle", function (ev) { var d = ev.target; if (d.open && d.matches && d.matches("[data-ds-brand], [data-ds-view]") && !d.hasAttribute("data-ds-loaded")) openBox(d); }, true);
    document.addEventListener("submit", function (ev) {
      var f = ev.target;
      if (f.matches && f.matches('form[data-live-form="brief"]') && f.querySelector("[data-ds-new]")) { pending = read(f, "ds"); return; }
      if (f.hasAttribute && f.hasAttribute("data-ds-form")) {
        ev.preventDefault(); var det = f.closest("[data-ds-brand]"), v = read(f, "ds"), btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
        rpc("set_brief_disclosure", { target_brief: f.getAttribute("data-ds-form"), words: v.words, placements: v.placements, note: v.note }).then(function () { say(det, v.words ? "Saved. Creators see it on the brief and the deal page." : "Removed."); openBox(det); },
          function (e) { btn.disabled = false; say(det, e.message, true); });
        return;
      }
      if (f.hasAttribute && f.hasAttribute("data-ds-round")) {
        ev.preventDefault(); var card = f.closest("[data-ds-deal]"), b = f.querySelector("button"); b.disabled = true;
        var places = [].slice.call(f.querySelectorAll('input[name="place"]:checked')).map(function (x) { return x.value; });
        rpc("confirm_delivery_disclosure", { target_submission: f.getAttribute("data-ds-round"), placements: places }).then(function (x) {
          var h = dealHash(); if (h) deals[h.brief + "/" + h.creator] = { x: x, at: Date.now() }; renderDeal(x); say(card, "Saved. The brand sees your ticks while reviewing.");
        }, function (e) { b.disabled = false; say(card, e.message, true); });
      }
    }, true);
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-ds-remove]"); if (!b) return;
      ev.preventDefault(); var det = b.closest("[data-ds-brand]"); b.disabled = true;
      rpc("set_brief_disclosure", { target_brief: b.getAttribute("data-ds-remove"), words: "", placements: null, note: "" }).then(function () { say(det, "Removed."); openBox(det); }, function (e) { b.disabled = false; say(det, e.message, true); });
    });
  }
  function soon() { if (t) return; t = setTimeout(function () { t = 0; scan(); }, 80); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
          var n = list[i].addedNodes[j];
          if (n.nodeType !== 1 || (n.closest && n.closest("[data-ds-new], [data-ds-brand], [data-ds-view], [data-ds-deal], [data-ds-err]"))) continue;
          soon(); return;
        }
      }).observe(document.body, { childList: true, subtree: true });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
  }
})(typeof window !== "undefined" ? window : this);
