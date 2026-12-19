/* CreatorsHire — plans (js/plans.js)
   THE single plan source. Every surface that gates, prices or displays a
   plan reads it from here — never from a second copy of the tier map.

   Phase 1 follows the strategy case study (not a later override):
   - Creators are 100% free to create portfolio profiles, apply to briefs,
     and complete Digital Handshakes. There is no daily apply cap and no
     Creator Pro gate on applying or handshakes.
   - Businesses join a Founding Cohort: the first FOUNDING_COHORT_HIRE_CAP
     hires (completed Digital Handshakes) are free. That cap is the only
     Phase 1 limit; it replaces "first brief free, then $149".
   - Phase 2 (month 4+) Creator Premium and Business/Agency workspace
     subscriptions are described as coming later. Nothing is for sale in
     this prototype. No checkout, no upgrade buttons, no paywall CTAs.

   Honesty rules (no fake checkout — Stripe is not wired):
   - Locked Phase 2 features point at Plans with "coming later" copy —
     never a dead end, never a buy button, never a fake charge.
   - No escrow, no payments, no transaction commission, no payout
     processing; direct pay only.

   Storage: one per-account document, namespaced by Supabase user id —
     creatorhub.u.<uid>.plan.v1
   ('anon' when nobody is signed in). */

(function (root) {
  'use strict';

  /* Single configurable cap: first N completed Digital Handshakes are
     free for a business in the Founding Cohort. */
  var FOUNDING_COHORT_HIRE_CAP = 5;

  var PLANS = {
    creator: {
      free: {
        id: 'free', name: 'Creator', price: 'Free',
        blurb: 'Create a portfolio and complete Digital Handshakes — 100% free in Phase 1. Applying to briefs is always free.',
        features: ['Public profile with portfolio', 'Apply to every open brief, always free', 'Digital Handshake and private deal rooms', 'Direct pay from brands, 0% commission']
      },
      premium: {
        id: 'premium', name: 'Creator Premium', price: 'Coming later (month 4+)',
        blurb: 'A job-seeker upgrade. Nothing is for sale in Phase 1. Premium never changes where your applications appear, and applying stays free.',
        features: ['Profile view analytics (which brands viewed your portfolio)', 'Saved searches and brief alerts', 'Automated usage-rights expiry alerts']
      }
    },
    business: {
      founding: {
        id: 'founding', name: 'Founding Cohort', price: 'Free — first 5 hires',
        blurb: 'Post structured briefs, shortlist creators and complete Digital Handshakes. Your first 5 hires are free.',
        features: ['Post structured briefs', 'Review applicants and send offers', 'Digital Handshake on every deal', 'First 5 hires free', '0% commission — you pay creators directly']
      },
      workspace: {
        id: 'workspace', name: 'Business & Agency workspace', price: 'Coming later (month 4+)',
        blurb: 'A hiring-team upgrade. Nothing is for sale in Phase 1.',
        features: ['Unlimited active briefs', 'Advanced cross-border and format search filters', 'Multi-seat team permissions (Hiring Owner, Reviewer, Final Approver)', 'Client-ready shortlist exports', 'Exclusivity tracking']
      }
    }
  };

  /* HUB-14 premium plans (js/premium-live.js, switch CH_FEATURES.premium, off unless set to true).
     Owner decision: 0% commission; Creator Hub earns from optional plans only. The core loop (posting
     briefs, applying, chat, Digital Handshakes, hiring) stays free on every plan.
     PRICES ARE PLACEHOLDERS, not decided pricing: change them here and nowhere else. Paid sign-up is not
     open: no card is taken and nothing is charged (the pricing page shows "coming soon"). */
  var PREMIUM_PRICE_PLACEHOLDERS = { brand_pro: '$49', brand_team: '$149', creator_pro: '$9' };
  var PREMIUM = {
    free: {
      id: 'free', audience: 'both', name: 'Free', price: '$0',
      blurb: 'Everything you need to hire and get hired. 0% commission on every deal.',
      features: ['Post briefs and review applicants', 'Apply to every open brief', 'Chat and private deal rooms', 'Digital Handshake and hiring', 'Direct pay between brand and creator, 0% commission']
    },
    brand_pro: {
      id: 'brand_pro', audience: 'brand', name: 'Brand Pro', price: PREMIUM_PRICE_PLACEHOLDERS.brand_pro, per: 'per workspace / month',
      blurb: 'For brands hiring every month. Belongs to the workspace, so every member gets it.',
      features: ['Advanced search on Find Creators: reach, niche, verified socials and past results', 'Brand kit on your briefs (logo, colours, tone, do\u2019s and don\u2019ts)', 'Performance reports: per-creator and per-deal results'],
      key: ['advanced_search', 'brand_kit', 'performance_reports']
    },
    brand_team: {
      id: 'brand_team', audience: 'brand', name: 'Brand Team', price: PREMIUM_PRICE_PLACEHOLDERS.brand_team, per: 'per workspace / month',
      blurb: 'Brand Pro for hiring teams and agencies.',
      features: ['Everything in Brand Pro', 'For agencies and larger hiring teams', 'Extra team features are still being decided'],
      key: ['advanced_search', 'brand_kit', 'performance_reports', 'team_roles']
    },
    creator_pro: {
      id: 'creator_pro', audience: 'creator', name: 'Creator Pro', price: PREMIUM_PRICE_PLACEHOLDERS.creator_pro, per: 'per month',
      blurb: 'Optional extras for your profile. Applying stays free and Pro never changes where your applications appear.',
      features: ['Custom portfolio link', 'Profile stats: profile views and brand saves', 'A \u201cPro\u201d label on your profile. It marks a paid plan; it is not a quality or verification mark.'],
      key: ['portfolio_link', 'profile_stats', 'pro_badge']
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
    /* A hire = a deal with terms accepted by both sides, for this account
       only. Sample / seeded records do not count toward the Founding Cohort cap. */
    try {
      if (!root.CCStore || !root.CCStore.state) return 0;
      var side = role() === 'brand' ? 'business' : 'creator';
      var deals = (typeof root.CCStore.dealsFor === 'function') ? root.CCStore.dealsFor(side) : (root.CCStore.state.deals || []);
      var n = 0;
      deals.forEach(function (d) {
        if (!d || d.sample) return;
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


  /* ---------------- server-side hire allowance (HC-16.03) ----------------
     For a signed-in (non-demo) business the database is the source of truth: it
     counts hires in an append-only ledger and refuses the acceptance that would
     exceed the free allowance. The browser only displays what it is told. */
  var server = { row: null, loading: false, loaded: false };
  function signedIn() { return !!(root.CH_AUTH && root.CH_AUTH.user && !root.CH_AUTH.demo && root.CH_AUTH.client); }
  function loadServerAllowance() {
    if (!signedIn() || server.loading) return;
    server.loading = true;
    root.CH_AUTH.client.rpc('my_hire_allowances').then(function (r) {
      server.loading = false;
      if (r.error || !Array.isArray(r.data)) return;
      server.loaded = true;
      server.row = r.data[0] || null;
      try { if (typeof root.CH_route === 'function' && /^#\/plans/.test(root.location.hash)) root.CH_route(true); } catch (e) {}
    }, function () { server.loading = false; });
  }
  if (root.document) root.document.addEventListener('ch-auth-ready', loadServerAllowance);

  /* ---------------- the plan ---------------- */
  function foundingCap() { return FOUNDING_COHORT_HIRE_CAP; }
  function foundingRemaining(hires) { return Math.max(0, FOUNDING_COHORT_HIRE_CAP - (hires || 0)); }

  function getPlan() {
    var doc = readDoc();
    var rk = roleKey();
    var hires = hiresCount();
    var remaining = rk === 'business' ? foundingRemaining(hires) : null;
    var cap = FOUNDING_COHORT_HIRE_CAP, source = 'browser';
    if (signedIn()) {
      if (!server.loaded) loadServerAllowance();
      source = server.loaded ? 'server' : 'loading';
      if (rk === 'business' && server.row) {
        hires = server.row.hires_used; cap = server.row.free_hires; remaining = server.row.remaining;
      } else if (rk === 'business') { hires = 0; remaining = cap; }
    }
    var tier = rk === 'business' ? 'founding' : 'free';
    var out = {
      role: rk,
      tier: tier,
      phase: 1,
      plan: PLANS[rk][tier === 'founding' ? 'founding' : 'free'],
      briefsPosted: briefsCreatedCount(),
      activeBriefs: rk === 'business' ? activeBriefsCount() : 0,
      hires: hires,
      foundingHireCap: cap,
      foundingHiresRemaining: remaining,
      hireSource: source,
      hireOrg: server.row ? server.row.org_name : null,
      applicationsToday: rk === 'creator' ? applicationsToday() : 0,
      applicationsRemaining: Infinity,
      proWaitlist: !!doc.proWaitlist,
      proWaitlistedAt: doc.proWaitlistedAt || null,
      seats: Array.isArray(doc.seats) ? doc.seats : [],
      upgradedAt: null
    };
    out.canPostBrief = canPostBrief(out);
    out.canHire = canHire(out);
    out.postBriefBlock = postBriefBlockReason(out);
    out.hireBlock = hireBlockReason(out);
    return out;
  }

  function canPostBrief(plan) {
    plan = plan || getPlan();
    if (plan.role !== 'business') return true;
    return (plan.hires || 0) < (plan.foundingHireCap || FOUNDING_COHORT_HIRE_CAP);
  }
  function canHire(plan) {
    plan = plan || getPlan();
    if (plan.role !== 'business') return true;
    return (plan.hires || 0) < (plan.foundingHireCap || FOUNDING_COHORT_HIRE_CAP);
  }
  function cohortCapMessage() {
    return 'The Founding Cohort includes your first ' + FOUNDING_COHORT_HIRE_CAP +
      ' hires. A Business & Agency workspace subscription is coming later (month 4+) and is not for sale yet.';
  }
  function postBriefBlockReason(plan) {
    plan = plan || getPlan();
    if (plan.role !== 'business' || canPostBrief(plan)) return null;
    return cohortCapMessage();
  }
  function hireBlockReason(plan) {
    plan = plan || getPlan();
    if (plan.role !== 'business' || canHire(plan)) return null;
    return cohortCapMessage();
  }
  function nextBriefLine() {
    var p = getPlan();
    if (p.role !== 'business') return '';
    if (!canPostBrief(p)) return cohortCapMessage();
    var used = p.hires;
    var left = p.foundingHiresRemaining;
    return 'Founding Cohort — your first ' + p.foundingHireCap + ' hires are free. ' +
      used + ' of ' + p.foundingHireCap + ' used, ' + left + ' remaining. No payment is taken.';
  }

  /* ---------------- gates ---------------- */
  /* Phase 1: creators apply and complete Digital Handshakes with no paywall
     and no daily cap. These functions stay on the public API so callers
     keep working; they never block a creator. */
  function canApply() { return true; }
  function applyBlockReason() { return null; }
  /* Phase 2 features — visible as "coming later", not for sale, not unlockable. */
  function canAdvancedSearch() { return false; }
  function canSavedSearches() { return false; }
  function canInsights() { return false; }
  function canSharedSeats() { return false; }

  /* ---------------- saved searches (Phase 2 — stored, not sold) ---------------- */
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

  /* ---------------- shared seats (Phase 2 — stored, not sold) ---------------- */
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

  /* ---------------- plan changes (kept for stored docs; Phase 1 UI never sells a plan) ---------------- */
  function upgradeBusiness(tier) {
    if (tier !== 'single' && tier !== 'agency') return { ok: false, msg: 'Phase 2 workspace plans are not for sale yet.' };
    var doc = readDoc();
    doc.businessTier = tier;
    doc.businessUpgradedAt = todayStr();
    writeDoc(doc);
    return { ok: true, plan: getPlan() };
  }
  function cancelBusiness() {
    /* Back to the Founding Cohort record. Completing this never re-grants hires. */
    var doc = readDoc();
    doc.businessTier = 'free';
    doc.businessUpgradedAt = null;
    writeDoc(doc);
    return { ok: true, plan: getPlan() };
  }
  /* Legacy preview helpers: Phase 1 does not offer Creator Premium for sale. */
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
    PREMIUM: PREMIUM,
    PREMIUM_PRICE_PLACEHOLDERS: PREMIUM_PRICE_PLACEHOLDERS,
    FOUNDING_COHORT_HIRE_CAP: FOUNDING_COHORT_HIRE_CAP,
    getPlan: getPlan,
    refreshServerAllowance: function () { server.loaded = false; loadServerAllowance(); },
    currentRole: role,
    canPostBrief: canPostBrief,
    canHire: canHire,
    postBriefBlockReason: postBriefBlockReason,
    hireBlockReason: hireBlockReason,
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
