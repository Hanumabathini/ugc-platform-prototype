/* CreatorsHire Deal Room: data store and business rules.
  

   One canonical collaboration record per deal, read by both the Creator and the Business
   Deal Room. No backend exists yet: records are saved in this browser's localStorage only.
   Money is stored as integer cents. Potential, contracted, invoiced, reported-paid and
   confirmed-received amounts are computed separately and never added together.

   Hiring model: businesses post job briefs (business.jobPosts), creators apply, the
   business shortlists, and both sides agree terms through the Digital Handshake.
   There is no escrow, no payout processing and no commission: payment goes directly
   from the business to the creator and invoices record what was REPORTED paid.

   PRIVACY — Deal Room is private under each account. Each user sees only their own
   personal data and work; nothing is shared across accounts:
   - Every localStorage key is namespaced by the signed-in user's Supabase id:
     "hub-dealroom-<uid>-store-v1". No Deal Room data is ever read from or written to
     a device-wide shared key. The prototype's old device-wide key
     ("creatorhub.commandCenter.v1") is never read by this store; it is orphaned data.
   - On sign-in / sign-out / account change the app shell calls setAccount(uid), which
     discards the previous account's in-memory state and loads ONLY the new account's
     namespaced store. With no account signed in, the store is an empty in-memory
     state and save() refuses to write anything.
   - Sample records are opt-in per account (banner button) and live only in that
     account's namespaced store — never one device-wide shared sample store.
   - Deals are visible only to the parties involved: dealsFor() filters to the viewing
     side, and each deal stamps the creating side's account id (creatorUid /
     businessUid) so a record that names no involvement by the current account is
     dropped on load. Cross-account sync of the shared record needs the backend;
     until then each account holds its own private copy and nothing is readable
     across accounts on the same device.

   Kept for backward compatibility with saved records, never rendered: the old
   campaign-execution collections (business.campaigns, business.assets,
   business.performance) and the creator content/services/social collections. They stay
   in the saved shape so old records still load; no new code reads them for display. */

(function (root) {
  "use strict";

  var KEY_BASE = "hub-dealroom-";

  var SCHEMA = 1;

  /* The signed-in user's Supabase id. Empty when signed out. The app shell sets it via
     setAccount() on every auth change; nothing in this store invents or guesses it. */
  var activeUid = "";

  /* Namespaced key for one account's store. Never a device-wide shared key. */
  function key() { return activeUid ? KEY_BASE + activeUid + "-store-v1" : ""; }

  function accountId() { return activeUid; }

  /* Switch accounts: discard the previous account's in-memory state completely, then
     load ONLY the new account's namespaced store. Passing an empty id signs out: the
     store becomes an empty in-memory state that is never persisted. */
  function setAccount(uid) {
    uid = String(uid || "").trim();

    if (uid === activeUid) return state;

    activeUid = uid;

    state = null;

    loadError = "";

    return load();
  }

  function clearAccount() { return setAccount(""); }

  /* ---------- small helpers ---------- */

  function uid(p) { return (p || "r") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  function today() { return toISO(new Date()); }

  function addDays(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return toISO(d); }

  function addMonths(iso, n) { var d = new Date(iso + "T12:00:00"); var day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); var last = new
Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return toISO(d); }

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

  /* ---------- identity ---------- */

  /* Demo placeholder names are never a real identity. Anything saved as "Demo Creator"
     or "Demo Brand" is treated as unset, so workspace headers never show them as the user. */
  function cleanName(n) {
    var s = String(n || "").trim();

    if (s === "Demo Creator" || s === "Demo Brand") return "";

    return s;
  }

  /* The name shown for the signed-in user in workspace headers. Empty when unknown;
     callers fall back to a neutral label ("Your studio" / "Your business"), never a demo name. */
  function displayName(role) { return state && state.people ? cleanName(state.people[role]) : ""; }

  /* Party name inside a deal record. Falls back to the plain role word, never a demo name. */
  function partyName(side) { return displayName(side) || (side === "creator" ? "Creator" : "Business"); }

  /* Set the signed-in identity (called by the app shell once auth resolves the real user). */
  function setIdentity(role, name) {
    if (!state) load();

    if (role !== "creator" && role !== "business") return false;

    state.people[role] = cleanName(name);

    return save();
  }

  /* ---------- state ---------- */

  function emptyState() {
    return {
      schema: SCHEMA,
      people: { creator: "", business: "" },
      creator: { capacityPerWeek: 3, brands: [], services: [], content: [], templates: [], social: [], profile: {} },
      business: { jobPosts: [], roster: [], campaigns: [], assets: [], performance: [] },
      deals: []
    };
  }

  var state = null, loadError = "";

  function load() {
    loadError = "";

    /* Signed out: empty in-memory state, and nothing is read from any stored key —
       least of all the prototype's old device-wide shared key, which this store never reads. */
    if (!activeUid) { state = emptyState(); return state; }

    var raw = null;

    try { raw = root.localStorage.getItem(key()); } catch (e) { loadError = "This browser blocks local storage, so records will not survive a refresh."; }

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
        market: s.market && typeof s.market === "object" ? s.market : undefined,
        /* Deal Room v2 workspace data (settings, team, notifications read
           state, reports, shortlist criteria). Owned by js/deal-data.js. */
        dealRoom: s.dealRoom && typeof s.dealRoom === "object" ? s.dealRoom : undefined
      };

      /* Migrate legacy demo placeholder names to unset. */
      state.people.creator = cleanName(state.people.creator);
      state.people.business = cleanName(state.people.business);

      /* Muse fixes: deals saved with a blank party name (an application from an account whose signup
         role was not creator) get the stored name or the plain role word. */
      state.deals.forEach(function (d) {
        ["creator", "business"].forEach(function (side) {
          if (d && d[side] && typeof d[side] === "object" && !String(d[side].name == null ? "" : d[side].name).trim()) d[side].name = d[side].local ? partyName(side) : (side === "creator" ? "Creator" : "Business");
        });
      });

      /* Guard the capacity limit: a finite number of at least 1. */
      if (!Number.isFinite(state.creator.capacityPerWeek) || state.creator.capacityPerWeek < 1) state.creator.capacityPerWeek = 3;

      if (!Array.isArray(state.business.jobPosts)) state.business.jobPosts = [];

      if (!Array.isArray(state.business.roster)) state.business.roster = [];

      /* Defense in depth: drop any deal that stamps account ids for other accounts
         only — a record naming no involvement by the current account never surfaces. */
      state.deals = state.deals.filter(function (d) {
        if (d.creatorUid && d.creatorUid !== activeUid && d.businessUid && d.businessUid !== activeUid) return false;

        return true;
      });

    } catch (e) {
      try { root.localStorage.setItem(key() + ".unreadable." + Date.now(), raw); } catch (e2) {}

      loadError = "Saved Deal Room data could not be read. A copy was kept and an empty workspace was started.";

      state = emptyState();
    }

    return state;
  }

  function save() {
    /* Signed out: refuse to write. No signed-out data may land in any stored key. */
    if (!activeUid) { loadError = "Sign in to save your Deal Room. Nothing is saved without an account."; return false; }

    try { root.localStorage.setItem(key(), JSON.stringify(state)); return true; }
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
      // Muse fixes: a party is never nameless ("Private to Wayfarer Rail and ."); fall back to the role word.
      creator: { name: String(o.creatorName == null ? "" : o.creatorName).trim() || (o.creatorLocal ? partyName("creator") : "Creator"), local: !!o.creatorLocal },
      business: { name: String(o.businessName == null ? "" : o.businessName).trim() || (o.businessLocal ? partyName("business") : "Business"), local: !!o.businessLocal },
      /* Account ids of the parties involved, stamped for the creating side. A deal that
         names no involvement by the current account is dropped on load. */
      creatorUid: o.creatorUid || (o.creatorLocal ? activeUid : ""),
      businessUid: o.businessUid || (o.businessLocal ? activeUid : ""),
      jobPostId: o.jobPostId || "", campaignId: o.campaignId || "", origin: o.origin || "direct",
      shortlisted: !!o.shortlisted,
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

    return { potential: potential, contracted: contracted, notInvoiced: Math.max(0, contracted - invoiced), invoiced: invoiced, open: open, overdue: overdue,
reported: reported, confirmed: confirmed };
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

      return { key: "payment", label: "Approved, payment open" };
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

    var st = !start ? (appr && t.licenseAfterPayment ? "Waiting for confirmed payment" : "Not active yet") : left < 0 ? "Expired" : left <= 30 ? "Expiring" :
"Active";

    return { terms: t, start: start, end: end, exclusivityEnd: exclEnd, daysLeft: left, label: st };
  }

  function onTime(d) {
    var a = agreed(d); if (!a || !a.terms.deadline || !d.drafts.length) return null;

    return d.drafts[0].submittedOn <= a.terms.deadline;
  }

  /* Which deals each Deal Room may see. The local creator and business workspaces on this
     device stand in for two accounts until a backend with real accounts exists. */
  function dealsFor(side) { return state.deals.filter(function (d) { return d[side].local; }); }

  /* Can `role` perform an action that belongs to `side`? Yes when it is that side, or when the
     other party is not on this device and the action is being recorded on their behalf. */
  function canAct(d, side, role) { return role === side || !d[side].local; }

  /* ---------- hiring: job posts, applicants, shortlist ---------- */

  function jobPostById(id) { return (state.business.jobPosts || []).filter(function (j) { return j.id === id; })[0] || null; }

  /* Applications: deals that started as an application. Filtered to one job post when given. */
  function applicantsFor(jobPostId) {
    return state.deals.filter(function (d) {
      if (d.origin !== "application") return false;

      if (jobPostId === undefined || jobPostId === null) return true;

      if (jobPostId === "") return !d.jobPostId;

      return d.jobPostId === jobPostId;
    });
  }

  /* Shortlist: deals the business flagged as shortlisted. One flag on the deal record, so the
     business Shortlist tab and the creator Shortlisted tab always agree. */
  function shortlistedFor(side) { return dealsFor(side).filter(function (d) { return d.shortlisted && !d.closed; }); }

  function setShortlisted(d, on) { d.shortlisted = !!on; log(d, "business", on ? "Shortlisted this application." : "Removed this application from the shortlist."); }

  /* ---------- single source of truth: decisions waiting ---------- */

  /* Deals needing a decision: terms proposed but not yet accepted by both sides, not closed.
     The header count and the pipeline "Needs a decision" count both derive from this one
     list, so they can never disagree. */
  function needsDecisionList(side) {
    return dealsFor(side).filter(function (d) {
      if (d.closed) return false;

      var k = status(d).key;

      return k === "proposal" || k === "draft";
    });
  }

  /* ---------- capacity, derived from the same deal data everywhere ---------- */

  /* Capacity this week: agreed work with a deadline in the next 7 days, counted once per
     deal from the deal record only (never mixed with a separate content count, which is
     what let the old display read "4 of 3"). The number shown never exceeds the limit:
     `shown` is capped at the limit and any overflow is stated in words beside it. */
  function capacity() {
    var limit = (state.creator && state.creator.capacityPerWeek) || 3;

    if (!Number.isFinite(limit) || limit < 1) limit = 3;

    var used = state.deals.filter(function (d) {
      if (!d.creator.local || d.closed) return false;

      var a = agreed(d); if (!a || !a.terms.deadline) return false;

      var n = daysUntil(a.terms.deadline);

      return n !== null && n >= 0 && n <= 7;
    }).length;

    return { used: used, limit: limit, shown: Math.min(used, limit), overflow: Math.max(0, used - limit) };
  }

  root.CCStore = {
    get KEY() { return key(); }, key: key, accountId: accountId, setAccount: setAccount, clearAccount: clearAccount,
    load: load, save: save, get state() { return state; }, get error() { return loadError; },
    uid: uid, today: today, addDays: addDays, addMonths: addMonths, daysUntil: daysUntil, toCents: toCents, fmt: fmt, centsToInput: centsToInput, sum: sum,
nowStamp: nowStamp,
    displayName: displayName, partyName: partyName, setIdentity: setIdentity,
    SIDES: SIDES, other: other, termsTotal: termsTotal, current: current, agreed: agreed, pending: pending, bothAccepted: bothAccepted,
    newDeal: newDeal, propose: propose, accept: accept, log: log, latestDraft: latestDraft, revisionsUsed: revisionsUsed, approvedOn: approvedOn,
    money: money, status: status, isActive: isActive, rights: rights, onTime: onTime, dealsFor: dealsFor, canAct: canAct, emptyState: emptyState,
    jobPostById: jobPostById, applicantsFor: applicantsFor, shortlistedFor: shortlistedFor, setShortlisted: setShortlisted,
    needsDecisionList: needsDecisionList, capacity: capacity,
    _setState: function (s) { state = s; }
  };

})(typeof window !== "undefined" ? window : globalThis);
