/* Social stats on creator profiles (research idea R4, 20261203142000_social_stats.sql), on top of verified socials
 * (upgrade 6, js/socials-live.js). The numbers are the ones creators enter under "Social accounts", or ones a Creator Hub
 * admin checked; none come from a platform API. Every figure says where it comes from and how old it is.
 *   Profiles (#/in/<uuid>, and your own #/profile): a stats strip under the profile header: total reach, accounts,
 *     verified accounts, best engagement and the biggest platform (creator_social_stats).
 *   Find Creators (business accounts): a reach line on every creator card (one batched call per page), and a
 *     "Search by reach" panel: minimum followers, platform and verified-only, run on the server (creator_reach_search).
 * Platforms are named in text; no platform logos. Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.social_stats === false) return;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var P = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", x: "X", pinterest: "Pinterest", facebook: "Facebook" };
  var MINS = [[0, "Any reach"], [1000, "1K+"], [10000, "10K+"], [50000, "50K+"], [100000, "100K+"], [500000, "500K+"], [1000000, "1M+"]];
  var PAGE = 10;
  var S = { cache: {}, pending: {}, own: null, ownSig: null, reach: { min: 10000, platform: "", verified: false, page: 0, rows: null, total: 0, err: "", busy: false } };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e, kind) { return root.CH_errText ? root.CH_errText(e, kind) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function num(n) { n = Number(n); if (n >= 1e6) return (Math.round(n / 1e5) / 10) + "M"; if (n >= 1e5) return Math.round(n / 1e3) + "K"; if (n >= 1e3) return (Math.round(n / 100) / 10) + "K"; return String(n); }
  function day(d) { try { return new Date(d + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return d; } }
  function source(st) {
    if (!st.source) return "";
    var s = st.source === "admin_checked" ? "checked by Creator Hub" : st.source === "mixed" ? "partly checked by Creator Hub" : "self-reported";
    return '<span class="ccx-muted small" data-ss-source="' + esc(st.source) + '">(' + s + (st.as_of ? ", as of " + esc(day(st.as_of)) : "") + ")</span>";
  }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  /* one line, used on cards and in reach results */
  function line(st) {
    if (!st) return "";
    var bits = [];
    if (st.total_followers != null) bits.push('<b data-ss-reach>' + esc(num(st.total_followers)) + "</b> reach");
    bits.push(esc(plural(st.accounts || 0, "account")));
    if (st.verified) bits.push('<span data-ss-verified>' + esc(st.verified) + " verified</span>");
    if (st.best_engagement != null) bits.push('<span data-ss-eng>' + esc(Number(st.best_engagement)) + "% best engagement</span>");
    return '<span class="ss-line-bits">' + bits.join(" · ") + "</span> " + source(st);
  }
  function stripHtml(id, st) {
    var cells = [
      ["Reach", st.total_followers != null ? num(st.total_followers) : "Not shared", "reach"],
      ["Accounts", String(st.accounts || 0) + (st.with_numbers != null && st.with_numbers < st.accounts ? " (" + st.with_numbers + " with numbers)" : ""), "accounts"],
      ["Verified", st.verified ? st.verified + (st.verified_followers != null ? " · " + num(st.verified_followers) + " reach" : "") : "None yet", "verified"],
      ["Best engagement", st.best_engagement != null ? Number(st.best_engagement) + "%" : "Not shared", "eng"],
      ["Biggest on", st.top_platform ? (P[st.top_platform] || st.top_platform) : "—", "top"]];
    return '<div class="pf-card pf-sec ss-strip" data-ss-strip="' + esc(id) + '" aria-label="Social stats"><dl class="ss-cells">' +
      cells.map(function (c) { return '<div class="ss-cell"><dt>' + esc(c[0]) + '</dt><dd data-ss-cell="' + c[2] + '">' + esc(c[1]) + "</dd></div>"; }).join("") + "</dl>" +
      '<p class="small ccx-muted ss-note">' + (st.source ? source(st) + " " : "") + "Totals add up the accounts on this profile. Verified means Creator Hub checked the account belongs to the creator.</p></div>";
  }
  /* batched reads: ids not seen yet go out together */
  function want(ids) {
    var need = ids.filter(function (id) { return UUID.test(id) && !(id in S.cache) && !S.pending[id]; }).slice(0, 100);
    if (!need.length) return Promise.resolve();
    need.forEach(function (id) { S.pending[id] = true; });
    return rpc("creator_social_stats", { target_creators: need }).then(function (rows) {
      need.forEach(function (id) { S.cache[id] = null; delete S.pending[id]; });
      (Array.isArray(rows) ? rows : []).forEach(function (r) { if (r && r.creator_id) S.cache[r.creator_id] = r.stats || null; });
      soon();
    }, function () { need.forEach(function (id) { delete S.pending[id]; }); });
  }

  /* ---- profiles ---- */
  function mountStrip(anchor, id, st) {
    var old = document.querySelector('[data-ss-strip="' + id + '"]');
    if (old) old.remove();
    if (!st) return;
    anchor.insertAdjacentHTML("afterend", stripHtml(id, st));
  }
  function profiles(h) {
    var m = h.match(/^#\/in\/([0-9a-f-]{36})/i);
    if (m && UUID.test(m[1])) {
      var ready = document.querySelector('[data-pl-public="ready"]');
      if (!ready) return;
      if (!(m[1] in S.cache)) { want([m[1]]); return; }
      if (!document.querySelector('[data-ss-strip="' + m[1] + '"]') && S.cache[m[1]]) mountStrip(ready, m[1], S.cache[m[1]]);
    }
    if (/^#\/profile/.test(h) && root.ProfileLive && root.ProfileLive.enabled && root.ProfileLive.enabled()) {
      var hero = document.querySelector("#pfRoot .pf-creator .pf-hero"), sec = document.querySelector("[data-socials]");
      if (!hero) return;
      var me = root.CH_AUTH.user.id;
      // refresh when the creator changes their accounts (socials-live repaints its section)
      var sig = sec ? sec.textContent.replace(/\s+/g, " ") : "";
      if (sec && /Loading/.test(sig)) return;
      if (sig !== S.ownSig) { S.ownSig = sig; delete S.cache[me]; var o = document.querySelector('[data-ss-strip="' + me + '"]'); if (o) o.remove(); want([me]); return; }
      if (me in S.cache && !document.querySelector('[data-ss-strip="' + me + '"]') && S.cache[me]) mountStrip(hero, me, S.cache[me]);
    }
  }

  /* ---- Find Creators ---- */
  function cards() {
    var list = Array.prototype.slice.call(document.querySelectorAll("[data-cl-card]"));
    if (!list.length) return;
    want(list.map(function (c) { return c.getAttribute("data-cl-card"); }));
    list.forEach(function (c) {
      var id = c.getAttribute("data-cl-card");
      if (!(id in S.cache) || c.querySelector("[data-ss-c]")) return;
      var head = c.querySelector(".cl-head"); if (!head) return;
      head.insertAdjacentHTML("afterend", '<p class="small ss-line" data-ss-c="' + esc(id) + '">' + (S.cache[id] ? line(S.cache[id]) : '<span class="ccx-muted">No social accounts linked</span>') + "</p>");
    });
  }
  function reachHtml() {
    var R = S.reach;
    var h = '<section class="card ss-reach" data-ss-reach-panel aria-label="Search by reach"><h2>Search by reach</h2>' +
      '<p class="small muted">Follower counts are what creators enter, unless Creator Hub checked them. Only listed creators appear.</p>' +
      '<form class="cl-row cl-wrap" data-ss-form><label>Followers <select name="min">' + MINS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === R.min ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
      '<label>Platform <select name="platform"><option value="">Any platform</option>' + Object.keys(P).map(function (k) { return '<option value="' + k + '"' + (k === R.platform ? " selected" : "") + ">" + P[k] + "</option>"; }).join("") + "</select></label>" +
      '<label class="cl-check"><input type="checkbox" name="verified"' + (R.verified ? " checked" : "") + "> Verified accounts only</label>" +
      '<button class="btn small" type="submit"' + (R.busy ? " disabled" : "") + ">Search by reach</button></form>";
    if (R.err) h += '<p class="dr-err" role="alert" data-ss-error>' + esc(R.err) + "</p>";
    if (R.rows) {
      if (!R.rows.length) h += '<p class="small muted" data-ss-none>No listed creators have that reach yet.</p>';
      else {
        h += '<p class="small muted" data-ss-count>' + esc(plural(Number(R.total), "creator")) + "</p><ol class=\"ss-results\" data-ss-results start=\"" + (R.page * PAGE + 1) + '">' + R.rows.map(function (r) {
          return '<li data-ss-row="' + esc(r.creator_id) + '"><a href="#/in/' + esc(r.creator_id) + '">' + esc(r.name) + "</a>" + (r.headline ? ' <span class="small muted">' + esc(r.headline) + "</span>" : "") + '<br><span class="small">' + line(r.stats) + "</span></li>";
        }).join("") + "</ol>";
        if (R.total > PAGE) h += '<div class="toolbar cl-pager"><button class="btn small" type="button" data-ss-prev' + (R.page ? "" : " disabled") + '>Previous</button> <button class="btn small" type="button" data-ss-next' + ((R.page + 1) * PAGE < R.total ? "" : " disabled") + ">Next</button></div>";
      }
    }
    return h + "</section>";
  }
  function paintReach() { var p = document.querySelector("[data-ss-reach-panel]"); if (p) p.outerHTML = reachHtml(); }
  function runReach() {
    var R = S.reach; R.busy = true; R.err = ""; paintReach();
    rpc("creator_reach_search", { min_followers: R.min, verified_only: R.verified, platform_filter: R.platform || null, page_size: PAGE, page_offset: R.page * PAGE })
      .then(function (rows) { R.rows = Array.isArray(rows) ? rows : []; R.total = R.rows.length ? Number(R.rows[0].total_count) : 0; R.busy = false; paintReach(); },
        function (e) { R.busy = false; R.rows = null; R.err = errText(e, "read"); paintReach(); });
  }
  function reachPanel() {
    var slot = document.querySelector("[data-cl-resslot]");
    if (!slot || document.querySelector("[data-ss-reach-panel]")) return;
    slot.insertAdjacentHTML("beforebegin", reachHtml());
  }

  function scan() {
    if (!client()) return;
    var h = String(location.hash || "");
    profiles(h);
    cards();
    reachPanel();
  }
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.matches || !f.matches("[data-ss-form]")) return;
    e.preventDefault(); e.stopPropagation();
    S.reach.min = parseInt(f.elements.min.value, 10) || 0; S.reach.platform = f.elements.platform.value; S.reach.verified = !!f.elements.verified.checked; S.reach.page = 0;
    runReach();
  }, true);
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    if (t.closest("[data-ss-prev]")) { S.reach.page = Math.max(0, S.reach.page - 1); runReach(); }
    else if (t.closest("[data-ss-next]")) { S.reach.page += 1; runReach(); }
  });
  var timer = null;
  function soon() { if (timer) return; timer = setTimeout(function () { timer = null; scan(); }, 60); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("ch-auth-ready", soon);
  root.addEventListener("hashchange", soon);
  root.SocialStatsLive = { _state: S };
})(typeof window !== "undefined" ? window : this);
