/* ============================================================
   CREATOR HUB — app shell (js/app.js)
   The SHELL only: hash router, identity, home feed, network panel,
   messages shell, notifications shell, surface-scoped search,
   Plans pages, rate calculator, Deal Room tracker, and the seed store.

   Sibling modules (called here exactly the way the original did,
   guarded so the shell still works when a module is not loaded yet):
     js/profiles.js  — window.pfIdentity(), pfSignedInName, pfBusinessName,
                        pfStore, pfBrands, brandHref, creatorByName,
                        profileFromCreator, pfOnRoute(target),
                        renderCurrentProfile (#pfRoot), renderJoin (#joinRoot),
                        renderHomeProfile (#homeProfile), pfSyncAccount().
                        The shell mounts #pfRoot / #joinRoot / #homeProfile
                        and calls pfOnRoute('profile' | 'join' | 'feed').
                        Identity comes from pfIdentity() first: the signed-in
                        user's real name/company, never a hardcoded label.
     js/market.js    — window.Market, the shared deal store (briefs,
                        applications, offers, conversations). The shell does
                        NOT call Market.bindLegacy: the market's legacy
                        campaign shape (budget as a "$300–$900/video" string,
                        no status / deadline / videos fields) does not match
                        the shell board contract, so the shell keeps its own
                        seeded CAMPAIGNS array (same shape profiles.js uses:
                        {id, brand, slug, title, niche, budget, videos,
                        usage, deadline, deliverables, status}).
     js/plans.js     — window.Plans, THE single plan source (Phase 1 case
                        study: creators 100% free to apply and handshake;
                        businesses Founding Cohort, first 5 hires free.
                        Phase 2 plans are described as coming later and are
                        not for sale).
     js/hiring-desk.js — window.HD = {render, ui, payLine, openMessage,
                        pricingLine}; HD.render() paints into #hdRoot and is
                        the Post-a-Deal surface (#/brief).
     js/auth-guard.js  — expects a global window.setRole(role, silent);
                        the shell exposes it (role 'brand' | 'creator',
                        'business' normalised to 'brand') and keeps the
                        shared window.role global in sync for profiles.js
                        and find-deals.js. Role switching lives in Settings
                        (#/settings) only — there is no sidebar toggle and
                        no board-header toggle.
     js/find-deals.js  — window.FD = {render, open, onRoute, ui}. The shell
                        mounts <div id="fdRoot"> on #/campaigns and
                        #/campaigns/<id> and calls FD.onRoute() from the
                        router, so the board is the market.js store (full
                        niche list, budget bands to $1,199, Maya's $200 × 3
                        = $600 via Market.quote, no Verified pill, no Plans
                        gate, per-account privacy). The shell's own board
                        renderer was removed with the reconciliation; the
                        rate calculator stays, below the board.
   Data contracts: CAMPAIGNS items {id, brand, slug, title, niche, budget,
   videos, usage, deadline, deliverables, status}; CREATORS items
   {id, name, full, rate, niches, bio, views, turn, clips};
   DONE items {c, t, f} where t is "Title — Brand".

   Scope (Dec 3 redirect): NO campaign-management console — the business
   side is the Deal Room (the work-and-approvals tracker for both roles)
   plus a separate platform admin console (admin.html, built by another
   worker). The Deal Room is a TRACKING surface: active work and approvals.
   It is not campaign management and not part of admin. NO escrow, no payout
   processing, no commission — direct pay only. Plans gate features per the
   tier map in js/plans.js (creators Free with Pro locked behind proven
   hires; businesses gate on the first-hire conversion). Feed and
   opportunity board stay SEPARATE surfaces.
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- utilities ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function readJSON(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function writeJSON(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }

  /* Search must never hold an email address (FIX 2): the sidebar search box
     is type=search with no stored value, but a password manager can still
     autofill a saved login email into it, and that text must never become
     a search query or leak into Find Deals' session restore. */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function isEmailLike(s) { return EMAIL_RE.test(String(s || '').trim()); }
  function sanitizeGlobalSearch() {
    var s = document.getElementById('globalSearch');
    if (s && isEmailLike(s.value)) { s.value = ''; state.search = ''; }
  }

  /* ---------------- per-account privacy (Dec 3 02:50) ----------------
     The Deal Room is PRIVATE under each account. Every per-user key is
     namespaced by the signed-in user's Supabase id, so two accounts on
     the same device never see each other's state. Scheme:
       creatorhub.u.<supabase-user-id>.<suffix>
     with 'anon' in place of the id when nobody is signed in (demo mode).
     Public board data (seeded brief listings, feed posts, creator cards)
     stays public; everything personal is per-account: reactions,
     hidden/muted/reported posts, notification prefs and read states,
     messages and their read states, invitations, Deal Room decisions,
     your own posts, your own briefs, billing, role view.
     On sign-in, sign-out or account switch the shell reloads only that
     account's data and clears the previous account's in-memory state
     first — the QA session's handshake message leaking into the owner's
     account cannot happen again. The current user is exposed to the
     other modules as window.AppState = { user: {id, name, email, role},
     session: {user} | null } so Deal Room, market and profiles can all
     scope by the same id. */
  function currentUserId() {
    try {
      if (typeof pfAuthUser === 'function') { var u = pfAuthUser(); if (u && u.id) return String(u.id); }
      if (window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.user.id) return String(window.CH_AUTH.user.id);
      if (window.AppState && window.AppState.user && window.AppState.user.id) return String(window.AppState.user.id);
    } catch (e) {}
    return null;
  }
  function nsKey(suffix) { return 'creatorhub.u.' + (currentUserId() || 'anon') + '.' + suffix; }
  function readUser(suffix, fallback) { return readJSON(nsKey(suffix), fallback); }
  function writeUser(suffix, val) { writeJSON(nsKey(suffix), val); }
  function publishAppState() {
    try {
      var u = null;
      if (typeof pfAuthUser === 'function') {
        var au = pfAuthUser();
        if (au) {
          var md = au.user_metadata || au.metadata || {};
          u = { id: au.id || '', name: md.full_name || md.name || au.name || au.email || '', email: au.email || '', role: getRole() };
        }
      }
      window.AppState = { user: u, session: u ? { user: u } : null };
    } catch (e) { window.AppState = { user: null, session: null }; }
  }
  var currentUid = null;
  var appliedBriefIds = [];
  var appliedPostIds = [];
  function billingState() { return readUser('billing.v1', { briefsPosted: 0 }); }
  function saveBilling(b) { writeUser('billing.v1', b); }
  function loadUserState() {
    var uid = currentUserId();
    currentUid = uid;
    /* Point the shared Deal Room / marketplace store at this account, so its
       namespaced key (hub-dealroom-<uid>-store-v1) is the one that loads and
       saves. setAccount() is a no-op when the account has not changed, and
       with no account it leaves the store an empty in-memory state that is
       never persisted — signed-out work cannot leak into another account. */
    try { if (window.CCStore && typeof window.CCStore.setAccount === 'function') window.CCStore.setAccount(uid || ''); } catch (e) {}
    /* Drop any stale session snapshot left by a previous account. */
    try {
      var snap = readJSON('creatorhub.session-user.v1', null);
      if (snap && snap.id && snap.id !== uid) localStorage.removeItem('creatorhub.session-user.v1');
    } catch (e) {}
    reactions = readUser('reactions.v1', {});
    feedPrefs = readUser('feed-prefs.v1', { hidden: [], muted: [], reported: [] });
    notifPrefs = readUser('notif-prefs.v1', { applications: true, handshakes: true, briefs: true, follows: false });
    networkState = readUser('network.v1', { accepted: [], ignored: [], connected: [] });
    workhubState = readUser('dealroom.v1', { decisions: {} });
    /* Remove the previous account's own briefs/posts from the public arrays. */
    if (appliedBriefIds.length) { window.CAMPAIGNS = (window.CAMPAIGNS || []).filter(function (c) { return appliedBriefIds.indexOf(c.id) === -1; }); appliedBriefIds = []; }
    if (appliedPostIds.length) { window.FEED_POSTS = (window.FEED_POSTS || []).filter(function (x) { return appliedPostIds.indexOf(x.id) === -1; }); appliedPostIds = []; }
    /* Messages + notifications: this account's own copies (fresh seed for a new account). */
    var threads = readUser('threads.v1', null);
    window.THREADS = threads ? threads : JSON.parse(JSON.stringify(THREAD_SEED));
    var notifs = readUser('notifications.v1', null);
    window.NOTIFICATIONS = notifs ? notifs : JSON.parse(JSON.stringify(NOTIF_SEED));
    extraBriefs = readUser('briefs-extra.v1', []);
    extraBriefs.forEach(function (b) { if (b && b.id && !window.CAMPAIGNS.some(function (c) { return c.id === b.id; })) { window.CAMPAIGNS.push(b); appliedBriefIds.push(b.id); } });
    feedExtra = readUser('feed-extra.v1', []);
    feedExtra.forEach(function (x) { if (x && x.id && !window.FEED_POSTS.some(function (y) { return y.id === x.id; })) { window.FEED_POSTS.unshift(x); appliedPostIds.push(x.id); } });
    publishAppState();
  }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function initialsOf(name) {
    return String(name || '').replace(/\(.*?\)/g, '').split(/[\s·]+/).filter(function (w) { return /[A-Za-z]/.test(w); })
      .slice(0, 2).map(function (w) { return (w.replace(/[^A-Za-z]/g, '')[0] || ''); }).join('').toUpperCase() || '?';
  }

  /* ---------------- seed store (only if another module has not defined it) ---------------- */
  if (!Array.isArray(window.CREATORS)) {
    window.CREATORS = [
      { id: 'jules', name: 'Jules', full: 'Jules Ferreira', rate: 180, niches: ['skincare', 'beauty'], bio: 'Skincare & beauty UGC creator. Natural-light routines brands reuse as ads.', views: '62k', turn: '3 days', clips: ['Morning routine, day 7', 'Shelf reset in 30 seconds'] },
      { id: 'tara', name: 'Tara O.', full: 'Tara Okafor', rate: 150, niches: ['home', 'lifestyle'], bio: 'Home & lifestyle creator. Calm shelf resets, desk setups and small-space storage.', views: '48k', turn: '4 days', clips: ['Desk setup, before / after', 'Small-space storage reset'] },
      { id: 'dev', name: 'Dev', full: 'Dev Patel', rate: 220, niches: ['tech', 'gadgets'], bio: 'Tech & gadget reviewer. Honest unboxings and week-later follow-ups in tabletop 4K.', views: '91k', turn: '5 days', clips: ['Unboxing, week-later verdict', 'Travel charger, 7-day test'] },
      { id: 'maya', name: 'Maya Ruiz', full: 'Maya Ruiz', rate: 200, niches: ['fitness', 'wellness'], bio: 'Fitness & recovery creator. Real home workouts filmed in 6am light.', views: '74k', turn: '3 days', clips: ['Morning mobility flow', 'Recovery gear, real session'] },
      { id: 'luis', name: 'Luis', full: 'Luis Herrera', rate: 140, niches: ['food'], bio: 'Food creator. 90-second weeknight meals, overhead + face-cam.', views: '57k', turn: '2 days', clips: ['15-minute weeknight pasta', 'Spice blend taste test'] },
      { id: 'priya', name: 'Priya', full: 'Priya Nair', rate: 190, niches: ['skincare', 'beauty'], bio: 'Sensitive-skin testing diaries. Day 1 / 7 / 30 structure brands reuse for ads.', views: '66k', turn: '4 days', clips: ['Barrier repair, day 30', 'Sensitive-skin routine'] },
      { id: 'sam', name: 'Sam', full: 'Sam Whitfield', rate: 170, niches: ['tech', 'gadgets'], bio: 'App & SaaS explainer creator. Screen + face walkthroughs with tight scripts.', views: '39k', turn: '3 days', clips: ['Onboarding in 30 seconds', 'Habit app walkthrough'] },
      { id: 'nora', name: 'Nora L.', full: 'Nora Lindqvist', rate: 160, niches: ['home', 'fitness'], bio: 'Small-apartment systems creator. Storage, routines and calm before/afters.', views: '59k', turn: '4 days', clips: ['12m² studio reset', 'Morning routine system'] }
    ];
  }
  if (!Array.isArray(window.CAMPAIGNS)) {
    var BRIEFS = [
      ['Fern & Field', 'Shelf reset in a real entryway', 'home', 450, 'Dec 24'], ['GlowLab', 'Vitamin C diary, day 1 / 7 / 30', 'skincare', 600, 'Dec 24'],
      ['NorthPeak', 'Travel charger, one week on the road', 'tech', 520, 'Dec 27'], ['FormFit', 'Recovery bands at home, real session', 'fitness', 380, 'Dec 27'],
      ['Saffron & Co', '15-minute weeknight meal, overhead', 'food', 300, 'Dec 29'], ['Habitual', 'Onboarding in 30 seconds, screen + face', 'tech', 420, 'Dec 29'],
      ['Fern & Field', 'Desk setup for a small room', 'home', 400, 'Jan 3'], ['GlowLab', 'Barrier repair routine, sensitive skin', 'skincare', 550, 'Jan 3'],
      ['NorthPeak', 'Compact camera kit, pack and shoot', 'tech', 480, 'Jan 6'], ['FormFit', 'Morning mobility flow, 6am light', 'fitness', 360, 'Jan 6'],
      ['Saffron & Co', 'Spice blend taste test, face-cam', 'food', 280, 'Jan 8'], ['Habitual', 'Habit streaks, one honest week', 'tech', 390, 'Jan 8'],
      ['Fern & Field', 'Storage for a 12m² studio', 'home', 430, 'Jan 10'], ['GlowLab', 'Night routine, no filters', 'skincare', 580, 'Jan 10'],
      ['NorthPeak', 'Earbuds on a commute, week-later verdict', 'tech', 460, 'Jan 12'], ['FormFit', 'Resistance bands for beginners', 'fitness', 340, 'Jan 12'],
      ['Saffron & Co', 'Pantry staples, three fast meals', 'food', 310, 'Jan 14'], ['Habitual', 'First week with the app, real use', 'tech', 410, 'Jan 14'],
      ['Fern & Field', 'Entryway reset, before / after', 'home', 440, 'Jan 17'], ['GlowLab', 'Morning glow routine, natural light', 'skincare', 590, 'Jan 17'],
      ['NorthPeak', 'Laptop stand, desk setup in 30 seconds', 'tech', 470, 'Jan 20'], ['FormFit', 'Recovery after a long run', 'fitness', 370, 'Jan 20'],
      ['Saffron & Co', 'One-pan dinner, overhead + reaction', 'food', 320, 'Jan 22'], ['Habitual', 'Why I kept the streak, day 30', 'tech', 400, 'Jan 22'],
      ['Fern & Field', 'Reading nook in a small home', 'home', 420, 'Jan 24'], ['GlowLab', 'Travel skincare kit, three products', 'skincare', 560, 'Jan 24']
    ];
    window.CAMPAIGNS = BRIEFS.map(function (b, i) {
      return {
        id: 'brief-' + (i + 1), brand: b[0], slug: b[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
        title: b[1], niche: b[2], budget: b[3], videos: 2, usage: 90, deadline: b[4],
        deliverables: '2 vertical videos, 15–45s, captions burned in, 1 revision', status: 'live'
      };
    });
  }
  if (!Array.isArray(window.DONE)) {
    window.DONE = [
      { c: 'Tara O.', t: 'Shelf reset — Fern & Field', f: 'Paid, Nov 18' },
      { c: 'Jules', t: 'Vitamin C diary — GlowLab', f: 'Paid, Nov 12' },
      { c: 'Dev', t: 'Travel charger test — NorthPeak', f: 'Paid, Nov 4' }
    ];
  }
  if (!Array.isArray(window.FEED_POSTS)) {
    window.FEED_POSTS = [
      { id: 'p1', author: 'Tara O.', role: 'Home & lifestyle creator', time: '2h', text: 'Filmed a shelf reset in a real entryway this morning — no staging, just the clutter that was actually there. The before / after landed because the room is honest.', tags: ['home', 'before-after'], reactions: { '👏': 14, '💡': 6 } },
      { id: 'p2', author: 'Jules', role: 'Skincare & beauty creator', time: '5h', text: 'Day 7 of the vitamin C diary. The hook that worked was the unfiltered morning shot — brands keep asking for the day 1 / 7 / 30 structure because the proof is built in.', tags: ['skincare', 'testing'], reactions: { '👏': 22, '💡': 9 } },
      { id: 'p3', author: 'Fern & Field', role: 'Home & furniture brand', time: '8h', text: 'We are looking for creators who film real rooms. If your last three videos are in your own home, we want to see them — usage windows and budgets are on the brief, up front.', tags: ['hiring', 'home'], reactions: { '👏': 11 } },
      { id: 'p4', author: 'Dev', role: 'Tech & gadget reviewer', time: '1d', text: 'Week-later follow-ups beat launch-day unboxings for one reason: they answer the objection a buyer actually has on day six. That is the video a brand can run as an ad.', tags: ['tech', 'review'], reactions: { '👏': 18, '💡': 12 } },
      { id: 'p5', author: 'Maya Ruiz', role: 'Fitness & recovery creator', time: '1d', text: 'Recovery gear only works as content if you show the session, not the box. Filmed at 6am, one take, sweat and all — the brand reused it as a Spark ad.', tags: ['fitness'], reactions: { '👏': 16 } },
      { id: 'p6', author: 'Luis', role: 'Food creator', time: '2d', text: 'Overhead + face-cam reaction at the end. The bite sells the recipe — everything before it is just the setup. 90 seconds, one pan, dinner on the table.', tags: ['food'], reactions: { '👏': 9, '💡': 4 } }
    ];
  }
  if (!Array.isArray(window.THREADS)) {
    window.THREADS = [
      { id: 'tara', name: 'Tara O.', preview: 'The reset draft is ready — want me to send the first cut?', time: 'Active now', unread: 2, locked: true, messages: [{ from: 'them', text: 'The reset draft is ready — want me to send the first cut?' }, { from: 'them', text: 'Usage window is 90 days, as agreed.' }] },
      { id: 'jules', name: 'Jules', preview: 'Day 7 footage is in. The morning shot is the hook.', time: '1h', unread: 1, locked: false, messages: [{ from: 'them', text: 'Day 7 footage is in. The morning shot is the hook.' }] },
      { id: 'dev', name: 'Dev', preview: 'Week-later verdict is filmed. Sending the cut tonight.', time: '3h', unread: 0, locked: false, messages: [{ from: 'them', text: 'Week-later verdict is filmed. Sending the cut tonight.' }] }
    ];
  }
  if (!Array.isArray(window.NOTIFICATIONS)) {
    window.NOTIFICATIONS = [
      { id: 'n1', text: 'Nora L. applied to “Storage for a 12m² studio”.', time: '20 min ago', read: false },
      { id: 'n2', text: 'Tara O. signed the Digital Handshake for “Shelf reset in a real entryway”.', time: '2h ago', read: false },
      { id: 'n3', text: '“Vitamin C diary, day 1 / 7 / 30” closes for applications on Dec 24.', time: '5h ago', read: false },
      { id: 'n4', text: 'Maya Ruiz started following your brand page.', time: '1d ago', read: false }
    ];
  }
  if (!Array.isArray(window.INVITATIONS)) {
    window.INVITATIONS = [{ id: 'nora', name: 'Nora L.', detail: 'Small-apartment systems creator, home & fitness, 59k median views', mutual: 'Tara O. and 4 other mutual connections' }];
  }
  if (!Array.isArray(window.CONNECTIONS)) {
    window.CONNECTIONS = ['Tara O.', 'Jules', 'Dev', 'Maya Ruiz', 'Luis', 'Priya', 'Sam', 'Nora L.', 'Fern & Field', 'GlowLab', 'NorthPeak', 'FormFit'].map(function (n, i) {
      return { id: 'c' + i, name: n, detail: i < 8 ? 'Creator' : 'Brand', following: i % 3 !== 0 };
    });
  }
  if (!Array.isArray(window.APPLICATIONS)) {
    window.APPLICATIONS = [
      { id: 'a1', brief: 'Shelf reset in a real entryway', creator: 'Tara O.', stage: 'Handshake signed', needs: 'none' },
      { id: 'a2', brief: 'Storage for a 12m² studio', creator: 'Nora L.', stage: 'Shortlisted', needs: 'Your decision on the offer' },
      { id: 'a3', brief: 'Vitamin C diary, day 1 / 7 / 30', creator: 'Jules', stage: 'Delivered', needs: 'Confirm receipt to close the handshake' },
      { id: 'a4', brief: 'Travel charger, one week on the road', creator: 'Dev', stage: 'Offer sent', needs: 'Creator to accept the same terms' }
    ];
  }
  /* Per-account seeds: fresh-account copies of the message and notification
     fixtures. Each account gets its own copy under its namespace (see
     loadUserState); nothing is shared across accounts. */
  var THREAD_SEED = JSON.parse(JSON.stringify(window.THREADS || []));
  var NOTIF_SEED = JSON.parse(JSON.stringify(window.NOTIFICATIONS || []));
  /* Briefs a user posts join the seeded board for that account only. */
  var extraBriefs = [];

  /* ---------------- identity: signed-in user only, never hardcoded ---------------- */
  /* Identity comes from profiles.js pfIdentity() first: the signed-in user's
     real name / company / role from Supabase user metadata. Fallbacks are the
     local profile store and the session snapshot — never a hardcoded label. */
  function signedInUser() {
    try {
      if (typeof pfIdentity === 'function') {
        var id = pfIdentity();
        if (id && (id.name || id.company)) {
          return { name: id.name || id.company, company: id.company || '', role: id.role === 'business' ? 'brand' : (id.role === 'creator' ? 'creator' : getRole()) };
        }
      }
      if (typeof pfBusinessName === 'function' && getRole() === 'brand') {
        var bn = pfBusinessName();
        if (bn) return { name: bn, company: bn, role: 'brand' };
      }
      var snap = readJSON('creatorhub.session-user.v1', null);
      if (snap && snap.name && !/demo/i.test(snap.name) && (!snap.id || snap.id === currentUserId())) return snap;
      var store = (typeof pfStore === 'function') ? pfStore() : readUser('profile.v1', {});
      var role = getRole();
      var own = store && (role === 'brand' ? store.business : store.creator);
      if (own && own.name && !/demo/i.test(own.name)) return { name: own.name, company: own.company && own.company.name ? own.company.name : '', role: role };
      if (own && own.company && own.company.name && !/demo/i.test(own.company.name)) return { name: own.company.name, company: own.company.name, role: role };
      return null;
    } catch (e) { return null; }
  }
  function getIdentity() {
    var u = signedInUser();
    if (u && u.name) return { name: u.name, initials: initialsOf(u.name), role: u.role || getRole(), company: u.company || '', signedIn: true };
    return { name: '', initials: '?', role: getRole(), company: '', signedIn: false };
  }
  window.CH_IDENTITY = getIdentity();
  window.CH_initials = initialsOf;

  /* Role: 'creator' | 'brand' ('business' is normalised to 'brand').
     The shared window.role global is kept in sync — profiles.js and
     find-deals.js read bare `role`. window.setRole(role, silent) is the
     contract auth-guard.js and profiles.js call. */
  function normalizeRole(r) {
    if (r === 'business' || r === 'brand') return 'brand';
    if (r === 'creator') return 'creator';
    return null;
  }
  function getRole() {
    if (window.role === 'creator' || window.role === 'brand') return window.role;
    var r = readUser('role.v1', null);
    if (r === 'creator' || r === 'brand') return r;
    var legacy = readJSON('creatorhub.role.v1', null);
    if (legacy === 'creator' || legacy === 'brand') return legacy;
    return 'creator';
  }
  function setRole(r, silent) {
    var norm = normalizeRole(r);
    if (!norm) return;
    writeUser('role.v1', norm);
    window.role = norm;
    try { document.body.setAttribute('data-mode', norm); } catch (e) {}
    window.CH_IDENTITY = getIdentity();
    renderChrome();
    if (!silent) route();
  }
  window.role = getRole();
  window.CH_getRole = getRole;
  window.CH_setRole = setRole;
  window.setRole = setRole;

  /* Messaging thread API for the Deal Room bridge (command-center/
     cc-bridge.js). The bridge upserts a thread for a deal and then opens
     it here: the thread is persisted under this account's namespace first,
     so the router's per-navigation loadUserState() reloads it instead of
     wiping it. A thread id left in sessionStorage by a caller that ran
     before this API existed is picked up by the messaging route. */
  function upsertThread(thread) {
    if (!thread || !thread.id) return null;
    var list = window.THREADS || [];
    var ex = null;
    list.forEach(function (t) { if (t.id === thread.id) ex = t; });
    if (ex) {
      ex.name = thread.name || ex.name;
      ex.preview = thread.preview || ex.preview;
      ex.time = thread.time || ex.time;
      if (typeof thread.unread === 'number') ex.unread = thread.unread;
      if (typeof thread.locked === 'boolean') ex.locked = thread.locked;
      if (Array.isArray(thread.messages)) ex.messages = thread.messages;
    } else {
      list.unshift(thread);
      ex = thread;
    }
    window.THREADS = list;
    writeUser('threads.v1', list);
    return ex;
  }
  function openThreadById(id) {
    var t = (window.THREADS || []).find(function (x) { return x.id === id; });
    if (t) {
      state.threadId = id;
      t.unread = 0;
      writeUser('threads.v1', window.THREADS);
      renderChrome();
    }
    if (location.hash !== '#/messaging') location.hash = '#/messaging';
    route(true);
  }
  window.CH_upsertThread = upsertThread;
  window.CH_openThread = openThreadById;
  /* Deal Room role vocabulary: the shell says 'brand', the Deal Room
     record says 'business'. */
  function ccRole() { return getRole() === 'brand' ? 'business' : 'creator'; }
  window.CH_ccRole = ccRole;
  /* CCDeals.persist() calls root.CC.refresh() after a deal action (accept,
     propose, invoice, …). Point it at the shell router so the detail view
     re-renders with the new state instead of going stale. */
  window.CC = { refresh: function () { try { route(true); } catch (e) {} } };

  /* Live count of open briefs — computed from the market store every time,
     so the rail, the Deal Room and the board all agree. Falls back to the
     shell's seeded CAMPAIGNS only when the market module is not loaded. */
  function openBriefCount() {
    try {
      if (window.Market && typeof window.Market.filter === 'function') return window.Market.filter({}).length;
      return (window.CAMPAIGNS || []).filter(function (c) { return c && (c.status === 'live' || c.status === 'open'); }).length;
    } catch (e) { return 0; }
  }
  window.CH_openBriefCount = openBriefCount;

  /* ---------------- rate calculator ----------------
     Base × videos × usage multiplier, then exclusivity +25%, Spark +30%,
     Rush +25% (each on the usage-adjusted subtotal), raw footage +$75 flat.
     Usage multipliers: 30d ×1, 90d ×1.25, 180d ×1.5, 365d ×2. */
  var USAGE_MULT = { 30: 1, 90: 1.25, 180: 1.5, 365: 2 };
  function calcRate(input) {
    var o = input || {};
    var base = Math.max(0, Number(o.base) || 0);
    var videos = Math.max(1, Math.round(Number(o.videos) || 1));
    var usage = USAGE_MULT[o.usage] ? Number(o.usage) : 90;
    var subtotal = base * videos * USAGE_MULT[usage];
    var exclusivity = o.exclusivity ? subtotal * 0.25 : 0;
    var spark = o.spark ? subtotal * 0.30 : 0;
    var rush = o.rush ? subtotal * 0.25 : 0;
    var raw = o.raw ? 75 : 0;
    return {
      base: base, videos: videos, usage: usage, subtotal: subtotal,
      exclusivity: exclusivity, spark: spark, rush: rush, raw: raw,
      total: subtotal + exclusivity + spark + rush + raw
    };
  }
  window.CH_calcRate = calcRate;

  /* ---------------- persisted UI state (per-account; see loadUserState) ----------------
     Defaults only. loadUserState() replaces each of these with the current
     account's namespaced data on startup and on every account switch. */
  var reactions = {};
  var feedPrefs = { hidden: [], muted: [], reported: [] };
  var notifPrefs = { applications: true, handshakes: true, briefs: true, follows: false };
  var networkState = { accepted: [], ignored: [], connected: [] };
  var workhubState = { decisions: {} };
  var feedExtra = [];

  var state = {
    route: 'feed', param: '', query: '', tag: '', sort: 'newest',
    search: '', rateBand: '', threadId: 'tara'
  };
  /* One-shot status for the contact-sharing toggle in Messages: set by the
     click handler when sharing fails, read once by renderMessaging. */
  var contactMsg = '';
  /* One-shot inline confirmation for Deal Room approvals (and for the Deal
     Room record's persist(), via window.CH_dealRoomStatus): read once by
     renderDealRoom, then cleared. */
  var drStatus = '';

  /* ---------------- renderToday — MUST NOT throw on missing/empty data (P0) ---------------- */
  function renderToday() {
    try {
      var el = document.getElementById('today');
      if (!el) return;
      var posts = Array.isArray(window.FEED_POSTS) ? window.FEED_POSTS : [];
      var threads = Array.isArray(window.THREADS) ? window.THREADS : [];
      var notifs = Array.isArray(window.NOTIFICATIONS) ? window.NOTIFICATIONS : [];
      var unreadMsg = threads.reduce(function (n, t) { return n + (Number(t && t.unread) || 0); }, 0);
      var unreadNotif = notifs.filter(function (n) { return n && !n.read; }).length;
      var invites = Array.isArray(window.INVITATIONS) ? window.INVITATIONS.length : 0;
      var open = openBriefCount();
      var latest = posts[0];
      el.innerHTML =
        '<div class="card"><h2>Today</h2>' +
        '<div class="kv"><span>Open briefs</span><b>' + open + ' live</b></div>' +
        '<div class="kv"><span>Unread messages</span><b>' + unreadMsg + '</b></div>' +
        '<div class="kv"><span>Unread notifications</span><b>' + unreadNotif + '</b></div>' +
        '<div class="kv"><span>Invitations waiting</span><b>' + invites + '</b></div>' +
        (latest ? '<p class="small muted" style="margin:12px 0 0">Latest in the feed: ' + esc(latest.author) + ' — ' + esc(String(latest.text || '').slice(0, 120)) + '…</p>'
                : '<p class="small muted" style="margin:12px 0 0">Nothing in the feed yet — be the first to post.</p>') +
        '</div>';
    } catch (e) {
      var fallback = document.getElementById('today');
      if (fallback) fallback.innerHTML = '<div class="card"><h2>Today</h2><p class="muted">Today’s summary is unavailable right now. The feed below still works.</p></div>';
    }
  }
  window.renderToday = renderToday;

  /* ---------------- chrome: sidebar identity, counts, role labels ---------------- */
  function renderChrome() {
    try {
      var idn = getIdentity();
      var nameEl = $('#identityName'), initEl = $('#identityInitials'), roleEl = $('#identityRole');
      if (nameEl) nameEl.textContent = idn.signedIn ? idn.name : 'Your profile';
      if (initEl) initEl.textContent = idn.signedIn ? idn.initials : '?';
      if (roleEl) roleEl.textContent = idn.signedIn
        ? (idn.role === 'brand' ? 'Business, ' + (idn.company || 'your brand') : 'Creator')
        : 'Sign in to see your name here';
      var promoTitle = $('#promoTitle'), promoText = $('#promoText');
      if (promoTitle) promoTitle.textContent = getRole() === 'brand' ? 'Founding Cohort' : 'Free for creators';
      if (promoText) promoText.textContent = getRole() === 'brand'
        ? 'Your first 5 hires are free in the Founding Cohort. A Business & Agency workspace subscription is coming later (month 4+) and is not for sale yet.'
        : 'Join, build a profile, apply to briefs and complete Digital Handshakes — 100% free in Phase 1. Creator Premium is coming later (month 4+) and is not for sale yet.';
      var msgCount = (window.THREADS || []).reduce(function (n, t) { return n + (Number(t.unread) || 0); }, 0);
      var notifCount = (window.NOTIFICATIONS || []).filter(function (n) { return !n.read; }).length;
      var mc = $('#msgCount'); if (mc) { mc.textContent = msgCount; mc.hidden = msgCount === 0; }
      var nc = $('#notifCount'); if (nc) { nc.textContent = notifCount; nc.hidden = notifCount === 0; }
      var tc = $('#tabMsgCount'); if (tc) { tc.textContent = msgCount; tc.hidden = msgCount === 0; }
      var tnc = $('#tabNotifCount'); if (tnc) { tnc.textContent = notifCount; tnc.hidden = notifCount === 0; }
      /* Top bar (when present): the same unread total, hidden when 0, and
         the topbar Messages link carries the active state on #/messaging. */
      var tmc = $('#topMsgCount'); if (tmc) { tmc.textContent = msgCount; tmc.hidden = msgCount === 0; }
      var tml = $('#topMsgLink'); if (tml) { if (state.route === 'messaging') tml.setAttribute('aria-current', 'page'); else tml.removeAttribute('aria-current'); }
      var ob = $('#openBriefsCount'); if (ob) ob.textContent = openBriefCount() + ' live';
      $all('[data-open-briefs]').forEach(function (el) { el.textContent = openBriefCount(); });
      /* Role-split nav (old layout): the brief link carries the Business
         label "Post a Brief" and the Creator label "Find Deals" — reset
         here on every role change and every load, so it cannot desync. */
      $all('.nav a[data-route]').forEach(function (a) {
        var r = a.getAttribute('data-route');
        if (r === 'brief' || r === 'campaigns') {
          if (getRole() === 'brand') { a.textContent = 'Post a Brief'; a.setAttribute('href', '#/brief'); a.setAttribute('data-route', 'brief'); }
          else { a.textContent = 'Find Deals'; a.setAttribute('href', '#/campaigns'); a.setAttribute('data-route', 'campaigns'); }
        }
      });
      /* Mobile discovery follows the same role as desktop; it is a route,
         not an authorization decision. Keep the profile menu synchronized. */
      var isBusiness = getRole() === 'brand';
      var dealRoute = isBusiness ? 'brief' : 'campaigns';
      var dealLabel = isBusiness ? 'Post a Brief' : 'Find Deals';
      var dealLink = $('#topDealLink');
      if (dealLink) {
        dealLink.textContent = dealLabel;
        dealLink.href = '#/' + dealRoute;
        if (state.route === dealRoute || (!isBusiness && state.route === 'campaignDetail')) dealLink.setAttribute('aria-current', 'page');
        else dealLink.removeAttribute('aria-current');
      }
      $all('.mobile-menu-nav a').forEach(function (a) {
        var href = a.getAttribute('href');
        if (href === '#/brief' || href === '#/campaigns') { a.href = '#/' + dealRoute; a.textContent = dealLabel; }
        if (href === '#/plans') a.textContent = 'Plans';
      });
      $all('.nav a[data-route]').forEach(function (a) {
        var r = a.getAttribute('data-route');
        if (r === state.route || (state.route === 'campaignDetail' && r === 'campaigns')) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      /* Bottom tab bar mirrors the sidebar: same route, same counts. */
      $all('.tabbar a[data-tab]').forEach(function (a) {
        var r = a.getAttribute('data-tab');
        if (r === state.route) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      /* profiles.js owns the same identity slots via data attributes; let it
         fill anything the shell did not (it never writes a demo identity). */
      try { if (typeof pfSyncAccount === 'function') pfSyncAccount(); } catch (e) {}
    } catch (e) { /* chrome must never break the page */ }
  }

  /* ---------------- search: filters the CURRENT surface only ---------------- */
  function currentSurfaceLabel() {
    if (state.route === 'feed') return 'the feed';
    if (state.route === 'campaigns' || state.route === 'campaignDetail' || state.route === 'brief') return 'paid briefs';
    if (state.route === 'creators') return 'creators';
    if (state.route === 'network') return 'your network';
    if (state.route === 'workspace' || state.route === 'deal-room') return 'the Deal Room';
    return 'this page';
  }
  function applySearch(q) {
    var query = String(q || '').trim();
    /* An email-shaped "query" can only have come from autofill, never from
       a real search — drop it and clear the box instead of searching for it. */
    if (isEmailLike(query)) {
      query = '';
      var s = $('#globalSearch');
      if (s) s.value = '';
    }
    state.search = query;
    var hint = $('#searchHint');
    if (hint) hint.textContent = state.search ? 'Searching ' + currentSurfaceLabel() + ' for “' + state.search + '”.' : 'Search ' + currentSurfaceLabel() + '.';
    route(true);
  }

  /* ---------------- feed ---------------- */
  function visiblePosts() {
    var posts = (window.FEED_POSTS || []).slice();
    posts = posts.filter(function (p) { return p && feedPrefs.hidden.indexOf(p.id) === -1 && feedPrefs.muted.indexOf(p.author) === -1; });
    if (state.tag) posts = posts.filter(function (p) { return (p.tags || []).indexOf(state.tag) !== -1; });
    if (state.search && state.route === 'feed') {
      var q = state.search.toLowerCase();
      posts = posts.filter(function (p) { return (p.text + ' ' + p.author + ' ' + (p.tags || []).join(' ')).toLowerCase().indexOf(q) !== -1; });
    }
    if (state.sort === 'discussed') posts.sort(function (a, b) { return reactionTotal(b) - reactionTotal(a); });
    return posts;
  }
  function reactionTotal(p) {
    var mine = reactions[p.id] || {};
    var base = p.reactions || {};
    var total = 0;
    Object.keys(base).forEach(function (k) { total += Number(base[k]) || 0; });
    Object.keys(mine).forEach(function (k) { if (mine[k] && mine[k].mine) total += 1; });
    return total;
  }
  function postReactions(p) {
    var kinds = ['👏', '💡'];
    var mine = reactions[p.id] || {};
    return kinds.map(function (k) {
      var count = (Number((p.reactions || {})[k]) || 0) + (mine[k] && mine[k].mine ? 1 : 0);
      var pressed = !!(mine[k] && mine[k].mine);
      return '<button type="button" class="reaction" data-post="' + esc(p.id) + '" data-kind="' + esc(k) + '" aria-pressed="' + pressed + '">' + esc(k) + ' <span>' + count + '</span></button>';
    }).join('');
  }
  /* Home side column: real store data only — the first live briefs, unread
     counts and invitations waiting. It populates the right of the Home
     column so the page uses its full width (FIX 1), instead of one narrow
     feed column ending in a dead band. */
  function feedSideHtml() {
    var open = [];
    try {
      if (window.Market && typeof window.Market.filter === 'function') open = window.Market.filter({}) || [];
      else open = (window.CAMPAIGNS || []).filter(function (c) { return c && (c.status === 'live' || c.status === 'open'); });
    } catch (e) { open = []; }
    var unreadMsg = (window.THREADS || []).reduce(function (n, t) { return n + (Number(t && t.unread) || 0); }, 0);
    var unreadNotif = (window.NOTIFICATIONS || []).filter(function (n) { return n && !n.read; }).length;
    var pending = (window.INVITATIONS || []).filter(function (i) { return networkState.ignored.indexOf(i.id) === -1 && networkState.accepted.indexOf(i.id) === -1; }).length;
    var top = open.slice(0, 3);
    return '<section class="card" aria-labelledby="feedSideBriefs"><h2 id="feedSideBriefs">Open briefs, ' + open.length + ' live</h2>' +
      (top.length ? '<ul class="list">' + top.map(function (b) {
        return '<li><span style="flex:1;min-width:0"><b>' + esc(b.title || '') + '</b><br><span class="small muted">' + esc(b.brand || '') + '</span></span><a class="btn small ghost" href="#/campaigns/' + encodeURIComponent(b.id || '') + '">View</a></li>';
      }).join('') + '</ul>' : '<p class="small muted">No open briefs right now.</p>') +
      '<p style="margin:12px 0 0"><a href="#/campaigns">Browse the board</a></p></section>' +
      '<section class="card" aria-labelledby="feedSideCatch"><h2 id="feedSideCatch">Needs your attention</h2>' +
      '<div class="stat-row"><span>Unread messages</span><b>' + unreadMsg + '</b></div>' +
      '<div class="stat-row"><span>Unread notifications</span><b>' + unreadNotif + '</b></div>' +
      '<div class="stat-row"><span>Invitations waiting</span><b>' + pending + '</b></div>' +
      '<p style="margin:12px 0 0"><a href="#/notifications">All notifications</a></p></section>';
  }
  function renderFeed() {
    var posts = visiblePosts();
    var idn = getIdentity();
    var composerName = idn.signedIn ? esc(idn.name) : 'You';
    var composerInit = idn.signedIn ? esc(idn.initials) : '?';
    var html =
      '<div class="view-head"><h1>Work worth talking about.</h1>' +
      '<p class="lede">Share work, lessons and ideas with creators and businesses.</p></div>' +
      '<div class="feed-layout"><div class="feed-main">' +
      '<section aria-labelledby="feedTitle"><div class="section-head"><h2 id="feedTitle">Community feed</h2></div>' +
      '<div class="card"><div class="composer"><span class="avatar" aria-hidden="true">' + composerInit + '</span>' +
      '<textarea id="composerText" placeholder="Share something useful — a lesson, a result, a question for the community…" aria-label="Write a post"></textarea>' +
      '<button class="btn" type="button" id="composerPost">Post</button></div>' +
      '<p class="small muted" style="margin:8px 0 0">Posting as <span data-composer-author>' + composerName + '</span>. Keep it honest and specific — no claims you cannot stand behind.</p></div>' +
      '<div class="toolbar"><label for="sortBy">Sort by:</label><select id="sortBy"><option value="newest"' + (state.sort === 'newest' ? ' selected' : '') + '>Newest</option><option value="discussed"' + (state.sort === 'discussed' ? ' selected' : '') + '>Most discussed</option></select><span class="spacer"></span>' +
      '<span class="small muted">' + posts.length + ' post' + (posts.length === 1 ? '' : 's') + '</span></div>';
    if (state.tag) {
      html += '<p class="active-filter">Filtered by #' + esc(state.tag) + ' <button type="button" id="clearTag">Clear ✕</button></p>';
    }
    if (!posts.length) {
      html += '<div class="empty"><b>Nothing matches here.</b>' + (state.search || state.tag ? 'Try a different search, or clear the filter — the feed itself is unchanged.' : 'Be the first to post.') + '</div>';
    }
    html += posts.map(function (p) {
      var reported = feedPrefs.reported.indexOf(p.id) !== -1;
      return '<article class="card post" data-post-id="' + esc(p.id) + '">' +
        '<div class="post-head"><span class="avatar" aria-hidden="true">' + esc(initialsOf(p.author)) + '</span>' +
        '<span class="who"><b>' + esc(p.author) + '</b><span>' + esc(p.role || '') + ', ' + esc(p.time || '') + '</span></span>' +
        '<span class="menu-wrap"><button type="button" class="menu-btn" data-menu="' + esc(p.id) + '" aria-haspopup="true" aria-expanded="false" aria-label="More actions for this post">···</button>' +
        '<span class="menu" data-menu-for="' + esc(p.id) + '" hidden>' +
        '<button type="button" data-act="hide" data-post="' + esc(p.id) + '">Hide post</button>' +
        '<button type="button" data-act="mute" data-post="' + esc(p.id) + '" data-author="' + esc(p.author) + '">Mute ' + esc(p.author) + '</button>' +
        '<button type="button" data-act="report" data-post="' + esc(p.id) + '" class="danger">Report post</button>' +
        '</span></span></div>' +
        '<p>' + esc(p.text) + '</p>' +
        '<div class="post-tags">' + (p.tags || []).map(function (t) { return '<button type="button" class="chip" data-tag="' + esc(t) + '">#' + esc(t) + '</button>'; }).join('') + '</div>' +
        '<div class="reactions">' + postReactions(p) + '</div>' +
        (reported ? '<p class="small muted" style="margin:8px 0 0">You reported this post. Our team reviews reports — the post stays hidden from you either way.</p>' : '') +
        '</article>';
    }).join('');
    html += '</section></div><aside class="feed-side" aria-label="Today, your profile and open briefs"><div id="today"></div><div id="homeProfile"></div>' + feedSideHtml() + '</aside></div>';
    return html;
  }
  function bindFeed(root) {
    var sort = $('#sortBy', root);
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; route(true); });
    var clear = $('#clearTag', root);
    if (clear) clear.addEventListener('click', function () { state.tag = ''; route(true); });
    var postBtn = $('#composerPost', root);
    if (postBtn) postBtn.addEventListener('click', function () {
      var ta = $('#composerText', root);
      var text = ta ? ta.value.trim() : '';
      if (!text) { if (ta) ta.focus(); return; }
      var idn = getIdentity();
      var post = { id: 'p-' + Date.now(), author: idn.signedIn ? idn.name : 'You', role: idn.role === 'brand' ? 'Business' : 'Creator', time: 'Just now', text: text, tags: [], reactions: {} };
      window.FEED_POSTS.unshift(post);
      feedExtra.unshift(post);
      writeUser('feed-extra.v1', feedExtra);
      route(true);
    });
    $all('[data-tag]', root).forEach(function (b) { b.addEventListener('click', function () { state.tag = b.getAttribute('data-tag'); state.search = ''; var s = $('#globalSearch'); if (s) s.value = ''; route(true); }); });
    $all('.reaction', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var pid = b.getAttribute('data-post'), kind = b.getAttribute('data-kind');
        reactions[pid] = reactions[pid] || {};
        var mine = reactions[pid][kind] || {};
        mine.mine = !mine.mine;
        reactions[pid][kind] = mine;
        writeUser('reactions.v1', reactions);
        route(true);
      });
    });
    $all('[data-menu]', root).forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var menu = $('[data-menu-for="' + b.getAttribute('data-menu') + '"]', root);
        var open = menu && !menu.hidden;
        $all('.menu', root).forEach(function (m) { m.hidden = true; });
        $all('[data-menu]', root).forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        if (menu && !open) { menu.hidden = false; b.setAttribute('aria-expanded', 'true'); }
      });
    });
    document.addEventListener('click', function closeMenus() { $all('.menu').forEach(function (m) { m.hidden = true; }); });
    $all('[data-act]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act'), pid = b.getAttribute('data-post');
        if (act === 'hide' && feedPrefs.hidden.indexOf(pid) === -1) feedPrefs.hidden.push(pid);
        if (act === 'mute') { var a = b.getAttribute('data-author'); if (feedPrefs.muted.indexOf(a) === -1) feedPrefs.muted.push(a); }
        if (act === 'report' && feedPrefs.reported.indexOf(pid) === -1) feedPrefs.reported.push(pid);
        writeUser('feed-prefs.v1', feedPrefs);
        route(true);
      });
    });
  }

  /* ---------------- board (opportunity board — separate from the feed) ----------------
     The board is js/find-deals.js, mounted here into #fdRoot. It renders
     from the market.js store (Market.filter / Market.brief / Market.apply),
     so the board, the hiring desk and the Deal Room all read one store:
     the full niche list, budget bands to $1,199, Maya's $200 x 3 = $600
     via Market.quote, no Verified pill, per-account privacy. In Phase 1,
     creators apply and complete Digital Handshakes free, with no daily cap
     — see js/plans.js and js/find-deals.js. The rate calculator stays below
     the board. There is no second board renderer in this file. */
  /* Starts as '' (not null): on the first visit to the board the shell search
     is empty, and Find Deals must keep the filters it restored from its own
     session storage instead of having them wiped to ''. */
  var lastFdSearch = '';
  function bindBoard(view, param, query) {
    /* The shell's global search feeds the board's own search box, but only
       when the global query actually changed: typing inside Find Deals must
       not be wiped by a route change (opening a brief, going back). */
    try {
      if (window.FD && window.FD.ui && state.search !== lastFdSearch) {
        lastFdSearch = state.search;
        /* Never hand Find Deals an email-shaped query (autofill residue):
           its session restore would otherwise persist and re-render it. */
        window.FD.ui.q = isEmailLike(state.search) ? '' : (state.search || '');
      }
    } catch (e) {}
    try { if (window.FD && typeof window.FD.onRoute === 'function') window.FD.onRoute('campaigns' + (param ? '/' + param : '') + (query ? '?' + query : '')); } catch (e) {}
    bindCalculator(view);
  }

  /* ---------------- rate calculator UI ---------------- */
  function calculatorCard(preset) {
    var base = preset ? Number(preset.budget) / Math.max(1, Number(preset.videos) || 1) : 150;
    return '<div class="card"><div class="calc">' +
      '<div class="field"><label for="calcBase">Base rate per video ($)</label><input type="number" id="calcBase" min="0" step="5" value="' + Math.round(base) + '"></div>' +
      '<div class="field"><label for="calcVideos">Number of videos</label><input type="number" id="calcVideos" min="1" step="1" value="' + (preset ? Number(preset.videos) || 2 : 2) + '"></div>' +
      '<div class="field"><label for="calcUsage">Paid usage window</label><select id="calcUsage"><option value="30">30 days (×1)</option><option value="90" selected>90 days (×1.25)</option><option value="180">180 days (×1.5)</option><option value="365">365 days (×2)</option></select></div>' +
      '<div class="field"><label for="calcExcl">Category exclusivity</label><select id="calcExcl"><option value="no">None</option><option value="yes">Category exclusive (+25%)</option></select></div>' +
      '<label class="check"><input type="checkbox" id="calcSpark"> Spark / Partnership Ads (post from creator handle) +30%</label>' +
      '<label class="check"><input type="checkbox" id="calcRaw"> Raw footage files +$75 flat</label>' +
      '<label class="check"><input type="checkbox" id="calcRush"> Rush (48h) +25%</label>' +
      '<div class="calc-result"><ul class="calc-lines" id="calcLines"></ul><div class="calc-total"><span>Total offer</span><span id="calcTotal"></span></div>' +
      '<p style="margin:12px 0 0"><button class="btn small" type="button" id="calcSend">Send result into an offer</button> <span class="small muted inline-status" id="calcMsg" role="status"></span></p></div>' +
      '</div></div>';
  }
  function bindCalculator(root) {
    var ids = ['calcBase', 'calcVideos', 'calcUsage', 'calcExcl', 'calcSpark', 'calcRaw', 'calcRush'];
    var lastCalc = null;
    function update() {
      var r = calcRate({
        base: Number(($('#calcBase', root) || {}).value) || 0,
        videos: Number(($('#calcVideos', root) || {}).value) || 1,
        usage: Number(($('#calcUsage', root) || {}).value) || 90,
        exclusivity: (($('#calcExcl', root) || {}).value) === 'yes',
        spark: !!(($('#calcSpark', root) || {}).checked),
        raw: !!(($('#calcRaw', root) || {}).checked),
        rush: !!(($('#calcRush', root) || {}).checked)
      });
      lastCalc = r;
      var lines = $('#calcLines', root), total = $('#calcTotal', root);
      if (lines) lines.innerHTML =
        '<li><span>Base, ' + money(r.base) + ' × ' + r.videos + ' video' + (r.videos === 1 ? '' : 's') + ', ' + r.usage + '-day usage</span><b>' + money(r.subtotal) + '</b></li>' +
        (r.exclusivity ? '<li><span>Category exclusivity (+25%)</span><b>' + money(r.exclusivity) + '</b></li>' : '') +
        (r.spark ? '<li><span>Spark / Partnership Ads (+30%)</span><b>' + money(r.spark) + '</b></li>' : '') +
        (r.rush ? '<li><span>Rush, 48h (+25%)</span><b>' + money(r.rush) + '</b></li>' : '') +
        (r.raw ? '<li><span>Raw footage (flat)</span><b>' + money(r.raw) + '</b></li>' : '');
      if (total) total.textContent = money(r.total);
    }
    ids.forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener('input', update); if (el) el.addEventListener('change', update); });
    var send = $('#calcSend', root);
    if (send) send.addEventListener('click', function () {
      if (!lastCalc) update();
      var r = lastCalc;
      /* Persisted per-account (namespaced like every other personal store):
         the Deal Room surfaces this draft with a Send action. */
      writeUser('calc-draft.v1', { total: r.total, base: r.base, videos: r.videos, usage: r.usage, exclusivity: !!r.exclusivity, spark: !!r.spark, raw: !!r.raw, rush: !!r.rush, briefId: (state.route === 'campaignDetail' ? state.param : ''), createdOn: new Date().toISOString().slice(0, 10) });
      var m = $('#calcMsg', root); if (m) m.textContent = 'Saved as a draft offer (' + money(r.total) + ') — send it from the Deal Room.';
    });
    update();
  }

  /* Calculator draft → offer terms: the production fee is the base rate ×
     videos; the licensing fee is everything the usage window and extras
     add on top. The offer form still asks for a delivery date. */
  function calcDraftTerms(d) {
    var prod = Math.round((Number(d.base) || 0) * (Number(d.videos) || 1));
    var months = Math.round((Number(d.usage) || 90) / 30);
    return { feeCents: prod * 100, usageFeeCents: Math.max(0, Math.round((Number(d.total) || 0) - prod)) * 100, deliverables: (Number(d.videos) || 1) + ' vertical video' + ((Number(d.videos) || 1) === 1 ? '' : 's'), usageMonths: months, usagePaid: true, whitelisting: !!d.spark, exclusivityMonths: d.exclusivity ? months : 0 };
  }

  /* ---------------- creators ---------------- */
  /* Rate bands come from the market store, so the filter and the board agree:
     the top band reaches $1,199 per video and covers creators charging up to
     $1,100 (Leo M. at $1,100, Rhea S. at $700). The old $300 cap is gone. */
  function creatorBands() {
    if (window.Market && Array.isArray(window.Market.BANDS)) return window.Market.BANDS;
    return [
      { id: 'u300', label: 'Under $300 per video', min: 0, max: 29999 },
      { id: '300', label: '$300 \u2013 $599 per video', min: 30000, max: 59999 },
      { id: '600', label: '$600 \u2013 $899 per video', min: 60000, max: 89999 },
      { id: '900', label: '$900 \u2013 $1,199 per video', min: 90000, max: 119999 },
      { id: '1200', label: '$1,200+ per video', min: 120000, max: Infinity }
    ];
  }
  function renderCreators() {
    /* The directory is the seed creators plus the market's professional
       creators (Rhea, Leo, Mina and the rest), added once — extendCreators
       is idempotent, so calling it on every render is safe. */
    try { if (window.Market && typeof window.Market.extendCreators === 'function') window.Market.extendCreators(window.CREATORS || []); } catch (e) {}
    var list = (window.CREATORS || []).slice();
    if (state.search && state.route === 'creators') {
      var q = state.search.toLowerCase();
      list = list.filter(function (c) { return (c.full + ' ' + c.name + ' ' + (c.niches || []).join(' ') + ' ' + c.bio).toLowerCase().indexOf(q) !== -1; });
    }
    var bands = creatorBands();
    var band = bands.filter(function (x) { return x.id === state.rateBand; })[0];
    if (band) list = list.filter(function (c) { var r = Number(c.rate) || 0; return r * 100 >= band.min && r * 100 <= band.max; });
    /* Advanced talent search is a Phase 2 Business & Agency workspace feature.
       In Phase 1 the controls are visible as coming later, never a buy path. */
    var advOn = false, advNiche = state.advNiche || '', advTurn = state.advTurn || '';
    try { advOn = window.Plans && typeof window.Plans.canAdvancedSearch === 'function' && window.Plans.canAdvancedSearch(); } catch (e) {}
    if (getRole() === 'brand' && advOn) {
      if (advNiche) list = list.filter(function (c) { return (c.niches || []).some(function (n) { return String(n).toLowerCase() === advNiche; }); });
      if (advTurn) list = list.filter(function (c) { var t = parseInt(String(c.turn || ''), 10); return !isNaN(t) && t <= Number(advTurn); });
    }
    var niches = [];
    (window.CREATORS || []).forEach(function (c) { (c.niches || []).forEach(function (n) { if (niches.indexOf(n) === -1) niches.push(n); }); });
    var html = '<div class="view-head"><h1>Creators</h1>' +
      '<p class="lede">Rates, turnaround and past work — message or make an offer right from the card.</p></div>' +
      '<div class="toolbar"><label for="creatorRate">Rate per video</label><select id="creatorRate">' +
      '<option value="">Any rate</option>' +
      bands.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === state.rateBand ? ' selected' : '') + '>' + esc(b.label.replace(' per video', '')) + '</option>'; }).join('') +
      '</select><span class="spacer"></span><span class="small muted">' + list.length + ' creator' + (list.length === 1 ? '' : 's') + (band ? ' at ' + esc(band.label.replace(' per video', '')) + ' per video' : '') + '</span></div>';
    if (getRole() === 'brand') {
      html += '<div class="card" style="margin-bottom:16px"><h2 style="font-size:23px;margin:0 0 8px">Advanced search <span class="small muted">(coming later)</span></h2>' +
        (advOn
          ? '<div class="toolbar" style="margin:0"><label for="advNiche">Niche</label><select id="advNiche"><option value="">Any niche</option>' + niches.map(function (n) { return '<option value="' + esc(n.toLowerCase()) + '"' + (advNiche === n.toLowerCase() ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
            '<label for="advTurn">Turnaround</label><select id="advTurn"><option value="">Any turnaround</option><option value="3"' + (advTurn === '3' ? ' selected' : '') + '>3 days or faster</option><option value="5"' + (advTurn === '5' ? ' selected' : '') + '>5 days or faster</option><option value="7"' + (advTurn === '7' ? ' selected' : '') + '>7 days or faster</option></select></div>'
          : '<p class="small" style="margin:0">Advanced filters (niche, turnaround, format and location) are part of the Business &amp; Agency workspace, coming later (month 4+). Nothing is for sale in Phase 1. <a href="#/plans">See Plans</a></p>') +
        '</div>';
    }
    if (!list.length) html += '<div class="empty"><b>No creators match that search.</b>' + (band ? 'Try a wider rate band.' : 'Clear the search to see everyone.') + '</div>';
    html += '<div class="creator-grid">' + list.map(function (c) {
      return '<article class="card creator-card"><div class="top"><span class="avatar" aria-hidden="true">' + esc(initialsOf(c.full || c.name)) + '</span>' +
        '<span><b>' + esc(c.full || c.name) + '</b><span>' + esc((c.niches || []).join(', ')) + ', ' + esc(c.views || '') + ' median views (self-reported)</span></span></div>' +
        '<p class="small" style="margin:0">' + esc(c.bio || '') + '</p>' +
        '<div class="kv"><span>Rate</span><b>' + money(c.rate) + ' / video</b></div>' +
        '<div class="kv"><span>Turnaround</span><b>' + esc(c.turn || '') + '</b></div>' +
        '<div class="actions" style="display:flex;gap:8px"><a class="btn small" href="#/in/' + esc(c.id) + '">View profile</a><a class="btn small ghost" href="#/messaging">Message</a></div></article>';
    }).join('') + '</div>';
    return html;
  }

  /* ---------------- network (real panel — no dead stats) ---------------- */
  function renderNetwork() {
    var pending = (window.INVITATIONS || []).filter(function (i) { return networkState.ignored.indexOf(i.id) === -1 && networkState.accepted.indexOf(i.id) === -1; });
    var accepted = (window.INVITATIONS || []).filter(function (i) { return networkState.accepted.indexOf(i.id) !== -1; });
    var conns = (window.CONNECTIONS || []).slice();
    var extra = networkState.connected.filter(function (n) { return !conns.some(function (c) { return c.name === n; }); });
    extra.forEach(function (n) { conns.push({ id: 'x-' + n, name: n, detail: 'Creator', following: true }); });
    if (state.search && state.route === 'network') {
      var q = state.search.toLowerCase();
      conns = conns.filter(function (c) { return c.name.toLowerCase().indexOf(q) !== -1; });
    }
    var following = conns.filter(function (c) { return c.following; }).length;
    var html = '<div class="view-head"><h1>Your network</h1>' +
      '<p class="lede">People you work with, and people you want to work with. Every count below comes from your actual connections — nothing padded.</p></div>' +
      '<div class="card"><div class="stat-row"><span>Connections</span><b>' + conns.length + '</b></div>' +
      '<div class="stat-row"><span>Following</span><b>' + following + '</b></div>' +
      '<div class="stat-row"><span>Invitations waiting</span><b>' + pending.length + '</b></div></div>' +
      '<div class="network-layout">' +
      '<section class="section"><div class="section-head"><h2>Invitations (' + pending.length + ')</h2></div>';
    if (!pending.length) html += '<div class="empty"><b>No invitations waiting.</b>' + (accepted.length ? 'You accepted ' + accepted.map(function (i) { return esc(i.name); }).join(', ') + ' — find them in your connections below.' : 'New invitations will show up here.') + '</div>';
    html += pending.map(function (i) {
      return '<div class="invite"><span class="avatar" aria-hidden="true">' + esc(initialsOf(i.name)) + '</span>' +
        '<span class="who"><b>' + esc(i.name) + ' wants to connect</b><span>' + esc(i.detail) + '</span><span>' + esc(i.mutual || '') + '</span></span>' +
        '<span class="actions"><button class="btn small" type="button" data-invite-accept="' + esc(i.id) + '">Accept</button><button class="btn small ghost" type="button" data-invite-ignore="' + esc(i.id) + '">Ignore</button></span></div>';
    }).join('') + '</section>' +
      '<section class="section"><div class="section-head"><h2>Connections</h2><p>' + conns.length + ' people and brands</p></div><ul class="list">' +
      conns.map(function (c) {
        return '<li><span class="avatar" aria-hidden="true">' + esc(initialsOf(c.name)) + '</span><span style="flex:1;min-width:0"><b>' + esc(c.name) + '</b><br><span class="small muted">' + esc(c.detail || '') + '</span></span>' +
          '<a class="btn small ghost" href="#/messaging">Message</a></li>';
      }).join('') + '</ul></section></div>';
    return html;
  }
  function bindNetwork(root) {
    $all('[data-invite-accept]', root).forEach(function (b) { b.addEventListener('click', function () { networkState.accepted.push(b.getAttribute('data-invite-accept')); writeUser('network.v1', networkState); renderChrome(); route(true); }); });
    $all('[data-invite-ignore]', root).forEach(function (b) { b.addEventListener('click', function () { networkState.ignored.push(b.getAttribute('data-invite-ignore')); writeUser('network.v1', networkState); renderChrome(); route(true); }); });
  }

  /* ---------------- messages shell ---------------- */
  function renderMessaging() {
    var threads = window.THREADS || [];
    var active = threads.find(function (t) { return t.id === state.threadId; }) || threads[0];
    var html = '<div class="view-head"><h1>Messages</h1>' +
      '<p class="lede">Conversations about real work. Contact details stay masked until the Digital Handshake is signed by both sides.</p></div>' +
      '<div class="msg-layout"><div class="card"><h2 style="font-size:23px">Threads</h2>' +
      threads.map(function (t) {
        return '<a class="thread-row" href="#/messaging" data-thread="' + esc(t.id) + '" aria-current="' + String(active && t.id === active.id) + '">' +
          '<span class="avatar" aria-hidden="true">' + esc(initialsOf(t.name)) + '</span>' +
          '<span class="who"><b>' + esc(t.name) + '</b><span>' + esc(t.preview || '') + '</span></span>' +
          (t.unread ? '<span class="count" style="min-width:24px;height:24px;padding:0 6px;border-radius:12px;background:var(--deep-ocean);color:var(--cloud-white);font-size:13px;font-weight:600;display:inline-flex;align-items:center;justify-content:center">' + Number(t.unread) + '</span>' : '') +
          '</a>';
      }).join('') + '</div>';
    if (!active) { html += '<div class="card empty"><b>No threads yet.</b>Message a creator from their card, or reply to an applicant from the Deal Room.</div></div>'; return html; }
    /* Contact sharing (deal threads only): the Market API (shareContact /
       contactFor) is the record; the UI lives here. Contact details stay
       private until the Digital Handshake is signed by both sides — the
       panel renders only once the deal is agreed, and shareContact itself
       refuses before agreement. */
    var deal = null, dealAgreed = false, contactInfo = null, myShared = false;
    if (active.id && active.id.indexOf('deal:') === 0) {
      try {
        if (window.CCDeals && typeof window.CCDeals.find === 'function') deal = window.CCDeals.find(active.id.slice(5));
        if (deal && window.CCStore) dealAgreed = !!window.CCStore.agreed(deal);
        if (deal && dealAgreed && window.Market && typeof window.Market.contactFor === 'function') contactInfo = window.Market.contactFor(deal, ccRole());
        if (deal && window.Market && typeof window.Market.consent === 'function') { var cc = window.Market.consent(deal); myShared = !!(cc && cc[ccRole()]); }
      } catch (e) {}
    }
    var lockNote = '';
    if (deal) lockNote = dealAgreed ? '' : '<p class="lock-note">Contact locked — contact details stay masked in this thread until the Digital Handshake is signed by both sides.</p>';
    else if (active.locked) lockNote = '<p class="lock-note">Contact locked — contact details stay masked in this thread until the Digital Handshake is signed by both sides.</p>';
    var contactPanel = '';
    if (deal && dealAgreed) {
      var otherName = '';
      try { otherName = deal[window.CCStore.other(ccRole())].name; } catch (e) {}
      var otherLine = contactInfo && contactInfo.shown
        ? esc(contactInfo.text)
        : esc(contactInfo ? contactInfo.why : 'Contact details are not shared yet.');
      var myLine = myShared
        ? 'You have chosen to share your contact details with ' + esc(otherName || 'the other party') + '. They can see them in their Deal Room thread.'
        : 'You have not shared your contact details yet. Sharing is your choice, and you can stop it any time.';
      var msg = contactMsg; contactMsg = '';
      contactPanel = '<div class="contact-panel" aria-label="Contact details"><h3>Contact details</h3>' +
        '<p class="small" style="margin:0 0 8px">' + otherLine + '</p>' +
        '<p class="small" style="margin:0 0 8px">' + myLine + '</p>' +
        '<p style="margin:0"><button class="btn small ghost" type="button" data-share-contact="' + esc(deal.id) + '">' + (myShared ? 'Stop sharing my contact details' : 'Share my contact details') + '</button>' +
        (msg ? ' <span class="small" role="status">' + esc(msg) + '</span>' : '') + '</p></div>';
    }
    html += '<div class="card msg-thread"><div class="post-head"><span class="avatar" aria-hidden="true">' + esc(initialsOf(active.name)) + '</span>' +
      '<span class="who"><b>' + esc(active.name) + '</b><span>' + esc(active.time || '') + '</span></span></div>' +
      lockNote + contactPanel +
      '<div class="msg-list">' + (active.messages || []).map(function (m) { return '<div class="msg ' + (m.from === 'me' ? 'me' : 'them') + '">' + esc(m.text) + '</div>'; }).join('') + '</div>' +
      '<div class="msg-composer"><input type="text" id="msgInput" placeholder="Write a message…" aria-label="Write a message"><button class="btn" type="button" id="msgSend">Send</button></div></div></div>';
    return html;
  }
  function bindMessaging(root) {
    $all('[data-thread]', root).forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        state.threadId = a.getAttribute('data-thread');
        var t = (window.THREADS || []).find(function (x) { return x.id === state.threadId; });
        if (t) { t.unread = 0; writeUser('threads.v1', window.THREADS); }
        renderChrome(); route(true);
        /* Phones: the thread list stacks above the conversation — take the
           reader to the thread they just opened. */
        if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) {
          var mt = document.querySelector('.msg-thread');
          if (mt) mt.scrollIntoView();
        }
      });
    });
    var send = $('#msgSend', root);
    if (send) send.addEventListener('click', function () {
      var input = $('#msgInput', root);
      var text = input ? input.value.trim() : '';
      if (!text) return;
      var t = (window.THREADS || []).find(function (x) { return x.id === state.threadId; });
      if (t) { (t.messages = t.messages || []).push({ from: 'me', text: text }); t.preview = text; writeUser('threads.v1', window.THREADS); }
      route(true);
    });
    /* Contact sharing toggle (deal threads, after the Handshake only). */
    var shareBtn = $('[data-share-contact]', root);
    if (shareBtn) shareBtn.addEventListener('click', function () {
      var d = null;
      try { if (window.CCDeals && typeof window.CCDeals.find === 'function') d = window.CCDeals.find(shareBtn.getAttribute('data-share-contact')); } catch (e) {}
      if (!d) return;
      var shared = false;
      try { var c = window.Market.consent(d); shared = !!(c && c[ccRole()]); } catch (e) {}
      var r = null;
      try { r = window.Market.shareContact(d, ccRole(), !shared); } catch (e) {}
      contactMsg = (r && !r.ok) ? (r.msg || 'Contact details could not be shared.') : '';
      route(true);
    });
  }

  /* ---------------- notifications shell (real content, no empty card) ---------------- */
  function renderNotifications() {
    var list = window.NOTIFICATIONS || [];
    var unread = list.filter(function (n) { return !n.read; }).length;
    var html = '<div class="view-head"><h1>Notifications</h1>' +
      '<p class="lede">' + unread + ' unread. Applications, handshakes and brief deadlines — the things that need an answer.</p></div>' +
      '<div class="toolbar"><button class="btn small" type="button" id="markAllRead">Mark all as read</button></div>' +
      '<div class="notif-layout">' +
      '<div class="card">' + (list.length ? '<ul class="list">' + list.map(function (n) {
        return '<li><span style="flex:1"><b>' + (n.read ? '' : 'New — ') + '</b>' + esc(n.text) + '<br><span class="small muted">' + esc(n.time || '') + '</span></span>' +
          (n.read ? '' : '<button class="linkbtn" type="button" data-mark-read="' + esc(n.id) + '">Mark read</button>') + '</li>';
      }).join('') + '</ul>' : '<div class="empty"><b>Nothing here.</b>Notifications about your briefs and handshakes will show up here.</div>') + '</div>' +
      '<section class="section"><div class="section-head"><h2>Manage notifications</h2><p>Choose what reaches you. Changes save immediately.</p></div>' +
      '<div class="card">' +
      [['applications', 'New applications on your briefs'], ['handshakes', 'Digital Handshake signatures and completions'], ['briefs', 'Brief deadlines and closures'], ['follows', 'New followers']].map(function (pair) {
        return '<label class="notif-pref"><span>' + pair[1] + '</span><input type="checkbox" data-pref="' + pair[0] + '"' + (notifPrefs[pair[0]] ? ' checked' : '') + '></label>';
      }).join('') +
      '<p class="small muted" style="margin:12px 0 0">' + unread + ' unread notification' + (unread === 1 ? '' : 's') + ', ' + list.length + ' total this week. Email digests are off in the prototype — everything lands here.</p></div></section></div>';
    return html;
  }
  function bindNotifications(root) {
    var all = $('#markAllRead', root);
    if (all) all.addEventListener('click', function () { (window.NOTIFICATIONS || []).forEach(function (n) { n.read = true; }); writeUser('notifications.v1', window.NOTIFICATIONS); renderChrome(); route(true); });
    $all('[data-mark-read]', root).forEach(function (b) { b.addEventListener('click', function () { var n = (window.NOTIFICATIONS || []).find(function (x) { return x.id === b.getAttribute('data-mark-read'); }); if (n) { n.read = true; writeUser('notifications.v1', window.NOTIFICATIONS); } renderChrome(); route(true); }); });
    $all('[data-pref]', root).forEach(function (c) { c.addEventListener('change', function () { notifPrefs[c.getAttribute('data-pref')] = c.checked; writeUser('notif-prefs.v1', notifPrefs); }); });
  }

  function bindCreators(root) {
    var sel = $('#creatorRate', root);
    if (sel) sel.addEventListener('change', function () {
      state.rateBand = sel.value || '';
      route(true);
      var n = document.getElementById('creatorRate'); if (n) n.focus();
    });
    var an = $('#advNiche', root);
    if (an) an.addEventListener('change', function () { state.advNiche = an.value || ''; route(true); var n2 = document.getElementById('advNiche'); if (n2) n2.focus(); });
    var at = $('#advTurn', root);
    if (at) at.addEventListener('change', function () { state.advTurn = at.value || ''; route(true); var n3 = document.getElementById('advTurn'); if (n3) n3.focus(); });
  }

  /* Plans: Phase 1 current plans, Phase 2 described as coming later.
     Nothing is for sale — no upgrade, preview, or checkout buttons. */
  function planCard(plan, current, cta) {
    return '<article class="card plan"><h3>' + esc(plan.name) + '</h3><p class="price">' + esc(plan.price) + '</p><p>' + esc(plan.blurb) + '</p>' +
      '<ul>' + plan.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' +
      (current ? '<p><span class="tag">Current plan</span></p>' : '<p><span class="tag">Coming later</span></p>') + (cta || '') + '</article>';
  }
  function renderPlans() {
    var p = null;
    try { p = window.Plans && typeof window.Plans.getPlan === 'function' ? window.Plans.getPlan() : null; } catch (e) {}
    if (!p) {
      return '<div class="view-head"><h1>Plans &amp; billing</h1>' +
        '<p class="lede">Plans could not be loaded in this browser. Your work is unaffected — <a href="#/feed">back to Home</a>.</p></div>';
    }
    var isBiz = p.role === 'business';
    var head = '<div class="view-head"><h1>Plans &amp; billing</h1>' +
      '<p class="lede">' + (isBiz
        ? 'Phase 1 is the Founding Cohort: your first ' + (p.foundingHireCap || 5) + ' hires are free. A Business &amp; Agency workspace subscription is coming later (month 4+) and is not for sale yet.'
        : 'Creators are 100% free in Phase 1 — create a profile, apply to briefs and complete Digital Handshakes. Creator Premium is coming later (month 4+) and is not for sale yet.') + '</p></div>';
    if (!isBiz) {
      return head +
        '<section aria-labelledby="creatorPlans"><div class="section-head"><h2 id="creatorPlans">Creator plans</h2><p>Phase 1 is free. Phase 2 is listed so you can see what is coming — nothing is for sale.</p></div><div class="plan-grid">' +
        planCard(window.Plans.PLANS.creator.free, true, '<p><a class="btn" href="#/campaigns">Browse live briefs</a></p>') +
        planCard(window.Plans.PLANS.creator.premium, false, '<p class="small muted">Coming later (month 4+). Nothing is for sale in Phase 1.</p>') +
        '</div></section>' +
        '<section class="section" aria-labelledby="creatorUsage"><div class="section-head"><h2 id="creatorUsage">Your usage</h2></div>' +
        '<div class="card"><div class="kv"><span>Applications today</span><b>' + p.applicationsToday + '</b></div>' +
        '<div class="kv"><span>Completed hires (Digital Handshakes)</span><b>' + p.hires + '</b></div>' +
        '<div class="kv"><span>Amount owed to Creator Hub</span><b>$0 — creators are paid directly by businesses</b></div>' +
        '<p class="small muted" style="margin:12px 0 0">No payments are wired up in the prototype. Applying and completing a Digital Handshake stay free in Phase 1.</p></div></section>';
    }
    var invoices = [];
    try { invoices = window.Plans.invoices() || []; } catch (e) {}
    var cap = p.foundingHireCap || 5;
    var left = p.foundingHiresRemaining == null ? cap : p.foundingHiresRemaining;
    return head +
      '<section aria-labelledby="bizPlans"><div class="section-head"><h2 id="bizPlans">Business plans</h2><p>The Founding Cohort is live. Phase 2 workspace features are listed so you can see what is coming — nothing is for sale.</p></div><div class="plan-grid">' +
      planCard(window.Plans.PLANS.business.founding, true,
        p.canPostBrief ? '<p><a class="btn" href="#/brief">Post a brief</a></p>'
        : '<p class="small muted">' + esc(p.postBriefBlock || 'The Founding Cohort hire cap has been reached.') + '</p>') +
      planCard(window.Plans.PLANS.business.workspace, false, '<p class="small muted">Coming later (month 4+). Nothing is for sale in Phase 1.</p>') +
      '</div></section>' +
      '<section class="section" aria-labelledby="billingSummary"><div class="section-head"><h2 id="billingSummary">Founding Cohort usage</h2></div>' +
      '<div class="card"><div class="kv"><span>Current plan</span><b>' + esc(p.plan.name) + ', ' + esc(p.plan.price) + '</b></div>' +
      '<div class="kv"><span>Free hires used</span><b>' + p.hires + ' of ' + cap + '</b></div>' +
      '<div class="kv"><span>Free hires remaining</span><b>' + left + '</b></div>' +
      '<div class="kv"><span>Briefs posted (this account)</span><b>' + p.briefsPosted + '</b></div>' +
      '<div class="kv"><span>Active briefs right now</span><b>' + p.activeBriefs + '</b></div>' +
      '<div class="kv"><span>Amount owed to Creator Hub</span><b>$0 — you pay creators directly</b></div>' +
      '<p class="small muted" style="margin:12px 0 0">No payments are wired up in the prototype. A Business &amp; Agency workspace subscription is coming later and is not for sale yet.</p>' +
      '</div></section>' +
      '<section class="section" aria-labelledby="invoices"><div class="section-head"><h2 id="invoices">Invoices</h2></div>' +
      '<div class="card">' + (invoices.length ? invoices.map(function (inv) { return '<div class="kv"><span>' + esc(inv.number || '') + '</span><b>' + esc(inv.amount || '') + '</b></div>'; }).join('') : '<p class="small muted" style="margin:0">No invoices yet. Nothing is for sale in Phase 1, so no platform charges will appear here.</p>') + '</div></section>';
  }
  function bindPlans(root) {
    $all('[data-plan-upgrade]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var tier = b.getAttribute('data-plan-upgrade');
        var r = null;
        try { r = window.Plans.upgradeBusiness(tier); } catch (e) {}
        if (r && r.ok) { route(true); }
      });
    });
    var cancel = $('[data-plan-cancel]', root);
    if (cancel) cancel.addEventListener('click', function () {
      if (!window.confirm('Cancel this plan and return to the free tier? Your briefs, shortlists and deals are untouched.')) return;
      try { window.Plans.cancelBusiness(); } catch (e) {}
      route(true);
    });
    var pup = $('[data-pro-upgrade]', root);
    if (pup) pup.addEventListener('click', function () { try { window.Plans.upgradeCreator(); } catch (e) {} route(true); });
    var pcan = $('[data-pro-cancel]', root);
    if (pcan) pcan.addEventListener('click', function () { try { window.Plans.cancelCreator(); } catch (e) {} route(true); });
    var join = $('[data-pro-join]', root);
    if (join) join.addEventListener('click', function () {
      try { window.Plans.joinProWaitlist(); } catch (e) {}
      route(true);
    });
    var leave = $('[data-pro-leave]', root);
    if (leave) leave.addEventListener('click', function () {
      try { window.Plans.leaveProWaitlist(); } catch (e) {}
      route(true);
    });
  }

  /* ---------------- Deal Room detail + invoice (sub-routes) ----------------
     "Open the deal" links point at #/deal-room/agreements/<id> (business)
     and #/deal-room/agreed-work/<id> (creator). The shell renders the deal
     detail itself from command-center/cc-deals.js (CCDeals.detail) — the
     Deal Room app (cc-app.js) is not mounted in this shell, so the router
     must parse these sub-routes instead of rendering the tracker overview.
     Deal actions (data-act="deal-*"/"inv-*") dispatch to CCDeals.act with
     the shell's role mapped to the Deal Room's 'business'/'creator'. */
  function renderDealDetail(id, tab) {
    var d = null;
    try { if (window.CCDeals && typeof window.CCDeals.find === 'function') d = window.CCDeals.find(id); } catch (e) {}
    if (!d) {
      /* Signed out, nothing is saved (the store's no-account-no-save rule), so a
         sample deal is gone after a refresh or in a new tab. Say so, and offer a new one. */
      var signedOut = false;
      try { signedOut = !(window.CCStore && window.CCStore.accountId && window.CCStore.accountId()); } catch (e) {}
      if (signedOut) {
        return '<div class="view-head"><h1>This deal was not kept</h1>' +
          '<p class="lede">You are not signed in, so deals, including sample deals, are not saved after a refresh or in a new tab.</p>' +
          '<p><button class="btn" type="button" data-dr-sample>Open a sample deal</button> <a class="btn ghost" href="#/deal-room">Back to the Deal Room</a></p></div>';
      }
      return '<div class="view-head"><h1>Deal not found</h1>' +
        '<p class="lede">It may have been removed, or it belongs to another account. <a href="#/deal-room">Back to the Deal Room</a>.</p></div>';
    }
    try { return window.CCDeals.detail(d, ccRole(), tab || ''); }
    catch (e) {
      return '<div class="view-head"><h1>Deal not found</h1>' +
        '<p class="lede">This deal could not be opened. <a href="#/deal-room">Back to the Deal Room</a>.</p></div>';
    }
  }
  function renderDealInvoice(id) {
    var f = null;
    try { if (window.CCDeals && typeof window.CCDeals.findInvoice === 'function') f = window.CCDeals.findInvoice(id); } catch (e) {}
    var role = ccRole();
    if (!f || !f.d[role].local) {
      return '<div class="view-head"><h1>Invoice not found</h1>' +
        '<p class="lede">It may have been removed, or it belongs to the other side. <a href="#/deal-room">Back to the Deal Room</a>.</p></div>';
    }
    try {
      return '<div class="ccx ' + role + '"><a class="ccx-back" href="' + window.CCDeals.dealHref(role, f.d.id) + '">Back to the agreement</a>' +
        window.CCDeals.invoiceDoc(f.d, f.i) + '</div>';
    } catch (e) {
      return '<div class="view-head"><h1>Invoice not found</h1>' +
        '<p class="lede">This invoice could not be opened. <a href="#/deal-room">Back to the Deal Room</a>.</p></div>';
    }
  }
  function bindDealDetail(root) {
    /* Deal actions live in cc-deals.js; the shell only dispatches them and
       lets CCDeals.persist() re-render via window.CC.refresh. */
    $all('[data-act]', root).forEach(function (el) {
      var name = el.getAttribute('data-act') || '';
      if (name.indexOf('deal-') !== 0 && name.indexOf('inv-') !== 0) return;
      el.addEventListener('click', function (ev) {
        ev.preventDefault();
        try {
          if (window.CCDeals && typeof window.CCDeals.act === 'function') window.CCDeals.act(name, el, ccRole());
        } catch (e) {}
      });
    });
    $all('[data-dr-sample]', root).forEach(function (b) { b.addEventListener('click', function () { try { if (window.CCDeals && window.CCDeals.openSample) window.CCDeals.openSample(ccRole()); } catch (e) {} }); });
    /* Results tab: report import and channel filter (deal workspace). */
    try { if (window.CCDeals && typeof window.CCDeals.bind === 'function') window.CCDeals.bind(root, ccRole()); } catch (e) {}
  }

  /* ---------------- Deal Room tracker: seeded + market applications ----------------
     The tracker lists two application models, merged into one row shape:
     - the 4 seeded APPLICATIONS (fictional pipeline rows, kept exactly), and
     - the market store's real applications: Market.myApplications() for a
       creator, applicants to this account's own briefs for a business.
     A row is {key, seedId, appId, dealId, briefId, brief, creator, stage,
     needs, isMarket, dealHref, briefHref}. Stages use the tracker's own
     vocabulary (Applied, Shortlisted, Offer sent, Handshake signed,
     Delivered, Declined). Privacy: a creator sees only their own
     applications; a business sees only applicants to briefs it posted (or
     the labelled sample briefs) — another account's applications never
     appear, because the market store's private slice is per-account. */
  function trackerMarketRows() {
    var rows = [];
    try {
      if (!window.Market || typeof window.Market.state !== 'function') return rows;
      var st = window.Market.state();
      var apps = st.applications || [];
      var briefById = {};
      (st.briefs || []).forEach(function (b) { if (b && b.id) briefById[b.id] = b; });
      var role = getRole();
      if (role === 'creator') {
        apps = (typeof window.Market.myApplications === 'function' ? window.Market.myApplications() : []).slice();
      } else {
        var uid = (typeof window.Market.currentUserId === 'function' && window.Market.currentUserId()) || '';
        var ownBriefIds = {};
        (st.briefs || []).forEach(function (b) {
          if (b && b.businessLocal && (b.sample || b.ownerUid === uid)) ownBriefIds[b.id] = true;
        });
        apps = apps.filter(function (a) { return a && ownBriefIds[a.briefId]; });
      }
      apps.forEach(function (a) {
        if (!a || a.status === 'withdrawn') return;
        var b = briefById[a.briefId] || null;
        var deal = null;
        try { if (a.dealId && window.CCDeals && typeof window.CCDeals.find === 'function') deal = window.CCDeals.find(a.dealId); } catch (e) {}
        var creator = a.creatorName || '';
        try {
          if (!creator && window.Market.creatorOf) { var c = window.Market.creatorOf(a); creator = (c && (c.full || c.name)) || ''; }
        } catch (e) {}
        if (!creator) creator = role === 'creator' ? (getIdentity().signedIn ? getIdentity().name : 'You') : 'Creator';
        var briefTitle = (b && b.title) || (deal && deal.title) || a.briefId || 'Brief';
        var stage = 'Applied', needs = 'none';
        if (a.status === 'declined') { stage = 'Declined'; }
        else if (deal && window.CCStore) {
          var S = window.CCStore, agreed = null, pending = null, stt = null;
          try { agreed = S.agreed(deal); pending = S.pending(deal); stt = S.status(deal); } catch (e) {}
          if (stt && stt.key === 'completed') stage = 'Delivered';
          else if (agreed) stage = 'Handshake signed';
          else if (a.shortlisted) stage = 'Shortlisted';
          else if (a.status === 'offered') stage = 'Offer sent';
          else stage = 'Applied';
          var me = ccRole();
          if (pending && !pending.accepted[me]) needs = 'Your decision on the offer';
          else if (pending) needs = 'Waiting for the other side to accept version ' + pending.n;
          else if (!agreed) needs = role === 'creator' ? 'Waiting for the business to send terms' : 'Send terms to start the handshake';
        } else {
          if (a.shortlisted) stage = 'Shortlisted';
          else if (a.status === 'offered') stage = 'Offer sent';
        }
        rows.push({
          key: 'mkt-' + a.id, appId: a.id, dealId: (deal && deal.id) || a.dealId || '',
          briefId: a.briefId || '', brief: briefTitle, creator: creator, stage: stage, needs: needs,
          isMarket: true,
          dealHref: (deal && window.CCDeals && typeof window.CCDeals.dealHref === 'function') ? window.CCDeals.dealHref(ccRole(), deal.id) : '',
          briefHref: a.briefId ? '#/campaigns/' + encodeURIComponent(a.briefId) : ''
        });
      });
    } catch (e) { /* market rows are additive; the seeded tracker still renders */ }
    return rows;
  }

  /* ---------------- Deal Room job posts (sub-routes) ----------------
     #/deal-room/job-posts lists the business workspace's job posts;
     #/deal-room/job-posts/<id> renders that post's detail with its
     applicants, the same way the agreements/agreed-work/invoice
     sub-routes render their record. The Deal Room app (cc-app.js) is not
     mounted in this shell, so the shell renders from CCStore directly.
     Applicants are the application-origin deals tied to the post
     (CCStore.applicantsFor), filtered to this workspace's own deals.
     Job posts are a business workspace view: a creator sees a note
     pointing at Settings instead of the business's posts. */
  function jobPostById(id) {
    try { if (window.CCStore && typeof window.CCStore.jobPostById === 'function') return window.CCStore.jobPostById(id); } catch (e) {}
    return null;
  }
  function jobPostApplicants(j) {
    try {
      if (!window.CCStore || typeof window.CCStore.applicantsFor !== 'function') return [];
      return window.CCStore.applicantsFor(j.id).filter(function (d) { return d.business && d.business.local; });
    } catch (e) { return []; }
  }
  function renderJobPostsList() {
    if (getRole() !== 'brand') {
      return '<div class="view-head"><h1>Job posts</h1>' +
        '<p class="lede">Job posts live in the Business workspace. You are viewing as a Creator — switch roles in <a href="#/settings">Settings</a> to see the job posts for this account.</p></div>' +
        '<p><a class="btn" href="#/deal-room">Back to the Deal Room</a></p>';
    }
    var posts = [];
    try { posts = (window.CCStore && window.CCStore.state && window.CCStore.state.business.jobPosts) || []; } catch (e) {}
    var U = window.CCUI || null;
    var h = '<div class="view-head"><h1>Job posts</h1>' +
      '<p class="lede">What do you need made, and by when? One brief per job; applications and offers draw from it.</p></div>' +
      '<p><button class="btn" type="button" data-act="new-job-post">New job post</button> <a class="btn ghost" href="#/deal-room">Back to the Deal Room</a></p>';
    if (!posts.length) {
      h += '<div class="empty"><b>No job posts yet.</b>Founding Cohort — your first 5 hires are free.</div>';
      return h;
    }
    h += '<div class="ccx-posts-grid">' + posts.map(function (j) {
      var apps = jobPostApplicants(j);
      var short = apps.filter(function (d) { return d.shortlisted; }).length;
      var fee = '';
      try { fee = (j.feeCents ? window.CCStore.fmt(j.feeCents) : 'Fee to agree'); } catch (e) { fee = 'Fee to agree'; }
      var due = (U && U.date) ? U.date(j.deadline) : (j.deadline || 'No deadline');
      return '<article class="card"><p class="small muted" style="margin:0">' + esc(j.status || 'Open') + ' job post</p>' +
        '<h3 style="margin:8px 0"><a href="#/deal-room/job-posts/' + encodeURIComponent(j.id) + '">' + esc(j.title) + '</a></h3>' +
        '<p class="small">' + esc(j.brief || '') + '</p>' +
        '<p class="small muted">' + esc(j.deliverables || '') + ' — ' + esc(fee) + ' — Deliver by ' + esc(due) + '</p>' +
        '<p class="small">' + apps.length + ' application' + (apps.length === 1 ? '' : 's') + (short ? ', ' + short + ' shortlisted' : '') + '</p>' +
        '<p style="margin:0"><button class="btn small ghost" type="button" data-act="job-post-edit" data-id="' + esc(j.id) + '">Edit</button> ' +
        (j.status === 'Closed'
          ? '<button class="btn small ghost" type="button" data-act="job-post-reopen" data-id="' + esc(j.id) + '">Reopen</button>'
          : '<button class="btn small ghost" type="button" data-act="job-post-close" data-id="' + esc(j.id) + '">Close</button>') + '</p></article>';
    }).join('') + '</div>';
    return h;
  }
  function renderJobPostDetail(id) {
    var j = jobPostById(id);
    if (!j) {
      return '<div class="view-head"><h1>Job post not found</h1>' +
        '<p class="lede">It may have been removed, or it belongs to another account. <a href="#/deal-room/job-posts">All job posts</a>.</p></div>';
    }
    if (getRole() !== 'brand') {
      return '<div class="view-head"><h1>' + esc(j.title) + '</h1>' +
        '<p class="lede">Job posts live in the Business workspace. You are viewing as a Creator — switch roles in <a href="#/settings">Settings</a> to review its applicants.</p></div>' +
        '<p><a class="btn" href="#/deal-room">Back to the Deal Room</a></p>';
    }
    var U = window.CCUI || null;
    var S = window.CCStore;
    var apps = jobPostApplicants(j);
    var short = apps.filter(function (d) { return d.shortlisted; }).length;
    var fee = '';
    try { fee = (j.feeCents ? S.fmt(j.feeCents) : 'To agree'); } catch (e) { fee = 'To agree'; }
    var strip = '';
    try {
      if (U && typeof U.strip === 'function') {
        strip = U.strip([
          { label: 'Fee', value: fee, note: j.deliverables || 'Deliverables to agree' },
          { label: 'Applications', value: String(apps.length), note: 'Creators who applied' },
          { label: 'Shortlisted', value: String(short), note: 'Picked out for an offer' },
          { label: 'Deadline', value: j.deadline ? U.date(j.deadline) : '—', note: j.status || 'Open' }
        ]);
      }
    } catch (e) {}
    var h = '<a class="ccx-back" href="#/deal-room/job-posts">All job posts</a>' +
      '<div class="view-head"><h1>' + esc(j.title) + '</h1>' +
      '<p class="lede">' + esc(j.brief || '') + '</p></div>' +
      '<p><button class="btn small ghost" type="button" data-act="job-post-edit" data-id="' + esc(j.id) + '">Edit brief</button> ' +
      '<button class="btn small" type="button" data-act="new-deal" data-job="' + esc(j.id) + '">New offer for this job</button> ' +
      (j.status === 'Closed'
        ? '<button class="btn small ghost" type="button" data-act="job-post-reopen" data-id="' + esc(j.id) + '">Reopen</button>'
        : '<button class="btn small ghost" type="button" data-act="job-post-close" data-id="' + esc(j.id) + '">Close</button>') + '</p>' +
      strip +
      '<section class="section" aria-labelledby="jpApps"><div class="section-head"><h2 id="jpApps">Applicants</h2><p>' + apps.length + ' application' + (apps.length === 1 ? '' : 's') + '</p></div>';
    if (!apps.length) {
      h += '<div class="empty"><b>No applications for this job yet.</b>Creators apply from the opportunity board; they show up here.</div></section>';
      return h;
    }
    h += '<div class="card"><ul class="list">' + apps.map(function (d) {
      var p = null, sLabel = '', sKey = '';
      try { p = S.pending(d); var st = S.status(d); sLabel = st.label; sKey = st.key; } catch (e) {}
      var pill = (U && typeof U.pill === 'function') ? U.pill(sLabel, sKey) : esc(sLabel);
      var shortPill = d.shortlisted && U && typeof U.pill === 'function' ? ' ' + U.pill('Shortlisted', 'completed') : '';
      var dealHref = '';
      try { dealHref = window.CCDeals.dealHref('business', d.id); } catch (e) {}
      return '<li><span style="flex:1"><b><a href="' + dealHref + '">' + esc(d.creator.name) + '</a></b><br><span class="small muted">' + esc(d.title + ', ' + (p ? S.fmt(S.termsTotal(p.terms)) + ' proposed' : 'no terms yet') + ', ' + sLabel) + '</span></span>' +
        '<span>' + pill + shortPill + '</span>' +
        '<span style="display:flex;gap:8px">' +
        (d.shortlisted
          ? '<button class="btn small ghost" type="button" data-act="applicant-unshortlist" data-id="' + esc(d.id) + '">Remove from shortlist</button>'
          : '<button class="btn small ghost" type="button" data-act="applicant-shortlist" data-id="' + esc(d.id) + '">Shortlist</button>') +
        '<button class="btn small ghost" type="button" data-act="deal-propose" data-id="' + esc(d.id) + '">Send offer</button>' +
        '<button class="btn small ghost" type="button" data-act="deal-message" data-id="' + esc(d.id) + '">Message</button>' +
        '</span></li>';
    }).join('') + '</ul></div></section>';
    return h;
  }
  function jobPostForm(j) {
    var U = window.CCUI, S = window.CCStore;
    if (!U || !S) return;
    var isNew = !j;
    j = j || { title: '', brief: '', deliverables: '', feeCents: 0, deadline: '', status: 'Open' };
    U.form(isNew ? 'New job post' : 'Edit job post', 'Founding Cohort — your first 5 hires are free.', [
      { key: 'title', label: 'Job title', type: 'text', value: j.title, required: true },
      { key: 'brief', label: 'Brief', type: 'textarea', value: j.brief, required: true, help: 'What should the creator make, for whom, and to what standard?' },
      { key: 'deliverables', label: 'Deliverables', type: 'text', value: j.deliverables, help: 'For example: 1 video, 30 seconds, vertical.' },
      { key: 'feeCents', label: 'Fee ($)', type: 'money', value: j.feeCents, half: true },
      { key: 'deadline', label: 'Deliver by', type: 'date', value: j.deadline, half: true },
      { key: 'status', label: 'Status', type: 'select', options: ['Open', 'Closed'], value: j.status, half: true }
    ], 'Save', function (v) {
      try {
        if (!S.state) S.load();
        var list = S.state.business.jobPosts = S.state.business.jobPosts || [];
        if (isNew) list.unshift(Object.assign({ id: S.uid('job'), createdOn: S.today() }, v));
        else Object.assign(j, v);
        if (!S.save()) return S.error;
        route(true);
      } catch (e) {}
    });
    if (!isNew) {
      /* Remove control on the open dialog, as in the Deal Room app. */
      var acts = document.querySelector('.ccx-dlg-actions');
      if (acts) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'ccx-btn ghost ccx-left'; b.textContent = 'Remove';
        b.addEventListener('click', function () {
          if (!window.confirm('Remove this job post? Its applications stay on their deal records.')) return;
          try {
            U.closeModal();
            var list = S.state.business.jobPosts || [];
            var i = list.findIndex(function (x) { return x.id === j.id; });
            if (i > -1) list.splice(i, 1);
            S.save();
          } catch (e) {}
          location.hash = '#/deal-room/job-posts';
          route(true);
        });
        acts.insertBefore(b, acts.firstChild);
      }
    }
  }
  function bindJobPostDetail(root) {
    $all('[data-act]', root).forEach(function (el) {
      var name = el.getAttribute('data-act') || '';
      el.addEventListener('click', function (ev) {
        ev.preventDefault();
        try {
          var S = window.CCStore;
          if (name === 'new-job-post') { jobPostForm(null); return; }
          if (name === 'job-post-edit') { var je = jobPostById(el.dataset.id); if (je) jobPostForm(je); return; }
          if (name === 'job-post-close' || name === 'job-post-reopen') {
            var jj = jobPostById(el.dataset.id); if (!jj) return;
            jj.status = name === 'job-post-close' ? 'Closed' : 'Open';
            S.save(); route(true); return;
          }
          if (name === 'new-deal') {
            if (window.CCDeals && typeof window.CCDeals.newDealForm === 'function') window.CCDeals.newDealForm(ccRole(), { jobPostId: el.getAttribute('data-job') || '' });
            return;
          }
          if (name === 'applicant-shortlist' || name === 'applicant-unshortlist') {
            var d = (window.CCDeals && typeof window.CCDeals.find === 'function') ? window.CCDeals.find(el.dataset.id) : null;
            if (d && S && typeof S.setShortlisted === 'function') { S.setShortlisted(d, name === 'applicant-shortlist'); S.save(); }
            route(true); return;
          }
          /* deal-propose and deal-message dispatch to the deal actions,
             the same dispatcher the deal detail uses. */
          if ((name === 'deal-propose' || name === 'deal-message') && window.CCDeals && typeof window.CCDeals.act === 'function') {
            window.CCDeals.act(name, el, ccRole());
          }
        } catch (e) {}
      });
    });
  }

  /* ---------------- Deal Room — the work-and-approvals tracker ----------------
     One surface for both roles: active work, approvals waiting on you,
     recently decided, the applications pipeline, and the usage-rights
     ledger. Tracking only — it is not campaign management, and it is not
     part of platform administration (Admin). The hiring desk itself
     (post a brief, review applicants, send an offer) lives at #/brief
     via window.HD. */
  function renderDealRoom(page) {
    page = drPage(page);
    var isBrand = getRole() === 'brand';
    var idn = getIdentity();
    var seedApps = window.APPLICATIONS || [];
    /* Merged pipeline: the seeded rows plus this account's real market
       applications (see trackerMarketRows). Seeded rows keep their exact
       shape; market rows carry deal + brief links. */
    var rows = seedApps.map(function (a) {
      return { key: a.id, seedId: a.id, appId: '', dealId: '', briefId: '', brief: a.brief, creator: a.creator, stage: a.stage, needs: a.needs, isMarket: false, dealHref: '', briefHref: '' };
    }).concat(trackerMarketRows());
    var waiting = rows.filter(function (r) { return r.needs && r.needs !== 'none'; });
    var activeCount = rows.filter(function (r) { return r.stage !== 'Declined'; }).length;
    var decided = Object.keys(workhubState.decisions);
    /* One-shot inline confirmation for the last approval action — set by
       bindDealRoom, or by the Deal Room record's persist() (which also
       re-renders this view, so the new counts show with the message). */
    var drMsg = drStatus || '';
    try { if (window.CH_dealRoomStatus) drMsg = drMsg || window.CH_dealRoomStatus; window.CH_dealRoomStatus = ''; } catch (e) {}
    drStatus = '';
    /* Calculator draft offer (per-account): saved by the rate calculator's
       "Send result into an offer" — surfaced here with a Send action. */
    var calcDraft = null;
    try { calcDraft = readUser('calc-draft.v1', null); } catch (e) {}
    var draftHtml = '';
    if (calcDraft) {
      draftHtml = '<div class="card"><p style="margin:0"><strong>Draft offer from the rate calculator</strong> — ' + money(calcDraft.total) + ' total (' + calcDraft.videos + ' video' + (calcDraft.videos === 1 ? '' : 's') + ', ' + calcDraft.usage + '-day usage' + (calcDraft.exclusivity ? ', category exclusive' : '') + (calcDraft.spark ? ', Spark ads' : '') + (calcDraft.rush ? ', rush' : '') + (calcDraft.raw ? ', raw footage' : '') + ')</p>' +
        '<p class="small muted" style="margin:8px 0">Saved ' + esc(calcDraft.createdOn || '') + '. ' + (isBrand ? 'Send it to open the offer form with these terms filled in.' : 'Offers are sent by businesses — open the brief to apply with these numbers.') + '</p>' +
        '<p style="margin:0">' + (isBrand ? '<button class="btn small" type="button" data-dr-send-draft="1">Send offer</button> ' : (calcDraft.briefId ? '<a class="btn small" href="#/campaigns/' + esc(calcDraft.briefId) + '">Open the brief</a> ' : '')) + '<button class="btn small ghost" type="button" data-dr-discard-draft="1">Discard draft</button></p></div>';
    }
    /* Current Phase 1 plan, in the open. The Deal Room respects the
       Founding Cohort hire cap instead of silently capping anything. */
    var planStrip = '';
    try {
      if (window.Plans && typeof window.Plans.getPlan === 'function') {
        var pp = window.Plans.getPlan();
        planStrip = '<div class="card"><p style="margin:0"><strong>Your plan: ' + esc(pp.plan.name) + '</strong>, ' + esc(pp.plan.price) + ' — ' +
          (pp.role === 'business'
            ? pp.hires + ' of ' + (pp.foundingHireCap || 5) + ' free hires used, ' + (pp.foundingHiresRemaining == null ? '' : pp.foundingHiresRemaining + ' remaining.')
            : 'applying and Digital Handshakes are free in Phase 1. ' + pp.hires + ' hire' + (pp.hires === 1 ? '' : 's') + '.') +
          ' <a href="#/plans">Plans</a></p></div>';
      }
    } catch (e) {}
    /* "At a glance" dashboard (js/dashboard.js): a read-only summary of this
       page, built from the same rows and waiting list so its counts match
       the sections below. Empty string when the module is not loaded. */
    var dashboardHtml = '';
    try {
      if (window.CHDashboard && typeof window.CHDashboard.render === 'function') {
        dashboardHtml = window.CHDashboard.render({ page: page, isBrand: isBrand, name: idn.signedIn ? idn.name : '', rows: rows, waiting: waiting, openBriefs: openBriefCount() });
      }
    } catch (e) { dashboardHtml = ''; }
    var head = '<div class="view-head"><h1>Deal Room</h1>' +
      '<p class="lede">' + (isBrand
        ? 'Post a brief, review who applied, compare two or three creators side by side and send an offer, without leaving this page. You pay creators directly; Creator Hub records what was agreed and what was reported paid.'
        : 'Applications, pipeline, roster and usage rights — this is your side of every hire: what you applied to, what was agreed, and what is due.') + '</p></div>';
    var statusHtml = (drMsg ? '<p class="inline-status" role="status">' + esc(drMsg) + '</p>' : '');
    var partSummary = planStrip +
      draftHtml +
      '<div class="card"><p><strong>' + esc(idn.signedIn ? idn.name : 'Your workspace') + '</strong>, ' + (isBrand ? 'Business' : 'Creator') + ', Open briefs, <span data-open-briefs>' + openBriefCount() + '</span> live</p>' +
      '<p class="small muted" style="margin:0">' + activeCount + ' active applications, ' + waiting.length + ' waiting on a decision, ' + decided.length + ' decided</p>' +
      (isBrand ? '<p style="margin:12px 0 0"><a href="#/deal-room/job-posts">Job posts</a> — the briefs your applications and offers draw from, with their applicants.</p>' : '') +
      '<p style="margin:12px 0 0">Each deal opens as its own workspace: agreement, review desk, timeline, payments, Work History and results. <button class="btn small ghost" type="button" data-dr-sample>Open a sample deal</button></p>' + '</div>';
    var partDeals = '<div class="dr-layout">' +
      '<section aria-labelledby="drActive"><div class="section-head"><h2 id="drActive">Active work</h2><p>' + rows.length + ' open items</p></div><div class="card"><ul class="list">' +
      rows.map(function (r) {
        var d = workhubState.decisions[r.key];
        var briefHtml = r.briefHref ? '<a href="' + r.briefHref + '">' + esc(r.brief) + '</a>' : esc(r.brief);
        return '<li><span style="flex:1"><b>' + briefHtml + '</b> — ' + esc(r.creator) + '<br><span class="small muted">' + esc(r.stage) + (d ? ', You ' + esc(d) + ' this' : '') + (r.dealHref ? '<br><a href="' + r.dealHref + '">Open the deal</a>' : '') + '</span></span>' +
          '<span class="tag">' + esc(r.stage) + '</span></li>';
      }).join('') + '</ul></div></section>' +
      '<section class="section" aria-labelledby="drApprovals"><div class="section-head"><h2 id="drApprovals">Approvals waiting on you</h2><p>' + waiting.length + ' waiting</p></div>' +
      (waiting.length ? '<div class="card"><ul class="list">' + waiting.map(function (r) {
        /* Market rows act on the real record: Approve opens the Digital
           Handshake acceptance for the version waiting on you; Decline /
           Withdraw closes the application in the market store. Seeded rows
           keep the old local decision. */
        var actions = '';
        if (r.isMarket) {
          var canAccept = r.needs === 'Your decision on the offer' && r.dealId;
          actions = (canAccept ? '<button class="btn small" type="button" data-dr-approve-deal="' + esc(r.dealId) + '">Approve</button>'
            : (r.dealHref ? '<a class="btn small ghost" href="' + r.dealHref + '">Open the deal</a>' : '')) +
            '<button class="btn small ghost" type="button" data-dr-decline-market="' + esc(r.appId) + '">' + (isBrand ? 'Decline' : 'Withdraw') + '</button>';
        } else {
          actions = '<button class="btn small" type="button" data-dr-approve="' + esc(r.seedId) + '">Approve</button><button class="btn small ghost" type="button" data-dr-decline="' + esc(r.seedId) + '">Decline</button>';
        }
        return '<li><span style="flex:1"><b>' + esc(r.brief) + '</b> — ' + esc(r.creator) + '<br><span class="small muted">' + esc(r.needs) + '</span></span>' +
          '<span style="display:flex;gap:8px">' + actions + '</span></li>';
      }).join('') + '</ul></div>' : '<div class="empty"><b>Nothing waiting on you.</b>When an offer or a handshake needs your sign-off, it shows up here.</div>') + '</section></div>' +
      '<section class="section" aria-labelledby="drDecided"><div class="section-head"><h2 id="drDecided">Recently decided</h2></div>' +
      (decided.length ? '<div class="card"><ul class="list">' + decided.map(function (id) {
        var r = rows.find(function (x) { return x.key === id; });
        return '<li><span>' + esc(r ? r.brief + ' — ' + r.creator : id) + '</span><b>' + esc(workhubState.decisions[id]) + '</b></li>';
      }).join('') + '</ul></div>' : '<div class="empty"><b>No decisions recorded yet.</b>Approvals and declines you make here are listed so both sides can see what was decided.</div>') + '</section>' +
      '<section class="section"><div class="section-head"><h2>Applications</h2><p>Stages follow the deal: shortlist, then offer, then handshake, then delivery.</p></div>' +
      '<div class="pipeline">' +
      ['Applied', 'Shortlisted', 'Offer sent', 'Handshake signed', 'Delivered'].map(function (stage) {
        var inStage = rows.filter(function (r) { return r.stage === stage; });
        return '<div class="card stage"><h3>' + esc(stage) + ' <span class="count">(' + inStage.length + ')</span></h3>' +
          (inStage.length ? inStage.map(function (r) {
            var briefCell = r.dealHref ? '<a href="' + r.dealHref + '">' + esc(r.brief) + '</a>' : (r.briefHref ? '<a href="' + r.briefHref + '">' + esc(r.brief) + '</a>' : esc(r.brief));
            return '<p class="small" style="margin:0 0 8px"><b>' + esc(r.creator) + '</b><br>' + briefCell + '</p>';
          }).join('') : '<p class="small muted">Nothing here yet.</p>') + '</div>';
      }).join('') + '</div></section>';
    var partRights = '<section class="section"><div class="section-head"><h2>Usage-rights ledger</h2><p>Renew extends the window at the price from the original offer.</p></div>' +
      '<div class="card">' + (window.DONE || []).map(function (d) {
        return '<div class="kv"><span>' + esc(d.t || '') + ' — ' + esc(d.c || '') + '</span><b>' + esc(d.f || '') + '</b></div>';
      }).join('') + '<p class="small muted" style="margin:12px 0 0">Completed collaborations count only finished Digital Handshakes. View counts on creator cards are labelled self-reported.</p></div></section>';
    var partCalc = '<section class="section"><div class="section-head"><h2>Rate calculator</h2><p>Base rate + usage window + exclusivity + extras.</p></div>' + calculatorCard() + '</section>';
    /* Multi-page Deal Room: each page is its own route (#/deal-room/<page>)
       under one tab bar. Every earlier section is kept, on the page it
       belongs to: Overview = the at-a-glance dashboard; Deals = summary,
       active work, approvals, decisions and the pipeline; Timeline, Money
       and Activity = the dashboard's full views (Money also carries the
       usage-rights ledger); Tools = the rate calculator and job posts. */
    var body;
    if (page === 'deals') body = partSummary + partDeals;
    else if (page === 'money') body = dashboardHtml + partRights;
    else if (page === 'tools') body = (isBrand ? '<div class="card"><p style="margin:0"><a href="#/deal-room/job-posts">Job posts</a> — the briefs your applications and offers draw from, with their applicants.</p></div>' : '') + partCalc;
    else body = dashboardHtml;
    return head + drTabs(page, waiting.length) + statusHtml + '<div class="dr-page" data-dr-page="' + page + '">' + body + '</div>';
  }
  var DR_PAGES = [['overview', 'Overview'], ['deals', 'Deals'], ['timeline', 'Timeline'], ['money', 'Money'], ['activity', 'Activity'], ['tools', 'Tools']];
  /* Older Deal Room links (from the retired Command Center app) land on the
     page that now holds that content. */
  function drPage(p) {
    p = String(p || '');
    var alias = { applications: 'deals', shortlist: 'deals', agreements: 'deals', 'agreed-work': 'deals', pipeline: 'deals', earnings: 'money', invoices: 'money', rights: 'money', calculator: 'tools' };
    if (alias[p]) return alias[p];
    return DR_PAGES.some(function (x) { return x[0] === p; }) ? p : 'overview';
  }
  function drTabs(page, waitingCount) {
    return '<nav class="dr-tabs" aria-label="Deal Room pages"><ul>' + DR_PAGES.map(function (x) {
      var href = x[0] === 'overview' ? '#/deal-room' : '#/deal-room/' + x[0];
      var badge = x[0] === 'deals' && waitingCount ? ' <span class="dr-tab-count">' + waitingCount + '<span class="sr-only"> waiting on you</span></span>' : '';
      return '<li><a href="' + href + '"' + (x[0] === page ? ' aria-current="page"' : '') + '>' + x[1] + badge + '</a></li>';
    }).join('') + '</ul></nav>';
  }
  function bindDealRoom(root) {
    try { if (window.CHDashboard && typeof window.CHDashboard.bind === 'function') window.CHDashboard.bind(root); } catch (e) {}
    $all('[data-dr-sample]', root).forEach(function (b) { b.addEventListener('click', function () { try { if (window.CCDeals && window.CCDeals.openSample) window.CCDeals.openSample(ccRole()); } catch (e) {} }); });
    $all('[data-dr-approve]', root).forEach(function (b) { b.addEventListener('click', function () { var id = b.getAttribute('data-dr-approve'); workhubState.decisions[id] = 'approved'; writeUser('dealroom.v1', workhubState); var a = (window.APPLICATIONS || []).filter(function (x) { return x.id === id; })[0]; drStatus = 'Approved — ' + (a ? a.brief + ' — ' + a.creator : 'decision recorded') + '.'; route(true); }); });
    $all('[data-dr-decline]', root).forEach(function (b) { b.addEventListener('click', function () { var id = b.getAttribute('data-dr-decline'); workhubState.decisions[id] = 'declined'; writeUser('dealroom.v1', workhubState); var a = (window.APPLICATIONS || []).filter(function (x) { return x.id === id; })[0]; drStatus = 'Declined — ' + (a ? a.brief + ' — ' + a.creator : 'decision recorded') + '.'; route(true); }); });
    /* Market rows: Approve opens the Digital Handshake acceptance for the
       version waiting on this side (the same confirm form as the deal
       detail); Decline / Withdraw closes the real application. */
    $all('[data-dr-approve-deal]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        try { if (window.CCDeals && typeof window.CCDeals.act === 'function') window.CCDeals.act('deal-accept', { dataset: { id: b.getAttribute('data-dr-approve-deal') } }, ccRole()); } catch (e) {}
      });
    });
    $all('[data-dr-decline-market]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var appId = b.getAttribute('data-dr-decline-market');
        var isBiz = getRole() === 'brand';
        if (!window.confirm(isBiz ? 'Decline this application? The creator will no longer see it as open.' : 'Withdraw this application? The business will no longer see it.')) return;
        try {
          if (window.Market) {
            if (isBiz && typeof window.Market.decline === 'function') window.Market.decline(appId);
            else if (!isBiz && typeof window.Market.withdraw === 'function') window.Market.withdraw(appId);
          }
        } catch (e) {}
        workhubState.decisions['mkt-' + appId] = isBiz ? 'declined' : 'withdrawn';
        writeUser('dealroom.v1', workhubState);
        drStatus = isBiz ? 'Application declined.' : 'Application withdrawn.';
        route(true);
      });
    });
    /* Calculator draft offer: Send opens the offer form with the draft's
       terms filled in; Discard drops the draft (per-account). */
    $all('[data-dr-send-draft]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var d = null;
        try { d = readUser('calc-draft.v1', null); } catch (e) {}
        if (!d) return;
        try { if (window.CCDeals && typeof window.CCDeals.newDealForm === 'function') window.CCDeals.newDealForm(ccRole(), { terms: calcDraftTerms(d) }); } catch (e) {}
      });
    });
    $all('[data-dr-discard-draft]', root).forEach(function (b) {
      b.addEventListener('click', function () { writeUser('calc-draft.v1', null); drStatus = 'Draft offer discarded.'; route(true); });
    });
    bindCalculator(root);
  }

  /* ---------------- Post a Deal (brief form) ----------------
     Fallback when the hiring desk is not loaded. Posting is gated by the
     Founding Cohort hire cap in js/plans.js. */
  function renderPostBrief() {
    var posted = billingState();
    var line = 'Founding Cohort — your first 5 hires are free.';
    var block = null;
    try {
      if (window.Plans && typeof window.Plans.nextBriefLine === 'function') line = window.Plans.nextBriefLine();
      if (window.Plans && typeof window.Plans.postBriefBlockReason === 'function') block = window.Plans.postBriefBlockReason();
    } catch (e) {}
    if (!line) line = 'Founding Cohort — your first 5 hires are free.';
    return '<div class="view-head"><h1>Post a Deal</h1>' +
      '<p class="lede">Post a brief, review who applied, compare two or three creators side by side and send an offer, without leaving this page. You pay creators directly; Creator Hub records what was agreed and what was reported paid.</p></div>' +
      '<div class="card"><p><strong>' + esc(line) + '</strong> <span class="muted">No payments are wired up in the prototype — this saves the brief in this browser.</span></p>' +
      (block ? '<p><a class="btn ghost" href="#/plans">See Plans</a></p><p class="small">' + esc(block) + '</p>' : '') +
      '<form id="briefForm" novalidate><div class="field" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px"><label for="bfTitle" style="font-weight:600">Brief title</label><input type="text" id="bfTitle" required maxlength="120" placeholder="e.g. Shelf reset in a real entryway"></div>' +
      '<div class="field" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px"><label for="bfBrand" style="font-weight:600">Brand</label><input type="text" id="bfBrand" required maxlength="120" placeholder="Your brand name"></div>' +
      '<div class="field" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px"><label for="bfBudget" style="font-weight:600">Budget per brief ($)</label><input type="number" id="bfBudget" min="0" step="10" value="400"></div>' +
      '<div class="field" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px"><label for="bfDeadline" style="font-weight:600">Deliver by</label><input type="text" id="bfDeadline" maxlength="20" value="Dec 24"></div>' +
      '<p class="small" id="briefMsg" role="status"></p><button class="btn" type="submit">Post brief</button></form></div>';
  }
  function bindPostBrief(root) {
    var form = $('#briefForm', root);
    if (!form) return;
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var title = ($('#bfTitle', root) || {}).value || '';
      var brand = ($('#bfBrand', root) || {}).value || '';
      if (!title.trim() || !brand.trim()) { var m = $('#briefMsg', root); if (m) m.textContent = 'A title and a brand name are required.'; return; }
      try {
        if (window.Plans && typeof window.Plans.canPostBrief === 'function' && !window.Plans.canPostBrief()) {
          var mm = $('#briefMsg', root);
          if (mm) mm.textContent = window.Plans.postBriefBlockReason() || 'The Founding Cohort hire cap has been reached — see Plans.';
          return;
        }
      } catch (e) {}
      var brief = { id: 'brief-user-' + Date.now(), brand: brand.trim(), slug: brand.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), title: title.trim(), niche: 'general', budget: Number(($('#bfBudget', root) || {}).value) || 0, videos: 2, usage: 90, deadline: (($('#bfDeadline', root) || {}).value || 'Dec 24'), deliverables: '2 vertical videos, 15–45s, captions burned in, 1 revision', status: 'live' };
      window.CAMPAIGNS.unshift(brief);
      extraBriefs.unshift(brief);
      writeUser('briefs-extra.v1', extraBriefs);
      var posted = billingState();
      posted.briefsPosted = Number(posted.briefsPosted || 0) + 1;
      saveBilling(posted);
      renderChrome();
      location.hash = '#/campaigns/' + brief.id;
    });
  }

  /* ---------------- profiles / company / join (delegate, then fall back) ---------------- */
  function renderProfileFallback() {
    var idn = getIdentity();
    var mine = readUser('profile.v1', {});
    var own = mine[getRole() === 'brand' ? 'business' : 'creator'] || {};
    return '<div class="view-head"><h1>' + esc(idn.signedIn ? idn.name : 'Your profile') + '</h1>' +
      '<p class="lede">' + esc(own.headline || (getRole() === 'brand' ? 'Your brand page — what creators see before they apply.' : 'Your creator page — work, rates and turnaround, in one place.')) + '</p></div>' +
      '<div class="card"><div class="kv"><span>Name</span><b>' + esc(idn.signedIn ? idn.name : 'Not signed in yet') + '</b></div>' +
      '<div class="kv"><span>Role</span><b>' + (getRole() === 'brand' ? 'Business' : 'Creator') + '</b></div>' +
      '<div class="kv"><span>Completed collaborations</span><b>' + (window.DONE || []).length + ' finished Digital Handshakes</b></div>' +
      '<p style="margin-top:16px"><a class="btn" href="#/join">Edit your profile</a></p>' +
      '<p class="small muted">No verified badge, no reliability score: completed collaborations count only finished Digital Handshakes, and view counts are labelled self-reported.</p></div>' +
      '<section class="card mobile-menu"><h2>Menu</h2><nav class="mobile-menu-nav" aria-label="More destinations"><a href="#/brief">Post a Deal</a><a href="#/creators">Find Creators</a><a href="#/notifications">Notifications</a><a href="#/plans">Plans</a><a href="#/settings">Settings</a><a href="admin.html">Admin</a></nav></section>';
  }
  function renderCreatorFallback(id) {
    var c = (window.CREATORS || []).find(function (x) { return x.id === id; });
    if (!c) return '<div class="view-head"><h1>Creator not found</h1><p class="lede"><a href="#/creators">Back to all creators</a>.</p></div>';
    var extra = (typeof CREATOR_EXTRA !== 'undefined' && CREATOR_EXTRA[c.id]) ? CREATOR_EXTRA[c.id] : {};
    return '<div class="view-head"><h1>' + esc(c.full || c.name) + '</h1><p class="lede">' + esc(extra.headline || c.bio || '') + '</p></div>' +
      '<div class="card"><div class="kv"><span>Rate</span><b>' + money(c.rate) + ' / video</b></div>' +
      '<div class="kv"><span>Turnaround</span><b>' + esc(c.turn || '') + '</b></div>' +
      '<div class="kv"><span>Median views</span><b>' + esc(c.views || '') + ' (self-reported)</b></div>' +
      '<div class="kv"><span>Niches</span><b>' + esc((c.niches || []).join(', ')) + '</b></div>' +
      '<p style="margin-top:16px"><a class="btn" href="#/messaging">Message</a> <a class="btn ghost" href="#/campaigns">See live briefs</a></p></div>' +
      '<section class="section"><div class="section-head"><h2>Past work</h2></div><div class="card"><ul class="list">' +
      (c.clips || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div></section>';
  }
  function renderCompanyFallback(slug) {
    var brands = (typeof pfBrands === 'function') ? pfBrands() : {};
    var b = brands[slug];
    if (!b) return '<div class="view-head"><h1>Brand not found</h1><p class="lede"><a href="#/campaigns">Back to live briefs</a>.</p></div>';
    return '<div class="view-head"><h1>' + esc(b.name) + '</h1><p class="lede">' + esc(b.tagline || b.about || '') + '</p></div>' +
      '<div class="card"><div class="kv"><span>Industry</span><b>' + esc(b.industry || '') + '</b></div>' +
      '<div class="kv"><span>Location</span><b>' + esc(b.loc || '') + '</b></div>' +
      '<div class="kv"><span>Size</span><b>' + esc(b.size || '') + '</b></div>' +
      '<p style="margin-top:16px"><a class="btn" href="#/campaigns">See their live briefs</a></p></div>';
  }
  function renderJoinFallback() {
    return '<div class="view-head"><h1>Create or edit your profile</h1>' +
      '<p class="lede">Four steps, live preview — in the full build this lives in the profiles module. Here is the working form that saves to this browser.</p></div>' +
      '<div class="card"><form id="joinForm" novalidate>' +
      '<div class="field" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px"><label for="jfName" style="font-weight:600">Your name</label><input type="text" id="jfName" required maxlength="80"></div>' +
      '<div class="field" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px"><label for="jfHeadline" style="font-weight:600">Headline</label><input type="text" id="jfHeadline" maxlength="140" placeholder="What you make, and for whom"></div>' +
      '<p class="small" id="joinMsg" role="status"></p><button class="btn" type="submit">Save profile</button></form></div>';
  }
  function bindJoinFallback(root) {
    var form = $('#joinForm', root);
    if (!form) return;
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = ($('#jfName', root) || {}).value || '';
      if (!name.trim()) return;
      var store = readUser('profile.v1', {});
      var key = getRole() === 'brand' ? 'business' : 'creator';
      store[key] = Object.assign({}, store[key] || {}, { name: name.trim(), headline: (($('#jfHeadline', root) || {}).value || '').trim() });
      writeUser('profile.v1', store);
      window.CH_IDENTITY = getIdentity();
      renderChrome();
      var m = $('#joinMsg', root); if (m) m.textContent = 'Saved in this browser. Your name now shows in the sidebar, the composer and workspace headers.';
    });
  }

  /* ---------------- Settings — the ONLY place the role switches ----------------
     Account (signed-in name and email from the session), role (the Creator /
     Business view switch — it changes which layout is previewed in this
     browser and is persisted per account; it never changes the role stored
     on the account at signup), and sign-out. No toggle exists anywhere
     else: not the sidebar, not the board header. */
  function renderSettings() {
    var idn = getIdentity();
    var email = '';
    try {
      if (typeof pfIdentity === 'function') { var pi = pfIdentity(); if (pi && pi.email) email = pi.email; }
      if (!email && window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.user.email) email = window.CH_AUTH.user.email;
    } catch (e) {}
    var role = getRole();
    var canSignOut = !!(window.CH_AUTH && typeof window.CH_AUTH.signOut === 'function');
    /* Current Phase 1 plan. Shared seats are a Phase 2 workspace feature,
       shown as coming later — nothing is for sale. */
    var planHtml = '';
    try {
      if (window.Plans && typeof window.Plans.getPlan === 'function') {
        var pp = window.Plans.getPlan();
        planHtml = '<section class="section" aria-labelledby="setPlan"><div class="section-head"><h2 id="setPlan">Plan</h2></div>' +
          '<div class="card"><div class="kv"><span>Current plan</span><b>' + esc(pp.plan.name) + ', ' + esc(pp.plan.price) + '</b></div>' +
          (pp.role === 'business'
            ? '<div class="kv"><span>Free hires used</span><b>' + pp.hires + ' of ' + (pp.foundingHireCap || 5) + '</b></div>' +
              '<div class="kv"><span>Free hires remaining</span><b>' + (pp.foundingHiresRemaining == null ? '—' : pp.foundingHiresRemaining) + '</b></div>' +
              '<div class="kv"><span>Active briefs</span><b>' + pp.activeBriefs + '</b></div>'
            : '<div class="kv"><span>Applications today</span><b>' + pp.applicationsToday + '</b></div>') +
          '<p style="margin:12px 0 0"><a href="#/plans">Plans</a></p></div></section>';
      }
    } catch (e) {}
    var seatsHtml = '';
    try {
      if (window.Plans && typeof window.Plans.getPlan === 'function') {
        var sp = window.Plans.getPlan();
        if (sp.role === 'business') {
          if (window.Plans.canSharedSeats()) {
            seatsHtml = '<section class="section" aria-labelledby="setSeats"><div class="section-head"><h2 id="setSeats">Shared seats</h2><p>People on your team who can hire with you.</p></div>' +
              '<div class="card">' +
              (sp.seats.length ? '<ul class="list">' + sp.seats.map(function (s) {
                return '<li><span style="flex:1"><b>' + esc(s.name) + '</b><br><span class="small muted">' + esc(s.email) + '</span></span><button class="btn small ghost" type="button" data-seat-remove="' + esc(s.id) + '">Remove</button></li>';
              }).join('') + '</ul>' : '<p class="small muted">No seats yet. Add someone from your team below.</p>') +
              '<div class="field" style="display:flex;flex-direction:column;gap:4px;margin:16px 0"><label for="seatName" style="font-weight:600">Name</label><input type="text" id="seatName" maxlength="80" autocomplete="off"></div>' +
              '<div class="field" style="display:flex;flex-direction:column;gap:4px;margin-bottom:16px"><label for="seatEmail" style="font-weight:600">Work email</label><input type="email" id="seatEmail" maxlength="120" autocomplete="off"></div>' +
              '<p class="small" id="seatMsg" role="status"></p><button class="btn" type="button" id="seatAdd">Add seat</button></div></section>';
          } else {
            seatsHtml = '<section class="section" aria-labelledby="setSeats"><div class="section-head"><h2 id="setSeats">Shared seats</h2><p>Coming later (month 4+).</p></div>' +
              '<div class="card"><p style="margin:0">Shared hiring seats are part of the Business &amp; Agency workspace, coming later (month 4+). Nothing is for sale in Phase 1. <a href="#/plans">See Plans</a></p></div></section>';
          }
        }
      }
    } catch (e) {}
    return '<div class="view-head"><h1>Settings</h1>' +
      '<p class="lede">Your account, and which side of Creator Hub you are looking at.</p></div>' +
      '<div class="settings-layout">' +
      '<section aria-labelledby="setAccount"><div class="section-head"><h2 id="setAccount">Account</h2></div>' +
      '<div class="card"><div class="kv"><span>Signed in as</span><b>' + esc(idn.signedIn ? idn.name : 'Not signed in') + '</b></div>' +
      (email ? '<div class="kv"><span>Email</span><b>' + esc(email) + '</b></div>' : '') +
      (idn.company ? '<div class="kv"><span>Company</span><b>' + esc(idn.company) + '</b></div>' : '') +
      '<p class="small muted" style="margin:12px 0 0">Your Deal Room, applications, messages and settings are private to this account. Another account on this device sees none of them.</p></div></section>' +
      '<section class="section" aria-labelledby="setRole"><div class="section-head"><h2 id="setRole">Role</h2><p>Currently viewing as <b>' + (role === 'brand' ? 'Business' : 'Creator') + '</b>.</p></div>' +
      '<div class="card"><div class="settings-role" role="group" aria-label="Switch role">' +
      '<button class="btn" type="button" data-set-role="creator" aria-pressed="' + (role === 'creator') + '">Creator</button>' +
      '<button class="btn" type="button" data-set-role="brand" aria-pressed="' + (role === 'brand') + '">Business</button></div>' +
      '<p class="small muted" style="margin:12px 0 0">Switching changes which layout you preview in this browser. It does not change the role chosen for your account at signup, and it never unlocks anything.</p></div></section>' + planHtml + '</div>' + seatsHtml +
      '<section class="section" aria-labelledby="setSignout"><div class="section-head"><h2 id="setSignout">Sign out</h2></div>' +
      '<div class="card"><p style="margin:0 0 16px">Signing out locks the app until you sign in again.</p>' +
      (canSignOut ? '<button class="btn ghost" type="button" id="settingsSignOut">Sign out</button>' : '<p class="small muted" style="margin:0">Sign-out is unavailable until the session is confirmed.</p>') + '</div></section>';
  }
  function bindSettings(root) {
    $all('[data-set-role]', root).forEach(function (b) {
      b.addEventListener('click', function () { setRole(b.getAttribute('data-set-role')); });
    });
    var so = $('#settingsSignOut', root);
    if (so) so.addEventListener('click', function () {
      so.disabled = true;
      try { if (window.CH_AUTH && typeof window.CH_AUTH.signOut === 'function') window.CH_AUTH.signOut(); } catch (e) { so.disabled = false; }
    });
    var add = $('#seatAdd', root);
    if (add) add.addEventListener('click', function () {
      var name = ($('#seatName', root) || {}).value || '';
      var email = ($('#seatEmail', root) || {}).value || '';
      var msg = $('#seatMsg', root);
      if (!name.trim() || !email.trim() || email.indexOf('@') === -1) { if (msg) msg.textContent = 'Add a name and a work email for the seat.'; return; }
      try { window.Plans.addSeat(name.trim(), email.trim()); } catch (e) {}
      route(true);
    });
    $all('[data-seat-remove]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        if (!window.confirm('Remove this seat? They will lose access to this account.')) return;
        try { window.Plans.removeSeat(b.getAttribute('data-seat-remove')); } catch (e) {}
        route(true);
      });
    });
  }

  /* ---------------- admin route (separate surface — link out, do not fold in tracking) ---------------- */
  function renderAdmin() {
    return '<div class="view-head"><h1>Admin console</h1>' +
      '<p class="lede">The platform operator\u2019s surface: users, briefs, reports and platform settings. It is separate from the Deal Room, which only tracks active work and approvals.</p></div>' +
      '<div class="card"><p>The admin console lives at <a href="admin.html">admin.html</a> and is built as its own surface.</p>' +
      '<p><a class="btn" href="admin.html">Open the admin console</a> <a class="btn ghost" href="#/deal-room">Open the Deal Room instead</a></p>' +
      '<p class="small muted" style="margin:0">Admin is for operating the platform. Hiring and tracking live in the Deal Room.</p></div>';
  }

  /* ---------------- profiles mount helper ----------------
     profiles.js renders into #pfRoot (profile / creator / company) or
     #joinRoot (join). If the module is absent or renders nothing, the
     shell falls back to its own renderer so the route never goes blank. */
  function mountProfiles(target, mountId, fallbackHtml, fallbackBinder) {
    try {
      if (typeof pfOnRoute === 'function') {
        pfOnRoute(target);
        var mount = document.getElementById(mountId);
        if (mount && mount.innerHTML.trim()) return true;
      }
    } catch (e) {}
    var view = $('#view');
    if (view) view.innerHTML = fallbackHtml;
    try { if (fallbackBinder) fallbackBinder(view); } catch (e) {}
    return false;
  }

  /* ---------------- right rail ---------------- */
  function renderRail() {
    var rail = $('#rail');
    if (!rail) return;
    try {
      var conns = window.CONNECTIONS || [];
      var pending = (window.INVITATIONS || []).filter(function (i) { return networkState.ignored.indexOf(i.id) === -1 && networkState.accepted.indexOf(i.id) === -1; });
      var threads = window.THREADS || [];
      var active = threads.find(function (t) { return t.id === state.threadId; }) || threads[0];
      rail.innerHTML =
        '<section class="card" aria-labelledby="railNetwork"><h2 id="railNetwork">Your network</h2>' +
        '<div class="stat-row"><span>Connections</span><b>' + conns.length + '</b></div>' +
        '<div class="stat-row"><span>Following</span><b>' + conns.filter(function (c) { return c.following; }).length + '</b></div>' +
        '<div class="stat-row"><span>Invitations waiting</span><b>' + pending.length + '</b></div>' +
        '<p style="margin:12px 0 0"><a href="#/network">See all connections</a></p></section>' +
        '<section class="card" aria-labelledby="railInvites"><h2 id="railInvites">Invitations (' + pending.length + ')</h2>' +
        (pending.length ? pending.map(function (i) {
          return '<div class="invite"><span class="avatar" aria-hidden="true">' + esc(initialsOf(i.name)) + '</span>' +
            '<span class="who"><b>' + esc(i.name) + ' wants to connect</b><span>' + esc(i.detail) + '</span><span>' + esc(i.mutual || '') + '</span></span>' +
            '<span class="actions"><button class="btn small" type="button" data-rail-accept="' + esc(i.id) + '">Accept</button><button class="btn small ghost" type="button" data-rail-ignore="' + esc(i.id) + '">Ignore</button></span></div>';
        }).join('') : '<p class="small muted">No invitations waiting.</p>') + '</section>' +
        (active ? '<section class="card" aria-labelledby="railMsg"><h2 id="railMsg">Messages</h2>' +
          '<a class="thread-row" href="#/messaging"><span class="avatar" aria-hidden="true">' + esc(initialsOf(active.name)) + '</span>' +
          '<span class="who"><b>' + esc(active.name) + '</b><span>' + esc(active.preview || '') + '</span></span></a>' +
          (active.locked ? '<p class="lock-note">Contact locked — contact details stay masked in this thread until the Digital Handshake is signed by both sides.</p>' : '') +
          '<p style="margin:8px 0 0"><a href="#/messaging">Open Messages</a></p></section>' : '') +
        '<section class="card" aria-labelledby="railNotif"><h2 id="railNotif">Manage notifications</h2>' +
        '<p class="small" style="margin:0 0 8px">' + (window.NOTIFICATIONS || []).filter(function (n) { return !n.read; }).length + ' unread notifications.</p>' +
        [['applications', 'New applications'], ['handshakes', 'Handshake signatures'], ['briefs', 'Brief deadlines']].map(function (pair) {
          return '<label class="notif-pref"><span>' + pair[1] + '</span><input type="checkbox" data-rail-pref="' + pair[0] + '"' + (notifPrefs[pair[0]] ? ' checked' : '') + '></label>';
        }).join('') +
        '<p style="margin:8px 0 0"><a href="#/notifications">All notifications</a></p></section>' +
        '<section class="card" aria-labelledby="railBriefs"><h2 id="railBriefs">Open briefs, <span data-open-briefs>' + openBriefCount() + '</span> live</h2>' +
        '<p class="small" style="margin:0 0 8px">' + openBriefCount() + ' paid briefs are live right now, with budget, deliverables, deadline and paid usage up front.</p>' +
        '<p style="margin:0"><a href="#/campaigns">Browse the board</a></p></section>';
      $all('[data-rail-accept]', rail).forEach(function (b) { b.addEventListener('click', function () { networkState.accepted.push(b.getAttribute('data-rail-accept')); writeUser('network.v1', networkState); renderChrome(); renderRail(); }); });
      $all('[data-rail-ignore]', rail).forEach(function (b) { b.addEventListener('click', function () { networkState.ignored.push(b.getAttribute('data-rail-ignore')); writeUser('network.v1', networkState); renderChrome(); renderRail(); }); });
      $all('[data-rail-pref]', rail).forEach(function (c) { c.addEventListener('change', function () { notifPrefs[c.getAttribute('data-rail-pref')] = c.checked; writeUser('notif-prefs.v1', notifPrefs); }); });
    } catch (e) { /* rail must never break the page */ }
  }

  /* ---------------- router ---------------- */
  function parseHash() {
    var h = (location.hash || '#/feed').replace(/^#\/?/, '');
    /* A query string after the route (board filters, hiring-desk tab) is
       state, not part of the route: strip it before splitting, keep it
       for the route that owns it. */
    var qi = h.indexOf('?');
    var query = qi === -1 ? '' : h.slice(qi + 1);
    if (qi !== -1) h = h.slice(0, qi);
    var parts = h.split('/');
    return { route: parts[0] || 'feed', param: parts[1] || '', rest: parts.slice(2).join('/'), query: query };
  }
  function route(keepScroll) {
    var parsed = parseHash();
    /* Never let an autofilled login email sit in the search box: clear it
       on every navigation, before anything reads the box as a query. */
    sanitizeGlobalSearch();
    /* Reload this account's state on every navigation: cheap, and it means
       a sign-in, sign-out or account switch can never show stale data
       from the previous account — even if the switch happened in another tab. */
    loadUserState();
    /* Backward-compatibility aliases: the tracker used to live at
       #/workspace (and briefly #/workhub). Both now go to #/deal-room. */
    if (parsed.route === 'workspace' || parsed.route === 'workhub') {
      if (location.hash !== '#/deal-room') location.hash = '#/deal-room';
      return;
    }
    var view = $('#view');
    if (!view) return;
    window.currentPage = parsed.route;
    var html = '', binder = null, profileMount = null;
    try {
      state.route = parsed.route;
      state.param = parsed.param;
      if (parsed.route === '' || parsed.route === 'feed') { state.route = 'feed'; html = renderFeed(); binder = bindFeed; }
      else if (parsed.route === 'campaigns' && parsed.param) {
        /* One brief, rendered by Find Deals into #fdRoot (its own brief
           view, with the real apply form). No second detail renderer. */
        state.route = 'campaignDetail';
        var mc = (window.Market && typeof window.Market.brief === 'function') ? window.Market.brief(parsed.param) : null;
        var preset = mc ? { budget: ((mc.budgetMinCents + mc.budgetMaxCents) / 2 / 100), videos: mc.count } : null;
        html = '<div id="fdRoot"></div>' +
          '<section class="section"><div class="section-head"><h2>Rate calculator</h2><p>Check the numbers before you apply.</p></div>' + calculatorCard(preset) + '</section>';
        binder = function (view) { bindBoard(view, parsed.param, parsed.query); };
      }
      else if (parsed.route === 'campaigns') {
        /* The board is Find Deals, mounted into #fdRoot (see bindBoard).
           The shell only supplies the page head and the calculator. */
        state.route = 'campaigns';
        html = '<div class="view-head"><h1>Find Deals</h1>' +
          '<p class="lede">Paid briefs from brands, with the budget, deliverables, deadline and paid usage up front. Apply in a minute; nothing is agreed until you both accept the same terms.</p></div>' +
          '<div id="fdRoot"></div>' +
          '<section class="section"><div class="section-head"><h2>Rate calculator</h2><p>Base rate + usage window + exclusivity + extras. Send the result straight into an offer.</p></div>' + calculatorCard() + '</section>';
        binder = function (view) { bindBoard(view, '', parsed.query); };
      }
      else if (parsed.route === 'brief') {
        /* Post a Deal is the hiring desk: HD.render() paints its
           briefs/applicants/write tabs into #hdRoot. The shell's own
           brief form is the fallback when HD is not loaded. */
        state.route = 'brief';
        if (window.HD && typeof window.HD.render === 'function') {
          html = '<div class="view-head"><h1>Post a Deal</h1>' +
            '<p class="lede">Post a brief, review who applied, compare two or three creators side by side and send an offer, without leaving this page. You pay creators directly; Creator Hub records what was agreed and what was reported paid.</p></div>' +
            '<div id="hdRoot"></div>';
          /* Hiring-desk tab in the URL: #/brief/write is the write tab,
             #/brief is the briefs tab — back/forward restores the tab. */
          binder = function () { try { if (parsed.param === 'write') window.HD.ui.tab = 'write'; else if (parsed.param === 'briefs' || parsed.param === '') window.HD.ui.tab = 'briefs'; window.HD.render(); } catch (e) {} };
        } else { html = renderPostBrief(); binder = bindPostBrief; }
      }
      else if (parsed.route === 'deal-room') {
        state.route = 'deal-room';
        /* Sub-routes: #/deal-room/agreements/<id> and
           #/deal-room/agreed-work/<id> land on that deal's detail (rendered
           from cc-deals.js); #/deal-room/invoice/<id> lands on the invoice;
           #/deal-room/job-posts/<id> lands on that job post's detail with
           its applicants, and #/deal-room/job-posts on the list.
           Anything else renders the tracker overview. */
        var drTab = parsed.param || '';
        var drParts = (parsed.rest || '').split('/').filter(Boolean);
        var drId = drParts[0] || '';
        if ((drTab === 'agreements' || drTab === 'agreed-work') && drId) {
          /* #/deal-room/agreements/<id>/<tab>: the deal workspace tab
             (overview, agreement, review, messages, timeline, finance,
             history, results); no tab = overview. */
          html = renderDealDetail(drId, drParts[1] || '');
          binder = bindDealDetail;
        } else if (drTab === 'invoice' && drId) {
          html = renderDealInvoice(drId);
          binder = bindDealDetail;
        } else if (drTab === 'job-posts' && drId) {
          html = renderJobPostDetail(drId);
          binder = bindJobPostDetail;
        } else if (drTab === 'job-posts') {
          html = renderJobPostsList();
          binder = bindJobPostDetail;
        } else {
          html = renderDealRoom(drTab);
          binder = bindDealRoom;
        }
      }
      else if (parsed.route === 'profile') {
        state.route = 'profile';
        html = '<div id="pfRoot"></div>';
        profileMount = { target: 'profile', mountId: 'pfRoot', fallback: renderProfileFallback(), binder: null };
      }
      else if (parsed.route === 'in') { state.route = 'creator'; html = '<div id="pfRoot"></div>'; profileMount = { target: 'profile', mountId: 'pfRoot', fallback: renderCreatorFallback(parsed.param), binder: null }; }
      else if (parsed.route === 'company') { state.route = 'company'; html = '<div id="pfRoot"></div>'; profileMount = { target: 'profile', mountId: 'pfRoot', fallback: renderCompanyFallback(parsed.param), binder: null }; }
      else if (parsed.route === 'join') {
        state.route = 'join';
        html = '<div id="joinRoot"></div>';
        profileMount = { target: 'join', mountId: 'joinRoot', fallback: renderJoinFallback(), binder: bindJoinFallback };
      }
      else if (parsed.route === 'network') { state.route = 'network'; html = renderNetwork(); binder = bindNetwork; }
      else if (parsed.route === 'messaging') {
        state.route = 'messaging';
        /* A thread id left in sessionStorage by the Deal Room bridge (for a
           caller that ran before the shell's thread API existed) opens here. */
        try {
          var pending = sessionStorage.getItem('creatorhub.dealThread.pending');
          if (pending) {
            sessionStorage.removeItem('creatorhub.dealThread.pending');
            var pt = (window.THREADS || []).find(function (x) { return x.id === pending; });
            if (pt) { state.threadId = pending; pt.unread = 0; writeUser('threads.v1', window.THREADS); }
          }
        } catch (e) {}
        html = renderMessaging(); binder = bindMessaging;
      }
      else if (parsed.route === 'notifications') { state.route = 'notifications'; html = renderNotifications(); binder = bindNotifications; }
      else if (parsed.route === 'creators') { state.route = 'creators'; html = renderCreators(); binder = bindCreators; }
      else if (parsed.route === 'plans') { state.route = 'plans'; html = renderPlans(); binder = bindPlans; }
      else if (parsed.route === 'settings') { state.route = 'settings'; html = renderSettings(); binder = bindSettings; }
      else if (parsed.route === 'admin') { state.route = 'admin'; html = renderAdmin(); }
      else { state.route = 'feed'; html = renderFeed(); binder = bindFeed; }
    } catch (e) {
      html = '<div class="view-head"><h1>Something went wrong loading this page</h1><p class="lede">The rest of Creator Hub still works — <a href="#/feed">back to Home</a>.</p></div>';
      profileMount = null;
    }
    view.innerHTML = html;
    try { if (binder) binder(view); } catch (e) { /* a binder failure must not blank the page */ }
    if (profileMount) mountProfiles(profileMount.target, profileMount.mountId, profileMount.fallback, profileMount.binder);
    if (state.route === 'feed') { try { if (typeof pfOnRoute === 'function') pfOnRoute('feed'); } catch (e) {} }
    try { renderToday(); } catch (e) {}
    renderRail();
    renderChrome();
    var hint = $('#searchHint');
    if (hint && !state.search) hint.textContent = 'Search ' + currentSurfaceLabel() + '.';
    if (!keepScroll) window.scrollTo(0, 0);
  }
  window.CH_route = route;

  /* ---------------- init ---------------- */
  function initAuth() {
    try {
      if (window.CH_AUTH && window.CH_AUTH.configured && window.CH_AUTH.client) {
        window.CH_AUTH.client.auth.getSession().then(function (res) {
          var user = res && res.data && res.data.session && res.data.session.user;
          if (user) {
            var md = user.user_metadata || {};
            var name = md.name || md.full_name || '';
            if (name && !/demo/i.test(name)) {
              writeJSON('creatorhub.session-user.v1', { id: user.id || '', name: name, email: user.email || '', role: window.CH_AUTH.appRole ? window.CH_AUTH.appRole(user) : null });
              loadUserState();
              window.CH_IDENTITY = getIdentity();
              renderChrome();
              route(true);
            }
          }
        }).catch(function () {});
      }
    } catch (e) {}
  }
  function init() {
    var search = $('#globalSearch');
    if (search) {
      /* Clear any autofilled email before the first render reads the box. */
      sanitizeGlobalSearch();
      search.addEventListener('input', function () { applySearch(search.value); });
      search.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); applySearch(search.value); } });
      /* The search form must never navigate away or submit: Enter searches
         in place (see the keydown handler above). */
      var searchForm = search.closest('form');
      if (searchForm) searchForm.addEventListener('submit', function (ev) { ev.preventDefault(); applySearch(search.value); });
    }
    loadUserState();
    /* The market's professional creators belong to the directory from the
       start, so direct profile links (#/in/leo, #/in/rhea) work without
       visiting Find Creators first. extendCreators is idempotent. */
    try { if (window.Market && typeof window.Market.extendCreators === 'function') window.Market.extendCreators(window.CREATORS || []); } catch (e) {}
    window.addEventListener('hashchange', function () { route(); });
    document.addEventListener('ch-auth-ready', function () { sanitizeGlobalSearch(); loadUserState(); window.CH_IDENTITY = getIdentity(); renderChrome(); route(true); });
    window.addEventListener('storage', function (e) { if (e && e.key && e.key.indexOf('creatorhub.u.') === 0) { loadUserState(); renderChrome(); route(true); } });
    initAuth();
    route();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
