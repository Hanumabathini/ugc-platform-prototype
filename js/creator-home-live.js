/* Creator home — js/creator-home-live.js (research idea R1)
 *
 * At the top of Home for signed-in creator accounts: a greeting, a summary row (open deals, what brands still owe you,
 * paid this month) and this month's checklist. Four checklist items are worked out from your deals and payments; one
 * ("Check your rate, availability and turnaround") is ticked by hand and starts fresh each month.
 * Creator Hub never holds or moves money: owed and paid come from the shared payment record (what brands reported and
 * you confirmed). Server: 20261203139000_creator_home.sql (creator_home, set_home_check). Switch: CH_FEATURES.creator_home. */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.creator_home === false) return;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.client && A.user && !A.demo ? A.client : null; }
  function isCreator() { var A = root.CH_AUTH, m = A && A.user && A.user.user_metadata; return !!(m && m.role === "creator"); }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see your home."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e, mode) { return root.CH_errText ? root.CH_errText(e, mode) : (e && e.message) || "That did not work."; }
  function money(obj) {
    var keys = Object.keys(obj || {}).sort();
    if (!keys.length) return "$0";
    return keys.map(function (cur) {
      var n = Number(obj[cur]) / 100;
      try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch (e) { return cur + " " + n.toFixed(2); }
    }).join(" + ");
  }
  function greeting(name) {
    var h = new Date().getHours(), first = String(name || "").trim().split(/\s+/)[0];
    return (h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening") + (first ? ", " + first : "");
  }
  function monthLabel(m) { var d = new Date(String(m) + "T12:00:00"); return isNaN(d) ? "this month" : d.toLocaleDateString("en-US", { month: "long", year: "numeric" }); }
  var LABEL = {
    reply: ["Reply to deals waiting on you", "#/deal-room/live", function (n) { return n + " waiting"; }],
    receipts: ["Confirm or dispute payments brands reported", "#/deal-room/live", function (n) { return n + " to confirm"; }],
    overdue: ["Chase overdue payments", "#/deal-room/live", function (n) { return n + " overdue"; }],
    portfolio: ["Add a portfolio piece this month", "#/profile", null],
    rates: ["Check your rate, availability and turnaround", "#/profile", null]
  };
  function tile(key, label, value, note, href) {
    return '<a class="chh-tile" href="' + href + '" data-chh-tile="' + key + '"><span class="chh-label">' + esc(label) + '</span><b class="chh-value">' + esc(value) + "</b>" +
      (note ? '<span class="chh-note">' + esc(note) + "</span>" : "") + "</a>";
  }
  function checklist(list) {
    var done = list.filter(function (x) { return x.done; }).length;
    return '<div class="chh-check"><h3>This month\'s checklist <span class="ccx-muted" data-chh-progress>' + done + " of " + list.length + " done</span></h3><ul>" + list.map(function (x) {
      var L = LABEL[x.item] || [x.item, "#/feed", null];
      var count = x.count && L[2] ? ' <span class="chh-count">' + esc(L[2](x.count)) + "</span>" : "";
      var mark = x.auto
        ? '<span class="chh-mark' + (x.done ? " done" : "") + '" aria-hidden="true">' + (x.done ? "✓" : "") + "</span>"
        : '<input type="checkbox" data-chh-tick="' + esc(x.item) + '"' + (x.done ? " checked" : "") + ' aria-label="' + esc(L[0]) + '">';
      return '<li data-chh-item="' + esc(x.item) + '" data-chh-done="' + (x.done ? "1" : "0") + '">' + mark + '<span><a href="' + L[1] + '">' + esc(L[0]) + "</a>" + count +
        (x.auto ? '<span class="sr-only">' + (x.done ? " (done)" : " (to do)") + "</span>" : "") + "</span></li>";
    }).join("") + '</ul><p class="ccx-muted chh-fine">Ticks are worked out from your deals and payments, except the rate check, which you tick yourself. The list starts fresh each month.</p><p class="dr-err" role="alert" data-chh-error hidden></p></div>';
  }
  function paint(box, h) {
    var s = h.summary || {};
    box.setAttribute("data-chh-ready", "1");
    box.innerHTML = '<header class="chh-head"><h2 id="chhTitle">' + esc(greeting(h.name)) + '</h2><p class="ccx-muted">Your ' + esc(monthLabel(h.month)) + " at a glance.</p></header>" +
      '<div class="chh-row">' +
      tile("open", "Open deals", String(s.open_deals || 0), s.waiting_on_you ? s.waiting_on_you + " waiting on you" : "Nothing waiting on you", "#/deal-room/live") +
      tile("owed", "Owed to you", money(s.owed), s.overdue ? s.overdue + " payment" + (s.overdue === 1 ? "" : "s") + " overdue" : "Nothing overdue", "#/deal-room/live") +
      tile("paid", "Paid this month", money(s.paid_this_month), s.awaiting_receipt ? s.awaiting_receipt + " reported, waiting for you to confirm" : "Confirmed by you", "#/deal-room/live") +
      "</div>" + checklist(h.checklist || []) +
      '<p class="ccx-muted chh-fine">Brands pay you directly. Creator Hub never holds or moves money; these figures come from what brands reported and you confirmed.</p>';
  }
  function load(box) {
    box.innerHTML = '<p class="ccx-muted" data-chh-loading>Loading your home…</p>';
    rpc("creator_home").then(function (h) { if (box.isConnected && h) paint(box, h); }, function (e) {
      box.innerHTML = '<p class="dr-err" data-chh-load-error>' + esc(errText(e, "read")) + ' <button type="button" class="ccx-btn small ghost" data-chh-retry>Try again</button></p>';
    });
  }
  function scan() {
    var doc = root.document; if (!doc || !client() || !isCreator()) return;
    var feed = doc.querySelector("section[data-feed-shared]");
    if (!feed || doc.querySelector("[data-chh]")) return;
    var box = doc.createElement("section"); box.className = "card chh"; box.setAttribute("data-chh", ""); box.setAttribute("aria-labelledby", "chhTitle");
    feed.parentNode.insertBefore(box, feed); load(box);
  }
  if (root.document) {
    root.document.addEventListener("click", function (e) {
      var r = e.target.closest && e.target.closest("[data-chh-retry]"); if (r) { load(r.closest("[data-chh]")); }
    });
    root.document.addEventListener("change", function (e) {
      var t = e.target; if (!t.matches || !t.matches("[data-chh-tick]")) return;
      var box = t.closest("[data-chh]"), want = t.checked; t.disabled = true;
      rpc("set_home_check", { check_item: t.getAttribute("data-chh-tick"), done: want }).then(function (h) { if (h) paint(box, h); }, function (err) {
        t.checked = !want; t.disabled = false;
        var m = box.querySelector("[data-chh-error]"); if (m) { m.hidden = false; m.textContent = errText(err); }
      });
    });
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 60); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.CreatorHomeLive = { scan: scan, money: money, greeting: greeting };
})(typeof window !== "undefined" ? window : globalThis);
