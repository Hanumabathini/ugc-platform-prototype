/* Payments board — js/payment-board-live.js (HC-11.03, HC-11.08, HC-11.09)
 *
 * One row per payment obligation (deposit or balance) of every signed deal, for the brand workspace (any member, viewers too)
 * and for the creator. Filters: Overdue, Partly paid, Awaiting receipt, Disputed, Settled. A row can match several, so
 * counts overlap on purpose. Amounts are exactly what my_payment_board() returns (the same sums as "Your numbers").
 * The board is a <details> that loads when it is first opened, so the desk does not pay for it on every visit.
 * Read only: Creator Hub never collects or releases funds; the business pays the creator directly and both record it.
 * Server rules: 20261203115000_payment_board.sql. js/deal-live.js only renders the hook. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see payments."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function money(minor, cur) {
    var n = Number(minor || 0) / 100;
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: String(cur || "USD").toUpperCase(), maximumFractionDigits: 2 }).format(n); }
    catch (e) { return String(cur || "") + " " + n.toFixed(2); }
  }
  function day(iso) { if (!iso) return ""; var d = new Date(String(iso).slice(0, 10) + "T12:00:00"); return isNaN(d) ? String(iso) : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function dealHref(b, c) { return "#/deal-room/live/" + encodeURIComponent(b) + "/" + encodeURIComponent(c); }
  var FILTERS = [["all", "All"], ["overdue", "Overdue"], ["partial", "Partly paid"], ["awaiting_receipt", "Awaiting receipt"], ["is_disputed", "Disputed"], ["settled", "Settled"]];
  function matches(r, f) { return f === "all" || !!r[f]; }
  function pills(r, creator) {
    var p = [];
    if (r.settled) p.push('<span class="ccx-pill completed">Settled</span>');
    if (r.overdue) p.push('<span class="ccx-pill warn" data-pb-flag="overdue">Overdue ' + esc(r.days_overdue) + " day" + (Number(r.days_overdue) === 1 ? "" : "s") + "</span>");
    if (r.partial) p.push('<span class="ccx-pill review" data-pb-flag="partial">Partly paid</span>');
    if (r.awaiting_receipt) p.push('<span class="ccx-pill review" data-pb-flag="awaiting">' + (creator ? "Confirm receipt" : "Awaiting receipt") + "</span>");
    if (r.is_disputed) p.push('<span class="ccx-pill warn" data-pb-flag="disputed">Disputed</span>');
    if (!p.length) p.push('<span class="ccx-pill" data-pb-flag="unpaid">Not paid yet</span>');
    return p.join(" ");
  }
  function csv(b, rows) {
    var out = [["Deal", b.side === "creator" ? "Brand" : "Creator", "Payment", "Currency", "Amount", "Confirmed", "Waived", "Awaiting receipt", "Disputed", "Outstanding", "Due date", "Overdue days", "Last reported payment"]];
    rows.forEach(function (r) { out.push([r.title, r.counterparty, r.kind, r.currency, (r.amount / 100).toFixed(2), (r.confirmed / 100).toFixed(2), (Number(r.waived || 0) / 100).toFixed(2), (r.awaiting / 100).toFixed(2), (r.disputed / 100).toFixed(2), (r.outstanding / 100).toFixed(2), r.due_date || "", r.days_overdue || 0, r.last_paid_on || ""]); });
    return out.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : v; }).join(","); }).join("\r\n") + "\r\n";
  }
  function render(box, b, filter) {
    var rows = b.rows || [], creator = b.side === "creator";
    var counts = {}; FILTERS.forEach(function (f) { counts[f[0]] = rows.filter(function (r) { return matches(r, f[0]); }).length; });
    var shown = rows.filter(function (r) { return matches(r, filter); });
    var h = '<p class="ccx-muted">One row per payment of each signed deal. The business pays the creator directly; Creator Hub never holds money. Amounts are what both sides recorded.</p>';
    if (!rows.length) { box.innerHTML = h + '<p class="ccx-muted" data-pb-empty>No signed deals yet, so there are no payments to track.</p>'; return; }
    h += '<div class="pb-filters" role="group" aria-label="Filter payments">' + FILTERS.map(function (f) {
      return '<button type="button" class="ccx-btn small ' + (f[0] === filter ? "" : "ghost") + '" data-pb-filter="' + f[0] + '" aria-pressed="' + (f[0] === filter) + '">' + esc(f[1]) + " (" + counts[f[0]] + ")</button>";
    }).join(" ") + "</div>";
    h += shown.length ? '<div class="an-scroll"><table class="an-deals" data-pb-table><thead><tr><th scope="col">Deal</th><th scope="col">' + (creator ? "Brand" : "Creator") +
      '</th><th scope="col">Payment</th><th scope="col">Amount</th><th scope="col">Confirmed</th><th scope="col">Outstanding</th><th scope="col">Due</th><th scope="col">Status</th></tr></thead><tbody>' +
      shown.map(function (r) {
        return '<tr data-pb-row="' + esc(r.obligation_id) + '"><th scope="row"><a href="' + dealHref(r.brief_id, r.creator_id) + '">' + esc(r.title) + "</a></th><td>" + esc(r.counterparty) + "</td><td>" + esc(r.kind === "deposit" ? "Deposit" : "Balance") +
          "</td><td>" + esc(money(r.amount, r.currency)) + "</td><td>" + esc(money(r.confirmed, r.currency)) + (Number(r.waived) > 0 ? '<br><span class="ccx-muted">waived ' + esc(money(r.waived, r.currency)) + "</span>" : "") +
          (Number(r.awaiting) > 0 ? '<br><span class="ccx-muted">' + esc(money(r.awaiting, r.currency)) + " reported</span>" : "") + "</td><td>" + esc(money(r.outstanding, r.currency)) + "</td><td>" + esc(day(r.due_date)) + "</td><td>" + pills(r, creator) + "</td></tr>";
      }).join("") + "</tbody></table></div>" : '<p class="ccx-muted" data-pb-none>Nothing matches this filter.</p>';
    h += '<p><button type="button" class="btn small ghost" data-pb-csv>Download these rows as CSV</button>' + (Number(b.total) > rows.length ? ' <span class="ccx-muted">Showing the first ' + rows.length + " of " + esc(b.total) + ".</span>" : "") + "</p>";
    box.innerHTML = h; box.setAttribute("data-pb-filter-now", filter);
    Array.prototype.forEach.call(box.querySelectorAll("[data-pb-filter]"), function (btn) { btn.addEventListener("click", function () { render(box, b, btn.getAttribute("data-pb-filter")); }); });
    var c = box.querySelector("[data-pb-csv]");
    if (c) c.addEventListener("click", function () {
      var blob = new root.Blob([csv(b, shown)], { type: "text/csv" }), a = root.document.createElement("a");
      a.href = root.URL.createObjectURL(blob); a.download = "creator-hub-payments-" + new Date().toISOString().slice(0, 10) + ".csv";
      root.document.body.appendChild(a); a.click(); a.remove();
    });
  }
  function bind(d) {
    d.setAttribute("data-pb-bound", "1");
    d.addEventListener("toggle", function () {
      if (!d.open || d.getAttribute("data-pb-done")) return;
      d.setAttribute("data-pb-done", "loading");
      var box = d.querySelector("[data-pb-body]") || d;
      rpc("my_payment_board").then(function (b) { render(box, b || { rows: [] }, "all"); d.setAttribute("data-pb-done", "1"); },
        function (e) { box.innerHTML = '<p class="dr-err" data-pb-error>' + esc(errText(e)) + "</p>"; d.removeAttribute("data-pb-done"); });
    });
  }
  function scan() {
    var doc = root.document; if (!doc) return;
    Array.prototype.forEach.call(doc.querySelectorAll("details[data-payment-board]:not([data-pb-bound])"), bind);
  }
  if (root.document) {
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 50); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.PaymentBoardLive = { scan: scan, _csv: csv };
})(typeof window !== "undefined" ? window : globalThis);
