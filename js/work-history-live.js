/* Creator work history — js/work-history-live.js (HC-04.12, HC-12.10)
 *
 * On the creator's connected desk: a collapsed "Your work history" that loads when opened. One card per approved
 * collaboration (written when the brand approves a delivery): brand, deliverables, approval date, agreed amount,
 * usage scope with territories and the licence clock, and whether every payment is settled. Private to the creator:
 * nothing here is published (public work cards stay a separate, consented step). CSV export for the creator's own records.
 * Server: 20261203116000_creator_work_history.sql (my_work_history). js/deal-live.js only renders the hook. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see your work history."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function money(minor, cur) {
    var n = Number(minor || 0) / 100;
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: String(cur || "USD").toUpperCase(), maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); }
    catch (e) { return String(cur || "") + " " + n.toFixed(2); }
  }
  function day(iso) { if (!iso) return ""; var d = new Date(String(iso).slice(0, 10) + "T12:00:00"); return isNaN(d) ? String(iso) : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function dealHref(b, c) { return "#/deal-room/live/" + encodeURIComponent(b) + "/" + encodeURIComponent(c); }
  var USAGE = { organic: "Organic only", paid: "Paid usage", organic_and_paid: "Organic and paid" };
  function usageText(r) { return (USAGE[r.usage] || r.usage) + (r.paid_usage_days ? ", " + r.paid_usage_days + " days" : ""); }
  function terrText(t) {
    if (!t || !t.length) return "Not specified";
    if (t.length === 1 && t[0] === "worldwide") return "Worldwide";
    var dn = null; try { dn = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) {}
    return t.map(function (c) { try { return (dn && dn.of(c)) || c; } catch (e) { return c; } }).join(", ");
  }
  function licenceText(r) {
    if (r.licence_state === "perpetual") return "No expiry";
    if (r.licence_state === "expired") return "Ended " + day(r.ends_on);
    if (r.licence_state === "expiring" || r.licence_state === "active") return "Ends " + day(r.ends_on) + (r.days_left != null ? " (" + r.days_left + " day" + (Number(r.days_left) === 1 ? "" : "s") + " left)" : "");
    return r.licence_state ? "Not started" : "";
  }
  function csv(rows) {
    var out = [["Deal", "Brand", "Approved", "Amount", "Currency", "Usage", "Paid usage days", "Territories", "Licence ends", "Paid in full"]];
    rows.forEach(function (r) { out.push([r.title, r.brand, String(r.approved_at || "").slice(0, 10), (r.amount_minor / 100).toFixed(2), r.currency, r.usage, r.paid_usage_days || "", terrText(r.territories), r.ends_on || "", r.paid_in_full ? "yes" : "no"]); });
    return out.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : v; }).join(","); }).join("\r\n") + "\r\n";
  }
  function render(box, rows) {
    if (!rows.length) { box.innerHTML = '<p class="ccx-muted" data-wh-empty>No approved work yet. A deal appears here once the brand approves your delivery.</p>'; return; }
    var paid = rows.filter(function (r) { return r.paid_in_full; }).length;
    box.innerHTML = '<p class="ccx-muted">Private to you. ' + rows.length + " approved collaboration" + (rows.length === 1 ? "" : "s") + ", " + paid + " paid in full. Nothing here is published; public work cards need your consent on each deal.</p>" +
      '<ul class="ccx-list" data-wh-list>' + rows.map(function (r) {
        return '<li data-wh-row="' + esc(r.agreement_id) + '"><div><b><a href="' + dealHref(r.brief_id, root.CH_AUTH && root.CH_AUTH.user ? root.CH_AUTH.user.id : "") + '">' + esc(r.title) + "</a></b> " +
          '<span class="ccx-muted">' + esc(r.brand) + " · approved " + esc(day(r.approved_at)) + "</span><br>" + esc(r.deliverables) + "<br>" +
          '<span class="ccx-muted">' + esc(money(r.amount_minor, r.currency)) + " · " + esc(usageText(r)) + " · Territories: " + esc(terrText(r.territories)) + (licenceText(r) ? " · " + esc(licenceText(r)) : "") + "</span></div>" +
          (r.paid_in_full ? '<span class="ccx-pill completed" data-wh-paid="1">Paid in full</span>' : '<span class="ccx-pill review" data-wh-paid="">Payment not settled</span>') + "</li>";
      }).join("") + '</ul><p><button type="button" class="btn small ghost" data-wh-csv>Download work history CSV</button></p>';
    box.querySelector("[data-wh-csv]").addEventListener("click", function () {
      var blob = new root.Blob([csv(rows)], { type: "text/csv" }), a = root.document.createElement("a");
      a.href = root.URL.createObjectURL(blob); a.download = "creator-hub-work-history-" + new Date().toISOString().slice(0, 10) + ".csv";
      root.document.body.appendChild(a); a.click(); a.remove();
    });
  }
  function bind(d) {
    d.setAttribute("data-wh-bound", "1");
    d.addEventListener("toggle", function () {
      if (!d.open || d.getAttribute("data-wh-done")) return;
      d.setAttribute("data-wh-done", "loading");
      var box = d.querySelector("[data-wh-body]") || d;
      rpc("my_work_history").then(function (rows) { render(box, rows || []); d.setAttribute("data-wh-done", "1"); },
        function (e) { box.innerHTML = '<p class="dr-err" data-wh-error>' + esc(errText(e)) + "</p>"; d.removeAttribute("data-wh-done"); });
    });
  }
  function scan() {
    var doc = root.document; if (!doc) return;
    Array.prototype.forEach.call(doc.querySelectorAll("details[data-work-history]:not([data-wh-bound])"), bind);
  }
  if (root.document) {
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 50); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.WorkHistoryLive = { scan: scan, _csv: csv };
})(typeof window !== "undefined" ? window : globalThis);
