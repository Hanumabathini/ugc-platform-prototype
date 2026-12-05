/* Creator application history — js/application-history-live.js (HC-04.10)
 *
 * On the creator's connected desk: a collapsed "Your applications" that loads when opened. Every brief the creator applied to or was
 * invited to, with a plain stage, the date they applied, the last activity, and whose turn it is. Filters: All, Waiting on the brand,
 * Active (terms or in production), Finished, Closed (withdrawn, declined, or the brief closed). Private to the creator; it never says
 * who else was hired. CSV for the creator's own records. Reads the same my_deals record as the Connected deals list: no new server code.
 * js/deal-live.js only renders the hook. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see your applications."));
    return c.rpc(name, {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function day(iso) { if (!iso) return ""; var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function dealHref(b, c) { return "#/deal-room/live/" + encodeURIComponent(b) + "/" + encodeURIComponent(c); }
  /* group: waiting | active | finished | closed */
  function stage(d) {
    if (d.delivery_status === "approved") return { label: "Approved", group: "finished" };
    if (d.executed_agreement_id) return { label: d.delivery_status === "in_review" ? "Submitted, in review" : d.delivery_status === "changes_requested" ? "In revision" : "Signed, in production", group: "active" };
    if (d.invitation_status === "declined") return { label: "You declined the invitation", group: "closed" };
    if (d.latest_agreement_id && d.latest_status === "declined") return { label: "Terms declined", group: "closed" };
    if (d.latest_agreement_id) return { label: "Agreeing terms", group: "active" };
    if (d.application_status === "withdrawn") return { label: "You withdrew", group: "closed" };
    if (d.invitation_status === "accepted") return { label: "Invitation accepted, terms next", group: "active" };
    if (d.invitation_status === "pending") return { label: "Invited, your answer is due", group: "waiting" };
    if (d.brief_status === "closed") return { label: "Brief closed", group: "closed" };
    return { label: "Applied, waiting for the brand", group: "waiting" };
  }
  function origin(d) { return d.application_status ? "Applied" : d.invitation_id ? "Invited" : "Direct"; }
  function mine(rows) {
    var me = root.CH_AUTH && root.CH_AUTH.user ? root.CH_AUTH.user.id : null;
    return (rows || []).filter(function (d) { return d.my_side === "creator" && (!me || d.creator_id === me); }).map(function (d) {
      var s = stage(d); return { d: d, stage: s.label, group: s.group, origin: origin(d), when: d.applied_at || d.last_activity, last: d.last_activity };
    }).sort(function (a, b) { return String(b.last || "") < String(a.last || "") ? -1 : 1; });
  }
  var FILTERS = [["all", "All"], ["waiting", "Waiting"], ["active", "Active"], ["finished", "Finished"], ["closed", "Closed"]];
  function csv(items) {
    var out = [["Brief", "Brand", "How", "Stage", "Applied or invited", "Last activity"]];
    items.forEach(function (x) { out.push([x.d.title, x.d.org_name, x.origin, x.stage, String(x.when || "").slice(0, 10), String(x.last || "").slice(0, 10)]); });
    return out.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : v; }).join(","); }).join("\r\n") + "\r\n";
  }
  function list(items) {
    if (!items.length) return '<p class="ccx-muted" data-ah-none>Nothing in this view.</p>';
    return '<ul class="ccx-list" data-ah-list>' + items.map(function (x) {
      return '<li data-ah-row="' + esc(x.d.brief_id) + '" data-ah-group="' + x.group + '"><div><b><a href="' + dealHref(x.d.brief_id, x.d.creator_id) + '">' + esc(x.d.title) + "</a></b> " +
        '<span class="ccx-muted">' + esc(x.d.org_name) + " · " + esc(x.origin === "Applied" ? "applied " : x.origin === "Invited" ? "invited " : "started ") + esc(day(x.when)) + (x.last && day(x.last) !== day(x.when) ? " · last activity " + esc(day(x.last)) : "") + "</span></div>" +
        '<span class="ccx-pill ' + (x.group === "finished" ? "completed" : x.group === "closed" ? "" : "review") + '">' + esc(x.stage) + "</span></li>";
    }).join("") + "</ul>";
  }
  function render(box, items, current) {
    current = current || "all";
    if (!items.length) { box.innerHTML = '<p class="ccx-muted" data-ah-empty>You have not applied to a brief or been invited yet. Open briefs are listed above; applying is free.</p>'; return; }
    var counts = {}; items.forEach(function (x) { counts[x.group] = (counts[x.group] || 0) + 1; });
    var shown = current === "all" ? items : items.filter(function (x) { return x.group === current; });
    box.innerHTML = '<p class="ccx-muted">Private to you. ' + items.length + " brief" + (items.length === 1 ? "" : "s") + ". A closed brief does not say who was hired.</p>" +
      '<div class="ccx-filters" role="group" aria-label="Filter your applications">' + FILTERS.map(function (f) {
        var n = f[0] === "all" ? items.length : counts[f[0]] || 0;
        return '<button type="button" class="btn small ' + (f[0] === current ? "" : "ghost") + '" data-ah-filter="' + f[0] + '" aria-pressed="' + (f[0] === current) + '">' + f[1] + " (" + n + ")</button>";
      }).join(" ") + "</div>" + list(shown) +
      '<p><button type="button" class="btn small ghost" data-ah-csv>Download applications CSV</button></p>';
    Array.prototype.forEach.call(box.querySelectorAll("[data-ah-filter]"), function (b) { b.addEventListener("click", function () { render(box, items, b.getAttribute("data-ah-filter")); var again = box.querySelector('[data-ah-filter="' + b.getAttribute("data-ah-filter") + '"]'); if (again) again.focus(); }); });
    box.querySelector("[data-ah-csv]").addEventListener("click", function () {
      var blob = new root.Blob([csv(items)], { type: "text/csv" }), a = root.document.createElement("a");
      a.href = root.URL.createObjectURL(blob); a.download = "creator-hub-applications-" + new Date().toISOString().slice(0, 10) + ".csv";
      root.document.body.appendChild(a); a.click(); a.remove();
    });
  }
  function bind(d) {
    d.setAttribute("data-ah-bound", "1");
    d.addEventListener("toggle", function () {
      if (!d.open || d.getAttribute("data-ah-done")) return;
      d.setAttribute("data-ah-done", "loading");
      var box = d.querySelector("[data-ah-body]") || d;
      rpc("my_deals").then(function (rows) { render(box, mine(rows)); d.setAttribute("data-ah-done", "1"); },
        function (e) { box.innerHTML = '<p class="dr-err" data-ah-error>' + esc(errText(e)) + "</p>"; d.removeAttribute("data-ah-done"); });
    });
  }
  function scan() {
    var doc = root.document; if (!doc) return;
    Array.prototype.forEach.call(doc.querySelectorAll("details[data-app-history]:not([data-ah-bound])"), bind);
  }
  if (root.document) {
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 50); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.ApplicationHistoryLive = { scan: scan, _csv: csv, _stage: stage };
})(typeof window !== "undefined" ? window : globalThis);
