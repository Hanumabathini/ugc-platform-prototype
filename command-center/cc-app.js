/* Creator Hub Deal Room: the Creator and Business modules.
   (Route: #/deal-room. The app shell keeps the old route as a redirect alias.)

   One surface where both sides track active work and approvals. Business tabs: Overview,
   Job Posts, Applicants, Shortlist, Messages, Agreements, Rights. Creator tabs: Overview,
   Applications, Shortlisted, Agreed Work, Messages, Earnings, Rights. Agreements /
   Agreed Work ARE the work-and-approvals tracker. Campaign-execution tools (campaign
   pipeline, assets, budget and performance management) are out of scope here.

   Each module is organised around the questions creators and businesses raised in the research
   (case study sections 4, 5, 11 and 12). Every figure is computed from records saved here;
   nothing is estimated or invented, and too-small samples say so instead of showing a percentage.

   Single sources of truth: the "decisions waiting" count in the cover and the pipeline
   "Needs a decision" count both come from CCStore.needsDecisionList(); capacity comes
   from CCStore.capacity(). */

(function (root) {
  "use strict";

  var S = root.CCStore, U = root.CCUI, D = root.CCDeals, esc = U.esc;

  var mount = null, role = "creator", key = "overview", sub = "", filters = {};

  /* A search query is never an email address: if a password manager ever
     autofills the signed-in user's email into a search box, that text must
     not be kept as the filter. filters[] is in-memory only (never stored). */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  var MIN_SAMPLE = 3;

  var cover = { title: "" };

  /* One-shot inline confirmation, shown in banner() on the next render. */
  var notice = "";

  var TABS = {
    creator: [["overview", "Overview"], ["applications", "Applications"], ["shortlisted", "Shortlisted"], ["agreed-work", "Agreed Work"],
["messages", "Messages"], ["earnings", "Earnings"], ["rights", "Rights"]],
    business: [["overview", "Overview"], ["job-posts", "Job Posts"], ["applicants", "Applicants"], ["shortlist", "Shortlist"],
["messages", "Messages"], ["agreements", "Agreements"], ["rights", "Rights"]]
  };

  /* Role comes from the app shell (window.CCWorkspaceRole / root.workspaceRole) when it
     sets it; "creator" is the default. CC.setRole(r) switches side and re-renders. */
  function resolveRole() {
    var r = (typeof window !== "undefined" && window.CCWorkspaceRole) || root.workspaceRole || "creator";

    return r === "business" || r === "brand" ? "business" : "creator";
  }

  /* ---------- shared helpers ---------- */

  function st() { return S.state; }

  function deals() { return S.dealsFor(role); }

  function them(d) { return d[S.other(role)].name; }

  function within(iso, days) { var n = S.daysUntil(iso); return n !== null && n <= days; }

  function filt(name, def) { return filters[role + ":" + key + ":" + name] || def; }

  function initials(n) { var w = String(n || "?").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); return ((w[0] || "?").charAt(0) + (w[1] ?
w[1].charAt(0) : (w[0] || "").charAt(1))).toUpperCase(); }

  /* Editorial header: one headline, a standfirst that carries the argument, and a dateline. */
  function head(title, standfirst, actions, opts) {
    opts = opts || {};

    return '<header class="ccx-head"><div class="ccx-head-text">' + "" + "<h1>" +
esc(title) + "</h1>" + (standfirst ? '<p class="ccx-sub">' + esc(standfirst) + "</p>" : "") +
      (opts.byline ? '<p class="ccx-byline">' + esc(opts.byline) + "</p>" : "") + "</div>" + (actions ? '<div class="ccx-actions">' + actions + "</div>" : "") +
"</header>";
  }

  function dateline() { return "Updated " + U.date(S.today()) + ", from records saved in this browser"; }

  function rate(num, den, unit) {
    if (den < MIN_SAMPLE) return { value: "Not enough history", note: den + " of " + MIN_SAMPLE + " " + (unit || "records") + " needed" };

    return { value: Math.round(num / den * 100) + "%", note: num + " of " + den + " " + (unit || "records") };
  }

  function moneyTotals(list) {
    var t = { potential: 0, contracted: 0, notInvoiced: 0, open: 0, overdue: 0, reported: 0, confirmed: 0 };

    list.forEach(function (d) { var m = S.money(d); Object.keys(t).forEach(function (k) { t[k] += m[k]; }); });

    return t;
  }

  function allInvoices(list) {
    var out = []; list.forEach(function (d) { d.invoices.forEach(function (i) { out.push({ d: d, i: i }); }); }); return out;
  }

  function monthKey(iso) { return iso ? iso.slice(0, 7) : ""; }

  function lastMonths(n) {
    var out = [], d = new Date(); d.setDate(1);

    for (var k = n - 1; k >= 0; k--) { var x = new Date(d.getFullYear(), d.getMonth() - k, 1); out.push(x.getFullYear() + "-" + String(x.getMonth() +
1).padStart(2, "0")); }

    return out;
  }

  function monthName(ym, short) { return new Date(ym + "-15T12:00:00").toLocaleDateString("en-US", short ? { month: "short" } : { month: "long", year: "numeric"
}); }

  function dealLink(d, text) { return '<a href="' + D.dealHref(role, d.id) + '">' + esc(text || d.title) + "</a>"; }

  function crudRemove(list, id) { var i = list.findIndex(function (x) { return x.id === id; }); if (i > -1) list.splice(i, 1); }

  function saveAndRender(msg) { if (!S.save()) notice = S.error; else if (msg) notice = msg; render(); }

  function jobPostOf(id) { return id ? S.jobPostById(id) : null; }

  /* ---------- the storage / sample banner ---------- */

  function banner() {
    var hasSample = st().deals.some(function (d) { return d.sample; }) || (st().business.jobPosts || []).some(function (x) { return x.sample; }) ||
["brands", "services", "content", "templates", "social"].some(function (k) { return
(st().creator[k] || []).some(function (x) { return x.sample; }); }) || ["roster"].some(function (k) { return
st().business[k].some(function (x) { return x.sample; }); });

    var empty = st().deals.length < 5 && (st().business.jobPosts || []).length < 3;

    var n = notice; notice = "";

    var h = '<div class="ccx-banner">' + (n ? "<b>" + esc(n) + "</b> " : "") + (S.error ? "<b>" + esc(S.error) + "</b> " : "") + (S.accountId() ? "Saved under your account only. Deal Room has no server yet, so records are not shared with other accounts or devices." : "Sign in to load your Deal Room. Nothing here is shared across accounts.");

    if (hasSample) h += " Sample records are loaded and marked in lists. " + U.btn("Remove sample records", "sample-clear", {}, "small ghost");

    else if (empty) h += " " + U.btn("Load sample records", "sample-load", {}, "small ghost");

    return h + "</div>";
  }

  function tag(x) { return x && x.sample ? ' <span class="ccx-sample">sample</span>' : ""; }

  /* ---------- decisions: ONE list, used by the cover total and the pipeline ---------- */

  /* Rows for deals needing a decision, from the store's single source. The cover total and
     the pipeline "Needs a decision" band both count this list, so they always agree. */
  function decisionRows() {
    return S.needsDecisionList(role).map(function (d) {
      var p = S.pending(d);

      if (!p) return { d: d, type: "Agreement", question: "What are the terms?", meta: "No terms yet — send version 1", at: d.createdOn, cta: "Send terms" };

      return { d: d, type: "Agreement", question: "Who is the right creator?",
        meta: (d.versions.length === 1 && d.origin === "application" ? "Application" : "Version " + p.n) + ", " + S.fmt(S.termsTotal(p.terms)),
        at: p.proposedOn, cta: "Review terms" };
    }).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
  }

  function decisionRow(r) {
    var who = role === "business" ? r.d.creator.name : r.d.business.name;

    return '<li class="ccx-post"><span class="ccx-avatar" aria-hidden="true">' + esc(initials(who)) + '</span><div><p class="ccx-muted">' + esc(r.type) + ", "
+ esc(U.date(r.at).replace(/, \d{4}$/, "")) + "</p>" + dealLink(r.d, who + ", " + r.d.title) + tag(r.d) + '<p class="ccx-muted">' + esc(r.meta) + ", " + esc(r.question) + '</p></div><a class="ccx-btn small' + (S.daysUntil(r.at) < 0 ? "" : " ghost") + '" href="' +
D.dealHref(role, r.d.id) + '">' + esc(r.cta) + "</a></li>";
  }

  /* Things coming up that are NOT decisions: drafts in review, deliveries due soon, invoices due soon. */
  function comingUpRows() {
    var rows = [], list = deals();

    list.forEach(function (d) {
      var a = S.agreed(d), L = S.latestDraft(d), k = S.status(d).key;

      if (k === "review" && L) rows.push({ d: d, text: "Draft " + L.n + " waiting for review", at: L.submittedOn });

      if (a && (k === "production" || k === "revisions") && within(a.terms.deadline, 7)) rows.push({ d: d, text: "Final delivery due " + U.rel(a.terms.deadline),
at: a.terms.deadline });
    });

    allInvoices(list).forEach(function (x) { if (!x.i.reportedOn && !x.i.confirmedOn && within(x.i.dueOn, 7)) rows.push({ d: x.d, text: x.i.number + ", " +
S.fmt(x.i.amountCents) + " due " + U.rel(x.i.dueOn), at: x.i.dueOn }); });

    rows.sort(function (a, b) { return a.at < b.at ? -1 : 1; });

    return rows;
  }

  /* =====================================================================
     CREATOR
     ===================================================================== */

  /* Creator events: offers, revisions, deliveries, payments, rights endings, content, follow-ups. */
  function creatorEvents() {
    var list = deals(), c = st().creator, inv = allInvoices(list), ev = [];

    inv.forEach(function (x) {
      if (x.i.confirmedOn) return;

      var who = x.d.business.name;

      if (x.i.reportedOn) ev.push({ at: x.i.reportedOn, kind: "Payment", who: who, text: who + " reports paying " + x.i.number, meta: S.fmt(x.i.amountCents) + ", confirm when it arrives in your account", href: D.dealHref(role, x.d.id), cta: "Confirm" });

      else if (within(x.i.dueOn, 7)) { var late = S.daysUntil(x.i.dueOn) < 0, ch = D.chaseStep(x.i); ev.push({ at: x.i.dueOn, kind: late ? "Overdue" :
"Invoice", who: who, text: late ? who + " hasn't paid " + x.i.number : x.i.number + " is due from " + who, meta: S.fmt(x.i.amountCents) + (late ? ", " +
plural(-S.daysUntil(x.i.dueOn), "day") + " overdue" + (ch ? ", day-" + ch.day + " reminder ready" : "") : ", due " + U.rel(x.i.dueOn)), href:
"#/deal-room/earnings/" + x.i.id, cta: late ? "Send reminder" : "View" }); }
    });

    list.forEach(function (d) {
      var a = S.agreed(d), p = S.pending(d), k = S.status(d).key, r = S.rights(d), L = S.latestDraft(d), who = d.business.name;

      if (p && !p.accepted.creator && !d.closed) ev.push({ at: p.proposedOn, kind: "Offer", who: who, text: who + " sent an offer: " + d.title, meta: "Version "
+ p.n + ", " + S.fmt(S.termsTotal(p.terms)) + ", waiting for your answer", href: D.dealHref(role, d.id), cta: "Review offer" });

      if (k === "revisions") ev.push({ at: L.decidedOn, kind: "Revisions", who: who, text: who + " asked for a revision", meta: L.feedback ? "“" + L.feedback +
"”" : "See draft " + L.n, href: D.dealHref(role, d.id), cta: "Open" });

      if (a && (k === "production" || k === "revisions") && within(a.terms.deadline, 14)) ev.push({ at: a.terms.deadline, kind: "Delivery", who: who, text:
d.title + " due to " + who, meta: "Final delivery " + U.rel(a.terms.deadline) + (L ? ", draft " + L.n + " " + (L.status === "pending" ? "in review" : L.status)
: ""), href: D.dealHref(role, d.id), cta: "Open" });

      if (r && r.end && r.daysLeft >= 0 && r.daysLeft <= 30) ev.push({ at: r.end, kind: "Rights", who: who, text: who + "'s licence ends " + U.rel(r.end), meta:
d.title + ", a renewal is new income", href: D.dealHref(role, d.id), cta: "Propose renewal" });
    });

    c.content.forEach(function (x) { if (x.stage !== "posted" && x.due && within(x.due, 14)) ev.push({ at: x.due, kind: "Content", who: x.platform || "Post",
text: x.title, meta: stageName(x.stage) + (x.kind === "sponsored" ? ", sponsored" : ", organic"), href: "#/deal-room/agreed-work", cta: "Agreed work" }); });

    c.brands.forEach(function (b) { if (b.followUp && within(b.followUp, 7) && b.stage !== "Won" && b.stage !== "Lost") ev.push({ at: b.followUp, kind:
"Follow-up", who: b.name, text: "Follow up with " + b.name, meta: b.stage + (b.notes ? ", " + b.notes : ""), href: "#/deal-room/applications", cta: "Applications"
}); });

    ev.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });

    return ev;
  }

  var STAGES = [["idea", "Idea"], ["script", "Scripting"], ["film", "Filming"], ["edit", "Editing"], ["ready", "Ready to post"], ["posted", "Posted"]];

  function stageName(k) { var s = STAGES.filter(function (x) { return x[0] === k; })[0]; return s ? s[1] : k; }

  function creatorPulse() {
    var ev = creatorEvents(), t = moneyTotals(deals()), cap = S.capacity();

    var offers = ev.filter(function (e) { return e.kind === "Offer"; }).length;

    return { ev: ev, t: t, dueWeek: cap.used, offers: offers, line: [t.overdue ? S.fmt(t.overdue) + " is overdue" : "", plural(cap.used,
"delivery").replace("deliverys", "deliveries") + " this week", offers ? plural(offers, "offer") + " waiting" : ""].filter(Boolean).join(", ") };
  }

  function eventRow(e) {
    return '<li class="ccx-post"><span class="ccx-avatar" aria-hidden="true">' + esc(initials(e.who)) + '</span><div><p class="ccx-muted">' + esc(e.kind) + ", " + esc(U.date(e.at).replace(/, \d{4}$/, "")) + '</p><a href="' + esc(e.href) + '">' + esc(e.text) + "</a><p class=\"ccx-muted\">" + esc(e.meta) + '</p></div><a class="ccx-btn small' + (e.kind === "Overdue" || e.kind === "Offer" || e.kind === "Payment" ? "" : " ghost") + '" href="' + esc(e.href) + '">' + esc(e.cta) +
"</a></li>";
  }

  /* Creator overview: identity on the cover; "Needs you" and "Coming up" in the main column; money,
     licences and capacity in the sidebar. Every item comes from a saved record. */
  function creatorOverview() {
    var P = creatorPulse(), ev = P.ev, t = P.t, c = st().creator, inv = allInvoices(deals()), cap = S.capacity();

    var urgent = ["Overdue", "Offer", "Revisions", "Payment"];

    var needs = ev.filter(function (e) { return urgent.indexOf(e.kind) > -1 || S.daysUntil(e.at) < 0; });

    var next = ev.filter(function (e) { return needs.indexOf(e) < 0; });

    cover.title = S.displayName("creator") || "Your studio";

    var h = '<div class="ccx-cols"><div class="ccx-main">';

    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Needs you</h2>' + U.btn("New deal", "new-deal", {}, "small") + "</header>" + (needs.length
? '<ol class="ccx-posts">' + needs.map(eventRow).join("") + "</ol>" : '<p class="ccx-empty">Nothing needs you right now. Offers, revision requests, overdue invoices and reported payments appear here.</p>') + "</section>";

    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Coming up</h2><a href="#/deal-room/agreed-work">Agreed work</a></header>' + (next.length ?
'<ol class="ccx-posts">' + next.map(eventRow).join("") + "</ol>" : '<p class="ccx-empty">Nothing dated in the next two weeks. Add a deal when you apply.</p>')
+ "</section>";

    var agreed = deals().filter(function (d) { return S.agreed(d) && !d.closed; }).slice(0, 4);

    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Agreed work</h2><a href="#/deal-room/agreed-work">All agreed work</a></header>' +
(agreed.length ? '<ul class="ccx-list">' + agreed.map(function (d) { var a = S.agreed(d); return "<li><span>" + dealLink(d) + tag(d) + '<span class="ccx-muted">' + esc(d.business.name + ", " + S.fmt(S.money(d).contracted) + (a && a.terms.deadline ? ", due " + U.date(a.terms.deadline) : "")) +
"</span></span>" + U.pill(S.status(d).label, S.status(d).key) + "</li>"; }).join("") + "</ul>" : '<p class="ccx-empty">No agreed work yet. Work appears here once you and a business accept the same terms.</p>') + "</section>";

    h += '</div><aside class="ccx-side">';

    var received = sum(inv.filter(function (x) { return monthKey(x.i.confirmedOn) === monthKey(S.today()); }).map(function (x) { return x.i; }), "amountCents");

    h += '<section class="ccx-card"><p class="ccx-muted">Received this month</p><p class="ccx-big">' + S.fmt(received) + '</p><p class="ccx-muted">Counted only when you confirm it arrived.</p>' + ledger([
      ["Invoiced, unpaid", t.overdue ? S.fmt(t.overdue) + " overdue" : "Nothing overdue", t.open],
      ["Reported paid", "Brand says it paid", t.reported],
      ["Contracted, not invoiced", "Ready to invoice", t.notInvoiced],
      ["Potential", "Offers and leads", t.potential + sum(c.brands.filter(function (b) { return b.stage !== "Won" && b.stage !== "Lost"; }), "potentialCents")]
    ]) + '<p class="ccx-card-foot"><a href="#/deal-room/earnings">Earnings and invoices</a></p></section>';

    var lic = deals().map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.r.end && x.r.daysLeft >= 0 && x.r.daysLeft <=
60; }).sort(function (a, b) { return a.r.end < b.r.end ? -1 : 1; });

    h += '<section class="ccx-card"><p class="ccx-muted">Licences ending</p>' + (lic.length ? '<dl class="ccx-ledger ccx-plain">' + lic.map(function (x) {
return "<div><dt>" + dealLink(x.d, x.d.business.name) + "<span>" + esc(x.d.title) + "</span></dt><dd>" + esc(U.rel(x.r.end)) + "</dd></div>"; }).join("") +
"</dl>" : '<p class="ccx-empty">No licences end in the next 60 days.</p>') + "</section>";

    /* Capacity: the shown number never exceeds its own limit. Both come from the same
       store computation, which counts each agreed deal once. */
    h += '<section class="ccx-card"><p class="ccx-muted">Capacity this week</p><p class="ccx-big">' + cap.shown + " of " + cap.limit + '</p><p class="ccx-muted">' + (cap.overflow ? "Full — " + plural(cap.overflow, "more delivery").replace("deliverys", "deliveries") + " due beyond capacity. Move a date or say no to new work." : "Agreed deliveries due in the next 7 days.") +
"</p>" + U.btn("Change capacity", "cap-edit", {}, "small ghost") + "</section>";

    return h + "</aside></div>";
  }

  /* A money ledger: label, explanation, amount. Used only in the creator layout. */
  function ledger(rows) {
    return '<dl class="ccx-ledger">' + rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "<span>" + esc(r[1]) + "</span></dt><dd>" + S.fmt(r[2]) +
"</dd></div>"; }).join("") + "</dl>";
  }

  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }

  function sum(arr, k) { return arr.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); }

  /* ---------- Creator: Applications / Shortlisted / Agreed Work ---------- */

  var GROUPS = [["open", "Needs a decision", ["proposal", "draft"]], ["active", "In production", ["production", "review", "revisions"]], ["payment", "Payment open", ["payment"]], ["done", "Completed", ["completed"]], ["closed", "Cancelled or disputed", ["cancelled", "disputed"]]];

  function creatorApplications() {
    var q = (filters[role + ":q"] || "").toLowerCase();

    var list = deals().filter(function (d) { return !q || (d.title + " " + d.business.name).toLowerCase().indexOf(q) > -1; });

    var open = list.filter(function (d) { return !S.agreed(d) && !d.closed; });

    var h = head("Applications", "Where can I find paid work, and is it moving? Applications and offers first.", U.btn("New deal", "new-deal"), { byline:
dateline() });

    h += '<input class="ccx-search" type="search" name="q" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Search by title or brand" aria-label="Search applications" value="' + esc(filters[role + ":q"] || "")
+ '" data-search="q">';

    h += '<section class="ccx-section"><h2>Applications and offers</h2>' + (open.length ? '<ul class="ccx-list">' + open.map(function (d) {
      var p = S.pending(d), s = S.status(d);

      return "<li><span>" + dealLink(d) + tag(d) + '<span class="ccx-muted">' + esc(d.business.name) + ", " + esc(p ? S.fmt(S.termsTotal(p.terms)) + " proposed" : "no terms yet") + ", " + esc(p ? (p.accepted.creator ? "waiting for " + d.business.name : "waiting for you") : "") + "</span></span>" +
U.pill(s.label, s.key) + (d.shortlisted ? " " + U.pill("Shortlisted", "completed") : "") + "</li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">' + (q ? "No applications match." : "No open applications or offers. Add one when you apply or a brand invites you.") + "</p>") + "</section>";

    return h;
  }

  function creatorShortlisted() {
    var list = S.shortlistedFor("creator");

    var h = head("Shortlisted", "Businesses that picked you out. These are the applications closest to an agreement.", "", { byline: dateline() });

    h += '<section class="ccx-section">' + (list.length ? '<ul class="ccx-list">' + list.map(function (d) {
      var p = S.pending(d);

      return "<li><span>" + dealLink(d) + tag(d) + '<span class="ccx-muted">' + esc(d.business.name + ", " + (p ? S.fmt(S.termsTotal(p.terms)) + " proposed" :
"no terms yet") + ", " + S.status(d).label) + "</span></span>" + U.btn("Message", "deal-message", { id: d.id }, "small ghost") + "</li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">No shortlisted applications yet. When a business shortlists you, the application appears here.</p>') +
"</section>";

    return h;
  }

  function creatorAgreedWork() {
    var q = (filters[role + ":q"] || "").toLowerCase();

    var booked = deals().filter(function (d) { return (S.agreed(d) || d.closed) && (!q || (d.title + " " + d.business.name).toLowerCase().indexOf(q) > -1); });

    var h = head("Agreed Work", "Every booked collaboration as a ledger: fee, stage, invoice and paid date.", U.btn("New deal", "new-deal"), { byline:
dateline() });

    h += '<input class="ccx-search" type="search" name="q" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Search by title or brand" aria-label="Search agreed work" value="' + esc(filters[role + ":q"] || "")
+ '" data-search="q">';

    h += '<section class="ccx-section"><h2>Agreed work ledger</h2>' + U.table([{ label: "Deal" }, { label: "Fee", num: true }, { label: "Status" }, { label: "Invoice"
}, { label: "Paid" }], booked.map(function (d) {
      var s = S.status(d), m = S.money(d), last = d.invoices[d.invoices.length - 1], paid = d.invoices.map(function (i) { return i.confirmedOn;
}).filter(Boolean).sort().pop();

      return [dealLink(d) + tag(d) + '<div class="ccx-muted">' + esc(d.business.name) + "</div>", S.fmt(m.contracted), U.pill(s.label, s.key), last ?
esc(last.number) + '<div class="ccx-muted">' + esc(last.confirmedOn ? "received" : last.reportedOn ? "reported paid" : S.daysUntil(last.dueOn) < 0 ? "overdue" :
"due " + U.date(last.dueOn)) + "</div>" : '<span class="ccx-muted">Not invoiced</span>', paid ? esc(U.date(paid)) : "—"];
    }), q ? "No agreed work matches." : "No booked work yet. A deal joins the ledger once you and the business accept the same terms.") + "</section>";

    return h;
  }

  /* ---------- Creator: Earnings ---------- */

  /* Creator layout: money as a ledger. Invoice details, then invoices with their chase step, then income received. */
  function earnings() {
    var list = deals(), t = moneyTotals(list), inv = allInvoices(list), f = filt("inv", "all"), pf = D.profile();

    var rows = inv.filter(function (x) {
      var i = x.i; if (f === "open") return !i.reportedOn && !i.confirmedOn; if (f === "overdue") return !i.reportedOn && !i.confirmedOn && S.daysUntil(i.dueOn)
< 0;

      if (f === "reported") return i.reportedOn && !i.confirmedOn; if (f === "received") return !!i.confirmedOn; return true;
    }).sort(function (a, b) { return a.i.dueOn < b.i.dueOn ? 1 : -1; });

    var months = lastMonths(6).map(function (m) { return { label: monthName(m), short: monthName(m, true), value: inv.filter(function (x) { return
monthKey(x.i.confirmedOn) === m; }).reduce(function (s, x) { return s + x.i.amountCents; }, 0) }; });

    var h = head(t.overdue ? S.fmt(t.overdue) + " is overdue" + (t.open + t.reported > t.overdue ? ", " + S.fmt(t.open + t.reported) + " in all still to arrive"
: "") : t.open + t.reported ? S.fmt(t.open + t.reported) + " still to arrive" : "Who owes you money", "Expected, contracted, invoiced and received income are kept apart. Figures are before tax. Nearly half of influencers surveyed by Lumanu in 2024 said they had been paid late that year, so every overdue invoice gets a dated reminder step.", U.btn("Export CSV", "inv-export", {}, "ghost"), { byline: dateline() });

    h += '<section class="ccx-section"><h2>Ledger</h2>' + ledger([
      ["Potential", "Offers and negotiations not yet accepted", t.potential],
      ["Contracted, not invoiced", "Accepted agreements you can invoice", t.notInvoiced],
      ["Invoiced, unpaid", t.overdue ? S.fmt(t.overdue) + " of it overdue" : "Nothing overdue", t.open],
      ["Reported paid", "The brand says it paid; confirm when it arrives", t.reported],
      ["Received", "Confirmed by you, all time", t.confirmed]
    ]) + "</section>";

    var missing = [!pf.legalName && "legal name", !pf.address && "address", !pf.payment && "payment details"].filter(Boolean);

    h += '<section class="ccx-section"><h2>Invoice details</h2><p class="ccx-muted">Printed on every invoice. Finance teams usually need your legal name, address, tax ID and how to pay you before they can release payment.</p>' +
      (missing.length ? '<p class="ccx-form-note">Missing: ' + esc(missing.join(", ")) + ".</p>" : "") +
      '<dl class="ccx-ledger ccx-plain"><div><dt>Legal name</dt><dd>' + esc(pf.legalName || "—") + "</dd></div><div><dt>Address</dt><dd>" + esc(pf.address ||
"—") + "</dd></div><div><dt>Tax ID</dt><dd>" + esc(pf.taxId || "—") + "</dd></div><div><dt>How to pay you</dt><dd>" + esc(pf.payment || "—") +
"</dd></div><div><dt>Late-payment terms</dt><dd>" + esc(pf.lateFee || "None stated") + "</dd></div><div><dt>Default tax rate</dt><dd>" + esc((pf.taxRate || "0")
+ "%") + "</dd></div></dl>" +
      U.btn("Edit invoice details", "profile-edit", {}, "ghost") + "</section>";

    h += '<section class="ccx-section"><h2>Invoices</h2>' + U.filterBar("inv", [["all", "All"], ["open", "Unpaid"], ["overdue", "Overdue"], ["reported",
"Reported paid"], ["received", "Received"]], f);

    h += rows.length ? '<ul class="ccx-list ccx-invlist">' + rows.map(function (x) {
      var i = x.i, step = D.chaseStep(i), s = i.confirmedOn ? U.pill("Received " + U.date(i.confirmedOn), "completed") : i.reportedOn ? U.pill("Reported paid "
+ U.date(i.reportedOn), "review") : S.daysUntil(i.dueOn) < 0 ? U.pill("Overdue " + U.rel(i.dueOn).replace(" ago", ""), "warn") : U.pill("Due " +
U.rel(i.dueOn));

      return '<li><span><a href="#/deal-room/invoice/' + esc(i.id) + '"><b>' + esc(i.number) + "</b></a>, " + esc(x.d.business.name) + tag(x.d) + '<span class="ccx-muted">' + esc(i.kind + ", " + x.d.title + ", due " + U.date(i.dueOn) + ((i.chase || []).length ? ", reminders sent: day " + i.chase.map(function
(c) { return c.day; }).join(", ") : "")) + "</span></span>" +
        '<span class="ccx-inv-amt">' + S.fmt(D.gross(i)) + "</span>" + s + '<span class="ccx-item-acts">' + (step ? U.btn("Day-" + step.day + " reminder",
"inv-chase", { id: x.d.id, inv: i.id }, "small ghost") : "") + (!i.confirmedOn ? U.btn("Confirm receipt", "inv-confirm", { id: x.d.id, inv: i.id }, "small ghost") : "") + "</span></li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">' + (inv.length ? "No invoices match this filter." : "No invoices yet. Create one from a deal once its terms are accepted.") + "</p>";

    h += "</section>";

    h += '<section class="ccx-section"><h2>Income received</h2><p class="ccx-muted">Only payments you confirmed. Reported payments are not counted until you confirm them.</p>' + U.bars(months, S.fmt) +
      '<details class="ccx-history"><summary>Show as a table</summary>' + U.table([{ label: "Month" }, { label: "Received", num: true }], months.map(function
(m) { return [esc(m.label), S.fmt(m.value)]; })) + "</details></section>";

    return h;
  }

  function profileForm() {
    var pf = D.profile();

    U.form("Invoice details", "Saved in this browser and printed on your invoices. Keep bank details private: share them only on invoices you send.", [
      { key: "legalName", label: "Legal or business name", type: "text", value: pf.legalName, required: true },
      { key: "address", label: "Address", type: "textarea", value: pf.address },
      { key: "taxId", label: "Tax ID (optional)", type: "text", value: pf.taxId, half: true },
      { key: "taxRate", label: "Default tax rate (%)", type: "text", value: pf.taxRate || "0", half: true },
      { key: "payment", label: "How to pay you", type: "textarea", value: pf.payment, help: "For example: bank transfer details, or the email for your payment platform." },
      { key: "lateFee", label: "Late-payment terms (optional)", type: "text", value: pf.lateFee, help: "Only what you have agreed with brands, for example: 1.5% per month on balances more than 14 days overdue." }
    ], "Save", function (v) {
      if (!/^\d+(\.\d{1,2})?$/.test(v.taxRate || "0")) return "Tax rate: enter a number like 0, 8 or 8.25.";

      Object.assign(pf, v); saveAndRender("Invoice details saved.");
    });
  }

  /* The invoice as a document: print or save as PDF, download, or copy as text. */
  function invoiceView(id) {
    var f = D.findInvoice(id);

    if (!f || !f.d[role].local) return head("Invoice not found", "It may have been removed, or it belongs to the other workspace.", '<a class="ccx-btn ghost" href="#/deal-room/' + key + '">Back</a>');

    var h = '<a class="ccx-back" href="#/deal-room/' + (role === "creator" ? "earnings" : "agreements") + '">' + (role === "creator" ? "Earnings and Invoices" :
"Agreements") + "</a>";

    h += '<div class="ccx-actions ccx-doc-actions">' + U.btn("Download PDF", "inv-pdf", { inv: id }) + U.btn("Print", "inv-print", { inv: id }, "ghost") +
U.btn("Download HTML", "inv-download", { inv: id }, "ghost") + U.btn("Copy as text", "inv-copy", { inv: id }, "ghost") + '<a class="ccx-btn ghost" href="' +
D.dealHref(role, f.d.id) + '">Open agreement</a></div>';

    return h + D.invoiceDoc(f.d, f.i);
  }

  function invoiceHTML(id) {
    var f = D.findInvoice(id), css = "body{font:14px/1.5 Inter,system-ui,sans-serif;color:#20282C;background:#F5F8F7;max-width:720px;margin:32px auto;padding:0 24px}h2{font:600 28px Newsreader,Georgia,serif;color:#123B40;margin:0 0 8px}header{display:flex;justify-content:space-between;gap:24px;border-bottom:1px solid #85CED1;padding-bottom:16px;margin-bottom:16px}dl{margin:0}dl div{display:flex;gap:12px;justify-content:space-between}dt{color:#397D80}dd{margin:0}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{text-align:left;padding:8px 0;border-bottom:1px solid #85CED1}.num{text-align:right}.ccx-muted{color:#397D80;font-size:12px}.ccx-form-note{display:none}";

    return "<!doctype html><html><head><meta charset=\"utf-8\"><title>Invoice " + esc(f.i.number) + "</title><style>" + css + "</style></head><body>" +
D.invoiceDoc(f.d, f.i) + "</body></html>";
  }

  /* ---------- Rights (both roles) ---------- */

  function rightsView() {
    var all = deals().map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.d.closed !== "cancelled"; });

    function usage(t) { return [t.usageOrganic ? "Organic" : "", t.usagePaid ? "Paid ads" : "", t.whitelisting ? "Whitelisting" : ""].filter(Boolean).join(", ")
|| "No usage granted"; }

    if (role === "creator") {
      /* Creator layout: a dated list, soonest expiry first, each with what it protects. */
      var dated = all.filter(function (x) { return x.r.end; }).sort(function (a, b) { return a.r.end < b.r.end ? -1 : 1; });

      var waiting = all.filter(function (x) { return !x.r.start; });

      var soon = dated.filter(function (x) { return x.r.daysLeft >= 0 && x.r.daysLeft <= 30; });

      var h = head(soon.length ? plural(soon.length, "licence") + " end in the next 30 days" : "Your licences", "Which usage rights are expiring? Each end date is a chance to negotiate a renewal fee. Deal Room tracks what was agreed; it does not detect or block other use.", "", { byline: dateline() });

      h += '<section class="ccx-section"><h2>By end date</h2>' + (dated.length ? '<ol class="ccx-timeline">' + dated.map(function (x) {
        var t = x.r.terms;

        return '<li><time datetime="' + esc(x.r.end) + '">' + esc(U.date(x.r.end).replace(/, \d{4}$/, "")) + "<span" + (x.r.daysLeft < 0 ? ' class="late"' : "")
+ ">" + esc(x.r.daysLeft < 0 ? "ended " + U.rel(x.r.end) : U.rel(x.r.end)) + '</span></time><div><p class="ccx-muted">' + esc(x.r.label) + "</p>" +
dealLink(x.d) + tag(x.d) + '<p class="ccx-muted">' + esc(x.d.business.name + ", " + usage(t) + (t.channels ? " on " + t.channels : "") + (t.exclusivityMonths ?
", exclusive " + (t.exclusivityCategory || "") + " to " + U.date(x.r.exclusivityEnd) : "") + ", AI and likeness: " + ({ none: "not permitted", approval:
"with approval", permitted: "permitted" }[t.aiLikeness] || "not stated")) + "</p>" +
          '<div class="ccx-item-acts">' + U.btn("Propose renewal", "deal-renew", { id: x.d.id }, "small ghost") + "</div></div></li>";
      }).join("") + "</ol>" : '<p class="ccx-empty">No licences have started yet.</p>') + "</section>";

      if (waiting.length) h += '<section class="ccx-section"><h2>Not active yet</h2><ul class="ccx-list">' + waiting.map(function (x) { return "<li><span>" +
dealLink(x.d) + '<span class="ccx-muted">' + esc(x.d.business.name + ", " + usage(x.r.terms) + (x.r.terms.usageMonths ? ", " + x.r.terms.usageMonths + " months" : "")) + "</span></span>" + U.pill(x.r.label) + "</li>"; }).join("") + "</ul></section>";

      return h;
    }

    /* Business layout: a dated table with expiry alerts, filterable. */
    var f = filt("rights", "all");

    var rows = all.filter(function (x) {
      if (f === "all") return true; if (f === "expiring") return x.r.label === "Expiring"; if (f === "active") return x.r.label === "Active"; if (f ===
"expired") return x.r.label === "Expired"; return !x.r.start;
    }).sort(function (a, b) { return (a.r.end || "9999") < (b.r.end || "9999") ? -1 : 1; });

    var h2 = head("Rights and Renewals", "Can I use this content in paid advertising, where, and until when?", "", {});

    h2 += U.filterBar("rights", [["all", "All"], ["expiring", "Expiring in 30 days"], ["active", "Active"], ["expired", "Expired"], ["pending", "Not active yet"]], f);

    h2 += U.table([{ label: "Ends" }, { label: "Alert" }, { label: "Deal and creator" }, { label: "Usage and channels" }, { label: "Exclusivity" }, { label: "AI and likeness" }, { label: "" }], rows.map(function (x) {
      var t = x.r.terms, tone = x.r.label === "Expiring" || x.r.label === "Expired" ? "warn" : x.r.label === "Active" ? "completed" : "";

      return [x.r.end ? esc(U.date(x.r.end)) + '<div class="ccx-muted">' + esc(U.rel(x.r.end)) + "</div>" : '<span class="ccx-muted">' + (t.usageMonths ?
t.usageMonths + " months once active" : "—") + "</span>", U.pill(x.r.label, tone), dealLink(x.d) + tag(x.d) + '<div class="ccx-muted">' + esc(x.d.creator.name)
+ "</div>", esc(usage(t)) + (t.channels ? '<div class="ccx-muted">' + esc(t.channels) + "</div>" : ""),
        t.exclusivityMonths ? esc(t.exclusivityMonths + " mo" + (t.exclusivityCategory ? ", " + t.exclusivityCategory : "")) : "None", esc({ none: "Not permitted", approval: "With approval", permitted: "Permitted" }[t.aiLikeness] || "Not stated"), x.r.start ? U.btn("Propose renewal", "deal-renew", { id: x.d.id
}, "small ghost") : ""];
    }), "No agreed usage rights yet. Rights appear once both parties accept the same version.");

    h2 += '<p class="ccx-muted">A renewal is a new version of the agreement with a longer licence and its fee. Deal Room tracks agreed rights; it does not detect or block use outside them.</p>';

    return h2;
  }

  /* =====================================================================
     BUSINESS
     ===================================================================== */

  /* Business layout: the pipeline as a band across the page, then a dense table.
     The "Needs a decision" band count comes from the store's single source, so it always
     matches the cover total. */
  function band() {
    var list = deals();

    return '<nav class="ccx-band" aria-label="Agreement pipeline">' + GROUPS.map(function (g) {
      var ds = g[0] === "open" ? S.needsDecisionList(role) : list.filter(function (d) { return g[2].indexOf(S.status(d).key) > -1; });

      var amt = ds.reduce(function (t, d) { var m = S.money(d); return t + (g[0] === "open" ? m.potential : m.contracted); }, 0);

      var on = key === "agreements" && filt("group", "all") === g[0];

      return '<button type="button" data-act="band" data-value="' + g[0] + '" aria-pressed="' + on + '"><span class="ccx-band-label">' + esc(g[1]) +
'</span><span class="ccx-band-n">' + ds.length + '</span><span class="ccx-band-amt">' + (g[0] === "closed" ? "&nbsp;" : S.fmt(amt) + (g[0] === "open" ? " proposed" : "")) + "</span></button>";
    }).join("") + "</nav>";
  }

  function creatorHistory(name) {
    var ds = deals().filter(function (d) { return d.creator.name.toLowerCase() === name.toLowerCase(); });

    var done = ds.filter(function (d) { return S.status(d).key === "completed"; });

    var timed = ds.map(S.onTime).filter(function (x) { return x !== null; });

    var first = ds.filter(function (d) { return d.drafts.length && d.drafts[0].status !== "pending"; });

    var last = ds.filter(function (d) { return S.agreed(d); }).slice(-1)[0];

    return { deals: ds, done: done.length, timed: timed.length, onTime: timed.filter(Boolean).length, first: first.length, firstOk: first.filter(function (d) {
return d.drafts[0].status === "approved"; }).length, lastRate: last ? S.money(last).contracted : 0 };
  }

  function rehireCandidates() {
    return st().business.roster.map(function (r) { var hi = creatorHistory(r.name); return { name: r.name, done: hi.done, ok: hi.timed > 0 && hi.onTime ===
hi.timed }; }).filter(function (x) { return x.done > 0 && x.ok; });
  }

  /* Business overview: decisions first, then the pipeline, job posts, renewals and creators worth hiring again.
     No campaign execution here — job posts and agreements are the tracking surface. */
  function businessOverview() {
    var b = st().business, rowsA = decisionRows(), list = deals(), up = comingUpRows();

    var openPosts = (b.jobPosts || []).filter(function (j) { return j.status !== "Closed"; });

    cover.title = S.displayName("business") || "Your business";

    var h = '<section class="ccx-block"><header class="ccx-sec-head"><h2>Needs a decision</h2>' + U.btn("New offer", "new-deal", {}, "small") + "</header>" +
(rowsA.length ? '<ol class="ccx-posts ccx-card">' + rowsA.map(decisionRow).join("") + "</ol>" : '<p class="ccx-empty">Nothing needs a decision. Offers waiting for your acceptance appear here.</p>') + "</section>";

    h += '<section class="ccx-block"><header class="ccx-sec-head"><h2>Coming up</h2><a href="#/deal-room/agreements">Agreements</a></header>' + (up.length ?
'<ol class="ccx-posts ccx-card">' + up.map(function (r) { return '<li class="ccx-post"><span class="ccx-avatar" aria-hidden="true">' +
esc(initials(r.d.creator.name)) + '</span><div><p class="ccx-muted">' + esc(U.date(r.at).replace(/, \d{4}$/, "")) + "</p>" + dealLink(r.d, r.d.creator.name +
", " + r.d.title) + tag(r.d) + '<p class="ccx-muted">' + esc(r.text) + '</p></div><a class="ccx-btn small ghost" href="' + D.dealHref(role, r.d.id) +
'">Open</a></li>'; }).join("") + "</ol>" : '<p class="ccx-empty">Nothing dated in the next 7 days. Drafts in review, deliveries and invoices due soon appear here.</p>') + "</section>";

    h += '<section class="ccx-block"><header class="ccx-sec-head"><h2>Pipeline</h2><a href="#/deal-room/agreements">Agreements</a></header>' + band() +
"</section>";

    h += '<section class="ccx-block"><header class="ccx-sec-head"><h2>Job posts</h2><span>' + U.btn("New job post", "new-job-post", {}, "small ghost") + ' <a href="#/deal-room/job-posts">All job posts</a></span></header>';

    h += openPosts.length ? '<div class="ccx-posts-grid">' + openPosts.slice(0, 4).map(jobPostCard).join("") + "</div>" : '<p class="ccx-empty">No open job posts. A job post holds the brief that applications and offers draw from.</p>';

    h += "</section>";

    h += '<p class="ccx-muted">Pricing: your first brief is free. After that, a Single Campaign is $149 US / ₹1,999 India. Creators always use Deal Room free.</p>';

    var ren = list.map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.r.end && x.r.daysLeft <= 60 && x.r.daysLeft >=
-30; }).sort(function (a, c) { return a.r.end < c.r.end ? -1 : 1; });

    var re = rehireCandidates();

    h += '<div class="ccx-posts-grid"><section class="ccx-card"><header class="ccx-card-head"><h2>Renewals</h2><a href="#/deal-room/rights">Rights and Renewals</a></header>' + (ren.length ? '<dl class="ccx-ledger ccx-plain">' + ren.map(function (x) { return "<div><dt>" + dealLink(x.d, x.d.creator.name) +
"<span>" + esc(x.d.title + ", paid ads " + (x.r.terms.usagePaid ? "licensed" : "not licensed")) + "</span></dt><dd>" + esc(x.r.daysLeft < 0 ? "Expired " +
U.rel(x.r.end) : "Ends " + U.date(x.r.end).replace(/, \d{4}$/, "")) + "</dd></div>"; }).join("") + "</dl>" : '<p class="ccx-empty">No licences end in the next 60 days.</p>') + "</section>";

    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Hire again</h2><a href="#/deal-room/shortlist">Shortlist</a></header>' + (re.length ?
'<dl class="ccx-ledger ccx-plain">' + re.map(function (r) { return "<div><dt>" + esc(r.name) + "<span>" + esc(plural(r.done, "completed collaboration")) +
"</span></dt><dd>Every first draft on time</dd></div>"; }).join("") + "</dl>" : '<p class="ccx-empty">Creators appear here after a completed collaboration with on-time first drafts.</p>') + "</section></div>";

    return h;
  }

  /* ---------- Business: Job Posts ---------- */

  function jobPostCard(j) {
    var apps = S.applicantsFor(j.id).length;

    var short = S.shortlistedFor("business").filter(function (d) { return d.jobPostId === j.id; }).length;

    return '<article class="ccx-post-card"><p class="ccx-muted">' + esc(j.status || "Open") + " job post" + tag(j) + '</p><h3><a href="#/deal-room/job-posts/'
+ esc(j.id) + '">' + esc(j.title) + '</a></h3><p class="ccx-muted">' + esc(j.brief || "") + '</p><div class="ccx-post-meta"><span>' + esc(j.deliverables || "")
+ '</span><span>' + (j.feeCents ? S.fmt(j.feeCents) : "Fee to agree") + '</span><span class="ccx-due">' + (j.deadline ? "Deliver by " + U.date(j.deadline) :
"No deadline") + "</span></div>" +
      '<p class="ccx-muted">' + plural(apps, "application") + (short ? ", " + plural(short, "shortlisted creator").replace("creators", "creators") : "") +
"</p>" + '<div class="ccx-item-acts">' + U.btn("Edit", "job-post-edit", { id: j.id }, "small ghost") + (j.status === "Closed" ? U.btn("Reopen", "job-post-reopen",
{ id: j.id }, "small ghost") : U.btn("Close", "job-post-close", { id: j.id }, "small ghost")) + "</div></article>";
  }

  function jobPosts() {
    var b = st().business, f = filt("status", "all");

    var list = (b.jobPosts || []).filter(function (j) { return f === "all" || j.status === f; });

    var h = head("Job Posts", "What do you need made, and by when? One brief per job; applications and offers draw from it.", U.btn("New job post",
"new-job-post"), { byline: dateline() });

    h += U.filterBar("status", [["all", "All"], ["Open", "Open"], ["Closed", "Closed"]], f);

    h += list.length ? '<div class="ccx-posts-grid">' + list.map(jobPostCard).join("") + "</div>" : '<p class="ccx-empty">No job posts yet. Your first brief is free; after that, a Single Campaign is $149 US / ₹1,999 India.</p>';

    return h;
  }

  function jobPostDetail(j) {
    var apps = S.applicantsFor(j.id);

    var h = '<a class="ccx-back" href="#/deal-room/job-posts">All job posts</a>' + head(j.title, j.brief || "", U.btn("Edit brief", "job-post-edit", { id:
j.id }, "ghost") + U.btn("New offer for this job", "new-deal", {}, ""), { byline: dateline() });

    h += U.strip([
      { label: "Fee", value: j.feeCents ? S.fmt(j.feeCents) : "To agree", note: j.deliverables || "Deliverables to agree" },
      { label: "Applications", value: String(apps.length), note: "Creators who applied" },
      { label: "Shortlisted", value: String(apps.filter(function (d) { return d.shortlisted; }).length), note: "Picked out for an offer" },
      { label: "Deadline", value: j.deadline ? U.date(j.deadline) : "—", note: j.status || "Open" }
    ]);

    h += '<section class="ccx-section"><h2>Applicants</h2>' + (apps.length ? '<ul class="ccx-list">' + apps.map(function (d) {
      var p = S.pending(d);

      return "<li><span>" + dealLink(d, d.creator.name) + tag(d) + '<span class="ccx-muted">' + esc(d.title + ", " + (p ? S.fmt(S.termsTotal(p.terms)) +
" proposed" : "no terms yet") + ", " + S.status(d).label) + "</span></span>" + U.pill(S.status(d).label, S.status(d).key) +
(d.shortlisted ? " " + U.pill("Shortlisted", "completed") : "") + '<span class="ccx-item-acts">' + (d.shortlisted ? U.btn("Remove from shortlist",
"applicant-unshortlist", { id: d.id }, "small ghost") : U.btn("Shortlist", "applicant-shortlist", { id: d.id }, "small ghost")) + U.btn("Send offer",
"deal-propose", { id: d.id }, "small ghost") + "</span></li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">No applications for this job yet.</p>') + "</section>";

    return h;
  }

  function jobPostForm(j) {
    var b = st().business, isNew = !j;

    j = j || { title: "", brief: "", deliverables: "", feeCents: 0, deadline: "", status: "Open" };

    U.form(isNew ? "New job post" : "Edit job post", "Your first brief is free. After that, a Single Campaign is $149 US / ₹1,999 India.", [
      { key: "title", label: "Job title", type: "text", value: j.title, required: true },
      { key: "brief", label: "Brief", type: "textarea", value: j.brief, required: true, help: "What should the creator make, for whom, and to what standard?" },
      { key: "deliverables", label: "Deliverables", type: "text", value: j.deliverables, help: "For example: 1 video, 30 seconds, vertical." },
      { key: "feeCents", label: "Fee ($)", type: "money", value: j.feeCents, half: true },
      { key: "deadline", label: "Deliver by", type: "date", value: j.deadline, half: true },
      { key: "status", label: "Status", type: "select", options: ["Open", "Closed"], value: j.status, half: true }
    ], "Save", function (v) {
      if (isNew) b.jobPosts.unshift(Object.assign({ id: S.uid("job"), createdOn: S.today() }, v));

      else Object.assign(j, v);

      saveAndRender("Saved.");
    });

    if (!isNew) addRemove(function () { crudRemove(b.jobPosts, j.id); saveAndRender("Removed."); });
  }

  /* Adds a Remove control to the open dialog for existing records. */
  function addRemove(fn) {
    var acts = document.querySelector(".ccx-dlg-actions"); if (!acts) return;

    var b = document.createElement("button"); b.type = "button"; b.className = "ccx-btn ghost ccx-left"; b.textContent = "Remove";

    b.addEventListener("click", function () { U.closeModal(); fn(); });

    acts.insertBefore(b, acts.firstChild);
  }

  /* ---------- Business: Applicants / Shortlist / Agreements ---------- */

  function applicants() {
    var q = (filters[role + ":q"] || "").toLowerCase();

    var list = S.applicantsFor().filter(function (d) { return d.business.local && (!q || (d.title + " " + d.creator.name).toLowerCase().indexOf(q) > -1); });

    var h = head("Applicants", "Who applied, for which job, and who is worth an offer?", U.btn("New offer", "new-deal"), { byline: dateline() });

    h += '<input class="ccx-search" type="search" name="q" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Search by title or creator" aria-label="Search applicants" value="' + esc(filters[role + ":q"] || "")
+ '" data-search="q">';

    h += U.table([{ label: "Applicant" }, { label: "Job post" }, { label: "Stage" }, { label: "Proposed", num: true }, { label: "" }], list.map(function (d) {
      var p = S.pending(d), s = S.status(d), job = jobPostOf(d.jobPostId);

      return ["<b>" + esc(d.creator.name) + "</b>" + tag(d) + '<div class="ccx-muted">' + esc(d.title) + "</div>", job ? '<a href="#/deal-room/job-posts/' +
esc(job.id) + '">' + esc(job.title) + "</a>" : '<span class="ccx-muted">No job post</span>', U.pill(s.label, s.key) + (d.shortlisted ? " " +
U.pill("Shortlisted", "completed") : ""), p ? S.fmt(S.termsTotal(p.terms)) : "—",
        (d.shortlisted ? U.btn("Remove from shortlist", "applicant-unshortlist", { id: d.id }, "small ghost") : U.btn("Shortlist", "applicant-shortlist", { id:
d.id }, "small ghost")) + U.btn("Send offer", "deal-propose", { id: d.id }, "small ghost") + U.btn("Message", "deal-message", { id: d.id }, "small ghost")];
    }), deals().length ? "No applicants match this filter." : "No applications yet. Applications arrive when creators apply to your job posts.");

    return h;
  }

  function shortlist() {
    var list = S.shortlistedFor("business");

    var h = head("Shortlist", "The creators already confirmed on budget, deadline and ad-usage terms — ready for an offer.", U.btn("New offer", "new-deal"),
{ byline: dateline() });

    h += '<section class="ccx-section">' + (list.length ? '<ul class="ccx-list">' + list.map(function (d) {
      var p = S.pending(d), job = jobPostOf(d.jobPostId);

      return "<li><span>" + dealLink(d, d.creator.name) + tag(d) + '<span class="ccx-muted">' + esc(d.title + (job ? ", " + job.title : "") + ", " +
(p ? S.fmt(S.termsTotal(p.terms)) + " proposed" : "no terms yet") + ", " + S.status(d).label) + "</span></span>" + '<span class="ccx-item-acts">' +
U.btn("Send offer", "deal-propose", { id: d.id }, "small ghost") + U.btn("Message", "deal-message", { id: d.id }, "small ghost") +
U.btn("Remove from shortlist", "applicant-unshortlist", { id: d.id }, "small ghost") + "</span></li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">Your shortlist is empty. Shortlist an applicant and they appear here, ready for an offer.</p>') + "</section>";

    return h;
  }

  /* Business tracker: the pipeline as a band across the page, then a dense table. */
  function agreements() {
    var f = filt("group", "all"), q = (filters[role + ":q"] || "").toLowerCase();

    var list = deals().filter(function (d) {
      var k = S.status(d).key, g = GROUPS.filter(function (x) { return x[2].indexOf(k) > -1; })[0];

      return (f === "all" || (g && g[0] === f)) && (!q || (d.title + " " + them(d)).toLowerCase().indexOf(q) > -1);
    });

    var h = head("Agreements", "Every negotiation, Digital Handshake, milestone and payment obligation, from offer to repeat hire.", U.btn("New offer",
"new-deal"), {});

    h += band();

    h += '<div class="ccx-toolbar">' + U.filterBar("group", [["all", "All stages"]].concat(GROUPS.map(function (g) { return [g[0], g[1]]; })), f) + '<input class="ccx-search" type="search" name="q" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Search by title or creator" aria-label="Search agreements" value="' + esc(filters[role + ":q"] || "") + '" data-search="q"></div>';

    h += U.table([{ label: "Deal and creator" }, { label: "Job post" }, { label: "Stage" }, { label: "Next step" }, { label: "Committed", num: true }, { label:
"Delivery" }], list.map(function (d) {
      var s = S.status(d), m = S.money(d), a = S.agreed(d), p = S.pending(d), ns = D.nextStep(d, role), job = jobPostOf(d.jobPostId);

      return [dealLink(d) + tag(d) + '<div class="ccx-muted">' + esc(them(d)) + "</div>", job ? esc(job.title) : "—", U.pill(s.label, s.key), esc(ns.text), a ?
S.fmt(m.contracted) : '<span class="ccx-muted">' + (p ? S.fmt(S.termsTotal(p.terms)) + " proposed" : "—") + "</span>", a && a.terms.deadline ?
esc(U.date(a.terms.deadline)) : "—"];
    }), deals().length ? "No agreements match this filter." : "No agreements yet. Send an offer to a creator to start one.");

    return h;
  }

  /* ---------- Messages (both roles): the thread index fills its column ---------- */

  function messagesView() {
    var list = deals().filter(function (d) { return (d.messages && d.messages.length) || S.agreed(d) || S.pending(d); }).sort(function (a, b) {
      var la = (a.messages && a.messages.length ? a.messages[a.messages.length - 1].at : (a.events.length ? a.events[a.events.length - 1].at : ""));

      var lb = (b.messages && b.messages.length ? b.messages[b.messages.length - 1].at : (b.events.length ? b.events[b.events.length - 1].at : ""));

      return la < lb ? 1 : -1;
    });

    var h = head("Messages", "One thread per collaboration. Contact details stay private until you both accept the same terms and each of you chooses to share.",
"", { byline: dateline() });

    h += '<section class="ccx-card ccx-thread-pane"><div class="ccx-thread-list">' + (list.length ? list.map(function (d) {
      var last = d.messages && d.messages.length ? d.messages[d.messages.length - 1] : null;

      return '<div class="ccx-thread"><span class="ccx-avatar" aria-hidden="true">' + esc(initials(them(d))) + '</span><div><a href="#/deal-room/messages">' +
esc(them(d) + ", " + d.title) + "</a>" + '<p class="ccx-muted">' + esc(last ? last.text : "No messages yet — the agreed terms are shown at the top of the thread.") + "</p></div>" + U.btn("Open thread", "thread-open", { id: d.id }, "small ghost") + "</div>";
    }).join("") : '<p class="ccx-empty">No conversations yet. Message threads open from an agreement, an application or the shortlist.</p>') +
'</div><p class="ccx-card-foot ccx-muted">Full threads, with the agreed terms and contact sharing at the top, live in Messages.</p></section>';

    return h;
  }

  /* ---------- sample records (opt-in, one-step removal) ---------- */

  /* Sample records (opt-in, one-step removal). Samples live only in the current
     account's namespaced store — never a device-wide shared sample store. */
  function loadSamples() {
    var c = st().creator, b = st().business;

    var job = { id: S.uid("job"), title: "Launch video for a skincare serum", brief: "One 30-second vertical video showing the serum in a morning routine.",
deliverables: "1 video, 30 seconds, vertical", feeCents: 25000, deadline: S.addDays(S.today(), 21), status: "Open", createdOn: S.today(), sample: true };

    b.jobPosts.unshift(job);

    var d1 = S.newDeal({ title: job.title, origin: "application", creatorName: S.partyName("creator"), creatorLocal: true, businessName: "Sample Skincare Co.",
businessLocal: false, jobPostId: job.id, sample: true });

    S.propose(d1, Object.assign(D.emptyTerms(), { deliverables: job.deliverables, feeCents: 25000, deadline: job.deadline }), "creator", false);

    st().deals.unshift(d1);

    var d2 = S.newDeal({ title: "Three winter outfit videos", origin: "invitation", creatorName: S.partyName("creator"), creatorLocal: true,
businessName: S.partyName("business"), businessLocal: true, sample: true });

    S.propose(d2, Object.assign(D.emptyTerms(), { deliverables: "3 videos, 30 seconds each", feeCents: 40000, deadline: S.addDays(S.today(), 10) }),
"creator", false);

    S.accept(d2, "business", true);

    st().deals.unshift(d2);

    saveAndRender("Sample records loaded. They are marked “sample” in lists.");
  }

  function clearSamples() {
    st().deals = st().deals.filter(function (d) { return !d.sample; });

    st().business.jobPosts = (st().business.jobPosts || []).filter(function (j) { return !j.sample; });

    ["brands", "services", "content", "templates", "social"].forEach(function (k) { st().creator[k] = (st().creator[k] || []).filter(function (x) { return
!x.sample; }); });

    st().business.roster = (st().business.roster || []).filter(function (x) { return !x.sample; });

    saveAndRender("Sample records removed.");
  }

  function capForm() {
    var c = st().creator;

    U.form("Change capacity", "How many pieces of agreed work can you deliver per week?", [
      { key: "capacityPerWeek", label: "Pieces per week", type: "int", value: c.capacityPerWeek, required: true }
    ], "Save", function (v) {
      if (v.capacityPerWeek < 1) return "Capacity must be at least 1 piece per week.";

      c.capacityPerWeek = v.capacityPerWeek;

      saveAndRender("Capacity saved.");
    });
  }

  /* ---------- cover, tabs, render ---------- */

  function coverTotals() {
    var list = deals(), t = moneyTotals(list);

    if (role === "business") {
      return [
        ["Decisions waiting", String(S.needsDecisionList("business").length)],
        ["Open job posts", String((st().business.jobPosts || []).filter(function (j) { return j.status !== "Closed"; }).length)],
        ["Applicants", String(S.applicantsFor().filter(function (d) { return d.business.local; }).length)],
        ["Shortlisted", String(S.shortlistedFor("business").length)],
        ["Agreed", String(list.filter(function (d) { return S.agreed(d) && !d.closed; }).length)]
      ];
    }

    /* Creator cover: offers waiting for YOUR answer — a pending version you have not accepted yet.
       (The business cover uses the shared needsDecisionList; the creator has no pipeline band.) */
    var offers = list.filter(function (d) { var p = S.pending(d); return p && !p.accepted.creator && !d.closed; }).length;

    var lic = list.map(function (d) { return S.rights(d); }).filter(function (x) { return x && x.end && x.daysLeft >= 0 && x.daysLeft <= 60; }).length;

    return [
      ["Offers waiting", String(offers)],
      ["Agreed work", String(list.filter(function (d) { return S.agreed(d) && !d.closed; }).length)],
      ["Shortlisted", String(S.shortlistedFor("creator").length)],
      ["Overdue", t.overdue ? S.fmt(t.overdue) : "$0"],
      ["Licences ending", String(lic)]
    ];
  }

  function coverHtml() {
    var name = S.displayName(role), totals = coverTotals();

    var label = role === "creator" ? "Creator" : "Business";

    return '<div class="ccx-cover"><div class="ccx-cover-in"><p class="ccx-muted">Deal Room, ' + esc(label) + '</p><div class="ccx-id"><span class="ccx-avatar large" aria-hidden="true">' + esc(initials(name || "?")) + '</span><div><h1>' + esc(cover.title || name || (role === "creator" ? "Your studio" :
"Your business")) + '</h1><p class="ccx-cover-line">' + esc(role === "creator" ? "Your applications, agreed work and approvals in one place." : "Your job posts, applicants, shortlist and approvals in one place.") + "</p></div></div>" +
      '<dl class="ccx-totals">' + totals.map(function (x) { return "<div><dt>" + esc(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd></div>"; }).join("") + "</dl>" +
      '<nav class="ccx-tabs" aria-label="Deal Room sections">' + TABS[role].map(function (t) { return '<a href="#/deal-room/' + t[0] + '"' +
(t[0] === key ? ' aria-current="page"' : "") + ">" + esc(t[1]) + "</a>"; }).join("") + "</nav></div></div>";
  }

  function pageFor() {
    if (key === "invoice") return invoiceView(sub);

    if (key === "agreements" || key === "agreed-work") {
      if (sub) { var d = D.find(sub); if (!d) return head("Agreement not found", "It may have been removed, or it belongs to the other side.", ""); return
D.detail(d, role); }

      return role === "business" ? agreements() : creatorAgreedWork();
    }

    if (key === "job-posts") {
      if (sub) { var j = jobPostOf(sub); if (!j) return head("Job post not found", "It may have been removed.", ""); return jobPostDetail(j); }

      return jobPosts();
    }

    switch (key) {
      case "overview": return role === "creator" ? creatorOverview() : businessOverview();
      case "applications": return creatorApplications();
      case "shortlisted": return creatorShortlisted();
      case "applicants": return applicants();
      case "shortlist": return shortlist();
      case "messages": return messagesView();
      case "earnings": return earnings();
      case "rights": return rightsView();
      default: return role === "creator" ? creatorOverview() : businessOverview();
    }
  }

  function parseHash() {
    var h = String(location.hash || "");

    var m = h.match(/^#\/(?:deal-room|workspace)\/?(.*)$/);

    var parts = m ? m[1].split("/").filter(Boolean) : [];

    key = parts[0] || "overview";

    sub = parts[1] || "";

    var valid = TABS[role].map(function (t) { return t[0]; }).concat(["invoice", "agreements", "agreed-work"]);

    if (valid.indexOf(key) < 0) { key = "overview"; sub = ""; }
  }

  function render() {
    if (!S.state) S.load();

    role = resolveRole();

    parseHash();

    if (!mount) mount = document.getElementById("ccExtra") || document.querySelector("[data-deal-room]") || document.getElementById("dealRoom");

    if (!mount) return;

    var page = pageFor();

    mount.className = "ccx " + role;

    mount.innerHTML = coverHtml() + '<div class="ccx-page">' + banner() + page + "</div>";

    mount.querySelectorAll("[data-search]").forEach(function (el) {
      el.addEventListener("change", function () { filters[role + ":q"] = EMAIL_RE.test(String(el.value || "").trim()) ? "" : el.value; render(); });
    });
  }

  /* ---------- click dispatch: every data-act this module renders is handled here ---------- */

  function dispatch(name, el) {
    if (name === "sample-load") return loadSamples();

    if (name === "sample-clear") return clearSamples();

    if (name === "new-deal") return D.newDealForm(role);

    if (name === "new-job-post") return jobPostForm();

    if (name === "job-post-edit") { var j = jobPostOf(el.dataset.id); if (j) jobPostForm(j); return; }

    if (name === "job-post-remove") { crudRemove(st().business.jobPosts, el.dataset.id); saveAndRender("Removed."); return; }

    if (name === "job-post-close" || name === "job-post-reopen") {
      var jj = jobPostOf(el.dataset.id); if (!jj) return;

      jj.status = name === "job-post-close" ? "Closed" : "Open";

      saveAndRender(jj.status === "Closed" ? "Job post closed." : "Job post reopened.");

      return;
    }

    if (name === "applicant-shortlist" || name === "applicant-unshortlist") {
      var d = D.find(el.dataset.id); if (!d) return;

      S.setShortlisted(d, name === "applicant-shortlist");

      saveAndRender(name === "applicant-shortlist" ? "Shortlisted." : "Removed from shortlist.");

      return;
    }

    if (name === "thread-open") {
      if (root.CCBridge) root.CCBridge.openDealThread(el.dataset.id);

      else location.hash = "#/messaging";

      return;
    }

    if (name === "cap-edit") return capForm();

    if (name === "profile-edit") return profileForm();

    if (name === "band") { filters[role + ":agreements:group"] = el.dataset.value; location.hash = "#/deal-room/agreements"; render(); return; }

    if (name === "filter") { filters[role + ":" + key + ":" + el.dataset.filter] = el.dataset.value; render(); return; }

    if (name === "inv-export") {
      var rows = [["Invoice", "Deal", "Business / Creator", "Amount", "Due", "Status"]];

      allInvoices(deals()).forEach(function (x) {
        rows.push([x.i.number, x.d.title, x.d.business.name, S.fmt(x.i.amountCents), x.i.dueOn, x.i.confirmedOn ? "Received" : x.i.reportedOn ? "Reported paid" :
"Unpaid"]);
      });

      U.download("deal-room-invoices.csv", U.csv(rows));

      return;
    }

    if (name === "inv-pdf" || name === "inv-print") {
      var f = D.findInvoice(el.dataset.inv); if (!f) return;

      var w = window.open("", "_blank");

      if (!w) { notice = "Allow pop-ups to print this invoice."; render(); return; }

      w.document.write(invoiceHTML(el.dataset.inv));

      w.document.close();

      w.focus();

      setTimeout(function () { w.print(); }, 300);

      return;
    }

    if (name === "inv-download") { U.download("invoice-" + el.dataset.inv + ".html", invoiceHTML(el.dataset.inv), "text/html"); return; }

    if (name === "inv-copy") {
      var f2 = D.findInvoice(el.dataset.inv); if (!f2) return;

      U.copy(D.invoiceText(f2.d, f2.i)).then(function (ok) { notice = ok ? "Invoice copied." : "Copy failed in this browser."; render(); });

      return;
    }

    /* Deal actions (propose/accept/ship/receive/draft/review/invoice/report/confirm/chase/
       cancel/dispute/reopen/renew/message) and invoice actions live in cc-deals.js. */
    if (name.indexOf("deal-") === 0 || name.indexOf("inv-") === 0) return D.act(name, el, role);
  }

  function bind() {
    if (root.__ccBound) return;

    root.__ccBound = true;

    document.addEventListener("click", function (e) {
      var el = e.target.closest && e.target.closest("[data-act]");

      if (!el || !mount || !mount.contains(el)) return;

      dispatch(el.dataset.act, el);
    });

    window.addEventListener("hashchange", render);

    window.addEventListener("cc:role", function (e) { if (e && e.detail && e.detail.role) { root.workspaceRole = e.detail.role; render(); } });

    /* Account change: discard the previous account's in-memory state and load ONLY the
       new account's namespaced store. The app shell fires this on sign-in, sign-out
       (detail.uid empty) and account switch. */
    window.addEventListener("cc:account", function (e) { S.setAccount(e && e.detail ? e.detail.uid : ""); render(); });
  }

  root.CC = {
    refresh: render,
    render: render,
    setRole: function (r) { root.workspaceRole = r; render(); },
    get role() { return role; },
    get key() { return key; }
  };

  bind();

  render();

})(window);
