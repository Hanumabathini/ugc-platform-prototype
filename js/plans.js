/* Creator Hub — plans (js/plans.js)
   THE single plan source. Every surface that gates, prices or displays a
   plan reads it from here — never from a second copy of the tier map.

   Tier / feature map (strategy report, Deliverable 3 product spec +
   Deliverable 4 pricing, Dec 3 2026 — prices are test hypotheses):
   - Creators (founder decision, 2026-12-03, overrides the strategy report):
     Creator Free = community (profile, feed, network, messages, browse briefs).
     Creator Pro = brand work (applying, offers, handshakes, deal tools, saved
     searches, insights). Proposed $19–29/mo, not final. Verification and
     search ranking are never paid.
   - Businesses: free first brief → Single Campaign $149 US / ₹1,999 India
     (ONE active brief) → Agency Seat $249 US / ₹9,999 India (multiple
     active briefs + advanced talent search + saved shortlists + shared
     seats). NO paywall is shown before the first hire — the conversion
     moment is after the free brief converts to a hire.
   - Billing screen: current plan, free-brief status, upgrade to Single
     Campaign / Agency Seat, invoices, cancel.

   Honesty rules (no fake checkout — Stripe is not wired):
   - An upgrade records the plan change locally and says so in plain copy:
     billing is wired at conversion; no payment is taken here.
   - Creator Pro has no buy button: "Preview Creator Pro" records a local
     preview with honest copy, never a purchase.
   - A locked feature always shows a CLEAR upgrade path to the Plans page —
     never a dead end, never a fake button, never "Payment setup is
     unavailable" (that string does not exist anywhere in the rebuild).
   - No escrow, no payments, no transaction commission, no payout
     processing; direct pay only.

   Storage: one per-account document, namespaced by Supabase user id — the
   same scheme as every other per-user store:
     creatorhub.u.<uid>.plan.v1
   ('anon' when nobody is signed in). Defaults: creator Free; business
   free-first-brief, driven by the existing briefsCreatedCount. */

(function (root) {
  'use strict';

  var FREE_APPLICATIONS_PER_DAY = 5; /* Strategy §3f spam rule: max 5
    applications per day per creator in the pilot. Free is limited; Pro is
    unlimited. */
  var AGENCY_ACTIVE_BRIEF_CAP = 10; /* "Multiple active briefs" — a sanity
    cap, shown as "multiple", not as a number, in UI copy. */

  var PLANS = {
    creator: {
      free: {
        id: 'free', name: 'Creator Free', price: 'Free',
        blurb: 'Your place in the community: profile, feed, network and messages. Browse every open brief.',
        features: ['Public profile with portfolio', 'Home feed, Network and Messages', 'Browse every open brief', 'Rate calculator']
      },
      pro: {
        id: 'pro', name: 'Creator Pro', price: '$19–29 a month',
        blurb: 'Proposed price, not final. Where brand work happens: apply to briefs, agree terms and get paid.',
        features: ['Apply to briefs and receive offers', 'Digital Handshake agreements', 'Deals, usage ledger and payment tracking', 'Saved searches and alerts', 'Profile insights (when traffic makes them meaningful)']
      }
    },
    business: {
      free: {
        id: 'free', name: 'Free first brief', price: 'Free',
        blurb: 'Your first paid brief costs nothing. Post it, review applicants, send an offer — the full hiring flow, free.',
        features: ['1 brief, ever, free', 'Unlimited applications on it', 'Digital Handshake on every deal', 'Usage-rights ledger included']
      },
      single: {
        id: 'single', name: 'Single Campaign', price: '$149 US / ₹1,999 India',
        blurb: 'For your next brief after the free one. One campaign, one fixed price, no commission on what you pay the creator.',
        features: ['1 active brief at a time', 'Unlimited applications', 'Side-by-side creator comparison', 'Usage-rights ledger included']
      },
      agency: {
        id: 'agency', name: 'Agency Seat', price: '$249 US / ₹9,999 India',
        blurb: 'For teams hiring across several briefs at once. Multiple active briefs, advanced talent search, saved shortlists and shared seats.',
        features: ['Multiple active briefs', 'Advanced talent search', 'Saved shortlists', 'Shared hiring seats', 'Everything in Single Campaign']
      }
    }
  };

  /* ---------------- per-account storage ---------------- */
  function currentUserId() {
    try {
      if (typeof root.pfAuthUser === 'function') { var u = root.pfAuthUser(); if (u && u.id) return String(u.id); }
      if (root.CH_AUTH && root.CH_AUTH.user && root.CH_AUTH.user.id) return String(root.CH_AUTH.user.id);
      if (root.AppState && root.AppState.user && root.AppState.user.id) return String(root.AppState.user.id);
      if (root.Market && typeof root.Market.currentUserId === 'function') { var m = root.Market.currentUserId(); if (m) return String(m); }
    } catch (e) {}
    return null;
  }
  function planKey() { return 'creatorhub.u.' + (currentUserId() || 'anon') + '.plan.v1'; }
  function readDoc() {
    try {
      var v = JSON.parse(root.localStorage.getItem(planKey()) || 'null');
      if (v && typeof v === 'object') return v;
    } catch (e) {}
    return {};
  }
  function writeDoc(doc) {
    try { root.localStorage.setItem(planKey(), JSON.stringify(doc)); return true; } catch (e) { return false; }
  }
  function role() {
    try {
      if (typeof root.CH_getRole === 'function') return root.CH_getRole();
      if (root.role === 'creator' || root.role === 'brand') return root.role;
    } catch (e) {}
    return 'creator';
  }
  function roleKey() { return role() === 'brand' ? 'business' : 'creator'; }

  /* ---------------- counts (from the live stores, never invented) ---------------- */
  function todayStr() {
    try {
      if (root.CCStore && typeof root.CCStore.today === 'function') return root.CCStore.today();
    } catch (e) {}
    return new Date().toISOString().slice(0, 10);
  }
  function briefsCreatedCount() {
    try {
      if (root.Market && typeof root.Market.briefsCreatedCount === 'function') return root.Market.briefsCreatedCount();
    } catch (e) {}
    return 0;
  }
  function activeBriefsCount() {
    try {
      if (!root.Market || typeof root.Market.briefs !== 'function') return 0;
      var uid = currentUserId();
      return root.Market.briefs().filter(function (b) {
        return b && b.businessLocal && !b.sample && (!uid || b.ownerUid === uid || !b.ownerUid);
      }).length;
    } catch (e) { return 0; }
  }
  function hiresCount() {
    /* A hire = a deal with terms accepted by both sides. Counted from the
       shared Deal Room record for this account only. */
    try {
      if (!root.CCStore || !root.CCStore.state) return 0;
      var deals = root.CCStore.state.deals || [];
      var n = 0;
      deals.forEach(function (d) {
        try { if (root.CCStore.agreed && root.CCStore.agreed(d)) n++; } catch (e) {}
      });
      return n;
    } catch (e) { return 0; }
  }
  function applicationsToday() {
    try {
      if (!root.Market || typeof root.Market.myApplications !== 'function') return 0;
      var t = todayStr();
      return root.Market.myApplications().filter(function (a) { return a && a.createdOn === t; }).length;
    } catch (e) { return 0; }
  }

  /* ---------------- the plan ---------------- */
  function getPlan() {
    var doc = readDoc();
    var rk = roleKey();
    var tier = doc[rk + 'Tier'] || 'free';
    if (rk === 'creator' && tier !== 'free' && tier !== 'pro') tier = 'free';
    if (rk === 'business' && ['free', 'single', 'agency'].indexOf(tier) === -1) tier = 'free';
    var created = briefsCreatedCount();
    var freeUsed = created > 0;
    var out = {
      role: rk,
      tier: tier,
      plan: PLANS[rk][tier],
      freeBriefUsed: freeUsed,
      freeBriefAvailable: !freeUsed,
      briefsPosted: created,
      activeBriefs: rk === 'business' ? activeBriefsCount() : 0,
      hires: hiresCount(),
      applicationsToday: rk === 'creator' ? applicationsToday() : 0,
      /* meghana, 2026-12-03: Creator Free is the community; applying is Creator Pro. */
      applicationsRemaining: rk === 'creator' ? (tier === 'pro' ? Infinity : 0) : Infinity,
      proWaitlist: !!doc.proWaitlist,
      proWaitlistedAt: doc.proWaitlistedAt || null,
      seats: Array.isArray(doc.seats) ? doc.seats : [],
      upgradedAt: doc[rk + 'UpgradedAt'] || null
    };
    out.canPostBrief = canPostBrief(out);
    out.postBriefBlock = postBriefBlockReason(out);
    return out;
  }

  function canPostBrief(plan) {
    plan = plan || getPlan();
    if (plan.role !== 'business') return true;
    if (plan.tier === 'agency') return plan.activeBriefs < AGENCY_ACTIVE_BRIEF_CAP;
    if (plan.tier === 'single') return plan.activeBriefs < 1;
    return plan.briefsPosted < 1; /* free: the one free first brief, ever */
  }
  function postBriefBlockReason(plan) {
    plan = plan || getPlan();
    if (plan.role !== 'business' || canPostBrief(plan)) return null;
    if (plan.tier === 'free') return 'Your free first brief has been used. Upgrade to Single Campaign ($149 US / ₹1,999 India) for your next brief — or Agency Seat ($249 US / ₹9,999 India) for several at once. See Plans.';
    if (plan.tier === 'single') return 'Single Campaign covers 1 active brief at a time. Close or finish your open brief, or upgrade to Agency Seat ($249 US / ₹9,999 India) for multiple active briefs. See Plans.';
    return 'Agency Seat covers multiple active briefs. Finish or close one to post another. See Plans.';
  }
  function nextBriefLine() {
    var p = getPlan();
    if (p.role !== 'business') return '';
    if (p.tier === 'agency') return 'Agency Seat — multiple active briefs. No payment is taken here.';
    if (p.tier === 'single') return 'Single Campaign — $149 (US) / ₹1,999 (India) for this brief. No payment is taken here.';
    return p.freeBriefAvailable
      ? 'Your first brief is free. No payment is taken.'
      : 'Your free first brief has been used — the next brief is a Single Campaign ($149 US / ₹1,999 India). No payment is taken here.';
  }

  /* ---------------- gates ---------------- */
  function canApply() {
    var p = getPlan();
    if (p.role !== 'creator') return true;
    return p.tier === 'pro';
  }
  function applyBlockReason() {
    var p = getPlan();
    if (canApply()) return null;
    return 'Applying to brand deals is part of Creator Pro. Creator Free is your place in the community; Creator Pro is where brand work happens. Billing is not live yet, so turning Pro on is a preview on this device and nothing is charged.';
  }
  function canAdvancedSearch() { var p = getPlan(); return p.role === 'business' && p.tier === 'agency'; }
  function canSavedSearches() { var p = getPlan(); return p.role === 'creator' && p.tier === 'pro'; }
  function canInsights() { var p = getPlan(); return p.role === 'creator' && p.tier === 'pro'; }
  function canSharedSeats() { var p = getPlan(); return p.role === 'business' && p.tier === 'agency'; }

  /* ---------------- saved searches (Creator Pro) ---------------- */
  function savedSearches() {
    var doc = readDoc();
    return Array.isArray(doc.savedSearches) ? doc.savedSearches : [];
  }
  function saveSearch(name, filters) {
    var doc = readDoc();
    doc.savedSearches = savedSearches();
    doc.savedSearches.unshift({ id: 'ss-' + Date.now(), name: String(name || 'Saved search').slice(0, 60), filters: filters || {}, savedOn: todayStr() });
    doc.savedSearches = doc.savedSearches.slice(0, 10);
    writeDoc(doc);
    return doc.savedSearches[0];
  }
  function removeSearch(id) {
    var doc = readDoc();
    doc.savedSearches = savedSearches().filter(function (s) { return s.id !== id; });
    writeDoc(doc);
  }

  /* ---------------- shared seats (Agency Seat) ---------------- */
  function addSeat(name, email) {
    var doc = readDoc();
    doc.seats = Array.isArray(doc.seats) ? doc.seats : [];
    doc.seats.push({ id: 'seat-' + Date.now(), name: String(name || '').slice(0, 80), email: String(email || '').slice(0, 120), addedOn: todayStr() });
    writeDoc(doc);
    return doc.seats[doc.seats.length - 1];
  }
  function removeSeat(id) {
    var doc = readDoc();
    doc.seats = (Array.isArray(doc.seats) ? doc.seats : []).filter(function (s) { return s.id !== id; });
    writeDoc(doc);
  }

  /* ---------------- plan changes (honest: recorded locally, no payment taken) ---------------- */
  function upgradeBusiness(tier) {
    if (tier !== 'single' && tier !== 'agency') return { ok: false, msg: 'Choose Single Campaign or Agency Seat.' };
    var doc = readDoc();
    doc.businessTier = tier;
    doc.businessUpgradedAt = todayStr();
    writeDoc(doc);
    return { ok: true, plan: getPlan() };
  }
  function cancelBusiness() {
    /* Back to the free tier. The free first brief stays used if it was
       used — cancelling never re-grants a free brief. */
    var doc = readDoc();
    doc.businessTier = 'free';
    doc.businessUpgradedAt = null;
    writeDoc(doc);
    return { ok: true, plan: getPlan() };
  }
  /* Creator Pro preview: recorded locally with honest copy. No payment is taken. */
  function upgradeCreator() {
    var doc = readDoc();
    doc.creatorTier = 'pro';
    doc.creatorUpgradedAt = todayStr();
    writeDoc(doc);
    return { ok: true, plan: getPlan() };
  }
  function cancelCreator() {
    var doc = readDoc();
    doc.creatorTier = 'free';
    doc.creatorUpgradedAt = null;
    writeDoc(doc);
    return { ok: true, plan: getPlan() };
  }
  function joinProWaitlist() {
    var doc = readDoc();
    doc.proWaitlist = true;
    doc.proWaitlistedAt = todayStr();
    writeDoc(doc);
    return { ok: true };
  }
  function leaveProWaitlist() {
    var doc = readDoc();
    doc.proWaitlist = false;
    doc.proWaitlistedAt = null;
    writeDoc(doc);
    return { ok: true };
  }

  /* Invoices: there is no Stripe checkout wired, so there are no real
     invoices to list. Returning an empty list (with the reason) is the
     honest shape — never a fabricated invoice row. */
  function invoices() { return []; }

  root.Plans = {
    PLANS: PLANS,
    FREE_APPLICATIONS_PER_DAY: FREE_APPLICATIONS_PER_DAY,
    getPlan: getPlan,
    currentRole: role,
    canPostBrief: canPostBrief,
    postBriefBlockReason: postBriefBlockReason,
    nextBriefLine: nextBriefLine,
    canApply: canApply,
    applyBlockReason: applyBlockReason,
    canAdvancedSearch: canAdvancedSearch,
    canSavedSearches: canSavedSearches,
    canInsights: canInsights,
    canSharedSeats: canSharedSeats,
    savedSearches: savedSearches,
    saveSearch: saveSearch,
    removeSearch: removeSearch,
    addSeat: addSeat,
    removeSeat: removeSeat,
    upgradeBusiness: upgradeBusiness,
    cancelBusiness: cancelBusiness,
    upgradeCreator: upgradeCreator,
    cancelCreator: cancelCreator,
    joinProWaitlist: joinProWaitlist,
    leaveProWaitlist: leaveProWaitlist,
    invoices: invoices,
    briefsCreatedCount: briefsCreatedCount,
    activeBriefsCount: activeBriefsCount,
    hiresCount: hiresCount,
    applicationsToday: applicationsToday
  };

})(typeof window !== 'undefined' ? window : globalThis);
