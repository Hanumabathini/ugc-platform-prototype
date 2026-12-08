/* Post a Deal, as a hiring desk for the Business workspace.

   Your briefs → applicants → compare two or three side by side → send an offer, all on one page,
   so the business never loses its place. Everything reads and writes the shared store (js/market.js);
   offers become versioned agreements in the Deal Room deal record. Payments stay direct:
   this page only shows what the business reported and what the creator confirmed.

   Pricing: Phase 1 Founding Cohort — the first 5 hires (completed Digital
   Handshakes) are free. The cap lives in js/plans.js (FOUNDING_COHORT_HIRE_CAP).
   A blocked post or offer explains that a Business & Agency workspace is
   coming later and is not for sale. No payment is processed here.
   Creators use the board 100% free in Phase 1, with no daily apply cap. */

(function (root) {

  "use strict";

  var M = root.Market, S = root.CCStore;

  if (!M || !S) return;

  var KEY = "creatorhub.hiringDesk.ui";

  var ui = { tab: "briefs", brief: "", compare: [], offerFor: "", msg: "", errors: {}, draft: null, preview: false };

  try { var sv = JSON.parse(root.sessionStorage.getItem(KEY) || "{}"); if (sv.tab) ui.tab = sv.tab; if (sv.brief) ui.brief = sv.brief; if (Array.isArray(sv.compare)) ui.compare = sv.compare.slice(0, 3); } catch (e) {}

  function keep() { try { root.sessionStorage.setItem(KEY, JSON.stringify({ tab: ui.tab, brief: ui.brief, compare: ui.compare })); } catch (e) {} }

  function h(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function el(id) { return document.getElementById(id); }

  /* Your briefs only: briefs this account posted, plus the labelled sample
     briefs. Another account's briefs stay public on the board, but their
     applicants are never visible here. */
  function mine() {
    var uid = M.currentUserId ? M.currentUserId() : "";
    /* Sample briefs appear only in the labelled sample walkthrough. */
    var samples = !!(root.DealData && root.DealData.sampleMode());
    return M.briefs().filter(function (b) { return b.businessLocal && (b.sample ? samples : b.ownerUid === uid); });
  }

  function deal(id) { return id ? S.state.deals.filter(function (d) { return d.id === id; })[0] : null; }

  function day(iso) { return iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; }

  /* Pluralisation and relative dates come from the store, with a local fallback. */
  function pc(n, one, many) { return M.countLabel ? M.countLabel(n, one, many) : n + " " + (n === 1 ? one : (many || one + "s")); }

  function rel(iso) { return M.relativeDate ? M.relativeDate(iso) : (iso || ""); }

  /* What the business sees about money on a deal. CreatorsHire never moves the money. */
  function payLine(d) {
    if (!d) return "";
    var a = S.agreed(d), st = S.status(d), mm = S.money(d);
    if (!a) return st.label + (S.pending(d) ? ", version " + S.pending(d).n + " waiting for " + (S.pending(d).accepted.creator ? "you" : d.creator.name) : "");
    if (mm.contracted && mm.confirmed >= mm.contracted) return "Paid in full, " + d.creator.name + " confirmed receipt of " + S.fmt(mm.confirmed);
    if (mm.reported) return "You reported paying " + S.fmt(mm.reported) + ", " + d.creator.name + " has not confirmed receipt yet";
    return st.label + ", agreed " + S.fmt(mm.contracted) + ", you pay " + d.creator.name + " directly";
  }

  /* Message an applicant. Never a silent no-op: a deal thread opens when one
     exists; otherwise a direct conversation with the applicant is created (or
     opened) and the business is told where it is. */
  function openMessage(ap) {
    var c = M.creatorOf(ap);
    var name = c.full || c.name || ap.creatorName || "this creator";
    /* With a deal, the conversation is the deal's own gated chat. */
    if (ap.dealId && root.CCDeals) { location.hash = root.CCDeals.dealHref("business", ap.dealId) + "/chat"; return; }
    if (ap.creatorId && typeof root.messageCreator === "function") {
      root.messageCreator(ap.creatorId);
      return;
    }
    var conv = null;
    try { conv = M.conversation("business", ap.creatorId || ("app:" + ap.id), name); } catch (e) { conv = null; }
    if (conv && root.CCBridge && typeof root.CCBridge.openConversation === "function") {
      root.CCBridge.openConversation(conv.id);
      return;
    }
    ui.msg = "Message thread opened with " + name + ". Find it in Messages — it is saved on this device.";
    render();
  }

  /* ---------- your briefs and applicants ---------- */

  function applicantRow(a, b) {
    var c = M.creatorOf(a), q = M.quote(a, b), d = deal(a.dealId), on = ui.compare.indexOf(a.id) >= 0;
    var status = a.status === "declined" ? "Declined" : a.status === "offered" || d ? (d ? payLine(d) : "Offer sent") : a.shortlisted ? "Shortlisted" : "New";
    return '<article class="hd-app' + (on ? " on" : "") + (a.status === "declined" ? " out" : "") + '">' +
      '<label class="hd-pick"><input type="checkbox" data-compare="' + h(a.id) + '"' + (on ? " checked" : "") + (a.status === "declined" || (!on && ui.compare.length >= 3) ? " disabled" : "") + '><span class="sr">Compare ' + h(c.full || c.name) + "</span></label>" +
      '<div class="hd-app-main"><div class="hd-app-top"><b>' + (c.id ? '<a href="#/in/' + h(c.id) + '">' + h(c.full || c.name) + "</a>" : h(c.full || c.name)) + "</b>" +
      (a.creatorLocal ? ' <span class="hd-tag">Your creator workspace</span>' : a.sample ? ' <span class="hd-tag">Sample applicant</span>' : "") +
      '<span class="hd-status">' + h(status) + "</span></div>" +
      '<p class="hd-note">“' + h(a.note) + "”</p>" +
      '<p class="hd-facts">' + S.fmt(a.askCents) + " per video, " + S.fmt(q.totalCents) + " for " + pc(b.count, "video") + ", " + (a.turnaroundDays ? a.turnaroundDays + "-day turnaround" : "turnaround not given") + ", " + h(a.usageOk) + ", applied " + h(rel(a.createdOn)) + "</p>" +
      '<div class="hd-actions">' + (a.status === "declined" ? "" :
        (d ? '<a class="btn small" href="' + root.CCDeals.dealHref("business", d.id) + '">Open the deal</a><button type="button" class="btn small ghost" data-msg="' + h(a.id) + '">Message</button>' :
          '<button type="button" class="btn small" data-offer="' + h(a.id) + '">Send offer</button><button type="button" class="btn small ghost" data-short="' + h(a.id) + '">' + (a.shortlisted ? "Remove from shortlist" : "Shortlist") + '</button><button type="button" class="btn small ghost" data-msg="' + h(a.id) + '">Message</button><button type="button" class="btn small ghost" data-decline="' + h(a.id) + '">Decline</button>')) +
      "</div>" + (ui.offerFor === a.id ? offerForm(a, b) : "") + "</div></article>";
  }

  function offerForm(a, b) {
    var q = M.quote(a, b), c = M.creatorOf(a);
    return '<form class="hd-offer" id="hdOffer" data-app="' + h(a.id) + '" novalidate><p class="hd-offer-h">Offer to ' + h(c.full || c.name) + "</p>" +
      '<div class="hd-offer-grid">' +
      '<label for="hdFee">Production fee, total</label><input id="hdFee" inputmode="decimal" value="' + S.centsToInput(q.feeCents) + '" aria-describedby="hdOfferMsg">' +
      '<label for="hdUsageFee">Licensing fee</label><input id="hdUsageFee" inputmode="decimal" value="' + S.centsToInput(q.usageFeeCents) + '" aria-describedby="hdOfferMsg">' +
      '<label for="hdDue">Final delivery date</label><input id="hdDue" type="date" value="' + h(b.deadline) + '" aria-describedby="hdOfferMsg">' +
      '<label for="hdMonths">Paid usage</label><select id="hdMonths">' + [0, 1, 3, 6, 12].map(function (n) { return '<option value="' + n + '"' + (n === (b.usagePaid ? b.usageMonths : 0) ? " selected" : "") + ">" + (n ? pc(n, "month") + " of paid ads" : "Organic only") + "</option>"; }).join("") + "</select>" +
      "</div><p class=\"hd-msg\" id=\"hdOfferMsg\" role=\"alert\">" + h(ui.msg) + "</p>" +
      '<div class="hd-actions"><button class="btn" type="submit">Send offer (version 1)</button><button type="button" class="btn ghost" data-offer-cancel="1">Cancel</button></div>' +
      '<p class="hd-fine">Sending records your acceptance of these terms. ' + h(c.full || c.name) + " must accept the same version before anything is agreed. You pay them directly; CreatorsHire never holds or moves money.</p></form>";
  }

  function compareView(b) {
    var apps = ui.compare.map(function (id) { return M.state().applications.filter(function (a) { return a.id === id; })[0]; }).filter(function (a) { return a && a.briefId === b.id; });
    if (apps.length < 2) return '<div class="hd-tray"><span>' + (apps.length ? "Pick one more applicant to compare." : "Tick two or three applicants to compare them side by side.") + "</span></div>";
    var rows = [
      ["Portfolio", function (a, c) { return c.clips && c.clips.length ? "<ul>" + c.clips.map(function (x) { return "<li>" + h(x) + "</li>"; }).join("") + "</ul><span>" + h(c.views) + " median views (self-reported)" + (c.onTime != null ? ", " + c.onTime + "% on time" : "") + "</span>" : "<span>No portfolio on file yet</span>"; }],
      ["Total cost", function (a) { var q = M.quote(a, b); return "<b>" + S.fmt(q.totalCents) + "</b><span>" + S.fmt(a.askCents) + " × " + b.count + (q.usageFeeCents ? " + " + S.fmt(q.usageFeeCents) + " licensing" : "") + "</span>"; }],
      ["Rate check", function (a) { var over = a.askCents - b.budgetMaxCents; return over > 0 ? "<b>" + S.fmt(over) + " over</b><span>your top of " + S.fmt(b.budgetMaxCents) + " per video</span>" : "<b>Within budget</b><span>" + S.fmt(b.budgetMinCents) + "–" + S.fmt(b.budgetMaxCents) + " per video</span>"; }],
      ["Turnaround", function (a) { return "<b>" + (a.turnaroundDays ? a.turnaroundDays + " days" : "Not given") + "</b>"; }],
      ["Usage rights", function (a) { return "<span>" + h(a.usageOk) + "</span>"; }],
      ["", function (a) { return deal(a.dealId) ? '<a class="btn small" href="' + root.CCDeals.dealHref("business", a.dealId) + '">Open the deal</a>' : a.status === "declined" ? "" : '<button type="button" class="btn small" data-offer="' + h(a.id) + '">Send offer</button>'; }]
    ];
    return '<section class="hd-compare" aria-label="Compare applicants"><div class="hd-compare-head"><h3>Comparing ' + pc(apps.length, "applicant") + "</h3><button type=\"button\" class=\"btn small ghost\" data-clear-compare=\"1\">Clear</button></div>" +
      '<div class="hd-table-wrap"><table class="hd-table"><thead><tr><th scope="col"><span class="sr">Measure</span></th>' + apps.map(function (a) { var c = M.creatorOf(a); return '<th scope="col">' + h(c.full || c.name) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr><th scope=\"row\">" + r[0] + "</th>" + apps.map(function (a) { return "<td>" + r[1](a, M.creatorOf(a)) + "</td>"; }).join("") + "</tr>"; }).join("") +
      "</tbody></table></div></section>";
  }

  function briefsView() {
    var list = mine();
    if (!list.length) return '<div class="hd-empty"><p><b>No briefs yet.</b></p><p>Write one and creators can apply from Find Deals.</p><p class="hd-price">' + h(pricingLine()) + '</p><button type="button" class="btn" data-tab="write">Write a brief</button></div>';
    if (!ui.brief || !list.some(function (b) { return b.id === ui.brief; })) ui.brief = list[0].id;
    var b = M.brief(ui.brief), apps = M.applications(b.id).slice().sort(function (x, y) { return (x.status === "declined") - (y.status === "declined") || (y.shortlisted - x.shortlisted); });
    return (ui.msg ? '<p class="hd-msg" role="status">' + h(ui.msg) + "</p>" : "") +
      '<div class="hd-layout"><nav class="hd-briefs" aria-label="Your briefs">' + list.map(function (x) {
      var n = M.applications(x.id).length;
      return '<button type="button" class="hd-brief' + (x.id === b.id ? " on" : "") + '" data-brief="' + h(x.id) + '" aria-current="' + (x.id === b.id) + '"><b>' + h(x.title) + "</b><span>" + pc(n, "applicant") + ", deliver by " + day(x.deadline) + "</span></button>";
    }).join("") + "</nav>" +
      '<div class="hd-main"><div class="hd-brief-head"><h2>' + h(b.title) + '</h2><p class="small muted">' + h(b.niche) + ", " + h(M.budgetLabel(b)) + ", " + h(M.usageLabel(b)) + '</p><p class="hd-sub"><a href="#/campaigns/' + h(b.id) + '">See it as creators do</a></p></div>' +
      compareView(b) +
      '<div class="hd-apps">' + (apps.length ? apps.map(function (a) { return applicantRow(a, b); }).join("") : '<div class="hd-empty"><p>No applicants yet. Creators see this brief in Find Deals now.</p></div>') + "</div></div></div>";
  }

  /* ---------- write a brief ---------- */

  /* The structured brief: scope, money, time-zone-stamped dates, usage window,
     billing country, eligibility region, audience and language. Each field
     carries into version 1 of every offer made from this brief. */
  var FIELDS = [
    ["brand", "Brand name", "text"], ["title", "Brief title", "text"], ["niche", "Niche", "niche"], ["count", "Number of videos", "count"],
    ["deliverables", "Deliverable scope", "textarea", "Length, aspect ratio, raw or edited files, hook variants, captions"], ["hook", "Opening line or idea", "text", "The first three seconds, in your words"],
    ["currency", "Currency", "currency"], ["budgetMin", "Budget per video, from", "money"], ["budgetMax", "Budget per video, up to", "money"],
    ["timezone", "Time zone for all dates", "text", "Dates mean end of day in this zone, for example America/Chicago"],
    ["shipBy", "Product ships by (optional)", "date"], ["firstCutBy", "First cut due (optional)", "date"], ["deadline", "Final delivery date", "date"], ["finalApprovalBy", "Final approval by (optional)", "date"],
    ["revisionsIncluded", "Included revision rounds", "revisions"],
    ["usageMonths", "Usage window", "usage", "Organic use on your channels is always included"], ["channels", "Where paid ads run (optional)", "text", "For example Meta, TikTok"], ["payTerms", "Payment", "pay"],
    ["billingCountry", "Your billing country", "text", "Where invoices are addressed"], ["eligibleRegion", "Creator eligibility and shipping region", "text", "For example United States and Canada"],
    ["audience", "Audience (optional)", "text", "Who the content is for"], ["language", "Content language", "text"],
    ["shipping", "Product shipping notes (optional)", "text"], ["banned", "Claims to avoid (optional)", "text"], ["email", "Work email (private)", "email", "Never shown to creators unless you choose to share it after terms are agreed"]
  ];

  var REQUIRED = ["brand", "title", "niche", "count", "deliverables", "currency", "budgetMin", "timezone", "deadline", "payTerms", "billingCountry", "eligibleRegion", "language", "email"];

  function pricingLine() {
    try {
      if (root.Plans && typeof root.Plans.nextBriefLine === "function") { var l = root.Plans.nextBriefLine(); if (l) return l; }
    } catch (e) {}
    if (M.nextBriefPricing) return M.nextBriefPricing().line;
    return "Founding Cohort — your first 5 hires are free. No payment is taken.";
  }

  function draft() {
    var st = root.DealData ? root.DealData.settings() : {};
    if (!ui.draft) ui.draft = { brand: M.businessName(), count: "3", usageMonths: "3", payTerms: "7 days after approval", deadline: S.addDays(S.today(), 21),
      currency: st.currency || "USD", timezone: st.timezone || "UTC", revisionsIncluded: String(st.revisionsIncluded != null ? st.revisionsIncluded : 2), language: "English" };
    return ui.draft;
  }

  function validate(v) {
    var e = {};
    REQUIRED.forEach(function (k) { if (!String(v[k] || "").trim()) e[k] = "Required."; });
    if (v.budgetMin && (S.toCents(v.budgetMin) == null || S.toCents(v.budgetMin) <= 0)) e.budgetMin = "Enter an amount, for example 400.";
    if (v.budgetMax && S.toCents(v.budgetMax) == null) e.budgetMax = "Enter an amount, for example 600.";
    if (!e.budgetMin && v.budgetMax && S.toCents(v.budgetMax) < S.toCents(v.budgetMin)) e.budgetMax = "Must be at least the starting budget.";
    if (v.deadline && S.daysUntil(v.deadline) < 1) e.deadline = "Pick a date after today.";
    if (v.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) e.email = "Enter a valid email.";
    if (v.timezone) { try { new Intl.DateTimeFormat("en-US", { timeZone: v.timezone }); } catch (x) { e.timezone = "Use a time zone name like America/Chicago."; } }
    if (v.firstCutBy && v.deadline && v.firstCutBy > v.deadline) e.firstCutBy = "Must be on or before the final delivery date.";
    if (v.shipBy && v.deadline && v.shipBy > v.deadline) e.shipBy = "Must be before the final delivery date.";
    if (v.finalApprovalBy && v.deadline && v.finalApprovalBy < v.deadline) e.finalApprovalBy = "Must be on or after the final delivery date.";
    return e;
  }

  function field(f) {
    var v = draft()[f[0]] || "", id = "hd-" + f[0], err = ui.errors[f[0]], req = REQUIRED.indexOf(f[0]) >= 0;
    var desc = (f[3] ? id + "-hint " : "") + id + "-err";
    var attrs = ' id="' + id + '" name="' + f[0] + '" aria-describedby="' + desc + '"' + (err ? ' aria-invalid="true"' : "") + (req ? " required" : "");
    var input;
    if (f[2] === "textarea") input = "<textarea" + attrs + ' rows="2">' + h(v) + "</textarea>";
    else if (f[2] === "niche") input = "<select" + attrs + '><option value="">Choose…</option>' + M.NICHES.map(function (n) { return "<option" + (n === v ? " selected" : "") + ">" + h(n) + "</option>"; }).join("") + "</select>";
    else if (f[2] === "count") input = "<input" + attrs + ' type="number" min="1" max="20" step="1" value="' + h(v) + '">';
    else if (f[2] === "usage") input = "<select" + attrs + ">" + [0, 1, 3, 6, 12, "perpetual"].map(function (n) { return '<option value="' + n + '"' + (String(n) === String(v) ? " selected" : "") + ">" + (n === "perpetual" ? "Organic only, perpetual" : n ? pc(n, "month") + " of paid ads" : "Organic only, no paid ads") + "</option>"; }).join("") + "</select>";
    else if (f[2] === "currency") input = "<select" + attrs + ">" + (root.DealData ? root.DealData.CURRENCIES : ["USD"]).map(function (c) { return "<option" + (c === v ? " selected" : "") + ">" + h(c) + "</option>"; }).join("") + "</select>";
    else if (f[2] === "revisions") input = "<select" + attrs + ">" + [0, 1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (String(n) === String(v) ? " selected" : "") + ">" + pc(n, "round") + "</option>"; }).join("") + "</select>";
    /* Payment options come from the store's structured pay terms (days + label),
       so the brief stores a number, not free text. */
    else if (f[2] === "pay") input = "<select" + attrs + ">" + (M.PAY_TERMS || ["Paid on approval", "7 days after approval", "15 days after approval", "30 days after approval"].map(function (n) { return { label: n }; })).map(function (n) { return "<option" + (n.label === v ? " selected" : "") + ">" + h(n.label) + "</option>"; }).join("") + "</select>";
    else input = "<input" + attrs + ' type="' + (f[2] === "date" ? "date" : f[2] === "email" ? "email" : "text") + '"' + (f[2] === "money" ? ' inputmode="decimal"' : "") + ' value="' + h(v) + '">';
    return '<div class="hd-field hd-' + f[2] + '"><label for="' + id + '">' + h(f[1]) + (req ? "" : "") + "</label>" + input +
      (f[3] ? '<span class="hd-hint" id="' + id + '-hint">' + h(f[3]) + "</span>" : "") + '<span class="hd-err" id="' + id + '-err">' + h(err || "") + "</span></div>";
  }

  function previewBrief(v) {
    var min = S.toCents(v.budgetMin) || 0, max = S.toCents(v.budgetMax) || min, months = parseInt(v.usageMonths, 10) || 0;
    return { id: "preview", brand: v.brand || "Your brand", verified: false, niche: v.niche || "Niche", title: v.title || "Your brief title", hook: v.hook, budgetMinCents: min, budgetMaxCents: max, count: parseInt(v.count, 10) || 1,
      deliverables: v.deliverables || "", deadline: v.deadline || S.today(), usageMonths: months, usagePaid: months > 0, channels: v.channels,
      payDueDays: M.payDueDaysFor ? M.payDueDaysFor(v.payTerms) : 7, payTerms: v.payTerms, shipping: v.shipping, banned: v.banned, sample: false };
  }

  function writeView() {
    var errs = Object.keys(ui.errors).length;
    var v = draft(), pb = previewBrief(v);
    return '<form class="hd-form" id="hdForm" novalidate>' +
      (errs ? '<div class="hd-summary" role="alert" tabindex="-1" id="hdSummary"><b>' + (errs === 1 ? "1 field needs" : errs + " fields need") + " attention.</b> " + Object.keys(ui.errors).map(function (k) { var f = FIELDS.filter(function (x) { return x[0] === k; })[0]; return '<a href="#hd-' + k + '" data-focus="hd-' + k + '">' + h(f ? f[1] : k) + "</a>"; }).join(", ") + "</div>" : "") +
      '<p class="hd-price">' + h(pricingLine()) + "</p>" +
      (ui.msg ? '<p class="hd-msg" role="status">' + h(ui.msg) + ' <a href="#/plans">See Plans</a></p>' : "") +
      '<div class="hd-form-grid">' + FIELDS.map(field).join("") + "</div>" +
      '<p class="hd-fine">Creators see everything above except your email. Applications reach you here and in Deal Room. Until the backend is live, briefs reach only the creator workspace in this browser.</p>' +
      '<div class="hd-actions"><button class="btn" type="submit">Publish brief</button><button type="button" class="btn ghost" data-preview="1">' + (ui.preview ? "Hide creator view" : "Preview as a creator") + "</button></div>" +
      (ui.preview ? '<div class="hd-preview"><p class="small muted">What creators will see</p>' + previewCard(pb) + "</div>" : "") + "</form>";
  }

  function previewCard(b) {
    return '<div class="fd-card selected"><div class="fd-card-top"><span class="fd-logo" aria-hidden="true">' + h(b.brand.charAt(0)) + '</span><span class="fd-brand">' + h(b.brand) + '</span><span class="fd-niche">' + h(b.niche) + "</span></div><h3 class=\"fd-title\">" + h(b.title) + "</h3>" +
      '<dl class="fd-terms"><div><dt>Budget per video</dt><dd>' + h(M.budgetLabel(b).replace(" per video", "")) + "</dd></div><div><dt>Deliverables</dt><dd>" + b.count + (b.count === 1 ? " video" : " videos") + "</dd></div><div><dt>Deadline</dt><dd>" + h(M.deadlineLabel(b).replace(/ \(.*/, "")) + "</dd></div><div><dt>Paid usage</dt><dd>" + (b.usagePaid ? pc(b.usageMonths, "month") : "None") + "</dd></div></dl></div>";
  }

  function render() {
    var r = el("hdRoot"); if (!r) return;
    var n = mine().length;
    r.innerHTML = '<div class="hd-tabs" role="tablist" aria-label="Hiring desk"><button type="button" role="tab" data-tab="briefs" aria-selected="' + (ui.tab === "briefs") + '">Your briefs and applicants <span>' + n + "</span></button>" +
      '<button type="button" role="tab" data-tab="write" aria-selected="' + (ui.tab === "write") + '">Write a brief</button></div>' +
      '<div role="tabpanel">' + (ui.tab === "write" ? writeView() : briefsView()) + "</div>";
  }

  function readForm(f) { var v = {}; FIELDS.forEach(function (x) { var i = f.elements[x[0]]; if (i) v[x[0]] = i.value.trim(); }); return v; }

  function publish(f) {
    var v = readForm(f); ui.draft = v; ui.errors = validate(v);
    if (Object.keys(ui.errors).length) { render(); var s = el("hdSummary"); if (s) s.focus(); return; }
    try {
      if (root.Plans && typeof root.Plans.canPostBrief === "function" && !root.Plans.canPostBrief()) {
        ui.msg = (root.Plans.postBriefBlockReason ? root.Plans.postBriefBlockReason() : "The Founding Cohort hire cap has been reached — see Plans.");
        render();
        return;
      }
    } catch (e) {}
    var block = root.DealData ? root.DealData.can("post-brief", "business") : "";
    if (block) { ui.msg = block; render(); return; }
    var res = M.postBrief(v);
    if (!res.ok) { ui.errors = { budgetMin: res.msg }; render(); return; }
    /* Audit log (admin console): guarded — a no-op unless admin.js is loaded. */
    if (typeof root.CH_ADMIN_LOG === 'function') root.CH_ADMIN_LOG('brief.publish', 'Brief published: ' + res.brief.title + ' (' + res.brief.brand + ').');
    ui.draft = null; ui.preview = false; ui.tab = "briefs"; ui.brief = res.brief.id; ui.compare = []; keep();
    var tp = null;
    try { tp = root.Plans && typeof root.Plans.getPlan === "function" ? root.Plans.getPlan() : null; } catch (e) {}
    var left = tp && tp.foundingHiresRemaining != null ? tp.foundingHiresRemaining : null;
    ui.msg = left == null
      ? "Published. Creators can apply from Find Deals now."
      : "Published — Founding Cohort, " + left + " of " + (tp.foundingHireCap || 5) + " free hires remaining. Creators can apply from Find Deals now.";
    render();
  }

  function sendOffer(f) {
    var block = root.DealData ? root.DealData.can("send-offer", "business") : "";
    if (block) { ui.msg = block; el("hdOfferMsg").textContent = block; return; }
    var r = M.sendOffer(f.dataset.app, { fee: el("hdFee").value, usageFee: el("hdUsageFee").value, deadline: el("hdDue").value, usageMonths: el("hdMonths").value });
    if (!r.ok) { ui.msg = r.msg; el("hdOfferMsg").textContent = r.msg; return; }
    var a = M.state().applications.filter(function (x) { return x.id === f.dataset.app; })[0];
    ui.offerFor = ""; ui.msg = "Offer sent to " + (M.creatorOf(a).full || M.creatorOf(a).name) + ". You are still on this brief."; render(); var row = document.querySelector('[data-compare="' + f.dataset.app + '"]'); row = row && row.closest(".hd-app"); if (row) row.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t.closest || !t.closest("#hdRoot")) return;
    var x;
    if ((x = t.closest("[data-tab]"))) { ui.tab = x.dataset.tab; ui.errors = {}; ui.msg = ""; keep(); render(); try { history.replaceState(null, "", "#/deal-room/briefs" + (ui.tab === "write" ? "/new" : "")); } catch (e) {} return; }
    if ((x = t.closest("[data-brief]"))) { ui.brief = x.dataset.brief; ui.compare = []; ui.offerFor = ""; ui.msg = ""; keep(); render(); return; }
    if ((x = t.closest("[data-offer]"))) { ui.offerFor = x.dataset.offer; ui.msg = ""; render(); var fee = el("hdFee"); if (fee) { fee.focus(); fee.scrollIntoView({ block: "center" }); } return; }
    if (t.closest("[data-offer-cancel]")) { ui.offerFor = ""; render(); return; }
    if ((x = t.closest("[data-short]"))) { var a = M.state().applications.filter(function (y) { return y.id === x.dataset.short; })[0]; M.shortlist(a.id, !a.shortlisted); render(); return; }
    if ((x = t.closest("[data-decline]"))) { M.decline(x.dataset.decline); ui.compare = ui.compare.filter(function (id) { return id !== x.dataset.decline; }); ui.msg = "Application declined."; keep(); render(); return; }
    if ((x = t.closest("[data-msg]"))) { var ap = M.state().applications.filter(function (y) { return y.id === x.dataset.msg; })[0]; if (ap) openMessage(ap); return; }
    if (t.closest("[data-clear-compare]")) { ui.compare = []; keep(); render(); return; }
    if (t.closest("[data-preview]")) { ui.draft = readForm(el("hdForm")); ui.preview = !ui.preview; render(); return; }
    if ((x = t.closest("[data-focus]"))) { e.preventDefault(); var f = el(x.dataset.focus); if (f) f.focus(); return; }
  });

  document.addEventListener("change", function (e) {
    var c = e.target.closest && e.target.closest("[data-compare]"); if (!c) return;
    var id = c.dataset.compare;
    ui.compare = c.checked ? ui.compare.concat(id).slice(0, 3) : ui.compare.filter(function (x) { return x !== id; });
    keep(); render(); var again = document.querySelector('[data-compare="' + id + '"]'); if (again) again.focus();
  });

  /* clear a field's error as soon as it becomes valid */
  document.addEventListener("input", function (e) {
    var f = e.target.form; if (!f || f.id !== "hdForm") return;
    var v = readForm(f), name = e.target.name; ui.draft = v;
    if (ui.errors[name] && !validate(v)[name]) { delete ui.errors[name]; e.target.removeAttribute("aria-invalid"); var er = el("hd-" + name + "-err"); if (er) er.textContent = ""; if (!Object.keys(ui.errors).length) { var s = el("hdSummary"); if (s) s.remove(); } }
  });

  document.addEventListener("submit", function (e) {
    if (e.target.id === "hdForm") { e.preventDefault(); publish(e.target); }
    if (e.target.id === "hdOffer") { e.preventDefault(); sendOffer(e.target); }
  });

  M.onChange(function () { if (typeof currentPage !== "undefined" && currentPage === "deal-room" && document.getElementById("hdRoot") && !document.activeElement.closest("#hdForm,#hdOffer")) render(); });

  root.HD = { render: render, ui: ui, payLine: payLine, openMessage: openMessage, pricingLine: pricingLine };

})(window);
