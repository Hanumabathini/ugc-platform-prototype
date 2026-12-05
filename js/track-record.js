/* Two-sided track record (competitor-study item 4). Read-only figures computed on the server:
 *   - creator_delivery_records(ids): deals counted, delivered, on time (first submission by the agreed
 *     date, approved extensions included), median days early/late. No history -> "New creator, no
 *     deliveries yet" (never 0%).
 *   - brief_payment_records(brief ids) / org_payment_records(org ids): payments counted, paid on time,
 *     median days to pay after approval, overdue. No history -> "New brand, no payments due yet".
 *   - my_delivery_record(): the creator's own deals with the signed date next to the agreed date.
 * Any element with data-track-c="<creator id>", data-track-b="<brief id>" or data-track-o="<org id>"
 * is filled in automatically (batched, cached for a minute). data-track-full shows the longer text.
 */
(function (root) {
  "use strict";
  var TTL = 60000, cache = { c: {}, b: {}, o: {} }, pending = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see track records."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function days(n, early, late) {
    n = Number(n); if (!isFinite(n)) return "";
    var a = Math.abs(n), t = (a % 1 ? a.toFixed(1) : String(a)) + " day" + (a === 1 ? "" : "s");
    return n === 0 ? "on the day" : n > 0 ? t + " " + early : t + " " + late;
  }
  function creatorText(r, full) {
    if (!r || !r.counted) return { empty: true, text: "New creator, no deliveries yet" };
    var t = "On time: " + r.on_time + " of " + plural(r.counted, "deal") + " (" + r.on_time_pct + "%)";
    if (r.delivered && r.median_days_early != null) t += " · typically " + days(r.median_days_early, "early", "late");
    if (full) {
      t += " · " + r.delivered + " delivered";
      if (r.missed) t += ", " + r.missed + " not delivered by the agreed date";
      if (r.extended) t += " · " + plural(r.extended, "deal") + " on an agreed extension";
    }
    return { text: t };
  }
  function brandText(r, full) {
    if (!r || !r.counted) return { empty: true, text: "New brand, no payments due yet" };
    var t = "Paid on time: " + r.on_time + " of " + plural(r.counted, "payment") + " (" + r.on_time_pct + "%)";
    if (r.median_days_to_pay != null) { var m = Number(r.median_days_to_pay); t += m === 0 ? " · typically paid the day the work is approved" : " · median " + (m % 1 ? m.toFixed(1) : m) + " day" + (m === 1 ? "" : "s") + " to pay after approval"; }
    if (r.overdue_unpaid) t += " · " + r.overdue_unpaid + " overdue";
    else if (full && r.paid) t += " · " + r.paid + " paid";
    return { text: t };
  }
  function creatorHtml(r, full) {
    var x = creatorText(r, full);
    return '<span class="tr-rec' + (x.empty ? " tr-new" : "") + '" data-track-state="' + (x.empty ? "new" : "ready") + '"><span class="ch-ico i-clock" aria-hidden="true"></span>' + esc(x.text) + "</span>";
  }
  function brandHtml(r, full) {
    var x = brandText(r, full);
    return '<span class="tr-rec' + (x.empty ? " tr-new" : "") + '" data-track-state="' + (x.empty ? "new" : "ready") + '"><span class="ch-ico i-payments" aria-hidden="true"></span>' + esc(x.text) + "</span>";
  }
  function fresh(kind, id) { var e = cache[kind][id]; return e && Date.now() - e.at < TTL ? e : null; }
  function load(kind, ids) {
    var need = ids.filter(function (id, i) { return ids.indexOf(id) === i && !fresh(kind, id); });
    if (!need.length) return Promise.resolve();
    var fn = { c: ["creator_delivery_records", "target_creators", "creator_id"], b: ["brief_payment_records", "target_briefs", "brief_id"], o: ["org_payment_records", "target_orgs", "org_id"] }[kind];
    var chunks = []; for (var i = 0; i < need.length; i += 100) chunks.push(need.slice(i, i + 100));
    return Promise.all(chunks.map(function (part) {
      var a = {}; a[fn[1]] = part;
      return rpc(fn[0], a).then(function (rows) {
        var now = Date.now();
        part.forEach(function (id) { cache[kind][id] = { at: now, rec: null, hidden: true }; });
        (rows || []).forEach(function (r) { cache[kind][r[fn[2]]] = { at: now, rec: r }; });
      });
    }));
  }
  function fill(scope) {
    if (!client()) return Promise.resolve();
    scope = scope || document;
    var nodes = { c: [], b: [], o: [] };
    Array.prototype.forEach.call(scope.querySelectorAll("[data-track-c]:not([data-track-done]), [data-track-b]:not([data-track-done]), [data-track-o]:not([data-track-done])"), function (n) {
      var k = n.hasAttribute("data-track-c") ? "c" : n.hasAttribute("data-track-b") ? "b" : "o";
      n.setAttribute("data-track-done", "loading"); nodes[k].push(n);
    });
    return Promise.all(["c", "b", "o"].map(function (k) {
      if (!nodes[k].length) return null;
      var ids = nodes[k].map(function (n) { return n.getAttribute("data-track-" + k); });
      return load(k, ids).then(function () {
        nodes[k].forEach(function (n) {
          var e = cache[k][n.getAttribute("data-track-" + k)], full = n.hasAttribute("data-track-full");
          if (!e || (e.hidden && !e.rec)) { n.innerHTML = ""; n.setAttribute("data-track-done", "hidden"); return; }
          n.innerHTML = k === "c" ? creatorHtml(e.rec, full) : brandHtml(e.rec, full);
          n.setAttribute("data-track-done", "1");
        });
      }, function () { nodes[k].forEach(function (n) { n.innerHTML = ""; n.setAttribute("data-track-done", "error"); }); });
    }));
  }
  function schedule() { if (pending) return; pending = true; setTimeout(function () { pending = false; fill(document); }, 30); }
  function mine() { return rpc("my_delivery_record"); }
  function mineHtml(rows) {
    rows = Array.isArray(rows) ? rows : [];
    if (!rows.length) return '<p class="small muted" data-track-mine-empty>No deliveries due yet. Deals count once you deliver or the agreed date passes.</p>';
    var fmt = function (d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : ""; };
    var item = function (r) {
      var res = !r.delivered ? "Not delivered by the agreed date" : r.on_time ? "On time" + (r.days_early > 0 ? ", " + days(r.days_early, "early", "late") : "") : "Late, " + days(r.days_early, "early", "late");
      return '<li data-track-deal="' + esc(r.brief_id) + '"><span style="flex:1"><b>' + esc(r.title || "Deal") + "</b><br><span class=\"small muted\">Agreed date " + esc(fmt(r.agreed)) +
        (r.extended ? " (extended from " + esc(fmt(r.original)) + ")" : "") + (r.first_submitted ? " · first submission " + esc(fmt(r.first_submitted)) : "") + "</span></span>" +
        '<span class="ccx-pill' + (r.on_time ? " ok" : " warn") + '">' + esc(res) + "</span></li>";
    };
    var SHOW = 6, head = rows.slice(0, SHOW), rest = rows.slice(SHOW);
    return '<ul class="list tr-mine" data-track-mine>' + head.map(item).join("") + "</ul>" +
      (rest.length ? '<details class="tr-more" data-track-more><summary>Show ' + rest.length + " earlier deal" + (rest.length === 1 ? "" : "s") + '</summary><ul class="list tr-mine">' + rest.map(item).join("") + "</ul></details>" : "");
  }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) if (list[i].addedNodes && list[i].addedNodes.length) { schedule(); return; }
      }).observe(document.body, { childList: true, subtree: true });
      schedule();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", schedule);
  }
  root.CH_TRACK = { fill: fill, creatorHtml: creatorHtml, brandHtml: brandHtml, creatorText: creatorText, brandText: brandText, mine: mine, mineHtml: mineHtml,
    clear: function () { cache = { c: {}, b: {}, o: {} }; } };
})(typeof window !== "undefined" ? window : this);
