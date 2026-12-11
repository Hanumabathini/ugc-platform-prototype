/* CreatorsHire marketplace store: briefs (campaigns), applications and direct conversations.

   It lives inside the Deal Room's shared record (CCStore.state.market), so Find Deals,
   Post a Deal, Find Creators, Messages, Notifications and Deal Room all read one store,
   saved under one localStorage key.

   In-browser only until the Supabase backend exists. "Demo Creator" and "Demo Brand" are the
   two local workspaces on this device; nobody on another device can see these records yet.

   Shapes mirror the server schema (briefs + versions, applications unique per brief and
   creator, agreement versions with per-party acceptance, per-party contact consent).

   Money is integer cents.

   Pay terms are STRUCTURED, not parsed from free text: every brief carries payDueDays
   (number of days after approval; 0 = paid on approval) and payTerms (the display label
   derived from it). Old stored briefs that only have a label are migrated on load.
   Applicant totals are askCents x brief count plus a structured usageFeeCents only;
   no "+$..." text is ever parsed into money.

   Privacy is per account: brief listings are public board data, but applications,
   shortlists and direct messages are scoped to the signed-in user's Supabase id.
   Private slices live under one localStorage key per user
   (creatorhub.market.<uid>.private); the shared store holds only public briefs
   and labelled sample applicants. A business sees only applicants to its own
   briefs; a creator sees only their own applications and shortlists they are on. */

(function (root) {

  "use strict";

  var S = root.CCStore;

  if (!S) return;

  var NICHES = ["Skincare & beauty", "Home & lifestyle", "Tech & gadgets", "Food & drink", "Fitness & wellness",
    "Fashion & style", "Personal finance", "Travel", "Parenting & family", "Gaming"];

  /* Budget bands. The $900 band exists so the filter reaches creators charging up to
     $1,100 per video (the old top band stopped at $300 in Find Creators). */
  var BANDS = [
    { id: "u300", label: "Under $300 per video", min: 0, max: 29999 },
    { id: "300", label: "$300 – $599 per video", min: 30000, max: 59999 },
    { id: "600", label: "$600 – $899 per video", min: 60000, max: 89999 },
    { id: "900", label: "$900 – $1,199 per video", min: 90000, max: 119999 },
    { id: "1200", label: "$1,200+ per video", min: 120000, max: Infinity }
  ];

  /* Structured pay terms: the single source of truth for when a brief pays.
     days = 0 means paid on approval. The label is derived, never parsed. */
  var PAY_TERMS = [
    { days: 0, label: "Paid on approval" },
    { days: 7, label: "7 days after approval" },
    { days: 15, label: "15 days after approval" },
    { days: 30, label: "30 days after approval" }
  ];

  function payTermsFor(days) {
    var d = parseInt(days, 10);
    if (isNaN(d)) d = 7;
    var t = PAY_TERMS.filter(function (x) { return x.days === d; })[0];
    return t ? t.label : (d === 0 ? "Paid on approval" : d + " days after approval");
  }

  /* Label -> days. Used only to migrate briefs stored before payDueDays existed;
     new briefs always store the number directly. */
  function payDueDaysFor(label) {
    var t = PAY_TERMS.filter(function (x) { return x.label === String(label || ""); })[0];
    if (t) return t.days;
    var n = parseInt(String(label || "").replace(/[^0-9]/g, ""), 10);
    return isNaN(n) ? 7 : n;
  }

  /* ---------- shared copy helpers ---------- */

  /* Pluralisation used by every module: plural(1, "video") -> "video",
     plural(3, "video") -> "videos"; countLabel(1, "applicant") -> "1 applicant". */
  function plural(n, one, many) {
    return n === 1 ? one : (many || one + "s");
  }

  function countLabel(n, one, many) {
    return n + " " + plural(n, one, many);
  }

  /* Muse fixes: the deliverables line for a brief. Many briefs already start their deliverables text
     with the count ("2 videos, 30s"), so prefixing countLabel gave "2 videos, 2 videos, 30s". */
  function deliverablesText(count, text) {
    var label = countLabel(count, "video"), t = String(text == null ? "" : text).trim();
    if (!t) return label;
    var m = /^(\d+)\s+(?:[a-z0-9&-]+\s+){0,3}videos?\b/i.exec(t);
    if (m && Number(m[1]) === Number(count)) return t;
    return label + ", " + t;
  }

  /* Real relative date computed from a created timestamp, never a hardcoded
     "40d": "Today", "Yesterday", "3 days ago", or the calendar date. */
  function relativeDate(iso) {
    if (!iso) return "";
    var today = S.today ? S.today() : new Date().toISOString().slice(0, 10);
    var diff = Math.round((Date.parse(today + "T12:00:00") - Date.parse(iso + "T12:00:00")) / 86400000);
    if (isNaN(diff) || diff < 0) return new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    if (diff < 30) return diff + " days ago";
    return new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  /* ---------- seed data (fictional, labelled as samples) ---------- */

  function seedBriefs() {

    var t = S.today();

    function b(id, brand, verified, niche, title, hook, min, max, count, deliverables, days, usageMonths, apps, extra) {
      /* createdOn is relative to the day the samples were first seeded, and the
         applicant count is a labelled sample figure (see applicantCount): the two
         stay consistent because both derive from the same seed. */
      var rec = Object.assign({
        id: id, brand: brand, verified: verified, niche: niche, title: title, hook: hook,
        budgetMinCents: min * 100, budgetMaxCents: max * 100, count: count, deliverables: deliverables,
        deadline: S.addDays(t, days), usageMonths: usageMonths, usagePaid: usageMonths > 0,
        channels: usageMonths > 0 ? "Meta, TikTok" : "", payDueDays: 7,
        format: "Vertical 9:16, edited, captions burned in", shots: "", banned: "", shipping: "",
        version: 1, createdOn: S.addDays(t, -((apps % 9) + 1)), status: "open", baseApplicants: apps, sample: true, businessLocal: false
      }, extra || {});
      if (rec.payDueDays == null) rec.payDueDays = payDueDaysFor(rec.payTerms);
      rec.payTerms = payTermsFor(rec.payDueDays);
      return rec;
    }

    return [

      /* professional budgets first: $600 – $1,200 per video */

      b("c7", "Lumen Atelier", true, "Fashion & style", "A week of getting dressed for real life", "The three pieces I reach for every single morning", 900,
1200, 3, "3 vertical videos, 45–60s, one hook variant each", 21, 12, 11, { payDueDays: 0, channels: "Meta, TikTok, website" }),

      b("c8", "Wayfarer Rail", true, "Travel", "Slow travel: one route, three towns, no rush", "I swapped the flight for the night train and never looked back",
 1000, 1200, 2, "2 videos, 60–90s, plus 10 stills", 30, 6, 8, { shipping: "Rail pass sent 10 days before travel" }),

      b("c9", "Calm Ledger", true, "Personal finance", "How our household actually plans the month", "We sit down for 20 minutes every Sunday. Here is the whole system.", 700, 950, 3, "3 talking-head videos, 60s, screen inserts", 18, 6, 13),

      b("c10", "Nightfall Studios", true, "Gaming", "First hour with friends: co-op launch night", "We said one round. It was four hours.", 800, 1100, 2, "2 videos, 30–60s, gameplay + face cam", 14, 3, 17),

      b("c11", "Verde Skin", true, "Skincare & beauty", "Sensitive skin, honest routine, 30 days", "My skin barrier was a mess in October. This is day 30.",
650, 900, 3, "3 videos: day 1, 7 and 30", 35, 12, 21),

      b("c12", "Hearth & Oak", true, "Home & lifestyle", "Making a rented flat feel like home", "No drilling, no deposit drama, one weekend", 600, 800, 3, "3 vertical videos, before/after same angle", 20, 6, 9, { shipping: "Ships in 3 days" }),

      b("c13", "Little Orbit", false, "Parenting & family", "The bedtime routine our whole family kept", "We tried six routines. This is the one that stuck.",
600, 750, 2, "2 videos, 45s, natural light at home", 24, 3, 6),

      b("c14", "Stride Lab", true, "Fitness & wellness", "Training for your first 10k with your crew", "Week one, we could barely run 2k together", 700, 1000,
4, "4 videos across a 4-week block", 40, 6, 12, { shipping: "Shoes ship this week" }),

      /* mid budgets: $300 – $600 per video */

      b("c15", "Kettle & Crumb", true, "Food & drink", "Sunday batch cooking for a busy week", "Two hours on Sunday, dinner sorted till Thursday", 350, 500, 3,
"3 overhead + face-cam videos, 60s", 16, 3, 19),

      b("c16", "Atlas Carry", true, "Travel", "Carry-on only for 10 days", "Everything I packed fits under the seat. Here it is.", 400, 550, 2, "2 videos, 45s, one packing flat-lay", 22, 3, 10, { shipping: "Bag ships in 2 days" }),

      b("c17", "Thread Theory", false, "Fashion & style", "Five outfits from one capsule wardrobe", "Twelve pieces, five days, zero repeats people notice", 300,
450, 3, "3 vertical try-on videos", 19, 0, 14),

      b("c18", "Pocket Plan", true, "Personal finance", "Our first shared budget as a couple", "We stopped arguing about money. This app helped.", 350, 500, 2,
"2 videos, screen + face", 15, 6, 7),

      b("c19", "Pixel Hearth", true, "Gaming", "Cosy games night setup tour", "The corner where our group plays every Friday", 300, 450, 2, "2 videos, 30s, setup + gameplay", 12, 3, 15),

      b("c20", "Bloom Baby Co", true, "Parenting & family", "Real mornings with a toddler", "7am chaos, but make it calm", 300, 400, 3, "3 videos, 30–45s", 26,
3, 8, { shipping: "Ships in 4 days" }),

      b("c21", "Peak Pantry", false, "Fitness & wellness", "Post-run fuel with your running club", "What our club eats after the Saturday long run", 320, 420,
2, "2 videos, 45s", 17, 0, 11),

      b("c22", "Glasshouse Tech", true, "Tech & gadgets", "A desk setup the whole studio shares", "Four of us, one desk, no cable chaos", 400, 600, 2, "2 videos, tabletop 4K", 23, 6, 9, { shipping: "Ships in 3 days" }),

      /* the original six briefs, now with full terms */

      b("c3", "NorthPeak", true, "Tech & gadgets", "Travel kettle unboxing + week-later follow-up", "I took this kettle on three trips. Week-later verdict.",
300, 300, 2, "2 videos, tabletop 4K", 12, 1, 9),

      /* Three distinct skin diaries, not three copies of one: vitamin C 30-day
         (c2), sensitive-skin 30-day routine (c11), fragrance-free 14-day (c26). */
      b("c2", "GlowLab", true, "Skincare & beauty", "Vitamin C serum: 30-day diary, 3 cuts", "Day 1 to day 30, same light, same angle", 250, 250, 3, "3 videos: day 1, 7 and 30", 33, 3, 27),

      b("c4", "FormFit", false, "Fitness & wellness", "Home workout bands: real 5am sessions", "The 5am crew does not skip leg day", 200, 200, 3, "3 videos, raw + edited", 15, 6, 19),

      b("c6", "Habitual", true, "Tech & gadgets", "Habit app onboarding in 30 seconds", "I tried three habit apps. One stuck.", 195, 195, 2, "2 videos, screen + face", 10, 12, 31),

      b("c1", "Fern & Field", true, "Home & lifestyle", "Entryway drop zone: 3 vertical videos", "Our hallway used to be a shoe avalanche", 180, 180, 3, "3 videos, hook variants, captions", 14, 3, 14, { shipping: "Ships in 3 days" }),

      b("c5", "Saffron & Co", true, "Food & drink", "15-minute weeknight meals: 4 recipes", "Fifteen minutes, one pan, the whole table eats", 150, 150, 4, "4 videos, overhead", 18, 3, 22),

      /* starter budgets */

      b("c23", "Wander Snacks", false, "Travel", "Road-trip snack haul with friends", "Six hours in the car, one bag of snacks", 150, 220, 2, "2 videos, 30s",
13, 0, 18),

      b("c24", "Kin Coins", false, "Personal finance", "Teaching my kid their first allowance", "She saved for three weeks. This is what she bought.", 180, 250,
1, "1 video, 60s", 21, 0, 5),

      /* briefs posted by your Business workspace on this device (Demo Brand) */

      b("c25", "Demo Brand", true, "Home & lifestyle", "Small-space morning routines", "Our tiny kitchen, one calm morning", 250, 700, 3, "3 vertical videos, 30–45s, captions burned in", 21, 3, 0, { businessLocal: true, sample: true }),

      b("c26", "Demo Brand", true, "Skincare & beauty", "Fragrance-free routine for reactive skin", "My skin reacts to everything. This routine did not.", 300, 900, 2, "2 videos: day 1 and day 14, fragrance-free routine", 28, 6, 0, { businessLocal: true, sample: true, payDueDays: 0 })

    ];

  }

  /* Sample applicants for the Demo Brand briefs, so the hiring desk has someone to compare.
     usageFeeCents is the structured licensing fee (0 here): totals are ask x count. */
  function seedApplicants() {

    var t = S.today();

    function a(id, briefId, creatorId, ask, turn, usageOk, note) {
      return { id: id, briefId: briefId, briefVersion: 1, creatorId: creatorId, creatorLocal: false, askCents: ask * 100, turnaroundDays: turn, usageOk:
usageOk, usageFeeCents: 0,
        note: note, status: "applied", createdOn: S.addDays(t, -(turn % 4) - 1), sample: true, shortlisted: false, dealId: "" };
    }

    return [

      a("ap1", "c25", "nora", 210, 5, "Paid usage up to 3 months included", "Small-apartment mornings are my whole channel. I can film in my 12m² studio this week."),

      a("ap2", "c25", "tara", 180, 4, "Paid usage up to 3 months included", "Quiet, tidy home videos with a warm voiceover. Same-angle before and after."),

      a("ap3", "c25", "rhea", 650, 7, "Paid usage 3 months; 6 months for +$150", "I shoot routines for two skincare and home brands a month. Full edit, three hook variants."),

      a("ap4", "c25", "maya", 200, 3, "Organic only; paid usage +$60 per video", "Real 6am light, no studio. Happy to fit it around my morning workouts."),

      a("ap5", "c26", "priya", 220, 6, "Paid usage up to 6 months included", "Day 1 / day 14 diaries are how I already film. Sensitive skin is my own story."),

      a("ap6", "c26", "jules", 250, 5, "Paid usage up to 6 months included", "Natural-light routines, one product, one result, captions burned in."),

      a("ap7", "c26", "rhea", 780, 8, "Paid usage 6 months included", "Dermatologist-reviewed scripts and a full colour grade. I can share three past diaries.")
    ];

  }

  /* Professional and mid-level creators added to the directory so higher budgets have supply. */
  var EXTRA_CREATORS = [

    { id: "rhea", name: "Rhea S.", full: "Rhea Sandoval", email: "rhea@rheasandoval.test", li: "rheasandoval.test", niches: ["skincare", "home"], rate: 700,
turn: 7, views: "240k", onTime: 99, resp: "~2 hrs", bio: "Calm, cinematic routines for skincare and home brands. Full grade, three hooks per video.", grad:
"var(--deep-ocean)", clips: ["Night routine, one lamp", "Bathroom shelf edit", "Two-week barrier diary"] },

    { id: "imani", name: "Imani B.", full: "Imani Brooks", email: "imani@imanibrooks.test", li: "imanibrooks.test", niches: ["fashion"], rate: 950, turn: 6,
views: "310k", onTime: 97, resp: "~4 hrs", bio: "Getting dressed for real life: capsule wardrobes, fit notes, honest try-ons.", grad: "var(--graphite)", clips:
["Capsule week, 12 pieces", "Fit notes: wide-leg denim", "Rainy-day layers"] },

    { id: "leo", name: "Leo M.", full: "Leo Marchetti", email: "leo@leomarchetti.test", li: "leomarchetti.test", niches: ["travel"], rate: 1100, turn: 10,
views: "420k", onTime: 96, resp: "~6 hrs", bio: "Slow travel by train and ferry. Long-form stories cut into vertical chapters.", grad: "var(--aqua-800)", clips:
 ["Night train to the coast", "Three towns, one valley", "What I packed for 10 days"] },

    { id: "omar", name: "Omar H.", full: "Omar Haddad", email: "omar@omarhaddad.test", li: "omarhaddad.test", niches: ["finance"], rate: 650, turn: 5, views:
"150k", onTime: 100, resp: "~3 hrs", bio: "Household money, explained at the kitchen table. Clear scripts, screen inserts.", grad: "var(--deep-ocean)", clips:
["Our Sunday money meeting", "First shared budget", "Saving for a big trip"] },

    { id: "mina", name: "Mina C.", full: "Mina Cho", email: "mina@minacho.test", li: "minacho.test", niches: ["gaming"], rate: 600, turn: 4, views: "190k",
onTime: 98, resp: "~2 hrs", bio: "Co-op nights with friends and cosy setups. Gameplay plus face cam, tight edits.", grad: "var(--graphite)", clips: ["Launch night with the group", "Cosy corner tour", "Four-player chaos"] },

    { id: "ruth", name: "Ruth A.", full: "Ruth Adeyemi", email: "ruth@ruthadeyemi.test", li: "ruthadeyemi.test", niches: ["parenting", "food"], rate: 400, turn:
5, views: "95k", onTime: 99, resp: "~3 hrs", bio: "Family mornings and simple dinners, filmed at home in natural light.", grad: "var(--aqua-600)", clips:
["Toddler morning, calm version", "Dinner in 20 minutes", "Our bedtime routine"] }

  ];

  /* ---------- state ---------- */

  function m() {

    if (!S.state) S.load();

    var st = S.state;

    if (!st.market || !Array.isArray(st.market.briefs)) {
      st.market = { seeded: 1, briefs: seedBriefs(), sampleApplications: seedApplicants(), applications: [], conversations: [], invoiceSeq: {} };
      S.save();
    }

    st.market.sampleApplications = st.market.sampleApplications || [];
    st.market.invoiceSeq = st.market.invoiceSeq || {};

    /* One-time move of private data out of the old device-wide shared store:
       real applications, conversations and sample messages go into the current
       account's per-user namespace; labelled sample applicants stay as public
       sample data. The shared store never holds private data again. */
    migrateLegacyPrivate();

    /* Migrate briefs stored before payDueDays existed: backfill the number
       from the old label and re-derive the label, so every brief is structured. */
    var changed = false;
    st.market.briefs.forEach(function (b) {
      if (b.payDueDays == null) { b.payDueDays = payDueDaysFor(b.payTerms); changed = true; }
      var label = payTermsFor(b.payDueDays);
      if (b.payTerms !== label) { b.payTerms = label; changed = true; }
    });
    st.market.sampleApplications.forEach(function (a) {
      if (a.usageFeeCents == null) { a.usageFeeCents = 0; changed = true; }
    });
    if (changed) { try { S.save(); } catch (e) {} }

    /* Facade: briefs are the public board; applications are this account's own
       real applications plus the labelled sample applicants (with this
       account's shortlist / decline / offer state overlaid); conversations and
       sample messages are this account's only. */
    var p = priv();
    var apps = p.applications.slice();
    st.market.sampleApplications.forEach(function (a) { applySampleOverlay(a); apps.push(a); });

    return {
      seeded: st.market.seeded, briefs: st.market.briefs, applications: apps,
      conversations: p.conversations, sampleMsgs: p.sampleMsgs,
      sampleApplications: st.market.sampleApplications, invoiceSeq: st.market.invoiceSeq
    };

  }

  function save() { stripSampleDerived(); var ok = S.save(); savePrivate(); notify(); return ok; }

  var listeners = [];

  function onChange(fn) { listeners.push(fn); }

  function notify() { syncLegacy(); listeners.forEach(function (fn) { try { fn(); } catch (e) { if (root.console) console.error(e); } }); }

  /* Muse fixes: the signed-in person is the applicant whichever layout they preview, so their own name is
     used (it was blank for an account whose signup role is not creator, giving "proposed by ." and
     "Private to Wayfarer Rail and ."). Falls back to the stored name, then the plain role word. */
  function creatorName() {
    var A = root.CH_AUTH, n = A && !A.demo && A.name ? String(A.name).trim() : "";
    if (n && A.user && n === A.user.email) n = ""; // never put an email address on a deal record
    return n || String(S.state.people.creator || "").trim() || (S.partyName ? S.partyName("creator") : "Creator");
  }

  /* The business name is the signed-in user's real brand, never the "Demo Brand"
     placeholder. Order: profiles.js (window.pfBusinessName, when that module
     exposes it), the signed-in session's user_metadata company name (sign-up
     stores company_name for business accounts, defaulting to the user's own
     name), the saved business profile's company name, then the stored workspace
     name. Returns "" when no real name exists yet. */
  function realName(v) {
    var s = String(v == null ? "" : v).trim();
    if (!s || s === "Demo Brand" || s === "You (Demo Brand Manager)") return "";
    return s;
  }

  function businessName() {
    try {
      if (typeof root.pfBusinessName === "function") { var p = realName(root.pfBusinessName()); if (p) return p; }
    } catch (e) {}
    try {
      var u = (root.CH_AUTH && (root.CH_AUTH.user || (root.CH_AUTH.session && root.CH_AUTH.session.user))) || null;
      var md = (u && u.user_metadata) || {};
      var c = realName(md.company_name) || realName(md.company) || realName(md.brand_name) || realName(md.brand) || realName(md.business_name);
      if (c) return c;
      var f = realName(md.full_name);
      if (f) return f;
    } catch (e) {}
    try {
      /* The profile store is namespaced per account (see profiles.js
         pfStoreKey); read this account's copy, never the old shared key. */
      var pkey = (typeof root.pfStoreKey === "function") ? root.pfStoreKey() : ("creatorhub.u." + (currentUserId() || "anon") + ".profile.v1");
      var stored = JSON.parse(root.localStorage.getItem(pkey) || "{}") || {};
      var cn = stored.business && stored.business.company && stored.business.company.name;
      var p2 = realName(cn);
      if (p2) return p2;
    } catch (e) {}
    var w = (S.state && S.state.people && S.state.people.business) || "";
    return realName(w);
  }

  /* ---------- per-account privacy: private data is namespaced by Supabase id ---------- */

  /* The signed-in user's Supabase id, or "" when nobody is signed in (demo mode
     included). Resolved from the auth session first, then the cached Supabase
     token in localStorage, so it works whichever module loaded first. */
  function currentUserId() {
    try {
      var u = null;
      if (typeof root.pfAuthUser === "function") u = root.pfAuthUser();
      if (!u && root.CH_AUTH) u = root.CH_AUTH.user || (root.CH_AUTH.session && root.CH_AUTH.session.user) || null;
      if (!u && root.AppState) u = root.AppState.user || (root.AppState.session && root.AppState.session.user) || null;
      if (!u) u = root.CH_USER || root.__CH_USER || (root.CH && root.CH.user) || root.currentUser || null;
      if (u && u.id) return String(u.id);
    } catch (e) {}
    try {
      var keys = [];
      for (var k = 0; k < root.localStorage.length; k++) keys.push(root.localStorage.key(k));
      keys.sort();
      for (var j = 0; j < keys.length; j++) {
        if (/^sb-.*-auth-token$/.test(keys[j])) {
          var s = JSON.parse(root.localStorage.getItem(keys[j]) || "null");
          var u2 = s && (s.user || (s.currentSession && s.currentSession.user));
          if (u2 && u2.id) return String(u2.id);
        }
      }
    } catch (e) {}
    return "";
  }

  function privateKey(uid) { return "creatorhub.market." + uid + ".private"; }

  function emptyPriv() { return { applications: [], conversations: [], sampleMsgs: {}, overlays: {} }; }

  function normalisePriv(d) {
    d = (d && typeof d === "object") ? d : {};
    if (!Array.isArray(d.applications)) d.applications = [];
    if (!Array.isArray(d.conversations)) d.conversations = [];
    if (!d.sampleMsgs || typeof d.sampleMsgs !== "object") d.sampleMsgs = {};
    if (!d.overlays || typeof d.overlays !== "object") d.overlays = {};
    return d;
  }

  /* In-memory cache of the current account's private slice, plus an in-memory
     slice for signed-out / demo use that is never persisted anywhere. */
  var privCache = { uid: null, data: null };
  var demoPriv = null;

  function priv() {
    var uid = currentUserId();
    if (!uid) {
      if (!demoPriv) demoPriv = emptyPriv();
      return demoPriv;
    }
    if (privCache.uid !== uid || !privCache.data) {
      var data = emptyPriv();
      try {
        var raw = root.localStorage.getItem(privateKey(uid));
        if (raw) data = normalisePriv(JSON.parse(raw));
      } catch (e) { data = emptyPriv(); }
      privCache = { uid: uid, data: data };
    }
    return privCache.data;
  }

  function savePrivate() {
    var uid = currentUserId();
    if (!uid || !privCache.data || privCache.uid !== uid) return;
    try { root.localStorage.setItem(privateKey(uid), JSON.stringify(privCache.data)); } catch (e) {}
  }

  /* One-time move of private data out of the old device-wide shared store.
     Real applications / conversations / sample messages go to the current
     account's namespace; labelled sample applicants stay public sample data.
     Runs only while signed in; with no uid it waits for the next sign-in. */
  function migrateLegacyPrivate() {
    var st = S.state && S.state.market;
    if (!st) return;
    var uid = currentUserId();
    var legacyApps = Array.isArray(st.applications) ? st.applications : [];
    var legacyConvs = Array.isArray(st.conversations) ? st.conversations : [];
    var legacyMsgs = (st.sampleMsgs && typeof st.sampleMsgs === "object") ? st.sampleMsgs : {};
    var hasLegacy = legacyApps.length > 0 || legacyConvs.length > 0 || Object.keys(legacyMsgs).length > 0;
    if (!hasLegacy) {
      if (Array.isArray(st.applications)) st.applications = [];
      if (Array.isArray(st.conversations)) st.conversations = [];
      return;
    }
    if (!uid) return; /* cannot attribute the old shared data without an account */
    var p = priv();
    var seen = {};
    p.applications.forEach(function (a) { seen[a.id] = 1; });
    legacyApps.forEach(function (a) {
      if (a.sample) {
        if (!st.sampleApplications.some(function (x) { return x.id === a.id; })) st.sampleApplications.push(a);
      } else if (!seen[a.id]) { seen[a.id] = 1; p.applications.push(a); }
    });
    var seenConv = {};
    p.conversations.forEach(function (c) { seenConv[c.id] = 1; });
    legacyConvs.forEach(function (c) { if (!seenConv[c.id]) { seenConv[c.id] = 1; p.conversations.push(c); } });
    Object.keys(legacyMsgs).forEach(function (k) { if (!p.sampleMsgs[k]) p.sampleMsgs[k] = legacyMsgs[k]; });
    st.applications = [];
    st.conversations = [];
    try { delete st.sampleMsgs; } catch (e) { st.sampleMsgs = undefined; }
    savePrivate();
    try { S.save(); } catch (e) {}
  }

  /* Per-account state overlaid on a shared sample applicant (shortlist, decline,
     offer). The shared sample object is never the store of record for these. */
  function setSampleOverlay(appId, patch) {
    var p = priv();
    p.overlays[appId] = Object.assign(p.overlays[appId] || {}, patch);
  }

  function applySampleOverlay(a) {
    var o = priv().overlays[a.id];
    if (!o) { a.status = "applied"; a.shortlisted = false; a.dealId = ""; return; }
    if (o.status != null) a.status = o.status;
    if (o.shortlisted != null) a.shortlisted = o.shortlisted;
    if (o.dealId != null) a.dealId = o.dealId;
  }

  /* Sample applicants are shared demo data: strip any per-account state from
     the in-memory copies before the shared store is persisted. */
  function stripSampleDerived() {
    var st = S.state && S.state.market;
    if (!st || !Array.isArray(st.sampleApplications)) return;
    st.sampleApplications.forEach(function (a) { a.status = "applied"; a.shortlisted = false; a.dealId = ""; });
  }

  /* ---------- business pricing: Founding Cohort (first N hires free) ---------- */

  var BRIEFS_CREATED_KEY = "creatorhub.business.briefsCreated";

  /* Per-account key for the published-brief count. The old device-wide key
     is adopted once, then removed, so one account's count is never spent by
     another account on the same device. */
  function briefsCreatedKey() {
    var uid = currentUserId();
    return uid ? "creatorhub.business." + uid + ".briefsCreated" : BRIEFS_CREATED_KEY;
  }

  /* How many briefs this business account has published. Seeded sample briefs
     (c25/c26) do not count; only briefs published through Post a Deal do. */
  function briefsCreatedCount() {
    var key = briefsCreatedKey();
    try {
      var raw = root.localStorage.getItem(key);
      if (raw != null) { var n = parseInt(raw, 10); if (!isNaN(n) && n >= 0) return n; }
      if (key !== BRIEFS_CREATED_KEY) {
        var legacy = root.localStorage.getItem(BRIEFS_CREATED_KEY);
        if (legacy != null) {
          var ln = parseInt(legacy, 10);
          if (!isNaN(ln) && ln >= 0) { try { root.localStorage.setItem(key, String(ln)); root.localStorage.removeItem(BRIEFS_CREATED_KEY); } catch (e2) {} return ln; }
        }
      }
    } catch (e) {}
    var n0 = m().briefs.filter(function (b) { return b.businessLocal && !b.sample && b.ownerUid === currentUserId(); }).length;
    try { root.localStorage.setItem(key, String(n0)); } catch (e) {}
    return n0;
  }

  function recordBriefCreated() {
    var n = briefsCreatedCount() + 1;
    try { root.localStorage.setItem(briefsCreatedKey(), String(n)); } catch (e) {}
    return n;
  }

  /* Pricing for the NEXT brief. No payment is processed anywhere: this only
     states the Phase 1 Founding Cohort line. Prefer Plans.nextBriefLine when
     the plan module is loaded (it tracks hires, not briefs posted). */
  function nextBriefPricing() {
    try {
      if (root.Plans && typeof root.Plans.nextBriefLine === "function") {
        var line = root.Plans.nextBriefLine();
        if (line) {
          var p = root.Plans.getPlan();
          return { count: p.hires || 0, free: !!p.foundingHiresRemaining, line: line };
        }
      }
    } catch (e) {}
    return { count: 0, free: true, line: "Founding Cohort — your first 5 hires are free. No payment is taken." };
  }

  /* ---------- briefs ---------- */

  function briefs() { return m().briefs.filter(function (b) { return b.status === "open"; }); }

  function brief(id) { return m().briefs.filter(function (b) { return b.id === id; })[0] || null; }

  function bandOf(b) { return BANDS.filter(function (x) { return b.budgetMaxCents >= x.min && b.budgetMinCents <= x.max; }); }

  function bm(c, b) { return b && b.currency && b.currency !== "USD" && root.DealData ? root.DealData.money(c, b.currency) : S.fmt(c); }

  function budgetLabel(b) {
    var lo = bm(b.budgetMinCents, b), hi = bm(b.budgetMaxCents, b);
    return (b.budgetMinCents === b.budgetMaxCents ? lo : lo + "–" + hi) + " per video";
  }

  function totalLabel(b) {
    var lo = b.budgetMinCents * b.count, hi = b.budgetMaxCents * b.count;
    return lo === hi ? bm(lo, b) : bm(lo, b) + "–" + bm(hi, b);
  }

  function usageLabel(b) {
    if (!b.usagePaid || !b.usageMonths) return "Organic only, no paid ads";
    return "Paid ads, " + countLabel(b.usageMonths, "month");
  }

  function deadlineLabel(b) {
    var d = S.daysUntil(b.deadline);
    var nice = new Date(b.deadline + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return "Deliver by " + nice + (d != null && d >= 0 ? " (" + d + " " + plural(d, "day") + ")" : "");
  }

  /* Sample applicant counts (baseApplicants, 5–31 on the seeds) are labelled
     "Sample" wherever they are shown; this account's own real applications add
     on top. Another account's applications are never counted here. */
  function applicantCount(b) {
    return (b.baseApplicants || 0) + m().applications.filter(function (a) { return a.briefId === b.id && a.status !== "withdrawn"; }).length;
  }

  /* Find Deals search, scoped to THIS surface only: it matches brief fields
     (brand, title, niche, deliverables) and nothing from the feed. */
  function filter(o) {

    o = o || {};

    var q = (o.q || "").toLowerCase();

    var band = BANDS.filter(function (x) { return x.id === o.band; })[0];

    var list = briefs().filter(function (b) {

      if (q && (b.brand + " " + b.title + " " + b.niche + " " + b.deliverables).toLowerCase().indexOf(q) < 0) return false;

      if (o.niche && b.niche !== o.niche) return false;

      if (band && !(b.budgetMaxCents >= band.min && b.budgetMinCents <= band.max)) return false;

      if (o.usage === "organic" && b.usagePaid) return false;

      if (o.usage === "paid" && !b.usagePaid) return false;

      return true;

    });

    var sort = o.sort || "budget";

    list.sort(function (a, b) {

      if (sort === "deadline") return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0;

      if (sort === "newest") return a.createdOn < b.createdOn ? 1 : a.createdOn > b.createdOn ? -1 : 0;

      return b.budgetMaxCents - a.budgetMaxCents || b.budgetMinCents - a.budgetMinCents;

    });

    return list;

  }

  /* Post a Deal. Returns { ok, brief } or { ok:false, msg }. */
  function postBrief(f) {

    var min = S.toCents(f.budgetMin), max = S.toCents(f.budgetMax || f.budgetMin), count = parseInt(f.count, 10);

    if (min == null || max == null || min <= 0) return { ok: false, msg: "Enter the budget per video in dollars." };

    if (max < min) return { ok: false, msg: "The top of the budget range is lower than the bottom." };

    if (!(count >= 1 && count <= 20)) return { ok: false, msg: "Deliverables must be between 1 and 20 videos." };

    if (!f.deadline || S.daysUntil(f.deadline) < 1) return { ok: false, msg: "Choose a delivery date after today." };

    if (f.firstCutBy && f.firstCutBy > f.deadline) return { ok: false, msg: "The first cut must be due on or before the final delivery date." };

    if (f.finalApprovalBy && f.finalApprovalBy < f.deadline) return { ok: false, msg: "Final approval cannot be before final delivery." };

    var months = parseInt(f.usageMonths, 10) || 0;
    var payDue = (f.payDueDays != null && f.payDueDays !== "") ? parseInt(f.payDueDays, 10) : payDueDaysFor(f.payTerms);
    if (isNaN(payDue)) payDue = 7;

    var b = {
      id: S.uid("brief"), brand: f.brand, verified: false, niche: f.niche, title: f.title, hook: f.hook || "",
      budgetMinCents: min, budgetMaxCents: max, count: count, deliverables: f.deliverables, deadline: f.deadline,
      usageMonths: months, usagePaid: months > 0, channels: f.channels || "", payDueDays: payDue, payTerms: payTermsFor(payDue), format: f.format || "",
      shots: f.shots || "", banned: f.banned || "", shipping: f.shipping || "", version: 1, createdOn: S.today(), status: "open",
      baseApplicants: 0, sample: false, businessLocal: true, ownerUid: currentUserId(), contactEmail: f.email || "",
      /* Structured brief (Deal Room v2): carried into version 1 of every offer. */
      currency: f.currency || "USD", timezone: f.timezone || "UTC", shipBy: f.shipBy || "", firstCutBy: f.firstCutBy || "", finalApprovalBy: f.finalApprovalBy || "",
      revisionsIncluded: f.revisionsIncluded !== undefined && f.revisionsIncluded !== "" ? parseInt(f.revisionsIncluded, 10) : 2,
      billingCountry: f.billingCountry || "", eligibleRegion: f.eligibleRegion || "", audience: f.audience || "", language: f.language || "",
      usagePerpetual: f.usageMonths === "perpetual"
    };

    m().briefs.unshift(b);

    /* The business's own Deal Room campaign, linked to the public brief. */
    var c = { id: S.uid("camp"), name: b.title, status: "Active", objective: b.hook, product: "", audience: b.niche, requirements: b.deliverables + (b.format ?
", " + b.format : ""),
      budgetCents: max * count, hiringTarget: 1, deliverableQty: count, deadline: b.deadline, shipping: b.shipping, feedId: b.id };

    S.state.business.campaigns.unshift(c); b.ccId = c.id;

    save();
    recordBriefCreated();

    return { ok: true, brief: b };

  }

  /* ---------- applications ---------- */

  function applications(briefId) { return m().applications.filter(function (a) { return a.briefId === briefId && a.status !== "withdrawn"; }); }

  function myApplication(briefId) { return m().applications.filter(function (a) { return a.briefId === briefId && a.creatorLocal && a.status !== "withdrawn";
})[0] || null; }

  function myApplications() { return m().applications.filter(function (a) { return a.creatorLocal && a.status !== "withdrawn"; }); }

  function termsFromBrief(b, askCents, extra) {

    var t = Object.assign(root.CCDeals ? root.CCDeals.emptyTerms() : {}, {
      deliverables: deliverablesText(b.count, b.deliverables),
      feeCents: askCents * b.count, deadline: b.deadline, usagePaid: !!b.usagePaid, usageOrganic: true,
      usageMonths: b.usagePaid ? b.usageMonths : 0, channels: b.channels || "",
      /* Structured pay term: 0 = paid on approval. No regex over free text. */
      paymentDueDays: (b.payDueDays != null ? b.payDueDays : payDueDaysFor(b.payTerms))
    });

    /* Structured brief fields travel into the Handshake unchanged. */
    ["currency", "timezone", "shipBy", "firstCutBy", "finalApprovalBy", "billingCountry", "eligibleRegion", "audience", "language"].forEach(function (k) { if (b[k]) t[k] = b[k]; });
    if (b.revisionsIncluded != null && !isNaN(b.revisionsIncluded)) t.revisionsIncluded = b.revisionsIncluded;
    if (b.usagePerpetual) t.usagePerpetual = true;

    return Object.assign(t, extra || {});

  }

  /* Apply as the creator signed in on this device. One application per brief and creator:
     applying twice returns the existing application instead of creating another. */
  function apply(briefId, o) {

    o = o || {};

    var b = brief(briefId);

    if (!b || b.status !== "open") return { ok: false, msg: "This brief is no longer open." };

    var have = myApplication(briefId);

    if (have) return { ok: true, existing: true, app: have };

    var ask = S.toCents(o.ask);

    if (ask == null || ask <= 0) return { ok: false, msg: "Enter your rate per video in dollars." };

    var note = String(o.note || "").trim();

    if (note.length < 10) return { ok: false, msg: "Add a short note (at least 10 characters) on why you fit this brief." };

    if (typeof LEAK_RE !== "undefined" && LEAK_RE.test(note)) return { ok: false, msg: "Remove contact details, handles and links from the note. They stay private until both sides agree terms and each of you chooses to share." };

    var a = { id: S.uid("app"), briefId: b.id, briefVersion: b.version, creatorId: "", creatorLocal: true, creatorName: creatorName(),
      askCents: ask, turnaroundDays: parseInt(o.turnaround, 10) || 0, usageOk: b.usagePaid ? "Accepts the brief's paid usage" : "Organic only, as in the brief",
      usageFeeCents: 0,
      note: note, status: "applied", createdOn: S.today(), sample: false, shortlisted: false, dealId: "" };

    /* The deal record both sides work from. The application's terms are version 1, proposed by the creator. */
    var d = S.newDeal({ title: b.title, creatorName: a.creatorName, creatorLocal: true, businessName: b.brand, businessLocal: !!b.businessLocal, campaignId:
b.ccId || "", origin: "application" });

    d.feedId = b.id; d.applicationId = a.id;

    S.propose(d, termsFromBrief(b, ask), "creator", false);

    d.messages = [{ at: S.nowStamp(), by: "creator", text: note }];

    S.state.deals.unshift(d);

    a.dealId = d.id;

    priv().applications.unshift(a);

    if (!save()) return { ok: false, msg: S.error };

    return { ok: true, app: a, deal: d };

  }

  function withdraw(appId) {

    var a = m().applications.filter(function (x) { return x.id === appId; })[0];

    if (!a || !a.creatorLocal) return { ok: false, msg: "Only your own application can be withdrawn." };

    a.status = "withdrawn";

    var d = a.dealId && S.state.deals.filter(function (x) { return x.id === a.dealId; })[0];

    if (d && !S.agreed(d)) { d.closed = "cancelled"; d.closedReason = "Application withdrawn"; S.log(d, "creator", "Withdrew the application"); }

    save();

    return { ok: true };

  }

  /* ---------- hiring desk: business side ---------- */

  function creatorOf(a) {

    var C = typeof CREATORS !== "undefined" ? CREATORS : [];

    var c = C.filter(function (x) { return x.id === a.creatorId; })[0];

    if (c) return c;

    return { id: "", name: a.creatorName || "Creator", full: a.creatorName || "Creator", niches: [], rate: Math.round(a.askCents / 100), turn: a.turnaroundDays
|| 0, views: "No history yet", onTime: null, resp: "", bio: "Applied from this device.", grad: "var(--aqua-600)", clips: [] };

  }

  /* Applicant total: ask per video x number of videos, plus the structured
     licensing fee (usageFeeCents, 0 unless set). The old code parsed "+$60"
     out of the free-text usage note and added it per video, which turned Maya
     Ruiz's $200 x 3 videos into $780. The correct total is $600. */
  function quote(a, b) {
    var fee = a.askCents * b.count, usage = a.usageFeeCents || 0;
    return { feeCents: fee, usageFeeCents: usage, totalCents: fee + usage };
  }

  function shortlist(appId, on) {

    var a = m().applications.filter(function (x) { return x.id === appId; })[0]; if (!a) return;

    /* Shortlists are per account: a real application carries the flag on its
       own per-account object; a shared sample applicant records it only in
       this account's overlay, never on the shared sample. */
    if (a.sample) setSampleOverlay(a.id, { shortlisted: !!on });

    a.shortlisted = !!on; save();

  }

  function decline(appId) {

    var a = m().applications.filter(function (x) { return x.id === appId; })[0]; if (!a) return;

    if (a.sample) setSampleOverlay(a.id, { status: "declined", shortlisted: false });

    a.status = "declined"; a.shortlisted = false;

    var d = a.dealId && S.state.deals.filter(function (x) { return x.id === a.dealId; })[0];

    if (d && !S.agreed(d)) { d.closed = "cancelled"; d.closedReason = "Application declined"; S.log(d, "business", "Declined the application"); }

    save();

  }

  /* Send an offer to an applicant. For an applicant on this device the offer becomes a new
     version on their existing deal (or an acceptance when the terms are the same); for anyone
     else it starts a new deal record with version 1 proposed by the business. */
  function sendOffer(appId, o) {

    try {
      if (root.Plans && typeof root.Plans.canHire === "function" && !root.Plans.canHire()) {
        return { ok: false, msg: (root.Plans.hireBlockReason && root.Plans.hireBlockReason()) || "The Founding Cohort hire cap has been reached." };
      }
    } catch (e) {}

    var a = m().applications.filter(function (x) { return x.id === appId; })[0];

    if (!a) return { ok: false, msg: "Application not found." };

    var b = brief(a.briefId); if (!b) return { ok: false, msg: "Brief not found." };

    var fee = S.toCents(o.fee), usage = S.toCents(o.usageFee || 0);

    if (fee == null || fee <= 0) return { ok: false, msg: "Enter the total production fee in dollars." };

    if (usage == null) return { ok: false, msg: "Enter the licensing fee in dollars, or 0." };

    if (!o.deadline || S.daysUntil(o.deadline) < 1) return { ok: false, msg: "Choose a delivery date after today." };

    var months = parseInt(o.usageMonths, 10) || 0;

    var terms = termsFromBrief(b, a.askCents, { feeCents: fee, usageFeeCents: usage, deadline: o.deadline, usagePaid: months > 0, usageMonths: months });

    var d = a.dealId && S.state.deals.filter(function (x) { return x.id === a.dealId; })[0];

    if (d) {

      var p = S.pending(d);

      if (p && JSON.stringify(p.terms) === JSON.stringify(terms) && !p.accepted.business) S.accept(d, "business", false);

      else { var r = S.propose(d, terms, "business", false); if (!r.ok) return r; }

    } else {

      var c = creatorOf(a);

      d = S.newDeal({ title: b.title, creatorName: c.full || c.name, creatorLocal: !!a.creatorLocal, businessName: b.brand, businessLocal: true, campaignId:
b.ccId || "", origin: "application" });

      d.feedId = b.id; d.applicationId = a.id;

      S.propose(d, terms, "business", false);

      S.state.deals.unshift(d);

      a.dealId = d.id;

    }

    if (a.sample) setSampleOverlay(a.id, { status: "offered", dealId: d.id });

    a.status = "offered";

    if (!save()) return { ok: false, msg: S.error };

    return { ok: true, deal: d };

  }

  /* ---------- per-person contact consent ---------- */

  function consent(d) { d.consent = d.consent || { creator: "", business: "" }; return d.consent; }

  function shareContact(d, side, on) {

    if (!S.agreed(d)) return { ok: false, msg: "Contact details can be shared once both sides accept the same terms." };

    consent(d)[side] = on ? S.nowStamp() : "";

    S.log(d, side, on ? "Chose to share contact details" : "Stopped sharing contact details");

    save();

    return { ok: true };

  }

  /* What `viewer` may see of the other party's contact details. */
  function contactFor(d, viewer) {

    var other = S.other(viewer), c = consent(d);

    if (!S.agreed(d)) return { shown: false, why: "Hidden until both sides accept the same terms." };

    if (!c[other]) return { shown: false, why: d[other].local ? d[other].name + " has not chosen to share contact details yet." : d[other].name + " has not shared contact details. They decide on their own account." };

    return { shown: true, text: contactText(d, other) };

  }

  function contactText(d, side) {

    if (side === "creator") {

      var p = (S.state.creator && S.state.creator.profile) || {};

      return d.creator.name + (p.email ? ", " + p.email : ", no email on the creator profile yet");

    }

    var bp = S.state.business.profile || {};

    return d.business.name + (bp.email ? ", " + bp.email : ", no email on the business profile yet");

  }

  /* ---------- direct conversations (before any deal) ---------- */

  function conversation(side, withId, withName) {

    var list = m().conversations, c = list.filter(function (x) { return x.side === side && x.withId === withId; })[0];

    if (!c) { c = { id: S.uid("conv"), side: side, withId: withId, withName: withName, createdOn: S.today(), messages: [] }; list.unshift(c); save(); }

    return c;

  }

  function conversationById(id) { return m().conversations.filter(function (x) { return x.id === id; })[0] || null; }

  function addMessage(conv, text) { conv.messages.push({ at: S.nowStamp(), by: "me", text: text }); return save(); }

  /* Extra messages typed into the built-in sample conversations, kept so they survive a refresh. */
  function sampleMessages(convoId) { var s = priv().sampleMsgs; return (s[convoId] = s[convoId] || []); }

  /* ---------- invoice numbers: unique per issuer, never reused ---------- */

  function nextInvoiceNumber(issuer) {

    var seq = m().invoiceSeq, key = String(issuer || "creator").toLowerCase().replace(/[^a-z0-9]+/g, "-");

    var year = new Date().getFullYear(), used = {};

    S.state.deals.forEach(function (d) { (d.invoices || []).forEach(function (i) { used[i.number] = 1; }); });

    var n = (seq[key] || 0) + 1, prefix = "INV-" + year + "-" + key.slice(0, 3).toUpperCase() + "-", num;

    do { num = prefix + String(n).padStart(4, "0"); n++; } while (used[num]);

    seq[key] = n - 1;

    return num;

  }

  /* ---------- the older in-page arrays, kept as read-only views of this store ---------- */

  var legacyCamps = null, legacyApps = null;

  function legacyCampaign(b) {

    return { id: b.id, brand: b.brand, verified: b.verified, title: b.title, niche: b.niche, budget: budgetLabel(b).replace(" per video", "/video"),
      usage: b.usagePaid ? (b.usageMonths === 1 ? "30 days" : b.usageMonths === 3 ? "90 days" : b.usageMonths + " months") : "Organic only",
      apps: applicantCount(b), deliverables: deliverablesText(b.count, b.deliverables), creatorId: "", mine: !!b.businessLocal,
ccId: b.ccId || "", sample: !!b.sample };

  }

  function legacyApplication(a) {

    return { id: a.id, campId: a.briefId, creatorId: a.creatorId || "", creatorName: a.creatorName || "", note: a.note, ask: Math.round(a.askCents / 100),
      status: a.status === "declined" ? "Declined" : a.shortlisted ? "Shortlisted" : a.status === "offered" ? "Offer sent" : "New", demoOwner: !!a.creatorLocal,
      dealId: a.dealId };

  }

  function syncLegacy() {

    if (legacyCamps) { var c = briefs().map(legacyCampaign); legacyCamps.length = 0; Array.prototype.push.apply(legacyCamps, c); }

    if (legacyApps) { var a = m().applications.filter(function (x) { return x.status !== "withdrawn"; }).map(legacyApplication); legacyApps.length = 0;
Array.prototype.push.apply(legacyApps, a); }

  }

  function bindLegacy(camps, apps) { legacyCamps = camps; legacyApps = apps; syncLegacy(); }

  /* Add the professional creators to the directory once, before any view renders. */
  function extendCreators(list) {

    EXTRA_CREATORS.forEach(function (c) { if (!list.some(function (x) { return x.id === c.id; })) list.push(c); });

    return list;

  }

  /* Another tab on this device changed the store: reload and redraw. */
  /* Another tab on this device changed the store: reload and redraw. Private
     slices are namespaced per account, so a change to this account's private
     key reloads it too; another account's key is ignored. */
  root.addEventListener && root.addEventListener("storage", function (e) {
    if (e.key === S.KEY) { S.load(); m(); notify(); }
    else if (e.key === privateKey(currentUserId())) { privCache = { uid: null, data: null }; m(); notify(); }
  });

  root.Market = {

    NICHES: NICHES, BANDS: BANDS, PAY_TERMS: PAY_TERMS, payTermsFor: payTermsFor, payDueDaysFor: payDueDaysFor,
    plural: plural, countLabel: countLabel, deliverablesText: deliverablesText, relativeDate: relativeDate,
    briefsCreatedCount: briefsCreatedCount, nextBriefPricing: nextBriefPricing,
    state: m, save: save, onChange: onChange, notify: notify,
    briefs: briefs, brief: brief, filter: filter, postBrief: postBrief, bandOf: bandOf,
    budgetLabel: budgetLabel, totalLabel: totalLabel, usageLabel: usageLabel, deadlineLabel: deadlineLabel, applicantCount: applicantCount,
    applications: applications, myApplication: myApplication, myApplications: myApplications, apply: apply, withdraw: withdraw,
    creatorOf: creatorOf, quote: quote, shortlist: shortlist, decline: decline, sendOffer: sendOffer, termsFromBrief: termsFromBrief,
    consent: consent, shareContact: shareContact, contactFor: contactFor,
    conversation: conversation, conversationById: conversationById, addMessage: addMessage, sampleMessages: sampleMessages,
    nextInvoiceNumber: nextInvoiceNumber, bindLegacy: bindLegacy, extendCreators: extendCreators, creatorName: creatorName, businessName: businessName,
    currentUserId: currentUserId,
    _seedBriefs: seedBriefs

  };

})(typeof window !== "undefined" ? window : globalThis);
