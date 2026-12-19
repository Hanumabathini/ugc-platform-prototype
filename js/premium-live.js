/* Premium plans (HUB-14, 20261203143000_premium_plans.sql). Switch: CH_FEATURES.premium (OFF unless set to true, because
 * the migration is not live yet). Owner decision: 0% commission; Creator Hub earns from optional plans only, and the
 * core loop (briefs, applying, chat, Digital Handshakes, hiring) stays free. Nothing here takes money: paid sign-up is
 * "coming soon", there is no card field and no payment processor. Plans are granted by a Creator Hub admin for now.
 *   #/plans              "Pro plans" pricing: Free, Brand Pro, Brand Team, Creator Pro (placeholder prices from js/plans.js)
 *                        and the signed-in account's current plan (my_plan).
 *   Find Creators        Brand Pro: "Advanced search" (reach, niche, verified socials, past results; creator_advanced_search).
 *                        Free: a friendly prompt. R4's "Search by reach" panel (if present, #192) shows the same prompt.
 *   Business desk        Brand Pro: performance report (org_performance_report). Brand kit editing (R3 #191, if present)
 *                        shows a prompt on free workspaces; reading a kit stays free.
 *   Own profile          Creator Pro: profile stats (views, brand saves), custom portfolio link (#/p/<link>). Free: a prompt.
 *   Profiles and cards   "Pro" label for Creator Pro creators, always worded as a paid plan, never as quality or verification.
 *                        Opening a creator's profile records one view per day (counts only; viewers are never shown).
 * Signed out (the demo) only the pricing section is shown. */
(function (root) {
  "use strict";
  if (!(root.CH_FEATURES && root.CH_FEATURES.premium === true)) return;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var P = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", x: "X", pinterest: "Pinterest", facebook: "Facebook" };
  var BADGE_NOTE = "Creator Pro is a paid plan. It is not a quality or verification mark.";
  var S = { plan: null, planP: null, badges: {}, pendingBadges: {}, viewed: {}, adv: { q: "", niche: "", min: 0, platform: "", verified: false, deals: 0, pct: "", page: 0, rows: null, total: 0, err: "", busy: false },
    report: { months: 12, data: null, err: "", busy: false, org: null }, stats: { days: 30, data: null, err: "" }, link: { data: null, err: "", msg: "" }, slugDone: {} };
  var PAGE = 10;
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e, kind) { return root.CH_errText ? root.CH_errText(e, kind) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function num(n) { n = Number(n); if (n >= 1e6) return (Math.round(n / 1e5) / 10) + "M"; if (n >= 1e5) return Math.round(n / 1e3) + "K"; if (n >= 1e3) return (Math.round(n / 100) / 10) + "K"; return String(n); }
  function money(m, cur) { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur }).format(Number(m) / 100); } catch (e) { return cur + " " + (Number(m) / 100).toFixed(2); } }
  function day(d) { if (!d) return "—"; try { return new Date(String(d).slice(0, 10) + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return d; } }
  function tiers() { return (root.Plans && root.Plans.PREMIUM) || null; }
  function isCreator() { var A = root.CH_AUTH; return !!(A && A.user && A.user.user_metadata && A.user.user_metadata.role === "creator"); }

  /* ---- plan state ---- */
  function loadPlan(force) {
    if (!client()) return Promise.resolve(null);
    if (S.planP && !force) return S.planP;
    S.planP = rpc("my_plan").then(function (p) { S.plan = p && typeof p === "object" ? p : null; soon(); return S.plan; },
      function () { S.plan = { failed: true, workspaces: [] }; soon(); return S.plan; });
    return S.planP;
  }
  function wsList() { return (S.plan && S.plan.workspaces) || []; }
  function ws(orgId) { var l = wsList(); return l.filter(function (w) { return w.org_id === orgId; })[0] || null; }
  function orgHas(orgId, f) { var w = ws(orgId); return !!(w && (w.features || []).indexOf(f) >= 0); }
  function anyOrgHas(f) { return wsList().some(function (w) { return (w.features || []).indexOf(f) >= 0; }); }
  function meHas(f) { var c = S.plan && S.plan.creator; return !!(c && (c.features || []).indexOf(f) >= 0); }
  function deskOrg() { var w = document.querySelector("[data-website-prompt][data-org]"); return (w && w.getAttribute("data-org")) || ((wsList()[0] || {}).org_id) || null; }
  function prompt(kind, what, tier, extra) {
    return '<div class="pm-prompt" data-pm-prompt="' + esc(kind) + '"><p><span class="pm-tier">' + esc(tier) + "</span> " + esc(what) + "</p>" +
      (extra ? '<p class="small muted">' + extra + "</p>" : "") +
      '<p class="small"><a href="#/plans" data-pm-focus="' + (tier === "Creator Pro" ? "creator_pro" : "brand_pro") + '">See ' + esc(tier) + "</a> · paid sign-up is coming soon. Everything you use today stays free.</p></div>";
  }

  /* ---- pricing on #/plans ---- */
  function currentFor(id) {
    if (!S.plan || S.plan.failed) return false;
    if (id === "creator_pro") return !!(S.plan.creator && S.plan.creator.plan === "creator_pro");
    if (id === "free") return S.plan.account_type === "creator" ? !(S.plan.creator && S.plan.creator.plan !== "free") : !wsList().some(function (w) { return w.plan !== "free"; });
    return wsList().some(function (w) { return w.plan === id; });
  }
  function cardHtml(t) {
    var cur = currentFor(t.id);
    var who = t.audience === "brand" ? "For brands" : t.audience === "creator" ? "For creators" : "Brands and creators";
    return '<article class="card plan pm-card" data-pm-tier="' + esc(t.id) + '" id="pm-' + esc(t.id) + '"><p class="pm-who">' + who + "</p><h3>" + esc(t.name) + "</h3>" +
      '<p class="price"><span data-pm-price>' + esc(t.price) + "</span>" + (t.per ? ' <span class="small muted">' + esc(t.per) + "</span>" : "") +
      (t.id !== "free" ? ' <span class="pm-placeholder" data-pm-placeholder title="Example price. Pricing is not decided yet.">Example price</span>' : "") + "</p>" +
      "<p>" + esc(t.blurb) + "</p><ul>" + t.features.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
      (cur ? '<p><span class="tag" data-pm-current>Your plan</span></p>' : "") +
      (t.id === "free" ? '<p class="small muted">Always free. No card needed.</p>'
        : (cur ? "" : '<p><button class="btn" type="button" disabled aria-disabled="true" data-pm-soon="' + esc(t.id) + '">' + esc(t.name) + " \u2014 coming soon</button></p>") +
          '<p class="small muted">Paid sign-up isn\u2019t open yet. No card is taken and nothing is charged.</p>') + "</article>";
  }
  function pricingHtml() {
    var T = tiers(); if (!T) return "";
    var wsNote = "";
    if (S.plan && !S.plan.failed && wsList().length) wsNote = '<p class="small" data-pm-ws>' + "Your workspaces: " + wsList().map(function (w) { return esc(w.name) + " <b>" + esc(w.plan === "free" ? "Free" : (T[w.plan] || {}).name || w.plan) + "</b>"; }).join(" · ") + "</p>";
    return '<section class="section pm-pricing" data-premium-pricing aria-labelledby="pmPricingH"><div class="section-head"><h2 id="pmPricingH">Pro plans</h2>' +
      "<p>0% commission, always. Posting briefs, applying, chat and hiring are free on every plan; Pro plans add extras. Prices below are examples while pricing is decided.</p></div>" +
      wsNote + '<div class="plan-grid pm-grid">' + [T.free, T.brand_pro, T.brand_team, T.creator_pro].map(cardHtml).join("") + "</div></section>";
  }
  function mountPricing() {
    if (!/^#\/plans/.test(location.hash || "")) return;
    var view = document.querySelector("#view") || document.body;
    var hero = view.querySelector(".plans-hero") || view.querySelector(".view-head");
    if (!hero) return;
    var old = document.querySelector("[data-premium-pricing]"), html = pricingHtml();
    if (old && old.getAttribute("data-pm-sig") === sig()) return;
    if (old) old.remove();
    hero.insertAdjacentHTML("afterend", html);
    var sec = document.querySelector("[data-premium-pricing]"); if (sec) sec.setAttribute("data-pm-sig", sig());
    var f = null; try { f = root.sessionStorage.getItem("ch.pm.focus"); root.sessionStorage.removeItem("ch.pm.focus"); } catch (e) {}
    var el = f && document.getElementById("pm-" + f); if (el && el.scrollIntoView) el.scrollIntoView({ block: "start" });
  }
  function sig() { return S.plan ? JSON.stringify([S.plan.creator && S.plan.creator.plan, wsList().map(function (w) { return w.plan; })]) : "none"; }

  /* ---- Find Creators: advanced search (Brand Pro) ---- */
  function advForm() {
    var A = S.adv, mins = [[0, "Any reach"], [1000, "1K+"], [10000, "10K+"], [100000, "100K+"], [1000000, "1M+"]];
    return '<form class="pm-adv-form" data-pm-adv-form><div class="pm-fields">' +
      '<label>Search <input name="q" maxlength="80" value="' + esc(A.q) + '" placeholder="Name, skill or niche"></label>' +
      '<label>Niche <input name="niche" maxlength="60" value="' + esc(A.niche) + '" placeholder="e.g. Skincare"></label>' +
      '<label>Reach <select name="min">' + mins.map(function (m) { return '<option value="' + m[0] + '"' + (m[0] === A.min ? " selected" : "") + ">" + m[1] + "</option>"; }).join("") + "</select></label>" +
      '<label>Platform <select name="platform"><option value="">Any platform</option>' + Object.keys(P).map(function (k) { return '<option value="' + k + '"' + (k === A.platform ? " selected" : "") + ">" + P[k] + "</option>"; }).join("") + "</select></label>" +
      '<label>Completed deals <select name="deals">' + [0, 1, 3, 5, 10].map(function (n) { return '<option value="' + n + '"' + (n === A.deals ? " selected" : "") + ">" + (n ? n + "+" : "Any") + "</option>"; }).join("") + "</select></label>" +
      '<label>On time <select name="pct"><option value="">Any</option>' + [50, 80, 90, 100].map(function (n) { return '<option value="' + n + '"' + (String(n) === String(A.pct) ? " selected" : "") + ">" + n + "%+</option>"; }).join("") + "</select></label>" +
      '<label class="cl-check"><input type="checkbox" name="verified"' + (A.verified ? " checked" : "") + "> Verified socials only</label></div>" +
      '<button class="btn small" type="submit"' + (A.busy ? " disabled" : "") + ">Search</button></form>";
  }
  function advResults() {
    var A = S.adv, h = "";
    if (A.err) h += '<p class="dr-err" role="alert" data-pm-adv-error>' + esc(A.err) + "</p>";
    if (!A.rows) return h;
    if (!A.rows.length) return h + '<p class="small muted" data-pm-adv-none>No listed creators match. Try fewer filters.</p>';
    h += '<p class="small muted" data-pm-adv-count>' + A.total + " creator" + (A.total === 1 ? "" : "s") + '</p><ol class="pm-results" data-pm-adv-results start="' + (A.page * PAGE + 1) + '">' + A.rows.map(function (r) {
      var bits = [num(r.reach) + " reach"];
      if (r.verified_accounts) bits.push(r.verified_accounts + " verified");
      bits.push(r.completed_deals + " completed deal" + (r.completed_deals === 1 ? "" : "s"));
      if (r.on_time_pct != null) bits.push(r.on_time_pct + "% on time");
      return '<li data-pm-adv-row="' + esc(r.creator_id) + '"><a href="#/in/' + esc(r.creator_id) + '">' + esc(r.name) + "</a>" + (r.headline ? ' <span class="small muted">' + esc(r.headline) + "</span>" : "") +
        '<br><span class="small">' + esc(bits.join(" · ")) + "</span></li>";
    }).join("") + "</ol>";
    if (A.total > PAGE) h += '<div class="toolbar cl-pager"><button class="btn small" type="button" data-pm-adv-prev' + (A.page ? "" : " disabled") + '>Previous</button> <button class="btn small" type="button" data-pm-adv-next' + ((A.page + 1) * PAGE < A.total ? "" : " disabled") + ">Next</button></div>";
    return h;
  }
  function advHtml() {
    var pro = anyOrgHas("advanced_search");
    return '<section class="card pm-adv" data-pm-adv="' + (pro ? "pro" : "free") + '" aria-labelledby="pmAdvH"><h2 id="pmAdvH">Advanced search</h2>' +
      (pro ? '<p class="small muted">Reach counts what creators enter unless Creator Hub checked it. Past results come from deals on Creator Hub.</p>' + advForm() + '<div data-pm-adv-out>' + advResults() + "</div>"
        : prompt("advanced_search", "Filter creators by reach, niche, verified socials and past results.", "Brand Pro", "The search above stays free.")) + "</section>";
  }
  function paintAdv() { var p = document.querySelector("[data-pm-adv]"); if (p) p.outerHTML = advHtml(); }
  function runAdv() {
    var A = S.adv; A.busy = true; A.err = ""; paintAdv();
    rpc("creator_advanced_search", { search_text: A.q || null, niche_filter: A.niche || null, min_followers: A.min, platform_filter: A.platform || null,
      verified_only: A.verified, min_completed_deals: A.deals, min_on_time_pct: A.pct === "" ? null : Number(A.pct), page_size: PAGE, page_offset: A.page * PAGE })
      .then(function (rows) { A.rows = Array.isArray(rows) ? rows : []; A.total = A.rows.length ? Number(A.rows[0].total_count) : 0; A.busy = false; paintAdv(); },
        function (e) { A.busy = false; A.rows = null; A.err = errText(e, "read"); paintAdv(); });
  }
  function mountAdv() {
    var slot = document.querySelector("[data-cl-resslot]");
    if (!slot || isCreator() || !S.plan) return;
    var cur = document.querySelector("[data-pm-adv]"), want = anyOrgHas("advanced_search") ? "pro" : "free";
    if (cur && cur.getAttribute("data-pm-adv") === want) return;
    if (cur) cur.remove();
    slot.insertAdjacentHTML("beforebegin", advHtml());
  }
  // R4 (#192) "Search by reach": the server refuses it without Brand Pro, so show the prompt instead of a form
  function gateReach() {
    var p = document.querySelector("[data-ss-reach-panel]");
    if (!p || !S.plan || anyOrgHas("advanced_search") || p.hasAttribute("data-pm-gated")) return;
    var f = p.querySelector("[data-ss-form]"); if (f) f.hidden = true;
    p.setAttribute("data-pm-gated", "");
    p.insertAdjacentHTML("beforeend", prompt("reach", "Search by reach is an advanced filter.", "Brand Pro"));
  }

  /* ---- business desk: brand kit gate (R3 #191) and performance report ---- */
  function gateBrandKit() {
    var own = document.querySelector("[data-bk-own]"); if (!own || !S.plan) return;
    var org = deskOrg(); if (!org || orgHas(org, "brand_kit")) return;
    Array.prototype.forEach.call(own.querySelectorAll("[data-bk-edit]"), function (b) { b.hidden = true; });
    if (!own.querySelector('[data-pm-prompt="brand_kit"]'))
      own.insertAdjacentHTML("beforeend", prompt("brand_kit", "Edit your brand kit (logo, colours, tone, do\u2019s and don\u2019ts) on your briefs.", "Brand Pro", "Creators can still read a kit you already saved."));
  }
  function reportTable(rep) {
    if (!rep.deals || !rep.deals.length) return '<p class="small muted" data-pm-rep-empty>No signed deals in this period yet. Results appear once a deal is signed.</p>';
    var t = rep.totals || {};
    var h = '<p class="small" data-pm-rep-totals>' + esc(t.deals) + " deal" + (t.deals === 1 ? "" : "s") + " with " + esc(t.creators) + " creator" + (t.creators === 1 ? "" : "s") +
      " · " + esc(t.delivered) + " delivered · " + esc(t.on_time) + " on time" + ((t.spend || []).length ? " · agreed " + t.spend.map(function (x) { return esc(money(x.amount_minor, x.currency)); }).join(" + ") : "") + "</p>";
    h += '<h3>By creator</h3><div class="cl-table-wrap"><table class="nl-table pm-table" data-pm-rep-creators><thead><tr><th scope="col">Creator</th><th scope="col">Deals</th><th scope="col">Delivered</th><th scope="col">On time</th><th scope="col">Avg rounds</th><th scope="col">Your rating</th><th scope="col">Agreed</th></tr></thead><tbody>' +
      rep.creators.map(function (c) {
        return '<tr data-pm-rep-c="' + esc(c.creator_id) + '"><th scope="row"><a href="#/in/' + esc(c.creator_id) + '">' + esc(c.name) + "</a></th><td>" + esc(c.deals) + "</td><td>" + esc(c.delivered) + "</td><td>" + (c.on_time_pct != null ? esc(c.on_time_pct) + "%" : "—") +
          "</td><td>" + (c.avg_rounds != null ? esc(c.avg_rounds) : "—") + "</td><td>" + (c.avg_rating != null ? esc(c.avg_rating) + " / 5" : "—") + "</td><td>" + (c.spend || []).map(function (x) { return esc(money(x.amount_minor, x.currency)); }).join(" + ") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    h += '<h3>By deal</h3><div class="cl-table-wrap"><table class="nl-table pm-table" data-pm-rep-deals><thead><tr><th scope="col">Deal</th><th scope="col">Creator</th><th scope="col">Agreed</th><th scope="col">Due</th><th scope="col">First delivery</th><th scope="col">Rounds</th><th scope="col">Approved</th><th scope="col">Rating</th></tr></thead><tbody>' +
      rep.deals.map(function (d) {
        return '<tr data-pm-rep-d="' + esc(d.brief_id) + '"><th scope="row"><a href="#/deal-room/live/' + esc(d.brief_id) + "/" + esc(d.creator_id) + '">' + esc(d.title || "Deal") + "</a></th><td>" + esc(d.creator_name) + "</td><td>" + esc(money(d.amount_minor, d.currency)) +
          "</td><td>" + esc(day(d.agreed_deadline)) + "</td><td>" + (d.first_submitted ? esc(day(d.first_submitted)) + (d.on_time === true ? " (on time)" : d.on_time === false ? " (late)" : "") : "—") +
          "</td><td>" + esc(d.rounds) + "</td><td>" + (d.approved_at ? esc(day(d.approved_at)) : "—") + "</td><td>" + (d.rating != null ? esc(d.rating) + " / 5" : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    return h;
  }
  function reportHtml(org) {
    var pro = orgHas(org, "performance_reports"), R = S.report;
    var h = '<section class="dr-card pm-report" data-pm-report="' + (pro ? "pro" : "free") + '" aria-labelledby="pmRepH"><header class="dr-sec"><h2 id="pmRepH">Performance report</h2><p>Results per creator and per deal, from what your deals already record.</p></header>';
    if (!pro) return h + prompt("performance_reports", "See per-creator and per-deal results: delivery, on-time rate, revision rounds, ratings and agreed amounts.", "Brand Pro") + "</section>";
    h += '<form class="pm-rep-form" data-pm-rep-form><label>Period <select name="months">' + [3, 6, 12, 24].map(function (m) { return '<option value="' + m + '"' + (m === R.months ? " selected" : "") + ">Last " + m + " months</option>"; }).join("") + '</select></label> <button class="btn small" type="submit">Show</button></form>';
    if (R.err) h += '<p class="dr-err" role="alert" data-pm-rep-error>' + esc(R.err) + "</p>";
    else if (R.busy || !R.data) h += '<p class="small muted">Loading…</p>';
    else h += reportTable(R.data);
    return h + "</section>";
  }
  function loadReport(org) {
    var R = S.report; R.org = org; R.busy = true; R.err = "";
    rpc("org_performance_report", { target_org: org, months: R.months }).then(function (d) { R.data = d && typeof d === "object" ? d : { deals: [], creators: [] }; R.busy = false; paintReport(); },
      function (e) { R.busy = false; R.err = errText(e, "read"); paintReport(); });
  }
  function paintReport() { var p = document.querySelector("[data-pm-report]"); var org = deskOrg(); if (p && org) p.outerHTML = reportHtml(org); }
  function mountReport() {
    if (!/^#\/deal-room\/live\/?$/.test(location.hash || "") || isCreator() || !S.plan) return;
    var h2 = document.getElementById("lvBriefs"), org = deskOrg(); if (!h2 || !org) return;
    var sec = h2.closest("section"); if (!sec) return;
    var cur = document.querySelector("[data-pm-report]"), want = orgHas(org, "performance_reports") ? "pro" : "free";
    if (cur && cur.getAttribute("data-pm-report") === want && S.report.org === org) return;
    if (cur) cur.remove();
    if (want === "pro" && S.report.org !== org) { S.report.data = null; loadReport(org); }
    sec.insertAdjacentHTML("beforebegin", reportHtml(org));
  }

  /* ---- creators: own Pro card ---- */
  function creatorCardHtml() {
    var pro = meHas("profile_stats") || meHas("portfolio_link");
    var h = '<section class="pf-card pf-sec pm-creator" data-pm-creator="' + (pro ? "pro" : "free") + '" aria-labelledby="pmCrH"><h2 id="pmCrH">Creator Pro</h2>';
    if (!pro) return h + prompt("creator_pro", "A custom portfolio link, profile stats (profile views and brand saves) and a Pro label.", "Creator Pro", "Applying stays free and Pro never changes where your applications appear.") + "</section>";
    var st = S.stats.data, L = S.link.data || {};
    h += '<p class="small muted">Your profile shows a \u201cPro\u201d label. It tells brands you are on a paid plan; it is not a quality or verification mark.</p>';
    h += '<h3>Profile stats</h3><form class="pm-inline" data-pm-stats-form><label>Period <select name="days">' + [7, 30, 90, 365].map(function (d) { return '<option value="' + d + '"' + (d === S.stats.days ? " selected" : "") + ">Last " + d + " days</option>"; }).join("") + "</select></label></form>";
    if (S.stats.err) h += '<p class="dr-err" role="alert" data-pm-stats-error>' + esc(S.stats.err) + "</p>";
    else if (!st) h += '<p class="small muted">Loading…</p>';
    else h += '<dl class="ss-cells pm-stats" data-pm-stats><div class="ss-cell"><dt>Profile views</dt><dd data-pm-stat="views">' + esc(st.views) + '</dd></div><div class="ss-cell"><dt>People who viewed</dt><dd data-pm-stat="viewers">' + esc(st.viewers) +
      '</dd></div><div class="ss-cell"><dt>Of them, brands</dt><dd data-pm-stat="business_viewers">' + esc(st.business_viewers) + '</dd></div><div class="ss-cell"><dt>Brands that saved you</dt><dd data-pm-stat="brand_saves">' + esc(st.brand_saves) + "</dd></div></dl>" +
      '<p class="small muted">One view per person per day; your own visits are not counted. Viewers are never named.</p>';
    h += '<h3>Portfolio link</h3><form class="pm-inline" data-pm-link-form><label for="pmSlug">Your link</label> <span class="small muted">' + esc(linkBase()) + '</span><input id="pmSlug" name="slug" maxlength="30" autocomplete="off" value="' + esc(L.slug || "") + '" placeholder="your-name"> <button class="btn small" type="submit">Save link</button></form>' +
      (L.slug ? '<p class="small" data-pm-link-current>Share: <a href="#/p/' + esc(L.slug) + '">' + esc(linkBase() + L.slug) + "</a> (people sign in to see profiles)</p>" : "") +
      '<p class="small" role="status" data-pm-link-msg>' + esc(S.link.msg) + '</p><p class="dr-err" role="alert" data-pm-link-error>' + esc(S.link.err) + "</p>";
    return h + "</section>";
  }
  function linkBase() { return String(location.href).split("#")[0] + "#/p/"; }
  function paintCreator() { var p = document.querySelector("[data-pm-creator]"); if (p) p.outerHTML = creatorCardHtml(); }
  function loadCreatorPro() {
    rpc("my_profile_stats", { days: S.stats.days }).then(function (d) { S.stats.data = d; S.stats.err = ""; paintCreator(); }, function (e) { S.stats.err = errText(e, "read"); paintCreator(); });
    rpc("my_portfolio_link").then(function (d) { S.link.data = d || {}; paintCreator(); }, function (e) { S.link.err = errText(e, "read"); paintCreator(); });
  }
  function mountCreator() {
    if (!/^#\/profile/.test(location.hash || "") || !isCreator() || !S.plan) return;
    var hero = document.querySelector("#pfRoot .pf-creator .pf-hero"); if (!hero) return;
    var cur = document.querySelector("[data-pm-creator]"), want = meHas("profile_stats") ? "pro" : "free";
    if (cur && cur.getAttribute("data-pm-creator") === want) return;
    if (cur) cur.remove();
    hero.insertAdjacentHTML("afterend", creatorCardHtml());
    if (want === "pro" && !S.stats.data) loadCreatorPro();
  }

  /* ---- Pro label, profile views, portfolio links ---- */
  function badgeHtml() {
    return '<span class="pm-badge" data-pm-badge title="' + esc(BADGE_NOTE) + '">Pro<span class="pm-badge-note"> \u00b7 paid plan</span><span class="sr-only">. ' + esc(BADGE_NOTE) + "</span></span>";
  }
  function wantBadges(ids) {
    var need = ids.filter(function (id) { return UUID.test(id) && !(id in S.badges) && !S.pendingBadges[id]; }).slice(0, 100);
    if (!need.length) return;
    need.forEach(function (id) { S.pendingBadges[id] = true; });
    rpc("plan_badges", { target_creators: need }).then(function (rows) {
      need.forEach(function (id) { S.badges[id] = false; delete S.pendingBadges[id]; });
      (Array.isArray(rows) ? rows : []).forEach(function (r) { if (r && r.creator_id) S.badges[r.creator_id] = true; });
      soon();
    }, function () { need.forEach(function (id) { delete S.pendingBadges[id]; S.badges[id] = false; }); });
  }
  function badges() {
    var cards = Array.prototype.slice.call(document.querySelectorAll("[data-cl-card]")), ids = cards.map(function (c) { return c.getAttribute("data-cl-card"); });
    var m = String(location.hash || "").match(/^#\/in\/([0-9a-f-]{36})/i), ready = m && document.querySelector('[data-pl-public="ready"]');
    if (ready) ids.push(m[1]);
    if (!ids.length) return;
    wantBadges(ids);
    cards.forEach(function (c) {
      var id = c.getAttribute("data-cl-card"), name = c.querySelector(".cl-name");
      if (S.badges[id] && name && !c.querySelector("[data-pm-badge]")) name.insertAdjacentHTML("beforeend", " " + badgeHtml());
    });
    if (ready && S.badges[m[1]] && !ready.querySelector("[data-pm-badge]")) {
      var h = ready.querySelector("h1, h2"); if (h) h.insertAdjacentHTML("beforeend", " " + badgeHtml());
    }
  }
  function views() {
    var m = String(location.hash || "").match(/^#\/in\/([0-9a-f-]{36})/i);
    if (!m || S.viewed[m[1]] || !document.querySelector('[data-pl-public="ready"]')) return;
    if (root.CH_AUTH.user.id === m[1]) return;
    S.viewed[m[1]] = true;
    rpc("record_profile_view", { target: m[1] }).catch(function () {});
  }
  function slugRoute() {
    var m = String(location.hash || "").match(/^#\/p\/([a-z0-9-]{3,30})\/?$/i);
    if (!m || S.slugDone[m[1]]) return;
    S.slugDone[m[1]] = true;
    rpc("resolve_portfolio_link", { link_slug: m[1] }).then(function (id) {
      if (id && UUID.test(id)) { location.replace("#/in/" + id); return; }
      var v = document.querySelector("#view");
      if (v) v.insertAdjacentHTML("afterbegin", '<div class="card pm-nolink" data-pm-nolink role="status"><b>This portfolio link isn\u2019t active.</b> The creator may have changed it. <a href="#/creators">Find creators</a></div>');
    }, function (e) { var v = document.querySelector("#view"); if (v) v.insertAdjacentHTML("afterbegin", '<div class="card pm-nolink" data-pm-nolink role="alert">' + esc(errText(e, "read")) + "</div>"); });
  }

  function scan() {
    mountPricing();
    if (!client()) return;
    if (!S.plan) { loadPlan(); return; }
    slugRoute();
    mountAdv(); gateReach();
    gateBrandKit(); mountReport();
    mountCreator();
    badges(); views();
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var f = t.closest("[data-pm-focus]"); if (f) { try { root.sessionStorage.setItem("ch.pm.focus", f.getAttribute("data-pm-focus")); } catch (x) {} }
    if (t.closest("[data-pm-adv-prev]")) { S.adv.page = Math.max(0, S.adv.page - 1); runAdv(); }
    else if (t.closest("[data-pm-adv-next]")) { S.adv.page += 1; runAdv(); }
  });
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("[data-pm-stats-form]")) { S.stats.days = parseInt(t.value, 10) || 30; S.stats.data = null; paintCreator(); loadCreatorPro(); }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f || !f.matches) return;
    if (f.matches("[data-pm-adv-form]")) {
      e.preventDefault(); e.stopPropagation();
      var A = S.adv, el = f.elements;
      A.q = el.q.value.trim(); A.niche = el.niche.value.trim(); A.min = parseInt(el.min.value, 10) || 0; A.platform = el.platform.value;
      A.deals = parseInt(el.deals.value, 10) || 0; A.pct = el.pct.value; A.verified = !!el.verified.checked; A.page = 0;
      runAdv();
    } else if (f.matches("[data-pm-rep-form]")) {
      e.preventDefault(); e.stopPropagation();
      S.report.months = parseInt(f.elements.months.value, 10) || 12; S.report.data = null; paintReport(); loadReport(deskOrg());
    } else if (f.matches("[data-pm-link-form]")) {
      e.preventDefault(); e.stopPropagation();
      var v = f.elements.slug.value.trim().toLowerCase();
      if (v && (!/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(v) || /--/.test(v))) { S.link.err = "Use 3 to 30 letters, numbers or single dashes."; S.link.msg = ""; paintCreator(); return; }
      S.link.err = ""; S.link.msg = "Saving…"; paintCreator();
      rpc("set_portfolio_link", { new_slug: v }).then(function (s) { S.link.data = { pro: true, slug: s }; S.link.msg = s ? "Saved." : "Link removed."; paintCreator(); },
        function (x) { S.link.msg = ""; S.link.err = errText(x); paintCreator(); });
    }
  }, true);
  var timer = null;
  function soon() { if (timer) return; timer = setTimeout(function () { timer = null; scan(); }, 60); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("ch-auth-ready", function () { loadPlan(true); soon(); });
  root.addEventListener("hashchange", function () { if (/^#\/plans/.test(location.hash || "")) loadPlan(true); soon(); });
  soon();
  root.CH_PREMIUM = { _state: S, refresh: function () { return loadPlan(true); }, hasWorkspaceFeature: orgHas, hasCreatorFeature: meHas };
})(typeof window !== "undefined" ? window : this);
