/* Creator Hub Command Center: the Creator and Business modules.
   Each module is organised around the questions creators and businesses raised in the research
   (case study sections 4, 5, 11 and 12). Every figure is computed from records saved here;
   nothing is estimated or invented, and too-small samples say so instead of showing a percentage. */
(function (root) {
  "use strict";
  var S = root.CCStore, U = root.CCUI, D = root.CCDeals, esc = U.esc;
  var mount = null, role = "creator", key = "overview", sub = "", filters = {};
  var MIN_SAMPLE = 3;

  /* ---------- shared helpers ---------- */
  function st() { return S.state; }
  function deals() { return S.dealsFor(role); }
  function them(d) { return d[S.other(role)].name; }
  function within(iso, days) { var n = S.daysUntil(iso); return n !== null && n <= days; }
  function filt(name, def) { return filters[role + ":" + key + ":" + name] || def; }
  function head(title, question, actions) {
    return '<header class="ccx-head"><div><p class="ccx-eyebrow">' + (role === "creator" ? "Creator" : "Business") + " Command Center</p><h1>" + esc(title) + "</h1>" + (question ? '<p class="ccx-sub">' + esc(question) + "</p>" : "") + "</div>" + (actions ? '<div class="ccx-actions">' + actions + "</div>" : "") + "</header>";
  }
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
    for (var k = n - 1; k >= 0; k--) { var x = new Date(d.getFullYear(), d.getMonth() - k, 1); out.push(x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0")); }
    return out;
  }
  function monthName(ym, short) { return new Date(ym + "-15T12:00:00").toLocaleDateString("en-US", short ? { month: "short" } : { month: "long", year: "numeric" }); }
  function dealLink(d, text) { return '<a href="' + D.dealHref(role, d.id) + '">' + esc(text || d.title) + "</a>"; }
  function crudRemove(list, id) { var i = list.findIndex(function (x) { return x.id === id; }); if (i > -1) list.splice(i, 1); }
  function saveAndRender(msg) { if (!S.save()) U.toast(S.error); else if (msg) U.toast(msg); render(); }

  /* ---------- the storage / sample banner ---------- */
  function banner() {
    var hasSample = st().deals.some(function (d) { return d.sample; }) || ["brands", "services", "content", "templates"].some(function (k) { return st().creator[k].some(function (x) { return x.sample; }); }) || ["campaigns", "roster", "assets", "performance"].some(function (k) { return st().business[k].some(function (x) { return x.sample; }); });
    var empty = st().deals.length < 5 && st().creator.brands.length < 5 && st().business.campaigns.length < 3;
    var h = '<div class="ccx-banner">' + (S.error ? "<b>" + esc(S.error) + "</b> " : "") + "Saved in this browser only. Creator Hub has no server yet, so records are not shared with other people or devices.";
    if (hasSample) h += " Sample records are loaded and marked in lists. " + U.btn("Remove sample records", "sample-clear", {}, "small ghost");
    else if (empty) h += " " + U.btn("Load sample records", "sample-load", {}, "small ghost");
    return h + "</div>";
  }
  function tag(x) { return x && x.sample ? ' <span class="ccx-sample">sample</span>' : ""; }

  /* =====================================================================
     CREATOR
     ===================================================================== */
  function creatorOverview() {
    var list = deals(), t = moneyTotals(list), c = st().creator, inv = allInvoices(list);
    var activeDeals = list.filter(S.isActive);
    var dueSoon = [];
    activeDeals.forEach(function (d) { var a = S.agreed(d); if (a && a.terms.deadline && within(a.terms.deadline, 7)) dueSoon.push({ text: d.title + " · final delivery", meta: U.rel(a.terms.deadline), href: D.dealHref(role, d.id), at: a.terms.deadline }); });
    c.content.forEach(function (x) { if (x.stage !== "posted" && x.due && within(x.due, 7)) dueSoon.push({ text: x.title + " · " + stageName(x.stage), meta: U.rel(x.due), href: "#/workspace/content", at: x.due }); });
    dueSoon.sort(function (a, b) { return a.at < b.at ? -1 : 1; });
    var load = c.content.filter(function (x) { return x.stage !== "posted" && x.due && within(x.due, 7) && S.daysUntil(x.due) >= 0; }).length + activeDeals.filter(function (d) { var a = S.agreed(d); return a && within(a.terms.deadline, 7) && S.daysUntil(a.terms.deadline) >= 0; }).length;

    var h = head("Overview", "What needs you today, who owes you money and what is coming up.", U.btn("New deal", "new-deal"));
    h += U.strip([
      { label: "Potential", value: S.fmt(t.potential + sum(c.brands.filter(function (b) { return b.stage !== "Won" && b.stage !== "Lost"; }), "potentialCents")), note: "Leads and open negotiations" },
      { label: "Contracted, not invoiced", value: S.fmt(t.notInvoiced), note: "Accepted agreements" },
      { label: "Invoiced, unpaid", value: S.fmt(t.open), note: t.overdue ? S.fmt(t.overdue) + " overdue" : "Nothing overdue" },
      { label: "Reported paid", value: S.fmt(t.reported), note: "Confirm when it arrives" },
      { label: "Received this month", value: S.fmt(sum(inv.filter(function (x) { return monthKey(x.i.confirmedOn) === monthKey(S.today()); }).map(function (x) { return x.i; }), "amountCents")), note: "Confirmed by you" }
    ]);
    h += '<div class="ccx-grid">';
    h += U.queue({ title: "Who owes me money?", question: "Overdue invoices and payments the business says it sent.", empty: "No overdue invoices or unconfirmed payments.", items:
      inv.filter(function (x) { return !x.i.confirmedOn && (x.i.reportedOn || S.daysUntil(x.i.dueOn) < 0); }).map(function (x) {
        return { text: x.d.business.name + " · " + x.i.number + " · " + S.fmt(x.i.amountCents), meta: x.i.reportedOn ? "reported paid, confirm receipt" : "due " + U.rel(x.i.dueOn), href: D.dealHref(role, x.d.id) };
      }) });
    h += U.queue({ title: "What must I deliver?", question: "Deliveries and content due in the next 7 days, and anything late.", empty: "Nothing due in the next 7 days.", items: dueSoon });
    h += U.queue({ title: "Revision requests", question: "Drafts a brand sent back with changes.", empty: "No open revision requests.", items:
      list.filter(function (d) { return S.status(d).key === "revisions"; }).map(function (d) { var L = S.latestDraft(d); return { text: d.title + " · " + d.business.name, meta: "draft " + L.n + (L.outOfScope ? ", out of scope" : ""), href: D.dealHref(role, d.id) }; }) });
    h += U.queue({ title: "Offers waiting for me", question: "Invitations and new terms that need your answer.", empty: "No offers waiting for your answer.", items:
      list.filter(function (d) { var p = S.pending(d); return p && !p.accepted.creator && !d.closed; }).map(function (d) { var p = S.pending(d); return { text: d.business.name + " · " + d.title, meta: "version " + p.n + " · " + S.fmt(S.termsTotal(p.terms)), href: D.dealHref(role, d.id) }; }) });
    h += U.queue({ title: "Brand follow-ups", question: "Which brands should I contact again?", empty: "No follow-ups due.", items:
      c.brands.filter(function (b) { return b.followUp && within(b.followUp, 0) && b.stage !== "Won" && b.stage !== "Lost"; }).map(function (b) { return { text: b.name + " · " + b.stage, meta: "follow-up " + U.rel(b.followUp), href: "#/workspace/relationships" }; }) });
    h += U.queue({ title: "Rights expiring", question: "Licences ending in the next 30 days: a chance to negotiate renewal fees.", empty: "No licences end in the next 30 days.", items:
      list.map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.r.end && x.r.daysLeft >= 0 && x.r.daysLeft <= 30; }).map(function (x) { return { text: x.d.business.name + " · " + x.d.title, meta: "ends " + U.rel(x.r.end), href: D.dealHref(role, x.d.id) }; }) });
    h += "</div>";
    h += '<section class="ccx-card ccx-cap"><h3>Production capacity</h3><p>' + load + " deliveries due in the next 7 days against your capacity of " + c.capacityPerWeek + " per week. " + (load > c.capacityPerWeek ? "<b>You are over capacity this week.</b> Consider moving a deadline before accepting new work." : "You have room for " + (c.capacityPerWeek - load) + " more.") + ' <a href="#/workspace/services">Change capacity</a></p></section>';
    return h;
  }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function sum(arr, k) { return arr.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); }

  /* ---------- Content Planner ---------- */
  var STAGES = [["idea", "Idea"], ["script", "Scripting"], ["film", "Filming"], ["edit", "Editing"], ["ready", "Ready to post"], ["posted", "Posted"]];
  function stageName(k) { var s = STAGES.filter(function (x) { return x[0] === k; })[0]; return s ? s[1] : k; }
  function contentPlanner() {
    var c = st().creator, f = filt("kind", "all");
    var items = c.content.filter(function (x) { return f === "all" || x.kind === f; });
    var h = head("Content Planner", "What content must I deliver today? Sponsored and organic work in one production pipeline.", U.btn("Add content", "content-add") + U.btn("Add template", "tpl-add", {}, "ghost"));
    h += U.filterBar("kind", [["all", "All"], ["sponsored", "Sponsored"], ["organic", "Organic"]], f);
    var agenda = items.filter(function (x) { return x.stage !== "posted" && x.due && within(x.due, 14); }).sort(function (a, b) { return a.due < b.due ? -1 : 1; });
    h += '<section class="ccx-card"><h3>Next 14 days</h3>' + (agenda.length ? '<ul class="ccx-agenda">' + agenda.map(function (x) { return "<li><span class=\"ccx-date" + (S.daysUntil(x.due) < 0 ? " late" : "") + '">' + esc(U.date(x.due)) + "</span> " + esc(x.title) + " · " + esc(stageName(x.stage)) + (x.kind === "sponsored" ? " " + U.pill("Sponsored") : "") + "</li>"; }).join("") + "</ul>" : '<p class="ccx-empty">Nothing scheduled in the next 14 days.</p>') + "</section>";
    h += '<div class="ccx-board">' + STAGES.map(function (sg) {
      var col = items.filter(function (x) { return x.stage === sg[0]; });
      return '<section class="ccx-col"><h3>' + esc(sg[1]) + ' <span class="ccx-count">' + col.length + "</span></h3>" + (col.length ? col.map(function (x) {
        var d = x.dealId ? D.find(x.dealId) : null, i = STAGES.findIndex(function (s) { return s[0] === x.stage; });
        return '<article class="ccx-item"><b>' + esc(x.title) + "</b>" + tag(x) + '<div class="ccx-muted">' + esc([x.kind === "sponsored" ? "Sponsored" : "Organic", x.platform, x.stage === "posted" ? (x.postedOn ? "posted " + U.date(x.postedOn) : "") : x.due ? "due " + U.date(x.due) : ""].filter(Boolean).join(" · ")) + "</div>" + (d ? '<div class="ccx-muted">Deal: ' + dealLink(d) + "</div>" : "") +
          '<div class="ccx-item-acts">' + (i < STAGES.length - 1 ? U.btn("Move to " + STAGES[i + 1][1], "content-next", { id: x.id }, "small ghost") : "") + U.btn("Edit", "content-edit", { id: x.id }, "small ghost") + "</div></article>";
      }).join("") : '<p class="ccx-empty">' + (sg[0] === "idea" ? "Your idea bank is empty." : "Nothing here.") + "</p>") + "</section>";
    }).join("") + "</div>";
    h += '<section class="ccx-card"><h3>Script and caption templates</h3>' + (c.templates.length ? '<div class="ccx-tpls">' + c.templates.map(function (t) { return '<article class="ccx-item"><b>' + esc(t.name) + "</b>" + tag(t) + " " + U.pill(t.kind) + '<pre class="ccx-pre">' + esc(t.body) + '</pre><div class="ccx-item-acts">' + U.btn("Copy", "tpl-copy", { id: t.id }, "small ghost") + U.btn("Edit", "tpl-edit", { id: t.id }, "small ghost") + U.btn("Remove", "tpl-remove", { id: t.id }, "small ghost") + "</div></article>"; }).join("") + "</div>" : '<p class="ccx-empty">No templates yet. Save the hooks and caption structures you reuse.</p>') + "</section>";
    return h;
  }
  function contentForm(x) {
    var c = st().creator, isNew = !x; x = x || { title: "", kind: "organic", platform: "", stage: "idea", due: "", postedOn: "", dealId: "", notes: "" };
    var dl = [["", "Not linked to a deal"]].concat(deals().filter(function (d) { return S.agreed(d) && !d.closed; }).map(function (d) { return [d.id, d.business.name + " · " + d.title]; }));
    U.form(isNew ? "Add content" : "Edit content", "", [
      { key: "title", label: "Title or idea", type: "text", value: x.title, required: true },
      { key: "kind", label: "Type", type: "select", options: [["organic", "Organic"], ["sponsored", "Sponsored"]], value: x.kind, half: true },
      { key: "stage", label: "Stage", type: "select", options: STAGES, value: x.stage, half: true },
      { key: "platform", label: "Platform", type: "text", value: x.platform, half: true },
      { key: "due", label: "Due date", type: "date", value: x.due, half: true },
      { key: "postedOn", label: "Posted on", type: "date", value: x.postedOn, half: true },
      { key: "dealId", label: "Linked deal", type: "select", options: dl, value: x.dealId },
      { key: "notes", label: "Notes", type: "textarea", value: x.notes }
    ], "Save", function (v) {
      if (v.kind === "sponsored" && !v.dealId && dl.length > 1) return "Link sponsored content to its deal so deadlines stay connected.";
      if (isNew) c.content.unshift(Object.assign({ id: S.uid("ct") }, v)); else { if (x.sample && !confirmEditSample(x)) return; Object.assign(x, v); }
      saveAndRender("Saved.");
    });
    if (!isNew) addRemove(function () { crudRemove(c.content, x.id); saveAndRender("Removed."); });
  }
  function confirmEditSample() { return true; }
  /* Adds a Remove control to the open dialog for existing records. */
  function addRemove(fn) {
    var acts = document.querySelector(".ccx-dlg-actions"); if (!acts) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "ccx-btn ghost ccx-left"; b.textContent = "Remove";
    b.addEventListener("click", function () { U.closeModal(); fn(); });
    acts.insertBefore(b, acts.firstChild);
  }
  function tplForm(t) {
    var c = st().creator, isNew = !t; t = t || { kind: "Script", name: "", body: "" };
    U.form(isNew ? "Add template" : "Edit template", "", [
      { key: "kind", label: "Type", type: "select", options: ["Script", "Caption"], value: t.kind, half: true },
      { key: "name", label: "Name", type: "text", value: t.name, required: true, half: true },
      { key: "body", label: "Template", type: "textarea", value: t.body, required: true }
    ], "Save", function (v) { if (isNew) c.templates.unshift(Object.assign({ id: S.uid("tp") }, v)); else Object.assign(t, v); saveAndRender("Saved."); });
  }

  /* ---------- My Deals / Manage Deals list ---------- */
  var GROUPS = [["open", "Needs a decision", ["proposal", "draft"]], ["active", "In production", ["production", "review", "revisions"]], ["payment", "Payment open", ["payment"]], ["done", "Completed", ["completed"]], ["closed", "Cancelled or disputed", ["cancelled", "disputed"]]];
  function dealList() {
    var f = filt("group", "all"), q = (filters[role + ":q"] || "").toLowerCase();
    var list = deals().filter(function (d) {
      var k = S.status(d).key, g = GROUPS.filter(function (x) { return x[2].indexOf(k) > -1; })[0];
      return (f === "all" || (g && g[0] === f)) && (!q || (d.title + " " + them(d)).toLowerCase().indexOf(q) > -1);
    });
    var creator = role === "creator";
    var h = head(creator ? "My Deals" : "Manage Deals", creator ? "Applications, invitations, negotiations and active work in one place, each with one shared record." : "Every negotiation, Digital Handshake, milestone and payment obligation, from offer to repeat hire.", U.btn(creator ? "New deal" : "New offer", "new-deal"));
    h += '<div class="ccx-toolbar">' + U.filterBar("group", [["all", "All"]].concat(GROUPS.map(function (g) { return [g[0], g[1]]; })), f) + '<input class="ccx-search" type="search" placeholder="Search by title or ' + (creator ? "brand" : "creator") + '" aria-label="Search deals" value="' + esc(filters[role + ":q"] || "") + '" data-search="q"></div>';
    h += U.table([{ label: creator ? "Deal and brand" : "Deal and creator" }, { label: "Stage" }, { label: "Next step" }, { label: "Contracted", num: true }, { label: "Delivery" }], list.map(function (d) {
      var s = S.status(d), m = S.money(d), a = S.agreed(d), p = S.pending(d), ns = D.nextStep(d, role);
      return [dealLink(d) + tag(d) + '<div class="ccx-muted">' + esc(them(d)) + "</div>", U.pill(s.label, s.key), esc(ns.text), a ? S.fmt(m.contracted) : '<span class="ccx-muted">' + (p ? S.fmt(S.termsTotal(p.terms)) + " proposed" : "—") + "</span>", a && a.terms.deadline ? esc(U.date(a.terms.deadline)) : "—"];
    }), deals().length ? "No deals match this filter." : creator ? "No deals yet. Add one when you apply or a brand invites you." : "No deals yet. Send an offer to a creator to start one.");
    return h;
  }

  /* ---------- Brand Relationships ---------- */
  var BSTAGES = ["To pitch", "Pitched", "Replied", "Negotiating", "Won", "Lost"];
  function relationships() {
    var c = st().creator, f = filt("stage", "all"), list = deals();
    var brands = c.brands.filter(function (b) { return f === "all" || (f === "preferred" ? b.preferred : b.stage === f); }).slice().sort(function (a, b) { return (a.followUp || "9999") < (b.followUp || "9999") ? -1 : 1; });
    /* Brands seen only in deals also count as relationships. */
    var known = c.brands.map(function (b) { return b.name.toLowerCase(); });
    var dealOnly = {}; list.forEach(function (d) { var n = d.business.name; if (known.indexOf(n.toLowerCase()) < 0) dealOnly[n] = true; });
    function history(name) {
      var ds = list.filter(function (d) { return d.business.name.toLowerCase() === name.toLowerCase() && S.agreed(d) && d.closed !== "cancelled"; });
      return { count: ds.length, rates: ds.map(function (d) { return S.fmt(S.money(d).contracted); }), done: ds.filter(function (d) { return S.status(d).key === "completed"; }).length };
    }
    var h = head("Brand Relationships", "Which brands can I trust, and how do I turn past clients into repeat customers?", U.btn("Add brand", "brand-add"));
    h += U.filterBar("stage", [["all", "All"], ["preferred", "Preferred"]].concat(BSTAGES.map(function (s) { return [s, s]; })), f);
    h += U.table([{ label: "Brand" }, { label: "Stage" }, { label: "Potential", num: true }, { label: "Follow-up" }, { label: "Past deals and rates" }, { label: "" }], brands.map(function (b) {
      var hi = history(b.name), last = (b.outreach || [])[0];
      return ["<b>" + esc(b.name) + "</b>" + tag(b) + (b.preferred ? " " + U.pill("Preferred") : "") + (hi.count >= 2 || hi.done >= 1 ? " " + U.pill(hi.count >= 2 ? "Repeat client" : "Repeat opportunity", "completed") : "") + (b.contact ? '<div class="ccx-muted">' + esc(b.contact) + "</div>" : "") + (last ? '<div class="ccx-muted">Last outreach ' + esc(U.date(last.date)) + ": " + esc(last.note) + "</div>" : ""),
        esc(b.stage), b.potentialCents ? S.fmt(b.potentialCents) : "—", b.followUp ? '<span class="' + (S.daysUntil(b.followUp) <= 0 ? "ccx-due" : "") + '">' + esc(U.date(b.followUp)) + "</span>" : "—",
        hi.count ? esc(hi.count + " agreed · " + hi.rates.join(", ")) : '<span class="ccx-muted">None yet</span>',
        U.btn("Log outreach", "brand-log", { id: b.id }, "small ghost") + U.btn("Edit", "brand-edit", { id: b.id }, "small ghost") + U.btn("Start deal", "brand-deal", { id: b.id }, "small ghost")];
    }), c.brands.length ? "No brands match this filter." : "No brands yet. Track pitches and follow-ups here; potential fees stay separate from earned income.");
    var extra = Object.keys(dealOnly);
    if (extra.length) h += '<p class="ccx-muted">Also in your deals but not tracked here: ' + extra.map(esc).join(", ") + ".</p>";
    return h;
  }
  function brandForm(b) {
    var c = st().creator, isNew = !b; b = b || { name: "", contact: "", stage: "To pitch", potentialCents: 0, followUp: "", preferred: false, notes: "", outreach: [] };
    U.form(isNew ? "Add brand" : "Edit brand", "Potential value is an estimate for planning. It is never counted as earned or contracted income.", [
      { key: "name", label: "Brand", type: "text", value: b.name, required: true, half: true },
      { key: "contact", label: "Contact person or channel", type: "text", value: b.contact, half: true },
      { key: "stage", label: "Stage", type: "select", options: BSTAGES, value: b.stage, half: true },
      { key: "potentialCents", label: "Potential deal value ($)", type: "money", value: b.potentialCents, half: true },
      { key: "followUp", label: "Follow up on", type: "date", value: b.followUp, half: true },
      { key: "preferred", label: "Preferred brand", type: "checkbox", value: b.preferred },
      { key: "notes", label: "Notes", type: "textarea", value: b.notes }
    ], "Save", function (v) { if (isNew) c.brands.unshift(Object.assign({ id: S.uid("br"), outreach: [] }, v)); else Object.assign(b, v); saveAndRender("Saved."); });
    if (!isNew) addRemove(function () { crudRemove(c.brands, b.id); saveAndRender("Removed."); });
  }

  /* ---------- Earnings and Invoices ---------- */
  function earnings() {
    var list = deals(), t = moneyTotals(list), inv = allInvoices(list), f = filt("inv", "all");
    var rows = inv.filter(function (x) {
      var i = x.i; if (f === "open") return !i.reportedOn && !i.confirmedOn; if (f === "overdue") return !i.reportedOn && !i.confirmedOn && S.daysUntil(i.dueOn) < 0;
      if (f === "reported") return i.reportedOn && !i.confirmedOn; if (f === "received") return !!i.confirmedOn; return true;
    }).sort(function (a, b) { return a.i.dueOn < b.i.dueOn ? 1 : -1; });
    var months = lastMonths(6).map(function (m) { return { label: monthName(m), short: monthName(m, true), value: inv.filter(function (x) { return monthKey(x.i.confirmedOn) === m; }).reduce(function (s, x) { return s + x.i.amountCents; }, 0) }; });
    var h = head("Earnings and Invoices", "Who owes me money? Expected, contracted and received income are kept apart.", U.btn("Export CSV", "inv-export", {}, "ghost"));
    h += U.strip([
      { label: "Potential", value: S.fmt(t.potential), note: "Terms not yet accepted" },
      { label: "Contracted, not invoiced", value: S.fmt(t.notInvoiced), note: "Ready to invoice when due" },
      { label: "Invoiced, unpaid", value: S.fmt(t.open), note: t.overdue ? S.fmt(t.overdue) + " overdue" : "Nothing overdue" },
      { label: "Reported paid", value: S.fmt(t.reported), note: "Waiting for your confirmation" },
      { label: "Confirmed received", value: S.fmt(t.confirmed), note: "All time" }
    ]);
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Invoices</h2></header>' + U.filterBar("inv", [["all", "All"], ["open", "Unpaid"], ["overdue", "Overdue"], ["reported", "Reported paid"], ["received", "Received"]], f);
    h += U.table([{ label: "Invoice" }, { label: "Brand and deal" }, { label: "Amount", num: true }, { label: "Due" }, { label: "Status" }], rows.map(function (x) {
      var i = x.i, s = i.confirmedOn ? U.pill("Received " + U.date(i.confirmedOn), "completed") : i.reportedOn ? U.pill("Reported paid", "review") : S.daysUntil(i.dueOn) < 0 ? U.pill("Overdue", "warn") : U.pill("Unpaid");
      return [esc(i.number) + '<div class="ccx-muted">' + esc(i.kind) + "</div>", esc(x.d.business.name) + "<div>" + dealLink(x.d) + "</div>", S.fmt(i.amountCents), esc(U.date(i.dueOn)) + '<div class="ccx-muted">' + esc(U.rel(i.dueOn)) + "</div>", s];
    }), inv.length ? "No invoices match this filter." : "No invoices yet. Create one from a deal once its terms are accepted.") + "</section>";
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Monthly income received</h2></header><p class="ccx-muted">Only payments you confirmed as received. Reported payments are not counted until you confirm them.</p>' + U.bars(months, S.fmt) +
      '<details class="ccx-history"><summary>Show as a table</summary>' + U.table([{ label: "Month" }, { label: "Received", num: true }], months.map(function (m) { return [esc(m.label), S.fmt(m.value)]; })) + "</details></section>";
    return h;
  }

  /* ---------- My Services ---------- */
  function services() {
    var c = st().creator;
    var h = head("My Services", "What should I charge? Your packages, what each includes, and how much work you can take on.", U.btn("Add service", "svc-add"));
    h += U.table([{ label: "Service" }, { label: "Price", num: true }, { label: "Turnaround" }, { label: "Revisions" }, { label: "Licensing" }, { label: "" }], c.services.map(function (s) {
      return ["<b>" + esc(s.name) + "</b>" + tag(s) + (s.active ? "" : " " + U.pill("Paused")) + '<div class="ccx-muted">' + esc(s.deliverables) + "</div>", S.fmt(s.priceCents), esc(s.turnaroundDays + " days"), esc(String(s.revisions)), esc(s.licensing || "—"),
        U.btn("Edit", "svc-edit", { id: s.id }, "small ghost") + U.btn("Use in a deal", "svc-deal", { id: s.id }, "small ghost")];
    }), "No services yet. Packages make it faster to quote consistent prices.");
    h += '<p class="ccx-muted">Packages are private to you. Publishing them to your public profile needs the marketplace backend, which is not built yet.</p>';
    h += '<section class="ccx-card"><h3>Production capacity</h3><p>You can deliver <b>' + c.capacityPerWeek + "</b> pieces of content per week. The Overview warns you when deadlines go over this.</p>" + U.btn("Change capacity", "cap-edit", {}, "ghost") + "</section>";
    return h;
  }
  function svcForm(s) {
    var c = st().creator, isNew = !s; s = s || { name: "", priceCents: 0, deliverables: "", turnaroundDays: 7, revisions: 2, licensing: "", active: true };
    U.form(isNew ? "Add service" : "Edit service", "", [
      { key: "name", label: "Service name", type: "text", value: s.name, required: true },
      { key: "priceCents", label: "Price ($)", type: "money", value: s.priceCents, required: true, half: true },
      { key: "turnaroundDays", label: "Turnaround (days)", type: "int", value: s.turnaroundDays, half: true },
      { key: "revisions", label: "Included revisions", type: "int", value: s.revisions, half: true },
      { key: "licensing", label: "Optional licensing", type: "text", value: s.licensing, half: true, help: "For example: 3 months paid usage +$150" },
      { key: "deliverables", label: "What is included", type: "textarea", value: s.deliverables, required: true },
      { key: "active", label: "Offering this now", type: "checkbox", value: s.active }
    ], "Save", function (v) { if (v.priceCents <= 0) return "Enter a price above $0."; if (isNew) c.services.unshift(Object.assign({ id: S.uid("sv") }, v)); else Object.assign(s, v); saveAndRender("Saved."); });
    if (!isNew) addRemove(function () { crudRemove(c.services, s.id); saveAndRender("Removed."); });
  }

  /* ---------- Analytics ---------- */
  function analytics() {
    var list = deals(), inv = allInvoices(list);
    var apps = list.filter(function (d) { return d.origin === "application"; }), appsWon = apps.filter(function (d) { return S.agreed(d); });
    var invs = list.filter(function (d) { return d.origin === "invitation"; }), invsWon = invs.filter(function (d) { return S.agreed(d); });
    var agreedDeals = list.filter(function (d) { return S.agreed(d) && d.closed !== "cancelled"; });
    var avg = agreedDeals.length >= MIN_SAMPLE ? S.fmt(Math.round(agreedDeals.reduce(function (t, d) { return t + S.money(d).contracted; }, 0) / agreedDeals.length)) : "Not enough history";
    var byBrand = {}; agreedDeals.forEach(function (d) { var k = d.business.name.toLowerCase(); byBrand[k] = (byBrand[k] || 0) + 1; });
    var brandN = Object.keys(byBrand).length, repeatN = Object.keys(byBrand).filter(function (k) { return byBrand[k] > 1; }).length;
    var timed = list.map(S.onTime).filter(function (x) { return x !== null; }), onTimeN = timed.filter(Boolean).length;
    var firstDecided = list.filter(function (d) { return d.drafts.length && d.drafts[0].status !== "pending"; }), firstOk = firstDecided.filter(function (d) { return d.drafts[0].status === "approved"; }).length;
    var paidDays = inv.filter(function (x) { return x.i.confirmedOn; }).map(function (x) { return Math.round((new Date(x.i.confirmedOn) - new Date(x.i.issuedOn)) / 86400000); }).sort(function (a, b) { return a - b; });
    var median = paidDays.length >= MIN_SAMPLE ? paidDays[Math.floor(paidDays.length / 2)] + " days" : "Not enough history";
    var months = lastMonths(6).map(function (m) { return { label: monthName(m), short: monthName(m, true), value: inv.filter(function (x) { return monthKey(x.i.confirmedOn) === m; }).reduce(function (s, x) { return s + x.i.amountCents; }, 0) }; });
    var tiles = [
      { label: "Application conversion", r: rate(appsWon.length, apps.length, "applications") },
      { label: "Invitations accepted", r: rate(invsWon.length, invs.length, "invitations") },
      { label: "Average collaboration value", r: { value: avg, note: agreedDeals.length + " agreed deals" } },
      { label: "Repeat-client rate", r: rate(repeatN, brandN, "brands") },
      { label: "On-time first drafts", r: rate(onTimeN, timed.length, "deals with a deadline and draft") },
      { label: "First-draft approval", r: rate(firstOk, firstDecided.length, "reviewed first drafts") },
      { label: "Median days to get paid", r: { value: median, note: paidDays.length + " confirmed invoices" } }
    ];
    var h = head("Analytics", "Am I growing? Every figure is calculated from your own records, with the sample size shown.", "");
    h += '<div class="ccx-tiles">' + tiles.map(function (t) { return '<div class="ccx-tile"><div class="ccx-fig-label">' + esc(t.label) + '</div><div class="ccx-tile-value">' + esc(t.r.value) + '</div><div class="ccx-fig-note">' + esc(t.r.note) + "</div></div>"; }).join("") + "</div>";
    h += '<section class="ccx-card"><header class="ccx-sec-head"><h2>Income received, last 6 months</h2></header>' + U.bars(months, S.fmt) + '<details class="ccx-history"><summary>Show as a table</summary>' + U.table([{ label: "Month" }, { label: "Received", num: true }], months.map(function (m) { return [esc(m.label), S.fmt(m.value)]; })) + "</details></section>";
    h += '<section class="ccx-card"><h3>Content performance</h3><p class="ccx-muted">No social accounts are connected. Views and engagement will appear here only after approved platform integrations exist; Creator Hub will not estimate them.</p></section>';
    return h;
  }

  /* ---------- Rights and Renewals (both sides) ---------- */
  function rightsView() {
    var f = filt("rights", "all");
    var rows = deals().map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.d.closed !== "cancelled"; }).filter(function (x) {
      if (f === "all") return true; if (f === "expiring") return x.r.label === "Expiring"; if (f === "active") return x.r.label === "Active"; if (f === "expired") return x.r.label === "Expired"; return !x.r.start;
    }).sort(function (a, b) { return (a.r.end || "9999") < (b.r.end || "9999") ? -1 : 1; });
    var creator = role === "creator";
    var h = head("Rights and Renewals", creator ? "Which usage rights are expiring? Protect licensing income and renew on your terms." : "Can I use this content in paid advertising, where, and until when?", "");
    h += U.filterBar("rights", [["all", "All"], ["expiring", "Expiring in 30 days"], ["active", "Active"], ["expired", "Expired"], ["pending", "Not active yet"]], f);
    h += U.table([{ label: "Deal" }, { label: "Usage" }, { label: "AI and likeness" }, { label: "Exclusivity" }, { label: "Licence" }, { label: "" }], rows.map(function (x) {
      var t = x.r.terms, usage = [t.usageOrganic ? "Organic" : "", t.usagePaid ? "Paid ads" : "", t.whitelisting ? "Whitelisting" : ""].filter(Boolean).join(", ") || "None";
      var tone = x.r.label === "Expiring" || x.r.label === "Expired" ? "warn" : x.r.label === "Active" ? "completed" : "";
      return [dealLink(x.d) + tag(x.d) + '<div class="ccx-muted">' + esc(them(x.d)) + "</div>", esc(usage) + (t.channels ? '<div class="ccx-muted">' + esc(t.channels) + "</div>" : ""), esc({ none: "Not permitted", approval: "With approval", permitted: "Permitted" }[t.aiLikeness] || "Not stated"),
        t.exclusivityMonths ? esc(t.exclusivityMonths + " mo" + (t.exclusivityCategory ? ", " + t.exclusivityCategory : "")) + (x.r.exclusivityEnd ? '<div class="ccx-muted">to ' + esc(U.date(x.r.exclusivityEnd)) + "</div>" : "") : "None",
        U.pill(x.r.label, tone) + (x.r.end ? '<div class="ccx-muted">' + esc(U.date(x.r.start)) + " – " + esc(U.date(x.r.end)) + "</div>" : t.usageMonths ? '<div class="ccx-muted">' + t.usageMonths + " months once active</div>" : ""),
        x.r.start ? U.btn("Propose renewal", "deal-renew", { id: x.d.id }, "small ghost") : ""];
    }), "No agreed usage rights yet. Rights appear once both parties accept the same version.");
    h += '<p class="ccx-muted">A renewal is a new version of the agreement with a longer licence and its fee. Creator Hub tracks agreed rights; it does not detect or block use outside them.</p>';
    return h;
  }

  /* =====================================================================
     BUSINESS
     ===================================================================== */
  function campaignOf(id) { return st().business.campaigns.filter(function (c) { return c.id === id; })[0]; }
  function campaignStats(c) {
    var ds = deals().filter(function (d) { return d.campaignId === c.id && d.closed !== "cancelled"; });
    var t = moneyTotals(ds);
    var hired = ds.filter(function (d) { return S.agreed(d); }).length;
    var approved = st().business.assets.filter(function (a) { return a.campaignId === c.id && a.status === "Approved"; }).length;
    var delayed = ds.filter(shipDelayed).length;
    return { deals: ds, t: t, hired: hired, approved: approved, delayed: delayed };
  }
  function shipDelayed(d) {
    if (!d.shipping.required || d.shipping.shippedOn || !S.agreed(d) || d.closed) return false;
    var a = S.agreed(d);
    return (d.shipping.shipBy && S.daysUntil(d.shipping.shipBy) < 0) || (a.terms.deadline && within(a.terms.deadline, 7));
  }
  function businessOverview() {
    var list = deals(), b = st().business, t = moneyTotals(list), inv = allInvoices(list);
    var allocated = sum(b.campaigns.filter(function (c) { return c.status === "Active"; }), "budgetCents");
    var h = head("Overview", "What needs a decision, what it will cost and whether the work is on time.", U.btn("New offer", "new-deal") + U.btn("New campaign", "camp-add", {}, "ghost"));
    h += U.strip([
      { label: "Active budgets", value: S.fmt(allocated), note: plural(b.campaigns.filter(function (c) { return c.status === "Active"; }).length, "active campaign") },
      { label: "Committed", value: S.fmt(t.contracted), note: "Accepted agreements" },
      { label: "Invoiced, unpaid", value: S.fmt(t.open), note: t.overdue ? S.fmt(t.overdue) + " overdue" : "Nothing overdue" },
      { label: "Reported paid", value: S.fmt(t.reported), note: "Awaiting creator confirmation" },
      { label: "Confirmed paid", value: S.fmt(t.confirmed), note: "Confirmed by creators" }
    ]);
    h += '<div class="ccx-grid">';
    h += U.queue({ title: "Pending agreements", question: "Who is the right creator? Offers and applications waiting for your answer.", empty: "No agreements waiting for you.", items:
      list.filter(function (d) { var p = S.pending(d); return p && !p.accepted.business && !d.closed; }).map(function (d) { var p = S.pending(d); return { text: d.creator.name + " · " + d.title, meta: (d.versions.length === 1 && d.origin === "application" ? "application" : "version " + p.n) + " · " + S.fmt(S.termsTotal(p.terms)), href: D.dealHref(role, d.id) }; }) });
    h += U.queue({ title: "Drafts to review", question: "Will the content meet the brief? Drafts waiting for your decision.", empty: "No drafts waiting for review.", items:
      list.filter(function (d) { return S.status(d).key === "review"; }).map(function (d) { var L = S.latestDraft(d); return { text: d.creator.name + " · " + d.title, meta: "draft " + L.n + ", submitted " + U.rel(L.submittedOn), href: "#/workspace/approvals" }; }) });
    h += U.queue({ title: "Deliveries at risk", question: "Can the creator deliver on time? Late or due within 7 days, plus delayed shipments.", empty: "Nothing late or due this week.", items:
      list.filter(function (d) { var a = S.agreed(d), k = S.status(d).key; return a && (k === "production" || k === "revisions") && (within(a.terms.deadline, 7) || shipDelayed(d)); }).map(function (d) { var a = S.agreed(d); return { text: d.creator.name + " · " + d.title, meta: shipDelayed(d) ? "product not shipped" : "due " + U.rel(a.terms.deadline), href: D.dealHref(role, d.id) }; }) });
    h += U.queue({ title: "Payments due", question: "What do we owe, and when? Pay creators directly, then report it.", empty: "No invoices due in the next 7 days.", items:
      inv.filter(function (x) { return !x.i.reportedOn && !x.i.confirmedOn && within(x.i.dueOn, 7); }).map(function (x) { return { text: x.d.creator.name + " · " + x.i.number + " · " + S.fmt(x.i.amountCents), meta: S.daysUntil(x.i.dueOn) < 0 ? "overdue " + U.rel(x.i.dueOn).replace(" ago", "") : "due " + U.rel(x.i.dueOn), href: D.dealHref(role, x.d.id) }; }) });
    h += U.queue({ title: "Advertising rights expiring", question: "Can I keep using this content in paid ads? Licences ending in 30 days.", empty: "No licences end in the next 30 days.", items:
      list.map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.r.end && x.r.daysLeft >= 0 && x.r.daysLeft <= 30; }).map(function (x) { return { text: x.d.creator.name + " · " + x.d.title, meta: "ends " + U.rel(x.r.end), href: D.dealHref(role, x.d.id) }; }) });
    h += U.queue({ title: "Budget pressure", question: "How much will this campaign cost? Campaigns committed beyond their budget.", empty: "Every campaign is within its budget.", items:
      b.campaigns.map(function (c) { return { c: c, s: campaignStats(c) }; }).filter(function (x) { return x.c.budgetCents && x.s.t.contracted > x.c.budgetCents; }).map(function (x) { return { text: x.c.name, meta: S.fmt(x.s.t.contracted - x.c.budgetCents) + " over", href: "#/workspace/campaigns/" + x.c.id }; }) });
    h += "</div>";
    var re = rehireCandidates();
    h += '<section class="ccx-card"><h3>Which creators should I hire again?</h3>' + (re.length ? "<p>" + re.map(function (r) { return "<b>" + esc(r.name) + "</b> (" + r.done + " completed, all first drafts on time)"; }).join(", ") + '. <a href="#/workspace/roster">Open roster</a></p>' : '<p class="ccx-empty">Creators appear here after a completed collaboration with on-time first drafts.</p>') + "</section>";
    return h;
  }
  function creatorHistory(name) {
    var ds = deals().filter(function (d) { return d.creator.name.toLowerCase() === name.toLowerCase(); });
    var done = ds.filter(function (d) { return S.status(d).key === "completed"; });
    var timed = ds.map(S.onTime).filter(function (x) { return x !== null; });
    var first = ds.filter(function (d) { return d.drafts.length && d.drafts[0].status !== "pending"; });
    var last = ds.filter(function (d) { return S.agreed(d); }).slice(-1)[0];
    return { deals: ds, done: done.length, timed: timed.length, onTime: timed.filter(Boolean).length, first: first.length, firstOk: first.filter(function (d) { return d.drafts[0].status === "approved"; }).length, lastRate: last ? S.money(last).contracted : 0 };
  }
  function rehireCandidates() {
    return st().business.roster.map(function (r) { var hi = creatorHistory(r.name); return { name: r.name, done: hi.done, ok: hi.timed > 0 && hi.onTime === hi.timed }; }).filter(function (x) { return x.done > 0 && x.ok; });
  }

  /* ---------- Campaign Manager ---------- */
  function campaigns() {
    var b = st().business;
    if (sub) { var one = campaignOf(sub); if (one) return campaignDetail(one); }
    var f = filt("status", "Active");
    var list = b.campaigns.filter(function (c) { return f === "all" || c.status === f; });
    var h = head("Campaign Manager", "How much will this campaign cost, and is it on track? Brief, budget, hiring and delivery in one place.", U.btn("New campaign", "camp-add"));
    h += U.filterBar("status", [["Active", "Active"], ["Draft", "Draft"], ["Completed", "Completed"], ["all", "All"]], f);
    h += list.length ? '<div class="ccx-camps">' + list.map(function (c) {
      var s = campaignStats(c), pct = c.budgetCents ? Math.min(100, Math.round(s.t.contracted / c.budgetCents * 100)) : 0;
      return '<article class="ccx-card ccx-camp"><header class="ccx-sec-head"><h3><a href="#/workspace/campaigns/' + esc(c.id) + '">' + esc(c.name) + "</a>" + tag(c) + "</h3>" + U.pill(c.status) + "</header>" +
        '<p class="ccx-muted">' + esc(c.objective || "No objective written") + "</p>" +
        '<div class="ccx-meter" aria-label="Budget committed"><span style="width:' + pct + '%"></span></div><p class="ccx-small">' + S.fmt(s.t.contracted) + " committed of " + S.fmt(c.budgetCents) + " budget · " + S.fmt(s.t.confirmed) + " confirmed paid</p>" +
        '<dl class="ccx-kv"><div><dt>Creators hired</dt><dd>' + s.hired + " of " + (c.hiringTarget || 0) + "</dd></div><div><dt>Approved assets</dt><dd>" + s.approved + " of " + (c.deliverableQty || 0) + "</dd></div><div><dt>Deadline</dt><dd>" + esc(U.date(c.deadline)) + "</dd></div>" + (s.delayed ? "<div><dt>Shipments</dt><dd>" + s.delayed + " delayed</dd></div>" : "") + "</dl></article>";
    }).join("") + "</div>" : '<p class="ccx-empty">' + (b.campaigns.length ? "No campaigns with this status." : "No campaigns yet. A campaign holds the brief and budget that offers and deals draw from.") + "</p>";
    return h;
  }
  function campaignDetail(c) {
    var s = campaignStats(c), remaining = (c.budgetCents || 0) - s.t.contracted;
    var h = '<a class="ccx-back" href="#/workspace/campaigns">← All campaigns</a>' + head(c.name, c.objective, U.btn("Edit brief", "camp-edit", { id: c.id }, "ghost") + U.btn("New offer for this campaign", "camp-offer", { id: c.id }));
    h += U.strip([
      { label: "Budget", value: S.fmt(c.budgetCents), note: "Allocated" },
      { label: "Committed", value: S.fmt(s.t.contracted), note: "Accepted agreements" },
      { label: remaining >= 0 ? "Left to commit" : "Over budget", value: S.fmt(Math.abs(remaining)), note: "Budget minus committed" },
      { label: "Confirmed paid", value: S.fmt(s.t.confirmed), note: "Confirmed by creators" }
    ]);
    h += '<section class="ccx-card"><h3>Brief</h3><dl class="ccx-terms">' + [["Product", c.product], ["Target audience", c.audience], ["Creative requirements", c.requirements], ["Hiring target", (c.hiringTarget || 0) + " creators"], ["Deliverables", (c.deliverableQty || 0) + " approved assets"], ["Production deadline", U.date(c.deadline)], ["Product shipping", c.shipping || "—"]].map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1] || "—") + "</dd></div>"; }).join("") + "</dl></section>";
    h += '<section class="ccx-card"><h3>Creators and deals</h3>' + U.table([{ label: "Creator and deal" }, { label: "Stage" }, { label: "Committed", num: true }, { label: "Shipment" }], s.deals.map(function (d) {
      var st2 = S.status(d); return [dealLink(d) + '<div class="ccx-muted">' + esc(d.creator.name) + "</div>", U.pill(st2.label, st2.key), S.fmt(S.money(d).contracted), d.shipping.required ? (d.shipping.receivedOn ? "Received" : d.shipping.shippedOn ? "In transit" : shipDelayed(d) ? U.pill("Delayed", "warn") : "Not shipped") : "Not needed"];
    }), "No offers sent for this campaign yet.") + "</section>";
    return h;
  }
  function campForm(c) {
    var b = st().business, isNew = !c; c = c || { name: "", status: "Draft", objective: "", product: "", audience: "", requirements: "", budgetCents: 0, hiringTarget: 1, deliverableQty: 1, deadline: "", shipping: "" };
    U.form(isNew ? "New campaign" : "Edit campaign", "Budget planning lives here. Offers sent under this campaign count against it once accepted.", [
      { key: "name", label: "Campaign name", type: "text", value: c.name, required: true, half: true },
      { key: "status", label: "Status", type: "select", options: ["Draft", "Active", "Completed"], value: c.status, half: true },
      { key: "objective", label: "Objective", type: "textarea", value: c.objective, required: true },
      { key: "product", label: "Product", type: "text", value: c.product, half: true },
      { key: "audience", label: "Target audience", type: "text", value: c.audience, half: true },
      { key: "requirements", label: "Creative requirements", type: "textarea", value: c.requirements },
      { key: "budgetCents", label: "Budget ($)", type: "money", value: c.budgetCents, required: true, half: true },
      { key: "deadline", label: "Production deadline", type: "date", value: c.deadline, half: true },
      { key: "hiringTarget", label: "Creators to hire", type: "int", value: c.hiringTarget, half: true },
      { key: "deliverableQty", label: "Approved assets needed", type: "int", value: c.deliverableQty, half: true },
      { key: "shipping", label: "Product shipping plan", type: "text", value: c.shipping }
    ], "Save", function (v) { if (isNew) { var n = Object.assign({ id: S.uid("cp") }, v); b.campaigns.unshift(n); } else Object.assign(c, v); saveAndRender("Saved."); });
    if (!isNew) addRemove(function () {
      if (deals().some(function (d) { return d.campaignId === c.id; })) return U.toast("This campaign has deals. Mark it Completed instead of removing it.");
      crudRemove(b.campaigns, c.id); location.hash = "#/workspace/campaigns"; saveAndRender("Removed.");
    });
  }

  /* ---------- Creator Roster ---------- */
  var RSTATUS = ["Saved", "Shortlisted", "Previous collaborator", "Preferred"];
  function roster() {
    var b = st().business, f = filt("status", "all");
    var list = b.roster.filter(function (r) { return f === "all" || r.status === f; });
    var h = head("Creator Roster", "Who is the right creator, and who should I hire again? History comes from your own completed deals.", U.btn("Add creator", "ros-add"));
    h += U.filterBar("status", [["all", "All"]].concat(RSTATUS.map(function (s) { return [s, s]; })), f);
    h += U.table([{ label: "Creator" }, { label: "Status" }, { label: "Agreed rate", num: true }, { label: "Delivery record" }, { label: "Availability" }, { label: "" }], list.map(function (r) {
      var hi = creatorHistory(r.name), rehire = hi.done > 0 && hi.timed > 0 && hi.onTime === hi.timed;
      var rec = hi.deals.length ? hi.done + " completed · " + (hi.timed ? hi.onTime + " of " + hi.timed + " first drafts on time" : "no drafts yet") + (hi.first ? " · " + hi.firstOk + " of " + hi.first + " first drafts approved" : "") : "No collaborations yet";
      return ["<b>" + esc(r.name) + "</b>" + tag(r) + (rehire ? " " + U.pill("Rehire candidate", "completed") : "") + '<div class="ccx-muted">' + esc([r.niche, r.group].filter(Boolean).join(" · ")) + "</div>", esc(r.status), hi.lastRate ? S.fmt(hi.lastRate) + '<div class="ccx-muted">last agreed</div>' : r.rateCents ? S.fmt(r.rateCents) + '<div class="ccx-muted">quoted</div>' : "—", esc(rec), esc(r.availability || "—"),
        U.btn(hi.deals.length ? "Rehire" : "Send offer", "ros-offer", { id: r.id }, "small ghost") + U.btn("Edit", "ros-edit", { id: r.id }, "small ghost")];
    }), b.roster.length ? "No creators with this status." : "No creators saved yet. Save creators from Find Creators or add them here.");
    h += '<p class="ccx-muted">Delivery records count only collaborations recorded in this Command Center. With fewer than ' + MIN_SAMPLE + " records, read them as early signals, not reliability scores.</p>";
    return h;
  }
  function rosForm(r) {
    var b = st().business, isNew = !r; r = r || { name: "", status: "Saved", niche: "", group: "", rateCents: 0, availability: "", notes: "" };
    U.form(isNew ? "Add creator" : "Edit creator", "", [
      { key: "name", label: "Creator name", type: "text", value: r.name, required: true, half: true },
      { key: "status", label: "Status", type: "select", options: RSTATUS, value: r.status, half: true },
      { key: "niche", label: "Niche", type: "text", value: r.niche, half: true },
      { key: "group", label: "Group", type: "text", value: r.group, half: true, help: "For example: Skincare bench" },
      { key: "rateCents", label: "Quoted rate ($)", type: "money", value: r.rateCents, half: true },
      { key: "availability", label: "Availability", type: "text", value: r.availability, half: true },
      { key: "notes", label: "Private notes", type: "textarea", value: r.notes }
    ], "Save", function (v) { if (isNew) b.roster.unshift(Object.assign({ id: S.uid("ro") }, v)); else Object.assign(r, v); saveAndRender("Saved."); });
    if (!isNew) addRemove(function () { crudRemove(b.roster, r.id); saveAndRender("Removed."); });
  }

  /* ---------- Review and Approvals ---------- */
  function approvals() {
    var list = deals();
    var waiting = list.filter(function (d) { return S.status(d).key === "review"; });
    var out = list.filter(function (d) { return S.status(d).key === "revisions"; });
    var recent = list.filter(function (d) { return S.approvedOn(d) && S.daysUntil(S.approvedOn(d)) >= -30; });
    var h = head("Review and Approvals", "Will the content meet the brief? Review drafts against the agreed revision allowance.", "");
    h += '<section class="ccx-card"><h2>Waiting for your review <span class="ccx-count">' + waiting.length + "</span></h2>" + (waiting.length ? waiting.map(function (d) {
      var L = S.latestDraft(d), a = S.agreed(d), used = S.revisionsUsed(d);
      return '<article class="ccx-review"><div><b>' + dealLink(d) + "</b>" + tag(d) + '<div class="ccx-muted">' + esc(d.creator.name) + " · draft " + L.n + " submitted " + esc(U.date(L.submittedOn)) + " · " + used + " of " + a.terms.revisionsIncluded + " revisions used</div><div>Reference: " + esc(L.ref) + "</div>" + (L.note ? '<div class="ccx-muted">“' + esc(L.note) + "”</div>" : "") +
        '<details class="ccx-history"><summary>Brief and deliverables</summary><p>' + esc(a.terms.deliverables) + "</p></details></div>" + U.btn("Review draft", "deal-review", { id: d.id }) + "</article>";
    }).join("") : '<p class="ccx-empty">No drafts are waiting for review.</p>') + "</section>";
    h += '<section class="ccx-card"><h2>Revisions with creators</h2>' + U.table([{ label: "Deal" }, { label: "Feedback" }, { label: "Requested" }], out.map(function (d) { var L = S.latestDraft(d); return [dealLink(d) + '<div class="ccx-muted">' + esc(d.creator.name) + "</div>", esc(L.feedback) + (L.outOfScope ? " " + U.pill("Out of scope", "warn") : ""), esc(U.date(L.decidedOn))]; }), "No revisions outstanding.") + "</section>";
    h += '<section class="ccx-card"><h2>Approved in the last 30 days</h2>' + U.table([{ label: "Deal" }, { label: "Approved" }, { label: "Drafts" }], recent.map(function (d) { return [dealLink(d) + '<div class="ccx-muted">' + esc(d.creator.name) + "</div>", esc(U.date(S.approvedOn(d))), String(d.drafts.length)]; }), "Nothing approved recently.") + "</section>";
    return h;
  }

  /* ---------- Asset Library ---------- */
  function assets() {
    var b = st().business, f = filt("camp", "all");
    var list = b.assets.filter(function (a) { return f === "all" || a.campaignId === f; });
    var h = head("Asset Library", "Can I use this content in paid advertising? Each asset carries its creator, campaign and licence.", U.btn("Add asset", "asset-add"));
    h += U.filterBar("camp", [["all", "All campaigns"]].concat(b.campaigns.map(function (c) { return [c.id, c.name]; })), f);
    h += U.table([{ label: "Asset" }, { label: "Creator and deal" }, { label: "Campaign" }, { label: "Paid ads" }, { label: "Licence" }, { label: "" }], list.map(function (a) {
      var d = a.dealId ? D.find(a.dealId) : null, r = d ? S.rights(d) : null, c = campaignOf(a.campaignId);
      var paid = r ? (r.terms.usagePaid ? (r.start && r.daysLeft >= 0 ? U.pill("Allowed", "completed") : U.pill(r.start ? "Expired" : "Not active yet", "warn")) : U.pill("Not licensed", "warn")) : '<span class="ccx-muted">No linked agreement</span>';
      return ["<b>" + esc(a.name) + "</b>" + tag(a) + '<div class="ccx-muted">' + esc(a.type + " · " + a.status + (a.reference ? " · " + a.reference : "")) + "</div>", esc(d ? d.creator.name : a.creator || "—") + (d ? "<div>" + dealLink(d) + "</div>" : ""), c ? esc(c.name) : "—", paid, r && r.end ? esc("to " + U.date(r.end)) : "—", U.btn("Edit", "asset-edit", { id: a.id }, "small ghost")];
    }), b.assets.length ? "No assets in this campaign." : "No assets yet. Add the approved files from finished collaborations.");
    h += '<p class="ccx-muted">Creator Hub does not store media files yet; secure storage must be built first. Record the file name or the link to where it is stored.</p>';
    return h;
  }
  function assetForm(a) {
    var b = st().business, isNew = !a; a = a || { name: "", type: "Video", status: "Approved", reference: "", dealId: "", campaignId: "", creator: "", notes: "" };
    U.form(isNew ? "Add asset" : "Edit asset", "Licence and paid-ad permission come from the linked deal's accepted agreement.", [
      { key: "name", label: "Asset name", type: "text", value: a.name, required: true },
      { key: "type", label: "Type", type: "select", options: ["Video", "Photo", "Script", "Raw footage", "Reference"], value: a.type, half: true },
      { key: "status", label: "Status", type: "select", options: ["Approved", "Archived"], value: a.status, half: true },
      { key: "dealId", label: "Deal", type: "select", options: [["", "Not linked"]].concat(deals().filter(function (d) { return S.agreed(d); }).map(function (d) { return [d.id, d.creator.name + " · " + d.title]; })), value: a.dealId },
      { key: "campaignId", label: "Campaign", type: "select", options: [["", "None"]].concat(b.campaigns.map(function (c) { return [c.id, c.name]; })), value: a.campaignId, half: true },
      { key: "reference", label: "File name or storage link", type: "text", value: a.reference, half: true },
      { key: "notes", label: "Notes and reuse history", type: "textarea", value: a.notes }
    ], "Save", function (v) {
      var d = v.dealId ? D.find(v.dealId) : null;
      if (d && !v.campaignId && d.campaignId) v.campaignId = d.campaignId;
      v.creator = d ? d.creator.name : a.creator;
      if (isNew) b.assets.unshift(Object.assign({ id: S.uid("as") }, v)); else Object.assign(a, v); saveAndRender("Saved.");
    });
    if (!isNew) addRemove(function () { crudRemove(b.assets, a.id); saveAndRender("Removed."); });
  }

  /* ---------- Budget and Payments ---------- */
  function budget() {
    var b = st().business, list = deals(), t = moneyTotals(list), inv = allInvoices(list);
    var allocated = sum(b.campaigns.filter(function (c) { return c.status !== "Draft"; }), "budgetCents");
    var licensing = list.reduce(function (s, d) { var a = S.agreed(d); return s + (a && d.closed !== "cancelled" ? a.terms.usageFeeCents : 0); }, 0);
    var h = head("Budget and Payments", "What have we committed, what do we owe, and what has the creator confirmed receiving?", U.btn("Export CSV", "pay-export", {}, "ghost"));
    h += U.strip([
      { label: "Allocated", value: S.fmt(allocated), note: "Active and completed campaigns" },
      { label: "Committed", value: S.fmt(t.contracted), note: S.fmt(licensing) + " of it licensing" },
      { label: "Invoiced, unpaid", value: S.fmt(t.open), note: t.overdue ? S.fmt(t.overdue) + " overdue" : "Nothing overdue" },
      { label: "Reported paid", value: S.fmt(t.reported), note: "Awaiting creator confirmation" },
      { label: "Confirmed paid", value: S.fmt(t.confirmed), note: "Confirmed by creators" }
    ]);
    h += '<section class="ccx-card"><h2>By campaign</h2>' + U.table([{ label: "Campaign" }, { label: "Budget", num: true }, { label: "Committed", num: true }, { label: "Left", num: true }, { label: "Confirmed paid", num: true }], b.campaigns.map(function (c) {
      var s = campaignStats(c), left = (c.budgetCents || 0) - s.t.contracted;
      return ['<a href="#/workspace/campaigns/' + esc(c.id) + '">' + esc(c.name) + "</a>", S.fmt(c.budgetCents), S.fmt(s.t.contracted), left < 0 ? '<span class="ccx-due">' + S.fmt(left) + "</span>" : S.fmt(left), S.fmt(s.t.confirmed)];
    }), "No campaigns yet.") + "</section>";
    var open = inv.filter(function (x) { return !x.i.confirmedOn; }).sort(function (a, c) { return a.i.dueOn < c.i.dueOn ? -1 : 1; });
    h += '<section class="ccx-card"><h2>Creator invoices</h2>' + U.table([{ label: "Invoice" }, { label: "Creator and deal" }, { label: "Amount", num: true }, { label: "Due" }, { label: "Status" }, { label: "" }], open.map(function (x) {
      var i = x.i, s = i.reportedOn ? U.pill("Reported " + U.date(i.reportedOn), "review") : S.daysUntil(i.dueOn) < 0 ? U.pill("Overdue", "warn") : U.pill("Unpaid");
      return [esc(i.number) + '<div class="ccx-muted">' + esc(i.kind) + "</div>", esc(x.d.creator.name) + "<div>" + dealLink(x.d) + "</div>", S.fmt(i.amountCents), esc(U.date(i.dueOn)), s, !i.reportedOn ? U.btn("Report payment", "inv-report", { id: x.d.id, inv: i.id }, "small ghost") : ""];
    }), "No unpaid or unconfirmed invoices.") + '<p class="ccx-muted">Creator Hub does not send money. Pay the creator directly, then report it here; the creator confirms receipt separately. Creator Hub plan fees are billed on Business Plans and are not part of these figures.</p></section>';
    return h;
  }

  /* ---------- Performance ---------- */
  var SOURCES = ["Manually reported", "Imported", "Independently verified"];
  function performance() {
    var b = st().business;
    var h = head("Performance", "What is the cost per usable asset, and is creator marketing paying back?", U.btn("Log results", "perf-add"));
    var rows = b.campaigns.map(function (c) {
      var s = campaignStats(c), ent = b.performance.filter(function (p) { return p.campaignId === c.id; });
      var usable = sum(ent, "usableAssets"), spend = sum(ent, "adSpendCents"), rev = sum(ent, "revenueCents");
      return [esc(c.name), String(s.approved), s.approved ? S.fmt(Math.round(s.t.contracted / s.approved)) : "—", usable ? S.fmt(Math.round(s.t.contracted / usable)) : "—", spend ? S.fmt(spend) : "—", spend ? (rev / spend).toFixed(2) + "×" : "—", ent.length ? esc(Array.from(new Set(ent.map(function (p) { return p.source; }))).join(", ")) : '<span class="ccx-muted">No results logged</span>'];
    });
    h += '<section class="ccx-card"><h2>Campaign comparison</h2>' + U.table([{ label: "Campaign" }, { label: "Approved assets", num: true }, { label: "Cost per approved asset", num: true }, { label: "Cost per usable asset", num: true }, { label: "Ad spend", num: true }, { label: "Reported ROAS", num: true }, { label: "Data source" }], rows, "No campaigns yet.") +
      '<p class="ccx-muted">Cost per asset uses committed creator compensation. Approved assets come from the Asset Library; usable assets, ad spend and revenue come from the results you log. ROAS is attributed revenue divided by ad spend and excludes creator fees.</p></section>';
    h += '<section class="ccx-card"><h2>Logged results</h2>' + U.table([{ label: "Creative or period" }, { label: "Source" }, { label: "Usable assets", num: true }, { label: "Ad spend", num: true }, { label: "Attributed revenue", num: true }, { label: "" }], b.performance.map(function (p) {
      var c = campaignOf(p.campaignId);
      return ["<b>" + esc(p.label) + "</b>" + tag(p) + '<div class="ccx-muted">' + esc([c ? c.name : "", p.period].filter(Boolean).join(" · ")) + "</div>", U.pill(p.source, p.source === "Independently verified" ? "completed" : ""), String(p.usableAssets), S.fmt(p.adSpendCents), S.fmt(p.revenueCents), U.btn("Edit", "perf-edit", { id: p.id }, "small ghost")];
    }), "No results logged. No ad account is connected, so results are entered by you and labelled with their source.") + "</section>";
    return h;
  }
  function perfForm(p) {
    var b = st().business, isNew = !p; p = p || { label: "", campaignId: "", period: "", source: "Manually reported", usableAssets: 0, adSpendCents: 0, revenueCents: 0 };
    U.form(isNew ? "Log results" : "Edit results", "Enter actual, non-overlapping results for one reporting period. Mark where the numbers came from.", [
      { key: "label", label: "Creative or ad set", type: "text", value: p.label, required: true },
      { key: "campaignId", label: "Campaign", type: "select", options: [["", "None"]].concat(b.campaigns.map(function (c) { return [c.id, c.name]; })), value: p.campaignId, half: true },
      { key: "period", label: "Reporting period", type: "text", value: p.period, required: true, half: true, help: "For example: Nov 1–30" },
      { key: "source", label: "Source", type: "select", options: SOURCES, value: p.source, half: true },
      { key: "usableAssets", label: "Usable assets", type: "int", value: p.usableAssets, half: true },
      { key: "adSpendCents", label: "Ad spend ($)", type: "money", value: p.adSpendCents, half: true },
      { key: "revenueCents", label: "Attributed revenue ($)", type: "money", value: p.revenueCents, half: true }
    ], "Save", function (v) { if (isNew) b.performance.unshift(Object.assign({ id: S.uid("pf") }, v)); else Object.assign(p, v); saveAndRender("Saved."); });
    if (!isNew) addRemove(function () { crudRemove(b.performance, p.id); saveAndRender("Removed."); });
  }

  /* =====================================================================
     routing, events, sample data
     ===================================================================== */
  var CREATOR = { overview: creatorOverview, content: contentPlanner, "my-deals": dealList, relationships: relationships, earnings: earnings, services: services, analytics: analytics, rights: rightsView };
  var BUSINESS = { overview: businessOverview, campaigns: campaigns, roster: roster, "manage-deals": dealList, approvals: approvals, assets: assets, budget: budget, performance: performance, rights: rightsView };

  function render() {
    if (!mount) return;
    var map = role === "creator" ? CREATOR : BUSINESS, html;
    if ((key === "my-deals" || key === "manage-deals") && sub) {
      var d = D.find(sub);
      html = d && d[role].local ? D.detail(d, role) : head("Deal not found", "It may have been removed, or it belongs to the other workspace.", '<a class="ccx-btn ghost" href="#/workspace/' + key + '">All deals</a>');
    } else html = (map[key] || map.overview)();
    mount.innerHTML = '<div class="ccx">' + banner() + html + "</div>";
  }

  function onClick(e) {
    var el = e.target.closest("[data-act]"); if (!el || !mount.contains(el)) return;
    var a = el.dataset.act, id = el.dataset.id, c = st().creator, b = st().business;
    function byId(list) { return list.filter(function (x) { return x.id === id; })[0]; }
    if (a === "filter") { filters[role + ":" + key + ":" + el.dataset.filter] = el.dataset.value; return render(); }
    if (a.indexOf("deal-") === 0 || a.indexOf("inv-") === 0 && a !== "inv-export") return D.act(a, el, role);
    switch (a) {
      case "new-deal": return D.newDealForm(role);
      case "sample-load": return loadSample();
      case "sample-clear": return U.confirmBox("Remove sample records?", "Only records marked sample are removed. Records you added stay.", "Remove sample records", clearSample);
      case "content-add": return contentForm();
      case "content-edit": return contentForm(byId(c.content));
      case "content-next": var x = byId(c.content), i = STAGES.findIndex(function (s) { return s[0] === x.stage; }); x.stage = STAGES[i + 1][0]; if (x.stage === "posted" && !x.postedOn) x.postedOn = S.today(); return saveAndRender("Moved to " + STAGES[i + 1][1] + ".");
      case "tpl-add": return tplForm();
      case "tpl-edit": return tplForm(byId(c.templates));
      case "tpl-remove": crudRemove(c.templates, id); return saveAndRender("Removed.");
      case "tpl-copy": return U.copy(byId(c.templates).body).then(function (ok) { U.toast(ok ? "Template copied." : "Copy is blocked in this browser. Select the text instead."); });
      case "brand-add": return brandForm();
      case "brand-edit": return brandForm(byId(c.brands));
      case "brand-log": var br = byId(c.brands); return U.form("Log outreach to " + br.name, "", [{ key: "date", label: "Date", type: "date", value: S.today(), required: true }, { key: "note", label: "What happened", type: "text", required: true }, { key: "followUp", label: "Next follow-up", type: "date", value: S.addDays(S.today(), 7) }, { key: "stage", label: "Stage now", type: "select", options: BSTAGES, value: br.stage }], "Save", function (v) { br.outreach = br.outreach || []; br.outreach.unshift({ date: v.date, note: v.note }); br.followUp = v.followUp; br.stage = v.stage; saveAndRender("Outreach logged."); });
      case "brand-deal": var bd = byId(c.brands); return D.newDealForm(role, { businessName: bd.name, origin: "direct" });
      case "inv-export": return exportInvoices();
      case "svc-add": return svcForm();
      case "svc-edit": return svcForm(byId(c.services));
      case "svc-deal": var sv = byId(c.services); return D.newDealForm(role, { title: sv.name, terms: { deliverables: sv.deliverables, feeCents: sv.priceCents, revisionsIncluded: sv.revisions, deadline: S.addDays(S.today(), sv.turnaroundDays || 7) } });
      case "cap-edit": return U.form("Production capacity", "How many pieces of content you can deliver in a normal week.", [{ key: "n", label: "Pieces per week", type: "int", value: c.capacityPerWeek, required: true }], "Save", function (v) { if (v.n < 1) return "Enter at least 1."; c.capacityPerWeek = v.n; saveAndRender("Saved."); });
      case "camp-add": return campForm();
      case "camp-edit": return campForm(campaignOf(id));
      case "camp-offer": return D.newDealForm(role, { campaignId: id });
      case "ros-add": return rosForm();
      case "ros-edit": return rosForm(byId(b.roster));
      case "ros-offer": var r = byId(b.roster), hi = creatorHistory(r.name); return D.newDealForm(role, { rosterId: r.id, origin: hi.deals.length ? "direct" : "invitation", terms: hi.lastRate ? { feeCents: hi.lastRate } : r.rateCents ? { feeCents: r.rateCents } : {} });
      case "asset-add": return assetForm();
      case "asset-edit": return assetForm(byId(b.assets));
      case "pay-export": return exportInvoices();
      case "perf-add": return perfForm();
      case "perf-edit": return perfForm(byId(b.performance));
    }
  }
  function onInput(e) {
    var el = e.target; if (!el.dataset || !el.dataset.search) return;
    filters[role + ":q"] = el.value; var pos = el.selectionStart; render();
    var again = mount.querySelector("[data-search]"); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (x) {} }
  }

  function exportInvoices() {
    var rows = [["Invoice", "Type", role === "creator" ? "Brand" : "Creator", "Deal", "Amount (USD)", "Issued", "Due", "Reported paid", "Payment reference", "Confirmed received"]];
    allInvoices(deals()).forEach(function (x) { var i = x.i; rows.push([i.number, i.kind, them(x.d), x.d.title, (i.amountCents / 100).toFixed(2), i.issuedOn, i.dueOn, i.reportedOn, i.reportedRef, i.confirmedOn]); });
    U.download("creator-hub-" + role + "-invoices-" + S.today() + ".csv", U.csv(rows));
    U.toast("Exported " + (rows.length - 1) + " invoices.");
  }

  function clearSample() {
    var s = st();
    s.deals = s.deals.filter(function (d) { return !d.sample; });
    ["brands", "services", "content", "templates"].forEach(function (k) { s.creator[k] = s.creator[k].filter(function (x) { return !x.sample; }); });
    ["campaigns", "roster", "assets", "performance"].forEach(function (k) { s.business[k] = s.business[k].filter(function (x) { return !x.sample; }); });
    saveAndRender("Sample records removed.");
  }

  /* Sample records show how the modules connect. They are marked "sample" everywhere and can be removed in one step. */
  function loadSample() {
    var s = st(), T = S.today(), dd = function (n) { return S.addDays(T, n); };
    function terms(o) { return Object.assign(D.emptyTerms(), o); }
    function deal(o, t, steps) {
      var d = S.newDeal(Object.assign({ sample: true }, o)); d.createdOn = dd(-40);
      S.propose(d, t, o.proposer || "business", false); d.versions[0].proposedOn = dd(steps.v1 || -30); d.versions[0].accepted[o.proposer || "business"] = dd(steps.v1 || -30);
      if (steps.v2) { S.propose(d, Object.assign({}, t, steps.v2.terms), steps.v2.by, false); d.versions[1].proposedOn = dd(steps.v2.on); d.versions[1].accepted[steps.v2.by] = dd(steps.v2.on); }
      if (steps.accept !== undefined) { d.versions[0].accepted.creator = d.versions[0].accepted.creator || dd(steps.accept); d.versions[0].accepted.business = d.versions[0].accepted.business || dd(steps.accept); }
      if (steps.ship) { d.shipping.shippedOn = steps.ship[0] === null ? "" : dd(steps.ship[0]); d.shipping.receivedOn = steps.ship[1] === null ? "" : dd(steps.ship[1]); }
      (steps.drafts || []).forEach(function (x, i) { d.drafts.push({ n: i + 1, ref: x.ref, note: x.note || "", submittedOn: dd(x.on), status: x.status, decidedOn: x.dec !== undefined ? dd(x.dec) : "", feedback: x.fb || "", outOfScope: false }); });
      (steps.invoices || []).forEach(function (x, i) { d.invoices.push({ id: S.uid("inv"), number: x.n, kind: x.kind, amountCents: x.amt, issuedOn: dd(x.iss), dueOn: dd(x.due), reportedOn: x.rep !== undefined ? dd(x.rep) : "", reportedRef: x.ref || "", confirmedOn: x.conf !== undefined ? dd(x.conf) : "" }); });
      d.events = [{ at: d.createdOn, by: o.proposer || "business", text: "Sample record created to show the workflow", recorded: false }];
      s.deals.push(d); return d;
    }
    var me = s.people.creator, biz = s.people.business;
    var c1 = { id: S.uid("cp"), sample: true, name: "Spring launch: travel kettle", status: "Active", objective: "Six ad-ready videos showing the kettle in real travel routines for paid social.", product: "Travel kettle, two colours", audience: "Frequent travellers, 25–40", requirements: "Hook in first 3 seconds, product on screen by 5 seconds, captions burned in.", budgetCents: 180000, hiringTarget: 3, deliverableQty: 6, deadline: dd(21), shipping: "Ship one unit per creator by courier" };
    var c2 = { id: S.uid("cp"), sample: true, name: "Autumn skincare refresh", status: "Completed", objective: "Diary-style videos for the vitamin C serum relaunch.", product: "Vitamin C serum", audience: "Sensitive-skin buyers", requirements: "Day 1 / day 7 / day 30 structure.", budgetCents: 90000, hiringTarget: 2, deliverableQty: 3, deadline: dd(-35), shipping: "Shipped" };
    s.business.campaigns.push(c1, c2);
    s.business.roster.push(
      { id: S.uid("ro"), sample: true, name: "Jules F.", status: "Previous collaborator", niche: "Skincare", group: "Skincare bench", rateCents: 25000, availability: "From next month", notes: "" },
      { id: S.uid("ro"), sample: true, name: "Dev P.", status: "Shortlisted", niche: "Tech and gadgets", group: "", rateCents: 30000, availability: "Open", notes: "" },
      { id: S.uid("ro"), sample: true, name: "Maya R.", status: "Saved", niche: "Fitness", group: "", rateCents: 20000, availability: "", notes: "" },
      { id: S.uid("ro"), sample: true, name: me, status: "Preferred", niche: "Home and lifestyle", group: "", rateCents: 0, availability: "", notes: "Your creator workspace on this device" });

    /* Shared record: Demo Brand and Demo Creator are both on this device. */
    var shared = deal({ title: "Kettle morning-routine videos", creatorName: me, creatorLocal: true, businessName: biz, businessLocal: true, campaignId: c1.id, origin: "invitation", shippingRequired: true, shipBy: dd(-10) },
      terms({ deliverables: "2 vertical videos, 20–30 s, edited with captions, plus raw clips", feeCents: 50000, usageFeeCents: 15000, depositCents: 20000, deadline: dd(5), revisionsIncluded: 2, extraRevisionCents: 5000, usagePaid: true, channels: "Meta, TikTok", usageMonths: 6, aiLikeness: "approval", cancellation: "Deposit is kept if the business cancels after the product ships.", disputes: "Raise in the collaboration record first; both sides answer within 5 working days." }),
      { v1: -20, accept: -18, ship: [-12, -9], drafts: [{ ref: "kettle-morning-v1.mp4", note: "Hook variant A and B included", on: -1, status: "pending" }], invoices: [{ n: "INV-0101", kind: "Deposit", amt: 20000, iss: -18, due: -4, rep: -6, ref: "TRF-55120", conf: -5 }] });
    shared.events.push({ at: dd(-1), by: "creator", text: "Submitted draft 1", recorded: false });

    /* Creator-side records with external brands. */
    deal({ title: "Vitamin C serum diary", creatorName: me, creatorLocal: true, businessName: "GlowLab", origin: "application", proposer: "creator" },
      terms({ deliverables: "3 videos: day 1, day 7, day 30", feeCents: 75000, usageFeeCents: 0, deadline: dd(-30), revisionsIncluded: 1, usageMonths: 3, licenseAfterPayment: false }),
      { v1: -70, accept: -65, drafts: [{ ref: "glowlab-diary-final.mp4", on: -32, status: "approved", dec: -28 }], invoices: [{ n: "INV-0091", kind: "Final payment", amt: 40000, iss: -28, due: -12 }, { n: "INV-0090", kind: "Final payment", amt: 35000, iss: -28, due: -10, conf: -9 }] });
    deal({ title: "Entryway drop zone, 3 videos", creatorName: me, creatorLocal: true, businessName: "Fern & Field", origin: "invitation" },
      terms({ deliverables: "3 vertical videos with hook variants and captions", feeCents: 54000, usageFeeCents: 10000, deadline: dd(14), revisionsIncluded: 2, usagePaid: true, channels: "Meta", usageMonths: 3 }),
      { v1: -3, v2: { by: "creator", on: -1, terms: { feeCents: 60000, usageFeeCents: 15000 } } });
    deal({ title: "Home workout bands", creatorName: me, creatorLocal: true, businessName: "FormFit", origin: "application", proposer: "creator" },
      terms({ deliverables: "2 videos, raw and edited", feeCents: 40000, deadline: dd(3), revisionsIncluded: 1 }),
      { v1: -25, accept: -22, drafts: [{ ref: "formfit-bands-v1.mp4", on: -6, status: "changes", dec: -4, fb: "Show the band tension label in the first shot." }] });
    deal({ title: "Weeknight meals, 4 recipes", creatorName: me, creatorLocal: true, businessName: "Saffron & Co", origin: "direct" },
      terms({ deliverables: "4 overhead recipe videos", feeCents: 60000, usageFeeCents: 12000, deadline: dd(-100), revisionsIncluded: 2, usagePaid: true, channels: "Meta, YouTube", usageMonths: 3, licenseAfterPayment: true }),
      { v1: -130, accept: -125, drafts: [{ ref: "saffron-recipes-final.zip", on: -102, status: "approved", dec: -99 }], invoices: [{ n: "INV-0071", kind: "Final payment", amt: 72000, iss: -99, due: -85, rep: -90, conf: -88 }] });
    deal({ title: "Pantry reset, 2 videos", creatorName: me, creatorLocal: true, businessName: "Saffron & Co", origin: "direct" },
      terms({ deliverables: "2 videos", feeCents: 30000, deadline: dd(-60), revisionsIncluded: 1, usageMonths: 3, licenseAfterPayment: false }),
      { v1: -80, accept: -78, drafts: [{ ref: "pantry-final.mp4", on: -62, status: "approved", dec: -60 }], invoices: [{ n: "INV-0080", kind: "Final payment", amt: 30000, iss: -60, due: -45, conf: -50 }] });

    /* Business-side records with external creators. */
    deal({ title: "Kettle unboxing + week-later follow-up", creatorName: "Dev P.", businessName: biz, businessLocal: true, campaignId: c1.id, origin: "invitation", shippingRequired: true, shipBy: dd(-2) },
      terms({ deliverables: "2 videos, tabletop 4K", feeCents: 60000, usageFeeCents: 20000, deadline: dd(6), revisionsIncluded: 2, usagePaid: true, whitelisting: true, channels: "Meta, TikTok", usageMonths: 6 }),
      { v1: -9, accept: -7 });
    deal({ title: "Serum diary, 3 cuts", creatorName: "Jules F.", businessName: biz, businessLocal: true, campaignId: c2.id, origin: "invitation" },
      terms({ deliverables: "3 videos: day 1, 7, 30", feeCents: 66000, usageFeeCents: 9000, deadline: dd(-40), revisionsIncluded: 2, usagePaid: true, channels: "Meta", usageMonths: 2, licenseAfterPayment: false }),
      { v1: -80, accept: -78, drafts: [{ ref: "jules-serum-final.mp4", on: -41, status: "approved", dec: -38 }], invoices: [{ n: "JF-221", kind: "Final payment", amt: 75000, iss: -38, due: -24, rep: -25, ref: "TRF-48810", conf: -24 }] });
    deal({ title: "Home workout bands: real 5am sessions", creatorName: "Maya R.", businessName: biz, businessLocal: true, campaignId: c1.id, origin: "application", proposer: "creator" },
      terms({ deliverables: "3 videos, raw and edited", feeCents: 60000, deadline: dd(18), revisionsIncluded: 2, usagePaid: true, channels: "Meta", usageMonths: 3 }),
      { v1: -2 });

    var jd = s.deals.filter(function (d) { return d.sample && d.creator.name === "Jules F."; })[0];
    s.business.assets.push(
      { id: S.uid("as"), sample: true, name: "Serum diary, day 1", type: "Video", status: "Approved", reference: "jules-serum-d1.mp4", dealId: jd.id, campaignId: c2.id, creator: "Jules F.", notes: "" },
      { id: S.uid("as"), sample: true, name: "Serum diary, day 7", type: "Video", status: "Approved", reference: "jules-serum-d7.mp4", dealId: jd.id, campaignId: c2.id, creator: "Jules F.", notes: "" },
      { id: S.uid("as"), sample: true, name: "Serum diary, day 30", type: "Video", status: "Approved", reference: "jules-serum-d30.mp4", dealId: jd.id, campaignId: c2.id, creator: "Jules F.", notes: "Reused in retargeting set" });
    s.business.performance.push({ id: S.uid("pf"), sample: true, label: "Serum diary ads", campaignId: c2.id, period: "Last 30 days", source: "Manually reported", usableAssets: 3, adSpendCents: 120000, revenueCents: 312000 });

    var ff = s.deals.filter(function (d) { return d.sample && d.business.name === "FormFit"; })[0];
    s.creator.brands.push(
      { id: S.uid("br"), sample: true, name: "Fern & Field", contact: "Partnerships team", stage: "Negotiating", potentialCents: 0, followUp: dd(1), preferred: true, notes: "Countered at $600 + $150 licensing", outreach: [{ date: dd(-1), note: "Sent version 2 with licensing priced separately" }] },
      { id: S.uid("br"), sample: true, name: "Saffron & Co", contact: "", stage: "Won", potentialCents: 0, followUp: "", preferred: true, notes: "", outreach: [] },
      { id: S.uid("br"), sample: true, name: "Habitual", contact: "Growth lead", stage: "Pitched", potentialCents: 39000, followUp: dd(-1), preferred: false, notes: "Pitched 2 onboarding videos", outreach: [{ date: dd(-8), note: "Sent pitch with 2 sample hooks" }] },
      { id: S.uid("br"), sample: true, name: "Linen Lab", contact: "", stage: "To pitch", potentialCents: 25000, followUp: dd(4), preferred: false, notes: "", outreach: [] });
    s.creator.services.push(
      { id: S.uid("sv"), sample: true, name: "Single UGC video", priceCents: 25000, deliverables: "One 15–30 s vertical video, edited, captions", turnaroundDays: 7, revisions: 2, licensing: "3 months paid usage +$100", active: true },
      { id: S.uid("sv"), sample: true, name: "Three-video package", priceCents: 65000, deliverables: "Three vertical videos with two hook variants each", turnaroundDays: 10, revisions: 2, licensing: "3 months paid usage +$250", active: true },
      { id: S.uid("sv"), sample: true, name: "Raw footage add-on", priceCents: 8000, deliverables: "All usable raw clips from the shoot", turnaroundDays: 2, revisions: 0, licensing: "", active: true });
    s.creator.content.push(
      { id: S.uid("ct"), sample: true, title: "Kettle morning routine, hook A/B", kind: "sponsored", platform: "TikTok", stage: "edit", due: dd(4), postedOn: "", dealId: shared.id, notes: "" },
      { id: S.uid("ct"), sample: true, title: "Workout bands reshoot", kind: "sponsored", platform: "Instagram", stage: "film", due: dd(2), postedOn: "", dealId: ff.id, notes: "" },
      { id: S.uid("ct"), sample: true, title: "Small-desk reset", kind: "organic", platform: "Instagram", stage: "script", due: dd(6), postedOn: "", dealId: "", notes: "" },
      { id: S.uid("ct"), sample: true, title: "What I charge and why", kind: "organic", platform: "", stage: "idea", due: "", postedOn: "", dealId: "", notes: "" },
      { id: S.uid("ct"), sample: true, title: "Sunday pantry tour", kind: "organic", platform: "TikTok", stage: "posted", due: "", postedOn: dd(-3), dealId: "", notes: "" });
    s.creator.templates.push(
      { id: S.uid("tp"), sample: true, kind: "Script", name: "Problem, product, proof", body: "Hook (0–3 s): the problem in one line.\nShow (3–10 s): the product solving it on camera.\nProof (10–20 s): one specific result.\nClose: what to do next." },
      { id: S.uid("tp"), sample: true, kind: "Caption", name: "Honest review", body: "I tried [product] for [time]. Here's what changed: [result]. #ad" });
    saveAndRender("Sample records loaded. Remove them any time from the banner.");
  }

  root.CC = {
    /* Called by the app router for #/workspace/<module>[/<record>]. */
    render: function (el, r, k, id) {
      if (!S.state) S.load();
      if (mount !== el) { mount = el; el.addEventListener("click", onClick); el.addEventListener("input", onInput); }
      role = r === "creator" ? "creator" : "business"; key = k; sub = id || "";
      render();
    },
    refresh: function () { render(); }
  };
})(window);
