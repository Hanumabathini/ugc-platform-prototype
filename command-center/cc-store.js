/* Creator Hub Command Center: data store and business rules.
   One canonical collaboration record per deal, read by both the Creator and the Business
   Command Center. No backend exists yet: records are saved in this browser's localStorage only.
   Money is stored as integer cents. Potential, contracted, invoiced, reported-paid and
   confirmed-received amounts are computed separately and never added together. */
(function (root) {
  "use strict";

  var KEY = "creatorhub.commandCenter.v1";
  var SCHEMA = 1;

  /* ---------- small helpers ---------- */
  function uid(p) { return (p || "r") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { return toISO(new Date()); }
  function addDays(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return toISO(d); }
  function addMonths(iso, n) { var d = new Date(iso + "T12:00:00"); var day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return toISO(d); }
  function daysUntil(iso) { if (!iso) return null; return Math.round((new Date(iso + "T12:00:00") - new Date(today() + "T12:00:00")) / 86400000); }
  function nowStamp() { return new Date().toISOString(); }

  /* Parse a user-typed amount ("1,250.50", "$300") into integer cents. Returns null when invalid. */
  function toCents(v) {
    if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
    var s = String(v == null ? "" : v).replace(/[$,\s]/g, "");
    if (s === "") return 0;
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var parts = s.split(".");
    return parseInt(parts[0], 10) * 100 + (parts[1] ? parseInt((parts[1] + "0").slice(0, 2), 10) : 0);
  }
  function fmt(cents) {
    var c = Math.round(Number(cents) || 0), neg = c < 0; c = Math.abs(c);
    var whole = Math.floor(c / 100), frac = c % 100;
    return (neg ? "−" : "") + "$" + whole.toLocaleString("en-US") + (frac ? "." + pad(frac) : "");
  }
  function centsToInput(c) { c = Number(c) || 0; return (Math.floor(c / 100)) + (c % 100 ? "." + pad(c % 100) : ""); }
  function sum(arr, f) { return arr.reduce(function (t, x) { return t + (f(x) || 0); }, 0); }

  /* ---------- state ---------- */
  function emptyState() {
    return {
      schema: SCHEMA,
      people: { creator: "Demo Creator", business: "Demo Brand" },
      creator: { capacityPerWeek: 3, brands: [], services: [], content: [], templates: [], social: [], profile: {} },
      business: { campaigns: [], roster: [], assets: [], performance: [] },
      deals: []
    };
  }
  var state = null, loadError = "";
  function load() {
    loadError = "";
    var raw = null;
    try { raw = root.localStorage.getItem(KEY); } catch (e) { loadError = "This browser blocks local storage, so records will not survive a refresh."; }
    if (!raw) { state = emptyState(); return state; }
    try {
      var s = JSON.parse(raw);
      if (!s || s.schema !== SCHEMA) throw new Error("schema");
      var base = emptyState();
      state = {
        schema: SCHEMA,
        people: Object.assign(base.people, s.people || {}),
        creator: Object.assign(base.creator, s.creator || {}),
        business: Object.assign(base.business, s.business || {}),
        deals: Array.isArray(s.deals) ? s.deals : [],
        market: s.market && typeof s.market === "object" ? s.market : undefined
      };
    } catch (e) {
      try { root.localStorage.setItem(KEY + ".unreadable." + Date.now(), raw); } catch (e2) {}
      loadError = "Saved Command Center data could not be read. A copy was kept and an empty workspace was started.";
      state = emptyState();
    }
    return state;
  }
  function save() {
    try { root.localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (e) { loadError = "Could not save to this browser's storage. Your last change will be lost on refresh."; return false; }
  }

  /* ---------- deal rules ---------- */
  var SIDES = ["creator", "business"];
  function other(side) { return side === "creator" ? "business" : "creator"; }
  function termsTotal(t) { return t ? (t.feeCents || 0) + (t.usageFeeCents || 0) : 0; }
  function current(d) { return d.versions[d.versions.length - 1] || null; }
  function bothAccepted(v) { return !!(v && v.accepted.creator && v.accepted.business); }
  /* Latest version both parties accepted: this is the binding agreement. */
  function agreed(d) { for (var i = d.versions.length - 1; i >= 0; i--) if (bothAccepted(d.versions[i])) return d.versions[i]; return null; }
  /* A newer version still waiting for one side. */
  function pending(d) { var c = current(d); return c && !bothAccepted(c) ? c : null; }

  function sameTerms(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function log(d, by, text, onBehalf) { d.events.push({ at: nowStamp(), by: by, text: text, recorded: !!onBehalf }); }

  function newDeal(o) {
    var d = {
      id: uid("deal"), title: o.title || "Untitled collaboration",
      creator: { name: o.creatorName, local: !!o.creatorLocal },
      business: { name: o.businessName, local: !!o.businessLocal },
      campaignId: o.campaignId || "", origin: o.origin || "direct",
      createdOn: today(), versions: [], drafts: [], invoices: [],
      shipping: { required: !!o.shippingRequired, shipBy: o.shipBy || "", shippedOn: "", receivedOn: "" },
      closed: "", closedReason: "", events: [], sample: !!o.sample
    };
    return d;
  }
  /* Any change to the terms is treated as material: it creates a new version that only the
     proposer has accepted, so earlier acceptance never carries over to changed terms. */
  function propose(d, terms, side, onBehalf) {
    var c = current(d);
    if (c && sameTerms(c.terms, terms)) return { ok: false, msg: "These terms match version " + c.n + ". Nothing changed." };
    var v = { n: d.versions.length + 1, proposedBy: side, proposedOn: today(), terms: terms, accepted: { creator: "", business: "" } };
    v.accepted[side] = today();
    d.versions.push(v);
    log(d, side, (c ? "Proposed version " + v.n : "Sent version 1 of the terms") + " (" + fmt(termsTotal(terms)) + ")", onBehalf);
    return { ok: true };
  }
  function accept(d, side, onBehalf) {
    var c = pending(d);
    if (!c) return { ok: false, msg: "There is no version waiting for acceptance." };
    if (c.accepted[side]) return { ok: false, msg: "This side already accepted version " + c.n + "." };
    c.accepted[side] = today();
    log(d, side, "Accepted version " + c.n + (bothAccepted(c) ? ". Both parties accepted the same version." : ""), onBehalf);
    return { ok: true };
  }

  function latestDraft(d) { return d.drafts[d.drafts.length - 1] || null; }
  function revisionsUsed(d) { return d.drafts.filter(function (x) { return x.status === "changes"; }).length; }
  function approvedOn(d) { var a = d.drafts.filter(function (x) { return x.status === "approved"; }); return a.length ? a[a.length - 1].decidedOn : ""; }

  function money(d) {
    var a = agreed(d), p = pending(d);
    var contracted = d.closed === "cancelled" ? 0 : termsTotal(a && a.terms);
    var invs = d.invoices;
    var confirmed = sum(invs, function (i) { return i.confirmedOn ? i.amountCents : 0; });
    var reported = sum(invs, function (i) { return i.reportedOn && !i.confirmedOn ? i.amountCents : 0; });
    var open = sum(invs, function (i) { return !i.reportedOn && !i.confirmedOn ? i.amountCents : 0; });
    var overdue = sum(invs, function (i) { return !i.reportedOn && !i.confirmedOn && i.dueOn && daysUntil(i.dueOn) < 0 ? i.amountCents : 0; });
    var invoiced = sum(invs, function (i) { return i.amountCents; });
    var potential = d.closed ? 0 : Math.max(0, termsTotal(p && p.terms) - contracted);
    return { potential: potential, contracted: contracted, notInvoiced: Math.max(0, contracted - invoiced), invoiced: invoiced, open: open, overdue: overdue, reported: reported, confirmed: confirmed };
  }

  /* Status is derived from the record, never stored, so both sides always see the same stage. */
  function status(d) {
    if (d.closed === "cancelled") return { key: "cancelled", label: "Cancelled" };
    if (d.closed === "disputed") return { key: "disputed", label: "In dispute" };
    var a = agreed(d), p = pending(d);
    if (!a) {
      if (!p) return { key: "draft", label: "No terms yet" };
      if (d.versions.length === 1 && d.origin === "application") return { key: "proposal", label: "Application" };
      if (d.versions.length === 1 && d.origin === "invitation") return { key: "proposal", label: "Invitation" };
      return { key: "proposal", label: "Negotiating" };
    }
    var L = latestDraft(d), m = money(d);
    if (L && L.status === "approved") {
      if (m.contracted > 0 && m.confirmed >= m.contracted) return { key: "completed", label: "Completed" };
      return { key: "payment", label: "Approved · payment open" };
    }
    if (L && L.status === "pending") return { key: "review", label: "Draft in review" };
    if (L && L.status === "changes") return { key: "revisions", label: "Revisions requested" };
    if (d.shipping.required && !d.shipping.receivedOn) return { key: "production", label: d.shipping.shippedOn ? "Product in transit" : "Waiting for product" };
    return { key: "production", label: "In production" };
  }
  function isActive(d) { var k = status(d).key; return k === "production" || k === "review" || k === "revisions"; }

  /* Rights start when the final draft is approved, or when payment is confirmed if the agreement says so. */
  function rights(d) {
    var a = agreed(d); if (!a) return null;
    var t = a.terms, start = "";
    var appr = approvedOn(d);
    if (t.licenseAfterPayment) {
      var m = money(d);
      if (appr && m.contracted > 0 && m.confirmed >= m.contracted) {
        var dates = d.invoices.map(function (i) { return i.confirmedOn; }).filter(Boolean).sort();
        start = dates[dates.length - 1];
      }
    } else start = appr;
    var end = start && t.usageMonths ? addMonths(start, t.usageMonths) : "";
    var exclEnd = start && t.exclusivityMonths ? addMonths(start, t.exclusivityMonths) : "";
    var left = end ? daysUntil(end) : null;
    var st = !start ? (appr && t.licenseAfterPayment ? "Waiting for confirmed payment" : "Not active yet") : left < 0 ? "Expired" : left <= 30 ? "Expiring" : "Active";
    return { terms: t, start: start, end: end, exclusivityEnd: exclEnd, daysLeft: left, label: st };
  }

  function onTime(d) {
    var a = agreed(d); if (!a || !a.terms.deadline || !d.drafts.length) return null;
    return d.drafts[0].submittedOn <= a.terms.deadline;
  }

  /* Which deals each Command Center may see. The local creator and business workspaces on this
     device stand in for two accounts until a backend with real accounts exists. */
  function dealsFor(side) { return state.deals.filter(function (d) { return d[side].local; }); }
  /* Can `role` perform an action that belongs to `side`? Yes when it is that side, or when the
     other party is not on this device and the action is being recorded on their behalf. */
  function canAct(d, side, role) { return role === side || !d[side].local; }

  /* Shared workroom extensions. Prototype-only; real permissions must be enforced on the server. */
  function milestones(d) { return Array.isArray(d.milestones) ? d.milestones : []; }
  function workroomOpen(d, role) { return SIDES.indexOf(role) !== -1 && d[role] && d[role].local && !d.closed && !!agreed(d) && status(d).key !== "completed"; }
  function validDate(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; var date = new Date(s + "T00:00:00Z"); return !isNaN(date.getTime()) && date.toISOString().slice(0,10) === s; }
  function addMilestone(d, role, v) {
    if (!workroomOpen(d, role)) return "An active accepted agreement is required.";
    var title = String(v.title || "").trim(), deadline = String(v.due || ""), owner = v.owner, dep = v.dep || "";
    if (!title || title.length > 120) return "Enter a milestone name of up to 120 characters.";
    if (SIDES.indexOf(owner) === -1 || !validDate(deadline)) return "Choose an owner and a valid date.";
    var agreedDeadline = agreed(d).terms.deadline;
    if (agreedDeadline && deadline > agreedDeadline) return "Milestone is after the agreed delivery date. Propose changed agreement terms first.";
    var list = milestones(d), preceding = list.find(function(x) { return x.id === dep; });
    if (dep && (!preceding || preceding.due > deadline)) return "Choose an existing prerequisite due on or before this milestone.";
    if (!Array.isArray(d.milestones)) d.milestones = [];
    d.milestones.push({ id: uid("milestone"), title: title, owner: owner, due: deadline, dep: dep, createdBy: role, createdAt: nowStamp(), completedAt: "", blockedReason: "", note: String(v.note || "").trim().slice(0,1000) });
    log(d, role, "Added milestone: " + title + " · due " + deadline + " · " + owner, false);
    return "";
  }
  function updateMilestone(d, role, id, action, reason) {
    if (!workroomOpen(d, role)) return "This collaboration is not open for milestone updates.";
    var list = milestones(d), m = list.find(function(x) { return x.id === id; });
    if (!m || m.owner !== role) return "Only the assigned owner can update this milestone.";
    if (m.completedAt) return "This milestone is already completed.";
    if (action === "start") {
      if (m.dep && !list.some(function(x) { return x.id === m.dep && x.completedAt; })) return "Complete the prerequisite first.";
      if (m.startedAt && !m.blockedReason) return "This milestone is already in progress.";
      m.startedAt = m.startedAt || nowStamp(); m.blockedReason = ""; log(d, role, "Started milestone: " + m.title, false);
    } else if (action === "block") {
      reason = String(reason || "").trim();
      if (!reason || reason.length > 500) return "Enter a delay reason of up to 500 characters.";
      m.blockedReason = reason; log(d, role, "Blocked milestone: " + m.title + " — " + reason, false);
    } else if (action === "complete") {
      if (m.dep && !list.some(function(x) { return x.id === m.dep && x.completedAt; })) return "Complete the prerequisite first.";
      m.completedAt = nowStamp(); m.blockedReason = ""; log(d, role, "Completed milestone: " + m.title, false);
    } else return "Unknown milestone action.";
    return "";
  }
  function reviewNotes(draft) { return Array.isArray(draft.reviewNotes) ? draft.reviewNotes : []; }
  function addReviewNote(d, role, n, at, body) {
    if (!workroomOpen(d, role) || role !== "business") return "Only the business can add review feedback on an active deal.";
    var draft = latestDraft(d);
    if (!draft || draft.n !== n || draft.status !== "pending") return "Only the current pending draft accepts new comments.";
    at = String(at || "").trim(); body = String(body || "").trim();
    if (!/^\d{1,3}:[0-5]\d$/.test(at)) return "Use a video timestamp such as 00:12.";
    if (!body || body.length > 1000) return "Enter feedback of up to 1000 characters.";
    if (!Array.isArray(draft.reviewNotes)) draft.reviewNotes = [];
    draft.reviewNotes.push({ id: uid("note"), at: at, body: body, createdAt: nowStamp(), addressedAt: "", resolvedAt: "" });
    log(d, role, "Added feedback at " + at + " on draft " + n, false);
    return "";
  }
  function updateReviewNote(d, role, n, id) {
    if (!workroomOpen(d, role)) return "This collaboration is closed.";
    var draft = d.drafts.find(function(x) { return x.n === n; }), note = draft && reviewNotes(draft).find(function(x) { return x.id === id; });
    if (!note || note.resolvedAt) return "This comment is not open.";
    if (role === "creator" && !note.addressedAt) {
      note.addressedAt = nowStamp(); log(d, role, "Marked feedback at " + note.at + " on draft " + n + " addressed", false);
    } else if (role === "business" && note.addressedAt) {
      note.resolvedAt = nowStamp(); log(d, role, "Resolved feedback at " + note.at + " on draft " + n, false);
    } else return "The creator must address feedback before the business resolves it.";
    return "";
  }

  function unresolvedNotes(d) {
    return d.drafts.reduce(function(total,v){ return total + reviewNotes(v).filter(function(n){return !n.resolvedAt;}).length; },0);
  }
  function approvalProblem(d) {
    return unresolvedNotes(d) ? "Resolve the open time-coded feedback before final approval." : "";
  }
  function collaborationReviews(d) {
    return d.collaborationReviews && typeof d.collaborationReviews === "object" ? d.collaborationReviews : {};
  }
  function submitCollaborationReview(d, role, v) {
    if (SIDES.indexOf(role) === -1 || !d[role] || !d[role].local || status(d).key !== "completed") return "Only a participant in a completed collaboration can review.";
    var reviews = collaborationReviews(d);
    if (reviews[role]) return "You already submitted a review for this collaboration.";
    var score = Number(v.score), body = String(v.body || "").trim();
    if (!Number.isInteger(score) || score < 1 || score > 5 || !body || body.length > 1000) return "Choose a rating from 1 to 5 and provide feedback of up to 1000 characters.";
    if (!d.collaborationReviews) d.collaborationReviews = {};
    d.collaborationReviews[role] = { score:score, body:body, submittedAt:nowStamp() };
    log(d,role,"Submitted a post-collaboration review",false);
    return "";
  }
  function visibleCollaborationReviews(d, role) {
    if (SIDES.indexOf(role) === -1 || !d[role] || !d[role].local) return [];
    var reviews = collaborationReviews(d), both = !!(reviews.creator && reviews.business);
    return SIDES.filter(function(s){return reviews[s] && (s === role || both);}).map(function(s){return {side:s,score:reviews[s].score,body:reviews[s].body,submittedAt:reviews[s].submittedAt};});
  }

  root.CCStore = {
    KEY: KEY, load: load, save: save, get state() { return state; }, get error() { return loadError; },
    uid: uid, today: today, addDays: addDays, addMonths: addMonths, daysUntil: daysUntil, toCents: toCents, fmt: fmt, centsToInput: centsToInput, sum: sum, nowStamp: nowStamp,
    SIDES: SIDES, other: other, termsTotal: termsTotal, current: current, agreed: agreed, pending: pending, bothAccepted: bothAccepted,
    newDeal: newDeal, propose: propose, accept: accept, log: log, latestDraft: latestDraft, revisionsUsed: revisionsUsed, approvedOn: approvedOn,
    money: money, status: status, isActive: isActive, rights: rights, onTime: onTime, dealsFor: dealsFor, canAct: canAct, emptyState: emptyState,
    milestones: milestones, workroomOpen: workroomOpen, addMilestone: addMilestone, updateMilestone: updateMilestone, reviewNotes: reviewNotes, addReviewNote: addReviewNote, updateReviewNote: updateReviewNote,
    unresolvedNotes: unresolvedNotes, approvalProblem: approvalProblem, collaborationReviews: collaborationReviews, submitCollaborationReview: submitCollaborationReview, visibleCollaborationReviews: visibleCollaborationReviews,
    _setState: function (s) { state = s; }
  };
})(typeof window !== "undefined" ? window : globalThis);
