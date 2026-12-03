/* Find Deals: open briefs from the shared marketplace store (js/market.js).

   Every card shows Budget, Deliverables, Deadline and Paid usage in that order.

   Desktop: list and brief side by side. Phones: tapping a card opens its brief as its own
   view (#/campaigns/<id>) with Apply always visible; Back returns to the same scroll position.

   Scope: the search and filters here cover open briefs ONLY. Feed search is the shell's
   job; nothing on this surface reads or writes feed results.

   Applying to a brief is free for creators — and plan-gated: Free allows
   5 applications a day (strategy §3f spam rule), Creator Pro is unlimited.
   Saved searches and alerts are a Creator Pro feature: Free sees the lock
   with the upgrade path to Plans, never a dead end. See js/plans.js.

   Role switching lives in Settings only: this surface never flips the role
   itself. A business viewer who wants to apply is pointed at Settings. */

(function (root) {

  "use strict";

  var M = root.Market, S = root.CCStore;

  if (!M || !S) return;

  var ui = { q: "", niche: "", band: "", usage: "", sort: "budget", sel: "", explicitSel: false, listScroll: 0, applyOpen: false, msg: "", savedMsg: "" };

  /* A search query is never an email address: if a password manager ever
     autofills the signed-in user's email into a search box, that text must
     not be restored from session storage or persisted back into it. */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  try { var saved = JSON.parse(root.sessionStorage.getItem("creatorhub.findDeals.filters") || "{}"); ["q", "niche", "band", "usage", "sort"].forEach(function (k) { if (typeof saved[k] === "string" && !(k === "q" && EMAIL_RE.test(saved[k].trim()))) ui[k] = saved[k]; }); } catch (e) {}

  function keepFilters() { try { root.sessionStorage.setItem("creatorhub.findDeals.filters", JSON.stringify({ q: EMAIL_RE.test(String(ui.q || "").trim()) ? "" : ui.q, niche: ui.niche, band: ui.band, usage: ui.usage, sort: ui.sort })); } catch (e) {} syncUrl(); }

  /* The URL reflects the board state, so filters are deep-linkable and
     back/forward restores them: #/campaigns?niche=Travel&band=600, with the
     selected brief as #/campaigns/<id>?niche=Travel. replaceState only —
     no history entry per keystroke, no hashchange loop. */
  function filterQuery() {
    var p = [];
    if (ui.q) p.push("q=" + encodeURIComponent(ui.q));
    if (ui.niche) p.push("niche=" + encodeURIComponent(ui.niche));
    if (ui.band) p.push("band=" + encodeURIComponent(ui.band));
    if (ui.usage) p.push("usage=" + encodeURIComponent(ui.usage));
    if (ui.sort && ui.sort !== "budget") p.push("sort=" + encodeURIComponent(ui.sort));
    return p.length ? "?" + p.join("&") : "";
  }

  function syncUrl() {
    try {
      /* Only an explicitly opened brief goes in the URL. The desktop
         auto-select (first brief in the side panel) is view state, not
         navigation: writing it would turn every bare #/campaigns visit
         into #/campaigns/<id>, and the next route() would render the
         detail branch instead of the board. */
      var base = "#/campaigns" + (ui.explicitSel && ui.sel && M.brief(ui.sel) ? "/" + ui.sel : "");
      history.replaceState(null, "", base + filterQuery());
    } catch (e) {}
  }

  /* Apply a query string from the URL (deep link or back/forward). Only
     known values are accepted; anything else is ignored, never rendered. */
  function applyQuery(query) {
    if (!query) return;
    try {
      var params = new URLSearchParams(query);
      var q = params.get("q"); if (q !== null && !EMAIL_RE.test(q.trim())) ui.q = q;
      var niche = params.get("niche"); if (niche && M.NICHES.indexOf(niche) > -1) ui.niche = niche;
      var band = params.get("band"); if (band && M.BANDS.some(function (x) { return x.id === band; })) ui.band = band;
      var usage = params.get("usage"); if (usage === "paid" || usage === "organic") ui.usage = usage;
      var sort = params.get("sort"); if (sort === "budget" || sort === "deadline" || sort === "newest") ui.sort = sort;
      keepFilters();
    } catch (e) {}
  }

  function h(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function narrow() { return root.matchMedia ? root.matchMedia("(max-width: 760px)").matches : root.innerWidth <= 760; }

  function isCreator() { return typeof role !== "undefined" && role === "creator"; }

  function page() { return typeof currentPage !== "undefined" ? currentPage : ""; }

  function el(id) { return document.getElementById(id); }

  function initial(s) { return h(String(s || "?").trim().charAt(0).toUpperCase()); }

  /* Pluralisation and relative dates come from the store, with a local fallback
     so this file still reads sensibly if it ever loads before market.js. */
  function pc(n, one, many) { return M.countLabel ? M.countLabel(n, one, many) : n + " " + (n === 1 ? one : (many || one + "s")); }

  function rel(iso) { return M.relativeDate ? M.relativeDate(iso) : (iso || ""); }

  /* This account's own brief: one it posted, or a labelled sample brief.
     Another account's brief is public on the board, but never "yours" here. */
  function isMine(b) {
    var uid = M.currentUserId ? M.currentUserId() : "";
    return !!b.businessLocal && (b.sample || b.ownerUid === uid);
  }

  /* The four terms, always in this order. */
  function terms(b, big) {
    var rows = [
      ["Budget per video", M.budgetLabel(b).replace(" per video", ""), "Up to " + M.totalLabel(b).split("–").pop() + " for " + pc(b.count, "video")],
      ["Deliverables", pc(b.count, "video"), b.deliverables],
      ["Deadline", M.deadlineLabel(b).replace(/ \(.*/, ""), (function () { var d = S.daysUntil(b.deadline); return d == null ? "" : d < 0 ? "Past due" : pc(d, "day") + " left"; })()],
      ["Paid usage", b.usagePaid ? pc(b.usageMonths, "month") : "None", b.usagePaid ? "Paid ads" + (b.channels ? " on " + b.channels : "") : "Organic posting only"]
    ];
    return '<dl class="fd-terms' + (big ? " big" : "") + '">' + rows.map(function (r) {
      return '<div><dt>' + r[0] + '</dt><dd>' + h(r[1]) + (big && r[2] ? '<span>' + h(r[2]) + "</span>" : "") + "</dd></div>";
    }).join("") + "</dl>";
  }

  function filters() {
    var opt = function (v, l, cur) { return '<option value="' + h(v) + '"' + (v === cur ? " selected" : "") + ">" + h(l) + "</option>"; };
    /* Niche list is the store's full list, so every niche shown on a card is
       filterable: skincare, beauty, home, lifestyle, tech, gadgets, food,
       fitness, fashion, travel, finance, gaming and parenting. Budget bands run
       to $1,199 per video, covering creators charging up to $1,100. */
    return '<div class="fd-filters" role="search" aria-label="Filter open briefs">' +
      '<label class="fd-f fd-q"><span>Search</span><input id="fdQ" type="search" name="q" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Brand, title or niche" value="' + h(ui.q) + '"></label>' +
      '<label class="fd-f"><span>Niche</span><select id="fdNiche">' + opt("", "All niches", ui.niche) + M.NICHES.map(function (n) { return opt(n, n, ui.niche); }).join("") + "</select></label>" +
      '<label class="fd-f"><span>Budget per video</span><select id="fdBand">' + opt("", "Any budget", ui.band) + M.BANDS.map(function (b) { return opt(b.id, b.label.replace(" per video", ""), ui.band); }).join("") + "</select></label>" +
      '<label class="fd-f"><span>Usage</span><select id="fdUsage">' + opt("", "Any usage", ui.usage) + opt("paid", "Includes paid ads", ui.usage) + opt("organic", "Organic only", ui.usage) + "</select></label>" +
      '<label class="fd-f"><span>Sort</span><select id="fdSort">' + opt("budget", "Highest budget", ui.sort) + opt("deadline", "Soonest deadline", ui.sort) + opt("newest", "Newest", ui.sort) + "</select></label>" +
      "</div>";
  }

  function card(b) {
    var mine = M.myApplication(b.id), n = M.applicantCount(b);
    return '<article class="fd-card' + (b.id === ui.sel ? " selected" : "") + '" data-brief="' + h(b.id) + '">' +
      '<div class="fd-card-top"><span class="fd-logo" aria-hidden="true">' + initial(b.brand) + "</span>" +
      '<span class="fd-brand">' + h(b.brand) + "</span>" +
      '<span class="fd-niche">' + h(b.niche) + "</span></div>" +
      '<h3 class="fd-title"><a href="#/campaigns/' + h(b.id) + '" data-open="' + h(b.id) + '">' + h(b.title) + "</a></h3>" +
      terms(b, false) +
      '<div class="fd-card-foot"><span>' + pc(n, "applicant") + (isMine(b) ? ", your brief" : b.sample ? ", sample brief" : "") + "</span>" +
      (mine ? '<span class="fd-applied">Applied</span>' : "") + "</div></article>";
  }

  function applyBox(b) {
    var mine = M.myApplication(b.id);
    if (!isCreator()) {
      if (isMine(b)) {
        var n = M.applications(b.id).length;
        return '<div class="fd-apply"><p class="fd-apply-h">Your brief</p><p>' + n + (n === 1 ? " person has" : " people have") + ' applied. Review them, compare up to three side by side and send an offer from the hiring desk.</p><a class="btn" href="#/brief">Review applicants</a></div>';
      }
      /* Role switching lives in Settings only (Dec 3 02:52): this surface never
         flips the role itself, it only points at Settings. */
      return '<div class="fd-apply"><p class="fd-apply-h">Viewing as a business</p><p>Creators apply to this brief from their own workspace. To apply as a creator, switch roles in Settings.</p></div>';
    }
    if (mine) {
      var d = mine.dealId && S.state.deals.filter(function (x) { return x.id === mine.dealId; })[0];
      var st = d ? S.status(d).label : "Sent";
      var appliedWhen = rel(mine.createdOn);
      var appliedDate = new Date(mine.createdOn + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return '<div class="fd-apply done" id="fdApply"><p class="fd-apply-h">You applied ' + h(appliedWhen) + " (" + h(appliedDate) + ")</p>" +
        (ui.msg ? '<p class="inline-status" role="status">' + h(ui.msg) + "</p>" : "") +
        "<p>Your rate: " + S.fmt(mine.askCents) + " per video, Status: " + h(st) + ". " + h(b.brand) + " sees your note and rate, not your contact details.</p>" +
        '<div class="fd-apply-actions">' + (d ? '<a class="btn" href="' + root.CCDeals.dealHref("creator", d.id) + '">Open the deal</a><button type="button" class="btn ghost" data-msg-deal="' + h(d.id) + '">Message ' + h(b.brand) + "</button>" : "") +
        (d && S.agreed(d) ? "" : '<button type="button" class="btn ghost" data-withdraw="' + h(mine.id) + '">Withdraw</button>') + "</div></div>";
    }
    /* Plan gate: Free allows 5 applications a day; Pro is unlimited. At the
       limit the form is replaced by the lock with the upgrade path — never a
       dead end, never a fake button. */
    try {
      if (root.Plans && typeof root.Plans.canApply === "function" && !root.Plans.canApply()) {
        return '<div class="fd-apply"><p class="fd-apply-h">Daily application limit reached</p><p>' + h(root.Plans.applyBlockReason ? root.Plans.applyBlockReason() : "You have used today's free applications.") + '</p><p><a class="btn" href="#/plans">See Plans — Creator Pro waitlist</a></p></div>';
      }
    } catch (e) {}
    var suggested = Math.round(b.budgetMaxCents / 100);
    var remainingNote = "";
    try {
      if (root.Plans && typeof root.Plans.getPlan === "function") {
        var gp = root.Plans.getPlan();
        if (gp.role === "creator" && gp.tier !== "pro") remainingNote = '<p class="fd-fine">Free plan: ' + gp.applicationsRemaining + " of " + root.Plans.FREE_APPLICATIONS_PER_DAY + " applications left today. <a href=\"#/plans\">Creator Pro waitlist</a></p>";
      }
    } catch (e) {}
    return '<form class="fd-apply" id="fdApply" novalidate><p class="fd-apply-h">Apply to ' + h(b.brand) + "</p>" +
      '<div class="fd-apply-grid"><label for="fdAsk">Your rate per video ($)</label><input id="fdAsk" name="ask" inputmode="decimal" value="' + suggested + '" aria-describedby="fdApplyMsg">' +
      '<label for="fdTurn">Turnaround (days)</label><input id="fdTurn" name="turn" inputmode="numeric" value="7" aria-describedby="fdApplyMsg"></div>' +
      '<label for="fdNote">Why you fit this brief</label><textarea id="fdNote" name="note" rows="3" placeholder="Your angle, a past video that fits, when you can film" aria-describedby="fdApplyMsg"></textarea>' +
      '<p class="fd-apply-msg" id="fdApplyMsg" role="alert">' + h(ui.msg) + "</p>" +
      '<button class="btn" type="submit">Send application</button>' + remainingNote +
      '<p class="fd-fine">Applying is not an agreement. ' + h(b.brand) + " sees your rate and note; your contact details stay private until you both accept the same terms and you choose to share them.</p></form>";
  }

  function briefView(b) {
    if (!b) return '<div class="fd-empty-brief"><p>Pick a brief to read it here.</p></div>';
    var sec = function (t, body) { return body ? '<section class="fd-sec"><h3>' + t + "</h3><p>" + body + "</p></section>" : ""; };
    /* Payment states the structured term (due days after approval, or on
       approval). The business pays the creator directly; Creator Hub never
       holds or moves the money. No verified badge: verification is not live. */
    var payDue = (b.payDueDays != null ? (b.payDueDays === 0 ? "Paid on approval" : "Paid " + b.payDueDays + " days after approval") : b.payTerms);
    return '<article class="fd-brief-in" aria-labelledby="fdBriefTitle">' +
      '<button type="button" class="fd-back" data-back="1">Back to results</button>' +
      '<h2 id="fdBriefTitle" tabindex="-1">' + h(b.title) + "</h2>" +
      '<p class="small muted">' + h(b.niche) + ", " + h(b.brand) + "</p>" +
      (b.hook ? '<p class="fd-stand">“' + h(b.hook) + "”</p>" : "") +
      terms(b, true) +
      sec("What to make", h(b.deliverables) + (b.format ? ". " + h(b.format) : "") + (b.shots ? ". Shots: " + h(b.shots) : "")) +
      sec("Product", h(b.shipping)) +
      sec("Payment", h(payDue) + ". " + h(b.brand) + " pays you directly. Creator Hub never holds or moves the money; it records when the business reports a payment and when you confirm you received it.") +
      sec("Avoid", h(b.banned)) +
      (b.sample ? '<p class="fd-fine">Sample brief for the prototype. The brand and budget are fictional.</p>' : "") +
      applyBox(b) +
      "</article>";
  }

  function render() {
    var root2 = el("fdRoot"); if (!root2) return;
    var list = M.filter(ui);
    if (!ui.sel || !M.brief(ui.sel)) ui.sel = narrow() ? "" : (list[0] ? list[0].id : "");
    var b = ui.sel ? M.brief(ui.sel) : null;
    var open = narrow() && !!b;
    var band = M.BANDS.filter(function (x) { return x.id === ui.band; })[0];
    /* Saved searches: a Creator Pro feature. Pro sees the list + save;
       Free sees the lock with the upgrade path. Businesses never see this
       row — saved searches are a creator tool. */
    var savedHtml = "";
    try {
      if (isCreator() && root.Plans) {
        if (typeof root.Plans.canSavedSearches === "function" && root.Plans.canSavedSearches()) {
          var saved = root.Plans.savedSearches();
          savedHtml = '<div class="fd-saved"><b>Saved searches</b> ' +
            (saved.length ? saved.map(function (s) { return '<span class="fd-saved-item"><button type="button" class="linkbtn" data-load-search="' + h(s.id) + '">' + h(s.name) + '</button> <button type="button" class="linkbtn" data-del-search="' + h(s.id) + '" aria-label="Delete saved search ' + h(s.name) + '">✕</button></span>'; }).join(" ") : '<span class="small muted">None yet — save the filters above.</span>') +
            ' <button type="button" class="btn small ghost" data-save-search="1">Save this search</button></div>';
        } else {
          savedHtml = '<div class="fd-saved"><span class="small">Saved searches and alerts are a Creator Pro feature. <a href="#/plans">See Plans</a></span></div>';
        }
      }
    } catch (e) {}
    root2.className = "fd" + (open ? " fd-open" : "");
    var savedMsg = ui.savedMsg || ""; ui.savedMsg = "";
    root2.innerHTML = filters() + savedHtml + (savedMsg ? '<p class="inline-status" role="status">' + h(savedMsg) + "</p>" : "") +
      '<p class="fd-count" aria-live="polite"><b>' + list.length + "</b> open " + (M.plural ? M.plural(list.length, "brief") : (list.length === 1 ? "brief" : "briefs")) + (band ? " at " + h(band.label.replace(" per video", "")) + " per video" : "") + ", " +
      (ui.sort === "deadline" ? "soonest deadline first" : ui.sort === "newest" ? "newest first" : "highest budget first") + "</p>" +
      '<div class="fd-grid"><div class="fd-list">' +
      (list.length ? list.map(card).join("") : '<div class="fd-none"><p><b>No open briefs match.</b></p><p>Try a wider budget band or another niche.</p><button type="button" class="btn ghost" data-clear="1">Clear filters</button></div>') +
      '</div><aside class="fd-brief" aria-label="Brief">' + briefView(b) + "</aside></div>" +
      (open && isCreator() && !M.myApplication(b.id) ? '<div class="fd-applybar"><span>' + h(M.budgetLabel(b)) + '</span><button type="button" class="btn" data-goapply="1">Apply</button></div>' : "");
    var t = el("liveCount"); if (t) t.textContent = list.length;
  }

  function open(id) {
    ui.msg = "";
    ui.explicitSel = true;
    if (narrow()) { ui.listScroll = root.scrollY; location.hash = "#/campaigns/" + id + filterQuery(); return; }
    ui.sel = id; render();
    try { history.replaceState(null, "", "#/campaigns/" + id + filterQuery()); } catch (e) {}
    var t = el("fdBriefTitle"); if (t) t.focus({ preventScroll: true });
    var aside = document.querySelector(".fd-brief"); if (aside) aside.scrollTop = 0;
  }

  function back() {
    if (/^#\/campaigns\/.+/.test(location.hash)) { history.length > 1 && ui.cameFromList ? history.back() : (location.hash = "#/campaigns" + filterQuery()); }
  }

  /* Called by the app router for #/campaigns and #/campaigns/<id>. The
     raw string may carry a query (?niche=Travel&band=600) from a deep
     link or back/forward; it is applied to the filters before rendering,
     and the URL is re-synced so a bare #/campaigns with session filters
     still shows the state it renders. */
  function onRoute(raw) {
    var qi = raw.indexOf("?");
    var query = qi === -1 ? "" : raw.slice(qi + 1);
    raw = qi === -1 ? raw : raw.slice(0, qi);
    var id = raw.indexOf("campaigns/") === 0 ? decodeURIComponent(raw.slice(10)) : "";
    var wasOpen = !!(narrow() && ui.sel);
    /* The id in the URL is an explicit open; a bare board URL is not —
       the desktop auto-select that follows must not leak into the URL
       (see syncUrl). */
    ui.explicitSel = !!(id && M.brief(id));
    if (id && M.brief(id)) { ui.cameFromList = narrow() && !ui.sel; ui.sel = id; }
    else if (narrow()) ui.sel = "";
    applyQuery(query);
    render();
    syncUrl();
    if (narrow()) {
      if (ui.sel) { var top = el("fdRoot").getBoundingClientRect().top + root.scrollY - 8; root.scrollTo(0, Math.max(0, top)); var t = el("fdBriefTitle"); if (t) t.focus({ preventScroll: true }); }
      else if (wasOpen) {
        var y = ui.listScroll || 0, last = ui.lastOpen || "";
        var restore = function () { root.scrollTo(0, y); var c = document.querySelector('.fd-card[data-brief="' + last + '"] a'); if (c) c.focus({ preventScroll: true }); };
        restore(); (root.requestAnimationFrame || setTimeout)(restore);
      }
    }
    if (ui.sel) ui.lastOpen = ui.sel;
  }

  /* Plan gate, checked before the store writes anything: Free allows 5
     applications a day; Pro is unlimited. */
  function submitApply(form) {
    try {
      if (root.Plans && typeof root.Plans.canApply === "function" && !root.Plans.canApply()) {
        ui.msg = root.Plans.applyBlockReason ? root.Plans.applyBlockReason() : "Daily application limit reached.";
        render();
        return;
      }
    } catch (e) {}
    var r = M.apply(ui.sel, { ask: form.ask.value, turnaround: form.turn.value, note: form.note.value });
    if (!r.ok) { ui.msg = r.msg; var p = el("fdApplyMsg"); if (p) p.textContent = r.msg; var bad = /rate/.test(r.msg) ? form.ask : form.note; bad.setAttribute("aria-invalid", "true"); bad.focus(); return; }
    ui.msg = r.existing ? "You already applied to this brief." : "Application sent to " + M.brief(ui.sel).brand + ". It is saved and stays after a refresh.";
    render();
    var box = el("fdApply"); if (box) { box.scrollIntoView({ block: "nearest" }); }
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t.closest || !t.closest("#fdRoot")) return;
    var a = t.closest("[data-open]"); if (a) { e.preventDefault(); open(a.dataset.open); return; }
    var c = t.closest(".fd-card"); if (c && !t.closest("a,button,input,select,textarea")) { open(c.dataset.brief); return; }
    if (t.closest("[data-back]")) { back(); return; }
    if (t.closest("[data-clear]")) { ui.q = ui.niche = ui.band = ui.usage = ""; keepFilters(); render(); return; }
    if (t.closest("[data-goapply]")) { var f = el("fdAsk"); if (f) { f.scrollIntoView({ block: "center" }); f.focus({ preventScroll: true }); } return; }
    var w = t.closest("[data-withdraw]"); if (w) { if (!root.confirm('Withdraw this application? The business will no longer see it.')) return; M.withdraw(w.dataset.withdraw); ui.msg = "Application withdrawn."; render(); return; }
    var sv = t.closest("[data-save-search]"); if (sv && root.Plans && typeof root.Plans.saveSearch === "function") {
      var parts = [];
      if (ui.q) parts.push('"' + ui.q + '"');
      if (ui.niche) parts.push(ui.niche);
      if (ui.band) { var bb = M.BANDS.filter(function (x) { return x.id === ui.band; })[0]; if (bb) parts.push(bb.label.replace(" per video", "")); }
      if (ui.usage) parts.push(ui.usage === "paid" ? "Paid ads" : "Organic only");
      root.Plans.saveSearch(parts.join(", ") || "All open briefs", { q: ui.q, niche: ui.niche, band: ui.band, usage: ui.usage, sort: ui.sort });
      ui.savedMsg = "Search saved. It is listed above the results.";
      render();
      return;
    }
    var ld = t.closest("[data-load-search]"); if (ld && root.Plans) {
      var s = root.Plans.savedSearches().filter(function (x) { return x.id === ld.dataset.loadSearch; })[0];
      if (s && s.filters) { ui.q = s.filters.q || ""; ui.niche = s.filters.niche || ""; ui.band = s.filters.band || ""; ui.usage = s.filters.usage || ""; ui.sort = s.filters.sort || "budget"; keepFilters(); render(); }
      return;
    }
    var dl = t.closest("[data-del-search]"); if (dl && root.Plans && typeof root.Plans.removeSearch === "function") { root.Plans.removeSearch(dl.dataset.delSearch); render(); return; }
    var md = t.closest("[data-msg-deal]"); if (md && root.CCBridge) { root.CCBridge.openDealThread(md.dataset.msgDeal); return; }
  });

  document.addEventListener("submit", function (e) { if (e.target && e.target.id === "fdApply") { e.preventDefault(); submitApply(e.target); } });

  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "fdQ") { ui.q = EMAIL_RE.test(String(e.target.value || "").trim()) ? "" : e.target.value; keepFilters(); var pos = e.target.selectionStart; render(); var q = el("fdQ"); q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
  });

  document.addEventListener("change", function (e) {
    var id = e.target && e.target.id, map = { fdNiche: "niche", fdBand: "band", fdUsage: "usage", fdSort: "sort" };
    if (map[id]) { ui[map[id]] = e.target.value; keepFilters(); render(); var n = el(id); if (n) n.focus(); }
  });

  var lastNarrow = null;

  root.addEventListener("resize", function () { var n = narrow(); if (lastNarrow !== null && n !== lastNarrow && page() === "campaigns") render(); lastNarrow = n; });

  M.onChange(function () { if (page() === "campaigns") render(); });

  root.FD = { render: render, open: open, onRoute: onRoute, ui: ui };

})(window);
