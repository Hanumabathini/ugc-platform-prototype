/* Creator Hub Deal Room: the desk pages on the REAL shared record.

   For a signed-in account whose shared record answers (Supabase, the reviewed
   ugc-platform schema), these Deal Room pages read real records only:

     overview       pipeline, waiting on you, next 14 days, recent decisions
     deals          every real collaboration and its stage, next date and turn
     calendar       milestones from signed terms and payment obligations
     payments       obligations, brand-reported payments, creator receipts
     usage-rights   licence clocks from the signed usage terms
     analytics      charts computed from the records above, with sources
     team           the brand's roster (org_team())

   Reads go through window.DealData.live; row-level security decides what this
   account can see. Actions (terms, chat, delivery V1/V2, payment report and
   receipt, work card, rehire) stay in the connected workroom
   (#/deal-room/live/<briefId>/<creatorId>, js/deal-live.js), where every write
   is a server function that re-checks role and state.

   Sample walkthrough records never appear here: real accounts see real records
   only. When the shared record is unavailable (signed out, not configured,
   offline), the Deal Room falls back to the browser-only demo pages, labelled. */
(function (root) {
  "use strict";

  var U = root.CCUI;
  function esc(s) { return U ? U.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function L() { return root.DealData && root.DealData.live; }

  var PAGES = { "": 1, deals: 1, calendar: 1, payments: 1, "usage-rights": 1, analytics: 1, team: 1 };
  var STAGES = [
    { key: "applied", label: "Applied or invited" },
    { key: "offered", label: "Terms on the table" },
    { key: "progress", label: "In progress" },
    { key: "submitted", label: "Submitted" },
    { key: "revision", label: "In revision" },
    { key: "approved", label: "Approved" },
    { key: "reported", label: "Payment reported" },
    { key: "paid", label: "Paid and confirmed" }
  ];
  var ROLE_TEXT = {
    owner: ["Owner", "Signs terms, records payments, manages the team."],
    admin: ["Admin", "Signs terms and records payments."],
    member: ["Member", "Prepares terms, reviews deliveries, messages creators."],
    viewer: ["Viewer", "Reads the record; cannot act."]
  };

  /* mode: null (unknown), "real" or "local" for this page load. */
  var state = { mode: null, data: null, pending: null };

  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function iso(d) { if (!d) return ""; return String(d).slice(0, 10); }
  function addDays(isoDate, n) { var d = new Date(isoDate + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d.toISOString()); }
  function daysBetween(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5); }
  function money(minor, cur) {
    if (minor == null) return "";
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD" }).format(Number(minor) / 100); } catch (e) { return (Number(minor) / 100).toFixed(2) + " " + (cur || ""); }
  }
  function day(d) { if (!d) return ""; var x = new Date(String(d).length === 10 ? d + "T12:00:00" : d); return isNaN(x) ? String(d) : x.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); }
  function stamp(d) { if (!d) return ""; var x = new Date(d); return isNaN(x) ? String(d) : x.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }); }
  function pill(t, tone) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '">' + esc(t) + "</span>"; }
  function q(query) { var o = {}; String(query || "").split("&").forEach(function (kv) { if (!kv) return; var p = kv.split("="); o[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || "").replace(/\+/g, " ")); }); return o; }
  function workroom(r) { return "#/deal-room/live/" + encodeURIComponent(r.brief_id) + "/" + encodeURIComponent(r.creator_id); }

  /* ---------------- load and normalise ---------------- */

  function load() {
    if (state.pending) return state.pending;
    var l = L();
    if (!l) return Promise.resolve(null);
    state.pending = l.available().then(function (ok) {
      if (!ok) return null;
      return l.deals().then(function (list) {
        if (!Array.isArray(list)) return null; // not the real schema (e.g. a test stub)
        return l.me().then(function (me) {
          var rows = list.slice(0, 40);
          return Promise.all([
            Promise.all(rows.map(function (row) { return l.detail(row).catch(function (e) { return { row: row, error: e.message || "Could not read this deal." }; }); })),
            me.side === "business" ? l.orgs().catch(function () { return []; }) : Promise.resolve([])
          ]).then(function (r) {
            return { me: me, side: me.side, orgs: r[1], deals: r[0].map(normalise), total: list.length, readAt: new Date().toISOString() };
          });
        });
      });
    }).then(function (d) { state.pending = null; state.data = d; return d; }, function (e) { state.pending = null; throw e; });
    return state.pending;
  }

  function payOf(o, now) {
    var reported = 0, confirmed = 0, disputed = false, lastReport = null, lastReceipt = null;
    (o.reports || []).forEach(function (r) {
      lastReport = r;
      if (r.receipt && r.receipt.status === "confirmed") { confirmed += Number(r.amount_minor); lastReceipt = r.receipt; }
      else if (r.receipt && r.receipt.status === "disputed") { disputed = true; lastReceipt = r.receipt; }
      else reported += Number(r.amount_minor);
    });
    var amt = Number(o.amount_minor), key;
    if (confirmed >= amt) key = "confirmed";
    else if (reported > 0) key = "reported";
    else if (disputed) key = "disputed";
    else if (iso(o.due_date) < now) key = "overdue";
    else key = "due";
    var labels = { confirmed: "Confirmed received", reported: "Reported by brand, awaiting creator", disputed: "Disputed by creator", overdue: "Overdue", due: "Due" };
    return { key: key, label: labels[key], reported: reported, confirmed: confirmed, report: lastReport, receipt: lastReceipt };
  }

  function normalise(x) {
    var r = x.row, now = today();
    var d = { key: r.brief_id + "/" + r.creator_id, row: r, href: workroom(r), title: r.title, side: r.my_side,
      brand: r.org_name, creator: r.creator_name, them: r.my_side === "business" ? r.creator_name : r.org_name, error: x.error || "" };
    if (x.error) { d.stage = { key: "applied", label: "Could not be read" }; d.milestones = []; d.obligations = []; d.events = []; d.turn = ""; return d; }
    var vers = x.versions || [], subs = (x.submissions || []).slice().sort(function (a, b) { return a.round - b.round; });
    var ex = vers.filter(function (v) { return v.id === r.executed_agreement_id; })[0] || null, latest = vers[vers.length - 1] || null;
    var last = subs[subs.length - 1] || null, approved = subs.filter(function (s) { return s.review && s.review.decision === "approved"; })[0] || null;
    var obs = (x.obligations || []).filter(function (o) { return ex && o.agreement_id === ex.id; }).map(function (o) { return { o: o, pay: payOf(o, now) }; });
    d.executed = ex; d.latest = latest; d.submissions = subs; d.brief = x.brief || {}; d.summary = x.summary || null; d.work = x.work || null;
    d.currency = (ex || latest || d.brief).currency || "USD";
    d.amount = ex ? Number(ex.amount_minor) : null;
    d.signedAt = ex ? (ex.acceptances || []).reduce(function (m, a) { return a.accepted_at > m ? a.accepted_at : m; }, "") : "";
    d.approvedAt = approved && approved.review ? approved.review.created_at : (x.work && x.work.approved_at) || "";
    d.obligations = obs;

    var k;
    if (!ex) k = latest ? (latest.declines && latest.declines.length && r.latest_status === "declined" ? "offered" : "offered") : "applied";
    else if (!subs.length) k = "progress";
    else if (!last.review) k = "submitted";
    else if (last.review.decision === "changes_requested") k = "revision";
    else if (obs.length && obs.every(function (p) { return p.pay.key === "confirmed"; })) k = "paid";
    else if (obs.some(function (p) { return p.pay.reported > 0 || p.pay.confirmed > 0; })) k = "reported";
    else k = "approved";
    d.stage = STAGES.filter(function (s) { return s.key === k; })[0];
    if (!ex && latest && r.latest_status === "declined") d.stage = { key: "offered", label: "Terms declined" };

    // Whose move it is, from the record.
    var turn = "";
    if (!ex) {
      if (r.invitation_status === "pending") turn = "creator";
      else if (r.latest_turn === "business" || r.latest_turn === "creator") turn = r.latest_turn;
      else if (!latest && (r.invitation_status === "accepted")) turn = "business";
      else if (!latest && !r.invitation_status) turn = "business";
    } else if (k === "progress" || k === "revision") turn = "creator";
    else if (k === "submitted") turn = "business";
    else if (k === "reported") turn = obs.some(function (p) { return p.pay.key === "reported"; }) ? "creator" : "business";
    else if (k === "approved") turn = "business";
    d.turn = turn;

    // Milestones from the signed terms and payment obligations.
    var ms = [];
    if (ex) {
      ms.push({ date: iso(ex.production_deadline), label: "Delivery deadline", done: !!approved, source: "agreement_versions.production_deadline" });
      obs.forEach(function (p) { ms.push({ date: iso(p.o.due_date), label: (p.o.kind === "deposit" ? "Deposit" : "Fee") + " due, " + money(p.o.amount_minor, p.o.currency), done: p.pay.key === "confirmed", source: "payment_obligations.due_date" }); });
    } else if (d.brief.deadline) ms.push({ date: iso(d.brief.deadline), label: "Brief deadline", done: false, source: "brief_versions.deadline" });
    d.rights = rightsOf(ex, d.approvedAt, now);
    if (d.rights && d.rights.end) ms.push({ date: d.rights.end, label: "Paid usage ends", done: false, source: "agreement_versions.paid_usage_days" });
    ms.forEach(function (m) { m.overdue = !m.done && m.date < now; });
    d.milestones = ms.filter(function (m) { return m.date; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    d.next = d.milestones.filter(function (m) { return !m.done; })[0] || null;

    // History: decisions both sides can read (message bodies excluded).
    var ev = [];
    function add(at, text, src) { if (at) ev.push({ at: at, text: text, source: src }); }
    add(r.applied_at, "Creator applied", "applications");
    vers.forEach(function (v) {
      add(v.created_at, "Version " + v.version + " proposed by the " + (v.proposed_by === r.creator_id ? "creator" : "brand"), "agreement_versions");
      (v.acceptances || []).forEach(function (a) { add(a.accepted_at, (a.party === "business" ? "Brand" : "Creator") + " accepted version " + v.version, "agreement_acceptances"); });
      (v.declines || []).forEach(function (dc) { add(dc.created_at, "Version " + v.version + " declined", "agreement_declines"); });
    });
    subs.forEach(function (s) { add(s.created_at, "V" + s.round + " submitted", "delivery_submissions"); if (s.review) add(s.review.created_at, "V" + s.round + (s.review.decision === "approved" ? " approved" : " changes requested"), "delivery_reviews"); });
    obs.forEach(function (p) { (p.o.reports || []).forEach(function (rp) { add(rp.reported_at, "Brand reported paying " + money(rp.amount_minor, p.o.currency), "payment_reports"); if (rp.receipt) add(rp.receipt.responded_at, rp.receipt.status === "confirmed" ? "Creator confirmed receipt" : "Creator disputed a payment", "payment_receipts"); }); });
    d.messages = (x.messages || []).length;
    d.events = ev.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return d;
  }

  function rightsOf(ex, approvedAt, now) {
    if (!ex) return null;
    var label = ex.usage === "organic" ? "Organic only" : ex.usage === "paid" ? "Paid ads" : "Organic and paid ads";
    if (ex.usage === "organic") return { scope: label, perpetual: true, start: approvedAt ? iso(approvedAt) : "", text: "Organic use, no expiry" };
    if (!approvedAt) return { scope: label + ", " + ex.paid_usage_days + " days", start: "", end: "", text: "Clock starts when the brand approves the delivery" };
    var start = iso(approvedAt), end = addDays(start, Number(ex.paid_usage_days));
    return { scope: label + ", " + ex.paid_usage_days + " days", start: start, end: end, daysLeft: daysBetween(now, end), text: "" };
  }

  /* ---------------- shared bits ---------------- */

  function source(tables, data, extra) {
    return '<p class="dr-source" data-source="shared"><b>Source: the shared deal record</b> (Supabase, row-level security) · ' + esc(tables) +
      " · read " + esc(stamp(data.readAt)) + (extra ? " · " + esc(extra) : "") + ". Only real records appear here; sample walkthrough records never do.</p>";
  }
  function head(title, purpose, fig, figLabel) {
    return '<header class="dr-title"><div><h1>' + esc(title) + "</h1><p>" + esc(purpose) + "</p></div>" +
      (figLabel ? '<div class="dr-title-fig"><b>' + esc(fig) + "</b><span>" + esc(figLabel) + "</span></div>" : "") + "</header>";
  }
  function stagePill(d) { var k = d.stage.key; return pill(d.stage.label, k === "paid" ? "completed" : k === "submitted" ? "review" : k === "revision" ? "revisions" : ""); }
  function turnText(d, side) { return !d.turn ? '<span class="ccx-muted">No action open</span>' : d.turn === side ? pill("Your turn", "warn") : '<span class="ccx-muted">Waiting on the ' + (d.turn === "business" ? "brand" : "creator") + "</span>"; }
  function table(cols, rows, empty) { return U ? U.table(cols, rows, empty) : ""; }
  function emptyDesk(side) {
    return '<p class="ccx-empty" data-real-empty>' + (side === "business" ? "No real deals yet. Post a brief and invite a creator in " : "No real deals yet. Apply to a brief or accept an invitation in ") +
      '<a href="#/deal-room/live">Connected deals</a>.</p>';
  }
  function chart(html) { return '<div class="dr-card dr-chart-real">' + html + "</div>"; }

  /* ---------------- pages ---------------- */

  function overview(data) {
    var side = data.side, list = data.deals, now = today(), soon = addDays(now, 14);
    var mine = list.filter(function (d) { return d.turn === side; });
    var upcoming = []; list.forEach(function (d) { d.milestones.forEach(function (m) { if (!m.done && m.date <= soon) upcoming.push({ d: d, m: m }); }); });
    upcoming.sort(function (a, b) { return a.m.date < b.m.date ? -1 : 1; });
    var events = []; list.forEach(function (d) { d.events.forEach(function (e) { events.push({ d: d, e: e }); }); });
    events.sort(function (a, b) { return a.e.at < b.e.at ? 1 : -1; });
    var funnel = root.DRCharts ? root.DRCharts.funnel({ title: "Shared pipeline", desc: "Both sides see the same stage, derived from the record. Select a stage to list its deals.",
      stages: STAGES.map(function (s) { var ds = list.filter(function (d) { return d.stage.key === s.key; }); return { label: s.label, count: ds.length, you: ds.filter(function (d) { return d.turn === side; }).length, href: "#/deal-room/deals?stage=" + s.key }; }),
      empty: "No real deals yet." }) : "";
    return head(side === "business" ? "Campaign desk" : "Production desk", "Your real deals: what needs you, what is due, and where each collaboration stands.", String(mine.length), "waiting on you") +
      source("my_deals(), agreement_versions, delivery_submissions, payment_obligations", data, list.length + " deal" + (list.length === 1 ? "" : "s")) +
      (list.length ? "" : emptyDesk(side)) +
      '<div class="dr-grid2"><section class="dr-card" data-real="waiting"><header class="dr-sec"><h2>Waiting on you</h2></header>' +
      (mine.length ? '<ul class="dr-notes">' + mine.map(function (d) { return '<li><a href="' + esc(d.href) + '">' + esc(d.title) + "</a> " + stagePill(d) + "<small>" + esc(d.them) + "</small></li>"; }).join("") + "</ul>" : '<p class="ccx-empty">Nothing is waiting on you.</p>') +
      '</section><section class="dr-card" data-real="next14"><header class="dr-sec"><h2>Next 14 days</h2><a href="#/deal-room/calendar">Calendar</a></header>' +
      (upcoming.length ? '<ul class="dr-notes">' + upcoming.slice(0, 8).map(function (u) { return '<li class="' + (u.m.overdue ? "dr-late" : "") + '"><a href="' + esc(u.d.href) + '">' + esc(u.m.label) + "</a><small>" + esc(u.d.title) + " · " + esc(day(u.m.date)) + (u.m.overdue ? " · overdue" : "") + "</small></li>"; }).join("") + "</ul>" : '<p class="ccx-empty">No dated milestones in the next two weeks.</p>') +
      "</section></div>" + chart(funnel) +
      '<section class="dr-card" data-real="history"><header class="dr-sec"><h2>Recent decisions</h2><p>From versions, acceptances, deliveries, reviews and payment records. Message contents are not shown here.</p></header>' +
      (events.length ? '<ol class="dr-notes">' + events.slice(0, 10).map(function (x) { return '<li><a href="' + esc(x.d.href) + '">' + esc(x.e.text) + "</a><small>" + esc(x.d.title) + " · " + esc(stamp(x.e.at)) + "</small></li>"; }).join("") + "</ol>" : '<p class="ccx-empty">No decisions recorded yet.</p>') + "</section>";
  }

  function deals(data, query) {
    var side = data.side, f = q(query), list = data.deals.filter(function (d) { return (!f.stage || d.stage.key === f.stage) && (!f.waiting || d.turn === side); });
    var form = '<form class="dr-filters" data-real-filter="deals"><label>Stage <select name="stage"><option value="">Any stage</option>' + STAGES.map(function (s) { return '<option value="' + s.key + '"' + (f.stage === s.key ? " selected" : "") + ">" + esc(s.label) + "</option>"; }).join("") + "</select></label>" +
      '<label>Turn <select name="waiting"><option value="">Everything</option><option value="you"' + (f.waiting ? " selected" : "") + ">Waiting on you</option></select></label></form>";
    var rows = list.map(function (d) {
      return ['<a href="' + esc(d.href) + '" data-real-deal="' + esc(d.key) + '"><b>' + esc(d.title) + "</b></a>" + (d.error ? '<div class="ccx-muted">' + esc(d.error) + "</div>" : ""), esc(d.them), stagePill(d),
        d.next ? '<span class="' + (d.next.overdue ? "dr-late" : "") + '">' + esc(d.next.label) + ", " + esc(day(d.next.date)) + "</span>" : '<span class="ccx-muted">None</span>',
        turnText(d, side), d.amount != null ? esc(money(d.amount, d.currency)) : '<span class="ccx-muted">Not signed</span>'];
    });
    return head("Deals", "Every real collaboration. Open one for its workroom: terms, chat, delivery rounds, payments and history.", String(data.deals.length), "deals") +
      source("my_deals(), agreement_versions, delivery_submissions, delivery_reviews, payment_obligations", data, data.total > data.deals.length ? "showing the latest " + data.deals.length + " of " + data.total : "") + form +
      '<section class="dr-card">' + (data.deals.length ? table([{ label: "Deal" }, { label: side === "business" ? "Creator" : "Brand" }, { label: "Stage" }, { label: "Next date" }, { label: "Turn" }, { label: "Signed fee", num: true }], rows, "No deals match these filters.") : emptyDesk(side)) + "</section>";
  }

  function calendar(data) {
    var now = today(), from = addDays(now, -14), to = addDays(now, 90), items = [];
    data.deals.forEach(function (d) { d.milestones.forEach(function (m) { items.push({ d: d, m: m }); }); });
    items.sort(function (a, b) { return a.m.date < b.m.date ? -1 : 1; });
    var gantt = root.DRCharts ? root.DRCharts.gantt({ title: "Milestones, two weeks back to three months ahead", from: from, to: to, today: now,
      rows: data.deals.map(function (d) { return { label: d.title, href: d.href, items: d.milestones.map(function (m) { return { date: m.date, label: m.label, when: day(m.date), overdue: m.overdue, done: m.done, href: d.href }; }) }; })
        .filter(function (r) { return r.items.some(function (i) { return i.date >= from && i.date <= to; }); }) }) : "";
    var rows = items.map(function (x) { return [esc(day(x.m.date)), '<a href="' + esc(x.d.href) + '">' + esc(x.d.title) + "</a>", esc(x.m.label), x.m.done ? pill("Done", "completed") : x.m.overdue ? pill("Overdue", "warn") : pill("Upcoming"), '<span class="ccx-muted">' + esc(x.m.source) + "</span>"]; });
    return head("Calendar", "Dates come from the signed terms and payment obligations. A date changes only through a new version both sides accept.", String(items.filter(function (x) { return !x.m.done && x.m.date >= now; }).length), "upcoming") +
      source("agreement_versions (deadline, usage), payment_obligations (due dates), brief_versions", data, "dates in your time zone") + chart(gantt) +
      '<section class="dr-card" data-real="milestones">' + table([{ label: "Date" }, { label: "Deal" }, { label: "Milestone" }, { label: "State" }, { label: "From" }], rows, data.deals.length ? "No dated milestones yet. Dates appear once terms are signed." : "No real deals yet.") + "</section>";
  }

  function payments(data, query) {
    var f = q(query), all = [];
    data.deals.forEach(function (d) { d.obligations.forEach(function (p) { all.push({ d: d, o: p.o, pay: p.pay }); }); });
    var rows = all.filter(function (x) { return !f.status || x.pay.key === f.status; }).map(function (x) {
      return ['<a href="' + esc(x.d.href) + '">' + esc(x.d.title) + "</a><div class=\"ccx-muted\">" + esc(x.d.them) + "</div>", esc(x.o.kind === "deposit" ? "Deposit" : "Fee"), esc(money(x.o.amount_minor, x.o.currency)), esc(day(x.o.due_date)),
        pill(x.pay.label, x.pay.key === "confirmed" ? "completed" : x.pay.key === "overdue" || x.pay.key === "disputed" ? "warn" : x.pay.key === "reported" ? "review" : ""),
        x.pay.report ? esc(day(x.pay.report.paid_on)) + " · " + esc(x.pay.report.method) : '<span class="ccx-muted">Not reported</span>'];
    });
    var tot = {};
    data.deals.forEach(function (d) { var s = d.summary; if (!s || !s.currency) return; var t = tot[s.currency] = tot[s.currency] || { owed: 0, reported: 0, confirmed: 0, outstanding: 0 }; t.owed += Number(s.owed_minor || 0); t.reported += Number(s.reported_unconfirmed_minor || 0); t.confirmed += Number(s.confirmed_minor || 0); t.outstanding += Number(s.outstanding_minor || 0); });
    var strip = Object.keys(tot).map(function (c) { var t = tot[c]; return '<p data-real-pay="' + esc(c) + '">' + esc(c) + ": owed <b>" + esc(money(t.owed, c)) + "</b> · reported by brand, not yet confirmed <b>" + esc(money(t.reported, c)) + "</b> · confirmed received <b>" + esc(money(t.confirmed, c)) + "</b> · outstanding <b>" + esc(money(t.outstanding, c)) + "</b></p>"; }).join("");
    var opts = [["", "Any state"], ["due", "Due"], ["overdue", "Overdue"], ["reported", "Reported, awaiting creator"], ["confirmed", "Confirmed received"], ["disputed", "Disputed"]];
    return head("Payments", "The brand pays the creator directly. Creator Hub never holds or moves money; a reported payment counts as received only after the creator confirms it.", String(all.filter(function (x) { return x.pay.key !== "confirmed"; }).length), "open items") +
      source("payment_obligations, payment_reports, payment_receipts, payment_summary()", data, "amounts per currency, never converted") +
      (strip ? '<section class="dr-card dr-money-real">' + strip + "</section>" : "") +
      '<form class="dr-filters" data-real-filter="payments"><label>State <select name="status">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + ((f.status || "") === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label></form>" +
      '<section class="dr-card">' + table([{ label: "Deal" }, { label: "Item" }, { label: "Amount", num: true }, { label: "Due" }, { label: "State" }, { label: "Reported payment" }], rows, all.length ? "Nothing in this state." : "No payment obligations yet. They appear when both sides sign the same version.") + "</section>";
  }

  function rights(data) {
    var list = data.deals.filter(function (d) { return d.rights; });
    var dated = list.filter(function (d) { return d.rights.end; });
    var exp = root.DRCharts ? root.DRCharts.expiry({ title: "Paid usage expiry", desc: "Days left on each dated licence. The lines mark 30, 60 and 90 days.", windows: [30, 60, 90],
      items: dated.map(function (d) { return { title: d.title, who: d.them, daysLeft: d.rights.daysLeft, endLabel: day(d.rights.end), href: d.href }; }) }) : "";
    var rows = list.map(function (d) { var r = d.rights; return ['<a href="' + esc(d.href) + '">' + esc(d.title) + "</a>", esc(d.them), esc(r.scope), r.start ? esc(day(r.start)) : '<span class="ccx-muted">Not started</span>', r.perpetual ? "No expiry" : r.end ? esc(day(r.end)) : '<span class="ccx-muted">' + esc(r.text) + "</span>", r.end ? (r.daysLeft < 0 ? pill("Expired", "warn") : r.daysLeft <= 30 ? pill(r.daysLeft + " days left", "warn") : esc(r.daysLeft + " days left")) : ""]; });
    return head("Usage rights", "Licences come from the signed version. A paid-usage clock starts when the brand approves the delivery; organic use never expires.", String(dated.filter(function (d) { return d.rights.daysLeft >= 0; }).length), "active dated licences") +
      source("agreement_versions (usage, paid_usage_days), delivery_reviews / work_history_entries (approval date)", data) + chart(exp) +
      '<section class="dr-card">' + table([{ label: "Deal" }, { label: data.side === "business" ? "Creator" : "Brand" }, { label: "Scope" }, { label: "Starts" }, { label: "Ends" }, { label: "Left" }], rows, "No signed usage terms yet.") + "</section>";
  }

  function analytics(data) {
    var side = data.side, list = data.deals, cur = {};
    list.forEach(function (d) { if (d.executed) cur[d.currency] = (cur[d.currency] || 0) + 1; });
    var primary = Object.keys(cur).sort(function (a, b) { return cur[b] - cur[a]; })[0] || "USD", others = Object.keys(cur).filter(function (c) { return c !== primary; });
    var months = [], now = new Date(); for (var i = 5; i >= 0; i--) { var m = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push({ key: m.getFullYear() + "-" + String(m.getMonth() + 1).padStart(2, "0"), label: m.toLocaleDateString(undefined, { month: "short" }), signed: 0, confirmed: 0 }); }
    var pay = { due: 0, overdue: 0, reported: 0, confirmed: 0, disputed: 0 };
    var signedN = 0, approvedN = 0, onTime = 0, firstN = 0, cycle = [];
    list.forEach(function (d) {
      if (!d.executed) return; signedN++;
      if (d.currency === primary) {
        var b = months.filter(function (x) { return x.key === String(d.signedAt).slice(0, 7); })[0]; if (b) b.signed += d.amount;
        d.obligations.forEach(function (p) {
          var amt = Number(p.o.amount_minor);
          if (p.pay.key === "confirmed") { pay.confirmed += amt; var c = months.filter(function (x) { return p.pay.receipt && x.key === String(p.pay.receipt.responded_at).slice(0, 7); })[0]; if (c) c.confirmed += amt; }
          else if (p.pay.key === "reported") pay.reported += p.pay.reported; else pay[p.pay.key] += amt;
        });
      }
      if (d.submissions.length) { firstN++; if (iso(d.submissions[0].created_at) <= iso(d.executed.production_deadline)) onTime++; }
      if (d.approvedAt) { approvedN++; if (d.signedAt) cycle.push(daysBetween(iso(d.signedAt), iso(d.approvedAt))); }
    });
    cycle.sort(function (a, b) { return a - b; });
    var median = cycle.length ? cycle[Math.floor((cycle.length - 1) / 2)] : null;
    var C = root.DRCharts, fm = function (c) { return money(c, primary); };
    var charts = C ? chart(C.funnel({ title: "Deals by stage", desc: "Derived from each record. Select a stage to list its deals.", stages: STAGES.map(function (s) { var ds = list.filter(function (d) { return d.stage.key === s.key; }); return { label: s.label, count: ds.length, you: ds.filter(function (d) { return d.turn === side; }).length, href: "#/deal-room/deals?stage=" + s.key }; }), empty: "No real deals yet." })) +
      chart(C.bars({ title: side === "business" ? "Signed spend and confirmed payments by month" : "Signed earnings and confirmed receipts by month", desc: "Signed when both sides accepted the same version; confirmed when the creator confirmed receipt. " + primary + " only.", fmt: fm,
        series: [{ key: "signed", label: "Signed", cls: "s-a" }, { key: "confirmed", label: "Confirmed received", cls: "s-b" }], data: months.map(function (b) { return { label: b.label, values: { signed: b.signed, confirmed: b.confirmed }, href: "" }; }), empty: "No signed deals or confirmed payments in the last six months." })) +
      chart(C.breakdown({ title: "Payment status", desc: "Obligations from signed versions, " + primary + ". Reported money is not counted as received until the creator confirms it.", fmt: fm,
        parts: [{ label: "Due", value: pay.due, cls: "p-ni", href: "#/deal-room/payments?status=due" }, { label: "Overdue", value: pay.overdue, cls: "p-late", href: "#/deal-room/payments?status=overdue" }, { label: "Reported, awaiting creator", value: pay.reported, cls: "p-paid", href: "#/deal-room/payments?status=reported" }, { label: "Disputed", value: pay.disputed, cls: "p-late", href: "#/deal-room/payments?status=disputed" }, { label: "Confirmed received", value: pay.confirmed, cls: "p-rec", href: "#/deal-room/payments?status=confirmed" }], empty: "No payment obligations yet." })) : "";
    var kpi = '<section class="dr-card" data-real="kpis"><ul class="dr-kpis">' +
      '<li><b data-kpi="deals">' + list.length + "</b><span>real deals</span></li>" +
      '<li><b data-kpi="signed">' + signedN + "</b><span>signed by both sides</span></li>" +
      '<li><b data-kpi="approved">' + approvedN + "</b><span>deliveries approved</span></li>" +
      '<li><b data-kpi="ontime">' + (firstN ? Math.round(onTime / firstN * 100) + "%" : "n/a") + "</b><span>first cut on or before the deadline" + (firstN ? " (" + onTime + " of " + firstN + ")" : "") + "</span></li>" +
      '<li><b data-kpi="cycle">' + (median == null ? "n/a" : median + " d") + "</b><span>median days, signed to approved</span></li></ul></section>";
    return head("Analytics", "Computed in your browser from the real records on this account. Nothing is estimated or imported.", String(list.length), "deals counted") +
      source("my_deals(), agreement_versions, agreement_acceptances, delivery_submissions, delivery_reviews, payment_obligations, payment_reports, payment_receipts", data, others.length ? "money charts in " + primary + "; " + others.join(", ") + " deals are counted but not converted" : "") + kpi + charts;
  }

  function team(data, roster) {
    if (data.side !== "business") return head("Team", "Team rosters belong to brand workspaces.", "", "") + '<p class="ccx-empty">Creators act for themselves.</p>';
    var orgs = data.orgs || [];
    var body = orgs.length ? orgs.map(function (o) {
      var r = (roster && roster[o.id]) || [];
      var rows = r.map(function (m) { var t = ROLE_TEXT[m.role] || [m.role, ""]; return [esc(m.display_name) + (m.is_me ? " " + pill("You") : ""), esc(t[0]), '<span class="ccx-muted">' + esc(t[1]) + "</span>", m.pending ? pill("Invited, not yet accepted", "review") : esc(day(m.joined_at))]; });
      return '<section class="dr-card" data-real-team="' + esc(o.id) + '"><header class="dr-sec"><h2>' + esc(o.name) + "</h2><p>Your role: " + esc((ROLE_TEXT[o.role] || [o.role])[0]) + "</p></header>" + table([{ label: "Name" }, { label: "Role" }, { label: "Can do" }, { label: "Since" }], rows, "Only you so far.") + "</section>";
    }).join("") : '<p class="ccx-empty">No brand workspace yet. Create one in <a href="#/deal-room/live">Connected deals</a>.</p>';
    return head("Team", "Who can act for your brand. Roles are enforced on the server: only owners and admins sign terms or record payments.", String(orgs.length), orgs.length === 1 ? "workspace" : "workspaces") +
      source("organizations, org_memberships, org_invitations via org_team()", data) + body;
  }

  /* ---------------- mount ---------------- */

  function render(page, data, query, roster) {
    if (page === "") return overview(data);
    if (page === "deals") return deals(data, query);
    if (page === "calendar") return calendar(data);
    if (page === "payments") return payments(data, query);
    if (page === "usage-rights") return rights(data);
    if (page === "analytics") return analytics(data);
    if (page === "team") return team(data, roster);
    return "";
  }

  function bindFilters(el) {
    Array.prototype.forEach.call(el.querySelectorAll("[data-real-filter]"), function (fm) {
      fm.addEventListener("change", function () {
        var parts = []; Array.prototype.forEach.call(fm.elements, function (x) { if (x.name && x.value) parts.push(encodeURIComponent(x.name) + "=" + encodeURIComponent(x.value)); });
        location.hash = "#/deal-room/" + fm.getAttribute("data-real-filter") + (parts.length ? "?" + parts.join("&") : "");
      });
      fm.addEventListener("submit", function (e) { e.preventDefault(); });
    });
  }

  function mount(el, page, query) {
    if (!el) return;
    el.setAttribute("aria-busy", "true");
    load().then(function (data) {
      if (!data) { state.mode = "local"; if (root.CH_route) root.CH_route(true); return; }
      state.mode = "real";
      var rosterP = page === "team" && data.side === "business" ? Promise.all((data.orgs || []).map(function (o) { return L().team(o.id).then(function (r) { return [o.id, r || []]; }, function () { return [o.id, []]; }); })) : Promise.resolve([]);
      return rosterP.then(function (pairs) {
        var roster = {}; pairs.forEach(function (p) { roster[p[0]] = p[1]; });
        el.innerHTML = render(page, data, query, roster);
        el.removeAttribute("aria-busy");
        el.setAttribute("data-real-ready", page || "overview");
        if (root.DRCharts) root.DRCharts.bind(el);
        bindFilters(el);
      });
    }).catch(function (e) {
      el.removeAttribute("aria-busy");
      el.setAttribute("data-real-error", "1");
      el.innerHTML = '<section class="dr-card" role="alert"><h2>The shared record could not be read</h2><p>' + esc(e && e.message || "Unknown error") + '</p><p><button type="button" class="ccx-btn small" data-real-retry>Try again</button></p></section>';
      var b = el.querySelector("[data-real-retry]"); if (b) b.addEventListener("click", function () { mount(el, page, query); });
    });
  }

  /* Should this page try the shared record? Only signed-in visitors, only desk pages,
     and not after the record was found unavailable on this page load. */
  function wants(page, signedIn) { return !!(signedIn && PAGES[page || ""] === 1 && state.mode !== "local" && L()); }

  root.DealReal = { wants: wants, mount: mount, load: load, STAGES: STAGES, mode: function () { return state.mode; }, _normalise: normalise };
})(window);
