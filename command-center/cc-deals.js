/* Creator Hub Command Center: the collaboration record (Digital Handshake versions, production,
   drafts, invoices, rights) as seen from either side. Both Command Centers render the same record. */
(function (root) {
  "use strict";
  var S = root.CCStore, U = root.CCUI, esc = U.esc;

  var AI = [["none", "Not permitted"], ["approval", "Only with written approval per use"], ["permitted", "Permitted"]];
  function aiLabel(v) { var f = AI.filter(function (x) { return x[0] === v; })[0]; return f ? f[1] : "Not stated"; }
  function sideName(d, side) { return d[side].name + (d[side].local ? "" : ""); }
  function who(side) { return side === "creator" ? "Creator" : "Business"; }
  function dealHref(role, id) { return "#/workspace/" + (role === "creator" ? "my-deals" : "manage-deals") + "/" + id; }

  function emptyTerms() {
    return { deliverables: "", feeCents: 0, usageFeeCents: 0, depositCents: 0, paymentDueDays: 30, deadline: "", revisionsIncluded: 2, extraRevisionCents: 0,
      usageOrganic: true, usagePaid: false, channels: "", usageMonths: 0, whitelisting: false, exclusivityMonths: 0, exclusivityCategory: "", aiLikeness: "none", licenseAfterPayment: true,
      cancellation: "", disputes: "" };
  }
  function termFields(t) {
    return [
      { type: "heading", label: "Deliverables and timeline" },
      { key: "deliverables", label: "Deliverables", type: "textarea", value: t.deliverables, required: true, help: "Number of assets, format, length and raw or edited files." },
      { key: "deadline", label: "Final delivery date", type: "date", value: t.deadline, required: true, half: true },
      { key: "revisionsIncluded", label: "Included revision rounds", type: "int", value: t.revisionsIncluded, half: true },
      { key: "extraRevisionCents", label: "Charge per extra revision ($)", type: "money", value: t.extraRevisionCents, half: true },
      { type: "heading", label: "Compensation (paid directly by the business)" },
      { key: "feeCents", label: "Production fee ($)", type: "money", value: t.feeCents, required: true, half: true },
      { key: "usageFeeCents", label: "Licensing fee ($)", type: "money", value: t.usageFeeCents, half: true },
      { key: "depositCents", label: "Deposit before production ($)", type: "money", value: t.depositCents, half: true, help: "Part of the total, not added to it." },
      { key: "paymentDueDays", label: "Payment due (days after invoice)", type: "int", value: t.paymentDueDays, half: true },
      { type: "heading", label: "Usage rights" },
      { key: "usageOrganic", label: "Organic posting on the business's own channels", type: "checkbox", value: t.usageOrganic },
      { key: "usagePaid", label: "Paid advertising", type: "checkbox", value: t.usagePaid },
      { key: "whitelisting", label: "Whitelisting (ads run from the creator's account)", type: "checkbox", value: t.whitelisting },
      { key: "channels", label: "Permitted channels", type: "text", value: t.channels, help: "For example: Meta, TikTok, website." },
      { key: "usageMonths", label: "Licence length (months)", type: "int", value: t.usageMonths, half: true },
      { key: "licenseAfterPayment", label: "Licence starts only after payment is confirmed", type: "checkbox", value: t.licenseAfterPayment },
      { key: "exclusivityMonths", label: "Exclusivity (months, 0 for none)", type: "int", value: t.exclusivityMonths, half: true },
      { key: "exclusivityCategory", label: "Exclusive category", type: "text", value: t.exclusivityCategory, half: true },
      { key: "aiLikeness", label: "AI editing and likeness use", type: "select", options: AI, value: t.aiLikeness },
      { type: "heading", label: "Cancellation and disputes" },
      { key: "cancellation", label: "Cancellation terms", type: "textarea", value: t.cancellation },
      { key: "disputes", label: "Dispute procedure", type: "textarea", value: t.disputes },
      { type: "note", label: "Creator Hub records which version each side accepted. It does not create a signature or make any claim about legal enforceability." }
    ];
  }
  function pickTerms(v) {
    var t = emptyTerms();
    Object.keys(t).forEach(function (k) { if (k in v) t[k] = v[k]; });
    return t;
  }
  function checkTerms(t) {
    if (t.feeCents <= 0) return "Enter a production fee above $0.";
    if (t.depositCents > t.feeCents + t.usageFeeCents) return "The deposit cannot be more than the total compensation.";
    if ((t.usagePaid || t.whitelisting) && !t.usageMonths) return "Paid usage and whitelisting need a licence length in months.";
    return "";
  }

  /* ---------- term table with version comparison ---------- */
  function termRows(t) {
    var usage = [t.usageOrganic ? "Organic" : "", t.usagePaid ? "Paid ads" : "", t.whitelisting ? "Whitelisting" : ""].filter(Boolean).join(", ") || "None";
    return [
      ["Deliverables", t.deliverables || "—"],
      ["Final delivery", U.date(t.deadline)],
      ["Production fee", S.fmt(t.feeCents)],
      ["Licensing fee", S.fmt(t.usageFeeCents)],
      ["Total compensation", S.fmt(S.termsTotal(t))],
      ["Deposit", t.depositCents ? S.fmt(t.depositCents) : "None"],
      ["Payment due", t.paymentDueDays + " days after invoice"],
      ["Revisions", t.revisionsIncluded + " included" + (t.extraRevisionCents ? ", then " + S.fmt(t.extraRevisionCents) + " each" : "")],
      ["Usage", usage],
      ["Channels", t.channels || "—"],
      ["Licence length", t.usageMonths ? t.usageMonths + " months" + (t.licenseAfterPayment ? ", from confirmed payment" : ", from approval") : "—"],
      ["Exclusivity", t.exclusivityMonths ? t.exclusivityMonths + " months" + (t.exclusivityCategory ? " in " + t.exclusivityCategory : "") : "None"],
      ["AI and likeness", aiLabel(t.aiLikeness)],
      ["Cancellation", t.cancellation || "Not stated"],
      ["Disputes", t.disputes || "Not stated"]
    ];
  }
  function termsTable(t, base) {
    var rows = termRows(t), old = base ? termRows(base) : null;
    return '<dl class="ccx-terms">' + rows.map(function (r, i) {
      var changed = old && old[i][1] !== r[1];
      return '<div class="' + (changed ? "changed" : "") + '"><dt>' + esc(r[0]) + "</dt><dd>" + esc(r[1]) + (changed ? '<span class="ccx-was">was ' + esc(old[i][1]) + "</span>" : "") + "</dd></div>";
    }).join("") + "</dl>";
  }

  /* ---------- next step, from the viewer's side ---------- */
  function nextStep(d, role) {
    var st = S.status(d), p = S.pending(d), L = S.latestDraft(d), m = S.money(d), a = S.agreed(d);
    var them = S.other(role), themName = d[them].name;
    if (st.key === "cancelled" || st.key === "disputed") return { text: d.closedReason || st.label };
    if (p) {
      if (!p.accepted[role]) return { text: "Version " + p.n + " is waiting for your acceptance.", act: ["Review and accept", "accept"] };
      return { text: "Waiting for " + themName + " to accept version " + p.n + ".", act: !d[them].local ? ["Record their acceptance", "accept-other"] : null };
    }
    if (!a) return { text: "No terms yet. Send version 1 to start the Digital Handshake.", act: ["Send terms", "propose"] };
    if (d.shipping.required && !d.shipping.shippedOn) return role === "business" ? { text: "Ship the product so production can start.", act: ["Mark product shipped", "ship"] } : { text: "Waiting for " + themName + " to ship the product.", act: !d.business.local ? ["Record shipment", "ship"] : null };
    if (d.shipping.required && !d.shipping.receivedOn) return role === "creator" ? { text: "Confirm when the product arrives.", act: ["Confirm product received", "receive"] } : { text: "Product shipped. Waiting for the creator to confirm receipt.", act: !d.creator.local ? ["Record receipt", "receive"] : null };
    if (!L || L.status === "changes") return role === "creator" ? { text: L ? "Revisions requested. Submit the next draft." : "Production is open. Submit the first draft when ready.", act: ["Submit draft", "draft"] } : { text: "Waiting for " + themName + "'s " + (L ? "revised" : "first") + " draft, due " + U.date(a.terms.deadline) + ".", act: !d.creator.local ? ["Record draft received", "draft"] : null };
    if (L.status === "pending") return role === "business" ? { text: "Draft " + L.n + " is waiting for your review.", act: ["Review draft", "review"] } : { text: "Draft " + L.n + " is with " + themName + " for review.", act: !d.business.local ? ["Record their decision", "review"] : null };
    if (m.notInvoiced > 0) return role === "creator" ? { text: "Content approved. Invoice the remaining " + S.fmt(m.notInvoiced) + ".", act: ["Create invoice", "invoice"] } : { text: "Approved. Waiting for the creator's invoice for " + S.fmt(m.notInvoiced) + ".", act: !d.creator.local ? ["Record invoice received", "invoice"] : null };
    if (m.open > 0) return role === "business" ? { text: S.fmt(m.open) + " invoiced and unpaid. Pay the creator directly, then report it.", act: ["Report payment", "report"] } : { text: S.fmt(m.open) + " invoiced and unpaid" + (m.overdue ? ", " + S.fmt(m.overdue) + " overdue" : "") + ".", act: !d.business.local ? ["Record payment report", "report"] : null };
    if (m.reported > 0) return role === "creator" ? { text: themName + " reports paying " + S.fmt(m.reported) + ". Confirm once it reaches your account.", act: ["Confirm receipt", "confirm"] } : { text: "Payment reported. Waiting for the creator to confirm receipt.", act: !d.creator.local ? ["Record their confirmation", "confirm"] : null };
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
    var pf = profile(), who = pf.legalName || d.creator.name, amt = S.fmt(gross(i));
    var ref = i.number + (i.poRef ? " (PO " + i.poRef + ")" : "") + " for " + amt;
    if (step.day === 1) return "Hi " + d.business.name + ",\n\nA quick note that invoice " + ref + " for " + d.title + " was due on " + U.date(i.dueOn) + ". Could you check it is with accounts payable? I've attached it again.\n\nThank you,\n" + who;
    if (step.day === 7) return "Hi " + d.business.name + ",\n\nInvoice " + ref + " is now a week past its " + U.date(i.dueOn) + " due date. Could you tell me the date the payment will be sent?\n\nThank you,\n" + who;
    if (step.day === 14) return "Hi " + d.business.name + ",\n\nInvoice " + ref + " is two weeks overdue. Which payment run is it scheduled in? If anything is missing on the invoice, tell me and I'll resend it today.\n\n" + who;
    return "Hi " + d.business.name + ",\n\nThis is formal notice that invoice " + ref + " for " + d.title + " was due on " + U.date(i.dueOn) + " under our agreement (payment due " + ((S.agreed(d) || {}).terms || {}).paymentDueDays + " days after invoice) and remains unpaid." + (pf.lateFee ? " As set out in my terms: " + pf.lateFee + "." : "") + " Please confirm payment within 7 days.\n\n" + who;
  }
  /* A complete invoice document: the fields brands' finance teams expect. */
  function invoiceDoc(d, i) {
    var pf = profile(), a = S.agreed(d);
    var lines = i.lines && i.lines.length ? i.lines : [{ label: i.kind, amountCents: i.amountCents }];
    var missing = [!pf.legalName && "your legal name", !pf.address && "your address", !pf.payment && "payment details"].filter(Boolean);
    return '<article class="ccx-invoice">' + (missing.length ? '<p class="ccx-form-note">Add ' + esc(missing.join(", ")) + ' in Invoice details on Earnings and Invoices before sending.</p>' : "") +
      '<header><div><h2>Invoice ' + esc(i.number) + "</h2><p>" + esc(pf.legalName || d.creator.name) + "<br>" + esc(pf.address || "").replace(/\n/g, "<br>") + (pf.taxId ? "<br>Tax ID " + esc(pf.taxId) : "") + "</p></div>" +
      '<dl><div><dt>Issued</dt><dd>' + esc(U.date(i.issuedOn)) + "</dd></div><div><dt>Due</dt><dd><b>" + esc(U.date(i.dueOn)) + "</b></dd></div>" + (i.deliveredOn ? "<div><dt>Delivered</dt><dd>" + esc(U.date(i.deliveredOn)) + "</dd></div>" : "") + (i.poRef ? "<div><dt>PO / reference</dt><dd>" + esc(i.poRef) + "</dd></div>" : "") + "</dl></header>" +
      '<p class="ccx-kicker">Bill to</p><p>' + esc(i.billTo || d.business.name).replace(/\n/g, "<br>") + "</p>" +
      '<table class="ccx-table"><thead><tr><th>Description</th><th class="num">Amount</th></tr></thead><tbody>' + lines.map(function (l) { return "<tr><td>" + esc(l.label) + '</td><td class="num">' + S.fmt(l.amountCents) + "</td></tr>"; }).join("") +
      '<tr><td>Subtotal</td><td class="num">' + S.fmt(i.amountCents) + "</td></tr>" + (i.taxBp ? "<tr><td>Tax " + (i.taxBp / 100) + '%</td><td class="num">' + S.fmt(i.taxCents) + "</td></tr>" : "") + '<tr><td><b>Total due</b></td><td class="num"><b>' + S.fmt(gross(i)) + "</b></td></tr></tbody></table>" +
      '<p class="ccx-kicker">Payment</p><p>' + esc(pf.payment || "Payment details not added yet.").replace(/\n/g, "<br>") + "</p>" +
      "<p>Payment due " + esc(a ? a.terms.paymentDueDays + " days after invoice (" + U.date(i.dueOn) + ")" : U.date(i.dueOn)) + "." + (pf.lateFee ? " " + esc(pf.lateFee) + "." : "") + (a && a.terms.licenseAfterPayment && a.terms.usageMonths ? " The usage licence starts once this payment is received." : "") + "</p>" +
      '<p class="ccx-muted">Collaboration: ' + esc(d.title) + " · " + esc(d.business.name) + "</p></article>";
  }
  /* The same invoice as data for the PDF writer (js/pdf-invoice.js). */
  function invoicePdf(d, i) {
    var pf = profile(), a = S.agreed(d);
    var lines = i.lines && i.lines.length ? i.lines : [{ label: i.kind, amountCents: i.amountCents }];
    var meta = [["Issued", U.date(i.issuedOn)], ["Due", U.date(i.dueOn)]];
    if (i.deliveredOn) meta.push(["Delivered", U.date(i.deliveredOn)]);
    if (i.poRef) meta.push(["PO / reference", i.poRef]);
    meta.push(["Collaboration", d.title]);
    var totals = [["Subtotal", S.fmt(i.amountCents)]];
    if (i.taxBp) totals.push(["Tax " + (i.taxBp / 100) + "%", S.fmt(i.taxCents)]);
    totals.push(["Total due", S.fmt(gross(i)), true]);
    return { title: "Invoice", number: i.number, meta: meta,
      from: [pf.legalName || d.creator.name, pf.address || "", pf.taxId ? "Tax ID " + pf.taxId : ""].filter(Boolean).join("\n"),
      billTo: i.billTo || d.business.name,
      lines: lines.map(function (l) { return { label: l.label, amount: S.fmt(l.amountCents) }; }), totals: totals,
      notes: ["Payment: " + (pf.payment || "payment details not added yet") + ".",
        "Payment due " + (a ? a.terms.paymentDueDays + " days after invoice (" + U.date(i.dueOn) + ")" : U.date(i.dueOn)) + "." + (pf.lateFee ? " " + pf.lateFee + "." : "") + (a && a.terms.licenseAfterPayment && a.terms.usageMonths ? " The usage licence starts once this payment is received." : ""),
        d.business.name + " pays " + d.creator.name + " directly. Creator Hub does not hold or move money."] };
  }
  function invoiceText(d, i) {
    var div = document.createElement("div"); div.innerHTML = invoiceDoc(d, i).replace(/<br>/g, "\n").replace(/<\/(p|tr|h2|div)>/g, "\n").replace(/<\/td><td/g, "\t</td><td");
    var n = div.querySelector(".ccx-form-note"); if (n) n.remove();
    return div.textContent.replace(/\n{3,}/g, "\n\n").trim();
  }
  function findInvoice(id) { var out = null; S.state.deals.forEach(function (d) { d.invoices.forEach(function (i) { if (i.id === id) out = { d: d, i: i }; }); }); return out; }

  function stamp(iso) {
    var dt = new Date(iso); return isNaN(dt.getTime()) ? "—" : dt.toLocaleString();
  }
  function milestonePanel(d, role) {
    var list = S.milestones(d).slice().sort(function(a,b) { return a.due.localeCompare(b.due); });
    var active = S.workroomOpen(d, role), done = list.filter(function(m) { return !!m.completedAt; }).length;
    var h = '<section class="ccx-card"><header class="ccx-sec-head"><div><h2>Shared production timeline</h2><p class="ccx-muted">Both desks read these same milestones. ' + done + ' of ' + list.length + ' completed.</p></div>' + (active ? U.btn("Add milestone", "deal-milestone-add", {id:d.id}, "small ghost") : "") + '</header>';
    if (!list.length) return h + '<p class="ccx-empty">No production milestones yet. Add the actual project schedule once the agreement is accepted.</p></section>';
    h += U.table([{label:"Milestone"},{label:"Owner"},{label:"Due"},{label:"Progress"},{label:"Actions"}],list.map(function(m) {
      var dep = list.find(function(x){return x.id === m.dep;});
      var late = !m.completedAt && S.daysUntil(m.due) < 0;
      var label = m.completedAt ? "Completed" : m.blockedReason ? "Blocked" : dep && !dep.completedAt ? "Waiting on prerequisite" : late ? "Overdue" : m.startedAt ? "In progress" : "Open";
      var meta = (m.note ? '<div class="ccx-muted">' + esc(m.note) + '</div>' : '') + (dep ? '<div class="ccx-muted">After: ' + esc(dep.title) + '</div>' : '');
      var progress = U.pill(label,m.completedAt?"completed":m.blockedReason||late?"warn":"review") + (m.completedAt?'<div class="ccx-muted">'+esc(stamp(m.completedAt))+'</div>':m.blockedReason?'<div class="ccx-muted">'+esc(m.blockedReason)+'</div>':'');
      var acts = active && m.owner === role && !m.completedAt ? (dep && !dep.completedAt ? "" : (m.startedAt && !m.blockedReason ? "" : U.btn(m.blockedReason ? "Resume" : "Start","deal-milestone-start",{id:d.id,milestone:m.id},"small ghost")) + U.btn("Complete","deal-milestone-complete",{id:d.id,milestone:m.id},"small ghost")) + U.btn("Report delay","deal-milestone-block",{id:d.id,milestone:m.id},"small ghost") : "";
      return ["<b>"+esc(m.title)+"</b>"+meta,esc(d[m.owner].name),esc(U.date(m.due)),progress,acts];
    }));
    return h+"</section>";
  }
  function feedbackPanel(d,role) {
    var active = S.workroomOpen(d,role), latest = S.latestDraft(d);
    if (!latest) return "";
    var h = '<section class="ccx-card"><header class="ccx-sec-head"><div><h2>Time-coded review feedback</h2><p class="ccx-muted">Feedback belongs to its draft version. Creator marks it addressed; business confirms resolution. Draft media remains an external reference.</p></div>' + (active && role === "business" && latest.status === "pending" ? U.btn("Add feedback","deal-note-add",{id:d.id,draft:latest.n},"small ghost") : "") + '</header>';
    var rows=[];
    d.drafts.forEach(function(v){S.reviewNotes(v).forEach(function(n){
      var act = active && !n.resolvedAt ? role==="creator"&&!n.addressedAt?U.btn("Mark addressed","deal-note-update",{id:d.id,draft:v.n,note:n.id},"small ghost"):role==="business"&&n.addressedAt?U.btn("Resolve","deal-note-update",{id:d.id,draft:v.n,note:n.id},"small ghost"):"" : "";
      rows.push(["Draft "+v.n,esc(n.at),esc(n.body),U.pill(n.resolvedAt?"Resolved":n.addressedAt?"Addressed · awaiting confirmation":"Open",n.resolvedAt?"completed":"review"),act]);
    });});
    return h+(rows.length?U.table([{label:"Version"},{label:"Timecode"},{label:"Feedback"},{label:"Status"},{label:"Action"}],rows):'<p class="ccx-empty">No time-coded comments yet.</p>')+"</section>";
  }

  function collaborationReviewPanel(d, role) {
    if (S.status(d).key !== "completed") return "";
    var reviews=S.collaborationReviews(d), visible=S.visibleCollaborationReviews(d,role);
    var h='<section class="ccx-card"><header class="ccx-sec-head"><div><h2>Collaboration reviews</h2><p class="ccx-muted">One review per participant. Both reviews are revealed after both submit. Prototype only; no public rating is published.</p></div>'+(!reviews[role]&&d[role].local?U.btn("Write review","deal-collab-review",{id:d.id},"small ghost"):"")+'</header>';
    h+=visible.map(function(r){return '<div class="ccx-review"><b>'+esc(r.side===role?"Your review":d[r.side].name)+'</b><p>'+esc(String(r.score))+' / 5 · '+esc(stamp(r.submittedAt))+'</p><p>'+esc(r.body)+'</p></div>';}).join("");
    if(!reviews[role])h+='<p class="ccx-muted">Your review has not been submitted.</p>';
    if(!(reviews.creator&&reviews.business))h+='<p class="ccx-muted">Waiting for both participants to review.</p>';
    return h+'</section>';
  }

  function detail(d, role) {
    var st = S.status(d), a = S.agreed(d), p = S.pending(d), m = S.money(d), r = S.rights(d), them = S.other(role);
    var camp = d.campaignId ? S.state.business.campaigns.filter(function (c) { return c.id === d.campaignId; })[0] : null;
    var ns = nextStep(d, role);
    var h = '<a class="ccx-back" href="#/workspace/' + (role === "creator" ? "my-deals" : "manage-deals") + '">← All ' + (role === "creator" ? "deals" : "deals") + "</a>";
    h += '<header class="ccx-head"><div><p class="ccx-eyebrow">' + esc(d.creator.name) + " × " + esc(d.business.name) + (camp && role === "business" ? ' · <a href="#/workspace/campaigns/' + esc(camp.id) + '">' + esc(camp.name) + "</a>" : "") + "</p><h1>" + esc(d.title) + "</h1></div>" + '<div class="ccx-actions">' + U.pill(st.label, st.key) + U.btn("Message " + d[them].name, "deal-message", { id: d.id }, "small ghost") + "</div></header>";
    if (!d[them].local) h += '<p class="ccx-note">' + esc(d[them].name) + " is not on this device. Their steps can be recorded by you and are marked “recorded by you” in the activity log.</p>";
    else h += '<p class="ccx-note">This record is shared with your ' + (them === "creator" ? "Creator" : "Business") + " Command Center on this device. Switch workspace to act as the other party.</p>";
    h += '<section class="ccx-card ccx-next"><div><h3>Next step</h3><p>' + esc(ns.text) + "</p></div>" + (ns.act ? U.btn(ns.act[0], "deal-" + ns.act[1], { id: d.id }) : "") + "</section>";

    /* money for this deal */
    h += U.strip([
      { label: "Still being negotiated", value: S.fmt(m.potential), note: "Potential, not contracted" },
      { label: "Contracted", value: S.fmt(m.contracted), note: a ? "Version " + a.n + ", accepted by both" : "No accepted version" },
      { label: "Invoiced, unpaid", value: S.fmt(m.open), note: m.overdue ? S.fmt(m.overdue) + " overdue" : "Nothing overdue" },
      { label: "Reported paid", value: S.fmt(m.reported), note: "Awaiting creator confirmation" },
      { label: "Confirmed received", value: S.fmt(m.confirmed), note: "Confirmed by the creator" }
    ]);

    /* agreement */
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Digital Handshake</h2><div class="ccx-actions">' + (st.key !== "cancelled" ? U.btn(a || p ? "Propose changes" : "Send terms", "deal-propose", { id: d.id }, "ghost") : "") + "</div></header>";
    if (p) {
      h += '<div class="ccx-pending"><p><b>Version ' + p.n + "</b> proposed by " + esc(d[p.proposedBy].name) + " on " + U.date(p.proposedOn) + ". " +
        "Creator: " + (p.accepted.creator ? "accepted " + U.date(p.accepted.creator) : "not yet accepted") + ". Business: " + (p.accepted.business ? "accepted " + U.date(p.accepted.business) : "not yet accepted") + ".</p>" +
        (a ? "<p class=\"ccx-muted\">Changes from the accepted version " + a.n + " are marked. Version " + a.n + " stays binding until both accept version " + p.n + ".</p>" : "") +
        termsTable(p.terms, a && a.terms) + '<div class="ccx-actions">' +
        S.SIDES.filter(function (s) { return !p.accepted[s] && S.canAct(d, s, role); }).map(function (s) { return U.btn(s === role ? "Accept version " + p.n : "Record " + d[s].name + "'s acceptance", "deal-accept-side", { id: d.id, side: s }); }).join("") + "</div></div>";
    }
    if (a) h += "<h3>Accepted agreement · version " + a.n + "</h3>" + termsTable(a.terms);
    else if (!p) h += '<p class="ccx-empty">No terms have been sent yet.</p>';
    if (d.versions.length) h += '<details class="ccx-history"><summary>Version history (' + d.versions.length + ")</summary><ol>" + d.versions.map(function (v) {
      return "<li>Version " + v.n + " · " + S.fmt(S.termsTotal(v.terms)) + " · proposed by " + esc(d[v.proposedBy].name) + " " + U.date(v.proposedOn) + " · creator " + (v.accepted.creator ? "accepted " + U.date(v.accepted.creator) : "—") + " · business " + (v.accepted.business ? "accepted " + U.date(v.accepted.business) : "—") + "</li>";
    }).join("") + "</ol></details>";
    h += "</section>";

    h += milestonePanel(d, role);

    /* production */
    var used = S.revisionsUsed(d), allow = a ? a.terms.revisionsIncluded : 0;
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Production and review</h2></header>';
    if (d.shipping.required) h += '<p><b>Product shipment:</b> ' + (d.shipping.receivedOn ? "received " + U.date(d.shipping.receivedOn) : d.shipping.shippedOn ? "shipped " + U.date(d.shipping.shippedOn) + ", not yet confirmed received" : "not shipped" + (d.shipping.shipBy ? ", due to ship by " + U.date(d.shipping.shipBy) : "")) + "</p>";
    if (a) h += '<p><b>Revisions:</b> ' + used + " of " + allow + " included rounds used" + (used > allow ? " · " + (used - allow) + " beyond the agreement" + (a.terms.extraRevisionCents ? " at " + S.fmt(a.terms.extraRevisionCents) + " each" : "") : "") + "</p>";
    h += d.drafts.length ? U.table([{ label: "Draft" }, { label: "Submitted" }, { label: "Reference" }, { label: "Decision" }], d.drafts.map(function (x) {
      return ["Draft " + x.n + (a && a.terms.deadline && x.n === 1 ? (x.submittedOn <= a.terms.deadline ? " " + U.pill("On time") : " " + U.pill("After deadline", "warn")) : ""), U.date(x.submittedOn), esc(x.ref || "—") + (x.note ? '<div class="ccx-muted">' + esc(x.note) + "</div>" : ""),
        x.status === "pending" ? U.pill("Waiting for review", "review") : x.status === "approved" ? U.pill("Approved " + U.date(x.decidedOn), "completed") : U.pill("Changes requested " + U.date(x.decidedOn), "revisions") + (x.feedback ? '<div class="ccx-muted">“' + esc(x.feedback) + "”" + (x.outOfScope ? " · out of scope" : "") + "</div>" : "")];
    })) : '<p class="ccx-empty">No drafts submitted yet.</p>';
    h += "</section>";

    h += feedbackPanel(d, role);
    h += collaborationReviewPanel(d, role);

    /* payments */
    var canInvoice = S.canAct(d, "creator", role) && a;
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Invoices and payments</h2><div class="ccx-actions">' + (canInvoice ? U.btn(role === "creator" ? "Create invoice" : "Record invoice", "deal-invoice", { id: d.id }, "ghost") : "") + "</div></header>" +
      '<p class="ccx-muted">Payments go directly from the business to the creator. Creator Hub records reports and confirmations; it does not move or hold money.</p>';
    h += U.table([{ label: "Invoice" }, { label: "Amount", num: true }, { label: "Due" }, { label: "Status" }, { label: "" }], d.invoices.map(function (i) {
      var s = i.confirmedOn ? U.pill("Received " + U.date(i.confirmedOn), "completed") : i.reportedOn ? U.pill("Reported paid " + U.date(i.reportedOn), "review") : S.daysUntil(i.dueOn) < 0 ? U.pill("Overdue " + U.rel(i.dueOn).replace(" ago", ""), "warn") : U.pill("Due " + U.rel(i.dueOn));
      var acts = [];
      if (!i.confirmedOn && !i.reportedOn && S.canAct(d, "business", role)) acts.push(U.btn(role === "business" ? "Report payment" : "Record payment report", "inv-report", { id: d.id, inv: i.id }, "small ghost"));
      if (!i.confirmedOn && S.canAct(d, "creator", role)) acts.push(U.btn(role === "creator" ? "Confirm receipt" : "Record receipt", "inv-confirm", { id: d.id, inv: i.id }, "small ghost"));
      if (!i.confirmedOn && !i.reportedOn && role === "creator" && chaseStep(i)) acts.push(U.btn("Day-" + chaseStep(i).day + " reminder", "inv-chase", { id: d.id, inv: i.id }, "small ghost"));
      acts.push('<a class="ccx-btn small ghost" href="#/workspace/' + (role === "creator" ? "earnings" : "budget") + "/" + esc(i.id) + '">View invoice</a>');
      return [esc(i.number) + '<div class="ccx-muted">' + esc(i.kind) + " · issued " + U.date(i.issuedOn) + "</div>" + (i.reportedRef ? '<div class="ccx-muted">Reference: ' + esc(i.reportedRef) + "</div>" : ""), S.fmt(i.amountCents), U.date(i.dueOn), s, acts.join(" ")];
    }), a ? "No invoices yet." : "Invoices open once both parties accept the same version.");
    h += "</section>";

    /* rights */
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Usage rights</h2>' + (r && r.start && st.key !== "cancelled" ? '<div class="ccx-actions">' + U.btn("Propose renewal", "deal-renew", { id: d.id }, "ghost") + "</div>" : "") + "</header>";
    h += r ? "<p><b>" + esc(r.label) + "</b>" + (r.start ? " · from " + U.date(r.start) + (r.end ? " to " + U.date(r.end) + " (" + U.rel(r.end) + ")" : "") : "") + (r.exclusivityEnd ? " · exclusivity to " + U.date(r.exclusivityEnd) : "") + '</p><p class="ccx-muted">Creator Hub tracks the agreed licence. It does not detect or stop use outside these terms.</p>' : '<p class="ccx-empty">Rights are defined once both parties accept the same version.</p>';
    h += "</section>";

    /* close / reopen */
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Activity</h2><div class="ccx-actions">' +
      (d.closed ? U.btn("Reopen", "deal-reopen", { id: d.id }, "ghost") : U.btn("Mark in dispute", "deal-dispute", { id: d.id }, "ghost") + U.btn("Cancel collaboration", "deal-cancel", { id: d.id }, "ghost")) + "</div></header>";
    h += '<ol class="ccx-log">' + d.events.slice().reverse().map(function (e) { return "<li><span>" + esc(stamp(e.at)) + "</span> <b>" + esc(d[e.by] ? d[e.by].name : who(e.by)) + "</b> " + esc(e.text) + (e.recorded ? ' <i class="ccx-muted">recorded by you</i>' : "") + "</li>"; }).join("") + "</ol></section>";
    return h;
  }

  /* ---------- actions on the deal ---------- */
  function find(id) { return S.state.deals.filter(function (d) { return d.id === id; })[0]; }
  function persist(msg) { if (!S.save()) U.toast(S.error); else if (msg) U.toast(msg); root.CC.refresh(); }

  function proposeForm(d, role, base, title) {
    var a = S.agreed(d), c = S.current(d);
    var t = base || (c ? c.terms : emptyTerms());
    U.form(title || (c ? "Propose changes" : "Send terms"), c ? "Any change creates a new version. The other party must accept it; the accepted version stays binding until then." : "Version 1 of the Digital Handshake. You accept it by sending it.", termFields(t), "Send version " + (d.versions.length + 1), function (v) {
      var terms = pickTerms(v), err = checkTerms(terms); if (err) return err;
      var side = role, onBehalf = false;
      var res = S.propose(d, terms, side, onBehalf); if (!res.ok) return res.msg;
      persist("Version " + d.versions.length + " sent.");
    });
  }

  function act(name, el, role) {
    var d = find(el.dataset.id); if (!d) return;
    var them = S.other(role), today = S.today();
    if (name === "deal-milestone-add") {
      if (!S.workroomOpen(d,role)) return U.toast("Accept the agreement before scheduling production.");
      return U.form("Add shared milestone","This is a production task, not a change to the agreed delivery deadline.",[
        {key:"title",label:"Milestone name",type:"text",required:true},
        {key:"owner",label:"Assigned owner",type:"select",options:[["creator",d.creator.name],["business",d.business.name]],value:role},
        {key:"due",label:"Due date",type:"date",value:today,required:true},
        {key:"dep",label:"Prerequisite",type:"select",options:[["","None"]].concat(S.milestones(d).map(function(m){return [m.id,m.title];})),value:""},
        {key:"note",label:"Details",type:"textarea"}
      ],"Add milestone",function(v){var err=S.addMilestone(d,role,v);if(err)return err;persist("Milestone added.");});
    }
    if (name === "deal-milestone-complete" || name === "deal-milestone-block" || name === "deal-milestone-start") {
      var mid=el.dataset.milestone, block=name==="deal-milestone-block", start=name==="deal-milestone-start";
      return U.form(block?"Report delay":start?"Start or resume milestone":"Complete milestone",block?"Both desks will see this delay. The contractual deadline does not change.":start?"This records production progress in both desks.":"This records the actual completion time.",block?[{key:"reason",label:"Delay reason",type:"textarea",required:true}]:[],block?"Record delay":start?"Start or resume":"Complete",function(v){
        var err=S.updateMilestone(d,role,mid,block?"block":start?"start":"complete",v.reason);if(err)return err;persist(block?"Delay recorded.":start?"Milestone in progress.":"Milestone completed.");
      });
    }
    if (name === "deal-collab-review") {
      return U.form("Review this collaboration","Your review cannot be edited after submission. Both reviews are shown after both participants submit.",[
        {key:"score",label:"Overall rating",type:"select",options:[["","Choose rating"],["5","5 — Excellent"],["4","4 — Good"],["3","3 — Satisfactory"],["2","2 — Poor"],["1","1 — Very poor"]],value:"",required:true},
        {key:"body",label:"Professional feedback",type:"textarea",required:true}
      ],"Submit review",function(v){var err=S.submitCollaborationReview(d,role,v);if(err)return err;persist("Review saved.");});
    }
    if (name === "deal-note-add") {
      var dn=Number(el.dataset.draft);
      return U.form("Add feedback to draft "+dn,"Identify the video timecode and the specific change.",[
        {key:"at",label:"Timecode (mm:ss)",type:"text",required:true},
        {key:"body",label:"Feedback",type:"textarea",required:true}
      ],"Add comment",function(v){var err=S.addReviewNote(d,role,dn,v.at,v.body);if(err)return err;persist("Feedback added.");});
    }
    if (name === "deal-note-update") {
      var version=Number(el.dataset.draft), nid=el.dataset.note;
      return U.form(role==="creator"?"Mark feedback addressed":"Confirm feedback resolved","This updates the shared review history. It does not approve the final content.",[],role==="creator"?"Mark addressed":"Resolve",function(){
        var err=S.updateReviewNote(d,role,version,nid);if(err)return err;persist("Feedback updated.");
      });
    }
    if (name === "deal-message") { if (root.CCBridge) root.CCBridge.openDealThread(d.id); return; }
    if (name === "deal-propose") return proposeForm(d, role);
    if (name === "deal-renew") {
      var a = S.agreed(d), t = JSON.parse(JSON.stringify(a.terms)); t.usageMonths = (t.usageMonths || 0) + 3;
      return proposeForm(d, role, t, "Propose renewal");
    }
    if (name === "deal-accept" || name === "deal-accept-other" || name === "deal-accept-side") {
      var p = S.pending(d); if (!p) return;
      var side = el.dataset.side || (name === "deal-accept-other" ? them : role);
      if (!S.canAct(d, side, role)) return U.toast("Switch workspace to accept as " + d[side].name + ".");
      return U.form("Accept version " + p.n, (side === role ? "You are accepting" : "You are recording that " + d[side].name + " accepted") + " these terms. Total " + S.fmt(S.termsTotal(p.terms)) + ".", [], "Accept version " + p.n, function () {
        var r = S.accept(d, side, side !== role); if (!r.ok) return r.msg; persist("Version " + p.n + " accepted.");
      });
    }
    if (name === "deal-ship") {
      return U.form("Product shipped", "", [{ key: "date", label: "Ship date", type: "date", value: today, required: true }, { key: "carrier", label: "Carrier and tracking (optional)", type: "text" }], "Save", function (v) {
        d.shipping.shippedOn = v.date; S.log(d, "business", "Shipped the product" + (v.carrier ? " (" + v.carrier + ")" : ""), role !== "business"); persist("Shipment recorded.");
      });
    }
    if (name === "deal-receive") {
      return U.form("Product received", "", [{ key: "date", label: "Date received", type: "date", value: today, required: true }], "Save", function (v) {
        if (!d.shipping.shippedOn) d.shipping.shippedOn = v.date;
        d.shipping.receivedOn = v.date; S.log(d, "creator", "Confirmed the product arrived", role !== "creator"); persist("Receipt recorded.");
      });
    }
    if (name === "deal-draft") {
      if (!S.agreed(d)) return U.toast("Drafts open once both parties accept the same version.");
      var L = S.latestDraft(d); if (L && L.status === "pending") return U.toast("Draft " + L.n + " is still waiting for review.");
      return U.form("Submit draft " + (d.drafts.length + 1), "Creator Hub does not host media yet. Add the file name or the link where the business can view it.", [
        { key: "ref", label: "File name or link", type: "text", required: true }, { key: "date", label: "Submitted on", type: "date", value: today, required: true }, { key: "note", label: "Note to the business", type: "textarea" }], "Submit draft", function (v) {
        d.drafts.push({ n: d.drafts.length + 1, ref: v.ref, note: v.note, submittedOn: v.date, status: "pending", decidedOn: "", feedback: "", outOfScope: false });
        S.log(d, "creator", "Submitted draft " + d.drafts.length, role !== "creator"); persist("Draft submitted.");
      });
    }
    if (name === "deal-review") {
      var D = S.latestDraft(d); if (!D || D.status !== "pending") return;
      var ag = S.agreed(d), used = S.revisionsUsed(d), allow = ag.terms.revisionsIncluded, over = used >= allow;
      return U.form("Review draft " + D.n, "Reference: " + D.ref + (D.note ? ". Note: " + D.note : "") + ". " + used + " of " + allow + " included revision rounds used.", [
        { key: "decision", label: "Decision", type: "select", options: [["approve", "Approve as final"], ["changes", "Request revisions"]], value: "approve" },
        { key: "feedback", label: "Feedback (needed for revisions)", type: "textarea" },
        { key: "outOfScope", label: over ? "I understand this round is beyond the " + allow + " included and is an out-of-scope change" + (ag.terms.extraRevisionCents ? " billed at " + S.fmt(ag.terms.extraRevisionCents) : "") : "This request asks for something outside the brief", type: "checkbox", value: false }
      ], "Save decision", function (v) {
        if (v.decision === "changes") {
          if (!v.feedback) return "Write the changes you need so the creator can act on them.";
          if (over && !v.outOfScope) return "The included revisions are used up. Tick the box to record this as an out-of-scope change, or propose new terms first.";
          D.status = "changes"; D.feedback = v.feedback; D.outOfScope = v.outOfScope || over; D.decidedOn = S.today();
          S.log(d, "business", "Requested revisions on draft " + D.n + (D.outOfScope ? " (out of scope)" : ""), role !== "business");
        } else { var problem = S.approvalProblem(d); if (problem) return problem; D.status = "approved"; D.decidedOn = S.today(); S.log(d, "business", "Approved draft " + D.n + " as final", role !== "business"); }
        persist("Decision saved.");
      });
    }
    if (name === "deal-invoice") {
      var ag2 = S.agreed(d); if (!ag2) return U.toast("Invoices open once both parties accept the same version.");
      var pf = profile(), mm = S.money(d), hasDeposit = ag2.terms.depositCents && !d.invoices.some(function (i) { return i.kind === "Deposit"; });
      var depositFirst = hasDeposit && !S.approvedOn(d);
      /* Usage rights are billed on their own line, as creator invoicing guides recommend. */
      var usageLeft = Math.max(0, Math.min(ag2.terms.usageFeeCents, mm.notInvoiced));
      var prodAmt = depositFirst ? ag2.terms.depositCents : Math.max(0, mm.notInvoiced - usageLeft);
      return U.form(role === "creator" ? "Create invoice" : "Record invoice received", "Contracted " + S.fmt(mm.contracted) + ", already invoiced " + S.fmt(mm.invoiced) + ". Amounts are before tax.", [
        { key: "number", label: "Invoice number", type: "text", value: root.Market ? root.Market.nextInvoiceNumber(d.creator.name) : "INV-" + String(S.state.deals.reduce(function (t, x) { return t + x.invoices.length; }, 0) + 1).padStart(4, "0"), required: true, half: true, help: "Unique to this creator. Each number can be used once." },
        { key: "kind", label: "Type", type: "select", options: ["Deposit", "Final payment", "Extra revisions", "Licensing renewal", "Other"], value: depositFirst ? "Deposit" : "Final payment", half: true },
        { key: "billTo", label: "Bill to (brand's legal name and billing address)", type: "textarea", value: d.billTo || d.business.name },
        { key: "poRef", label: "PO or campaign reference", type: "text", value: d.poRef || "", half: true, help: "Many finance teams cannot pay without it." },
        { key: "delivered", label: "Delivered on", type: "date", value: S.latestDraft(d) ? S.latestDraft(d).submittedOn : "", half: true },
        { key: "lineProd", label: depositFirst ? "Deposit for production ($)" : "Content production ($)", type: "money", value: prodAmt, half: true, help: ag2.terms.deliverables },
        { key: "lineUsage", label: "Usage rights licence ($)", type: "money", value: depositFirst ? 0 : usageLeft, half: true, help: ag2.terms.usageMonths ? ag2.terms.usageMonths + " months" + (ag2.terms.channels ? ", " + ag2.terms.channels : "") : "No licence in the agreement" },
        { key: "taxRate", label: "Tax rate (%)", type: "text", value: pf.taxRate || "0", half: true, help: "Leave 0 if you do not charge sales tax or VAT." },
        { key: "issued", label: "Issued on", type: "date", value: today, required: true, half: true },
        { key: "due", label: "Due on", type: "date", value: S.addDays(today, ag2.terms.paymentDueDays || pf.netDays || 30), required: true, half: true, help: "Net " + (ag2.terms.paymentDueDays || 30) + " under the agreement." }
      ], "Save invoice", function (v) {
        var amount = v.lineProd + v.lineUsage;
        if (amount <= 0) return "Enter an amount above $0.";
        var num = String(v.number || "").trim();
        if (S.state.deals.some(function (x) { return x.creator.name === d.creator.name && x.invoices.some(function (j) { return j.number.toLowerCase() === num.toLowerCase(); }); })) return "Invoice " + num + " already exists for " + d.creator.name + ". Each invoice needs its own number.";
        if (!/^\d+(\.\d{1,2})?$/.test(String(v.taxRate || "0"))) return "Tax rate: enter a number like 0, 8 or 8.25.";
        if (v.kind !== "Extra revisions" && v.kind !== "Licensing renewal" && v.kind !== "Other" && amount > mm.notInvoiced) return "That is more than the " + S.fmt(mm.notInvoiced) + " not yet invoiced under the accepted agreement.";
        if (v.due < v.issued) return "The due date is before the issue date.";
        var lines = [];
        if (v.lineProd) lines.push({ label: (v.kind === "Deposit" ? "Deposit: " : "") + (ag2.terms.deliverables || "Content production"), amountCents: v.lineProd });
        if (v.lineUsage) lines.push({ label: "Usage rights: " + [ag2.terms.usagePaid ? "paid ads" : "", ag2.terms.whitelisting ? "whitelisting" : "", ag2.terms.usageOrganic ? "organic" : ""].filter(Boolean).join(", ") + (ag2.terms.usageMonths ? ", " + ag2.terms.usageMonths + " months" : ""), amountCents: v.lineUsage });
        var taxBp = Math.round(parseFloat(v.taxRate || "0") * 100);
        d.billTo = v.billTo; d.poRef = v.poRef;
        d.invoices.push({ id: S.uid("inv"), number: v.number, kind: v.kind, amountCents: amount, taxBp: taxBp, taxCents: Math.round(amount * taxBp / 10000), lines: lines, billTo: v.billTo, poRef: v.poRef, deliveredOn: v.delivered, issuedOn: v.issued, dueOn: v.due, reportedOn: "", reportedRef: "", confirmedOn: "", chase: [] });
        S.log(d, "creator", "Issued " + v.number + " for " + S.fmt(amount) + (taxBp ? " plus tax" : "") + ", due " + U.date(v.due), role !== "creator"); persist("Invoice saved.");
      });
    }
    var inv = d.invoices.filter(function (i) { return i.id === el.dataset.inv; })[0];
    if (name === "deal-report" || name === "deal-confirm") {
      inv = d.invoices.filter(function (i) { return name === "deal-report" ? !i.reportedOn && !i.confirmedOn : i.reportedOn && !i.confirmedOn; })[0] || d.invoices.filter(function (i) { return !i.confirmedOn; })[0];
      if (!inv) return; name = name === "deal-report" ? "inv-report" : "inv-confirm";
    }
    if (name === "inv-report" && inv) {
      return U.form("Report payment for " + inv.number, "Record that the business paid " + S.fmt(inv.amountCents) + " directly. The creator confirms receipt separately.", [
        { key: "date", label: "Paid on", type: "date", value: today, required: true }, { key: "ref", label: "Payment reference", type: "text", help: "Bank reference or transfer ID, so the creator can match it." }], "Report payment", function (v) {
        inv.reportedOn = v.date; inv.reportedRef = v.ref; S.log(d, "business", "Reported paying " + inv.number + " (" + S.fmt(inv.amountCents) + ")", role !== "business"); persist("Payment report saved. Waiting for creator confirmation.");
      });
    }
    if (name === "inv-confirm" && inv) {
      return U.form("Confirm receipt of " + inv.number, "Only confirm once " + S.fmt(inv.amountCents) + " is in the creator's account.", [{ key: "date", label: "Received on", type: "date", value: today, required: true }], "Confirm receipt", function (v) {
        inv.confirmedOn = v.date; S.log(d, "creator", "Confirmed receiving " + inv.number + " (" + S.fmt(inv.amountCents) + ")", role !== "creator"); persist("Receipt confirmed.");
      });
    }
    if (name === "inv-chase" && inv) {
      var step = chaseStep(inv); if (!step) return U.toast("No reminder is due for this invoice yet.");
      var text = chaseText(d, inv, step);
      return U.form("Payment reminder · day " + step.day, step.why + " Copy it into Messages or email. Creator Hub does not send it for you.", [{ key: "t", label: "Reminder text", type: "textarea", value: text }], "Copy and mark as sent", function (v) {
        U.copy(v.t);
        inv.chase = inv.chase || []; inv.chase.push({ day: step.day, on: S.today() });
        S.log(d, "creator", "Sent the day-" + step.day + " payment reminder for " + inv.number);
        persist("Copied. Day-" + step.day + " reminder recorded.");
      });
    }
    if (name === "deal-cancel" || name === "deal-dispute") {
      return U.form(name === "deal-cancel" ? "Cancel collaboration" : "Mark in dispute", name === "deal-cancel" ? "Cancelling removes contracted amounts from your totals. Invoices and history stay on the record." : "Disputes pause the record. Keep evidence in the activity log.", [{ key: "reason", label: "Reason", type: "textarea", required: true }], name === "deal-cancel" ? "Cancel collaboration" : "Mark in dispute", function (v) {
        d.closed = name === "deal-cancel" ? "cancelled" : "disputed"; d.closedReason = v.reason; S.log(d, role, (name === "deal-cancel" ? "Cancelled: " : "Opened a dispute: ") + v.reason); persist("Saved.");
      });
    }
    if (name === "deal-reopen") { d.closed = ""; d.closedReason = ""; S.log(d, role, "Reopened the collaboration"); persist("Reopened."); }
  }

  /* New collaboration from either side. */
  function newDealForm(role, prefill) {
    prefill = prefill || {};
    var st = S.state, fields = [];
    if (role === "creator") {
      fields.push({ key: "businessName", label: "Brand or business", type: "text", value: prefill.businessName || "", required: true, half: true });
      fields.push({ key: "origin", label: "How it started", type: "select", options: [["application", "I applied"], ["invitation", "They invited me"], ["direct", "Direct or repeat client"]], value: prefill.origin || "application", half: true });
    } else {
      var names = [["local", st.people.creator + " (your creator workspace on this device)"]].concat(st.business.roster.map(function (r) { return [r.id, r.name]; })).concat([["new", "Someone not in the roster…"]]);
      fields.push({ key: "creatorPick", label: "Creator", type: "select", options: names, value: prefill.rosterId || "local", half: true });
      fields.push({ key: "creatorNew", label: "Creator name (if not in the roster)", type: "text", value: prefill.creatorNew || "", half: true });
      fields.push({ key: "campaignId", label: "Campaign", type: "select", options: [["", "No campaign"]].concat(st.business.campaigns.map(function (c) { return [c.id, c.name]; })), value: prefill.campaignId || "", half: true });
      fields.push({ key: "origin", label: "How it started", type: "select", options: [["invitation", "We invited them"], ["application", "They applied"], ["direct", "Direct or rehire"]], value: prefill.origin || "invitation", half: true });
    }
    fields.push({ key: "title", label: "Collaboration title", type: "text", value: prefill.title || "", required: true });
    fields.push({ key: "shippingRequired", label: "A physical product must be shipped to the creator", type: "checkbox", value: false });
    fields.push({ key: "shipBy", label: "Ship by", type: "date", half: true });
    fields = fields.concat(termFields(Object.assign(emptyTerms(), prefill.terms || {})));
    U.form(role === "creator" ? "New deal" : "New offer", "This creates one collaboration record that both parties work from. Sending it records your acceptance of version 1.", fields, "Create and send version 1", function (v) {
      var terms = pickTerms(v), err = checkTerms(terms); if (err) return err;
      var o = { title: v.title, origin: v.origin, shippingRequired: v.shippingRequired, shipBy: v.shipBy };
      if (role === "creator") { o.creatorName = st.people.creator; o.creatorLocal = true; o.businessName = v.businessName; o.businessLocal = !!prefill.businessLocal || v.businessName.trim().toLowerCase() === st.people.business.toLowerCase(); o.campaignId = prefill.campaignId || ""; }
      else {
        o.businessName = st.people.business; o.businessLocal = true; o.campaignId = v.campaignId;
        if (v.creatorPick === "local") { o.creatorName = st.people.creator; o.creatorLocal = true; }
        else if (v.creatorPick === "new") { if (!v.creatorNew) return "Enter the creator's name."; o.creatorName = v.creatorNew; }
        else { var rr = st.business.roster.filter(function (r) { return r.id === v.creatorPick; })[0]; o.creatorName = rr ? rr.name : "Creator"; }
      }
      if (o.shippingRequired && !o.shipBy) return "Enter the date the product will ship by.";
      var d = S.newDeal(o); if (prefill.link) Object.assign(d, prefill.link); S.propose(d, terms, role, false);
      st.deals.unshift(d);
      if (!S.save()) U.toast(S.error); else U.toast("Version 1 sent.");
      location.hash = dealHref(role, d.id);
    });
  }

  root.CCDeals = { profile: profile, gross: gross, chaseStep: chaseStep, invoiceDoc: invoiceDoc, invoicePdf: invoicePdf, invoiceText: invoiceText, findInvoice: findInvoice, detail: detail, act: act, newDealForm: newDealForm, dealHref: dealHref, emptyTerms: emptyTerms, nextStep: nextStep, find: find };
})(window);
