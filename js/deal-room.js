/* CreatorsHire Deal Room v2: the multi-page Deal Room for both desks.

   Routes (all under #/deal-room, each with its own URL so Back works):
     (none)            overview: the Campaign desk (business) or Production desk (creator)
     briefs, briefs/new  business: briefs and the brief writer; creator: applications
     applicants        business: every applicant, scored against shortlist criteria
     shortlist         printable shortlist
     deals             every collaboration; deals/<id>/<tab> is one private workroom
     calendar          time-zone-aware calendar and deadline Gantt
     payments          invoices, payment status and receipts (paid directly, never held)
     usage-rights      licence clocks, renewal reminders, exclusivity conflicts
     analytics         charts over real records, with filters and click-through
     team (business) / library (creator), settings, notifications, share/<token>

   All data comes from window.DealData (js/deal-data.js). Nothing here invents a
   figure: empty records give an empty state that says what fills it. */
(function (root) {
  "use strict";

  var S = root.CCStore, U = root.CCUI, D = root.DealData, esc = U && U.esc;
  if (!S || !U || !D) return;

  function C() { return root.CCDeals; }
  function H(role, id, tab) { return "#/deal-room/deals/" + id + (tab && tab !== "overview" ? "/" + tab : ""); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function q(query) { var o = {}; String(query || "").split("&").forEach(function (kv) { if (!kv) return; var p = kv.split("="); o[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || "").replace(/\+/g, " ")); }); return o; }
  function qs(o) { var s = Object.keys(o).filter(function (k) { return o[k] !== "" && o[k] != null; }).map(function (k) { return encodeURIComponent(k) + "=" + encodeURIComponent(o[k]); }).join("&"); return s ? "?" + s : ""; }
  function rolesWord(role) { return role === "business" ? "Campaign desk" : "Production desk"; }

  var NAV = {
    business: [["", "Overview"], ["live", "Connected deals"], ["briefs", "Briefs"], ["applicants", "Applicants"], ["deals", "Deals"], ["calendar", "Calendar"], ["payments", "Payments"], ["usage-rights", "Usage rights"], ["analytics", "Analytics"], ["team", "Team"], ["settings", "Settings"]],
    creator: [["", "Overview"], ["live", "Connected deals"], ["briefs", "Applications"], ["deals", "Deals"], ["calendar", "Calendar"], ["payments", "Payments"], ["usage-rights", "Usage rights"], ["analytics", "Analytics"], ["library", "Library"], ["settings", "Settings"]]
  };

  /* Chat, History and invoice documents read the shared record only, so their tabs
     appear on real (signed-in, connected) desks and never in the local walkthrough. */
  var REAL_TABS = [["chat", "Chat"], ["history", "History"]];
  function subnav(role, page, real) {
    var n = D.notifications().filter(function (x) { return !x.read; }).length, items = NAV[role];
    if (real) { var at = items.map(function (x) { return x[0]; }).indexOf("deals") + 1; items = items.slice(0, at).concat(REAL_TABS, items.slice(at)); }
    return '<nav class="dr-nav" aria-label="Deal Room"><ul>' + items.map(function (x) {
      var on = x[0] === page || (x[0] === "deals" && page === "deal") || (x[0] === "payments" && page === "invoices");
      return '<li><a href="#/deal-room' + (x[0] ? "/" + x[0] : "") + '"' + (on ? ' aria-current="page"' : "") + ">" + esc(x[1]) + "</a></li>";
    }).join("") + '<li class="dr-nav-bell"><a href="#/deal-room/notifications"' + (page === "notifications" ? ' aria-current="page"' : "") + ">Notifications" + (n ? ' <span class="dr-count" aria-label="' + n + ' unread">' + n + "</span>" : "") + "</a></li></ul></nav>";
  }

  /* Title card: Newsreader title, one-line purpose, one real figure. */
  function titleCard(title, purpose, fig, figLabel, figKind) {
    return '<header class="dr-title"><div><h1>' + esc(title) + "</h1><p>" + esc(purpose) + "</p></div>" +
      (/desk$/.test(title) ? '<img class="dr-title-art" src="img/illus/desk.svg" width="240" height="120" alt="">' : "") +
      (figLabel ? '<div class="dr-title-fig"><b class="dr-tick" data-count="' + esc(fig.raw == null ? "" : fig.raw) + '" data-kind="' + esc(figKind || "int") + '" data-cur="' + esc(fig.cur || "") + '">' + esc(fig.text) + "</b><span>" + esc(figLabel) + "</span></div>" : "") + "</header>";
  }

  function figN(n) { return { raw: n, text: String(n) }; }
  function figM(c, cur) { return { raw: c, text: D.money(c, cur), cur: cur }; }

  function sampleBar(role) {
    var on = D.sampleMode(), n = D.samples().length;
    if (on) return '<div class="dr-sample" role="note"><p><b>Sample walkthrough is on.</b> Records tagged Sample are fictional, open on this device only, and never count toward any figure.</p><div class="dr-row">' +
      (n ? "" : U.btn("Open the sample deal", "dr-sample-open", {}, "small")) + '<button type="button" class="ccx-btn small ghost" data-dr="sample-off">Hide sample walkthrough</button></div></div>';
    return "";
  }

  function stagePill(d) { var s = D.stage(d); return U.pill(s.label, s.key === "paid" ? "completed" : s.key === "submitted" ? "review" : s.key === "revision" ? "revisions" : s.key === "cancelled" || s.key === "disputed" ? "warn" : ""); }

  function dealList(role) { return D.all({ includeSample: D.sampleMode() }); }

  /* ---------- seal and stage memory (motion hooks) ---------- */

  function takeSeal() { var s = root.CH_seal; root.CH_seal = ""; return s || ""; }

  function moved(d) {
    var k = "creatorhub.dr.stage." + d.id, now = D.stage(d).key, was = "";
    try { was = root.sessionStorage.getItem(k) || ""; root.sessionStorage.setItem(k, now); } catch (e) {}
    return was && was !== now;
  }

  /* ---------- overview: the two desks ---------- */

  function pipelineBoard(role, list) {
    var cols = D.STAGES.map(function (s) { return { s: s, deals: list.filter(function (d) { return D.stage(d).key === s.key; }) }; });
    return '<section class="dr-card" aria-labelledby="drPipeH"><header class="dr-sec"><h2 id="drPipeH">Shared pipeline</h2><p>Both sides see the same stage. Cards waiting on you are marked.</p></header>' +
      '<div class="dr-board" role="list" tabindex="0" aria-label="Deals by stage (scrolls sideways)">' + cols.map(function (c) {
        return '<section class="dr-col" role="listitem" aria-label="' + esc(c.s.label) + ", " + plural(c.deals.length, "deal") + '"><h3>' + esc(c.s.label) + " <span>" + c.deals.length + "</span></h3>" +
          (c.deals.length ? '<ul>' + c.deals.map(function (d) {
            var w = D.waitingOn(d, role), days = D.daysInStage(d);
            return '<li class="dr-pcard' + (w === "you" ? " you" : "") + (moved(d) ? " moved" : "") + '"><a href="' + esc(H(role, d.id)) + '">' + (root.CH_IMG && root.CH_IMG.coverKey(d.title) ? root.CH_IMG.cover(d.title, { cls: "dr-pthumb", sizes: "56px" }) : "") + "<b>" + esc(d.title) + "</b><span>" + esc(D.counterpart(d, role)) + "</span><small>" +
              (w === "you" ? "Waiting on you, " : w === "them" ? "Waiting on them, " : "") + plural(days, "day") + " in stage" + (d.sample ? ", sample" : "") + "</small></a></li>";
          }).join("") + "</ul>" : '<p class="dr-col-empty">None</p>') + "</section>";
      }).join("") + "</div></section>";
  }

  function waitingList(role, list) {
    var mine = list.filter(function (d) { return D.waitingOn(d, role) === "you"; });
    var body = mine.length ? '<ul class="dr-todo">' + mine.map(function (d) {
      C().use(d);
      var ns = C().nextStepOf(d, role), ext = D.openExtension(d), rw = D.reviewWindow(d);
      var text = ext && ext.by !== role ? D.counterpart(d, role) + " asked to move " + D.fieldLabel(ext.field).toLowerCase() + " to " + D.shortDate(ext.to) + "." : ns.text;
      var tab = ext ? "timeline" : /draft|review|revision/i.test(text) ? "delivery" : /invoice|pay|receipt/i.test(text) ? "payments" : /version|terms/i.test(text) ? "agreement" : "overview";
      return '<li><div><b><a href="' + esc(H(role, d.id, tab)) + '">' + esc(d.title) + "</a></b><span>" + esc(text) + (rw && role === "business" ? " Review window closes " + esc(D.shortDate(rw.dueOn)) + "." : "") + "</span></div>" +
        '<a class="ccx-btn small" href="' + esc(H(role, d.id, tab)) + '">Open</a></li>';
    }).join("") + "</ul>" : '<p class="ccx-empty">' + (list.length ? "Nothing is waiting on you. Everything open is with the other side." : role === "business" ? "No deals yet. Post a brief or send an offer, and every step that needs you lands here." : "No deals yet. Apply to a paid brief, and every step that needs you lands here.") + "</p>";
    return '<section class="dr-card" aria-labelledby="drTodoH"><header class="dr-sec"><h2 id="drTodoH">Waiting on you</h2><p>' + plural(mine.length, "item") + "</p></header>" + body + "</section>";
  }

  function upcoming(role, list) {
    var ms = []; list.forEach(function (d) { D.milestones(d).forEach(function (m) { if (!m.done && m.daysLeft <= 14) ms.push(m); }); });
    ms.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return '<section class="dr-card" aria-labelledby="drUpH"><header class="dr-sec"><h2 id="drUpH">Next 14 days</h2><p><a href="#/deal-room/calendar">Calendar</a></p></header>' +
      (ms.length ? '<ul class="dr-dates">' + ms.slice(0, 8).map(function (m) {
        return '<li class="' + (m.overdue ? "late" : "") + '"><span class="dr-date">' + esc(D.shortDate(m.date)) + "</span><span><b>" + esc(m.label) + '</b> <a href="' + esc(H(role, m.dealId, "timeline")) + '">' + esc(m.title) + "</a><small>" +
          esc(m.overdue ? "Overdue by " + plural(-m.daysLeft, "day") : m.daysLeft === 0 ? "Today" : "In " + plural(m.daysLeft, "day")) + ", end of day " + esc(D.tzName(m.tz)) + "</small></span></li>";
      }).join("") + "</ul>" : '<p class="ccx-empty">No dated milestones in the next two weeks. Dates come from signed Handshakes.</p>') + "</section>";
  }

  function notifPreview() {
    var ns = D.notifications().slice(0, 5);
    return '<section class="dr-card" aria-labelledby="drNotH"><header class="dr-sec"><h2 id="drNotH">Latest updates</h2><p><a href="#/deal-room/notifications">All notifications</a></p></header>' +
      (ns.length ? '<ul class="dr-notes">' + ns.map(function (n) { return '<li class="' + (n.read ? "" : "unread") + '"><a href="' + esc(n.href) + '" data-dr-read="' + esc(n.id) + '">' + esc(n.text) + "</a><small>" + esc(D.shortDate(n.when)) + "</small></li>"; }).join("") + "</ul>" :
        '<p class="ccx-empty">No updates yet. Submissions, revision requests, deadlines, invoices and renewals appear here.</p>') + "</section>";
  }

  function planLine(role) {
    try { if (root.Plans && root.Plans.getPlan) { var p = root.Plans.getPlan(); return '<p class="dr-plan">' + esc(p.plan.name) + ": " + (role === "business" ? p.hires + " of " + (p.foundingHireCap || 5) + " free hires used." : "applying and Digital Handshakes are free in Phase 1.") + ' <a href="#/plans">Plans</a></p>'; } } catch (e) {}
    return "";
  }

  function calcDraftCard(role) {
    var sh = root.CH_dealShell, d = sh && sh.calcDraft ? sh.calcDraft() : null;
    if (!d) return "";
    return '<section class="dr-card"><header class="dr-sec"><h2>Draft offer from the rate calculator</h2><p>Saved ' + esc(d.createdOn || "") + "</p></header><p>" + esc(D.money(Math.round(d.total * 100), "USD")) + " total, " + plural(d.videos, "video") + ", " + esc(d.usage) + "-day usage.</p><div class=\"dr-row\">" +
      (role === "business" ? '<button type="button" class="ccx-btn small" data-dr="calc-send">Send offer</button>' : (d.briefId ? '<a class="ccx-btn small" href="#/campaigns/' + esc(d.briefId) + '">Open the brief</a>' : "")) +
      '<button type="button" class="ccx-btn small ghost" data-dr="calc-discard">Discard draft</button></div></section>';
  }

  function overview(role) {
    var list = dealList(role), real = D.all(), mine = real.filter(function (d) { return D.waitingOn(d, role) === "you"; }).length;
    var quick = role === "business" ?
      '<a class="ccx-btn" href="#/deal-room/briefs/new">Post a brief</a><a class="ccx-btn ghost" href="#/deal-room/applicants">Review applicants</a>' + U.btn("New offer", "dr-new-deal", {}, "ghost") :
      '<a class="ccx-btn" href="#/campaigns">Find paid briefs</a><a class="ccx-btn ghost" href="#/deal-room/briefs">Your applications</a><a class="ccx-btn ghost" href="#/deal-room/library">Hook library</a>';
    return titleCard(rolesWord(role), role === "business" ? "Your campaigns, offers and approvals, with what needs you first." : "Your briefs, drafts, deadlines and payments, with what needs you first.", figN(mine), mine === 1 ? "item waiting on you" : "items waiting on you") +
      sampleBar(role) + '<div class="dr-row dr-quick">' + quick + (D.sampleMode() ? "" : '<button type="button" class="ccx-btn ghost" data-dr="sample-on">Sample walkthrough</button>') + "</div>" + planLine(role) + calcDraftCard(role) +
      '<div class="dr-grid2"><div>' + waitingList(role, list) + "</div><div>" + upcoming(role, list) + notifPreview() + "</div></div>" + pipelineBoard(role, list);
  }

  /* ---------- briefs / applications ---------- */

  function briefsPage(role, sub) {
    if (role === "business") {
      var M = root.Market, uid = M && M.currentUserId ? M.currentUserId() : "", open = M ? M.briefs().filter(function (b) { return b.businessLocal && !b.sample && b.ownerUid === uid; }).length : 0;
      return { html: titleCard(sub === "new" ? "Write a brief" : "Briefs", sub === "new" ? "Scope, budget, time-zone-stamped dates, usage window and who can apply. Every field carries into the offer." : "Your posted briefs and who applied. Compare, shortlist and send offers here.", figN(open), open === 1 ? "open brief" : "open briefs") +
        sampleBar(role) + '<div id="hdRoot"></div>',
        bind: function () { if (root.HD) { root.HD.ui.tab = sub === "new" ? "write" : "briefs"; root.HD.render(); } } };
    }
    var M2 = root.Market, apps = M2 ? M2.myApplications() : [];
    var rows = apps.map(function (a) {
      var b = M2.brief(a.briefId) || {}, d = a.dealId ? D.deal(a.dealId) : null;
      return ['<a href="#/campaigns/' + esc(a.briefId) + '">' + esc(b.title || "Brief") + "</a><div class=\"ccx-muted\">" + esc(b.brand || "") + "</div>", esc(U.date(a.createdOn)),
        d ? stagePill(d) : U.pill(a.status === "declined" ? "Declined" : a.status === "offered" ? "Offer received" : "Applied"),
        (d ? '<a class="ccx-btn small" href="' + esc(H(role, d.id)) + '">Open the deal</a> ' : "") + '<button type="button" class="ccx-btn small ghost" data-dr="report-brief" data-id="' + esc(a.briefId) + '">Report brief</button>'];
    });
    return { html: titleCard("Applications", "Every brief you applied to and where it stands. Report a brief in one click if something is off.", figN(apps.length), apps.length === 1 ? "application" : "applications") +
      '<section class="dr-card">' + U.table([{ label: "Brief" }, { label: "Applied" }, { label: "Stage" }, { label: "" }], rows, "No applications yet. Find a paid brief and apply in a minute.") +
      '<p class="dr-row"><a class="ccx-btn" href="#/campaigns">Find paid briefs</a></p></section>' };
  }

  /* ---------- applicants and shortlist ---------- */

  function applicantsPage(role, query) {
    var f = q(query), all = D.applicants().filter(function (x) { return x.sample ? D.sampleMode() : true; }), crit = D.criteria();
    var briefs = []; all.forEach(function (x) { if (!briefs.some(function (b) { return b.id === x.brief.id; })) briefs.push(x.brief); });
    var list = all.filter(function (x) { return (!f.brief || x.brief.id === f.brief) && (!f.status || (f.status === "shortlisted" ? x.app.shortlisted : x.app.status === f.status)); });
    list.sort(function (a, b) { return b.score - a.score; });
    var filters = '<form class="dr-filters" data-dr-filter="applicants"><label>Brief <select name="brief"><option value="">All briefs</option>' + briefs.map(function (b) { return '<option value="' + esc(b.id) + '"' + (f.brief === b.id ? " selected" : "") + ">" + esc(b.title) + (b.sample ? " (sample)" : "") + "</option>"; }).join("") + "</select></label>" +
      '<label>Status <select name="status"><option value="">Any</option>' + [["shortlisted", "Shortlisted"], ["applied", "New"], ["offered", "Offer sent"], ["declined", "Declined"]].map(function (s) { return '<option value="' + s[0] + '"' + (f.status === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + "</select></label></form>";
    var cards = list.map(function (x) {
      var a = x.app, c = x.creator;
      return '<article class="dr-app' + (a.shortlisted ? " short" : "") + '"><header><div><b>' + esc(x.name) + "</b>" + (x.sample ? " " + U.pill("Sample") : "") + '<span class="ccx-muted">' + esc(x.brief.title) + ", " + esc(S.fmt(a.askCents)) + " per video" + (a.turnaroundDays ? ", " + a.turnaroundDays + "-day turnaround" : "") + "</span></div><div class=\"dr-score\" aria-label=\"Score " + x.score + " of " + crit.length * 3 + "\"><b>" + x.score + "</b><span>of " + crit.length * 3 + "</span></div></header>" +
        (a.note ? '<p class="dr-quote">“' + esc(a.note) + "”</p>" : "") +
        '<div class="dr-crit">' + crit.map(function (k) { var v = D.scoreOf(a.id, k.id); return '<label>' + esc(k.label) + ' <select data-dr-score="' + esc(a.id) + '" data-crit="' + esc(k.id) + '">' + [0, 1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (n === v ? " selected" : "") + ">" + (n ? n + " of 3" : "Not scored") + "</option>"; }).join("") + "</select></label>"; }).join("") + "</div>" +
        '<div class="dr-row">' + (a.status === "declined" ? U.pill("Declined") : '<button type="button" class="ccx-btn small' + (a.shortlisted ? " ghost" : "") + '" data-dr="shortlist" data-id="' + esc(a.id) + '">' + (a.shortlisted ? "Remove from shortlist" : "Shortlist") + "</button>" +
          (x.deal ? '<a class="ccx-btn small ghost" href="' + esc(H(role, x.deal.id)) + '">Open the deal</a><a class="ccx-btn small ghost" href="' + esc(H(role, x.deal.id, "chat")) + '">Message</a>' : '<button type="button" class="ccx-btn small ghost" data-dr="offer" data-id="' + esc(a.id) + '" data-brief="' + esc(x.brief.id) + '">Send offer</button>')) +
        (c.id ? '<a class="ccx-btn small ghost" href="#/in/' + esc(c.id) + '">Profile</a>' : "") + "</div></article>";
    }).join("");
    var nShort = all.filter(function (x) { return x.app.shortlisted; }).length;
    return titleCard("Applicants", "Score every applicant on the same criteria, shortlist, then export or print the shortlist for your team.", figN(nShort), nShort === 1 ? "on the shortlist" : "on the shortlist") + sampleBar(role) +
      '<section class="dr-card"><header class="dr-sec"><h2>Shortlist criteria</h2><p>' + esc(crit.map(function (k) { return k.label; }).join(", ")) + '</p></header><div class="dr-row"><button type="button" class="ccx-btn small ghost" data-dr="criteria">Edit criteria</button>' +
      '<button type="button" class="ccx-btn small ghost" data-dr="shortlist-csv"' + (nShort ? "" : " disabled") + '>Export shortlist CSV</button><a class="ccx-btn small ghost" href="#/deal-room/shortlist">Printable shortlist</a></div></section>' +
      filters + (cards ? '<div class="dr-apps">' + cards + "</div>" : '<p class="ccx-empty">' + (all.length ? "No applicants match these filters." : "No applicants yet. Post a brief and creators apply from Find Deals.") + "</p>");
  }

  function shortlistPrint() {
    var rows = D.shortlistRows().filter(function (r) { return r.sample ? D.sampleMode() : true; });
    return '<div class="dr-print"><p class="dr-noprint"><a href="#/deal-room/applicants">Back to applicants</a> <button type="button" class="ccx-btn small" data-dr="print">Print</button></p>' +
      "<h1>Shortlist</h1><p>" + esc(D.syncIdentity().business || "Your workspace") + ", " + esc(U.date(S.today())) + ". Scores use: " + esc(D.criteria().map(function (c) { return c.label; }).join(", ")) + ".</p>" +
      U.table([{ label: "Creator" }, { label: "Brief" }, { label: "Rate" }, { label: "Turnaround" }, { label: "Score" }, { label: "Criteria" }], rows.map(function (r) { return [esc(r.name) + (r.sample ? " (sample)" : ""), esc(r.brief), esc(r.ask), esc(r.turnaround), esc(r.score), esc(r.criteria)]; }), "Nobody is shortlisted yet.") + "</div>";
  }

  /* ---------- deals list ---------- */

  function dealsPage(role, query) {
    var f = q(query), list = dealList(role).filter(function (d) {
      if (f.stage && D.stage(d).key !== f.stage) return false;
      if (f.who && D.counterpart(d, role) !== f.who) return false;
      if (f.waiting === "you" && D.waitingOn(d, role) !== "you") return false;
      if (f.ids && f.ids.split(",").indexOf(d.id) < 0) return false;
      return true;
    });
    var people = []; dealList(role).forEach(function (d) { var n = D.counterpart(d, role); if (people.indexOf(n) < 0) people.push(n); });
    var rows = list.map(function (d) {
      var nd = D.nextDeadline(d), w = D.waitingOn(d, role), un = D.unread(d, role);
      return ['<a href="' + esc(H(role, d.id)) + '"><b>' + esc(d.title) + "</b></a>" + (d.sample ? " " + U.pill("Sample") : "") + (un ? ' <span class="dr-count" aria-label="' + un + ' unread">' + un + "</span>" : ""), esc(D.counterpart(d, role)), stagePill(d) + '<div class="ccx-muted">' + plural(D.daysInStage(d), "day") + " in stage</div>",
        nd ? '<span class="' + (nd.overdue ? "dr-late" : "") + '">' + esc(nd.label) + ", " + esc(D.shortDate(nd.date)) + "</span>" : '<span class="ccx-muted">None</span>', w === "you" ? U.pill("Waiting on you", "review") : w === "them" ? '<span class="ccx-muted">Waiting on them</span>' : ""];
    });
    var filters = '<form class="dr-filters" data-dr-filter="deals"><label>Stage <select name="stage"><option value="">Any stage</option>' + D.STAGES.map(function (s) { return '<option value="' + s.key + '"' + (f.stage === s.key ? " selected" : "") + ">" + s.label + "</option>"; }).join("") + "</select></label>" +
      "<label>" + (role === "business" ? "Creator" : "Brand") + ' <select name="who"><option value="">Anyone</option>' + people.map(function (p) { return "<option" + (f.who === p ? " selected" : "") + ">" + esc(p) + "</option>"; }).join("") + "</select></label>" +
      '<label>Turn <select name="waiting"><option value="">Everything</option><option value="you"' + (f.waiting === "you" ? " selected" : "") + ">Waiting on you</option></select></label>" + (f.ids ? '<a href="#/deal-room/deals">Clear the chart selection</a>' : "") + "</form>";
    return titleCard("Deals", "Every collaboration, each with its own private workroom: chat, agreement, timeline, delivery and payments.", figN(D.all().filter(function (d) { return !d.closed; }).length), "open deals") + sampleBar(role) +
      '<div class="dr-row">' + U.btn(role === "business" ? "New offer" : "Record a deal", "dr-new-deal", {}, "") + "</div>" + filters +
      '<section class="dr-card">' + U.table([{ label: "Deal" }, { label: role === "business" ? "Creator" : "Brand" }, { label: "Stage" }, { label: "Next date" }, { label: "Turn" }], rows,
        dealList(role).length ? "No deals match these filters." : role === "business" ? "No deals yet. Send an offer from Applicants or start one here." : "No deals yet. Apply to a brief, or record a deal a brand offered you directly.") + "</section>";
  }

  /* ---------- one deal: the private workroom ---------- */

  function handshakeState(d) {
    var a = S.agreed(d), p = S.pending(d);
    if (p && a) return "Signed at version " + a.n + ", version " + p.n + " proposed";
    if (a) return "Signed, version " + a.n + " binding since " + U.date(a.accepted.creator > a.accepted.business ? a.accepted.creator : a.accepted.business);
    if (p) return "Version " + p.n + " waiting for " + (p.accepted.creator ? d.business.name : d.creator.name);
    return "No terms sent";
  }

  function header(d, role) {
    var nd = D.nextDeadline(d), a = S.agreed(d);
    return '<header class="dr-deal-head"><div><p class="dr-crumb"><a href="#/deal-room/deals">Deals</a></p><h1>' + esc(d.title) + "</h1>" +
      '<dl class="dr-facts"><div><dt>Brand</dt><dd>' + esc(d.business.name) + (role === "business" ? " (you)" : "") + "</dd></div><div><dt>Creator</dt><dd>" + esc(d.creator.name) + (role === "creator" ? " (you)" : "") + "</dd></div>" +
      "<div><dt>Stage</dt><dd>" + stagePill(d) + "</dd></div><div><dt>Next deadline</dt><dd>" + (nd ? '<span class="' + (nd.overdue ? "dr-late" : "") + '">' + esc(nd.label) + ": " + esc(D.due(nd.date, nd.tz)) + "</span>" : "None") + "</dd></div>" +
      '<div><dt>Handshake</dt><dd><span class="dr-hs ' + (a ? "signed" : "") + '">' + esc(handshakeState(d)) + "</span></dd></div></dl></div>" +
      '<div class="dr-row">' + (d.sample ? U.pill("Sample") + U.btn("Remove sample", "deal-remove-sample", { id: d.id }, "small ghost") : "") +
      U.btn(D.muted(d, role) ? "Unmute" : "Mute", "deal-mute", { id: d.id }, "small ghost") + U.btn("New deal with " + D.counterpart(d, role), "deal-repeat", { id: d.id }, "small ghost") + U.btn("Report", "deal-flag", { id: d.id }, "small ghost") + "</div></header>";
  }

  function stepper(d) {
    var at = D.stage(d).idx;
    return '<ol class="dr-steps" aria-label="Pipeline stage">' + D.STAGES.map(function (s, i) {
      return '<li class="' + (i < at ? "passed" : i === at ? "current" : "") + '"' + (i === at ? ' aria-current="step"' : "") + "><span>" + esc(s.label) + "</span></li>";
    }).join("") + "</ol>";
  }

  function extBanner(d, role) {
    var x = D.openExtension(d); if (!x) return "";
    var mine = x.by === role;
    return '<section class="dr-ext" aria-label="Date change request"><p><b>' + (mine ? "You asked" : esc(D.counterpart(d, role)) + " asked") + " to move " + esc(D.fieldLabel(x.field).toLowerCase()) + "</b> from " + esc(D.shortDate(x.from)) + " to " + esc(D.shortDate(x.to)) + ". “" + esc(x.reason) + "” " +
      "Expires " + esc(D.shortDate(S.addDays(x.requestedOn, 7))) + " if unanswered; the original date then stands.</p><div class=\"dr-row\">" +
      (mine ? U.btn("Withdraw request", "deal-ext-withdraw", { id: d.id, ext: x.id }, "small ghost") : U.btn("Approve new date", "deal-ext-approve", { id: d.id, ext: x.id }, "small") + U.btn("Decline", "deal-ext-decline", { id: d.id, ext: x.id }, "small ghost")) + "</div></section>";
  }

  function tabs(d, role, tab) {
    var un = D.unread(d, role), stud = role === "business" ? (d.studio && d.studio.versions || []).filter(function (v) { return v.status === "review"; }).length : 0;
    return '<nav class="dr-tabs" aria-label="Deal sections"><ul>' + C().tabs.map(function (x) {
      var badge = x[0] === "chat" && un ? ' <span class="dr-count" aria-label="' + un + ' unread">' + un + "</span>" : x[0] === "studio" && stud ? ' <span class="dr-count" aria-label="' + stud + ' to review">' + stud + "</span>" : "";
      return '<li><a href="' + esc(H(role, d.id, x[0])) + '"' + (x[0] === tab ? ' aria-current="page"' : "") + ">" + esc(x[1]) + badge + "</a></li>";
    }).join("") + "</ul></nav>";
  }

  /* Chat: deal-scoped, gated. Formal steps appear as inline cards. */
  function chatTab(d, role) {
    D.markRead(d, role);
    var items = D.feed(d), them = S.other(role), a = S.agreed(d);
    var feed = items.length ? '<ol class="dr-chat" aria-label="Conversation">' + items.map(function (it) {
      var who = d[it.by] ? d[it.by].name : it.by, mine = it.by === role, when = U.date(it.at.slice(0, 10));
      if (it.kind === "msg") return '<li class="dr-msg' + (mine ? " mine" : "") + '"><p>' + esc(it.text) + "</p><small>" + esc(who) + ", " + esc(when) + "</small></li>";
      if (it.kind === "version") {
        var v = it.v, total = D.money(S.termsTotal(v.terms), v.terms.currency || "USD"), both = S.bothAccepted(v), canAcc = !both && !v.accepted[role] && S.pending(d) === v;
        return '<li class="dr-card-msg"><p><b>' + esc(who) + (v.n === 1 ? " sent terms" : " proposed version " + v.n) + "</b>: " + esc(total) + ", final delivery " + esc(D.shortDate(v.terms.deadline)) + ", " + esc(v.terms.deliverables || "") + "</p><p>" +
          (both ? U.pill("Signed by both", "completed") : U.pill(v.accepted[role] ? "You accepted, waiting for " + d[them].name : "Waiting for you", "review")) + "</p><div class=\"dr-row\">" + (canAcc ? U.btn("Review and accept", "deal-accept", { id: d.id }, "small") : "") + '<a class="ccx-btn small ghost" href="' + esc(H(role, d.id, "agreement")) + '">See terms</a></div></li>';
      }
      if (it.kind === "extension") { var x = it.x; return '<li class="dr-card-msg"><p><b>' + esc(who) + "</b> asked to move " + esc(D.fieldLabel(x.field).toLowerCase()) + " to " + esc(D.shortDate(x.to)) + ": “" + esc(x.reason) + "”</p><p>" + U.pill(x.status === "pending" ? "Waiting for an answer" : x.status, x.status === "approved" ? "completed" : x.status === "pending" ? "review" : "") + "</p></li>"; }
      if (it.kind === "delivery") { var r = it.draft; return '<li class="dr-card-msg"><p><b>' + esc(who) + " submitted draft " + r.n + "</b>: " + esc(r.ref) + "</p><p>" + U.pill(r.status === "pending" ? "In review" : r.status === "approved" ? (r.autoApproved ? "Approved automatically" : "Approved") : "Changes requested", r.status === "approved" ? "completed" : "review") + '</p><div class="dr-row"><a class="ccx-btn small ghost" href="' + esc(H(role, d.id, "delivery")) + '">Open delivery</a></div></li>'; }
      return "";
    }).join("") + "</ol>" : '<p class="ccx-empty">No messages yet. Say hello and agree the details here; formal steps such as offers and submissions appear inline.</p>';
    var ct = D.contact(d, role), sharing = D.sharing(d, role);
    var contact = '<aside class="dr-card dr-contact"><h2>Contact details</h2>' + (a ? (ct.shown ? "<p><b>" + esc(ct.text) + "</b></p>" : '<p class="ccx-muted">' + esc(ct.why) + "</p>") +
      '<div class="dr-row">' + U.btn(sharing ? "Stop sharing mine" : "Share my contact details", "deal-contact", { id: d.id, on: sharing ? "no" : "yes" }, "small ghost") + "</div>" :
      '<p class="ccx-muted">Locked until both of you sign the Digital Handshake. Until then, emails, phone numbers, handles and links are held back from chat so the agreement stays on record.</p>') + "</aside>";
    var form = d.closed ? '<p class="ccx-muted">This collaboration is closed. The conversation stays on the record.</p>' :
      '<form class="dr-compose" data-dr-chat="' + esc(d.id) + '"><label for="drChatText">Message ' + esc(d[them].name) + '</label><textarea id="drChatText" name="text" rows="3" maxlength="2000" required></textarea><p class="dr-err" role="alert" id="drChatErr"></p><div class="dr-row"><button class="ccx-btn" type="submit">Send</button>' + (d.sample ? '<span class="ccx-muted">Sample: nothing is sent to anyone.</span>' : "") + "</div></form>";
    return '<div class="dr-grid2 wide"><section class="dr-card"><h2 class="sr">Chat</h2>' + feed + form + "</section>" + contact + "</div>";
  }

  function timelineTab(d, role) {
    var ms = D.milestones(d), exts = D.extensions(d), a = S.agreed(d);
    var list = ms.length ? '<ol class="dr-miles">' + ms.map(function (m) {
      return '<li class="' + (m.done ? "done" : m.overdue ? "late" : "") + '"><span class="dr-dot" aria-hidden="true"></span><div><b>' + esc(m.label) + "</b><span>" + esc(D.due(m.date, m.tz)) + "</span><small>" +
        esc(m.done ? "Done" + (m.doneOn ? " " + U.date(m.doneOn.slice(0, 10)) : "") : m.overdue ? "Overdue by " + plural(-m.daysLeft, "day") : m.daysLeft === 0 ? "Due today" : "In " + plural(m.daysLeft, "day")) + "</small></div></li>";
    }).join("") + "</ol>" : '<p class="ccx-empty">Milestones appear once terms with dates are sent.</p>';
    var hist = exts.length ? U.table([{ label: "Request" }, { label: "By" }, { label: "Reason" }, { label: "Outcome" }], exts.map(function (x) {
      return x.kind === "review" ? ["Review window +" + x.days + " days", esc(d.business.name), "One-time review extension", U.pill("Applied " + U.date(x.requestedOn), "completed")] :
        [esc(D.fieldLabel(x.field)) + ": " + esc(D.shortDate(x.from)) + " to " + esc(D.shortDate(x.to)), esc(d[x.by].name), esc(x.reason), U.pill(x.status + (x.decidedOn ? " " + U.date(x.decidedOn) : ""), x.status === "approved" ? "completed" : x.status === "pending" ? "review" : "")];
    })) : '<p class="ccx-empty">No date changes requested.</p>';
    return '<div class="dr-grid2"><section class="dr-card"><header class="dr-sec"><h2>Milestones</h2><p>All dates are end of day in ' + esc(D.tzName(D.tz(d))) + (D.tzCity(D.tz(d)) === D.tzShort(D.tz(d)) ? "" : " (" + esc(D.tzShort(D.tz(d))) + ")") + "</p></header>" + list +
      (a && !d.closed ? '<div class="dr-row">' + U.btn("Ask to move a date", "deal-ext-request", { id: d.id }, "small ghost") + "</div>" : "") + "</section>" +
      '<section class="dr-card"><header class="dr-sec"><h2>Date changes</h2><p>Mutual only: one side asks, the other approves or declines.</p></header>' + hist + "</section></div>" + C().secActivity(d);
  }

  function deliveryTab(d, role) {
    var rw = D.reviewWindow(d), h = "";
    if (rw) {
      h += '<section class="dr-review" aria-label="Review window"><div><b>' + (rw.daysLeft > 0 ? plural(rw.daysLeft, "day") + " left to review draft " + rw.draft : rw.daysLeft === 0 ? "Review window closes today" : "Review window closed") + "</b>" +
        "<p>Closes " + esc(D.due(rw.dueOn, D.tz(d))) + ". If no decision is made by then, the content is approved automatically and the invoice clock starts. Payment is never approved automatically." + (rw.extended ? " Extended once already." : "") + "</p></div>" +
        (role === "business" && rw.canExtend ? U.btn("Extend once by " + D.settings().reviewExtensionDays + " days", "deal-review-extend", { id: d.id }, "small ghost") : "") + "</section>";
    }
    if (role === "business") { var who = D.acting(); h += '<p class="dr-acting">Acting as <b>' + esc(who.name) + "</b>, " + esc(D.roleLabel(who.role)) + ". " + (D.can("approve") ? "Reviewers can request revisions with written feedback; a Final Approver or Hiring Owner approves." : "You can approve as final.") + ' <a href="#/deal-room/team">Team</a></p>'; }
    return h + C().secReview(d, role) + '<p class="dr-fine">Work History stays private to the two of you. A public card appears only when both of you approve the same text, on the Work History tab.</p>';
  }

  function paymentsTab(d, role) {
    var t = D.terms(d), dep = t.depositCents ? '<p>Deposit of <b>' + esc(D.money(t.depositCents, D.cur(d))) + "</b> invoiced before production, balance after approval.</p>" : "";
    return '<p class="dr-direct"><b>' + esc(d.business.name) + " pays " + esc(d.creator.name) + " directly</b> via " + esc((D.RAILS.filter(function (r) { return r[0] === t.paymentRail; })[0] || [0, "the agreed rail"])[1]) + ". CreatorsHire records invoices, payment marks and receipts. It never holds or moves money.</p>" + dep +
      C().secFinance(d, role) + '<p class="dr-fine">Status runs Invoice sent, Marked paid by ' + esc(d.business.name) + ", Received (confirmed by " + esc(d.creator.name) + "). Unpaid invoices past their due date show as Overdue and raise reminders.</p>";
  }

  function agreementTab(d, role) {
    var cf = D.conflicts(d), x = D.exclusivityWindow(d), h = C().secHandshake(d, role) + C().secRights(d);
    if (x) h += '<section class="dr-card"><header class="dr-sec"><h2>Exclusivity</h2></header><p>' + esc(x.label) + " exclusivity from " + esc(D.shortDate(x.start)) + " to " + esc(D.shortDate(x.end)) + ".</p>" +
      (cf.length ? cf.map(function (c) { var o = c.a.id === d.id ? c.b : c.a; return '<p class="dr-flag"><b>Conflict:</b> overlaps ' + esc(o.business.name) + ' (<a href="' + esc(H(role, o.id, "agreement")) + '">' + esc(o.title) + "</a>) in " + esc(c.category) + " from " + esc(D.shortDate(c.from)) + " to " + esc(D.shortDate(c.to)) + ".</p>"; }).join("") : '<p class="ccx-muted">No overlapping exclusivity on this device.</p>') + "</section>";
    return h + '<p class="dr-fine">Rights, fees and scope change only through a new version that both of you accept. Date moves go through a mutual request on the Timeline.</p>';
  }

  function dealPage(d, role, tab, notice) {
    D.sweep(); C().use(d);
    var seal = takeSeal(), body = "";
    if (tab === "overview") body = C().secOverview(d, role);
    else if (tab === "chat") body = chatTab(d, role);
    else if (tab === "agreement") body = agreementTab(d, role);
    else if (tab === "timeline") body = timelineTab(d, role);
    else if (tab === "delivery") body = deliveryTab(d, role);
    else if (tab === "studio") body = root.DealStudio ? root.DealStudio.render(d, role) : "";
    else if (tab === "payments") body = paymentsTab(d, role);
    else if (tab === "history") body = C().secHistory(d, role);
    else if (tab === "results") body = '<p class="dr-fine">Results are shared by ' + esc(d.business.name) + " with " + esc(d.creator.name) + ". They are what the brand imported, not verified by CreatorsHire.</p>" + C().secResults(d, role);
    return '<div class="ccx ds dr-deal ' + esc(role) + '">' + subnav(role, "deal") + header(d, role) +
      (seal ? '<div class="dr-seal" role="status"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"></circle><path d="M14 25l7 7 13-15"></path></svg><b>' + esc(seal) + "</b></div>" : "") +
      '<p class="inline-status" id="ccxStatus" role="status">' + esc(notice || "") + "</p>" +
      (C().turnBanner ? C().turnBanner(d, role, C().nextStepOf(d, role)) : "") + stepper(d) + extBanner(d, role) + tabs(d, role, tab) +
      '<div class="ds-panel dr-panel" data-tab="' + esc(tab) + '">' + body + "</div>" +
      (d.sample ? '<p class="ccx-note">Sample deal with fictional people. Switch between Creator and Business in Settings to act as each side. Nothing is sent to anyone.</p>' : '<p class="ccx-note">Private to ' + esc(d.business.name) + " and " + esc(d.creator.name) + (role === "business" ? " and your team seats" : "") + ".</p>") + "</div>";
  }

  /* ---------- calendar ---------- */

  function monthGrid(year, month, ms, role) {
    var first = new Date(year, month, 1), start = (first.getDay() + 6) % 7, days = new Date(year, month + 1, 0).getDate(), today = S.today();
    var cells = ""; for (var i = 0; i < start; i++) cells += '<li class="pad" aria-hidden="true"></li>';
    for (var dd = 1; dd <= days; dd++) {
      var iso = year + "-" + String(month + 1).padStart(2, "0") + "-" + String(dd).padStart(2, "0"), its = ms.filter(function (m) { return m.date === iso; });
      cells += '<li class="' + (iso === today ? "today" : "") + (its.length ? " has" : "") + '"><span class="dr-cal-n">' + dd + "</span>" + its.map(function (m) {
        return '<a class="dr-cal-ev ' + (m.done ? "done" : m.overdue ? "late" : "") + '" href="' + esc(H(role, m.dealId, "timeline")) + '" title="' + esc(m.title + ": " + m.label) + '">' + esc(m.label) + "<span class=\"sr\">, " + esc(m.title) + "</span></a>";
      }).join("") + "</li>";
    }
    return '<ol class="dr-cal" aria-label="' + esc(first.toLocaleDateString("en-US", { month: "long", year: "numeric" })) + '">' + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (w) { return '<li class="wd" aria-hidden="true">' + w + "</li>"; }).join("") + cells + "</ol>";
  }

  function calendarPage(role, query) {
    var f = q(query), now = new Date(S.today() + "T12:00:00"), ym = (f.m || "").split("-"), y = +ym[0] || now.getFullYear(), m = ym[1] ? +ym[1] - 1 : now.getMonth();
    var list = dealList(role).filter(function (d) { return !f.who || D.counterpart(d, role) === f.who; });
    var ms = []; list.forEach(function (d) { D.milestones(d).forEach(function (x) { if (!f.open || !x.done) ms.push(x); }); });
    var prev = new Date(y, m - 1, 1), next = new Date(y, m + 1, 1), key = function (dt) { return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0"); };
    var from = S.addDays(S.today(), -14), to = S.addDays(S.today(), 60);
    var rows = list.map(function (d) { return { label: d.title, href: H(role, d.id, "timeline"), items: D.milestones(d).map(function (x) { return { date: x.date, label: x.label, when: D.shortDate(x.date), overdue: x.overdue, done: x.done, href: H(role, d.id, "timeline") }; }) }; })
      .filter(function (r) { return r.items.some(function (i) { return i.date >= from && i.date <= to; }); });
    var tz = D.settings().timezone, late = ms.filter(function (x) { return x.overdue; }).length;
    var people = []; dealList(role).forEach(function (d) { var n = D.counterpart(d, role); if (people.indexOf(n) < 0) people.push(n); });
    return titleCard("Calendar", "Every dated milestone across your deals. Each date is end of day in the deal's own time zone; you are viewing in " + D.tzName(tz) + ".", figN(late), late === 1 ? "overdue milestone" : "overdue milestones") + sampleBar(role) +
      '<form class="dr-filters" data-dr-filter="calendar"><input type="hidden" name="m" value="' + esc(f.m || "") + '"><label>' + (role === "business" ? "Creator" : "Brand") + ' <select name="who"><option value="">Anyone</option>' + people.map(function (p) { return "<option" + (f.who === p ? " selected" : "") + ">" + esc(p) + "</option>"; }).join("") + "</select></label>" +
      '<label class="ccx-check"><input type="checkbox" name="open" value="1"' + (f.open ? " checked" : "") + "><span>Open milestones only</span></label>" + '<button type="button" class="ccx-btn small ghost" data-dr="ics"' + (ms.length ? "" : " disabled") + ">Download calendar file (.ics)</button></form>" +
      '<div id="drChartGantt" class="dr-chart-slot" data-chart="gantt"><div class="dr-skel" aria-hidden="true"></div></div>' +
      '<section class="dr-card"><header class="dr-sec dr-month"><a class="ccx-btn small ghost" href="#/deal-room/calendar' + esc(qs({ m: key(prev), who: f.who, open: f.open })) + '" aria-label="Previous month">Previous</a><h2>' + esc(new Date(y, m, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })) + '</h2><a class="ccx-btn small ghost" href="#/deal-room/calendar' + esc(qs({ m: key(next), who: f.who, open: f.open })) + '" aria-label="Next month">Next</a></header>' +
      monthGrid(y, m, ms, role) + (ms.length ? "" : '<p class="ccx-empty">No dated milestones yet. Dates come from the terms both sides sign.</p>') + "</section>";
  }

  /* ---------- payments ---------- */

  function paymentsPage(role, query) {
    var f = q(query), rows = D.invoices({ includeSample: D.sampleMode() }).filter(function (x) { return !f.status || x.state.key === f.status; });
    var real = D.invoices(), cur = D.settings().currency, outstanding = real.filter(function (x) { return x.currency === cur && (x.state.key === "sent" || x.state.key === "overdue"); }).reduce(function (t, x) { return t + x.inv.amountCents; }, 0);
    var tr = rows.map(function (x) {
      var d = x.deal, i = x.inv, acts = [];
      if (x.state.key === "sent" || x.state.key === "overdue") { if (role === "business") acts.push(U.btn("Mark paid", "inv-report", { id: d.id, inv: i.id }, "small")); }
      if (x.state.key === "paid" && role === "creator") acts.push(U.btn("Confirm received", "inv-confirm", { id: d.id, inv: i.id }, "small"));
      acts.push('<a class="ccx-btn small ghost" href="#/deal-room/invoice/' + esc(i.id) + '">Invoice</a>');
      return [esc(i.number) + (d.sample ? " " + U.pill("Sample") : "") + '<div class="ccx-muted"><a href="' + esc(H(role, d.id, "payments")) + '">' + esc(d.title) + "</a></div>", esc(D.money(i.amountCents, x.currency)), esc(U.date(i.dueOn)),
        U.pill(x.state.label, x.state.tone) + (i.reportedOn ? '<div class="ccx-muted">Marked paid ' + esc(U.date(i.reportedOn)) + (i.rail ? " via " + esc((D.RAILS.filter(function (r) { return r[0] === i.rail; })[0] || [0, i.rail])[1]) : "") + (i.reportedRef ? ", ref " + esc(i.reportedRef) : "") + "</div>" : "") + (i.confirmedOn ? '<div class="ccx-muted">Received ' + esc(U.date(i.confirmedOn)) + "</div>" : ""), acts.join(" ")];
    });
    return titleCard("Payments", role === "business" ? "Invoices from your creators. You pay each creator directly, then mark it paid here; the creator confirms receipt." : "Your invoices and what each brand has marked paid. Confirm receipt once the money is in your account.", figM(outstanding, cur), "unpaid, in " + cur) + sampleBar(role) +
      '<p class="dr-direct"><b>Brands pay creators directly.</b> CreatorsHire records invoices, payment marks and receipts. It never holds, moves or takes a cut of any payment, and offers no escrow.</p>' +
      '<div id="drChartPay" class="dr-chart-slot" data-chart="pay"><div class="dr-skel" aria-hidden="true"></div></div>' +
      '<form class="dr-filters" data-dr-filter="payments"><label>Status <select name="status"><option value="">Any</option>' + [["sent", "Invoice sent"], ["overdue", "Overdue"], ["paid", "Marked paid"], ["received", "Received"]].map(function (s) { return '<option value="' + s[0] + '"' + (f.status === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + "</select></label></form>" +
      '<section class="dr-card">' + U.table([{ label: "Invoice" }, { label: "Amount", num: true }, { label: "Due" }, { label: "Status" }, { label: "" }], tr, real.length ? "No invoices match this filter." : role === "business" ? "No invoices yet. Creators invoice from the deal once content is approved, or a deposit before production." : "No invoices yet. Create one from a deal's Payments tab once the Handshake is signed.") + "</section>";
  }

  /* ---------- usage rights ---------- */

  function rightsPage(role) {
    var list = dealList(role), rows = [], wins = D.settings().reminderWindows;
    list.forEach(function (d) {
      var r = D.rights(d); if (!r) return;
      rows.push(['<a href="' + esc(H(role, d.id, "agreement")) + '">' + esc(d.title) + "</a>" + (d.sample ? " " + U.pill("Sample") : ""), esc(D.counterpart(d, role)),
        esc(r.perpetual ? "Perpetual organic" : [r.terms.usageOrganic ? "Organic" : "", r.terms.usagePaid ? "Paid ads" : "", r.terms.whitelisting ? "Whitelisting" : ""].filter(Boolean).join(", ") || "None"),
        r.start ? esc(U.date(r.start)) : '<span class="ccx-muted">' + esc(r.label) + "</span>", r.perpetual ? "No end" : r.end ? esc(U.date(r.end)) + '<div class="ccx-muted">' + (r.daysLeft < 0 ? "Ended" : plural(r.daysLeft, "day") + " left") + "</div>" : "—",
        r.end && !r.perpetual && r.daysLeft >= 0 ? U.btn("Propose renewal", "deal-renew", { id: d.id }, "small ghost") : ""]);
    });
    var ren = D.renewals(), cf = role === "creator" ? D.conflicts() : [];
    return titleCard("Usage rights", "Licence clocks start on approval (or on confirmed payment when the terms say so). Reminders arrive at " + wins.join(", ") + " days before the end.", figN(ren.length), ren.length === 1 ? "renewal reminder due" : "renewal reminders due") + sampleBar(role) +
      (cf.length ? '<section class="dr-card dr-flagbox"><h2>Exclusivity conflicts</h2>' + cf.map(function (c) { return '<p class="dr-flag"><b>' + esc(c.category) + ":</b> " + '<a href="' + esc(H(role, c.a.id, "agreement")) + '">' + esc(c.a.business.name) + "</a> and " + '<a href="' + esc(H(role, c.b.id, "agreement")) + '">' + esc(c.b.business.name) + "</a> overlap from " + esc(D.shortDate(c.from)) + " to " + esc(D.shortDate(c.to)) + ". Resolve it with a new Handshake version on one of them.</p>"; }).join("") + "</section>" : "") +
      (ren.length ? '<section class="dr-card"><header class="dr-sec"><h2>Renewal reminders</h2></header><ul class="dr-dates">' + ren.map(function (r) { return '<li class="' + (r.expired ? "late" : "") + '"><span class="dr-date">' + esc(D.shortDate(r.end)) + '</span><span><b><a href="' + esc(H(role, r.deal.id, "agreement")) + '">' + esc(r.deal.title) + "</a></b><small>" + esc(r.expired ? "Ended " + plural(-r.daysLeft, "day") + " ago" : r.daysLeft + " days left, " + r.window + "-day reminder") + "</small></span></li>"; }).join("") + "</ul></section>" : "") +
      '<div id="drChartExpiry" class="dr-chart-slot" data-chart="expiry"><div class="dr-skel" aria-hidden="true"></div></div>' +
      '<section class="dr-card">' + U.table([{ label: "Content" }, { label: role === "business" ? "Creator" : "Brand" }, { label: "Usage" }, { label: "Starts" }, { label: "Ends" }, { label: "" }], rows, "No licences yet. Rights are defined once both sides sign the Handshake.") +
      '<p class="dr-fine">CreatorsHire tracks the agreed licence. It does not detect or stop use outside these terms. Perpetual organic rights skip expiry reminders.</p></section>';
  }

  /* ---------- analytics ---------- */

  function analyticsPage(role, query) {
    var f = q(query), list = dealList(role), people = [], briefs = [];
    list.forEach(function (d) { var n = D.counterpart(d, role); if (people.indexOf(n) < 0) people.push(n); var b = d.feedId || d.jobPostId; if (b && !briefs.some(function (x) { return x[0] === b; })) { var br = root.Market && root.Market.brief(d.feedId || ""); briefs.push([b, br ? br.title : d.title]); } });
    var m = D.metrics({ range: f.range || "180", brief: f.brief || "", who: f.who || "", stage: f.stage || "", sample: D.sampleMode() && f.sample === "1" });
    var approved = m.deals.filter(function (d) { return S.approvedOn(d) && d.drafts.length; }), onTime = m.deals.filter(function (d) { return S.onTime(d) !== null; });
    var avgRounds = approved.length ? (approved.reduce(function (t, d) { return t + S.revisionsUsed(d); }, 0) / approved.length).toFixed(1) : "—";
    var onPct = onTime.length ? Math.round(onTime.filter(function (d) { return S.onTime(d); }).length / onTime.length * 100) + "%" : "—";
    var total = m.byMonth.reduce(function (t, b) { return t + b.contracted; }, 0);
    var shared = m.deals.filter(function (d) { return d.results; });
    var sel = function (name, opts, v) { return "<select name=\"" + name + "\">" + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v || "") === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; };
    return titleCard("Analytics", "Charts over your own deal records only. Hover or focus a bar for its value; select it to open the deals behind it.", figM(total, m.currency), (role === "business" ? "contracted spend" : "contracted earnings") + " in range") + sampleBar(role) +
      '<form class="dr-filters" data-dr-filter="analytics"><label>Range ' + sel("range", [["30", "Last 30 days"], ["90", "Last 90 days"], ["180", "Last 6 months"], ["365", "Last 12 months"], ["all", "All time"]], f.range || "180") + "</label>" +
      "<label>Brief " + sel("brief", [["", "All briefs"]].concat(briefs), f.brief) + "</label><label>" + (role === "business" ? "Creator " : "Brand ") + sel("who", [["", "Anyone"]].concat(people.map(function (p) { return [p, p]; })), f.who) + "</label>" +
      "<label>Status " + sel("stage", [["", "Any stage"]].concat(D.STAGES.map(function (s) { return [s.key, s.label]; })), f.stage) + "</label>" +
      (D.sampleMode() ? '<label class="ccx-check"><input type="checkbox" name="sample" value="1"' + (f.sample === "1" ? " checked" : "") + "><span>Include sample records</span></label>" : "") + "</form>" +
      (m.otherCurrency ? '<p class="dr-fine">' + plural(m.otherCurrency, "deal") + (m.otherCurrency === 1 ? " in another currency is" : " in other currencies are") + " left out of money charts rather than converted. Change your default currency in Settings to chart them.</p>" : "") +
      U.strip([{ label: "Deals in range", value: String(m.deals.length) }, { label: "First drafts on time", value: onPct, note: onTime.length ? "of " + plural(onTime.length, "deal") + " with a first draft" : "No first drafts yet" }, { label: "Revision rounds per approved deal", value: String(avgRounds), note: approved.length ? plural(approved.length, "approved deal") : "Nothing approved yet" }]) +
      '<div class="dr-charts">' + '<div id="drChartMoney" class="dr-chart-slot" data-chart="money" data-q="' + esc(query || "") + '"><div class="dr-skel" aria-hidden="true"></div></div>' +
      '<div id="drChartFunnel" class="dr-chart-slot" data-chart="funnel" data-q="' + esc(query || "") + '"><div class="dr-skel" aria-hidden="true"></div></div>' +
      '<div id="drChartPayA" class="dr-chart-slot" data-chart="pay" data-q="' + esc(query || "") + '"><div class="dr-skel" aria-hidden="true"></div></div>' +
      '<div id="drChartExpiryA" class="dr-chart-slot" data-chart="expiry" data-q="' + esc(query || "") + '"><div class="dr-skel" aria-hidden="true"></div></div></div>' +
      '<section class="dr-card"><header class="dr-sec"><h2>Results shared by brands</h2><p>Imported by the brand on each deal\'s Results tab and visible to the creator.</p></header>' +
      (shared.length ? '<ul class="dr-notes">' + shared.map(function (d) { var s = root.ReportDesk ? root.ReportDesk.summary(d.results.rows, "") : null; return '<li><a href="' + esc(H(role, d.id, "results")) + '">' + esc(d.title) + "</a><small>" + esc(d.results.label) + (s ? ", " + s.t.impressions.toLocaleString("en-US") + " impressions, " + s.t.conversion.toLocaleString("en-US") + " conversions" : "") + "</small></li>"; }).join("") + "</ul>" :
        '<p class="ccx-empty">' + (role === "business" ? "No results shared yet. Import an ad-manager CSV on a deal's Results tab to share performance with the creator." : "No brand has shared results yet. When one does, they appear here and on the deal.") + "</p>") + "</section>";
  }

  function chartFor(slot, role) {
    var Ch = root.DRCharts, kind = slot.getAttribute("data-chart"), f = q(slot.getAttribute("data-q") || "");
    var m = D.metrics({ range: f.range || (kind === "pay" || kind === "expiry" ? "all" : "180"), brief: f.brief || "", who: f.who || "", stage: f.stage || "", sample: D.sampleMode() && (f.sample === "1" || !slot.hasAttribute("data-q")) });
    var fm = function (c) { return D.money(c, m.currency); }, ids = function (a) { return a.length ? "#/deal-room/deals?ids=" + a.join(",") : ""; };
    if (kind === "money") return Ch.bars({ title: role === "business" ? "Spend by month" : "Earnings by month", desc: "Contracted when both sides signed; confirmed when the creator confirmed receipt. " + m.currency + " only.", fmt: fm,
      series: [{ key: "contracted", label: "Contracted", cls: "s-a" }, { key: "confirmed", label: "Confirmed received", cls: "s-b" }],
      data: m.byMonth.map(function (b) { return { label: b.label, values: { contracted: b.contracted, confirmed: b.confirmed }, href: ids(b.deals) }; }), empty: "No signed deals or confirmed payments in this range yet." });
    if (kind === "funnel") return Ch.funnel({ title: "Deals by stage", desc: "The shared pipeline. Select a stage to open its deals.", stages: m.byStage.map(function (s) { var you = s.deals.filter(function (id) { return D.waitingOn(D.deal(id), role) === "you"; }).length; return { label: s.label, count: s.count, you: you, href: "#/deal-room/deals?stage=" + s.key }; }), empty: "No deals in this range yet." });
    if (kind === "pay") return Ch.breakdown({ title: "Payment status", desc: "Amounts by state, " + m.currency + ". Not invoiced is agreed money with no invoice yet.", fmt: fm,
      parts: [{ label: "Not invoiced", value: m.pay.notInvoiced, cls: "p-ni", href: ids(m.pay.deals.notInvoiced) }, { label: "Invoice sent", value: m.pay.sent, cls: "p-sent", href: "#/deal-room/payments?status=sent" }, { label: "Overdue", value: m.pay.overdue, cls: "p-late", href: "#/deal-room/payments?status=overdue" }, { label: "Marked paid", value: m.pay.paid, cls: "p-paid", href: "#/deal-room/payments?status=paid" }, { label: "Received", value: m.pay.received, cls: "p-rec", href: "#/deal-room/payments?status=received" }],
      empty: "No agreed money or invoices yet." });
    if (kind === "expiry") return Ch.expiry({ title: "Usage rights expiry", desc: "Days left on each dated licence; the lines mark your reminder windows.", windows: D.settings().reminderWindows.slice().sort(function (a, b) { return a - b; }),
      items: m.expiry.map(function (x) { return { title: x.title, who: x.who, daysLeft: x.daysLeft, endLabel: D.shortDate(x.end), href: H(role, x.id, "agreement") }; }) });
    if (kind === "gantt") {
      var from = S.addDays(S.today(), -14), to = S.addDays(S.today(), 60), list = dealList(role);
      var rows = list.map(function (d) { return { label: d.title, href: H(role, d.id, "timeline"), items: D.milestones(d).map(function (x) { return { date: x.date, label: x.label, when: D.shortDate(x.date), overdue: x.overdue, done: x.done, href: H(role, d.id, "timeline") }; }) }; })
        .filter(function (r) { return r.items.some(function (i) { return i.date >= from && i.date <= to; }); });
      return Ch.gantt({ title: "Deadlines, two weeks back to two months ahead", from: from, to: to, today: S.today(), rows: rows });
    }
    return "";
  }

  /* ---------- team, library, settings, notifications ---------- */

  function teamPage(role) {
    if (role !== "business") return '<p class="ccx-empty">Team seats belong to business workspaces.</p>';
    var t = D.team(), me = D.acting(), block = D.can("team");
    var rows = t.map(function (m) {
      return [esc(m.name) + (m.you ? " (you)" : "") + '<div class="ccx-muted">' + esc(m.email || "") + "</div>",
        block ? esc(D.roleLabel(m.role)) : '<label class="sr" for="drRole-' + esc(m.id) + '">Role for ' + esc(m.name) + '</label><select id="drRole-' + esc(m.id) + '" data-dr-role="' + esc(m.id) + '">' + D.ROLES.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === m.role ? " selected" : "") + ">" + r[1] + "</option>"; }).join("") + "</select>",
        (me.id === m.id ? U.pill("Acting as") : '<button type="button" class="ccx-btn small ghost" data-dr="act-as" data-id="' + esc(m.id) + '">Act as</button>') + (block || m.you ? "" : ' <button type="button" class="ccx-btn small ghost" data-dr="remove-member" data-id="' + esc(m.id) + '">Remove</button>')];
    });
    var perms = [["Post briefs and send offers", "send-offer"], ["Sign the Handshake", "sign"], ["Comment and request revisions", "request-revision"], ["Approve work and concepts as final", "approve"], ["Extend deadlines and review windows", "extend"], ["Mark invoices paid", "record-payment"], ["Manage the team and settings", "team"]];
    return titleCard("Team", "Who can do what in this business workspace. Every action is checked against the acting seat's role.", figN(t.length), t.length === 1 ? "seat" : "seats") +
      '<p class="dr-acting">Acting as <b>' + esc(me.name) + "</b>, " + esc(D.roleLabel(me.role)) + ". In this prototype the seats share one browser, so “Act as” stands in for a teammate signing in.</p>" +
      '<section class="dr-card">' + U.table([{ label: "Member" }, { label: "Role" }, { label: "" }], rows) + (block ? '<p class="ccx-muted">' + esc(block) + "</p>" : '<div class="dr-row"><button type="button" class="ccx-btn small" data-dr="add-member">Add a team member</button></div>') + "</section>" +
      '<section class="dr-card"><header class="dr-sec"><h2>Access rules</h2><p>Enforced on every action, and the same rules a server would enforce with row-level security.</p></header>' +
      U.table([{ label: "Action" }].concat(D.ROLES.map(function (r) { return { label: r[1] }; })), perms.map(function (p) { return [esc(p[0])].concat(D.ROLES.map(function (r) { return D.PERMS[p[1]].indexOf(r[0]) > -1 ? "Yes" : '<span class="ccx-muted">No</span>'; })); })) +
      '<ul class="dr-rules"><li>A deal is visible only to its two parties and the business\'s seats.</li><li>Contact details unlock only after both sides sign the Handshake, and then only when each person chooses to share.</li><li>Concept drafts stay private to the creator until shared; outside share links are read-only or comment-only and expire.</li><li>Work History becomes public only when both sides approve the same card text.</li></ul></section>';
  }

  function libraryPage(role) {
    var L = D.library();
    return titleCard("Hook and template library", "Your own hooks and script templates, ready to drop into any deal's Studio. Nothing here is generated for you.", figN(L.hooks.length), L.hooks.length === 1 ? "saved hook" : "saved hooks") +
      '<div class="dr-grid2"><section class="dr-card"><header class="dr-sec"><h2>Hooks</h2></header><form class="dr-compose" data-dr-form="hook"><label for="drHookNew">New hook</label><textarea id="drHookNew" name="text" rows="2" maxlength="220" data-dr-count="1"></textarea><p class="dr-counter" aria-live="polite"></p><label for="drHookTags">Tags (optional)</label><input id="drHookTags" name="tags" type="text"><p class="dr-err" role="alert"></p><button class="ccx-btn small" type="submit">Save hook</button></form>' +
      (L.hooks.length ? '<ul class="dr-lib">' + L.hooks.map(function (h) { return "<li><p>" + esc(h.text) + "</p><small>" + esc([h.tags, "saved " + U.date(h.savedOn)].filter(Boolean).join(", ")) + '</small><button type="button" class="ccx-btn small ghost" data-dr="lib-remove" data-kind="hooks" data-id="' + esc(h.id) + '">Remove</button></li>'; }).join("") + "</ul>" : '<p class="ccx-empty">No hooks saved yet. Write one here, or save one from a deal\'s Studio.</p>') + "</section>" +
      '<section class="dr-card"><header class="dr-sec"><h2>Templates</h2><p>Saved from a Studio draft: beats, shot list and CTA.</p></header>' +
      (L.templates.length ? '<ul class="dr-lib">' + L.templates.map(function (t) { return "<li><p><b>" + esc(t.name) + "</b></p><small>" + plural(t.beats.length, "beat") + ", " + plural(t.shots.length, "shot") + (t.cta ? ", CTA" : "") + '</small><button type="button" class="ccx-btn small ghost" data-dr="lib-remove" data-kind="templates" data-id="' + esc(t.id) + '">Remove</button></li>'; }).join("") + "</ul>" : '<p class="ccx-empty">No templates yet. In a deal\'s Studio, choose “Save as template”.</p>') + "</section></div>";
  }

  function settingsPage(role) {
    var s = D.settings(), block = role === "business" ? D.can("settings") : "", dis = block ? " disabled" : "";
    var tzs = []; try { tzs = Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : []; } catch (e) {}
    var notify = [["submit", "A draft is submitted"], ["revision", "Revisions are requested"], ["review", "Review windows and auto-approval"], ["deadline", "Deadlines are near or missed"], ["extension", "Date change requests"], ["invoice", "Invoices, payments and receipts"], ["usage", "Usage-rights renewals and exclusivity"], ["messages", "New chat messages"]];
    return titleCard("Deal Room settings", "Defaults for new briefs and offers, reminders, notifications, and your data.", { raw: "", text: s.currency }, "default currency") +
      (block ? '<p class="dr-acting">' + esc(block) + "</p>" : "") +
      '<form class="dr-card dr-settings" data-dr-form="settings"><h2>Defaults</h2><div class="dr-fields">' +
      '<label>Default currency <select name="currency"' + dis + ">" + D.CURRENCIES.map(function (c) { return "<option" + (c === s.currency ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></label>" +
      '<label>Time zone <input name="timezone" list="drTzList" value="' + esc(s.timezone) + '"' + dis + '><datalist id="drTzList">' + tzs.map(function (z) { return '<option value="' + esc(z) + '">'; }).join("") + "</datalist></label>" +
      '<label>Review window (days) <input name="reviewDays" type="number" min="1" max="14" value="' + s.reviewDays + '"' + dis + "></label>" +
      '<label>Included revision rounds <input name="revisionsIncluded" type="number" min="0" max="5" value="' + s.revisionsIncluded + '"' + dis + "></label>" +
      '<label>Deadline reminder (days before) <input name="deadlineReminderDays" type="number" min="1" max="14" value="' + s.deadlineReminderDays + '"' + dis + "></label>" +
      '<label>Default payment rail <select name="paymentRail"' + dis + ">" + D.RAILS.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === s.paymentRail ? " selected" : "") + ">" + r[1] + "</option>"; }).join("") + "</select></label></div>" +
      '<fieldset><legend>Usage-rights reminders</legend>' + [30, 60, 90].map(function (w) { return '<label class="ccx-check"><input type="checkbox" name="win" value="' + w + '"' + (s.reminderWindows.indexOf(w) > -1 ? " checked" : "") + dis + "><span>" + w + " days before the end</span></label>"; }).join("") + "</fieldset>" +
      '<fieldset><legend>Notify me when</legend>' + notify.map(function (n) { return '<label class="ccx-check"><input type="checkbox" name="n-' + n[0] + '"' + (s.notify[n[0]] !== false ? " checked" : "") + "><span>" + n[1] + "</span></label>"; }).join("") + '<p class="ccx-muted">Mute a single deal from its header. Notifications are in-app only in this prototype.</p></fieldset>' +
      '<p class="dr-err" role="alert"></p><button class="ccx-btn" type="submit">Save settings</button></form>' +
      '<section class="dr-card"><header class="dr-sec"><h2>Trust and reports</h2><p>Report a brief from Applications or a deal from its header. Every report is reviewed.</p></header>' +
      U.table([{ label: "Reported" }, { label: "Reason" }, { label: "On" }], D.settings() && root.DealData ? (S.state.dealRoom.reports || []).map(function (r) { return [esc(r.kind), esc(r.reason), esc(U.date(r.on))]; }) : [], "You have not reported anything.") + "</section>" +
      '<section class="dr-card"><header class="dr-sec"><h2>Project records</h2><p>Every deal, version, message, delivery, invoice and event is one record in your account, private to its parties.</p></header><div class="dr-row"><button type="button" class="ccx-btn small ghost" data-dr="export-records">Download my project records (JSON)</button>' +
      (D.sampleMode() ? '<button type="button" class="ccx-btn small ghost" data-dr="sample-off">Hide sample walkthrough</button>' : '<button type="button" class="ccx-btn small ghost" data-dr="sample-on">Show sample walkthrough</button>') + "</div></section>";
  }

  function notificationsPage(role, query) {
    var f = q(query), all = D.notifications(), list = all.filter(function (n) { return (!f.kind || n.kind === f.kind) && (!f.unread || !n.read); });
    var unread = all.filter(function (n) { return !n.read; }).length;
    return titleCard("Notifications", "Built from your deal records: submissions, revisions, review windows, deadlines, date requests, invoices and renewals.", figN(unread), "unread") +
      '<form class="dr-filters" data-dr-filter="notifications"><label>Type <select name="kind"><option value="">All</option>' + [["submit", "Submissions"], ["revision", "Revisions"], ["review", "Review windows"], ["deadline", "Deadlines"], ["extension", "Date requests"], ["invoice", "Payments"], ["usage", "Usage rights"], ["messages", "Messages"]].map(function (k) { return '<option value="' + k[0] + '"' + (f.kind === k[0] ? " selected" : "") + ">" + k[1] + "</option>"; }).join("") + "</select></label>" +
      '<label class="ccx-check"><input type="checkbox" name="unread" value="1"' + (f.unread ? " checked" : "") + "><span>Unread only</span></label><button type=\"button\" class=\"ccx-btn small ghost\" data-dr=\"read-all\"" + (unread ? "" : " disabled") + ">Mark all read</button></form>" +
      '<section class="dr-card">' + (list.length ? '<ul class="dr-notes big">' + list.map(function (n) { return '<li class="' + (n.read ? "" : "unread") + '"><a href="' + esc(n.href) + '" data-dr-read="' + esc(n.id) + '">' + esc(n.text) + "</a><small>" + esc(D.shortDate(n.when)) + '</small><button type="button" class="ccx-btn small ghost" data-dr="toggle-read" data-id="' + esc(n.id) + '">' + (n.read ? "Mark unread" : "Mark read") + "</button></li>"; }).join("") + "</ul>" : '<p class="ccx-empty">' + (all.length ? "Nothing matches this filter." : "No notifications. They appear as your deals move.") + "</p>") + "</section>";
  }

  /* ---------- outside share link (agency client view) ---------- */

  function sharePage(token) {
    var r = D.findLink(token);
    if (!r.ok) return '<div class="dr"><header class="dr-title"><div><h1>Link unavailable</h1><p>' + esc(r.msg) + "</p></div></header></div>";
    var v = r.version, b = v.body;
    return '<div class="dr dr-share">' + titleCard("Concept: " + r.deal.title, (r.link.mode === "read" ? "Read-only" : "Comment-only") + " view shared by " + r.deal.creator.name + ". Expires " + D.shortDate(r.link.expiresOn) + ".", null, "") +
      (root.DealStudio ? root.DealStudio.readOnly(v) : "") +
      (r.link.mode === "comment" ? '<form class="dr-card dr-compose" data-dr-form="share-comment" data-token="' + esc(token) + '"><label for="drShareName">Your name</label><input id="drShareName" name="name" required><label for="drShareC">Comment</label><textarea id="drShareC" name="text" rows="3" required></textarea><p class="dr-err" role="alert"></p><button class="ccx-btn" type="submit">Add comment</button></form>' : "") + "</div>";
  }

  /* ---------- dispatcher ---------- */

  function page(param, rest, query) {
    var role = D.side(); D.syncIdentity(); D.sweep();
    var parts = String(rest || "").split("/").filter(Boolean), out = { html: "", bind: null, page: param || "" };
    if (param === "agreements" || param === "agreed-work") { out.redirect = "#/deal-room/deals/" + (parts[0] || "") + (parts[1] ? "/" + C().tabKey(parts[1]) : ""); return out; }
    if (param === "share") { out.html = sharePage(parts[0] || ""); return out; }
    /* Connected deals: the real shared record (Supabase), see js/deal-live.js. */
    if (param === "live") {
      out.html = '<div class="ccx dr ' + esc(role) + '" data-page="live">' + subnav(role, "live", !!(root.DealReal && root.DealReal.mode() === "real")) + '<div id="drLive" data-live-root aria-live="polite"></div></div>';
      out.bind = function (v) { if (root.DealLive) root.DealLive.mount((v || document).querySelector("#drLive"), parts); };
      return out;
    }
    if (param === "deals" && parts[0]) {
      var d = D.deal(parts[0]);
      if (!d || !d[role].local) {
        /* Signed out, nothing is saved (the store's no-account-no-save rule), so a
           sample deal is gone after a refresh or in a new tab. Say so, and offer a new one. */
        var signedOut = false;
        try { signedOut = !(S.accountId && S.accountId()); } catch (e) {}
        if (signedOut) {
          out.html = '<div class="dr">' + titleCard("This deal was not kept", "You are not signed in, so deals, including sample deals, are not saved after a refresh or in a new tab.", null, "") +
            '<p class="dr-row"><button type="button" class="ccx-btn" data-dr-sample>Open a sample deal</button> <a class="ccx-btn ghost" href="#/deal-room">Back to the Deal Room</a></p></div>';
        } else {
          out.html = '<div class="dr">' + subnav(role, "deal") + titleCard("Deal not found", "It may have been removed, or it belongs to another account or the other workspace.", null, "") + '<p><a href="#/deal-room/deals">All deals</a></p></div>';
        }
        return out;
      }
      var tab = C().tabKey(parts[1] || "");
      if (parts[1] && tab !== parts[1]) { out.redirect = H(role, d.id, tab); return out; }
      out.html = C().detail(d, role, tab); out.page = "deal"; return out;
    }
    /* Signed-in desks read the real shared record (js/deal-real.js); the local demo
       pages below are the labelled fallback when that record is unavailable. */
    var signedIn = false;
    try { signedIn = !!(S.accountId && S.accountId()); } catch (e) {}
    if (root.DealReal && root.DealReal.wants(param || "", signedIn) && !(param === "team" && role !== "business")) {
      var realPage = param || "";
      out.html = '<div class="ccx dr ' + esc(role) + '" data-page="' + esc(param || "overview") + '" data-source="shared">' + subnav(role, param || "", true) +
        '<p class="inline-status" id="ccxStatus" role="status"></p><div id="drReal" aria-live="polite"><p class="dr-skel" aria-busy="true">Loading the shared record…</p></div></div>';
      out.bind = function (v) { root.DealReal.mount((v || document).querySelector("#drReal"), realPage, query, parts[0] ? decodeURIComponent(parts[0]) : ""); };
      return out;
    }
    var body;
    if (!param) body = overview(role);
    else if (param === "briefs") { if (role === "creator" && parts[0] === "new") { out.redirect = "#/deal-room/briefs"; return out; } var b = briefsPage(role, parts[0]); body = b.html; out.bind = b.bind; }
    else if (param === "applicants") { if (role !== "business") { out.redirect = "#/deal-room/briefs"; return out; } body = applicantsPage(role, query); }
    else if (param === "shortlist") { if (role !== "business") { out.redirect = "#/deal-room/briefs"; return out; } body = shortlistPrint(); }
    else if (param === "deals") body = dealsPage(role, query);
    else if (param === "calendar") body = calendarPage(role, query);
    else if (param === "payments") body = paymentsPage(role, query);
    else if (param === "usage-rights") body = rightsPage(role);
    else if (param === "analytics") body = analyticsPage(role, query);
    else if (param === "team") { if (role !== "business") { out.redirect = "#/deal-room/library"; return out; } body = teamPage(role); }
    else if (param === "library") { if (role !== "creator") { out.redirect = "#/deal-room/team"; return out; } body = libraryPage(role); }
    else if (param === "settings") body = settingsPage(role);
    else if (param === "notifications") body = notificationsPage(role, query);
    else { out.redirect = "#/deal-room"; return out; }
    var st = ""; try { st = root.CH_dealRoomStatus || ""; root.CH_dealRoomStatus = ""; } catch (e) {}
    out.html = '<div class="ccx dr ' + esc(role) + '" data-page="' + esc(param || "overview") + '">' + subnav(role, param || "") + '<p class="inline-status" id="ccxStatus" role="status">' + esc(st) + "</p>" + body + "</div>";
    return out;
  }

  /* ---------- motion: counters, toasts ---------- */

  function reduced() { try { return root.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return true; } }

  function tick(el) {
    var n = Number(el.getAttribute("data-count")); if (!el.getAttribute("data-count") || !isFinite(n) || n <= 0 || reduced()) return;
    var kind = el.getAttribute("data-kind"), cur = el.getAttribute("data-cur"), final = el.textContent, t0 = 0, dur = 600;
    el.setAttribute("aria-label", final);
    function f(v) { return kind === "money" || cur ? D.money(Math.round(v), cur) : String(Math.round(v)); }
    function step(ts) { if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = p < 1 ? f(n * e) : final; if (p < 1) root.requestAnimationFrame(step); }
    root.requestAnimationFrame(step);
  }

  var toastBox = null;
  function toasts() {
    var list = D.takeToasts(); if (!list.length) return;
    if (!toastBox || !document.body.contains(toastBox)) { toastBox = document.createElement("div"); toastBox.className = "dr-toasts"; toastBox.setAttribute("aria-live", "polite"); document.body.appendChild(toastBox); }
    list.slice(-2).forEach(function (m) {
      var t = document.createElement("p"); t.className = "dr-toast"; t.textContent = m; toastBox.appendChild(t);
      while (toastBox.children.length > 3) toastBox.removeChild(toastBox.firstChild);
      root.setTimeout(function () { t.classList.add("out"); root.setTimeout(function () { t.remove(); }, 220); }, 3200);
    });
  }

  function toast(msg) { D.toast(msg); toasts(); }

  function go(h) { if (location.hash === h) { if (root.CH_route) root.CH_route(true); } else location.hash = h; }

  function rerender() { if (root.CH_route) root.CH_route(true); }

  /* ---------- binding ---------- */

  function bind(view) {
    var role = D.side();
    Array.prototype.forEach.call(view.querySelectorAll(".dr-tick"), tick);
    /* Charts render one frame after the page, behind a skeleton. */
    var slots = view.querySelectorAll(".dr-chart-slot");
    if (slots.length && root.DRCharts) root.requestAnimationFrame(function () {
      Array.prototype.forEach.call(slots, function (s) { try { s.innerHTML = chartFor(s, role); s.classList.add("ready"); } catch (e) { s.innerHTML = '<p class="ccx-empty">This chart could not be drawn.</p>'; } });
      root.DRCharts.bind(view);
    });
    /* Filters live in the URL so Back restores them. */
    Array.prototype.forEach.call(view.querySelectorAll("[data-dr-filter]"), function (fm) {
      fm.addEventListener("change", function () {
        var o = {}; Array.prototype.forEach.call(fm.elements, function (el) { if (!el.name) return; if (el.type === "checkbox") { if (el.checked) o[el.name] = el.value; } else if (el.value) o[el.name] = el.value; });
        go("#/deal-room/" + fm.getAttribute("data-dr-filter") + qs(o));
      });
      fm.addEventListener("submit", function (e) { e.preventDefault(); });
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-dr-read]"), function (a) { a.addEventListener("click", function () { D.markNotif(a.getAttribute("data-dr-read")); }); });
    Array.prototype.forEach.call(view.querySelectorAll("[data-dr-score]"), function (s) { s.addEventListener("change", function () { D.setScore(s.getAttribute("data-dr-score"), s.getAttribute("data-crit"), s.value); toast("Score saved."); rerender(); }); });
    Array.prototype.forEach.call(view.querySelectorAll("[data-dr-role]"), function (s) { s.addEventListener("change", function () { var r = D.setRole(s.getAttribute("data-dr-role"), s.value); toast(r.ok ? "Role updated." : r.msg); rerender(); }); });
    Array.prototype.forEach.call(view.querySelectorAll("[data-dr-count]"), function (ta) { var out = ta.parentNode.querySelector(".dr-counter"); function upd() { var w = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0; if (out) out.textContent = ta.value.length + " characters, about " + Math.max(0, Math.round(w / 2.5)) + " seconds spoken"; } ta.addEventListener("input", upd); upd(); });
    var chat = view.querySelector("[data-dr-chat]");
    if (chat) {
      var feedEnd = view.querySelector(".dr-chat li:last-child"); if (feedEnd && feedEnd.scrollIntoView && location.hash.indexOf("/chat") > -1) feedEnd.scrollIntoView({ block: "nearest" });
      chat.addEventListener("submit", function (e) {
        e.preventDefault(); var d = D.deal(chat.getAttribute("data-dr-chat")), r = D.send(d, role, chat.elements.text.value);
        if (!r.ok) { view.querySelector("#drChatErr").textContent = r.msg; return; }
        rerender(); var ta = document.getElementById("drChatText"); if (ta) ta.focus();
      });
    }
    Array.prototype.forEach.call(view.querySelectorAll("form[data-dr-form]"), function (fm) {
      fm.addEventListener("submit", function (e) {
        e.preventDefault(); var kind = fm.getAttribute("data-dr-form"), err = fm.querySelector(".dr-err"), r = { ok: true }, msg = "";
        if (kind === "hook") { r = D.saveHook(fm.elements.text.value, fm.elements.tags.value); msg = "Hook saved to your library."; }
        if (kind === "settings") {
          var wins = Array.prototype.filter.call(fm.querySelectorAll('[name="win"]'), function (c) { return c.checked; }).map(function (c) { return +c.value; });
          var notify = {}; Array.prototype.forEach.call(fm.querySelectorAll('[name^="n-"]'), function (c) { notify[c.name.slice(2)] = c.checked; });
          var patch = { notify: notify };
          if (!D.can("settings", role)) { patch.currency = fm.elements.currency.value; patch.timezone = fm.elements.timezone.value.trim(); patch.reviewDays = +fm.elements.reviewDays.value; patch.revisionsIncluded = +fm.elements.revisionsIncluded.value; patch.deadlineReminderDays = Math.max(1, Math.min(14, +fm.elements.deadlineReminderDays.value || 3)); patch.paymentRail = fm.elements.paymentRail.value; patch.reminderWindows = wins; }
          r = D.saveSettings(patch); msg = "Settings saved.";
        }
        if (kind === "share-comment") {
          var hit = D.findLink(fm.getAttribute("data-token")); if (!hit.ok) r = hit; else if (hit.link.mode !== "comment") r = { ok: false, msg: "This link is read-only." };
          else if (!fm.elements.name.value.trim() || !fm.elements.text.value.trim()) r = { ok: false, msg: "Add your name and a comment." };
          else { hit.version.comments.push({ id: S.uid("c"), by: "guest", author: fm.elements.name.value.trim() + " (guest link)", field: "general", text: fm.elements.text.value.trim(), at: S.nowStamp() }); D.save(); msg = "Comment added. The creator sees it in the Studio."; }
        }
        if (!r.ok) { if (err) err.textContent = r.msg; return; }
        toast(msg); rerender();
      });
    });
    /* Delegate on the page's own root (replaced on every render), never on
       #view itself, so handlers cannot pile up across renders. */
    var host = view.firstElementChild || view;
    host.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-dr]"); if (!b || !host.contains(b)) return;
      var a = b.getAttribute("data-dr"), id = b.getAttribute("data-id");
      if (a === "sample-on") { D.sampleMode(true); toast("Sample walkthrough on. Sample records are labelled and never counted."); rerender(); }
      else if (a === "sample-off") { D.sampleMode(false); toast("Sample walkthrough hidden."); rerender(); }
      else if (a === "shortlist") { var ap = root.Market.state().applications.filter(function (x) { return x.id === id; })[0]; if (D.can("shortlist")) return toast(D.can("shortlist")); root.Market.shortlist(id, !ap.shortlisted); toast(ap.shortlisted ? "Shortlisted." : "Removed from the shortlist."); rerender(); }
      else if (a === "offer") { if (root.HD) { root.HD.ui.brief = b.getAttribute("data-brief"); root.HD.ui.offerFor = id; root.HD.ui.tab = "briefs"; } go("#/deal-room/briefs"); }
      else if (a === "criteria") {
        U.form("Shortlist criteria", "Up to six. Each applicant is scored 0 to 3 on each.", [{ key: "list", label: "One criterion per line", type: "textarea", value: D.criteria().map(function (c) { return c.label; }).join("\n") }], "Save criteria", function (v) { var r = D.setCriteria(String(v.list).split("\n")); if (!r.ok) return r.msg; toast("Criteria saved."); rerender(); });
      }
      else if (a === "shortlist-csv") { U.download("shortlist.csv", D.shortlistCsv(), "text/csv"); toast("Shortlist downloaded."); }
      else if (a === "print") root.print();
      else if (a === "add-member") {
        U.form("Add a team member", "They get a seat in this business workspace with the role you choose.", [{ key: "name", label: "Name", type: "text", required: true }, { key: "email", label: "Work email", type: "email", required: true }, { key: "role", label: "Role", type: "select", options: D.ROLES.map(function (r) { return [r[0], r[1] + ": " + r[2]]; }), value: "reviewer" }], "Add member", function (v) { var r = D.addMember(v); if (!r.ok) return r.msg; toast(v.name + " added as " + D.roleLabel(v.role) + "."); rerender(); });
      }
      else if (a === "remove-member") { var r1 = D.removeMember(id); toast(r1.ok ? "Member removed." : r1.msg); rerender(); }
      else if (a === "act-as") { D.setActing(id); toast("Now acting as " + D.acting().name + ", " + D.roleLabel(D.acting().role) + "."); rerender(); }
      else if (a === "lib-remove") { D.removeLibrary(b.getAttribute("data-kind"), id); toast("Removed from your library."); rerender(); }
      else if (a === "read-all") { D.markAllNotifs(); toast("All notifications marked read."); rerender(); }
      else if (a === "toggle-read") { var n = D.notifications().filter(function (x) { return x.id === id; })[0]; D.markNotif(id, n && n.read ? false : true); rerender(); }
      else if (a === "report-brief") {
        U.form("Report this brief", "Our trust team reviews every report.", [{ key: "reason", label: "Reason", type: "select", options: ["Pay-to-apply or starter-kit fee", "Budget or scope missing or misleading", "Asks to move off-platform before the Handshake", "Impersonation or fake brand", "Harassment or unsafe request", "Other"] }, { key: "detail", label: "What happened (optional)", type: "textarea" }], "Send report", function (v) { var r = D.report("brief", id, v.reason, v.detail); if (!r.ok) return r.msg; toast("Report sent. Thank you."); rerender(); });
      }
      else if (a === "export-records") { U.download("creatorshire-project-records.json", JSON.stringify({ exportedOn: S.today(), deals: D.all({ includeSample: false }), settings: D.settings() }, null, 2), "application/json"); toast("Project records downloaded."); }
      else if (a === "ics") { U.download("creator-hub-deadlines.ics", ics(role), "text/calendar"); toast("Calendar file downloaded."); }
      else if (a === "calc-send") { var cd = root.CH_dealShell && root.CH_dealShell.calcDraft(); if (cd && root.CH_dealShell.sendCalcDraft) root.CH_dealShell.sendCalcDraft(); }
      else if (a === "calc-discard") { if (root.CH_dealShell && root.CH_dealShell.discardCalcDraft) root.CH_dealShell.discardCalcDraft(); toast("Draft offer discarded."); rerender(); }
      else if (root.DealStudio && root.DealStudio.handle(a, b, role, view)) { /* studio action */ }
    });
    Array.prototype.forEach.call(view.querySelectorAll("[data-act]"), function (el) {
      var n = el.getAttribute("data-act");
      if (n === "dr-new-deal") el.addEventListener("click", function () { C().newDealForm(role, {}); });
      if (n === "dr-sample-open") el.addEventListener("click", function () { C().openSample(role); });
    });
    if (root.DealStudio) root.DealStudio.bind(view, role);
    toasts();
  }

  function ics(role) {
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CreatorsHire//Deal Room//EN"];
    dealList(role).forEach(function (d) { D.milestones(d).forEach(function (m) {
      if (m.done) return; var day = m.date.replace(/-/g, "");
      lines.push("BEGIN:VEVENT", "UID:" + d.id + "-" + m.key + "@creatorhub", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", "DTSTART;VALUE=DATE:" + day,
        "SUMMARY:" + (m.label + ": " + d.title).replace(/[,;]/g, " "), "DESCRIPTION:End of day " + D.tzCity(m.tz) + " time", "END:VEVENT");
    }); });
    lines.push("END:VCALENDAR"); return lines.join("\r\n") + "\r\n";
  }

  root.DealRoom = { page: page, bind: bind, dealPage: dealPage, toast: toast, chartFor: chartFor, ics: ics, H: H };
})(window);
