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
  /* Editorial header: kicker, one headline, a standfirst that carries the argument, and a dateline. */
  function head(title, standfirst, actions, opts) {
    opts = opts || {};
    return '<header class="ccx-head"><div class="ccx-head-text">' + (opts.kicker ? '<p class="ccx-kicker">' + esc(opts.kicker) + "</p>" : "") + "<h1>" + esc(title) + "</h1>" + (standfirst ? '<p class="ccx-sub">' + esc(standfirst) + "</p>" : "") +
      (opts.byline ? '<p class="ccx-byline">' + esc(opts.byline) + "</p>" : "") + "</div>" + (actions ? '<div class="ccx-actions">' + actions + "</div>" : "") + "</header>";
  }
  function dateline() { return "Updated " + U.date(S.today()) + " · from records saved in this browser"; }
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
    var hasSample = st().deals.some(function (d) { return d.sample; }) || ["brands", "services", "content", "templates", "social"].some(function (k) { return (st().creator[k] || []).some(function (x) { return x.sample; }); }) || ["campaigns", "roster", "assets", "performance"].some(function (k) { return st().business[k].some(function (x) { return x.sample; }); });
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
  /* Studio profile, creator: identity on the cover; "Needs you" and "Coming up" in the main column; money, audience,
     licences and capacity in the sidebar. Every item comes from a saved record. */
  function creatorEvents() {
    var list = deals(), c = st().creator, inv = allInvoices(list), ev = [];
    inv.forEach(function (x) {
      if (x.i.confirmedOn) return;
      var who = x.d.business.name;
      if (x.i.reportedOn) ev.push({ at: x.i.reportedOn, kind: "Payment", who: who, text: who + " reports paying " + x.i.number, meta: S.fmt(x.i.amountCents) + " · confirm when it arrives in your account", href: D.dealHref(role, x.d.id), cta: "Confirm" });
      else if (within(x.i.dueOn, 7)) { var late = S.daysUntil(x.i.dueOn) < 0, ch = D.chaseStep(x.i); ev.push({ at: x.i.dueOn, kind: late ? "Overdue" : "Invoice", who: who, text: late ? who + " hasn't paid " + x.i.number : x.i.number + " is due from " + who, meta: S.fmt(x.i.amountCents) + (late ? " · " + plural(-S.daysUntil(x.i.dueOn), "day") + " overdue" + (ch ? " · day-" + ch.day + " reminder ready" : "") : " · due " + U.rel(x.i.dueOn)), href: "#/workspace/earnings/" + x.i.id, cta: late ? "Send reminder" : "View" }); }
    });
    list.forEach(function (d) {
      var a = S.agreed(d), p = S.pending(d), k = S.status(d).key, r = S.rights(d), L = S.latestDraft(d), who = d.business.name;
      if (k === "completed" && !S.collaborationReviews(d).creator) ev.push({ at:S.approvedOn(d)||S.today(),kind:"Collaboration review",who:who,text:"Review your collaboration with "+who,meta:d.title+" · completed work and confirmed payment",href:D.dealHref(role,d.id),cta:"Write review" });
      if (p && !p.accepted.creator && !d.closed) ev.push({ at: p.proposedOn, kind: "Offer", who: who, text: who + " sent an offer: " + d.title, meta: "Version " + p.n + " · " + S.fmt(S.termsTotal(p.terms)) + " · waiting for your answer", href: D.dealHref(role, d.id), cta: "Review offer" });
      if (!d.closed && k !== "completed") {
        S.milestones(d).forEach(function(m) {
          if (m.completedAt || (!m.blockedReason && (m.owner !== "creator" || !within(m.due,14)))) return;
          ev.push({at:m.due,kind:m.blockedReason?"Milestone blocked":"Milestone",who:who,text:m.title,meta:(m.owner==="creator"?"Your task":"Business task")+" · "+d.title+(m.blockedReason?" · "+m.blockedReason:" · due "+U.rel(m.due)),href:D.dealHref(role,d.id),cta:"Open workroom"});
        });
        d.drafts.forEach(function(v) {
          var open=S.reviewNotes(v).filter(function(n){return !n.addressedAt&&!n.resolvedAt;});
          if(open.length) ev.push({at:S.today(),kind:"Review feedback",who:who,text:plural(open.length,"comment")+" to address on draft "+v.n,meta:d.title,href:D.dealHref(role,d.id),cta:"Review feedback"});
        });
      }
      if (k === "revisions") ev.push({ at: L.decidedOn, kind: "Revisions", who: who, text: who + " asked for a revision", meta: L.feedback ? "“" + L.feedback + "”" : "See draft " + L.n, href: D.dealHref(role, d.id), cta: "Open" });
      if (a && (k === "production" || k === "revisions") && within(a.terms.deadline, 14)) ev.push({ at: a.terms.deadline, kind: "Delivery", who: who, text: d.title + " due to " + who, meta: "Final delivery " + U.rel(a.terms.deadline) + (L ? " · draft " + L.n + " " + (L.status === "pending" ? "in review" : L.status) : ""), href: D.dealHref(role, d.id), cta: "Open" });
      if (r && r.end && r.daysLeft >= 0 && r.daysLeft <= 30) ev.push({ at: r.end, kind: "Rights", who: who, text: who + "'s licence ends " + U.rel(r.end), meta: d.title + " · a renewal is new income", href: D.dealHref(role, d.id), cta: "Propose renewal" });
    });
    c.content.forEach(function (x) { if (x.stage !== "posted" && x.due && within(x.due, 14)) ev.push({ at: x.due, kind: "Content", who: x.platform || "Post", text: x.title, meta: stageName(x.stage) + (x.kind === "sponsored" ? " · sponsored" : " · organic"), href: "#/workspace/content", cta: "Planner" }); });
    c.brands.forEach(function (b) { if (b.followUp && within(b.followUp, 7) && b.stage !== "Won" && b.stage !== "Lost") ev.push({ at: b.followUp, kind: "Follow-up", who: b.name, text: "Follow up with " + b.name, meta: b.stage + (b.notes ? " · " + b.notes : ""), href: "#/workspace/relationships", cta: "Brands" }); });
    ev.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    return ev;
  }
  function creatorPulse() {
    var ev = creatorEvents(), t = moneyTotals(deals());
    var dueWeek = ev.filter(function (e) { return (e.kind === "Delivery" || e.kind === "Content") && within(e.at, 7) && S.daysUntil(e.at) >= 0; }).length;
    var offers = ev.filter(function (e) { return e.kind === "Offer"; }).length;
    return { ev: ev, t: t, dueWeek: dueWeek, offers: offers, line: [t.overdue ? S.fmt(t.overdue) + " is overdue" : "", plural(dueWeek, "delivery").replace("deliverys", "deliveries") + " this week", offers ? plural(offers, "offer") + " waiting" : ""].filter(Boolean).join(" · ") };
  }
  function eventRow(e) {
    return '<li class="ccx-post"><span class="ccx-avatar" aria-hidden="true">' + esc(initials(e.who)) + '</span><div><p class="ccx-kicker">' + esc(e.kind) + " · " + esc(U.date(e.at).replace(/, \d{4}$/, "")) + '</p><a href="' + esc(e.href) + '">' + esc(e.text) + '</a><p class="ccx-muted">' + esc(e.meta) + '</p></div><a class="ccx-btn small' + (e.kind === "Overdue" || e.kind === "Offer" || e.kind === "Payment" ? "" : " ghost") + '" href="' + esc(e.href) + '">' + esc(e.cta) + "</a></li>";
  }
  function creatorOverview() {
    var P = creatorPulse(), ev = P.ev, t = P.t, c = st().creator, inv = allInvoices(deals());
    var urgent = ["Overdue", "Offer", "Revisions", "Payment", "Milestone blocked", "Review feedback", "Collaboration review"];
    var needs = ev.filter(function (e) { return urgent.indexOf(e.kind) > -1 || S.daysUntil(e.at) < 0; });
    var next = ev.filter(function (e) { return needs.indexOf(e) < 0; });
    cover.title = "Your studio, " + st().people.creator;
    var h = '<div class="ccx-cols"><div class="ccx-main">';
    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Needs you</h2>' + U.btn("New deal", "new-deal", {}, "small") + "</header>" + (needs.length ? '<ol class="ccx-posts">' + needs.map(eventRow).join("") + "</ol>" : '<p class="ccx-empty">Nothing needs you right now. Offers, revision requests, overdue invoices and reported payments appear here.</p>') + "</section>";
    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Coming up</h2><a href="#/workspace/content">Content Planner</a></header>' + (next.length ? '<ol class="ccx-posts">' + next.map(eventRow).join("") + "</ol>" : '<p class="ccx-empty">Nothing dated in the next two weeks. Add content in the Content Planner or a deal when you apply.</p>') + "</section>";
    var posted = c.content.filter(function (x) { return x.stage === "posted"; }).sort(function (a, b) { return (a.postedOn || "") < (b.postedOn || "") ? 1 : -1; }).slice(0, 4);
    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Recent work</h2><a href="#/workspace/content">All work</a></header>' + (posted.length ? '<div class="ccx-work">' + posted.map(function (x) { var d = x.dealId ? D.find(x.dealId) : null; return '<figure><div class="ccx-frame" aria-hidden="true">' + esc((x.platform || "Post").toUpperCase()) + "</div><figcaption><b>" + esc(x.title) + "</b>" + tag(x) + '<span class="ccx-muted">' + esc((d ? "For " + d.business.name : x.kind === "sponsored" ? "Sponsored" : "Organic") + (x.postedOn ? " · " + U.date(x.postedOn).replace(/, \d{4}$/, "") : "")) + "</span></figcaption></figure>"; }).join("") + "</div>" : '<p class="ccx-empty">Nothing posted yet. Content you move to Posted builds your portfolio here.</p>') + "</section>";
    h += '</div><aside class="ccx-side">';
    var received = sum(inv.filter(function (x) { return monthKey(x.i.confirmedOn) === monthKey(S.today()); }).map(function (x) { return x.i; }), "amountCents");
    h += '<section class="ccx-card"><p class="ccx-kicker">Received this month</p><p class="ccx-big">' + S.fmt(received) + '</p><p class="ccx-muted">Counted only when you confirm it arrived.</p>' + ledger([
      ["Invoiced, unpaid", t.overdue ? S.fmt(t.overdue) + " overdue" : "Nothing overdue", t.open],
      ["Reported paid", "Brand says it paid", t.reported],
      ["Contracted, not invoiced", "Ready to invoice", t.notInvoiced],
      ["Potential", "Offers and leads", t.potential + sum(c.brands.filter(function (b) { return b.stage !== "Won" && b.stage !== "Lost"; }), "potentialCents")]
    ]) + '<p class="ccx-card-foot"><a href="#/workspace/earnings">Earnings and invoices</a></p></section>';
    var snaps = (c.social || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }), seen = {};
    var acct = snaps.filter(function (x) { if (seen[x.platform]) return false; seen[x.platform] = 1; return true; });
    h += '<section class="ccx-card"><p class="ccx-kicker">Audience · entered by you</p>' + (acct.length ? '<dl class="ccx-ledger ccx-plain">' + acct.map(function (x) { return "<div><dt>" + esc(x.platform) + "<span>" + esc(U.date(x.date)) + "</span></dt><dd>" + (x.followers || 0).toLocaleString("en-US") + (x.views ? " · " + (x.engagements / x.views * 100).toFixed(1) + "%" : "") + "</dd></div>"; }).join("") + "</dl>" : '<p class="ccx-empty">No social stats yet.</p>') + '<p class="ccx-card-foot"><a href="#/workspace/analytics">Analytics and media kit</a></p></section>';
    var lic = deals().map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.r.end && x.r.daysLeft >= 0 && x.r.daysLeft <= 60; }).sort(function (a, b) { return a.r.end < b.r.end ? -1 : 1; });
    h += '<section class="ccx-card"><p class="ccx-kicker">Licences ending</p>' + (lic.length ? '<dl class="ccx-ledger ccx-plain">' + lic.map(function (x) { return "<div><dt>" + dealLink(x.d, x.d.business.name) + "<span>" + esc(x.d.title) + "</span></dt><dd>" + esc(U.rel(x.r.end)) + "</dd></div>"; }).join("") + "</dl>" : '<p class="ccx-empty">No licences end in the next 60 days.</p>') + "</section>";
    h += '<section class="ccx-card"><p class="ccx-kicker">Capacity this week</p><p class="ccx-big">' + P.dueWeek + " of " + c.capacityPerWeek + '</p><p class="ccx-muted">' + (P.dueWeek > c.capacityPerWeek ? "Over capacity. Move a date or say no to new work." : "Deliveries and content due in the next 7 days.") + "</p>" + U.btn("Change capacity", "cap-edit", {}, "small ghost") + "</section>";
    return h + "</aside></div>";
  }
  /* A money ledger: label, explanation, amount. Used only in the creator layout. */
  function ledger(rows) {
    return '<dl class="ccx-ledger">' + rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "<span>" + esc(r[1]) + "</span></dt><dd>" + S.fmt(r[2]) + "</dd></div>"; }).join("") + "</dl>";
  }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function sum(arr, k) { return arr.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); }

  /* ---------- Content Planner ---------- */
  var STAGES = [["idea", "Idea"], ["script", "Scripting"], ["film", "Filming"], ["edit", "Editing"], ["ready", "Ready to post"], ["posted", "Posted"]];
  function stageName(k) { var s = STAGES.filter(function (x) { return x[0] === k; })[0]; return s ? s[1] : k; }
  /* Creator layout: content as one dated timeline, then the idea bank, then posted work as a portfolio. */
  function contentPlanner() {
    var c = st().creator, f = filt("kind", "all");
    var items = c.content.filter(function (x) { return f === "all" || x.kind === f; });
    var h = head("Content Planner", "What must I make, and by when? Sponsored and organic work on one timeline, newest deadline first.", U.btn("Add content", "content-add") + U.btn("Add template", "tpl-add", {}, "ghost"), { byline: dateline() });
    h += U.filterBar("kind", [["all", "All"], ["sponsored", "Sponsored"], ["organic", "Organic"]], f);
    var work = items.filter(function (x) { return x.stage !== "posted" && x.stage !== "idea"; }).sort(function (a, b) { return (a.due || "9999") < (b.due || "9999") ? -1 : 1; });
    h += '<section class="ccx-section"><h2>In production</h2>' + (work.length ? '<ol class="ccx-timeline">' + work.map(function (x) {
      var d = x.dealId ? D.find(x.dealId) : null, i = STAGES.findIndex(function (s) { return s[0] === x.stage; });
      return '<li><time' + (x.due ? ' datetime="' + esc(x.due) + '"' : "") + ">" + (x.due ? esc(U.date(x.due).replace(/, \d{4}$/, "")) + "<span" + (S.daysUntil(x.due) < 0 ? ' class="late"' : "") + ">" + esc(U.rel(x.due)) + "</span>" : "No date") + '</time><div><p class="ccx-kicker">' + esc(stageName(x.stage)) + (x.kind === "sponsored" ? " · Sponsored" : "") + "</p><b>" + esc(x.title) + "</b>" + tag(x) +
        '<p class="ccx-muted">' + esc(x.platform || "") + (d ? (x.platform ? " · " : "") + "Deal: " + dealLink(d) : "") + "</p>" +
        '<div class="ccx-item-acts">' + U.btn("Move to " + STAGES[i + 1][1], "content-next", { id: x.id }, "small ghost") + U.btn("Edit", "content-edit", { id: x.id }, "small ghost") + "</div></div></li>";
    }).join("") + "</ol>" : '<p class="ccx-empty">Nothing in production. Move an idea forward or add content.</p>') + "</section>";
    var ideas = items.filter(function (x) { return x.stage === "idea"; });
    h += '<section class="ccx-section"><h2>Idea bank</h2>' + (ideas.length ? '<ul class="ccx-list">' + ideas.map(function (x) { return "<li><span><b>" + esc(x.title) + "</b>" + tag(x) + (x.notes ? '<span class="ccx-muted"> · ' + esc(x.notes) + "</span>" : "") + "</span><span>" + U.btn("Start scripting", "content-next", { id: x.id }, "small ghost") + U.btn("Edit", "content-edit", { id: x.id }, "small ghost") + "</span></li>"; }).join("") + "</ul>" : '<p class="ccx-empty">Your idea bank is empty.</p>') + "</section>";
    var posted = items.filter(function (x) { return x.stage === "posted"; }).sort(function (a, b) { return (a.postedOn || "") < (b.postedOn || "") ? 1 : -1; });
    h += '<section class="ccx-section"><h2>Posted work</h2><p class="ccx-muted">Your portfolio of record. Views are not shown because no social account is connected.</p>' + (posted.length ? '<div class="ccx-portfolio">' + posted.map(function (x) {
      var d = x.dealId ? D.find(x.dealId) : null;
      return '<figure><div class="ccx-frame" aria-hidden="true">' + esc((x.platform || "Post").toUpperCase()) + "</div><figcaption><b>" + esc(x.title) + "</b>" + tag(x) + '<span class="ccx-muted">' + esc([x.kind === "sponsored" ? "Sponsored" : "Organic", x.postedOn ? "posted " + U.date(x.postedOn) : ""].filter(Boolean).join(" · ")) + "</span>" + (d ? "<span>For " + dealLink(d, d.business.name) + "</span>" : "") + U.btn("Edit", "content-edit", { id: x.id }, "small ghost") + "</figcaption></figure>";
    }).join("") + "</div>" : '<p class="ccx-empty">Nothing posted yet. Items you move to Posted appear here.</p>') + "</section>";
    h += '<section class="ccx-section"><h2>Script and caption templates</h2>' + (c.templates.length ? c.templates.map(function (t) { return '<article class="ccx-tpl"><p class="ccx-kicker">' + esc(t.kind) + "</p><b>" + esc(t.name) + "</b>" + tag(t) + '<pre class="ccx-pre">' + esc(t.body) + '</pre><div class="ccx-item-acts">' + U.btn("Copy", "tpl-copy", { id: t.id }, "small ghost") + U.btn("Edit", "tpl-edit", { id: t.id }, "small ghost") + U.btn("Remove", "tpl-remove", { id: t.id }, "small ghost") + "</div></article>"; }).join("") : '<p class="ccx-empty">No templates yet. Save the hooks and caption structures you reuse.</p>') + "</section>";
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
  /* Creator layout: applications as a list with status, then a deals ledger with fee, status, invoice and paid date. */
  function creatorDeals() {
    var q = (filters[role + ":q"] || "").toLowerCase();
    var list = deals().filter(function (d) { return !q || (d.title + " " + d.business.name).toLowerCase().indexOf(q) > -1; });
    var open = list.filter(function (d) { return !S.agreed(d) && !d.closed; });
    var booked = list.filter(function (d) { return S.agreed(d) || d.closed; });
    var h = head("My Deals", "Where can I find paid work, and is it moving? Applications and offers first, then every booked deal as a ledger.", U.btn("New deal", "new-deal"), { byline: dateline() });
    h += '<input class="ccx-search" type="search" placeholder="Search by title or brand" aria-label="Search deals" value="' + esc(filters[role + ":q"] || "") + '" data-search="q">';
    h += '<section class="ccx-section"><h2>Applications and offers</h2>' + (open.length ? '<ul class="ccx-list">' + open.map(function (d) {
      var p = S.pending(d), s = S.status(d);
      return "<li><span>" + dealLink(d) + tag(d) + '<span class="ccx-muted">' + esc(d.business.name) + " · " + esc(p ? S.fmt(S.termsTotal(p.terms)) + " proposed" : "no terms yet") + " · " + esc(p ? (p.accepted.creator ? "waiting for " + d.business.name : "waiting for you") : "") + "</span></span>" + U.pill(s.label, s.key) + "</li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">' + (q ? "No applications match." : "No open applications or offers. Add one when you apply or a brand invites you.") + "</p>") + "</section>";
    h += '<section class="ccx-section"><h2>Deals ledger</h2>' + U.table([{ label: "Deal" }, { label: "Fee", num: true }, { label: "Status" }, { label: "Invoice" }, { label: "Paid" }], booked.map(function (d) {
      var s = S.status(d), m = S.money(d), last = d.invoices[d.invoices.length - 1], paid = d.invoices.map(function (i) { return i.confirmedOn; }).filter(Boolean).sort().pop();
      return [dealLink(d) + tag(d) + '<div class="ccx-muted">' + esc(d.business.name) + "</div>", S.fmt(m.contracted), U.pill(s.label, s.key), last ? esc(last.number) + '<div class="ccx-muted">' + esc(last.confirmedOn ? "received" : last.reportedOn ? "reported paid" : S.daysUntil(last.dueOn) < 0 ? "overdue" : "due " + U.date(last.dueOn)) + "</div>" : '<span class="ccx-muted">Not invoiced</span>', paid ? esc(U.date(paid)) : "—"];
    }), q ? "No deals match." : "No booked deals yet. A deal joins the ledger once you and the brand accept the same terms.") + "</section>";
    return h;
  }
  /* Business layout: the pipeline as a band across the page, then a dense table. */
  function band() {
    var list = deals();
    return '<nav class="ccx-band" aria-label="Deal pipeline">' + GROUPS.map(function (g) {
      var ds = list.filter(function (d) { return g[2].indexOf(S.status(d).key) > -1; });
      var amt = ds.reduce(function (t, d) { var m = S.money(d); return t + (g[0] === "open" ? m.potential : m.contracted); }, 0);
      var on = key === "manage-deals" && filt("group", "all") === g[0];
      return '<button type="button" data-act="band" data-value="' + g[0] + '" aria-pressed="' + on + '"><span class="ccx-band-label">' + esc(g[1]) + '</span><span class="ccx-band-n">' + ds.length + '</span><span class="ccx-band-amt">' + (g[0] === "closed" ? "&nbsp;" : S.fmt(amt) + (g[0] === "open" ? " proposed" : "")) + "</span></button>";
    }).join("") + "</nav>";
  }
  function dealList() {
    if (role === "creator") return creatorDeals();
    var f = filt("group", "all"), q = (filters[role + ":q"] || "").toLowerCase();
    var list = deals().filter(function (d) {
      var k = S.status(d).key, g = GROUPS.filter(function (x) { return x[2].indexOf(k) > -1; })[0];
      return (f === "all" || (g && g[0] === f)) && (!q || (d.title + " " + them(d)).toLowerCase().indexOf(q) > -1);
    });
    var h = head("Manage Deals", "Every negotiation, Digital Handshake, milestone and payment obligation, from offer to repeat hire.", U.btn("New offer", "new-deal"));
    h += band();
    h += '<div class="ccx-toolbar">' + U.filterBar("group", [["all", "All stages"]].concat(GROUPS.map(function (g) { return [g[0], g[1]]; })), f) + '<input class="ccx-search" type="search" placeholder="Search by title or creator" aria-label="Search deals" value="' + esc(filters[role + ":q"] || "") + '" data-search="q"></div>';
    h += U.table([{ label: "Deal and creator" }, { label: "Campaign" }, { label: "Stage" }, { label: "Next step" }, { label: "Committed", num: true }, { label: "Delivery" }], list.map(function (d) {
      var s = S.status(d), m = S.money(d), a = S.agreed(d), p = S.pending(d), ns = D.nextStep(d, role), c = campaignOf(d.campaignId);
      return [dealLink(d) + tag(d) + '<div class="ccx-muted">' + esc(them(d)) + "</div>", c ? esc(c.name) : "—", U.pill(s.label, s.key), esc(ns.text), a ? S.fmt(m.contracted) : '<span class="ccx-muted">' + (p ? S.fmt(S.termsTotal(p.terms)) + " proposed" : "—") + "</span>", a && a.terms.deadline ? esc(U.date(a.terms.deadline)) : "—"];
    }), deals().length ? "No deals match this filter." : "No deals yet. Send an offer to a creator to start one.");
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

  /* Creator layout: money as a ledger. Invoice details, then invoices with their chase step, then income received. */
  function earnings() {
    var list = deals(), t = moneyTotals(list), inv = allInvoices(list), f = filt("inv", "all"), pf = D.profile();
    var rows = inv.filter(function (x) {
      var i = x.i; if (f === "open") return !i.reportedOn && !i.confirmedOn; if (f === "overdue") return !i.reportedOn && !i.confirmedOn && S.daysUntil(i.dueOn) < 0;
      if (f === "reported") return i.reportedOn && !i.confirmedOn; if (f === "received") return !!i.confirmedOn; return true;
    }).sort(function (a, b) { return a.i.dueOn < b.i.dueOn ? 1 : -1; });
    var months = lastMonths(6).map(function (m) { return { label: monthName(m), short: monthName(m, true), value: inv.filter(function (x) { return monthKey(x.i.confirmedOn) === m; }).reduce(function (s, x) { return s + x.i.amountCents; }, 0) }; });
    var h = head(t.overdue ? S.fmt(t.overdue) + " is overdue" + (t.open + t.reported > t.overdue ? ", " + S.fmt(t.open + t.reported) + " in all still to arrive" : "") : t.open + t.reported ? S.fmt(t.open + t.reported) + " still to arrive" : "Who owes you money", "Expected, contracted, invoiced and received income are kept apart. Figures are before tax. Nearly half of influencers surveyed by Lumanu in 2024 said they had been paid late that year, so every overdue invoice gets a dated reminder step.", U.btn("Export CSV", "inv-export", {}, "ghost"), { byline: dateline() });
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
      '<dl class="ccx-ledger ccx-plain"><div><dt>Legal name</dt><dd>' + esc(pf.legalName || "—") + "</dd></div><div><dt>Address</dt><dd>" + esc(pf.address || "—") + "</dd></div><div><dt>Tax ID</dt><dd>" + esc(pf.taxId || "—") + "</dd></div><div><dt>How to pay you</dt><dd>" + esc(pf.payment || "—") + "</dd></div><div><dt>Late-payment terms</dt><dd>" + esc(pf.lateFee || "None stated") + "</dd></div><div><dt>Default tax rate</dt><dd>" + esc((pf.taxRate || "0") + "%") + "</dd></div></dl>" +
      U.btn("Edit invoice details", "profile-edit", {}, "ghost") + "</section>";
    h += '<section class="ccx-section"><h2>Invoices</h2>' + U.filterBar("inv", [["all", "All"], ["open", "Unpaid"], ["overdue", "Overdue"], ["reported", "Reported paid"], ["received", "Received"]], f);
    h += rows.length ? '<ul class="ccx-list ccx-invlist">' + rows.map(function (x) {
      var i = x.i, step = D.chaseStep(i), s = i.confirmedOn ? U.pill("Received " + U.date(i.confirmedOn), "completed") : i.reportedOn ? U.pill("Reported paid " + U.date(i.reportedOn), "review") : S.daysUntil(i.dueOn) < 0 ? U.pill("Overdue " + U.rel(i.dueOn).replace(" ago", ""), "warn") : U.pill("Due " + U.rel(i.dueOn));
      return '<li><span><a href="#/workspace/earnings/' + esc(i.id) + '"><b>' + esc(i.number) + "</b></a> · " + esc(x.d.business.name) + tag(x.d) + '<span class="ccx-muted">' + esc(i.kind + " · " + x.d.title + " · due " + U.date(i.dueOn) + ((i.chase || []).length ? " · reminders sent: day " + i.chase.map(function (c) { return c.day; }).join(", ") : "")) + "</span></span>" +
        '<span class="ccx-inv-amt">' + S.fmt(D.gross(i)) + "</span>" + s + '<span class="ccx-item-acts">' + (step ? U.btn("Day-" + step.day + " reminder", "inv-chase", { id: x.d.id, inv: i.id }, "small ghost") : "") + (!i.confirmedOn ? U.btn("Confirm receipt", "inv-confirm", { id: x.d.id, inv: i.id }, "small ghost") : "") + "</span></li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">' + (inv.length ? "No invoices match this filter." : "No invoices yet. Create one from a deal once its terms are accepted.") + "</p>";
    h += "</section>";
    h += '<section class="ccx-section"><h2>Income received</h2><p class="ccx-muted">Only payments you confirmed. Reported payments are not counted until you confirm them.</p>' + U.bars(months, S.fmt) +
      '<details class="ccx-history"><summary>Show as a table</summary>' + U.table([{ label: "Month" }, { label: "Received", num: true }], months.map(function (m) { return [esc(m.label), S.fmt(m.value)]; })) + "</details></section>";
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
    if (!f || !f.d[role].local) return head("Invoice not found", "It may have been removed, or it belongs to the other workspace.", '<a class="ccx-btn ghost" href="#/workspace/' + key + '">Back</a>');
    var h = '<a class="ccx-back" href="#/workspace/' + key + '">← ' + (role === "creator" ? "Earnings and Invoices" : "Budget and Payments") + "</a>";
    h += '<div class="ccx-actions ccx-doc-actions">' + U.btn("Download PDF", "inv-pdf", { inv: id }) + U.btn("Print", "inv-print", { inv: id }, "ghost") + U.btn("Download HTML", "inv-download", { inv: id }, "ghost") + U.btn("Copy as text", "inv-copy", { inv: id }, "ghost") + '<a class="ccx-btn ghost" href="' + D.dealHref(role, f.d.id) + '">Open deal</a></div>';
    return h + D.invoiceDoc(f.d, f.i);
  }
  function invoiceHTML(id) {
    var f = D.findInvoice(id), css = "body{font:14px/1.5 Inter,system-ui,sans-serif;color:#20282C;background:#F5F8F7;max-width:720px;margin:32px auto;padding:0 24px}h2{font:600 28px Newsreader,Georgia,serif;color:#123B40;margin:0 0 8px}header{display:flex;justify-content:space-between;gap:24px;border-bottom:1px solid #c9d0cf;padding-bottom:16px;margin-bottom:16px}dl{margin:0}dl div{display:flex;gap:12px;justify-content:space-between}dt{color:#4a5356}dd{margin:0}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{text-align:left;padding:8px 0;border-bottom:1px solid #c9d0cf}.num{text-align:right}.ccx-kicker{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#123B40;margin:16px 0 4px}.ccx-muted{color:#4a5356;font-size:12px}.ccx-form-note{display:none}";
    return "<!doctype html><html><head><meta charset=\"utf-8\"><title>Invoice " + esc(f.i.number) + "</title><style>" + css + "</style></head><body>" + D.invoiceDoc(f.d, f.i) + "</body></html>";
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

  /* Creator analytics: business numbers from your records, then social stats you enter or import, then a media kit. */
  function analytics() {
    var list = deals(), inv = allInvoices(list), c = st().creator;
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
    var lic = agreedDeals.reduce(function (t, d) { return t + S.agreed(d).terms.usageFeeCents; }, 0), tot = agreedDeals.reduce(function (t, d) { return t + S.money(d).contracted; }, 0);
    var figs = [
      ["Application conversion", rate(appsWon.length, apps.length, "applications")],
      ["Invitations accepted", rate(invsWon.length, invs.length, "invitations")],
      ["Average collaboration value", { value: avg, note: agreedDeals.length + " agreed deals" }],
      ["Licensing share of income", tot && agreedDeals.length >= MIN_SAMPLE ? { value: Math.round(lic / tot * 100) + "%", note: S.fmt(lic) + " of " + S.fmt(tot) + " contracted" } : { value: "Not enough history", note: agreedDeals.length + " of " + MIN_SAMPLE + " agreed deals needed" }],
      ["Repeat-client rate", rate(repeatN, brandN, "brands")],
      ["On-time first drafts", rate(onTimeN, timed.length, "deals with a deadline and draft")],
      ["First-draft approval", rate(firstOk, firstDecided.length, "reviewed first drafts")],
      ["Median days to get paid", { value: median, note: paidDays.length + " confirmed invoices" }]
    ];
    var h = head("What your records say", "Business figures come from your deals and invoices; social figures come from numbers you enter or import. Every figure shows its sample, and nothing is estimated.", U.btn("Add social stats", "social-add") + U.btn("Import CSV", "social-import", {}, "ghost"), { byline: dateline() });
    h += '<section class="ccx-section"><h2>Your business</h2><dl class="ccx-ledger ccx-figs">' + figs.map(function (f) { return "<div><dt>" + esc(f[0]) + "<span>" + esc(f[1].note) + "</span></dt><dd>" + esc(f[1].value) + "</dd></div>"; }).join("") + "</dl></section>";
    /* social stats */
    var snaps = (c.social || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var platforms = Array.from(new Set(snaps.map(function (x) { return x.platform; })));
    h += '<section class="ccx-section"><h2>Social accounts</h2><p class="ccx-muted">Engagement rate here is (likes + comments + shares + saves) ÷ views for the posts you counted. Brands judge UGC creators on content quality as much as audience size, so these numbers support your portfolio rather than replace it.</p>';
    h += platforms.length ? platforms.map(function (p) {
      var ps = snaps.filter(function (x) { return x.platform === p; }), now = ps[0], prev = ps[1];
      var er = now.views ? (now.engagements / now.views * 100).toFixed(1) + "%" : "—", avgV = now.posts ? Math.round(now.views / now.posts).toLocaleString("en-US") : "—";
      var growth = prev && prev.followers ? (now.followers - prev.followers >= 0 ? "+" : "−") + Math.abs(now.followers - prev.followers).toLocaleString("en-US") + " since " + U.date(prev.date) : "First snapshot";
      return '<article class="ccx-social"><header><p class="ccx-kicker">' + esc(p) + '</p><span class="ccx-muted">' + esc(now.source) + " · " + esc(U.date(now.date)) + tag(now) + '</span></header><dl class="ccx-ledger ccx-plain"><div><dt>Followers<span>' + esc(growth) + "</span></dt><dd>" + (now.followers || 0).toLocaleString("en-US") + "</dd></div><div><dt>Average views per post<span>" + esc(now.posts + " posts counted") + "</span></dt><dd>" + avgV + "</dd></div><div><dt>Engagement rate<span>by views</span></dt><dd>" + er + "</dd></div>" + (now.audience ? "<div><dt>Audience<span>as you reported it</span></dt><dd>" + esc(now.audience) + "</dd></div>" : "") + "</dl>" +
        (ps.length > 1 ? '<details class="ccx-history"><summary>History (' + ps.length + " snapshots)</summary>" + U.table([{ label: "Date" }, { label: "Followers", num: true }, { label: "Views", num: true }, { label: "Engagement", num: true }, { label: "" }], ps.map(function (x) { return [esc(U.date(x.date)), (x.followers || 0).toLocaleString("en-US"), (x.views || 0).toLocaleString("en-US"), x.views ? (x.engagements / x.views * 100).toFixed(1) + "%" : "—", U.btn("Edit", "social-edit", { id: x.id }, "small ghost")]; })) + "</details>" : '<div class="ccx-item-acts">' + U.btn("Edit", "social-edit", { id: now.id }, "small ghost") + "</div>") + "</article>";
    }).join("") : '<p class="ccx-empty">No social stats yet. Copy the numbers from each app\'s own analytics, or import a CSV.</p>';
    h += '<div class="ccx-item-acts">' + U.btn("Download CSV template", "social-template", {}, "small ghost") + "</div>";
    h += '<details class="ccx-history"><summary>Why there is no automatic connection yet</summary><p>Live numbers need each platform\'s official access: the Instagram API with a professional account and Meta app review, the TikTok API for Business or Display API, and the YouTube Analytics API, each with sign-in consent. The access tokens must be stored on a server, which Creator Hub does not have yet. Until then, numbers are labelled as entered by you or imported.</p></details>';
    h += "</section>";
    /* media kit */
    h += '<section class="ccx-section"><h2>Media kit</h2><p class="ccx-muted">Assembled from your services, latest social stats and completed collaborations. Copy it into a pitch.</p><pre class="ccx-pre ccx-kit">' + esc(mediaKit()) + "</pre>" + U.btn("Copy media kit", "kit-copy", {}, "ghost") + "</section>";
    return h;
  }
  function mediaKit() {
    var c = st().creator, pf = D.profile(), lines = [];
    lines.push((pf.legalName || st().people.creator) + " · UGC creator");
    var snaps = (c.social || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }), seen = {};
    var acct = snaps.filter(function (x) { if (seen[x.platform]) return false; seen[x.platform] = 1; return true; });
    if (acct.length) { lines.push("", "Audience (" + acct.map(function (x) { return x.source.toLowerCase(); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ") + ")"); acct.forEach(function (x) { lines.push("- " + x.platform + ": " + (x.followers || 0).toLocaleString("en-US") + " followers, " + (x.posts ? Math.round(x.views / x.posts).toLocaleString("en-US") : "—") + " average views, " + (x.views ? (x.engagements / x.views * 100).toFixed(1) + "%" : "—") + " engagement (as of " + U.date(x.date) + ")" + (x.audience ? "; audience " + x.audience : "")); }); }
    var done = deals().filter(function (d) { return S.status(d).key === "completed"; });
    if (done.length) lines.push("", "Brands worked with: " + Array.from(new Set(done.map(function (d) { return d.business.name; }))).join(", "));
    var timed = deals().map(S.onTime).filter(function (x) { return x !== null; });
    if (timed.length >= MIN_SAMPLE) lines.push("First drafts delivered on time: " + timed.filter(Boolean).length + " of " + timed.length);
    var svc = c.services.filter(function (s) { return s.active; });
    if (svc.length) { lines.push("", "Packages"); svc.forEach(function (s) { lines.push("- " + s.name + ": " + S.fmt(s.priceCents) + ", " + s.turnaroundDays + "-day turnaround, " + s.revisions + " revisions" + (s.licensing ? "; " + s.licensing : "")); }); }
    if (lines.length === 1) lines.push("", "Add services, social stats or complete a collaboration to build your media kit.");
    return lines.join("\n");
  }
  function socialForm(x) {
    var c = st().creator; c.social = c.social || []; var isNew = !x;
    x = x || { platform: "Instagram", date: S.today(), followers: 0, posts: 0, views: 0, engagements: 0, audience: "", source: "Entered by you" };
    U.form(isNew ? "Add social stats" : "Edit social stats", "Copy these from the platform's own analytics for the same set of recent posts.", [
      { key: "platform", label: "Platform", type: "select", options: ["Instagram", "TikTok", "YouTube", "Facebook", "Pinterest", "Other"], value: x.platform, half: true },
      { key: "date", label: "As of", type: "date", value: x.date, required: true, half: true },
      { key: "followers", label: "Followers", type: "int", value: x.followers, half: true },
      { key: "posts", label: "Recent posts counted", type: "int", value: x.posts, half: true },
      { key: "views", label: "Total views on those posts", type: "int", value: x.views, half: true },
      { key: "engagements", label: "Likes + comments + shares + saves", type: "int", value: x.engagements, half: true },
      { key: "audience", label: "Top audience (optional)", type: "text", value: x.audience, help: "From the platform's audience tab, for example: 68% women, 25–34, top country US." }
    ], "Save", function (v) {
      if (v.engagements > 0 && !v.views) return "Enter the views for those posts so engagement rate can be calculated.";
      if (v.posts === 0 && v.views > 0) return "Enter how many posts those views came from.";
      if (isNew) c.social.unshift(Object.assign({ id: S.uid("so"), source: "Entered by you" }, v)); else Object.assign(x, v);
      saveAndRender("Saved.");
    });
    if (!isNew) addRemove(function () { crudRemove(c.social, x.id); saveAndRender("Removed."); });
  }
  var SOCIAL_COLS = ["date", "platform", "followers", "posts", "views", "engagements", "audience"];
  function importSocial(text) {
    var c = st().creator; c.social = c.social || [];
    var rows = text.replace(/\r/g, "").split("\n").filter(function (l) { return l.trim(); });
    if (!rows.length) return U.toast("The file is empty.");
    var headCols = rows[0].toLowerCase().split(",").map(function (s) { return s.trim(); });
    if (SOCIAL_COLS.slice(0, 6).some(function (k) { return headCols.indexOf(k) < 0; })) return U.toast("Use the template columns: " + SOCIAL_COLS.join(", ") + ".");
    var ok = [], bad = [];
    rows.slice(1).forEach(function (line, n) {
      var cells = line.split(","), o = {};
      headCols.forEach(function (k, i) { o[k] = (cells[i] || "").trim(); });
      var nums = ["followers", "posts", "views", "engagements"].every(function (k) { return /^\d+$/.test(o[k]); });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date) || !o.platform || !nums) { bad.push(n + 2); return; }
      ok.push({ id: S.uid("so"), date: o.date, platform: o.platform, followers: +o.followers, posts: +o.posts, views: +o.views, engagements: +o.engagements, audience: o.audience || "", source: "Imported from CSV" });
    });
    c.social = ok.concat(c.social);
    saveAndRender("Imported " + ok.length + " rows" + (bad.length ? "; skipped line " + bad.join(", ") + " (check the date and numbers)" : "") + ".");
  }
  function rightsView() {
    var all = deals().map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.d.closed !== "cancelled"; });
    function usage(t) { return [t.usageOrganic ? "Organic" : "", t.usagePaid ? "Paid ads" : "", t.whitelisting ? "Whitelisting" : ""].filter(Boolean).join(", ") || "No usage granted"; }
    if (role === "creator") {
      /* Creator layout: a dated list, soonest expiry first, each with what it protects. */
      var dated = all.filter(function (x) { return x.r.end; }).sort(function (a, b) { return a.r.end < b.r.end ? -1 : 1; });
      var waiting = all.filter(function (x) { return !x.r.start; });
      var soon = dated.filter(function (x) { return x.r.daysLeft >= 0 && x.r.daysLeft <= 30; });
      var h = head(soon.length ? plural(soon.length, "licence") + " end in the next 30 days" : "Your licences", "Which usage rights are expiring? Each end date is a chance to negotiate a renewal fee. Creator Hub tracks what was agreed; it does not detect or block other use.", "", { byline: dateline() });
      h += '<section class="ccx-section"><h2>By end date</h2>' + (dated.length ? '<ol class="ccx-timeline">' + dated.map(function (x) {
        var t = x.r.terms;
        return '<li><time datetime="' + esc(x.r.end) + '">' + esc(U.date(x.r.end).replace(/, \d{4}$/, "")) + "<span" + (x.r.daysLeft < 0 ? ' class="late"' : "") + ">" + esc(x.r.daysLeft < 0 ? "ended " + U.rel(x.r.end) : U.rel(x.r.end)) + '</span></time><div><p class="ccx-kicker">' + esc(x.r.label) + "</p>" + dealLink(x.d) + tag(x.d) + '<p class="ccx-muted">' + esc(x.d.business.name + " · " + usage(t) + (t.channels ? " on " + t.channels : "") + (t.exclusivityMonths ? " · exclusive " + (t.exclusivityCategory || "") + " to " + U.date(x.r.exclusivityEnd) : "") + " · AI and likeness: " + ({ none: "not permitted", approval: "with approval", permitted: "permitted" }[t.aiLikeness] || "not stated")) + "</p>" +
          '<div class="ccx-item-acts">' + U.btn("Propose renewal", "deal-renew", { id: x.d.id }, "small ghost") + "</div></div></li>";
      }).join("") + "</ol>" : '<p class="ccx-empty">No licences have started yet.</p>') + "</section>";
      if (waiting.length) h += '<section class="ccx-section"><h2>Not active yet</h2><ul class="ccx-list">' + waiting.map(function (x) { return "<li><span>" + dealLink(x.d) + '<span class="ccx-muted">' + esc(x.d.business.name + " · " + usage(x.r.terms) + (x.r.terms.usageMonths ? " · " + x.r.terms.usageMonths + " months" : "")) + "</span></span>" + U.pill(x.r.label) + "</li>"; }).join("") + "</ul></section>";
      return h;
    }
    /* Business layout: a dated table with expiry alerts, filterable. */
    var f = filt("rights", "all");
    var rows = all.filter(function (x) {
      if (f === "all") return true; if (f === "expiring") return x.r.label === "Expiring"; if (f === "active") return x.r.label === "Active"; if (f === "expired") return x.r.label === "Expired"; return !x.r.start;
    }).sort(function (a, b) { return (a.r.end || "9999") < (b.r.end || "9999") ? -1 : 1; });
    var h2 = head("Rights and Renewals", "Can I use this content in paid advertising, where, and until when?", "");
    h2 += U.filterBar("rights", [["all", "All"], ["expiring", "Expiring in 30 days"], ["active", "Active"], ["expired", "Expired"], ["pending", "Not active yet"]], f);
    h2 += U.table([{ label: "Ends" }, { label: "Alert" }, { label: "Deal and creator" }, { label: "Usage and channels" }, { label: "Exclusivity" }, { label: "AI and likeness" }, { label: "" }], rows.map(function (x) {
      var t = x.r.terms, tone = x.r.label === "Expiring" || x.r.label === "Expired" ? "warn" : x.r.label === "Active" ? "completed" : "";
      return [x.r.end ? esc(U.date(x.r.end)) + '<div class="ccx-muted">' + esc(U.rel(x.r.end)) + "</div>" : '<span class="ccx-muted">' + (t.usageMonths ? t.usageMonths + " months once active" : "—") + "</span>", U.pill(x.r.label, tone), dealLink(x.d) + tag(x.d) + '<div class="ccx-muted">' + esc(x.d.creator.name) + "</div>", esc(usage(t)) + (t.channels ? '<div class="ccx-muted">' + esc(t.channels) + "</div>" : ""),
        t.exclusivityMonths ? esc(t.exclusivityMonths + " mo" + (t.exclusivityCategory ? ", " + t.exclusivityCategory : "")) : "None", esc({ none: "Not permitted", approval: "With approval", permitted: "Permitted" }[t.aiLikeness] || "Not stated"), x.r.start ? U.btn("Propose renewal", "deal-renew", { id: x.d.id }, "small ghost") : ""];
    }), "No agreed usage rights yet. Rights appear once both parties accept the same version.");
    h2 += '<p class="ccx-muted">A renewal is a new version of the agreement with a longer licence and its fee. Creator Hub tracks agreed rights; it does not detect or block use outside them.</p>';
    return h2;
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
  /* Business layout: campaigns as a dense table. */
  function campaignBoard(list) {
    return U.table([{ label: "Campaign" }, { label: "Status" }, { label: "Budget", num: true }, { label: "Committed", num: true }, { label: "Paid", num: true }, { label: "Hired" }, { label: "Assets" }, { label: "Deadline" }], list.map(function (c) {
      var s = campaignStats(c), over = c.budgetCents && s.t.contracted > c.budgetCents;
      return ['<a href="#/workspace/campaigns/' + esc(c.id) + '">' + esc(c.name) + "</a>" + tag(c) + (s.delayed ? " " + U.pill(plural(s.delayed, "delayed shipment"), "warn") : ""), esc(c.status), S.fmt(c.budgetCents), (over ? '<span class="ccx-due">' : "") + S.fmt(s.t.contracted) + (over ? "</span>" : ""), S.fmt(s.t.confirmed), s.hired + " / " + (c.hiringTarget || 0), s.approved + " / " + (c.deliverableQty || 0), esc(U.date(c.deadline))];
    }), "No campaigns yet. A campaign holds the brief and budget that offers draw from.");
  }
  function decisions() {
    var list = deals(), rowsA = [];
    list.forEach(function (d) {
      var p = S.pending(d), k = S.status(d).key, a = S.agreed(d), L = S.latestDraft(d);
      if (k === "completed" && !S.collaborationReviews(d).business) rowsA.push(["Collaboration review","Share feedback",d,"Completed work and confirmed payment",S.approvedOn(d)||S.today(),"Write review"]);
      if (p && !p.accepted.business && !d.closed) rowsA.push(["Agreement", "Who is the right creator?", d, (d.versions.length === 1 && d.origin === "application" ? "Application" : "Version " + p.n) + " · " + S.fmt(S.termsTotal(p.terms)), p.proposedOn, "Review terms"]);
      if (!d.closed && k !== "completed") {
        S.milestones(d).forEach(function(m) {
          if (m.completedAt || (!m.blockedReason && (m.owner !== "business" || !within(m.due,14)))) return;
          rowsA.push([m.blockedReason?"Milestone blocked":"Milestone",m.owner==="business"?"Your task":"Creator task",d,m.title+(m.blockedReason?" · "+m.blockedReason:" · due "+U.rel(m.due)),m.due,"Open workroom"]);
        });
        d.drafts.forEach(function(v) {
          var addressed=S.reviewNotes(v).filter(function(n){return n.addressedAt&&!n.resolvedAt;});
          if(addressed.length) rowsA.push(["Review feedback","Confirm resolved comments",d,plural(addressed.length,"comment")+" addressed on draft "+v.n,S.today(),"Review feedback"]);
        });
      }
      if (k === "review") rowsA.push(["Review", "Will it meet the brief?", d, "Draft " + L.n + " waiting for review", L.submittedOn, "Review draft"]);
      if (a && (k === "production" || k === "revisions") && (within(a.terms.deadline, 7) || shipDelayed(d))) rowsA.push(["Delivery risk", "Can they deliver on time?", d, shipDelayed(d) ? "Product not shipped" : "Final delivery due " + U.rel(a.terms.deadline), shipDelayed(d) ? (d.shipping.shipBy || a.terms.deadline) : a.terms.deadline, "Open"]);
    });
    allInvoices(list).forEach(function (x) { if (!x.i.reportedOn && !x.i.confirmedOn && within(x.i.dueOn, 7)) rowsA.push(["Payment", "What do we owe?", x.d, x.i.number + " · " + S.fmt(x.i.amountCents) + " due " + U.rel(x.i.dueOn), x.i.dueOn, "Pay and report"]); });
    rowsA.sort(function (a, c) { return a[4] < c[4] ? -1 : 1; });
    return rowsA;
  }
  function decisionRow(r) {
    return '<li class="ccx-post"><span class="ccx-avatar" aria-hidden="true">' + esc(initials(r[2].creator.name)) + '</span><div><p class="ccx-kicker">' + esc(r[0]) + " · " + esc(U.date(r[4]).replace(/, \d{4}$/, "")) + "</p>" + dealLink(r[2], r[2].creator.name + " · " + r[2].title) + tag(r[2]) + '<p class="ccx-muted">' + esc(r[3]) + " · " + esc(r[1]) + '</p></div><a class="ccx-btn small' + (S.daysUntil(r[4]) < 0 ? "" : " ghost") + '" href="' + D.dealHref(role, r[2].id) + '">' + esc(r[5]) + "</a></li>";
  }
  /* Studio profile, business: spend totals live on the cover; campaigns as cards with their open issues,
     then the decision list, the pipeline band, renewals and creators worth hiring again. */
  function businessOverview() {
    var b = st().business, rowsA = decisions(), list = deals();
    var active = b.campaigns.filter(function (c) { return c.status === "Active"; });
    var shown = (active.length ? active : b.campaigns).slice(0, 4);
    cover.title = st().people.business;
    var h = '<section class="ccx-block"><header class="ccx-sec-head"><h2>Campaigns</h2><span>' + U.btn("New campaign", "camp-add", {}, "small ghost") + ' <a href="#/workspace/campaigns">Campaign Manager</a></span></header>';
    h += shown.length ? '<div class="ccx-camps">' + shown.map(function (c) {
      var s = campaignStats(c), pct = c.budgetCents ? Math.min(100, Math.round(s.t.contracted / c.budgetCents * 100)) : 0, over = c.budgetCents && s.t.contracted > c.budgetCents;
      var issues = rowsA.filter(function (r) { return r[2].campaignId === c.id; }).slice(0, 3);
      var people = Array.from(new Set(s.deals.map(function (d) { return d.creator.name; })));
      return '<article class="ccx-card ccx-camp"><p class="ccx-kicker">' + esc(c.status) + " campaign" + tag(c) + '</p><h3><a href="#/workspace/campaigns/' + esc(c.id) + '">' + esc(c.name) + '</a></h3><div class="ccx-meter" role="img" aria-label="' + pct + ' percent of budget committed"><span style="width:' + pct + '%"></span></div><p class="ccx-muted">' + (over ? "<b>Over budget:</b> " : "") + S.fmt(s.t.contracted) + " committed of " + S.fmt(c.budgetCents) + (c.deadline ? " · deadline " + esc(U.date(c.deadline).replace(/, \d{4}$/, "")) : "") + "</p>" +
        (people.length ? '<div class="ccx-faces">' + people.slice(0, 6).map(function (n) { return '<span class="ccx-avatar small" title="' + esc(n) + '">' + esc(initials(n)) + "</span>"; }).join("") + '<span class="ccx-muted">' + s.hired + " of " + (c.hiringTarget || 0) + " hired · " + s.approved + " of " + (c.deliverableQty || 0) + " assets approved</span></div>" : '<p class="ccx-muted">No creators yet.</p>') +
        (issues.length ? '<dl class="ccx-ledger ccx-plain">' + issues.map(function (r) { return "<div><dt>" + esc(r[0]) + "<span>" + esc(r[3]) + "</span></dt><dd>" + dealLink(r[2], r[2].creator.name) + "</dd></div>"; }).join("") + "</dl>" : '<p class="ccx-card-foot ccx-muted">Nothing waiting on you.</p>') + "</article>";
    }).join("") + "</div>" : '<p class="ccx-empty">No campaigns yet. A campaign holds the brief and budget that offers draw from.</p>';
    h += "</section>";
    h += '<section class="ccx-block"><header class="ccx-sec-head"><h2>Needs a decision</h2>' + U.btn("New offer", "new-deal", {}, "small") + "</header>" + (rowsA.length ? '<ol class="ccx-posts ccx-card">' + rowsA.map(decisionRow).join("") + "</ol>" : '<p class="ccx-empty">Nothing needs a decision. Offers, drafts, at-risk deliveries and payments due within 7 days appear here.</p>') + "</section>";
    h += '<section class="ccx-block"><header class="ccx-sec-head"><h2>Pipeline</h2><a href="#/workspace/manage-deals">Manage Deals</a></header>' + band() + "</section>";
    var ren = list.map(function (d) { return { d: d, r: S.rights(d) }; }).filter(function (x) { return x.r && x.r.end && x.r.daysLeft <= 60 && x.r.daysLeft >= -30; }).sort(function (a, c) { return a.r.end < c.r.end ? -1 : 1; });
    var re = rehireCandidates();
    h += '<div class="ccx-camps"><section class="ccx-card"><header class="ccx-card-head"><h2>Renewals</h2><a href="#/workspace/rights">Rights and Renewals</a></header>' + (ren.length ? '<dl class="ccx-ledger ccx-plain">' + ren.map(function (x) { return "<div><dt>" + dealLink(x.d, x.d.creator.name) + "<span>" + esc(x.d.title + " · paid ads " + (x.r.terms.usagePaid ? "licensed" : "not licensed")) + "</span></dt><dd>" + esc(x.r.daysLeft < 0 ? "Expired " + U.rel(x.r.end) : "Ends " + U.date(x.r.end).replace(/, \d{4}$/, "")) + "</dd></div>"; }).join("") + "</dl>" : '<p class="ccx-empty">No licences end in the next 60 days.</p>') + "</section>";
    h += '<section class="ccx-card"><header class="ccx-card-head"><h2>Hire again</h2><a href="#/workspace/roster">Creator Roster</a></header>' + (re.length ? '<dl class="ccx-ledger ccx-plain">' + re.map(function (r) { return "<div><dt>" + esc(r.name) + "<span>" + esc(plural(r.done, "completed collaboration")) + "</span></dt><dd>Every first draft on time</dd></div>"; }).join("") + "</dl>" : '<p class="ccx-empty">Creators appear here after a completed collaboration with on-time first drafts.</p>') + "</section></div>";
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

  function campaigns() {
    var b = st().business;
    if (sub) { var one = campaignOf(sub); if (one) return campaignDetail(one); }
    var f = filt("status", "Active");
    var list = b.campaigns.filter(function (c) { return f === "all" || c.status === f; });
    var h = head("Campaign Manager", "How much will this campaign cost, and is it on track? Brief, budget, hiring and delivery for every campaign.", U.btn("New campaign", "camp-add"));
    h += U.filterBar("status", [["Active", "Active"], ["Draft", "Draft"], ["Completed", "Completed"], ["all", "All"]], f);
    h += b.campaigns.length && !list.length ? '<p class="ccx-empty">No campaigns with this status.</p>' : campaignBoard(list);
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

  function budget() {
    var b = st().business, list = deals(), t = moneyTotals(list), inv = allInvoices(list);
    var allocated = sum(b.campaigns.filter(function (c) { return c.status !== "Draft"; }), "budgetCents");
    var licensing = list.reduce(function (s, d) { var a = S.agreed(d); return s + (a && d.closed !== "cancelled" ? a.terms.usageFeeCents : 0); }, 0);
    var h = head("Budget and Payments", "What have we committed, what do we owe, and what has the creator confirmed receiving? Figures are before tax.", U.btn("Export CSV", "pay-export", {}, "ghost"));
    h += U.strip([
      { label: "Allocated", value: S.fmt(allocated), note: "Active and completed campaigns" },
      { label: "Committed", value: S.fmt(t.contracted), note: S.fmt(licensing) + " of it licensing" },
      { label: "Invoiced, unpaid", value: S.fmt(t.open), note: t.overdue ? S.fmt(t.overdue) + " overdue" : "Nothing overdue" },
      { label: "Reported paid", value: S.fmt(t.reported), note: "Awaiting creator confirmation" },
      { label: "Confirmed paid", value: S.fmt(t.confirmed), note: "Confirmed by creators" }
    ]);
    h += '<section class="ccx-block"><h2>By campaign</h2>' + U.table([{ label: "Campaign" }, { label: "Budget", num: true }, { label: "Committed", num: true }, { label: "Licensing", num: true }, { label: "Left", num: true }, { label: "Confirmed paid", num: true }], b.campaigns.map(function (c) {
      var s = campaignStats(c), left = (c.budgetCents || 0) - s.t.contracted;
      var licC = s.deals.reduce(function (x, d) { var a = S.agreed(d); return x + (a ? a.terms.usageFeeCents : 0); }, 0);
      return ['<a href="#/workspace/campaigns/' + esc(c.id) + '">' + esc(c.name) + "</a>", S.fmt(c.budgetCents), S.fmt(s.t.contracted), S.fmt(licC), left < 0 ? '<span class="ccx-due">' + S.fmt(left) + "</span>" : S.fmt(left), S.fmt(s.t.confirmed)];
    }), "No campaigns yet.") + "</section>";
    /* Deposits agreed in a Digital Handshake that the creator has not yet confirmed receiving. */
    var deps = list.filter(function (d) { var a = S.agreed(d); return a && a.terms.depositCents && !d.closed && !d.invoices.some(function (i) { return i.kind === "Deposit" && i.confirmedOn; }); });
    h += '<section class="ccx-block"><h2>Deposits owed</h2>' + U.table([{ label: "Creator and deal" }, { label: "Deposit", num: true }, { label: "Status" }], deps.map(function (d) {
      var di = d.invoices.filter(function (i) { return i.kind === "Deposit"; })[0];
      return [dealLink(d) + '<div class="ccx-muted">' + esc(d.creator.name) + "</div>", S.fmt(S.agreed(d).terms.depositCents), di ? (di.reportedOn ? U.pill("Reported paid", "review") : U.pill("Invoiced, due " + U.date(di.dueOn), S.daysUntil(di.dueOn) < 0 ? "warn" : "")) : U.pill("Not invoiced yet")];
    }), "No deposits outstanding.") + "</section>";
    var open = inv.filter(function (x) { return !x.i.confirmedOn; }).sort(function (a, c) { return a.i.dueOn < c.i.dueOn ? -1 : 1; });
    h += '<section class="ccx-block"><h2>Creator invoices</h2>' + U.table([{ label: "Due" }, { label: "Invoice" }, { label: "Creator and deal" }, { label: "Total", num: true }, { label: "Status" }, { label: "" }], open.map(function (x) {
      var i = x.i, s = i.reportedOn ? U.pill("Reported " + U.date(i.reportedOn), "review") : S.daysUntil(i.dueOn) < 0 ? U.pill("Overdue", "warn") : U.pill("Unpaid");
      return [esc(U.date(i.dueOn)) + '<div class="ccx-muted">' + esc(U.rel(i.dueOn)) + "</div>", '<a href="#/workspace/budget/' + esc(i.id) + '">' + esc(i.number) + '</a><div class="ccx-muted">' + esc(i.kind + (i.poRef ? " · PO " + i.poRef : "")) + "</div>", esc(x.d.creator.name) + "<div>" + dealLink(x.d) + "</div>", S.fmt(D.gross(i)), s, !i.reportedOn ? U.btn("Report payment", "inv-report", { id: x.d.id, inv: i.id }, "small ghost") : ""];
    }), "No unpaid or unconfirmed invoices.") + '<p class="ccx-muted">Creator Hub does not send money. Pay the creator directly, then report it here; the creator confirms receipt separately. Creator Hub plan fees are billed on Business Plans and are not part of these figures.</p></section>';
    return h;
  }
  /* ---------- Performance ---------- */
  var SOURCES = ["Manually reported", "Imported", "Independently verified"];
  /* Creative metrics, as UGC ad teams define them: thumb-stop = 3-second views ÷ impressions; hold = ThruPlays ÷ 3-second views;
     CTR = clicks ÷ impressions; CPA = spend ÷ purchases; ROAS = attributed revenue ÷ spend. */
  function ratio(a, b, pct) { return b ? (pct ? (a / b * 100).toFixed(1) + "%" : (a / b).toFixed(2) + "×") : "—"; }
  function performance() {
    var b = st().business, P = b.performance;
    var h = head("Performance", "What is the cost per usable asset, which creatives stop the scroll, and is creator marketing paying back? Every row names where its numbers came from.", U.btn("Log results", "perf-add"));
    h += '<section class="ccx-block"><h2>Creative results</h2>' + U.table([{ label: "Creative" }, { label: "Source" }, { label: "Spend", num: true }, { label: "Thumb-stop", num: true }, { label: "Hold", num: true }, { label: "CTR", num: true }, { label: "CPA", num: true }, { label: "ROAS", num: true }, { label: "" }], P.map(function (p) {
      var c = campaignOf(p.campaignId), a = p.assetId ? b.assets.filter(function (x) { return x.id === p.assetId; })[0] : null;
      return ["<b>" + esc(p.label) + "</b>" + tag(p) + '<div class="ccx-muted">' + esc([a ? a.creator : "", c ? c.name : "", p.format, p.period].filter(Boolean).join(" · ")) + "</div>", U.pill(p.source, p.source === "Independently verified" ? "completed" : ""), S.fmt(p.adSpendCents), ratio(p.views3s || 0, p.impressions || 0, true), ratio(p.thruplays || 0, p.views3s || 0, true), ratio(p.clicks || 0, p.impressions || 0, true), p.purchases ? S.fmt(Math.round(p.adSpendCents / p.purchases)) : "—", ratio(p.revenueCents, p.adSpendCents), U.btn("Edit", "perf-edit", { id: p.id }, "small ghost")];
    }), "No results logged. No ad account is connected, so results are entered or pasted from Ads Manager and labelled with their source.") +
      '<p class="ccx-muted">Thumb-stop is 3-second video views ÷ impressions. Hold is ThruPlays ÷ 3-second views. CTR is link clicks ÷ impressions. CPA is spend ÷ purchases. ROAS is attributed revenue ÷ ad spend and excludes creator fees.</p></section>';
    var fmts = {}; P.forEach(function (p) { var k = p.format || "Untagged"; (fmts[k] = fmts[k] || []).push(p); });
    h += '<section class="ccx-block"><h2>Repeatable formats</h2>' + U.table([{ label: "Format or hook" }, { label: "Creatives", num: true }, { label: "Thumb-stop", num: true }, { label: "Hold", num: true }, { label: "ROAS", num: true }], Object.keys(fmts).map(function (k) {
      var g = fmts[k], s = function (f) { return g.reduce(function (t, p) { return t + (p[f] || 0); }, 0); };
      return [esc(k), String(g.length), ratio(s("views3s"), s("impressions"), true), ratio(s("thruplays"), s("views3s"), true), ratio(s("revenueCents"), s("adSpendCents"))];
    }), "Tag each logged creative with its format or hook to compare them.") + (Object.keys(fmts).some(function (k) { return fmts[k].length < 2; }) ? '<p class="ccx-muted">Formats with one creative are single results, not patterns.</p>' : "") + "</section>";
    var rows = b.campaigns.map(function (c) {
      var s = campaignStats(c), ent = P.filter(function (p) { return p.campaignId === c.id; });
      var usable = sum(ent, "usableAssets"), spend = sum(ent, "adSpendCents"), rev = sum(ent, "revenueCents");
      return [esc(c.name), String(s.approved), s.approved ? S.fmt(Math.round(s.t.contracted / s.approved)) : "—", usable ? S.fmt(Math.round(s.t.contracted / usable)) : "—", spend ? S.fmt(spend) : "—", spend ? (rev / spend).toFixed(2) + "×" : "—"];
    });
    h += '<section class="ccx-block"><h2>Campaign comparison</h2>' + U.table([{ label: "Campaign" }, { label: "Approved assets", num: true }, { label: "Cost per approved asset", num: true }, { label: "Cost per usable asset", num: true }, { label: "Ad spend", num: true }, { label: "ROAS", num: true }], rows, "No campaigns yet.") +
      '<p class="ccx-muted">Cost per asset uses committed creator compensation. Approved assets come from the Asset Library; usable assets come from the results you log.</p></section>';
    h += '<details class="ccx-history"><summary>What a live ad-account connection would need</summary><p>Reading results automatically needs the Meta Marketing API and TikTok API for Business with each ad account owner\'s consent, tokens stored on a server, and a daily sync. Creator Hub has no server yet, so results are entered here and labelled.</p></details>';
    return h;
  }
  function perfForm(p) {
    var b = st().business, isNew = !p; p = p || { label: "", campaignId: "", assetId: "", format: "", period: "", source: "Manually reported", usableAssets: 0, impressions: 0, views3s: 0, thruplays: 0, clicks: 0, purchases: 0, adSpendCents: 0, revenueCents: 0 };
    U.form(isNew ? "Log results" : "Edit results", "Enter one creative's results for one reporting period, copied from your ad platform. Mark where the numbers came from.", [
      { key: "label", label: "Creative or ad name", type: "text", value: p.label, required: true },
      { key: "campaignId", label: "Campaign", type: "select", options: [["", "None"]].concat(b.campaigns.map(function (c) { return [c.id, c.name]; })), value: p.campaignId, half: true },
      { key: "assetId", label: "Asset", type: "select", options: [["", "Not linked"]].concat(b.assets.map(function (a) { return [a.id, a.name + (a.creator ? " · " + a.creator : "")]; })), value: p.assetId, half: true },
      { key: "format", label: "Format or hook", type: "text", value: p.format, half: true, help: "For example: Problem-solution, Unboxing, Day-in-life" },
      { key: "period", label: "Reporting period", type: "text", value: p.period, required: true, half: true, help: "For example: Nov 1–30" },
      { key: "source", label: "Source", type: "select", options: SOURCES, value: p.source, half: true },
      { key: "usableAssets", label: "Usable assets", type: "int", value: p.usableAssets, half: true },
      { key: "impressions", label: "Impressions", type: "int", value: p.impressions, half: true },
      { key: "views3s", label: "3-second video views", type: "int", value: p.views3s, half: true },
      { key: "thruplays", label: "ThruPlays (15 s or complete)", type: "int", value: p.thruplays, half: true },
      { key: "clicks", label: "Link clicks", type: "int", value: p.clicks, half: true },
      { key: "purchases", label: "Purchases", type: "int", value: p.purchases, half: true },
      { key: "adSpendCents", label: "Ad spend ($)", type: "money", value: p.adSpendCents, half: true },
      { key: "revenueCents", label: "Attributed revenue ($)", type: "money", value: p.revenueCents, half: true }
    ], "Save", function (v) {
      if (v.views3s > v.impressions && v.impressions) return "3-second views cannot be more than impressions.";
      if (v.thruplays > v.views3s && v.views3s) return "ThruPlays cannot be more than 3-second views.";
      if (v.clicks > v.impressions && v.impressions) return "Clicks cannot be more than impressions.";
      if (isNew) b.performance.unshift(Object.assign({ id: S.uid("pf") }, v)); else Object.assign(p, v); saveAndRender("Saved.");
    });
    if (!isNew) addRemove(function () { crudRemove(b.performance, p.id); saveAndRender("Removed."); });
  }
  /* =====================================================================
     routing, events, sample data
     ===================================================================== */
  var CREATOR = { overview: creatorOverview, content: contentPlanner, "my-deals": dealList, relationships: relationships, earnings: earnings, services: services, analytics: analytics, rights: rightsView };
  var BUSINESS = { overview: businessOverview, campaigns: campaigns, roster: roster, "manage-deals": dealList, approvals: approvals, assets: assets, budget: budget, performance: performance, rights: rightsView };

  /* The Studio profile shell: a Deep Ocean cover with identity, the week's pulse and tabs; the module below. */
  var cover = {};
  var TABS = {
    creator: [["overview", "Overview"], ["content", "Content"], ["my-deals", "Deals"], ["relationships", "Brands"], ["earnings", "Earnings"], ["services", "Services"], ["analytics", "Analytics"], ["rights", "Rights"]],
    business: [["overview", "Overview"], ["campaigns", "Campaigns"], ["roster", "Roster"], ["manage-deals", "Deals"], ["approvals", "Approvals"], ["assets", "Assets"], ["budget", "Budget"], ["performance", "Performance"], ["rights", "Rights"]]
  };
  function initials(n) { var w = String(n || "?").replace(/[^A-Za-z0-9& ]/g, " ").split(/\s+/).filter(function (x) { return x && x !== "&"; }); return ((w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : (w[0] || "").charAt(1))).toUpperCase(); }
  function coverHTML() {
    var isC = role === "creator", name = isC ? st().people.creator : st().people.business, isHome = key === "overview" && !sub, line, totals = "";
    if (isC) line = creatorPulse().line;
    else {
      var t = moneyTotals(deals()), n = decisions().length, act = st().business.campaigns.filter(function (c) { return c.status === "Active"; });
      line = (n ? plural(n, "decision") + " waiting" : "No decisions waiting") + " · " + plural(act.length, "active campaign");
      totals = '<dl class="ccx-totals">' + [["Active budgets", sum(act, "budgetCents")], ["Committed", t.contracted], ["Invoiced, unpaid", t.open], ["Reported paid", t.reported], ["Confirmed paid", t.confirmed]].map(function (x) { return "<div><dt>" + esc(x[0]) + "</dt><dd>" + S.fmt(x[1]) + "</dd></div>"; }).join("") + "</dl>";
    }
    var tabs = '<nav class="ccx-tabs" aria-label="Command Center sections">' + TABS[role].map(function (x) { return '<a href="#/workspace/' + x[0] + '"' + (x[0] === key ? ' aria-current="page"' : "") + ">" + esc(x[1]) + "</a>"; }).join("") + "</nav>";
    return '<header class="ccx-cover"><div class="ccx-cover-in"><div class="ccx-id"><span class="ccx-avatar large" aria-hidden="true">' + esc(initials(name)) + '</span><div><p class="ccx-kicker">' + (isC ? "Creator" : "Business") + " Command Center</p>" + (isHome ? "<h1>" + esc(cover.title || name) + "</h1>" : '<p class="ccx-cover-name">' + esc(name) + "</p>") + '<p class="ccx-cover-line">' + esc(line) + "</p></div></div>" + totals + tabs + "</div></header>";
  }

  function render() {
    if (!mount) return;
    if (root.CCConnected && root.CCConnected.mount(mount, role, key, sub)) return;
    var map = role === "creator" ? CREATOR : BUSINESS, html, home = false;
    cover = {};
    if ((key === "earnings" && role === "creator" || key === "budget" && role === "business") && sub) html = invoiceView(sub);
    else if ((key === "my-deals" || key === "manage-deals") && sub) {
      var d = D.find(sub);
      html = d && d[role].local ? D.detail(d, role) : head("Deal not found", "It may have been removed, or it belongs to the other workspace.", '<a class="ccx-btn ghost" href="#/workspace/' + key + '">All deals</a>');
    } else if (sub && key !== "campaigns") html = head("Page not found", "This link does not match a record.", '<a class="ccx-btn ghost" href="#/workspace/' + key + '">Back</a>');
    else { if (!map[key]) key = "overview"; home = key === "overview"; html = map[key](); }
    mount.innerHTML = '<div class="ccx ' + role + (home ? " home" : "") + '">' + coverHTML() + '<div class="ccx-page">' + banner() + html + "</div></div>";
  }

  function onClick(e) {
    var el = e.target.closest("[data-act]"); if (!el || !mount.contains(el)) return;
    var a = el.dataset.act, id = el.dataset.id, c = st().creator, b = st().business;
    function byId(list) { return list.filter(function (x) { return x.id === id; })[0]; }
    if (a === "filter") { filters[role + ":" + key + ":" + el.dataset.filter] = el.dataset.value; return render(); }
    if (a.indexOf("deal-") === 0 || ["inv-report", "inv-confirm", "inv-chase"].indexOf(a) > -1) return D.act(a, el, role);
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
      case "profile-edit": return profileForm();
      case "social-add": return socialForm();
      case "social-edit": return socialForm(byId(c.social || []));
      case "social-import": return U.form("Import social stats", "Upload a CSV with these columns: " + SOCIAL_COLS.join(", ") + ". One row per platform per date. Imported rows are labelled as imported.", [{ type: "note", label: "Platforms export analytics in their own layouts. Copy the numbers into the template columns first; the template is under Download template." }], "Choose file", function () { pickFile(importSocial); });
      case "social-template": return U.download("creator-hub-social-template.csv", SOCIAL_COLS.join(",") + "\n" + S.today() + ",Instagram,12000,10,85000,5100,\n", "text/csv");
      case "kit-copy": return U.copy(mediaKit()).then(function (ok) { U.toast(ok ? "Media kit copied." : "Copy is blocked in this browser. Select the text instead."); });
      case "inv-pdf": var fp = D.findInvoice(el.dataset.inv); if (!root.PDFInvoice) return U.toast("The PDF writer did not load."); root.PDFInvoice.download("invoice-" + fp.i.number + ".pdf", D.invoicePdf(fp.d, fp.i)); return U.toast("Invoice " + fp.i.number + " downloaded as PDF.");
      case "inv-print": return printInvoice(el.dataset.inv);
      case "inv-download": var fi = D.findInvoice(el.dataset.inv); return U.download("invoice-" + fi.i.number + ".html", invoiceHTML(el.dataset.inv), "text/html");
      case "inv-copy": var fc = D.findInvoice(el.dataset.inv); return U.copy(D.invoiceText(fc.d, fc.i)).then(function (ok) { U.toast(ok ? "Invoice copied as text." : "Copy is blocked in this browser."); });
      case "band": filters["business:manage-deals:group"] = el.dataset.value; if (key === "manage-deals") return render(); location.hash = "#/workspace/manage-deals"; return;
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

  function pickFile(cb) {
    var inp = document.createElement("input"); inp.type = "file"; inp.accept = ".csv,text/csv";
    inp.addEventListener("change", function () { var f = inp.files[0]; if (!f) return; if (f.size > 1000000) return U.toast("That file is over 1 MB."); var r = new FileReader(); r.onload = function () { cb(String(r.result)); }; r.onerror = function () { U.toast("The file could not be read."); }; r.readAsText(f); });
    inp.click();
  }
  function printInvoice(id) {
    var fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"; fr.setAttribute("aria-hidden", "true");
    document.body.appendChild(fr); fr.srcdoc = invoiceHTML(id);
    fr.onload = function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { U.toast("Printing is blocked here. Use Download and print the file."); } setTimeout(function () { fr.remove(); }, 60000); };
  }
  function exportInvoices() {
    var rows = [["Invoice", "Type", role === "creator" ? "Brand" : "Creator", "Deal", "PO reference", "Subtotal (USD)", "Tax (USD)", "Total (USD)", "Issued", "Due", "Reported paid", "Payment reference", "Confirmed received"]];
    allInvoices(deals()).forEach(function (x) { var i = x.i; rows.push([i.number, i.kind, them(x.d), x.d.title, i.poRef || "", (i.amountCents / 100).toFixed(2), ((i.taxCents || 0) / 100).toFixed(2), (D.gross(i) / 100).toFixed(2), i.issuedOn, i.dueOn, i.reportedOn, i.reportedRef, i.confirmedOn]); });
    U.download("creator-hub-" + role + "-invoices-" + S.today() + ".csv", U.csv(rows));
    U.toast("Exported " + (rows.length - 1) + " invoices.");
  }

  function clearSample() {
    var s = st();
    s.deals = s.deals.filter(function (d) { return !d.sample; });
    ["brands", "services", "content", "templates", "social"].forEach(function (k) { s.creator[k] = (s.creator[k] || []).filter(function (x) { return !x.sample; }); });
    if (s.creator.profile && s.creator.profile.sample) s.creator.profile = {};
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
    var as1 = s.business.assets[s.business.assets.length - 3], as3 = s.business.assets[s.business.assets.length - 1];
    s.business.performance.push(
      { id: S.uid("pf"), sample: true, label: "Serum diary, day 1 cut", campaignId: c2.id, assetId: as1.id, format: "Diary", period: "Nov 1–30", source: "Manually reported", usableAssets: 1, impressions: 84000, views3s: 26100, thruplays: 6900, clicks: 1180, purchases: 41, adSpendCents: 70000, revenueCents: 189000 },
      { id: S.uid("pf"), sample: true, label: "Serum diary, day 30 cut", campaignId: c2.id, assetId: as3.id, format: "Before-and-after", period: "Nov 1–30", source: "Manually reported", usableAssets: 2, impressions: 61000, views3s: 15800, thruplays: 3100, clicks: 640, purchases: 19, adSpendCents: 50000, revenueCents: 123000 });
    s.creator.social = s.creator.social || [];
    s.creator.social.push(
      { id: S.uid("so"), sample: true, platform: "Instagram", date: dd(-2), followers: 12480, posts: 10, views: 86200, engagements: 5320, audience: "", source: "Entered by you" },
      { id: S.uid("so"), sample: true, platform: "Instagram", date: dd(-32), followers: 11960, posts: 10, views: 79100, engagements: 4410, audience: "", source: "Entered by you" },
      { id: S.uid("so"), sample: true, platform: "TikTok", date: dd(-2), followers: 8300, posts: 12, views: 214000, engagements: 15900, audience: "", source: "Imported from CSV" });
    var cp = D.profile(); if (!cp.legalName) Object.assign(cp, { sample: true, legalName: "Demo Creator Studio (sample)", address: "Sample address, replace with yours", taxId: "", payment: "Sample: add your bank transfer or payment platform details", lateFee: "", taxRate: "0" });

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
