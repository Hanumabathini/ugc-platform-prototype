/* Usage-rights tracker (platform upgrade 4, 20261203120000_usage_tracker.sql) on the connected desk, both sides.
 *   A collapsed "Usage rights" card (loaded when opened) lists every licence of the account's deals with the delivered
 *   assets it covers (files of the approved round, by name, and its link), the licence state (perpetual for organic use,
 *   not started until approval, active until a date, ending in N days, ended), territories, and any renewal offer waiting.
 *   One click sends a renewal offer with the suggested terms (the signed window again, at the last agreed renewal fee);
 *   "Change" edits days and fee first. It calls the existing request_usage_renewal; answering stays on the deal page.
 *   Reminders already go out at 90, 60, 30 and 7 days before the end and when it ends (refresh_usage_reminders).
 * Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.usage_tracker === false) return;
  var S = { rows: null };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function money(minor, cur) {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100); }
    catch (e) { return (minor / 100).toFixed(2) + " " + cur; }
  }
  function day(d) { try { return new Date(d + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return d; } }
  function href(r) { return "#/deal-room/live/" + encodeURIComponent(r.brief_id) + "/" + encodeURIComponent(r.creator_id); }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  var USAGE = { organic: "Organic use", paid: "Paid ads", organic_and_paid: "Organic + paid ads" };

  function stateChip(r) {
    var t, k;
    if (r.state === "perpetual") { t = "Organic: no end date"; k = "ok"; }
    else if (r.state === "not_started") { t = "Starts when the delivery is approved"; k = "muted"; }
    else if (r.state === "expired") { t = "Paid use ended " + day(r.ends_on); k = "bad"; }
    else if (r.state === "expiring") { t = "Ends in " + plural(r.days_left, "day") + " · " + day(r.ends_on); k = "warn"; }
    else { t = "Active until " + day(r.ends_on); k = "ok"; }
    return '<span class="ut-chip ut-' + k + '" data-ut-state="' + esc(r.state) + '">' + esc(t) + "</span>";
  }
  function assetsHtml(r) {
    var files = (r.assets || []).map(function (a) { return '<li><span class="ch-ico ' + (/^video\//.test(a.mime) ? "i-dealroom" : "i-brief") + '" aria-hidden="true"></span>' + esc(a.name) + "</li>"; });
    if (r.content_url) files.push('<li><a href="' + esc(r.content_url) + '" target="_blank" rel="noopener">' + esc(r.content_url.replace(/^https:\/\//, "").slice(0, 60)) + "</a></li>");
    if (!r.round) return '<p class="ccx-muted small" data-ut-noassets>No approved delivery yet.</p>';
    return '<p class="small"><b>V' + esc(r.round) + " approved</b>" + (files.length ? "" : ": no files") + "</p>" + (files.length ? '<ul class="ut-assets">' + files.join("") + "</ul>" : "");
  }
  function renewHtml(r) {
    if (r.pending) {
      var p = r.pending;
      return '<p class="ut-pending" data-ut-pending>' + (p.mine ? "Your renewal offer is waiting: " : "Renewal offer waiting for your answer: ") + "+" + esc(plural(p.extra_days, "day")) +
        (Number(p.fee_minor) > 0 ? " for " + esc(money(Number(p.fee_minor), r.currency)) : ", no fee") + ' · <a href="' + href(r) + '">' + (p.mine ? "Open the deal" : "Answer on the deal page") + "</a></p>";
    }
    if (!r.can_renew) return r.state === "perpetual" ? "" : '<p class="ccx-muted small">Only the creator or the brand\u2019s owners and admins can offer a renewal.</p>';
    var days = r.suggest_days || 30, fee = r.suggest_fee_minor == null ? null : Number(r.suggest_fee_minor);
    var who = r.my_side === "creator" ? "Offer" : "Ask for";
    return '<div class="ut-renew" data-ut-renew="' + esc(r.agreement_id) + '">' +
      (fee != null ? '<button type="button" class="ccx-btn small" data-ut-one="' + esc(r.agreement_id) + '">' + who + " +" + esc(plural(days, "day")) + (fee > 0 ? " for " + esc(money(fee, r.currency)) : ", no fee") + "</button> " : "") +
      '<details class="ut-change"' + (fee == null ? " open" : "") + '><summary>' + (fee == null ? who + " a renewal" : "Change") + '</summary><form data-ut-form="' + esc(r.agreement_id) + '" class="ut-form">' +
      '<label>Extra days <input name="days" type="number" min="1" max="3650" step="1" required value="' + esc(days) + '"></label>' +
      '<label>Fee (' + esc(r.currency) + ', 0 for none) <input name="fee" type="number" min="0" step="0.01" required value="' + (fee == null ? "" : esc((fee / 100).toFixed(fee % 100 ? 2 : 0))) + '"></label>' +
      '<label class="ut-note">Note <span class="ccx-muted">(optional)</span><input name="note" maxlength="500"></label>' +
      '<button type="submit" class="ccx-btn small">Send renewal ' + (r.my_side === "creator" ? "offer" : "request") + "</button></form></details>" +
      '<p class="dr-err" role="alert" data-ut-error></p></div>';
  }
  function rowHtml(r) {
    return '<li class="ut-row" data-ut="' + esc(r.agreement_id) + '"><div class="ut-head"><a href="' + href(r) + '"><b>' + esc(r.title) + "</b></a> " +
      '<span class="ccx-muted">' + esc(r.counterparty) + "</span> " + stateChip(r) + "</div>" +
      '<p class="small ccx-muted">' + esc(USAGE[r.usage] || r.usage) + (r.paid_usage_days && r.usage !== "organic" ? " · " + esc(plural(r.paid_usage_days, "day")) + " signed" : "") +
      (r.territories && r.territories.length ? " · " + esc(r.territories[0] === "worldwide" ? "Worldwide" : r.territories.join(", ")) : "") + "</p>" +
      assetsHtml(r) + renewHtml(r) + "</li>";
  }
  function listHtml(rows) {
    if (!rows.length) return '<p class="ccx-muted" data-ut-empty>No signed deals yet. Licences appear here once both sides sign the Handshake.</p>';
    var soon = rows.filter(function (r) { return r.state === "expiring" || r.state === "expired"; }).length;
    return (soon ? '<p class="ut-sum" data-ut-soon>' + esc(plural(soon, "licence")) + " ended or ending within 30 days.</p>" : "") +
      '<ul class="ut-list">' + rows.map(rowHtml).join("") + "</ul>";
  }
  function load(box) {
    var body = box.querySelector("[data-ut-body]");
    body.innerHTML = '<p class="ccx-muted">Loading…</p>';
    return rpc("usage_assets").then(function (rows) {
      S.rows = rows || []; body.innerHTML = listHtml(S.rows); box.setAttribute("data-ut-done", "1");
    }, function (e) {
      box.removeAttribute("data-ut-done");
      body.innerHTML = '<p class="dr-err" data-ut-load-error>' + esc(errText(e)) + "</p>";
    });
  }
  function mount(desk) {
    if (desk.querySelector("[data-usage-tracker]")) return;
    var html = '<details class="dr-card ut-box" data-usage-tracker><summary><span class="ch-ico i-clock" aria-hidden="true"></span><b>Usage rights</b> ' +
      '<span class="ccx-muted">every licence, its assets and when it ends</span></summary><div data-ut-body></div>' +
      '<p class="small ccx-muted">Reminders go out 90, 60, 30 and 7 days before paid use ends, and when it ends. A renewal fee is paid directly between you; Creator Hub never holds money.</p></details>';
    var an = desk.querySelector("[data-analytics-live]");
    if (an) an.insertAdjacentHTML("beforebegin", html); else desk.insertAdjacentHTML("beforeend", html);
  }
  function scan() {
    if (!client()) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-live-ready="desk"]'), mount);
  }
  document.addEventListener("toggle", function (e) {
    var d = e.target; if (!d || !d.matches || !d.matches("[data-usage-tracker]") || !d.open) return;
    if (d.getAttribute("data-ut-done") !== "1") load(d);
  }, true);
  function send(r, days, fee, note, box) {
    var eb = box.querySelector("[data-ut-error]"); eb.textContent = "";
    Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) { b.disabled = true; });
    return rpc("request_usage_renewal", { target_brief: r.brief_id, target_creator: r.creator_id, extra_days: days, fee_minor: fee, note: note || "" })
      .then(function () { return load(box.closest("[data-usage-tracker]")); },
        function (x) { Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) { b.disabled = false; }); eb.textContent = errText(x); });
  }
  function find(id) { return (S.rows || []).filter(function (r) { return r.agreement_id === id; })[0]; }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("[data-ut-one]"); if (!b) return;
    var r = find(b.getAttribute("data-ut-one")); if (!r) return;
    send(r, r.suggest_days, Number(r.suggest_fee_minor), "", b.closest("[data-ut-renew]"));
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.matches || !f.matches("[data-ut-form]")) return;
    e.preventDefault();
    var r = find(f.getAttribute("data-ut-form")), box = f.closest("[data-ut-renew]"), eb = box.querySelector("[data-ut-error]");
    var days = Number(f.elements.days.value), feeTxt = String(f.elements.fee.value).trim(), fee = Math.round(Number(feeTxt) * 100);
    if (!(days >= 1 && days <= 3650 && days === Math.floor(days))) { eb.textContent = "Enter 1 to 3650 extra days."; return; }
    if (feeTxt === "" || !(fee >= 0)) { eb.textContent = "Enter a fee, or 0 for none."; return; }
    send(r, days, fee, f.elements.note.value.trim(), box);
  });
  var queued = false;
  function soon() { if (queued) return; queued = true; (root.requestAnimationFrame || setTimeout)(function () { queued = false; scan(); }); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("ch-auth-ready", soon);
  root.UsageTrackerLive = { _state: S };
})(typeof window !== "undefined" ? window : this);
