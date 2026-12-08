/* CreatorsHire Deal Room: the collaboration record (Digital Handshake versions, production,
   drafts, invoices, rights) as seen from either side. Both Deal Rooms render the same record.
  

   Direct pay only: invoices record what the business REPORTED paying and what the creator
   confirmed receiving. CreatorsHire does not hold, move or take a cut of any payment. */

(function (root) {
  "use strict";

  var S = root.CCStore, U = root.CCUI, esc = U.esc;

  var AI = [["none", "Not permitted"], ["approval", "Only with written approval per use"], ["permitted", "Permitted"]];

  /* One-shot inline confirmation for the last action, shown by detail() on
     the next render (and by the shell's Deal Room overview, via
     window.CH_dealRoomStatus). No toast popups. */
  var notice = "";

  /* Money in the deal's own currency (the Handshake carries it). CUR is set
     by use(d) at every entry point that renders or acts on one deal. */
  var CUR = "USD";
  function DD() { return root.DealData || null; }
  function use(d) { CUR = d && DD() ? DD().cur(d) : "USD"; return d; }
  function M(c) { return DD() ? DD().money(c, CUR) : S.fmt(c); }

  function aiLabel(v) { var f = AI.filter(function (x) { return x[0] === v; })[0]; return f ? f[1] : "Not stated"; }

  function sideName(d, side) { return d[side].name + (d[side].local ? "" : ""); }

  function who(side) { return side === "creator" ? "Creator" : "Business"; }

  /* The tracker tabs: Agreements (business) and Agreed Work (creator). */
  function dealHref(role, id) { return "#/deal-room/deals/" + id; }

  function emptyTerms() {
    return { deliverables: "", feeCents: 0, usageFeeCents: 0, depositCents: 0, paymentDueDays: 30, deadline: "", revisionsIncluded: 2, extraRevisionCents: 0,
      usageOrganic: true, usagePaid: false, channels: "", usageMonths: 0, whitelisting: false, exclusivityMonths: 0, exclusivityCategory: "", aiLikeness:
"none", licenseAfterPayment: true,
      cancellation: "", disputes: "",
      /* Structured brief fields (Deal Room v2). Dates are end of day in `timezone`. */
      currency: set("currency", "USD"), timezone: set("timezone", "UTC"), shipBy: "", firstCutBy: "", finalApprovalBy: "", reviewDays: set("reviewDays", 3),
      billingCountry: "", eligibleRegion: "", audience: "", language: "", paymentRail: set("paymentRail", "wise"), usagePerpetual: false };
  }

  function set(k, dflt) { try { var v = DD() && DD().settings()[k]; return v == null || v === "" ? dflt : v; } catch (e) { return dflt; } }

  function termFields(t) {
    return [
      { type: "heading", label: "Deliverables and timeline" },
      { key: "deliverables", label: "Deliverables", type: "textarea", value: t.deliverables, required: true, help: "Number of assets, format, length and raw or edited files." },
      { key: "timezone", label: "Time zone for every date", type: "text", value: t.timezone, half: true, help: "IANA name, for example America/Chicago. Dates mean end of day there." },
      { key: "shipBy", label: "Product ships by", type: "date", value: t.shipBy, half: true },
      { key: "firstCutBy", label: "First cut due", type: "date", value: t.firstCutBy, half: true },
      { key: "deadline", label: "Final delivery date", type: "date", value: t.deadline, required: true, half: true },
      { key: "finalApprovalBy", label: "Final approval by", type: "date", value: t.finalApprovalBy, half: true },
      { key: "reviewDays", label: "Review window (days after each submission)", type: "int", value: t.reviewDays, half: true, help: "If no decision is made in time, the content is approved automatically. Payment is never approved automatically." },
      { key: "revisionsIncluded", label: "Included revision rounds", type: "int", value: t.revisionsIncluded, half: true },
      { key: "extraRevisionCents", label: "Charge per extra revision", type: "money", value: t.extraRevisionCents, half: true },
      { type: "heading", label: "Compensation (paid directly by the business)" },
      { key: "currency", label: "Currency", type: "select", options: (DD() ? DD().CURRENCIES : ["USD"]), value: t.currency, half: true },
      { key: "paymentRail", label: "Payment rail (recorded, not processed)", type: "select", options: (DD() ? DD().RAILS : [["other", "Other"]]), value: t.paymentRail, half: true },
      { key: "feeCents", label: "Production fee", type: "money", value: t.feeCents, required: true, half: true },
      { key: "usageFeeCents", label: "Licensing fee", type: "money", value: t.usageFeeCents, half: true },
      { key: "depositCents", label: "Deposit before production", type: "money", value: t.depositCents, half: true, help: "Part of the total, not added to it." },
      { key: "paymentDueDays", label: "Payment due (days after invoice)", type: "int", value: t.paymentDueDays, half: true },
      { type: "heading", label: "Usage rights" },
      { key: "usageOrganic", label: "Organic posting on the business's own channels", type: "checkbox", value: t.usageOrganic },
      { key: "usagePaid", label: "Paid advertising", type: "checkbox", value: t.usagePaid },
      { key: "whitelisting", label: "Whitelisting (ads run from the creator's account)", type: "checkbox", value: t.whitelisting },
      { key: "channels", label: "Permitted channels", type: "text", value: t.channels, help: "For example: Meta, TikTok, website." },
      { key: "usageMonths", label: "Licence length (months)", type: "int", value: t.usageMonths, half: true },
      { key: "usagePerpetual", label: "Organic use is perpetual (no expiry reminders)", type: "checkbox", value: t.usagePerpetual },
      { key: "licenseAfterPayment", label: "Licence starts only after payment is confirmed", type: "checkbox", value: t.licenseAfterPayment },
      { key: "exclusivityMonths", label: "Exclusivity (months, 0 for none)", type: "int", value: t.exclusivityMonths, half: true },
      { key: "exclusivityCategory", label: "Exclusive category", type: "text", value: t.exclusivityCategory, half: true },
      { key: "aiLikeness", label: "AI editing and likeness use", type: "select", options: AI, value: t.aiLikeness },
      { type: "heading", label: "Who, where and in what language" },
      { key: "billingCountry", label: "Business billing country", type: "text", value: t.billingCountry, half: true },
      { key: "eligibleRegion", label: "Creator eligibility and shipping region", type: "text", value: t.eligibleRegion, half: true },
      { key: "audience", label: "Audience", type: "text", value: t.audience, half: true },
      { key: "language", label: "Content language", type: "text", value: t.language, half: true },
      { type: "heading", label: "Cancellation and disputes" },
      { key: "cancellation", label: "Cancellation terms", type: "textarea", value: t.cancellation },
      { key: "disputes", label: "Dispute procedure", type: "textarea", value: t.disputes },
      { type: "note", label: "CreatorsHire records which version each side accepted. It does not create a signature or make any claim about legal enforceability." }
    ];
  }

  function pickTerms(v) {
    var t = emptyTerms();

    Object.keys(t).forEach(function (k) { if (k in v) t[k] = v[k]; });

    return t;
  }

  function checkTerms(t) {
    if (t.feeCents <= 0) return "Enter a production fee above 0.";
    if (t.timezone) { try { new Intl.DateTimeFormat("en-US", { timeZone: t.timezone }); } catch (e) { return "The time zone is not recognised. Use a name like America/Chicago or Europe/London."; } }
    if (t.firstCutBy && t.deadline && t.firstCutBy > t.deadline) return "The first cut must be due on or before the final delivery date.";
    if (t.shipBy && t.firstCutBy && t.shipBy > t.firstCutBy) return "The product must ship before the first cut is due.";
    if (t.finalApprovalBy && t.deadline && t.finalApprovalBy < t.deadline) return "Final approval cannot be before final delivery.";
    if (t.reviewDays != null && !(t.reviewDays >= 1 && t.reviewDays <= 14)) return "The review window must be 1 to 14 days.";
    if (t.usagePerpetual && (t.usagePaid || t.whitelisting)) return "Perpetual use covers organic posting only. Paid usage and whitelisting need a licence length.";

    if (t.depositCents > t.feeCents + t.usageFeeCents) return "The deposit cannot be more than the total compensation.";

    if ((t.usagePaid || t.whitelisting) && !t.usageMonths) return "Paid usage and whitelisting need a licence length in months.";

    return "";
  }

  /* ---------- term table with version comparison ---------- */

  function termRows(t) {
    var saved = CUR; if (t.currency) CUR = t.currency;
    try { return termRows2(t); } finally { CUR = saved; }
  }

  function due(iso, t) { return iso ? (DD() ? DD().due(iso, t.timezone) : U.date(iso)) : "Not set"; }

  function railLabel(v) { var r = (DD() ? DD().RAILS : []).filter(function (x) { return x[0] === v; })[0]; return r ? r[1] : "Not stated"; }

  function termRows2(t) {
    var usage = [t.usageOrganic ? "Organic" : "", t.usagePaid ? "Paid ads" : "", t.whitelisting ? "Whitelisting" : ""].filter(Boolean).join(", ") || "None";

    return [
      ["Deliverables", t.deliverables || "—"],
      ["Currency", t.currency || "USD"],
      ["Product ships by", due(t.shipBy, t)],
      ["First cut due", due(t.firstCutBy, t)],
      ["Final delivery", due(t.deadline, t)],
      ["Final approval by", due(t.finalApprovalBy, t)],
      ["Review window", (t.reviewDays || 3) + " days per submission, then content auto-approves"],
      ["Production fee", M(t.feeCents)],
      ["Licensing fee", M(t.usageFeeCents)],
      ["Total compensation", M(S.termsTotal(t))],
      ["Deposit", t.depositCents ? M(t.depositCents) : "None"],
      ["Payment due", t.paymentDueDays + " days after invoice"],
      ["Payment rail", railLabel(t.paymentRail) + ", paid directly by the business"],
      ["Revisions", t.revisionsIncluded + " included" + (t.extraRevisionCents ? ", then " + M(t.extraRevisionCents) + " each" : "")],
      ["Usage", usage],
      ["Channels", t.channels || "—"],
      ["Licence length", t.usagePerpetual ? "Perpetual organic use" + (t.usageMonths ? ", paid use " + t.usageMonths + " months" : "") : t.usageMonths ? t.usageMonths + " months" + (t.licenseAfterPayment ? ", from confirmed payment" : ", from approval") : "—"],
      ["Exclusivity", t.exclusivityMonths ? t.exclusivityMonths + " months" + (t.exclusivityCategory ? " in " + t.exclusivityCategory : "") : "None"],
      ["AI and likeness", aiLabel(t.aiLikeness)],
      ["Billing country", t.billingCountry || "Not stated"],
      ["Eligibility and shipping region", t.eligibleRegion || "Not stated"],
      ["Audience and language", [t.audience, t.language].filter(Boolean).join(", ") || "Not stated"],
      ["Cancellation", t.cancellation || "Not stated"],
      ["Disputes", t.disputes || "Not stated"]
    ];
  }

  function termsTable(t, base) {
    var rows = termRows(t), old = base ? termRows(base) : null;

    return '<dl class="ccx-terms">' + rows.map(function (r, i) {
      var changed = old && old[i][1] !== r[1];

      return '<div class="' + (changed ? "changed" : "") + '"><dt>' + esc(r[0]) + "</dt><dd>" + esc(r[1]) + (changed ? '<span class="ccx-was">was ' +
esc(old[i][1]) + "</span>" : "") + "</dd></div>";
    }).join("") + "</dl>";
  }

  /* ---------- next step, from the viewer's side ---------- */

  function nextStep(d, role) {
    use(d);
    var st = S.status(d), p = S.pending(d), L = S.latestDraft(d), m = S.money(d), a = S.agreed(d);

    var them = S.other(role), themName = d[them].name;

    if (st.key === "cancelled" || st.key === "disputed") return { text: d.closedReason || st.label };

    if (p) {
      if (!p.accepted[role]) return { text: "Version " + p.n + " is waiting for your acceptance.", act: ["Review and accept", "accept"] };

      return { text: "Waiting for " + themName + " to accept version " + p.n + ".", act: !d[them].local ? ["Record their acceptance", "accept-other"] : null };
    }

    if (!a) return { text: "No terms yet. Send version 1 to start the Digital Handshake.", act: ["Send terms", "propose"] };

    if (d.shipping.required && !d.shipping.shippedOn) return role === "business" ? { text: "Ship the product so production can start.", act: ["Mark product shipped", "ship"] } : { text: "Waiting for " + themName + " to ship the product.", act: !d.business.local ? ["Record shipment", "ship"] : null };

    if (d.shipping.required && !d.shipping.receivedOn) return role === "creator" ? { text: "Confirm when the product arrives.", act: ["Confirm product received", "receive"] } : { text: "Product shipped. Waiting for the creator to confirm receipt.", act: !d.creator.local ? ["Record receipt", "receive"] : null
};

    if (!L || L.status === "changes") return role === "creator" ? { text: L ? "Revisions requested. Submit the next draft." : "Production is open. Submit the first draft when ready.", act: ["Submit draft", "draft"] } : { text: "Waiting for " + themName + "'s " + (L ? "revised" : "first") + " draft, due " +
U.date(a.terms.deadline) + ".", act: !d.creator.local ? ["Record draft received", "draft"] : null };

    if (L.status === "pending") return role === "business" ? { text: "Draft " + L.n + " is waiting for your review.", act: ["Review draft", "review"] } : {
text: "Draft " + L.n + " is with " + themName + " for review.", act: !d.business.local ? ["Record their decision", "review"] : null };

    if (m.notInvoiced > 0) return role === "creator" ? { text: "Content approved. Invoice the remaining " + M(m.notInvoiced) + ".", act: ["Create invoice",
"invoice"] } : { text: "Approved. Waiting for the creator's invoice for " + M(m.notInvoiced) + ".", act: !d.creator.local ? ["Record invoice received",
"invoice"] : null };

    if (m.open > 0) return role === "business" ? { text: M(m.open) + " invoiced and unpaid. Pay the creator directly, then report it.", act: ["Report payment", "report"] } : { text: M(m.open) + " invoiced and unpaid" + (m.overdue ? ", " + M(m.overdue) + " overdue" : "") + ".", act: !d.business.local ?
["Record payment report", "report"] : null };

    if (m.reported > 0) return role === "creator" ? { text: themName + " reports paying " + M(m.reported) + ". Confirm once it reaches your account.", act:
["Confirm receipt", "confirm"] } : { text: "Payment reported. Waiting for the creator to confirm receipt.", act: !d.creator.local ? ["Record their confirmation", "confirm"] : null };

    return { text: "Collaboration complete. " + (S.rights(d) && S.rights(d).end ? "Licence runs to " + U.date(S.rights(d).end) + "." : "") };
  }

  /* ---------- invoices: payment details, late-payment chase ---------- */

  function profile() { var c = S.state.creator; c.profile = c.profile || {}; return c.profile; }

  function gross(i) { return i.amountCents + (i.taxCents || 0); }

  /* Follow-up cadence after the due date: day 1, 7, 14 and 30 (from creator invoicing guidance). */
  var CHASE = [
    { day: 1, why: "A friendly note the day after the due date, copied to accounts payable." },
    { day: 7, why: "One week late: ask for a specific payment date." },
    { day: 14, why: "Two weeks late: ask which payment run the invoice is in." },
    { day: 30, why: "A month late: a formal written notice that cites the payment terms you agreed." }
  ];

  function chaseStep(i) {
    if (i.confirmedOn || i.reportedOn || !i.dueOn) return null;

    var late = -S.daysUntil(i.dueOn), sent = (i.chase || []).map(function (c) { return c.day; });

    var due = CHASE.filter(function (c) { return c.day <= late && sent.indexOf(c.day) < 0; });

    return due.length ? due[due.length - 1] : null;
  }

  function chaseText(d, i, step) {
    use(d);
    var pf = profile(), who = pf.legalName || d.creator.name, amt = M(gross(i));

    var ref = i.number + (i.poRef ? " (PO " + i.poRef + ")" : "") + " for " + amt;

    if (step.day === 1) return "Hi " + d.business.name + ",\n\nA quick note that invoice " + ref + " for " + d.title + " was due on " + U.date(i.dueOn) + ". Could you check it is with accounts payable? I've attached it again.\n\nThank you,\n" + who;

    if (step.day === 7) return "Hi " + d.business.name + ",\n\nInvoice " + ref + " is now a week past its " + U.date(i.dueOn) + " due date. Could you tell me the date the payment will be sent?\n\nThank you,\n" + who;

    if (step.day === 14) return "Hi " + d.business.name + ",\n\nInvoice " + ref + " is two weeks overdue. Which payment run is it scheduled in? If anything is missing on the invoice, tell me and I'll resend it today.\n\n" + who;

    return "Hi " + d.business.name + ",\n\nThis is formal notice that invoice " + ref + " for " + d.title + " was due on " + U.date(i.dueOn) + " under our agreement (payment due " + ((S.agreed(d) || {}).terms || {}).paymentDueDays + " days after invoice) and remains unpaid." + (pf.lateFee ? " As set out in my terms: " + pf.lateFee + "." : "") + " Please confirm payment within 7 days.\n\n" + who;
  }

  /* A complete invoice document: the fields brands' finance teams expect. */
  function invoiceDoc(d, i) {
    use(d);
    var pf = profile(), a = S.agreed(d);

    var lines = i.lines && i.lines.length ? i.lines : [{ label: i.kind, amountCents: i.amountCents }];

    var missing = [!pf.legalName && "your legal name", !pf.address && "your address", !pf.payment && "payment details"].filter(Boolean);

    return '<article class="ccx-invoice">' + (missing.length ? '<p class="ccx-form-note">Add ' + esc(missing.join(", ")) + ' in Invoice details on Earnings and Invoices before sending.</p>' : "") +
      '<header><div><h2>Invoice ' + esc(i.number) + "</h2><p>" + esc(pf.legalName || d.creator.name) + "<br>" + esc(pf.address || "").replace(/\n/g, "<br>") +
(pf.taxId ? "<br>Tax ID " + esc(pf.taxId) : "") + "</p></div>" +
      '<dl><div><dt>Issued</dt><dd>' + esc(U.date(i.issuedOn)) + "</dd></div><div><dt>Due</dt><dd><b>" + esc(U.date(i.dueOn)) + "</b></dd></div>" +
(i.deliveredOn ? "<div><dt>Delivered</dt><dd>" + esc(U.date(i.deliveredOn)) + "</dd></div>" : "") + (i.poRef ? "<div><dt>PO / reference</dt><dd>" + esc(i.poRef)
+ "</dd></div>" : "") + "</dl></header>" +
      '<p><b>Bill to</b></p><p>' + esc(i.billTo || d.business.name).replace(/\n/g, "<br>") + "</p>" +
      '<table class="ccx-table"><thead><tr><th>Description</th><th class="num">Amount</th></tr></thead><tbody>' + lines.map(function (l) { return "<tr><td>" +
esc(l.label) + '</td><td class="num">' + M(l.amountCents) + "</td></tr>"; }).join("") +
      '<tr><td>Subtotal</td><td class="num">' + M(i.amountCents) + "</td></tr>" + (i.taxBp ? "<tr><td>Tax " + (i.taxBp / 100) + '%</td><td class="num">' +
M(i.taxCents) + "</td></tr>" : "") + '<tr><td><b>Total due</b></td><td class="num"><b>' + M(gross(i)) + "</b></td></tr></tbody></table>" +
      '<p><b>Payment</b></p><p>' + esc(pf.payment || "Payment details not added yet.").replace(/\n/g, "<br>") + "</p>" +
      "<p>Payment due " + esc(a ? a.terms.paymentDueDays + " days after invoice (" + U.date(i.dueOn) + ")" : U.date(i.dueOn)) + "." + (pf.lateFee ? " " +
esc(pf.lateFee) + "." : "") + (a && a.terms.licenseAfterPayment && a.terms.usageMonths ? " The usage licence starts once this payment is received." : "") +
"</p>" +
      '<p class="ccx-muted">Collaboration: ' + esc(d.title) + ", " + esc(d.business.name) + "</p></article>";
  }

  /* The same invoice as data for the PDF writer (js/pdf-invoice.js). */
  function invoicePdf(d, i) {
    use(d);
    var pf = profile(), a = S.agreed(d);

    var lines = i.lines && i.lines.length ? i.lines : [{ label: i.kind, amountCents: i.amountCents }];

    var meta = [["Issued", U.date(i.issuedOn)], ["Due", U.date(i.dueOn)]];

    if (i.deliveredOn) meta.push(["Delivered", U.date(i.deliveredOn)]);

    if (i.poRef) meta.push(["PO / reference", i.poRef]);

    meta.push(["Collaboration", d.title]);

    var totals = [["Subtotal", M(i.amountCents)]];

    if (i.taxBp) totals.push(["Tax " + (i.taxBp / 100) + "%", M(i.taxCents)]);

    totals.push(["Total due", M(gross(i)), true]);

    return { title: "Invoice", number: i.number, meta: meta,
      from: [pf.legalName || d.creator.name, pf.address || "", pf.taxId ? "Tax ID " + pf.taxId : ""].filter(Boolean).join("\n"),
      billTo: i.billTo || d.business.name,
      lines: lines.map(function (l) { return { label: l.label, amount: M(l.amountCents) }; }), totals: totals,
      notes: ["Payment: " + (pf.payment || "payment details not added yet") + ".",
        "Payment due " + (a ? a.terms.paymentDueDays + " days after invoice (" + U.date(i.dueOn) + ")" : U.date(i.dueOn)) + "." + (pf.lateFee ? " " + pf.lateFee
+ "." : "") + (a && a.terms.licenseAfterPayment && a.terms.usageMonths ? " The usage licence starts once this payment is received." : ""),
        d.business.name + " pays " + d.creator.name + " directly. CreatorsHire does not hold or move money."] };
  }

  function invoiceText(d, i) {
    var div = document.createElement("div"); div.innerHTML = invoiceDoc(d, i).replace(/<br>/g, "\n").replace(/<\/(p|tr|h2|div)>/g, "\n").replace(/<\/td><td/g,
"\t</td><td");

    var n = div.querySelector(".ccx-form-note"); if (n) n.remove();

    return div.textContent.replace(/\n{3,}/g, "\n\n").trim();
  }

  function findInvoice(id) { var out = null; S.state.deals.forEach(function (d) { d.invoices.forEach(function (i) { if (i.id === id) out = { d: d, i: i }; }); });
return out; }

  /* ---------- the deal detail view: the tracker record for one collaboration ---------- */

  /* ---------- the deal workspace (Deal Room Studio layout) ----------
     One collaboration record, shown as a project workspace: a "your turn" banner, a
     five-step pipeline (Agreement, Production, Review, Invoice & payment, Work History)
     and tabs. Each tab has its own URL (dealHref + "/" + tab) so Back works and a tab
     can be linked. Everything reads the same CCStore deal; nothing here is sample data. */

  var TABS = [["overview", "Overview"], ["chat", "Chat"], ["agreement", "Agreement"], ["timeline", "Timeline"], ["delivery", "Delivery"], ["studio", "Studio"],
    ["payments", "Payments"], ["history", "Work History"], ["results", "Results"]];

  /* Old tab names keep working: links saved before v2 land on the same content. */
  var LEGACY = { review: "delivery", finance: "payments", messages: "chat" };

  function tabKey(t) { t = LEGACY[t] || t; return TABS.some(function (x) { return x[0] === t; }) ? t : "overview"; }

  function tabHref(role, id, t) { return dealHref(role, id) + (t && t !== "overview" ? "/" + t : ""); }

  /* Work History: a private record created when the brand approves the final draft.
     Showing it as a public portfolio card needs BOTH parties' consent, and either can
     withdraw. Shape: { draft, approvedOn, consent: { creator: "YYYY-MM-DD"|"", business: "YYYY-MM-DD"|"" } } */
  /* The exact text both parties approve. If it changes (for example a new agreed version
     changes the deliverables), both permissions are cleared, matching the server rule
     where consent quotes a hash of the card text. */
  function cardText(d) {
    var a = S.agreed(d);
    return { headline: d.title, summary: d.business.name + " × " + d.creator.name + (a && a.terms.deliverables ? ": " + a.terms.deliverables : "") };
  }

  function workCard(d) {
    var on = S.approvedOn(d); if (!on) return null;
    var txt = cardText(d);
    if (!d.workCard) { var L = d.drafts.filter(function (x) { return x.status === "approved"; }).pop(); return { draft: L ? L.n : 0, approvedOn: on, text: txt, consent: { creator: "", business: "" } }; }
    var wc = d.workCard;
    if (!wc.text || wc.text.headline !== txt.headline || wc.text.summary !== txt.summary) {
      var had = wc.consent.creator || wc.consent.business;
      wc.text = txt; wc.consent = { creator: "", business: "" };
      if (had) { S.log(d, "business", "Work History card text changed, so both permissions were cleared"); S.save(); }
    }
    return wc;
  }

  function stageAt(d) {
    var st = S.status(d).key, a = S.agreed(d), L = S.latestDraft(d);
    if (st === "completed") return 4;
    if (st === "payment") return 3;
    if (st === "review") return 2;
    if (st === "production" || st === "revisions") return 1;
    if (st === "cancelled" || st === "disputed") return L && L.status === "approved" ? 3 : a ? 1 : 0;
    return 0;
  }

  function pipeline(d, role) {
    var a = S.agreed(d), p = S.pending(d), L = S.latestDraft(d), m = S.money(d), at = stageAt(d), wc = workCard(d);
    var them = d[S.other(role)].name;
    var names = ["Agreement", "Production", "Review", "Invoice & payment", "Work History"], tabs = ["agreement", "delivery", "delivery", "payments", "history"];
    var hints = [
      p ? "Version " + p.n + ": " + (p.accepted[role] ? "waiting for " + them : "your decision") : a ? "Version " + a.n + " accepted by both" : "No terms yet",
      !a ? "Opens once both accept" : L && L.status === "changes" ? "Revisions requested" : L ? "Draft " + L.n + " submitted" : "First draft due " + U.date(a.terms.deadline),
      L && L.status === "pending" ? "Draft " + L.n + " in review" : L && L.status === "approved" ? "Draft " + L.n + " approved" : "Delivery decision",
      m.contracted > 0 && m.confirmed >= m.contracted ? "Receipt confirmed" : m.reported ? "Reported paid" : d.invoices.length ? "Invoice issued" : "Paid directly",
      wc ? (wc.consent.creator && wc.consent.business ? "Both agreed to show it" : "Saved privately") : "Opens after approval"
    ];
    return '<nav class="ds-pipe" aria-label="Project pipeline"><ol>' + names.map(function (n, i) {
      var cls = i === at ? "current" : i < at ? "passed" : "";
      return '<li class="' + cls + '"' + (i === at ? ' aria-current="step"' : "") + '><a href="' + esc(tabHref(role, d.id, tabs[i])) + '"><span class="ds-step">' +
        (i + 1) + "</span><strong>" + esc(n) + "</strong><span class=\"ds-hint\">" + esc(hints[i]) + "</span></a></li>";
    }).join("") + '</ol><p class="ds-pipe-now">Step ' + (at + 1) + " of 5: <b>" + esc(names[at]) + "</b>, " + esc(hints[at].charAt(0).toLowerCase() + hints[at].slice(1)) + "</p></nav>";
  }

  function turnBanner(d, role, ns) {
    var st = S.status(d), mine = ns.act && !/^Record /.test(ns.act[0]);
    var label = st.key === "cancelled" || st.key === "disputed" ? st.label : st.key === "completed" ? "Complete" : mine ? "Your turn" : "Waiting on " + d[S.other(role)].name;
    return '<section class="ds-turn' + (mine ? " mine" : "") + '" aria-label="Next step"><div><h2>' + esc(label) + "</h2><p>" + esc(ns.text) + "</p></div>" +
      (ns.act ? U.btn(ns.act[0], "deal-" + ns.act[1], { id: d.id }, mine ? "" : "ghost") : "") + "</section>";
  }

  function secHandshake(d, role) {
    var a = S.agreed(d), p = S.pending(d), st = S.status(d), h = "";
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Digital Handshake</h2><div class="ccx-actions">' + (st.key !== "cancelled" ? U.btn(a || p ?
"Propose changes" : "Send terms", "deal-propose", { id: d.id }, "ghost") : "") + "</div></header>";
    if (p) {
      h += '<div class="ccx-pending"><p><b>Version ' + p.n + "</b> proposed by " + esc(d[p.proposedBy].name) + " on " + U.date(p.proposedOn) + ". " +
        "Creator: " + (p.accepted.creator ? "accepted " + U.date(p.accepted.creator) : "not yet accepted") + ". Business: " + (p.accepted.business ? "accepted "
+ U.date(p.accepted.business) : "not yet accepted") + ".</p>" +
        // Muse fixes (copy only): an application's version 1 is made automatically from the brief and the rate.
        (!a && p.n === 1 && d.origin === "application" && p.proposedBy === "creator" ? '<p class="ccx-muted" data-from-application>Version 1 was made from the application: the brief\u2019s terms with the creator\u2019s rate. It is a proposal, not an agreement. ' + esc(d.business.name) + " can accept it, send changes or decline.</p>" : "") +
        (a ? "<p class=\"ccx-muted\">Changes from the accepted version " + a.n + " are marked. Version " + a.n + " stays binding until both accept version " +
p.n + ".</p>" : "") +
        termsTable(p.terms, a && a.terms) + '<div class="ccx-actions">' +
        S.SIDES.filter(function (s) { return !p.accepted[s] && S.canAct(d, s, role); }).map(function (s) { return U.btn(s === role ? "Accept version " + p.n :
"Record " + d[s].name + "'s acceptance", "deal-accept-side", { id: d.id, side: s }); }).join("") + "</div></div>";
    }
    if (a) h += "<h3>Accepted agreement, version " + a.n + "</h3>" + termsTable(a.terms);
    else if (!p) h += '<p class="ccx-empty">No terms have been sent yet.</p>';
    if (d.versions.length) h += '<details class="ccx-history"><summary>Version history (' + d.versions.length + ")</summary><ol>" + d.versions.map(function (v) {
      return "<li>Version " + v.n + ", " + M(S.termsTotal(v.terms)) + ", proposed by " + esc(d[v.proposedBy].name) + " " + U.date(v.proposedOn) + ", creator " + (v.accepted.creator ? "accepted " + U.date(v.accepted.creator) : "—") + ", business " + (v.accepted.business ? "accepted " +
U.date(v.accepted.business) : "—") + "</li>";
    }).join("") + "</ol></details>";
    return h + "</section>";
  }

  function secRights(d) {
    var r = S.rights(d), st = S.status(d);
    var h = '<section class="ccx-card"><header class="ccx-sec-head"><h2>Usage rights</h2>' + (r && r.start && st.key !== "cancelled" ? '<div class="ccx-actions">'
+ U.btn("Propose renewal", "deal-renew", { id: d.id }, "ghost") + "</div>" : "") + "</header>";
    h += r ? "<p><b>" + esc(r.label) + "</b>" + (r.start ? ", from " + U.date(r.start) + (r.end ? " to " + U.date(r.end) + " (" + U.rel(r.end) + ")" : "") : "")
+ (r.exclusivityEnd ? ", exclusivity to " + U.date(r.exclusivityEnd) : "") + '</p><p class="ccx-muted">CreatorsHire tracks the agreed licence. It does not detect or stop use outside these terms.</p>' : '<p class="ccx-empty">Rights are defined once both parties accept the same version.</p>';
    return h + "</section>";
  }

  function secReview(d, role) {
    var a = S.agreed(d), L = S.latestDraft(d), used = S.revisionsUsed(d), allow = a ? a.terms.revisionsIncluded : 0, h = "";
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Review desk</h2></header>';
    if (L) {
      var act = L.status === "pending" && S.canAct(d, "business", role) ? U.btn(role === "business" ? "Review draft " + L.n : "Record their decision", "deal-review", { id: d.id }) :
        (!L || L.status === "changes") && a && S.canAct(d, "creator", role) ? U.btn(role === "creator" ? "Submit draft " + (d.drafts.length + 1) : "Record next draft", "deal-draft", { id: d.id }) : "";
      h += '<div class="ds-latest"><div><p class="ds-label">Latest delivery, draft ' + L.n + "</p><p><b>" + esc(L.ref || "No reference") + "</b></p>" +
        (L.note ? '<p class="ccx-muted">' + esc(L.note) + "</p>" : "") + "<p>" + (L.status === "pending" ? U.pill("Waiting for review", "review") : L.status === "approved" ?
        U.pill("Approved " + U.date(L.decidedOn), "completed") : U.pill("Changes requested " + U.date(L.decidedOn), "revisions")) + "</p>" +
        (L.feedback ? '<p class="ds-quote">“' + esc(L.feedback) + "”</p>" : "") + "</div>" + (act ? '<div class="ccx-actions">' + act + "</div>" : "") + "</div>";
    } else if (a && S.canAct(d, "creator", role)) {
      h += '<div class="ds-latest"><div><p class="ds-label">No delivery yet</p><p>First draft due ' + esc(U.date(a.terms.deadline)) + ".</p></div><div class=\"ccx-actions\">" +
        U.btn(role === "creator" ? "Submit draft 1" : "Record first draft", "deal-draft", { id: d.id }) + "</div></div>";
    }
    if (d.shipping.required) h += '<p><b>Product shipment:</b> ' + (d.shipping.receivedOn ? "received " + U.date(d.shipping.receivedOn) : d.shipping.shippedOn ?
"shipped " + U.date(d.shipping.shippedOn) + ", not yet confirmed received" : "not shipped" + (d.shipping.shipBy ? ", due to ship by " +
U.date(d.shipping.shipBy) : "")) + "</p>";
    if (a) h += '<p><b>Revisions:</b> ' + used + " of " + allow + " included rounds used" + (used > allow ? ", " + (used - allow) + " beyond the agreement" +
(a.terms.extraRevisionCents ? " at " + M(a.terms.extraRevisionCents) + " each" : "") : "") + "</p>";
    h += "<h3>All versions</h3>" + (d.drafts.length ? U.table([{ label: "Draft" }, { label: "Submitted" }, { label: "Reference" }, { label: "Decision" }], d.drafts.slice().reverse().map(function (x) {
      return ["Draft " + x.n + (a && a.terms.deadline && x.n === 1 ? (x.submittedOn <= a.terms.deadline ? " " + U.pill("On time") : " " + U.pill("After deadline", "warn")) : ""), U.date(x.submittedOn), esc(x.ref || "—") + (x.note ? '<div class="ccx-muted">' + esc(x.note) + "</div>" : ""),
        x.status === "pending" ? U.pill("Waiting for review", "review") : x.status === "approved" ? U.pill("Approved " + U.date(x.decidedOn), "completed") :
U.pill("Changes requested " + U.date(x.decidedOn), "revisions") + (x.feedback ? '<div class="ccx-muted">“' + esc(x.feedback) + "”" + (x.outOfScope ? ", out of scope" : "") + "</div>" : "")];
    })) : '<p class="ccx-empty">' + (a ? "No drafts submitted yet." : "Drafts open once both parties accept the same version.") + "</p>");
    h += '<p class="ccx-muted">CreatorsHire does not host media yet. Each draft records the file name or link, and feedback stays attached to the draft it refers to.</p>';
    return h + "</section>";
  }

  function secFinance(d, role) {
    var a = S.agreed(d), m = S.money(d), canInvoice = S.canAct(d, "creator", role) && a, h = "";
    h += U.strip([
      { label: "Still being negotiated", value: M(m.potential), note: "Potential, not contracted" },
      { label: "Contracted", value: M(m.contracted), note: a ? "Version " + a.n + ", accepted by both" : "No accepted version" },
      { label: "Invoiced, unpaid", value: M(m.open), note: m.overdue ? M(m.overdue) + " overdue" : "Nothing overdue" },
      { label: "Reported paid", value: M(m.reported), note: "Awaiting creator confirmation" },
      { label: "Confirmed received", value: M(m.confirmed), note: "Confirmed by the creator" }
    ]);
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Invoices and payments</h2><div class="ccx-actions">' + (canInvoice ? U.btn(role ===
"creator" ? "Create invoice" : "Record invoice", "deal-invoice", { id: d.id }, "ghost") : "") + "</div></header>" +
      '<p class="ccx-muted">Payments go directly from the business to the creator. CreatorsHire records reports and confirmations; it does not move or hold money.</p>';
    h += U.table([{ label: "Invoice" }, { label: "Amount", num: true }, { label: "Due" }, { label: "Status" }, { label: "" }], d.invoices.map(function (i) {
      var s = i.confirmedOn ? U.pill("Received " + U.date(i.confirmedOn), "completed") : i.reportedOn ? U.pill("Reported paid " + U.date(i.reportedOn),
"review") : S.daysUntil(i.dueOn) < 0 ? U.pill("Overdue " + U.rel(i.dueOn).replace(" ago", ""), "warn") : U.pill("Due " + U.rel(i.dueOn));
      var acts = [];
      if (!i.confirmedOn && !i.reportedOn && S.canAct(d, "business", role)) acts.push(U.btn(role === "business" ? "Report payment" : "Record payment report",
"inv-report", { id: d.id, inv: i.id }, "small ghost"));
      if (!i.confirmedOn && S.canAct(d, "creator", role)) acts.push(U.btn(role === "creator" ? "Confirm receipt" : "Record receipt", "inv-confirm", { id: d.id,
inv: i.id }, "small ghost"));
      if (!i.confirmedOn && !i.reportedOn && role === "creator" && chaseStep(i)) acts.push(U.btn("Day-" + chaseStep(i).day + " reminder", "inv-chase", { id:
d.id, inv: i.id }, "small ghost"));
      acts.push('<a class="ccx-btn small ghost" href="#/deal-room/invoice/' + esc(i.id) + '">View invoice</a>');
      return [esc(i.number) + '<div class="ccx-muted">' + esc(i.kind) + ", issued " + U.date(i.issuedOn) + "</div>" + (i.reportedRef ? '<div class="ccx-muted">Reference: ' + esc(i.reportedRef) + "</div>" : ""), M(i.amountCents), U.date(i.dueOn), s, acts.join(" ")];
    }), a ? "No invoices yet." : "Invoices open once both parties accept the same version.");
    return h + "</section>";
  }

  function secTimeline(d, limit) {
    var ev = d.events.slice().reverse(); if (limit) ev = ev.slice(0, limit);
    if (!ev.length) return '<p class="ccx-empty">No decisions recorded yet.</p>';
    return '<ol class="ccx-log">' + ev.map(function (e) { return "<li><span>" + esc(U.date(e.at)) + "</span> <b>" + esc(d[e.by] ?
d[e.by].name : who(e.by)) + "</b> " + esc(e.text) + (e.recorded ? ' <i class="ccx-muted">recorded by you</i>' : "") + "</li>"; }).join("") + "</ol>";
  }

  function secActivity(d) {
    return '<section class="ccx-card"><header class="ccx-sec-head"><h2>Timeline</h2><div class="ccx-actions">' +
      (d.closed ? U.btn("Reopen", "deal-reopen", { id: d.id }, "ghost") : U.btn("Mark in dispute", "deal-dispute", { id: d.id }, "ghost") + U.btn("Cancel collaboration", "deal-cancel", { id: d.id }, "ghost")) + "</div></header>" +
      '<p class="ccx-muted">Project decisions only. Chat messages stay in Messages.</p>' + secTimeline(d) + "</section>";
  }

  function secMessages(d, role) {
    var them = S.other(role);
    return '<section class="ccx-card"><header class="ccx-sec-head"><h2>Messages</h2></header><p>Talk through the work with ' + esc(d[them].name) +
      ' in your private thread. Decisions such as accepting terms, approving a draft or reporting a payment are made here in the deal, so they land on the timeline; chat does not.</p>' +
      (d.sample ? '<p class="ccx-muted">Messages are switched off for the sample deal, because its people are fictional.</p>' : '<div class="ccx-actions">' + U.btn("Open messages with " + d[them].name, "deal-message", { id: d.id }) + "</div>") +
      '<p class="ccx-muted">Contact details stay hidden in the thread until each person chooses to share their own.</p></section>';
  }

  function secHistory(d, role) {
    var wc = workCard(d), a = S.agreed(d), h = '<section class="ccx-card"><header class="ccx-sec-head"><h2>Work History</h2></header>';
    if (!wc) return h + '<p class="ccx-empty">Work History opens when the business approves the final draft. It is saved privately to both accounts.</p></section>';
    var both = wc.consent.creator && wc.consent.business;
    h += '<div class="ds-workcard"><p class="ds-label">Card text you are each approving</p><h3>' + esc(wc.text.headline) + "</h3>" +
      "<p>" + esc(wc.text.summary) + "</p><p class=\"ccx-muted\">Draft " + wc.draft + " approved " + esc(U.date(wc.approvedOn)) + "</p>" +
      "<p>" + (both ? U.pill("Both agreed to show this card", "completed") : U.pill("Private to the two of you")) + "</p></div>";
    h += U.table([{ label: "Party" }, { label: "Permission to show this card" }, { label: "" }], S.SIDES.map(function (s) {
      var on = wc.consent[s], act = "";
      if (s === role) act = U.btn(on ? "Withdraw permission" : "Give permission", "deal-consent", { id: d.id, allow: on ? "no" : "yes" }, "small" + (on ? " ghost" : ""));
      else if (!d[s].local) act = '<span class="ccx-muted">Decided on their own account</span>';
      return [esc(d[s].name) + '<div class="ccx-muted">' + who(s) + "</div>", on ? "Given " + esc(U.date(on)) : "Not given", act];
    }));
    h += '<p class="ccx-muted">The card stays private until both of you give permission to this exact text, and either of you can withdraw at any time. If the text changes, both permissions are cleared. Nothing is posted publicly from this prototype; public portfolio cards arrive with the server release.</p>';
    return h + "</section>";
  }

  var resultsChannel = {};

  function pct(a, b) { return b ? (a / b * 100).toFixed(1) + "%" : "—"; }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }

  function secResults(d, role) {
    var R = root.ReportDesk, res = d.results, isBiz = role === "business", a = S.agreed(d);
    var h = '<section class="ccx-card"><header class="ccx-sec-head"><h2>Results</h2><div class="ccx-actions">' +
      (isBiz ? '<label class="ccx-btn ghost ds-file">' + (res ? "Replace report" : "Import report CSV") + '<input type="file" accept=".csv,text/csv" data-results-import="' + esc(d.id) + '"></label>' : "") +
      U.btn("CSV template", "deal-results-template", { id: d.id }, "ghost") + "</div></header>";
    h += '<p class="ccx-muted">' + (isBiz ? "Share how the content performed by importing an aggregate report from your ad manager. Nothing connects to an ad account, and " + esc(d.creator.name) + " sees what you import here." :
      "The business can share how your content performed by importing an aggregate report. Figures are what they imported, not independently verified.") + "</p>";
    h += '<p class="inline-status" id="dsResultsStatus" role="status"></p>';
    if (!res || !R) return h + '<p class="ccx-empty">' + (isBiz ? "No report imported yet." : "No results shared yet.") + "</p></section>";
    var ch = resultsChannel[d.id] || "", cs = R.channels(res.rows);
    if (cs.indexOf(ch) < 0) ch = "";
    var sm = R.summary(res.rows, ch), t = sm.t;
    h += '<dl class="ds-meta"><div><dt>Source</dt><dd>' + esc(res.label) + '</dd></div><div><dt>Reliability</dt><dd>Reported by ' + esc(d.business.name) + ", not verified by CreatorsHire</dd></div><div><dt>Imported</dt><dd>" + esc(U.date(res.importedOn)) +
      '</dd></div><div><dt>Period</dt><dd>' + esc(U.date(sm.min)) + " to " + esc(U.date(sm.max)) + '</dd></div><div><dt>Rows</dt><dd>' + sm.count + "</dd></div></dl>";
    h += '<div class="ds-row"><label class="ds-select">Channel <select data-results-channel="' + esc(d.id) + '"><option value="">All channels</option>' + cs.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === ch ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select></label>" +
      U.btn("Download summary", "deal-results-export", { id: d.id }, "small ghost") + (isBiz ? U.btn("Remove report", "deal-results-remove", { id: d.id }, "small ghost") : "") + "</div>";
    var stages = [["Impressions", t.impressions, null, "Exposures, not unique reach"], ["Link clicks", t.clicks, t.impressions, "of impressions"], ["Landing-page views", t.landing, t.clicks, "of clicks"], ["Recorded conversions", t.conversion, t.landing, "of landing views"]];
    h += '<div class="ds-funnel" role="table" aria-label="Funnel">' + stages.map(function (s) {
      var w = t.impressions ? Math.max(s[1] ? 0.5 : 0, s[1] / t.impressions * 100) : 0;
      return '<div class="ds-frow" role="row"><span role="rowheader"><b>' + s[0] + "</b><small>" + s[3] + '</small></span><span class="ds-fbar" aria-hidden="true"><i style="width:' + w.toFixed(2) +
        '%"></i></span><b role="cell" class="num">' + num(s[1]) + '</b><span role="cell" class="num">' + (s[2] === null ? "—" : pct(s[1], s[2])) + "</span></div>";
    }).join("") + "</div>";
    h += U.strip([
      { label: "Production cost", value: a ? M(S.termsTotal(a.terms)) : "Not agreed", note: a ? "Creator fee, version " + a.n + " of the agreement" : "No accepted version" },
      { label: "Media spend", value: M(t.spend), note: "Ad spend reported by " + d.business.name },
      { label: "Cost per click", value: t.clicks ? M(Math.round(t.spend / t.clicks)) : "—", note: "Spend ÷ link clicks" },
      { label: "Click-through rate", value: pct(t.clicks, t.impressions), note: "Clicks ÷ impressions" },
      { label: "Cost per conversion", value: t.conversion ? M(Math.round(t.spend / t.conversion)) : "—", note: "Spend ÷ recorded conversions" }
    ]);
    var pl = R.placements(res.rows, ch), stated = pl.paid.impressions + pl.organic.impressions + pl.paid.spend + pl.organic.spend > 0;
    h += "<h3>Paid and organic</h3>" + (stated ? U.table([{ label: "Placement" }, { label: "Media spend", num: true }, { label: "Impressions", num: true }, { label: "Conversions", num: true }],
      [["Paid", pl.paid], ["Organic", pl.organic], ["Not stated", pl.unknown]].filter(function (x) { return x[1].impressions || x[1].spend; }).map(function (x) {
        return [x[0], M(x[1].spend), num(x[1].impressions), num(x[1].conversion)]; })) :
      '<p class="ccx-muted">This report does not say which rows are paid or organic. Add a placement column (paid or organic) to split them.</p>');
    h += "<h3>By creative</h3>" + U.table([{ label: "Creative" }, { label: "Channel" }, { label: "Spend", num: true }, { label: "Impressions", num: true }, { label: "Clicks", num: true }, { label: "Conversions", num: true }],
      sm.assets.map(function (x) { return [esc(x.asset), esc(x.channel), M(x.spend), num(x.impressions), num(x.clicks), num(x.conversion)]; }));
    return h + "</section>";
  }

  function secOverview(d, role) {
    var a = S.agreed(d), p = S.pending(d), L = S.latestDraft(d), m = S.money(d), r = S.rights(d), wc = workCard(d), t = a ? a.terms : p ? p.terms : null, h = "";
    var payState = m.contracted > 0 && m.confirmed >= m.contracted ? U.pill("Receipt confirmed", "completed") : m.reported ? U.pill("Reported paid", "review") :
      m.open ? U.pill(M(m.open) + " invoiced", m.overdue ? "warn" : "") : U.pill(a ? "Not invoiced" : "Not agreed");
    var rows = [
      ['<a href="' + esc(tabHref(role, d.id, "agreement")) + '">Agreement</a>', esc(d.business.name) + " + " + esc(d.creator.name), p ? U.pill("Version " + p.n + " pending", "review") : a ? U.pill("Version " + a.n + " agreed", "completed") : U.pill("No terms yet")],
      ['<a href="' + esc(tabHref(role, d.id, "delivery")) + '">Delivery</a>', esc(d.creator.name), !a ? U.pill("Waits for agreement") : !L ? U.pill("Not submitted") : L.status === "pending" ? U.pill("Draft " + L.n + " in review", "review") : L.status === "approved" ? U.pill("Draft " + L.n + " approved", "completed") : U.pill("Revisions requested", "revisions")],
      ['<a href="' + esc(tabHref(role, d.id, "payments")) + '">Invoice &amp; payment</a>', esc(d.business.name) + " pays " + esc(d.creator.name) + " directly", payState],
      ['<a href="' + esc(tabHref(role, d.id, "history")) + '">Work History</a>', "Both", wc ? U.pill(wc.consent.creator && wc.consent.business ? "Both agreed to show" : "Saved privately", "completed") : U.pill("Opens after approval")]
    ];
    h += '<div class="ds-cols"><div>';
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Project ledger</h2></header><p class="ccx-muted">The agreement, delivery and payment in one place.</p>' +
      U.strip([
        { label: a ? "Agreed fee" : "Proposed fee", value: t ? M(S.termsTotal(t)) : "Not agreed", note: a ? "Version " + a.n + ", accepted by both" : p ? "Version " + p.n + ", not yet accepted by both" : "" },
        { label: "First draft due", value: t && t.deadline ? U.date(t.deadline) : "Not agreed" },
        { label: "Delivery versions", value: String(d.drafts.length) }
      ]) + U.table([{ label: "Work item" }, { label: "Owner" }, { label: "Current status" }], rows) + "</section>";
    h += "</div><aside>";
    h += '<section class="ccx-card ds-summary"><h2>Deal summary</h2><dl class="ds-meta">' +
      "<div><dt>" + (a ? "Agreed fee" : "Proposed fee") + "</dt><dd>" + (t ? esc(M(S.termsTotal(t))) : "Not agreed") + "</dd></div>" +
      "<div><dt>Deliverables</dt><dd>" + (t && t.deliverables ? esc(t.deliverables) : "Not agreed") + "</dd></div>" +
      "<div><dt>Rights</dt><dd>" + (r ? esc(r.label) : "Not agreed") + "</dd></div>" +
      "<div><dt>Due</dt><dd>" + (t && t.deadline ? esc(U.date(t.deadline)) : "Not agreed") + "</dd></div></dl>" +
      "<h3>Participants</h3><ul class=\"ds-people\">" + S.SIDES.slice().reverse().map(function (s) {
        return '<li><span class="ccx-avatar" aria-hidden="true">' + esc(initials(d[s].name)) + "</span><span><b>" + esc(d[s].name) + "</b><small>" + (s === "business" ? "Brand" : "Creator") + (s === role ? ", you" : "") + "</small></span></li>";
      }).join("") + "</ul>" +
      "<h3>Recent activity</h3>" + secTimeline(d, 4) + '<p><a href="' + esc(tabHref(role, d.id, "timeline")) + '">Full timeline</a></p></section>';
    h += "</aside></div>";
    return h;
  }

  function initials(n) { return String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase(); }

  function detail(d, role, tab) {
    use(d);
    tab = tabKey(tab);
    if (root.DealRoom && typeof root.DealRoom.dealPage === "function") return root.DealRoom.dealPage(d, role, tab, takeNotice());
    var st = S.status(d), them = S.other(role), job = d.jobPostId ? S.jobPostById(d.jobPostId) : null, ns = nextStep(d, role);
    var h = '<div class="ccx ds ' + esc(role) + '">';
    h += '<a class="ccx-back" href="#/deal-room">Back to the Deal Room</a>';
    h += '<header class="ds-head"><div><p class="ds-label">' + esc(d.business.name) + (job && role === "business" ? ' / <a href="#/deal-room/job-posts/' + esc(job.id) + '">' + esc(job.title) + "</a>" : "") +
      "</p><h1>" + esc(d.title) + '</h1><p class="ccx-muted">' + esc(d.business.name) + ", brand / " + esc(d.creator.name) + ", creator</p></div>" +
      '<div class="ccx-actions">' + (d.sample ? U.pill("Sample") : "") + U.pill(st.label, st.key) + (d.sample ? U.btn("Remove sample", "deal-remove-sample", { id: d.id }, "small ghost") : U.btn("Message " + d[them].name, "deal-message", { id: d.id }, "small ghost")) + "</div></header>";
    h += '<p class="inline-status" id="ccxStatus" role="status">' + esc(notice) + "</p>";
    notice = "";
    h += turnBanner(d, role, ns);
    h += pipeline(d, role);
    h += '<nav class="ds-tabs" aria-label="Deal sections"><ul>' + TABS.map(function (x) {
      return '<li><a href="' + esc(tabHref(role, d.id, x[0])) + '"' + (x[0] === tab ? ' aria-current="page"' : "") + ">" + esc(x[1]) + "</a></li>";
    }).join("") + "</ul></nav>";
    h += '<div class="ds-panel">';
    if (tab === "overview") h += secOverview(d, role);
    else if (tab === "agreement") h += secHandshake(d, role) + secRights(d);
    else if (tab === "review") h += secReview(d, role);
    else if (tab === "messages") h += secMessages(d, role);
    else if (tab === "timeline") h += secActivity(d);
    else if (tab === "finance") h += secFinance(d, role);
    else if (tab === "history") h += secHistory(d, role);
    else if (tab === "results") h += secResults(d, role);
    h += "</div>";
    if (d.sample) h += '<p class="ccx-note">This is a sample deal with fictional people. Switch between Creator and Business in Settings to act as each side. Nothing is sent to anyone.</p>';
    else h += '<p class="ccx-note">' + (!d[them].local ? esc(d[them].name) + " is not on this device. Steps you record for them are marked “recorded by you” on the timeline." :
      "Only you and " + esc(d[them].name) + " can see this record.") + "</p>";
    return h + "</div>";
  }

  /* File input and channel filter on the Results tab (the shell binds data-act clicks). */
  function bind(rootEl, role) {
    Array.prototype.forEach.call(rootEl.querySelectorAll("[data-results-import]"), function (inp) {
      inp.addEventListener("change", function () {
        var d = find(inp.getAttribute("data-results-import")), f = inp.files && inp.files[0], out = rootEl.querySelector("#dsResultsStatus");
        function say(m) { if (out) out.textContent = m; }
        if (!d || !f) return;
        if (role !== "business") return say("Only the business can import results.");
        if (f.size > 350000) return say("The CSV must be smaller than 350 KB.");
        var rd = new FileReader();
        rd.onload = function () {
          var rows;
          try { rows = root.ReportDesk.parse(String(rd.result)); } catch (e) { inp.value = ""; return say(e.message); }
          d.results = { label: f.name.slice(0, 120), importedOn: S.today(), rows: rows };
          S.log(d, "business", "Shared a results report (" + rows.length + " rows)");
          persist("Results shared with " + d.creator.name + ".");
        };
        rd.onerror = function () { say("That file could not be read."); };
        rd.readAsText(f);
      });
    });
    Array.prototype.forEach.call(rootEl.querySelectorAll("[data-results-channel]"), function (sel) {
      sel.addEventListener("change", function () { resultsChannel[sel.getAttribute("data-results-channel")] = sel.value; persist(""); });
    });
  }

  function download(name, text, type) {
    try {
      var url = URL.createObjectURL(new Blob([text], { type: type || "text/csv" })), a = document.createElement("a");
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (e) {}
  }


  /* A labelled sample deal, created only when someone asks for it from the Deal Room, so a
     new account can see how the workspace runs before a real deal exists. Both sides are on
     this device so either role can act; it is tagged "Sample" everywhere and can be removed. */
  function openSample(role) {
    var d = S.state.deals.filter(function (x) { return x.sample && x.studioSample; })[0];
    if (!d) {
      d = S.newDeal({ title: "Morning routine reel", creatorName: "Maya Chen", creatorLocal: true, businessName: "Alder & Moss", businessLocal: true, sample: true });
      d.studioSample = true;
      var t = emptyTerms(); t.deliverables = "One 30-second vertical video"; t.feeCents = 45000; t.deadline = S.addDays(S.today(), 7); t.usageMonths = 3;
      S.propose(d, t, "business"); S.accept(d, "creator");
      d.drafts.push({ n: 1, ref: "morning-routine-v1.mp4", note: "Product appears at about five seconds.", submittedOn: S.today(), status: "pending", decidedOn: "", feedback: "", outOfScope: false });
      S.log(d, "creator", "Submitted draft 1");
      S.state.deals.unshift(d);
      S.save();
    }
    if (DD()) DD().sampleMode(true);
    location.hash = dealHref(role, d.id);
  }

  /* ---------- actions on the deal ---------- */

  function takeNotice() { var n = notice; notice = ""; return n; }

  function find(id) { return S.state.deals.filter(function (d) { return d.id === id; })[0]; }

  function persist(msg) { if (!S.save()) notice = S.error; else if (msg) { notice = msg; if (DD()) DD().toast(msg); } try { root.CH_dealRoomStatus = notice; } catch (e) {} if (typeof root.CH_route === "function") { try { root.CH_route(true); } catch (e) {} } else if (root.CC && typeof root.CC.refresh === "function") root.CC.refresh(); }

  /* Starting a new hire (version 1) is blocked once the Founding Cohort
     cap is reached. In-flight agreements that already have a version may
     still be revised and completed. */
  function foundingHireBlocked(role, inFlight) {
    if (role !== "business" || inFlight) return null;
    try {
      if (root.Plans && typeof root.Plans.canHire === "function" && !root.Plans.canHire()) {
        return (root.Plans.hireBlockReason && root.Plans.hireBlockReason()) || "The Founding Cohort hire cap has been reached.";
      }
    } catch (e) {}
    return null;
  }

  function proposeForm(d, role, base, title) {
    var a = S.agreed(d), c = S.current(d);

    var cap = foundingHireBlocked(role, !!c);
    if (cap) { if (typeof U.status === "function") U.status(cap); return; }

    var t = base || (c ? c.terms : emptyTerms());

    U.form(title || (c ? "Propose changes" : "Send terms"), c ? "Any change creates a new version. The other party must accept it; the accepted version stays binding until then." : "Version 1 of the Digital Handshake. You accept it by sending it.", termFields(t), "Send version " + (d.versions.length + 1), function
(v) {
      var terms = pickTerms(v), err = checkTerms(terms); if (err) return err;

      var cap2 = foundingHireBlocked(role, !!c);
      if (cap2) return cap2;

      var side = role, onBehalf = false;

      var res = S.propose(d, terms, side, onBehalf); if (!res.ok) return res.msg;

      persist("Version " + d.versions.length + " sent.");
    });
  }

  /* Deal Room v2 actions. Rules live in js/deal-data.js; this only collects input. */
  function extraAct(name, el, role, d, D) {
    function done(r, msg) { if (!r.ok) { U.status(r.msg); D.toast(r.msg); return true; } persist(msg); return true; }

    if (name === "deal-ext-request") {
      var a = S.agreed(d); if (!a) { U.status("Deadlines can be extended once both sides have signed the Digital Handshake."); return true; }
      var opts = [["deadline", "Final delivery (" + U.date(a.terms.deadline) + ")"]];
      if (a.terms.firstCutBy) opts.unshift(["firstCutBy", "First cut (" + U.date(a.terms.firstCutBy) + ")"]);
      if (a.terms.shipBy) opts.unshift(["shipBy", "Product ship date (" + U.date(a.terms.shipBy) + ")"]);
      U.form("Ask to move a date", d[S.other(role)].name + " approves or declines. Nothing changes until they approve, and an unanswered request expires after 7 days.", [
        { key: "field", label: "Which date", type: "select", options: opts, value: "deadline" },
        { key: "to", label: "New date", type: "date", value: S.addDays(a.terms.deadline || S.today(), 3), required: true, half: true },
        { key: "reason", label: "Reason", type: "textarea", required: true, help: "One or two sentences, for example a shipping delay." }
      ], "Send request", function (v) {
        var r = D.requestExtension(d, role, v.to, v.reason, v.field); if (!r.ok) return r.msg; persist("Extension request sent to " + d[S.other(role)].name + ".");
      });
      return true;
    }
    if (name === "deal-ext-approve" || name === "deal-ext-decline") {
      var ok = name === "deal-ext-approve";
      U.form(ok ? "Approve the new date" : "Decline the request", ok ? "The agreed date changes for both of you and the change stays in the history." : "The original date stands. Add a note so the other side knows why.", [
        { key: "note", label: "Note (optional)", type: "textarea" }], ok ? "Approve new date" : "Decline", function (v) {
        var r = D.decideExtension(d, el.dataset.ext, role, ok, v.note); if (!r.ok) return r.msg; persist(ok ? "New date approved. The timeline is updated." : "Request declined. The original date stands.");
      });
      return true;
    }
    if (name === "deal-ext-withdraw") return done(D.withdrawExtension(d, el.dataset.ext, role), "Request withdrawn.");
    if (name === "deal-review-extend") return done(D.extendReview(d, role), "Review window extended once by " + D.settings().reviewExtensionDays + " days.");
    if (name === "deal-mute") { D.setMute(d, role, !D.muted(d, role)); persist(D.muted(d, role) ? "Notifications for this deal are muted." : "Notifications for this deal are on."); return true; }
    if (name === "deal-contact") return done(D.shareContact(d, role, el.dataset.on === "yes"), el.dataset.on === "yes" ? "You are sharing your contact details on this deal." : "You stopped sharing your contact details.");
    if (name === "deal-repeat") {
      if (role === "business" && D.can("send-offer", role)) { U.status(D.can("send-offer", role)); return true; }
      var other = S.other(role), pre = { title: d.title + " (new)", terms: D.repeatTerms(d), origin: "direct" };
      if (role === "business") { if (d.creator.local) pre.rosterId = "local"; else { pre.rosterId = "new"; pre.creatorNew = d.creator.name; } }
      else { pre.businessName = d.business.name; pre.businessLocal = d.business.local; }
      newDealForm(role, pre); return true;
    }
    if (name === "deal-flag") {
      U.form("Report this collaboration", "Our trust team reviews every report. The other side is not told who reported.", [
        { key: "reason", label: "Reason", type: "select", options: ["Pay-to-apply or starter-kit fee", "Budget or scope missing or misleading", "Asks to move off-platform before the Handshake", "Impersonation or fake brand", "Harassment or unsafe request", "Other"], value: "Budget or scope missing or misleading" },
        { key: "detail", label: "What happened (optional)", type: "textarea" }], "Send report", function (v) {
        var r = D.report("deal", d.id, v.reason, v.detail); if (!r.ok) return r.msg; persist("Report sent. Thank you.");
      });
      return true;
    }
    return false;
  }

  function act(name, el, role) {
    var d = find(el.dataset.id); if (!d) return;
    use(d);

    var them = S.other(role), today = S.today(), D = DD();

    function deny(action) { var why = D && role === "business" ? D.can(action, role) : ""; if (why) { U.status(why); if (D) D.toast(why); } return why; }

    if (name === "deal-message") { location.hash = dealHref(role, d.id) + "/chat"; return; }

    if (D && extraAct(name, el, role, d, D)) return;

    if (name === "deal-consent") {
      var wc = workCard(d); if (!wc) return U.status("Work History opens once the business approves the final draft.");
      var allow = el.dataset.allow === "yes";
      if (!!wc.consent[role] === allow) return;
      d.workCard = wc; wc.consent[role] = allow ? today : "";
      S.log(d, role, allow ? "Gave permission to show the Work History card" : "Withdrew permission to show the Work History card");
      return persist(allow ? "Permission given." + (wc.consent[them] ? " Both of you have now agreed." : " The card stays private until " + d[them].name + " agrees too.") : "Permission withdrawn. The card is private again.");
    }

    if (name === "deal-results-template") return download("results-template.csv", root.ReportDesk.headers.join(",") + ",placement\n");

    if (name === "deal-results-export") {
      if (!d.results) return;
      var sm = root.ReportDesk.summary(d.results.rows, resultsChannel[d.id] || ""), q = function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var lines = [["creative", "channel", "spend_usd", "impressions", "clicks", "landing_views", "conversions"].join(",")].concat(sm.assets.map(function (x) {
        return [q(x.asset), q(x.channel), (x.spend / 100).toFixed(2), x.impressions, x.clicks, x.landing, x.conversion].join(",");
      }));
      lines.push(["Total", q(resultsChannel[d.id] || "All channels"), (sm.t.spend / 100).toFixed(2), sm.t.impressions, sm.t.clicks, sm.t.landing, sm.t.conversion].join(","));
      return download("results-summary-" + d.id + ".csv", lines.join("\n") + "\n");
    }

    if (name === "deal-results-remove") {
      if (role !== "business" || !d.results) return;
      return U.form("Remove the results report", "This removes " + d.results.label + " from the deal for both of you. You can import it again later.", [], "Remove report", function () {
        d.results = null; S.log(d, "business", "Removed the shared results report"); persist("Report removed.");
      });
    }

    if (name === "deal-remove-sample") {
      if (!d.sample) return;
      return U.form("Remove the sample deal", "This removes the sample from your Deal Room. You can open a fresh one any time.", [], "Remove sample", function () {
        S.state.deals = S.state.deals.filter(function (x) { return x.id !== d.id; }); S.save(); location.hash = "#/deal-room";
      });
    }

    if (name === "deal-propose") { if (deny("send-offer")) return; return proposeForm(d, role); }

    if (name === "deal-renew") {
      var a = S.agreed(d), t = JSON.parse(JSON.stringify(a.terms)); t.usageMonths = (t.usageMonths || 0) + 3;

      return proposeForm(d, role, t, "Propose renewal");
    }

    if (name === "deal-accept" || name === "deal-accept-other" || name === "deal-accept-side") {
      var p = S.pending(d); if (!p) return;

      var side = el.dataset.side || (name === "deal-accept-other" ? them : role);

      if (!S.canAct(d, side, role)) return U.status("Switch roles in Settings to accept as " + d[side].name + ".");
      if (side === "business" && deny("sign")) return;

      return U.form("Accept version " + p.n, (side === role ? "You are accepting" : "You are recording that " + d[side].name + " accepted") + " these terms. Total " + M(S.termsTotal(p.terms)) + ".", [], "Accept version " + p.n, function () {
        var r = S.accept(d, side, side !== role); if (!r.ok) return r.msg;
        if (S.bothAccepted(p)) { root.CH_seal = "Handshake signed"; S.log(d, side, "Digital Handshake locked at version " + p.n + ". Contact sharing and invoicing are now open."); }
        persist(S.bothAccepted(p) ? "Handshake signed. Version " + p.n + " is now binding." : "Version " + p.n + " accepted.");
        /* Audit log (admin console): the sign-off completes only once BOTH
           sides accepted the same version. Guarded — a no-op unless
           admin.js is loaded. bothAccepted takes a VERSION, not a deal:
           check the version just accepted (the latest), never the deal
           record — passing the deal throws (deal.accepted is undefined)
           and leaves the accept dialog open even though the acceptance
           itself already saved. */
        var cur = S.current(d);
        if (cur && S.bothAccepted && S.bothAccepted(cur) && typeof root.CH_ADMIN_LOG === "function") root.CH_ADMIN_LOG("handshake.signoff", "Digital Handshake signed by both sides: " + d.title + ".");
      });
    }

    if (name === "deal-ship") {
      return U.form("Product shipped", "", [{ key: "date", label: "Ship date", type: "date", value: today, required: true }, { key: "carrier", label: "Carrier and tracking (optional)", type: "text" }], "Save", function (v) {
        d.shipping.shippedOn = v.date; S.log(d, "business", "Shipped the product" + (v.carrier ? " (" + v.carrier + ")" : ""), role !== "business");
persist("Shipment recorded.");
      });
    }

    if (name === "deal-receive") {
      return U.form("Product received", "", [{ key: "date", label: "Date received", type: "date", value: today, required: true }], "Save", function (v) {
        if (!d.shipping.shippedOn) d.shipping.shippedOn = v.date;

        d.shipping.receivedOn = v.date; S.log(d, "creator", "Confirmed the product arrived", role !== "creator"); persist("Receipt recorded.");
      });
    }

    if (name === "deal-draft") {
      if (!S.agreed(d)) return U.status("Drafts open once both parties accept the same version.");

      var L = S.latestDraft(d); if (L && L.status === "pending") return U.status("Draft " + L.n + " is still waiting for review.");

      return U.form("Submit draft " + (d.drafts.length + 1), "Submitting starts the business's " + ((S.agreed(d).terms.reviewDays) || 3) + "-day review window. CreatorsHire does not host media yet: add the file name or the link where the business can view it.", [
        { key: "ref", label: "File name or link", type: "text", required: true }, { key: "date", label: "Submitted on", type: "date", value: today, required:
true }, { key: "note", label: "Note to the business", type: "textarea" }], "Submit draft", function (v) {
        if (v.date > S.today()) return "The submission date cannot be in the future.";
        d.drafts.push({ n: d.drafts.length + 1, ref: v.ref, note: v.note, submittedOn: v.date, submittedAt: S.nowStamp(), status: "pending", decidedOn: "", feedback: "", outOfScope: false
});

        S.log(d, "creator", "Submitted draft " + d.drafts.length, role !== "creator"); persist("Draft submitted.");
      });
    }

    if (name === "deal-review") {
      var DR = S.latestDraft(d); if (!DR || DR.status !== "pending") return;
      if (deny("request-revision")) return;
      var approveBlock = role === "business" && DD() ? DD().can("approve", role) : "";

      var ag = S.agreed(d), used = S.revisionsUsed(d), allow = ag.terms.revisionsIncluded, over = used >= allow;

      return U.form("Review draft " + DR.n, "Reference: " + DR.ref + (DR.note ? ". Note: " + DR.note : "") + ". " + used + " of " + allow + " included revision rounds used.", [
        { key: "decision", label: "Decision", type: "select", options: [["approve", "Approve as final"], ["changes", "Request revisions"]], value: "approve" },
        { key: "feedback", label: "Feedback (needed for revisions)", type: "textarea" },
        { key: "outOfScope", label: over ? "I understand this round is beyond the " + allow + " included and is an out-of-scope change" +
(ag.terms.extraRevisionCents ? " billed at " + M(ag.terms.extraRevisionCents) : "") : "This request asks for something outside the brief", type: "checkbox",
value: false }
      ], "Save decision", function (v) {
        if (v.decision === "approve" && approveBlock) return approveBlock;
        if (v.decision === "changes") {
          if (String(v.feedback || "").trim().length < 10) return "Write the changes you need (at least a sentence) so the creator can act on them.";

          if (over && !v.outOfScope) return "The included revisions are used up. Tick the box to record this as an out-of-scope change, or propose new terms first.";

          DR.status = "changes"; DR.feedback = v.feedback; DR.outOfScope = v.outOfScope || over; DR.decidedOn = S.today();

          S.log(d, "business", "Requested revisions on draft " + DR.n + (DR.outOfScope ? " (out of scope)" : ""), role !== "business");
        } else { DR.status = "approved"; DR.decidedOn = S.today(); d.workCard = { draft: DR.n, approvedOn: DR.decidedOn, text: cardText(d), consent: { creator: "", business: "" } }; S.log(d, "business", "Approved draft " + DR.n + " as final" + (DD() && role === "business" ? " (" + DD().acting().name + ", " + DD().roleLabel(DD().acting().role) + ")" : ""), role !== "business"); S.log(d, "business", "Work History saved privately for both parties"); root.CH_seal = "Work approved"; }

        persist("Decision saved.");
      });
    }

    if (name === "deal-invoice") {
      var ag2 = S.agreed(d); if (!ag2) return U.status("Invoices open once both parties accept the same version.");

      var pf = profile(), mm = S.money(d), hasDeposit = ag2.terms.depositCents && !d.invoices.some(function (i) { return i.kind === "Deposit"; });

      var depositFirst = hasDeposit && !S.approvedOn(d);

      /* Usage rights are billed on their own line, as creator invoicing guides recommend. */
      var usageLeft = Math.max(0, Math.min(ag2.terms.usageFeeCents, mm.notInvoiced));

      var prodAmt = depositFirst ? ag2.terms.depositCents : Math.max(0, mm.notInvoiced - usageLeft);

      return U.form(role === "creator" ? "Create invoice" : "Record invoice received", "Contracted " + M(mm.contracted) + ", already invoiced " +
M(mm.invoiced) + ". Amounts are before tax.", [
        { key: "number", label: "Invoice number", type: "text", value: root.Market ? root.Market.nextInvoiceNumber(d.creator.name) : "INV-" +
String(S.state.deals.reduce(function (t, x) { return t + x.invoices.length; }, 0) + 1).padStart(4, "0"), required: true, half: true, help: "Unique to this creator. Each number can be used once." },
        { key: "kind", label: "Type", type: "select", options: ["Deposit", "Final payment", "Extra revisions", "Licensing renewal", "Other"], value:
depositFirst ? "Deposit" : "Final payment", half: true },
        { key: "billTo", label: "Bill to (brand's legal name and billing address)", type: "textarea", value: d.billTo || d.business.name },
        { key: "poRef", label: "PO or campaign reference", type: "text", value: d.poRef || "", half: true, help: "Many finance teams cannot pay without it." },
        { key: "delivered", label: "Delivered on", type: "date", value: S.latestDraft(d) ? S.latestDraft(d).submittedOn : "", half: true },
        { key: "lineProd", label: depositFirst ? "Deposit for production" : "Content production", type: "money", value: prodAmt, half: true, help:
ag2.terms.deliverables },
        { key: "lineUsage", label: "Usage rights licence", type: "money", value: depositFirst ? 0 : usageLeft, half: true, help: ag2.terms.usageMonths ?
ag2.terms.usageMonths + " months" + (ag2.terms.channels ? ", " + ag2.terms.channels : "") : "No licence in the agreement" },
        { key: "taxRate", label: "Tax rate (%)", type: "text", value: pf.taxRate || "0", half: true, help: "Leave 0 if you do not charge sales tax or VAT." },
        { key: "issued", label: "Issued on", type: "date", value: today, required: true, half: true },
        { key: "due", label: "Due on", type: "date", value: S.addDays(today, ag2.terms.paymentDueDays || pf.netDays || 30), required: true, half: true, help:
"Net " + (ag2.terms.paymentDueDays || 30) + " under the agreement." }
      ], "Save invoice", function (v) {
        var amount = v.lineProd + v.lineUsage;

        if (amount <= 0) return "Enter an amount above 0.";

        var num = String(v.number || "").trim();

        if (S.state.deals.some(function (x) { return x.creator.name === d.creator.name && x.invoices.some(function (j) { return j.number.toLowerCase() ===
num.toLowerCase(); }); })) return "Invoice " + num + " already exists for " + d.creator.name + ". Each invoice needs its own number.";

        if (!/^\d+(\.\d{1,2})?$/.test(String(v.taxRate || "0"))) return "Tax rate: enter a number like 0, 8 or 8.25.";

        if (v.kind !== "Extra revisions" && v.kind !== "Licensing renewal" && v.kind !== "Other" && amount > mm.notInvoiced) return "That is more than the " +
M(mm.notInvoiced) + " not yet invoiced under the accepted agreement.";

        if (v.due < v.issued) return "The due date is before the issue date.";

        var lines = [];

        if (v.lineProd) lines.push({ label: (v.kind === "Deposit" ? "Deposit: " : "") + (ag2.terms.deliverables || "Content production"), amountCents:
v.lineProd });

        if (v.lineUsage) lines.push({ label: "Usage rights: " + [ag2.terms.usagePaid ? "paid ads" : "", ag2.terms.whitelisting ? "whitelisting" : "",
ag2.terms.usageOrganic ? "organic" : ""].filter(Boolean).join(", ") + (ag2.terms.usageMonths ? ", " + ag2.terms.usageMonths + " months" : ""), amountCents:
v.lineUsage });

        var taxBp = Math.round(parseFloat(v.taxRate || "0") * 100);

        d.billTo = v.billTo; d.poRef = v.poRef;

        d.invoices.push({ id: S.uid("inv"), number: v.number, kind: v.kind, amountCents: amount, taxBp: taxBp, taxCents: Math.round(amount * taxBp / 10000),
lines: lines, currency: CUR, billTo: v.billTo, poRef: v.poRef, deliveredOn: v.delivered, issuedOn: v.issued, dueOn: v.due, reportedOn: "", reportedRef: "", confirmedOn: "",
chase: [] });

        S.log(d, "creator", "Issued " + v.number + " for " + M(amount) + (taxBp ? " plus tax" : "") + ", due " + U.date(v.due), role !== "creator");
persist("Invoice saved.");
      });
    }

    var inv = d.invoices.filter(function (i) { return i.id === el.dataset.inv; })[0];

    if (name === "deal-report" || name === "deal-confirm") {
      inv = d.invoices.filter(function (i) { return name === "deal-report" ? !i.reportedOn && !i.confirmedOn : i.reportedOn && !i.confirmedOn; })[0] ||
d.invoices.filter(function (i) { return !i.confirmedOn; })[0];

      if (!inv) return; name = name === "deal-report" ? "inv-report" : "inv-confirm";
    }

    if (name === "inv-print") { root.print(); return; }

    if (name === "inv-pdf" && inv) {
      if (!root.PDFInvoice) return U.status("The PDF writer did not load. Use Print and choose Save as PDF.");
      try { root.PDFInvoice.download("invoice-" + inv.number + ".pdf", invoicePdf(d, inv)); persist("PDF downloaded."); } catch (e) { U.status("The PDF could not be made. Use Print and choose Save as PDF."); }
      return;
    }

    if (name === "inv-report" && inv) {
      if (deny("record-payment")) return;
      var agR = S.agreed(d);
      return U.form("Mark " + inv.number + " as paid", "Record that the business paid " + M(inv.amountCents) + " directly. The creator confirms receipt separately. CreatorsHire does not move money.", [
        { key: "date", label: "Paid on", type: "date", value: today, required: true },
        { key: "rail", label: "Paid via", type: "select", options: (DD() ? DD().RAILS : [["other", "Other"]]), value: (agR && agR.terms.paymentRail) || "wise", half: true },
        { key: "ref", label: "Payment reference or receipt number", type: "text", half: true, help: "Bank reference or transfer ID, so the creator can match it." }], "Mark as paid", function (v) {
        if (v.date > S.today()) return "The payment date cannot be in the future.";
        inv.reportedOn = v.date; inv.reportedRef = v.ref; inv.rail = v.rail; S.log(d, "business", "Reported paying " + inv.number + " (" + M(inv.amountCents) + ")", role !==
"business"); persist("Payment report saved. Waiting for creator confirmation.");
      });
    }

    if (name === "inv-confirm" && inv) {
      return U.form("Confirm receipt of " + inv.number, "Only confirm once " + M(inv.amountCents) + " is in the creator's account.", [{ key: "date", label:
"Received on", type: "date", value: today, required: true }], "Confirm receipt", function (v) {
        inv.confirmedOn = v.date; S.log(d, "creator", "Confirmed receiving " + inv.number + " (" + M(inv.amountCents) + ")", role !== "creator");
persist("Receipt confirmed.");
      });
    }

    if (name === "inv-chase" && inv) {
      var step = chaseStep(inv); if (!step) return U.status("No reminder is due for this invoice yet.");

      var text = chaseText(d, inv, step);

      return U.form("Payment reminder, day " + step.day, step.why + " Copy it into Messages or email. CreatorsHire does not send it for you.", [{ key: "t",
label: "Reminder text", type: "textarea", value: text }], "Copy and mark as sent", function (v) {
        U.copy(v.t);

        inv.chase = inv.chase || []; inv.chase.push({ day: step.day, on: S.today() });

        S.log(d, "creator", "Sent the day-" + step.day + " payment reminder for " + inv.number);

        persist("Copied. Day-" + step.day + " reminder recorded.");
      });
    }

    if (name === "deal-cancel" || name === "deal-dispute") {
      return U.form(name === "deal-cancel" ? "Cancel collaboration" : "Mark in dispute", name === "deal-cancel" ? "Cancelling removes contracted amounts from your totals. Invoices and history stay on the record." : "Disputes pause the record. Keep evidence in the activity log.", [{ key: "reason", label: "Reason",
type: "textarea", required: true }], name === "deal-cancel" ? "Cancel collaboration" : "Mark in dispute", function (v) {
        d.closed = name === "deal-cancel" ? "cancelled" : "disputed"; d.closedReason = v.reason; S.log(d, role, (name === "deal-cancel" ? "Cancelled: " :
"Opened a dispute: ") + v.reason); persist("Saved.");
      });
    }

    if (name === "deal-reopen") { d.closed = ""; d.closedReason = ""; S.log(d, role, "Reopened the collaboration"); persist("Reopened."); }
  }

  /* New collaboration from either side. */
  function newDealForm(role, prefill) {
    prefill = prefill || {};

    var newHireBlock = foundingHireBlocked(role, false);
    if (newHireBlock) { if (typeof U.status === "function") U.status(newHireBlock); return; }

    var st = S.state, fields = [];

    if (role === "creator") {
      fields.push({ key: "businessName", label: "Brand or business", type: "text", value: prefill.businessName || "", required: true, half: true });
      fields.push({ key: "origin", label: "How it started", type: "select", options: [["application", "I applied"], ["invitation", "They invited me"],
["direct", "Direct or repeat client"]], value: prefill.origin || "application", half: true });
    } else {
      /* One option per creator: dedupe by normalised name. The local creator workspace and
         any roster entry with the same name are the same person — list them once. */
      var seenNames = {}, names = [];

      function pushCreator(id, label, norm) {
        var k = String(norm || label).trim().toLowerCase();

        if (seenNames[k]) return;

        seenNames[k] = true;

        names.push([id, label]);
      }

      pushCreator("local", S.partyName("creator") + " (your creator workspace on this device)", S.partyName("creator"));

      st.business.roster.forEach(function (r) { pushCreator(r.id, r.name, r.name); });

      names.push(["new", "Someone not in the roster…"]);

      fields.push({ key: "creatorPick", label: "Creator", type: "select", options: names, value: prefill.rosterId || "local", half: true });
      fields.push({ key: "creatorNew", label: "Creator name (if not in the roster)", type: "text", value: prefill.creatorNew || "", half: true });

      /* Job post this offer answers (replaces the old campaign picker — no campaign execution). */
      var jobOpts = [["", "No job post"]].concat((st.business.jobPosts || []).filter(function (j) { return j.status !== "Closed"; }).map(function (j) {
return [j.id, j.title]; }));

      fields.push({ key: "jobPostId", label: "Job post", type: "select", options: jobOpts, value: prefill.jobPostId || "", half: true });
      fields.push({ key: "origin", label: "How it started", type: "select", options: [["invitation", "We invited them"], ["application", "They applied"],
["direct", "Direct or rehire"]], value: prefill.origin || "invitation", half: true });
    }

    fields.push({ key: "title", label: "Collaboration title", type: "text", value: prefill.title || "", required: true });
    fields.push({ key: "shippingRequired", label: "A physical product must be shipped to the creator", type: "checkbox", value: false });
    fields.push({ key: "shipBy", label: "Ship by", type: "date", half: true });

    fields = fields.concat(termFields(Object.assign(emptyTerms(), prefill.terms || {})));

    U.form(role === "creator" ? "New deal" : "New offer", "This creates one collaboration record that both parties work from. Sending it records your acceptance of version 1.", fields, "Create and send version 1", function (v) {
      var terms = pickTerms(v), err = checkTerms(terms); if (err) return err;

      var o = { title: v.title, origin: v.origin, shippingRequired: v.shippingRequired, shipBy: v.shipBy };

      if (role === "creator") { o.creatorName = S.partyName("creator"); o.creatorLocal = true; o.businessName = v.businessName; o.businessLocal =
!!prefill.businessLocal || v.businessName.trim().toLowerCase() === S.displayName("business").toLowerCase(); o.jobPostId = prefill.jobPostId || ""; }
      else {
        o.businessName = S.partyName("business"); o.businessLocal = true; o.jobPostId = v.jobPostId || "";

        if (v.creatorPick === "local") { o.creatorName = S.partyName("creator"); o.creatorLocal = true; }
        else if (v.creatorPick === "new") { if (!v.creatorNew) return "Enter the creator's name."; o.creatorName = v.creatorNew; }
        else { var rr = st.business.roster.filter(function (r) { return r.id === v.creatorPick; })[0]; o.creatorName = rr ? rr.name : "Creator"; }
      }

      if (o.shippingRequired && !o.shipBy) return "Enter the date the product will ship by.";

      var cap3 = foundingHireBlocked(role, false); if (cap3) return cap3;

      var d = S.newDeal(o); if (prefill.link) Object.assign(d, prefill.link); S.propose(d, terms, role, false);

      st.deals.unshift(d);

      if (!S.save()) return S.error; notice = "Version 1 sent.";

      location.hash = dealHref(role, d.id);
    });
  }

  root.CCDeals = { secOverview: secOverview, nextStepOf: nextStep, use: use, takeNotice: takeNotice, secHandshake: secHandshake, secRights: secRights, secReview: secReview, secFinance: secFinance, secHistory: secHistory, secResults: secResults, secTimeline: secTimeline, secActivity: secActivity, termsTable: termsTable, tabHref: tabHref, tabKey: tabKey, pipeline: pipeline, turnBanner: turnBanner, foundingHireBlocked: foundingHireBlocked, proposeForm: proposeForm, persist: persist, profile: profile, gross: gross, chaseStep: chaseStep, invoiceDoc: invoiceDoc, invoicePdf: invoicePdf, invoiceText: invoiceText, findInvoice:
findInvoice, detail: detail, bind: bind, openSample: openSample, tabs: TABS, workCard: workCard, act: act, newDealForm: newDealForm, dealHref: dealHref, emptyTerms: emptyTerms, nextStep: nextStep, find: find };

})(window);
