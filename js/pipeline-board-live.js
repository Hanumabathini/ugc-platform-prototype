/* Deals pipeline board — js/pipeline-board-live.js (research idea R2)
 *
 * On the live deal desk, for creators and brand teams: every deal in one of four columns (Lead, In talks, Signed, Paid),
 * each card tied to its contract (terms version, proposed or signed, amount) and its invoices, with what is still owed
 * and whether any of it is overdue. Cards open the deal; invoices open the printable invoice.
 * Creator Hub never holds or moves money: Paid means every payment was confirmed by the creator or waived.
 * Server: 20261203140000_deal_pipeline.sql (deal_pipeline). Switch: CH_FEATURES.pipeline_board. */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.pipeline_board === false) return;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.client && A.user && !A.demo ? A.client : null; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see your pipeline."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e, mode) { return root.CH_errText ? root.CH_errText(e, mode) : (e && e.message) || "That did not work."; }
  function money(minor, cur) {
    if (minor == null || !cur) return "";
    var n = Number(minor) / 100;
    try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch (e) { return cur + " " + n.toFixed(2); }
  }
  var COLS = [["lead", "Lead", "Applied, or invited and not answered yet."], ["in_talks", "In talks", "Invitation accepted or terms proposed; nothing signed."],
    ["signed", "Signed", "Both sides signed the same terms; payment still to come."], ["paid", "Paid", "Every payment confirmed by the creator or waived."]];
  function dealHref(r) { return "#/deal-room/live/" + encodeURIComponent(r.brief_id) + "/" + encodeURIComponent(r.creator_id); }
  function card(r) {
    var contract = r.contract_status ? '<span class="pb-contract" data-pb-contract="' + esc(r.contract_status) + '">Terms v' + esc(r.contract_version) + " " + (r.contract_status === "signed" ? "signed" : "proposed") +
      (r.amount_minor != null ? " · " + esc(money(r.amount_minor, r.currency)) : "") + "</span>" : '<span class="pb-contract ccx-muted">No terms yet</span>';
    var inv = (r.invoices || []).map(function (i) {
      return '<a href="#/deal-room/invoice/' + esc(i.id) + '" data-pb-invoice="' + esc(i.id) + '">Invoice ' + esc(i.number) + " · " + esc(i.kind) + " " + esc(money(i.amount_minor, i.currency)) + "</a>";
    }).join("");
    var owed = r.stage === "signed" && Number(r.outstanding_minor) > 0
      ? '<span class="ccx-pill ' + (r.overdue ? "warn" : "review") + '" data-pb-owed>' + esc(money(r.outstanding_minor, r.currency)) + (r.overdue ? " overdue" : " to be paid") + "</span>" : "";
    return '<li class="pb-card" data-pb-deal="' + esc(r.brief_id + ":" + r.creator_id) + '"><a class="pb-title" href="' + dealHref(r) + '">' + esc(r.title) + '</a><span class="ccx-muted">' + esc(r.counterparty) + "</span>" +
      contract + (inv ? '<span class="pb-invoices">' + inv + "</span>" : "") + owed + "</li>";
  }
  function paint(box, d) {
    var rows = (d && Array.isArray(d.rows)) ? d.rows : [];
    box.setAttribute("data-pb-ready", String(rows.length));
    var body = box.querySelector("[data-pb-body]");
    if (!rows.length) { body.innerHTML = '<p class="ccx-muted" data-pb-empty>No deals yet. Deals appear here as soon as someone applies or is invited.</p>'; return; }
    body.innerHTML = '<div class="pb-cols">' + COLS.map(function (c) {
      var list = rows.filter(function (r) { return r.stage === c[0]; });
      return '<section class="pb-col" data-pb-col="' + c[0] + '" aria-label="' + esc(c[1]) + '"><h3>' + esc(c[1]) + ' <span class="pb-count" data-pb-count>' + list.length + '</span></h3><p class="ccx-muted pb-help">' + esc(c[2]) + "</p>" +
        (list.length ? '<ul class="pb-list">' + list.map(card).join("") + "</ul>" : '<p class="ccx-muted pb-none">None</p>') + "</section>";
    }).join("") + "</div>";
  }
  function load(box) {
    box.querySelector("[data-pb-body]").innerHTML = '<p class="ccx-muted" data-pb-loading>Loading your pipeline…</p>';
    rpc("deal_pipeline").then(function (d) { if (box.isConnected) paint(box, d); }, function (e) {
      box.querySelector("[data-pb-body]").innerHTML = '<p class="dr-err" data-pb-error>' + esc(errText(e, "read")) + ' <button type="button" class="ccx-btn small ghost" data-pb-retry>Try again</button></p>';
    });
  }
  function scan() {
    var doc = root.document; if (!doc || !client()) return;
    var h = doc.getElementById("lvDeals"), sec = h && h.closest("section");
    if (!sec || doc.querySelector("[data-pb]")) return;
    var box = doc.createElement("section"); box.className = "dr-card pb"; box.setAttribute("data-pb", ""); box.setAttribute("aria-labelledby", "pbTitle");
    box.innerHTML = '<header class="dr-sec"><h2 id="pbTitle"><span class="ch-ico i-dealroom" aria-hidden="true"></span>Pipeline</h2><p>Every deal by stage, with its terms and invoices. Paid means every payment was confirmed by the creator or waived; Creator Hub never holds or moves the money.</p></header><div data-pb-body></div>';
    sec.parentNode.insertBefore(box, sec); load(box);
  }
  if (root.document) {
    root.document.addEventListener("click", function (e) { var r = e.target.closest && e.target.closest("[data-pb-retry]"); if (r) load(r.closest("[data-pb]")); });
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 60); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.PipelineBoardLive = { scan: scan };
})(typeof window !== "undefined" ? window : globalThis);
