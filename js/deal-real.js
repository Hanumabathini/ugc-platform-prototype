/* Creator Hub Deal Room: the desk pages on the REAL shared record.

   For a signed-in account whose shared record answers (Supabase, the reviewed
   ugc-platform schema), these Deal Room pages read real records only:

     overview       pipeline, waiting on you, next 14 days, recent decisions
     deals          every real collaboration and its stage, next date and turn
     calendar       milestones from signed terms and payment obligations
     payments       obligations, brand-reported payments, creator receipts
     usage-rights   licence clocks from the signed usage terms
     analytics      charts computed from the records above, with sources
     chat           every deal's private thread (messages), with a composer
     history        every decision across deals, filterable, with its source table
     invoices/<id>  one invoice as a document: print or download a PDF
     team           the brand's roster (org_team()): invite, change role, remove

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

  var PAGES = { "": 1, deals: 1, chat: 1, history: 1, calendar: 1, payments: 1, invoices: 1, "usage-rights": 1, analytics: 1, team: 1 };
  var STAGES = [
    { key: "applied", label: "Applied or invited" },
    { key: "offered", label: "Terms on the table" },
    { key: "progress", label: "In progress" },
    { key: "submitted", label: "Submitted" },
    { key: "revision", label: "In revision" },
    { key: "approved", label: "Approved" },
    { key: "reported", label: "Payment reported" },
    { key: "paid", label: "Paid and confirmed" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" }
  ];
  var ROLE_TEXT = {
    owner: ["Owner", "Signs terms, records payments, manages the team."],
    admin: ["Admin", "Signs terms and records payments."],
    approver: ["Approver", "Reads the record; approves delivered work and concepts. Does not prepare or sign terms."],
    member: ["Member", "Prepares terms, reviews deliveries, messages creators."],
    reviewer: ["Reviewer", "Reads the record; asks for changes with written feedback or comments; cannot approve."],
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
      if (!ok && l.unavailableReason && l.unavailableReason() === "unreachable") throw (l.unavailableError() || new Error("Failed to fetch"));
      if (!ok) return null;
      return l.deals().then(function (list) {
        if (!Array.isArray(list)) return null; // not the real schema (e.g. a test stub)
        return l.me().then(function (me) {
          var rows = list.slice(0, 40);
          return Promise.all([
            // One batched read for all deals (detailMany); per-deal detail() only as a fallback.
            (l.detailMany ? l.detailMany(rows).catch(function () { return null; }) : Promise.resolve(null)).then(function (many) {
              return many || Promise.all(rows.map(function (row) { return l.detail(row).catch(function (e) { return { row: row, error: e.message || "Could not read this deal." }; }); }));
            }),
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
    var amt = Number(o.amount_minor) - Number(o.waived_minor || 0), key;
    if (amt <= 0 && confirmed <= 0) key = "waived";
    else if (confirmed >= amt) key = "confirmed";
    else if (reported > 0) key = "reported";
    else if (disputed) key = "disputed";
    else if (iso(o.due_date) < now) key = "overdue";
    else key = "due";
    var labels = { waived: "Waived by cancellation", confirmed: "Confirmed received", reported: "Reported by brand, awaiting creator", disputed: "Disputed by creator", overdue: "Overdue", due: "Due" };
    return { key: key, label: labels[key], reported: reported, confirmed: confirmed, owed: Math.max(amt, 0), waived: Number(o.waived_minor || 0), report: lastReport, receipt: lastReceipt };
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
    // HC-08.14: an accepted closure ends the stage; payments still due keep a turn below.
    var closure = (x.closures || []).filter(function (c) { return c.status === "accepted"; })[0] || null;
    d.closure = closure;
    if (closure && ex) k = closure.kind;
    d.stage = STAGES.filter(function (s) { return s.key === k; })[0];
    if (!ex && latest && r.latest_status === "declined") d.stage = { key: "offered", label: "Terms declined" };
    if (!ex && latest && r.latest_status === "withdrawn") d.stage = { key: "offered", label: "Offer withdrawn" };
    if (!ex && latest && r.latest_status === "expired") d.stage = { key: "offered", label: "Offer expired" };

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
    else if (k === "completed" || k === "cancelled") turn = obs.some(function (p) { return p.pay.key === "reported"; }) ? "creator" : obs.some(function (p) { return p.pay.key === "due" || p.pay.key === "overdue"; }) ? "business" : "";
    d.turn = turn;

    // Milestones from the signed terms and payment obligations.
    var ms = [];
    if (ex) {
      var cancelled = closure && closure.kind === "cancelled";
      ms.push({ date: iso(ex.production_deadline), label: "Delivery deadline" + (cancelled && !approved ? " (deal cancelled, nothing to deliver)" : ""), done: !!approved || !!cancelled, source: "agreement_versions.production_deadline" });
      obs.forEach(function (p) { ms.push({ date: iso(p.o.due_date), label: (p.o.kind === "deposit" ? "Deposit" : "Fee") + " due, " + money(p.pay.owed, p.o.currency) + (p.pay.waived ? " (" + money(p.pay.waived, p.o.currency) + " waived by cancellation)" : ""), done: p.pay.key === "confirmed" || p.pay.key === "waived", source: "payment_obligations.due_date" }); });
    } else if (d.brief.deadline) ms.push({ date: iso(d.brief.deadline), label: "Brief deadline", done: false, source: "brief_versions.deadline" });
    d.rights = rightsOf(ex, d.approvedAt, now, x.renewals);
    if (d.rights && d.rights.end) ms.push({ date: d.rights.end, label: "Paid usage ends", done: false, source: "agreement_versions.paid_usage_days" });
    ms.forEach(function (m) { m.overdue = !m.done && m.date < now; });
    d.milestones = ms.filter(function (m) { return m.date; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    d.next = d.milestones.filter(function (m) { return !m.done; })[0] || null;

    // History: decisions both sides can read (message bodies excluded).
    var ev = [];
    function add(at, text, src, type) { if (at) ev.push({ at: at, text: text, source: src, type: type }); }
    add(r.applied_at, "Creator applied", "applications", "application");
    vers.forEach(function (v) {
      add(v.created_at, "Version " + v.version + " proposed by the " + (v.proposed_by === r.creator_id ? "creator" : "brand") + (v.amount_minor != null ? ", " + money(v.amount_minor, v.currency) : ""), "agreement_versions", "terms");
      (v.acceptances || []).forEach(function (a) { add(a.accepted_at, (a.party === "business" ? "Brand" : "Creator") + " accepted version " + v.version, "agreement_acceptances", "terms"); });
      (v.declines || []).forEach(function (dc) { add(dc.created_at, (dc.party === "business" ? "Brand" : "Creator") + " declined version " + v.version + (dc.reason ? ": " + dc.reason : ""), "agreement_declines", "terms"); });
    });
    (x.closures || []).forEach(function (c) {
      var who = c.requested_side === "business" ? "Brand" : "Creator";
      add(c.created_at, who + " asked to " + (c.kind === "completed" ? "mark the deal completed" : "cancel the deal") + (c.reason ? ": " + c.reason : ""), "deal_closures", "closure");
      if (c.status === "accepted" || c.status === "declined") add(c.decided_at, (c.kind === "completed" ? "Deal completed" : "Deal cancelled") + (c.status === "declined" ? " request declined" : c.kind === "cancelled" ? ", " + money(c.still_owed_minor, c.currency) + " still paid" : ""), "deal_closures", "closure");
    });
    subs.forEach(function (s) { add(s.created_at, "V" + s.round + " submitted" + (s.concept_version ? " (built on approved concept v" + s.concept_version + ")" : ""), "delivery_submissions", "delivery"); if (s.review) add(s.review.created_at, "V" + s.round + (s.review.auto_approved ? " approved automatically (review window closed)" : s.review.decision === "approved" ? " approved" : " changes requested"), "delivery_reviews", "delivery"); });
    obs.forEach(function (p) { (p.o.reports || []).forEach(function (rp) { add(rp.reported_at, "Brand reported paying " + money(rp.amount_minor, p.o.currency), "payment_reports", "payment"); if (rp.receipt) add(rp.receipt.responded_at, rp.receipt.status === "confirmed" ? "Creator confirmed receipt" : "Creator disputed a payment", "payment_receipts", "payment"); }); });

    // Invoices: issued by the creator from a payment obligation; numbers come from the server.
    d.invoices = (x.invoices || []).map(function (inv) {
      var p = obs.filter(function (o) { return o.o.id === inv.obligation_id; })[0] || null;
      add(inv.issued_at, "Invoice " + inv.number + " issued, " + money(inv.amount_minor, inv.currency), "invoices", "invoice");
      return { inv: inv, ob: p, state: invoiceState(inv, p) };
    });
    obs.forEach(function (p) { p.invoice = d.invoices.filter(function (i) { return i.inv.obligation_id === p.o.id; })[0] || null; });
    if (x.work && x.work.approved_at) add(x.work.approved_at, "Work history entry recorded", "work_history_entries", "delivery");

    d.thread = (x.messages || []).slice();
    d.messages = d.thread.length;
    d.events = ev.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return d;
  }

  /* An invoice is a request, not a payment: its state comes from the obligation's
     payment records, and it reads as paid only once the creator confirms receipt. */
  function invoiceState(inv, p) {
    if (!inv.obligation_id || !p) return { key: "superseded", label: "Superseded by amended terms", tone: "" };
    var k = p.pay.key;
    if (k === "confirmed") return { key: "paid", label: "Paid, confirmed by the creator", tone: "completed" };
    if (k === "reported") return { key: "reported", label: "Brand reported paying, awaiting the creator", tone: "review" };
    if (k === "disputed") return { key: "disputed", label: "Payment disputed by the creator", tone: "warn" };
    if (k === "overdue") return { key: "overdue", label: "Unpaid, past due", tone: "warn" };
    return { key: "open", label: "Unpaid", tone: "" };
  }

  /* HC-12.06: accepted renewals of the current signed version add days to the end (usage_rights_for). */
  function rightsOf(ex, approvedAt, now, renewals) {
    if (!ex) return null;
    var extra = (renewals || []).filter(function (r) { return r.agreement_id === ex.id && r.status === "accepted"; }).reduce(function (t, r) { return t + Number(r.extra_days); }, 0);
    var label = ex.usage === "organic" ? "Organic only" : ex.usage === "paid" ? "Paid ads" : "Organic and paid ads";
    if (ex.usage === "organic") return { scope: label, perpetual: true, start: approvedAt ? iso(approvedAt) : "", text: "Organic use, no expiry" };
    if (!approvedAt) return { scope: label + ", " + ex.paid_usage_days + " days", start: "", end: "", text: "Clock starts when the brand approves the delivery" };
    var start = iso(approvedAt), end = addDays(start, Number(ex.paid_usage_days) + extra);
    return { scope: label + ", " + ex.paid_usage_days + " days" + (extra ? " + " + extra + " renewed" : ""), start: start, end: end, daysLeft: daysBetween(now, end), renewed: extra, text: "" };
  }

  /* ---------------- shared bits ---------------- */

  function source(tables, data, extra) {
    return '<p class="dr-source" data-source="shared"><b>Source: the shared deal record</b> (Supabase, row-level security) · ' + esc(tables) +
      " · read " + esc(stamp(data.readAt)) + (extra ? " · " + esc(extra) : "") + ". Only real records appear here; sample walkthrough records never do.</p>";
  }
  function head(title, purpose, fig, figLabel) {
    return '<header class="dr-title"><div><h1>' + esc(title) + "</h1><p>" + esc(purpose) + "</p></div>" +
      (/desk$/.test(title) ? '<img class="dr-title-art" src="img/illus/desk.svg" width="240" height="120" alt="">' : "") +
      (figLabel ? '<div class="dr-title-fig"><b>' + esc(fig) + "</b><span>" + esc(figLabel) + "</span></div>" : "") + "</header>";
  }
  function stagePill(d) { var k = d.stage.key; return pill(d.stage.label, k === "paid" || k === "completed" ? "completed" : k === "submitted" ? "review" : k === "revision" ? "revisions" : ""); }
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
      '<section class="dr-card" data-real="history"><header class="dr-sec"><h2>Recent decisions</h2><a href="#/deal-room/history">Full history</a><p>From versions, acceptances, deliveries, reviews and payment records. Message contents are not shown here.</p></header>' +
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
    data.deals.forEach(function (d) { d.obligations.forEach(function (p) { all.push({ d: d, o: p.o, pay: p.pay, inv: p.invoice }); }); });
    var rows = all.filter(function (x) { return !f.status || x.pay.key === f.status; }).map(function (x) {
      return ['<a href="' + esc(x.d.href) + '">' + esc(x.d.title) + "</a><div class=\"ccx-muted\">" + esc(x.d.them) + "</div>", esc(x.o.kind === "deposit" ? "Deposit" : "Fee"), esc(money(x.o.amount_minor, x.o.currency)), esc(day(x.o.due_date)),
        pill(x.pay.label, x.pay.key === "confirmed" ? "completed" : x.pay.key === "overdue" || x.pay.key === "disputed" ? "warn" : x.pay.key === "reported" ? "review" : ""),
        x.pay.report ? esc(day(x.pay.report.paid_on)) + " · " + esc(x.pay.report.method) : '<span class="ccx-muted">Not reported</span>',
        x.inv ? '<a href="' + esc(invoiceHref(x.inv.inv)) + '">' + esc(x.inv.inv.number) + "</a>" : '<span class="ccx-muted">Not issued</span>'];
    });
    var tot = {};
    data.deals.forEach(function (d) { var s = d.summary; if (!s || !s.currency) return; var t = tot[s.currency] = tot[s.currency] || { owed: 0, reported: 0, confirmed: 0, outstanding: 0 }; t.owed += Number(s.owed_minor || 0); t.reported += Number(s.reported_unconfirmed_minor || 0); t.confirmed += Number(s.confirmed_minor || 0); t.outstanding += Number(s.outstanding_minor || 0); });
    var strip = Object.keys(tot).map(function (c) { var t = tot[c]; return '<p data-real-pay="' + esc(c) + '">' + esc(c) + ": owed <b>" + esc(money(t.owed, c)) + "</b> · reported by brand, not yet confirmed <b>" + esc(money(t.reported, c)) + "</b> · confirmed received <b>" + esc(money(t.confirmed, c)) + "</b> · outstanding <b>" + esc(money(t.outstanding, c)) + "</b></p>"; }).join("");
    var opts = [["", "Any state"], ["due", "Due"], ["overdue", "Overdue"], ["reported", "Reported, awaiting creator"], ["confirmed", "Confirmed received"], ["disputed", "Disputed"]];
    return head("Payments", "The brand pays the creator directly. Creator Hub never holds or moves money; a reported payment counts as received only after the creator confirms it.", String(all.filter(function (x) { return x.pay.key !== "confirmed"; }).length), "open items") +
      source("payment_obligations, payment_reports, payment_receipts, payment_summary(), invoices", data, "amounts per currency, never converted") +
      (strip ? '<section class="dr-card dr-money-real">' + strip + "</section>" : "") +
      '<form class="dr-filters" data-real-filter="payments"><label>State <select name="status">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + ((f.status || "") === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label></form>" +
      '<section class="dr-card">' + table([{ label: "Deal" }, { label: "Item" }, { label: "Amount", num: true }, { label: "Due" }, { label: "State" }, { label: "Reported payment" }, { label: "Invoice" }], rows, all.length ? "Nothing in this state." : "No payment obligations yet. They appear when both sides sign the same version.") + "</section>" +
      invoicesSection(data);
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

  /* ---------------- invoices ---------------- */

  var KIND = { deposit: "Deposit", fee: "Fee", balance: "Balance" };
  function kindText(k) { return KIND[k] || (k ? String(k).charAt(0).toUpperCase() + String(k).slice(1) : "Fee"); }
  function allInvoices(data) { var out = []; data.deals.forEach(function (d) { (d.invoices || []).forEach(function (i) { out.push({ d: d, inv: i.inv, state: i.state }); }); }); return out.sort(function (a, b) { return a.inv.issued_at < b.inv.issued_at ? 1 : -1; }); }
  function usageText(s) { return String(s || "").replace(/\borganic_and_paid\b/g, "Organic and paid ads").replace(/^organic\b/, "Organic only").replace(/^paid\b/, "Paid ads"); }
  function invoiceHref(inv) { return "#/deal-room/invoices/" + encodeURIComponent(inv.id); }
  var NOT_FUNDS = "Payable directly to the creator. Creator Hub does not collect, hold or transfer funds.";
  var NOT_PAYMENT = "An invoice is not a payment: it reads as paid only after the brand reports paying and the creator confirms receipt in the deal record.";

  function invoicesSection(data) {
    var list = allInvoices(data), creator = data.side === "creator";
    var rows = list.map(function (x) {
      return ['<a href="' + esc(invoiceHref(x.inv)) + '" data-real-invoice="' + esc(x.inv.number) + '"><b>' + esc(x.inv.number) + "</b></a>", '<a href="' + esc(x.d.href) + '">' + esc(x.inv.brief_title) + '</a><div class="ccx-muted">' + esc(creator ? x.inv.org_name : x.inv.creator_name) + "</div>",
        esc(kindText(x.inv.kind)), esc(money(x.inv.amount_minor, x.inv.currency)), esc(day(x.inv.issued_at)), esc(day(x.inv.due_date)), pill(x.state.label, x.state.tone)];
    });
    // Creator: obligations from signed terms that have no invoice yet.
    var open = [];
    if (creator) data.deals.forEach(function (d) { d.obligations.forEach(function (p) { if (!p.invoice) open.push({ d: d, p: p }); }); });
    var issue = open.length ? '<div class="dr-issue" data-real="issue"><h3>Issue an invoice</h3><p class="ccx-muted">One invoice per payment item in the signed terms. The number is assigned by the server, in sequence for your account, and is never reused. ' + esc(NOT_FUNDS) + "</p>" +
      open.map(function (x) {
        return '<form class="dr-issue-form" data-issue="' + esc(x.p.o.id) + '"><p><b>' + esc(x.d.title) + "</b> · " + esc(kindText(x.p.o.kind)) + " · " + esc(money(x.p.o.amount_minor, x.p.o.currency)) + " · due " + esc(day(x.p.o.due_date)) + "</p>" +
          '<label>How ' + esc(x.d.brand) + ' pays you <span class="ccx-muted">(optional, up to 600 characters; only you and this brand can read it)</span><textarea name="instructions" maxlength="600" rows="2" placeholder="For example: bank transfer to the account on file, or a payment link"></textarea></label>' +
          '<button type="submit" class="ccx-btn small primary">Issue invoice</button></form>';
      }).join("") + "</div>" : "";
    return '<section class="dr-card" data-real="invoices"><header class="dr-sec"><h2>Invoices</h2>' + (list.length ? '<button type="button" class="ccx-btn small" data-csv="invoices">Download CSV</button>' : "") + "</header>" +
      '<p class="ccx-muted">' + esc(NOT_PAYMENT) + "</p>" +
      table([{ label: "Number" }, { label: "Deal" }, { label: "Item" }, { label: "Amount", num: true }, { label: "Issued" }, { label: "Due" }, { label: "State" }], rows, creator ? "No invoices issued yet." : "No invoices yet. The creator issues them from the signed terms.") + issue + "</section>";
  }

  function invoiceDoc(data, id) {
    var x = allInvoices(data).filter(function (i) { return i.inv.id === id; })[0];
    if (!x) return head("Invoice", "", "", "") + '<p class="ccx-empty" data-real-missing>This invoice was not found, or this account cannot read it. <a href="#/deal-room/payments">Back to Payments</a></p>';
    var v = x.inv;
    return '<p class="dr-back no-print"><a href="#/deal-room/payments">← Payments</a></p>' +
      '<article class="dr-card inv-doc" data-real-invoice-doc="' + esc(v.number) + '" aria-labelledby="invTitle">' +
      '<header class="inv-head"><div><h1 id="invTitle">Invoice</h1><p class="inv-num" data-inv-number>' + esc(v.number) + "</p></div><div>" + pill(x.state.label, x.state.tone) + "</div></header>" +
      '<dl class="inv-meta"><div><dt>Issued</dt><dd>' + esc(day(v.issued_at)) + "</dd></div><div><dt>Due</dt><dd>" + esc(day(v.due_date)) + "</dd></div><div><dt>Terms</dt><dd>Signed version " + esc(v.agreement_version) + "</dd></div><div><dt>Brief</dt><dd>" + esc(v.brief_title) + "</dd></div></dl>" +
      '<div class="inv-parties"><section><h2>From</h2><p>' + esc(v.creator_name) + "</p></section><section><h2>Bill to</h2><p>" + esc(v.org_name) + "</p></section></div>" +
      '<table class="inv-lines"><thead><tr><th scope="col">Description</th><th scope="col" class="num">Amount</th></tr></thead><tbody><tr><td><b>' + esc(kindText(v.kind)) + "</b> for “" + esc(v.brief_title) + "”" +
      (v.deliverables ? '<div class="ccx-muted">Deliverables: ' + esc(v.deliverables) + "</div>" : "") + (v.usage_summary ? '<div class="ccx-muted">Usage: ' + esc(usageText(v.usage_summary)) + "</div>" : "") +
      '</td><td class="num">' + esc(money(v.amount_minor, v.currency)) + '</td></tr></tbody><tfoot><tr><th scope="row">Total due</th><td class="num"><b data-inv-total>' + esc(money(v.amount_minor, v.currency)) + "</b></td></tr></tfoot></table>" +
      (v.payment_instructions ? '<section class="inv-pay"><h2>How to pay</h2><p>' + esc(v.payment_instructions) + "</p></section>" : "") +
      '<footer class="inv-notes"><p><b>' + esc(NOT_FUNDS) + "</b></p><p>" + esc(NOT_PAYMENT) + "</p>" + (x.state.key === "superseded" ? "<p>The terms were amended after this invoice was issued. It is kept for the record and is no longer payable.</p>" : "") + "</footer>" +
      '<p class="inv-actions no-print"><button type="button" class="ccx-btn small" data-inv-print>Print</button> <button type="button" class="ccx-btn small primary" data-inv-pdf="' + esc(v.id) + '">Download PDF</button> <a href="' + esc(x.d.href) + '">Open the workroom</a></p></article>' +
      source("invoices (issued by issue_invoice(), never edited), payment_obligations, payment_reports, payment_receipts", data);
  }

  function pdfMoney(minor, cur) { return String(cur || "") + " " + (Number(minor) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function invoicePdf(data, id) {
    var x = allInvoices(data).filter(function (i) { return i.inv.id === id; })[0]; if (!x || !root.PDFInvoice) return false;
    var v = x.inv, S = root.PDFInvoice.sanitize;
    var label = kindText(v.kind) + " for " + v.brief_title + (v.deliverables ? ". Deliverables: " + v.deliverables : "") + (v.usage_summary ? ". Usage: " + usageText(v.usage_summary) : "");
    root.PDFInvoice.download(v.number + ".pdf", {
      title: "Invoice", number: v.number, sample: false,
      meta: [["Issued", day(v.issued_at)], ["Due", day(v.due_date)], ["Terms", "Signed version " + v.agreement_version], ["State", x.state.label]].map(function (r) { return [r[0], S(r[1])]; }),
      from: S(v.creator_name), billTo: S(v.org_name),
      lines: [{ label: S(label), amount: pdfMoney(v.amount_minor, v.currency) }],
      totals: [["Total due", pdfMoney(v.amount_minor, v.currency), true]],
      notes: (v.payment_instructions ? ["How to pay: " + S(v.payment_instructions)] : []).concat([NOT_FUNDS, NOT_PAYMENT])
    });
    return true;
  }

  /* ---------------- chat ---------------- */

  function chat(data, query) {
    var f = q(query), list = data.deals.filter(function (d) { return !d.error; });
    var lastAt = function (d) { var m = d.thread[d.thread.length - 1]; return m ? m.created_at : ""; };
    var sorted = list.slice().sort(function (a, b) { return lastAt(a) < lastAt(b) ? 1 : -1; });
    var cur = sorted.filter(function (d) { return d.key === f.deal; })[0] || sorted[0] || null;
    var nav = '<nav class="dr-chat-list" aria-label="Conversations"><ul>' + sorted.map(function (d) {
      var m = d.thread[d.thread.length - 1];
      return '<li><a href="#/deal-room/chat?deal=' + encodeURIComponent(d.key) + '"' + (cur && d.key === cur.key ? ' aria-current="true"' : "") + ' data-real-thread="' + esc(d.key) + '"><b>' + esc(d.title) + "</b><span>" + esc(d.them) + "</span><small>" + (m ? esc(plural(d.thread.length, "message")) + " · " + esc(stamp(m.created_at)) : "No messages yet") + "</small></a></li>";
    }).join("") + "</ul></nav>";
    var thread = "";
    if (cur) {
      var me = data.me.id, r = cur.row;
      var who = function (m) { return m.sender_id === me ? "You" : m.sender_id === r.creator_id ? r.creator_name : r.org_name; };
      thread = '<section class="dr-card dr-chat-thread" data-real-chat="' + esc(cur.key) + '"><header class="dr-sec"><h2>' + esc(cur.title) + '</h2><a href="' + esc(cur.href) + '">Open the workroom</a></header>' +
        '<p class="ccx-muted">Only ' + esc(r.org_name) + " and " + esc(r.creator_name) + " can read this conversation. Terms change only through a version both sides accept, not in chat.</p>" +
        (cur.thread.length ? '<ol class="dr-msgs">' + cur.thread.map(function (m) { return '<li class="' + (m.sender_id === me ? "mine" : "theirs") + '"><p class="dr-msg-meta"><b>' + esc(who(m)) + "</b> <time datetime=\"" + esc(m.created_at) + '">' + esc(stamp(m.created_at)) + "</time></p><p class=\"dr-msg-body\">" + esc(m.body) + "</p></li>"; }).join("") + "</ol>" : '<p class="ccx-empty">No messages yet. Say hello.</p>') +
        '<form class="dr-chat-form" data-chat-send="' + esc(cur.key) + '"><label for="drChatBody">Message to ' + esc(cur.them) + '</label><textarea id="drChatBody" name="body" rows="3" maxlength="4000" required></textarea><button type="submit" class="ccx-btn small primary">Send</button></form></section>';
    }
    var total = list.reduce(function (n, d) { return n + d.thread.length; }, 0);
    return head("Chat", "One private conversation per deal, between the brand and the creator only.", String(total), total === 1 ? "message" : "messages") +
      source("messages (one thread per brief and creator)", data) + (list.length ? '<div class="dr-chat">' + nav + thread + "</div>" : emptyDesk(data.side));
  }
  function plural(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }

  /* ---------------- history ---------------- */

  var TYPES = [["", "Every decision"], ["application", "Applications"], ["terms", "Terms and signatures"], ["delivery", "Deliveries and reviews"], ["payment", "Payments"], ["invoice", "Invoices"], ["closure", "Closure and cancellation"]];
  function historyRows(data, f) {
    var all = []; data.deals.forEach(function (d) { d.events.forEach(function (e) { all.push({ d: d, e: e }); }); });
    return all.filter(function (x) { return (!f.deal || x.d.key === f.deal) && (!f.type || x.e.type === f.type); }).sort(function (a, b) { return a.e.at < b.e.at ? 1 : -1; });
  }
  function history(data, query) {
    var f = q(query), list = historyRows(data, f), total = historyRows(data, {}).length;
    var form = '<form class="dr-filters" data-real-filter="history"><label>Deal <select name="deal"><option value="">Every deal</option>' + data.deals.map(function (d) { return '<option value="' + esc(d.key) + '"' + (f.deal === d.key ? " selected" : "") + ">" + esc(d.title + " · " + d.them) + "</option>"; }).join("") + "</select></label>" +
      '<label>Kind <select name="type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '"' + ((f.type || "") === t[0] ? " selected" : "") + ">" + esc(t[1]) + "</option>"; }).join("") + "</select></label>" +
      (list.length ? '<button type="button" class="ccx-btn small" data-csv="history">Download CSV</button>' : "") + "</form>";
    var rows = list.map(function (x) { return ['<time datetime="' + esc(x.e.at) + '">' + esc(stamp(x.e.at)) + "</time>", '<a href="' + esc(x.d.href) + '">' + esc(x.d.title) + '</a><div class="ccx-muted">' + esc(x.d.them) + "</div>", esc(x.e.text), '<span class="ccx-muted">' + esc(x.e.source) + "</span>"]; });
    return head("History", "Every decision on your deals, newest first. Each row is a server-written record: a signed version is never edited, an amendment adds a new one.", String(total), total === 1 ? "decision" : "decisions") +
      source("applications, agreement_versions, agreement_acceptances, agreement_declines, delivery_submissions, delivery_reviews, payment_reports, payment_receipts, invoices", data, "message contents are in Chat, not here") + form +
      '<section class="dr-card" data-real="history-all">' + table([{ label: "When" }, { label: "Deal" }, { label: "Decision" }, { label: "Record" }], rows, total ? "No decisions match these filters." : "No decisions recorded yet.") + "</section>";
  }

  function csvDownload(name, header, rows) {
    var cell = function (v) { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var text = [header].concat(rows).map(function (r) { return r.map(cell).join(","); }).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ---------------- team ---------------- */

  var ROLE_ORDER = ["owner", "admin", "approver", "member", "reviewer", "viewer"];
  function roleOptions(myRole, selected) {
    return ROLE_ORDER.filter(function (r) { return myRole === "owner" || r !== "owner"; }).map(function (r) { return '<option value="' + r + '"' + (r === selected ? " selected" : "") + ">" + esc(ROLE_TEXT[r][0]) + "</option>"; }).join("");
  }
  function team(data, roster, invites) {
    if (data.side !== "business") return head("Team", "Team rosters belong to brand workspaces.", "", "") + '<p class="ccx-empty">Creators act for themselves.</p>';
    var orgs = data.orgs || [];
    var inv = (invites || []).length ? '<section class="dr-card" data-real="org-invites"><header class="dr-sec"><h2>Invitations to join a brand</h2></header><ul class="dr-notes">' + invites.map(function (i) {
      return '<li data-org-invite="' + esc(i.id) + '"><b>' + esc(i.org_name) + "</b> invited you as " + esc((ROLE_TEXT[i.role] || [i.role])[0]) + "<small>" + esc(i.invited_by_name || "") + " · " + esc(day(i.created_at)) + '</small> <span class="dr-acts"><button type="button" class="ccx-btn small primary" data-org-answer="' + esc(i.id) + '" data-accept="1">Accept</button> <button type="button" class="ccx-btn small" data-org-answer="' + esc(i.id) + '" data-accept="0">Decline</button></span></li>';
    }).join("") + "</ul></section>" : "";
    var body = orgs.length ? orgs.map(function (o) {
      var r = (roster && roster[o.id]) || [], manage = o.role === "owner" || o.role === "admin";
      var owners = r.filter(function (m) { return !m.pending && m.role === "owner"; }).length;
      var rows = r.map(function (m) {
        var t = ROLE_TEXT[m.role] || [m.role, ""], canTouch = manage && !m.pending && !m.is_me && (o.role === "owner" || m.role !== "owner");
        var roleCell = canTouch ? '<form class="dr-role-form" data-role-form="' + esc(o.id) + '" data-user="' + esc(m.user_id) + '"><label class="sr-only" for="role-' + esc(m.user_id) + '">Role for ' + esc(m.display_name) + '</label><select id="role-' + esc(m.user_id) + '" name="role">' + roleOptions(o.role, m.role) + '</select> <button type="submit" class="ccx-btn small">Change</button></form>' : esc(t[0]);
        var act = "";
        if (m.pending && manage) act = '<button type="button" class="ccx-btn small" data-revoke="' + esc(m.invitation_id) + '" data-kind="' + esc(m.invite_kind || "account") + '">Revoke invitation</button>';
        else if (canTouch) act = '<button type="button" class="ccx-btn small" data-remove="' + esc(m.user_id) + '" data-org="' + esc(o.id) + '">Remove</button>';
        else if (m.is_me && !(m.role === "owner" && owners < 2)) act = '<button type="button" class="ccx-btn small" data-remove="' + esc(m.user_id) + '" data-org="' + esc(o.id) + '" data-leave="1">Leave</button>';
        return [esc(m.display_name) + (m.is_me ? " " + pill("You") : ""), roleCell, '<span class="ccx-muted">' + esc(t[1]) + "</span>", m.pending ? pill("Invited, not yet accepted", "review") : esc(day(m.joined_at)), act];
      });
      var form = manage ? '<form class="dr-invite" data-invite-org="' + esc(o.id) + '"><h3>Invite a teammate</h3><div class="dr-invite-row"><label>Work email<input type="email" name="email" required autocomplete="off" maxlength="254"></label><label>Role<select name="role">' + roleOptions(o.role, "member") + '</select></label><button type="submit" class="ccx-btn small primary">Send invitation</button></div>' +
        '<p class="ccx-muted">They see the invitation on this Team page after signing in to a business account with that email. No email is sent, and the result looks the same whether or not an account exists yet.</p></form>' : '<p class="ccx-muted">Only owners and admins can invite teammates or change roles.</p>';
      return '<section class="dr-card" data-real-team="' + esc(o.id) + '"><header class="dr-sec"><h2>' + esc(o.name) + "</h2><p>Your role: " + esc((ROLE_TEXT[o.role] || [o.role])[0]) + "</p></header>" +
        table([{ label: "Name" }, { label: "Role" }, { label: "Can do" }, { label: "Since" }, { label: "" }], rows, "Only you so far.") + form + "</section>";
    }).join("") : '<p class="ccx-empty">No brand workspace yet. Create one in <a href="#/deal-room/live">Connected deals</a>, or accept an invitation above.</p>';
    return head("Team", "Who can act for your brand. Roles are enforced on the server: only owners and admins sign terms, record payments or manage the team; approvers approve delivered work and concepts; reviewers ask for changes but cannot approve.", String(orgs.length), orgs.length === 1 ? "workspace" : "workspaces") +
      source("organizations, org_memberships, org_invitations, org_email_invitations via org_team() and my_org_invitations()", data) + inv + body;
  }

  /* ---------------- actions ---------------- */

  function say(text, bad) { var s = document.getElementById("ccxStatus"); if (s) { s.textContent = text; s.classList.toggle("is-error", !!bad); } }
  function busy(btn, on) { if (btn) { btn.disabled = on; if (on) btn.setAttribute("aria-busy", "true"); else btn.removeAttribute("aria-busy"); } }
  function bindActions(el, page, query, sub, data) {
    var again = function (msg, hash) { say(msg); if (hash && location.hash !== hash) { location.hash = hash; return; } mount(el, page, query, sub); };
    var fail = function (btn) { return function (e) { busy(btn, false); say((e && e.message) || "The server refused this request.", true); }; };
    function on(sel, ev, fn) { Array.prototype.forEach.call(el.querySelectorAll(sel), function (n) { n.addEventListener(ev, function (e) { if (ev === "submit") e.preventDefault(); fn(n, e); }); }); }
    on("[data-issue]", "submit", function (fm) {
      var b = fm.querySelector("button"); busy(b, true);
      L().issueInvoice(fm.getAttribute("data-issue"), fm.elements.instructions.value.trim()).then(function (id) { again("Invoice issued.", id ? "#/deal-room/invoices/" + encodeURIComponent(id) : ""); }, fail(b));
    });
    on("[data-inv-print]", "click", function () { root.print(); });
    on("[data-inv-pdf]", "click", function (b) { if (!invoicePdf(data, b.getAttribute("data-inv-pdf"))) say("The PDF could not be built in this browser.", true); });
    on("[data-csv]", "click", function (b) {
      if (b.getAttribute("data-csv") === "invoices") csvDownload("creator-hub-invoices.csv", ["Number", "Brief", "Creator", "Brand", "Item", "Amount", "Currency", "Issued", "Due", "State"],
        allInvoices(data).map(function (x) { var v = x.inv; return [v.number, v.brief_title, v.creator_name, v.org_name, kindText(v.kind), (Number(v.amount_minor) / 100).toFixed(2), v.currency, iso(v.issued_at), iso(v.due_date), x.state.label]; }));
      else csvDownload("creator-hub-history.csv", ["When (UTC)", "Deal", "Counterparty", "Decision", "Record"], historyRows(data, q(query)).map(function (x) { return [new Date(x.e.at).toISOString(), x.d.title, x.d.them, x.e.text, x.e.source]; }));
    });
    on("[data-chat-send]", "submit", function (fm) {
      var body = fm.elements.body.value.trim(); if (!body) return;
      var d = data.deals.filter(function (x) { return x.key === fm.getAttribute("data-chat-send"); })[0]; if (!d) return;
      var b = fm.querySelector("button"); busy(b, true);
      L().sendMessage(d.row.brief_id, d.row.creator_id, body).then(function () { again("Message sent."); }, fail(b));
    });
    on("[data-invite-org]", "submit", function (fm) {
      var b = fm.querySelector("button"); busy(b, true);
      L().inviteByEmail(fm.getAttribute("data-invite-org"), fm.elements.email.value.trim(), fm.elements.role.value).then(function () { again("Invitation recorded. It appears on their Team page when they sign in with that email."); }, fail(b));
    });
    on("[data-role-form]", "submit", function (fm) {
      var b = fm.querySelector("button"); busy(b, true);
      L().setMemberRole(fm.getAttribute("data-role-form"), fm.getAttribute("data-user"), fm.elements.role.value).then(function () { again("Role changed."); }, fail(b));
    });
    on("[data-revoke]", "click", function (b) { busy(b, true); L().revokeOrgInvitation(b.getAttribute("data-revoke"), b.getAttribute("data-kind")).then(function () { again("Invitation revoked."); }, fail(b)); });
    on("[data-remove]", "click", function (b) {
      // Two steps, no dialog: the first press asks for confirmation in place.
      if (!b.hasAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = b.hasAttribute("data-leave") ? "Confirm: leave this brand" : "Confirm removal"; b.classList.add("danger"); return; }
      busy(b, true);
      L().removeMember(b.getAttribute("data-org"), b.getAttribute("data-remove")).then(function () { again(b.hasAttribute("data-leave") ? "You left this brand." : "Removed from the team."); }, fail(b));
    });
    on("[data-org-answer]", "click", function (b) {
      busy(b, true);
      L().answerOrgInvitation(b.getAttribute("data-org-answer"), b.getAttribute("data-accept") === "1").then(function (r) { again(r === "accepted" ? "You joined the team." : "Invitation declined."); }, fail(b));
    });
  }

  /* ---------------- mount ---------------- */

  function render(page, data, query, roster, sub, invites) {
    if (page === "") return overview(data);
    if (page === "deals") return deals(data, query);
    if (page === "chat") return chat(data, query);
    if (page === "history") return history(data, query);
    if (page === "invoices") return invoiceDoc(data, sub || "");
    if (page === "calendar") return calendar(data);
    if (page === "payments") return payments(data, query);
    if (page === "usage-rights") return rights(data);
    if (page === "analytics") return analytics(data);
    if (page === "team") return team(data, roster, invites);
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

  function mount(el, page, query, sub) {
    if (!el) return;
    el.setAttribute("aria-busy", "true");
    load().then(function (data) {
      if (!data) { state.mode = "local"; if (root.CH_route) root.CH_route(true); return; }
      state.mode = "real";
      var isTeam = page === "team" && data.side === "business";
      var rosterP = isTeam ? Promise.all((data.orgs || []).map(function (o) { return L().team(o.id).then(function (r) { return [o.id, r || []]; }, function () { return [o.id, []]; }); })) : Promise.resolve([]);
      var invitesP = isTeam && L().myOrgInvitations ? L().myOrgInvitations().then(function (r) { return r || []; }, function () { return []; }) : Promise.resolve([]);
      return Promise.all([rosterP, invitesP]).then(function (got) {
        var roster = {}; got[0].forEach(function (p) { roster[p[0]] = p[1]; });
        el.innerHTML = render(page, data, query, roster, sub, got[1]);
        el.removeAttribute("aria-busy");
        el.setAttribute("data-real-ready", page || "overview");
        if (root.DRCharts) root.DRCharts.bind(el);
        bindFilters(el);
        bindActions(el, page, query, sub, data);
      });
    }).catch(function (e) {
      el.removeAttribute("aria-busy");
      el.setAttribute("data-real-error", "1");
      el.innerHTML = '<section class="dr-card" role="alert"><h2>The shared record could not be read</h2><p>' + esc(root.CH_errText ? root.CH_errText(e) : (e && e.message) || "Unknown error") + ' Nothing on this page is shown from the browser-only demo while the record is unreachable.</p><p><button type="button" class="ccx-btn small" data-real-retry>Try again</button></p></section>';
      var b = el.querySelector("[data-real-retry]"); if (b) b.addEventListener("click", function () { mount(el, page, query, sub); });
    });
  }

  /* Should this page try the shared record? Only signed-in visitors, only desk pages,
     and not after the record was found unavailable on this page load. */
  function wants(page, signedIn) { return !!(signedIn && PAGES[page || ""] === 1 && state.mode !== "local" && L()); }

  root.DealReal = { wants: wants, mount: mount, load: load, STAGES: STAGES, mode: function () { return state.mode; }, _normalise: normalise };
})(window);
