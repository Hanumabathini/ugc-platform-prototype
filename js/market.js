/* Creator Hub marketplace store: briefs (campaigns), applications and direct conversations.
   It lives inside the Command Center's shared record (CCStore.state.market), so Find Deals,
   Post a Deal, Find Creators, Messages, Notifications and Command Center all read one store,
   saved under one localStorage key.

   In-browser only until the Supabase backend exists. "Demo Creator" and "Demo Brand" are the
   two local workspaces on this device; nobody on another device can see these records yet.
   Shapes mirror the server schema (briefs + versions, applications unique per brief and
   creator, agreement versions with per-party acceptance, per-party contact consent).
   Money is integer cents. */
(function (root) {
  "use strict";
  var S = root.CCStore;
  if (!S) return;

  var NICHES = ["Skincare & beauty", "Home & lifestyle", "Tech & gadgets", "Food & drink", "Fitness & wellness",
    "Fashion & style", "Personal finance", "Travel", "Parenting & family", "Gaming"];
  var BANDS = [
    { id: "u300", label: "Under $300 per video", min: 0, max: 29999 },
    { id: "300", label: "$300 – $599 per video", min: 30000, max: 59999 },
    { id: "600", label: "$600 – $1,199 per video", min: 60000, max: 119999 },
    { id: "1200", label: "$1,200+ per video", min: 120000, max: Infinity }
  ];

  /* ---------- seed data (fictional, labelled as samples) ---------- */
  function seedBriefs() {
    var t = S.today();
    function b(id, brand, verified, niche, title, hook, min, max, count, deliverables, days, usageMonths, apps, extra) {
      return Object.assign({
        id: id, brand: brand, verified: verified, niche: niche, title: title, hook: hook,
        budgetMinCents: min * 100, budgetMaxCents: max * 100, count: count, deliverables: deliverables,
        deadline: S.addDays(t, days), usageMonths: usageMonths, usagePaid: usageMonths > 0,
        channels: usageMonths > 0 ? "Meta, TikTok" : "", payTerms: "7 days after approval",
        format: "Vertical 9:16, edited, captions burned in", shots: "", banned: "", shipping: "",
        version: 1, createdOn: S.addDays(t, -((apps % 9) + 1)), status: "open", baseApplicants: apps, sample: true, businessLocal: false
      }, extra || {});
    }
    return [
      /* professional budgets first: $600 – $1,200 per video */
      b("c7", "Lumen Atelier", true, "Fashion & style", "A week of getting dressed for real life", "The three pieces I reach for every single morning", 900, 1200, 3, "3 vertical videos, 45–60s, one hook variant each", 21, 12, 11, { payTerms: "Paid on approval", channels: "Meta, TikTok, website" }),
      b("c8", "Wayfarer Rail", true, "Travel", "Slow travel: one route, three towns, no rush", "I swapped the flight for the night train and never looked back", 1000, 1200, 2, "2 videos, 60–90s, plus 10 stills", 30, 6, 8, { shipping: "Rail pass sent 10 days before travel" }),
      b("c9", "Calm Ledger", true, "Personal finance", "How our household actually plans the month", "We sit down for 20 minutes every Sunday. Here is the whole system.", 700, 950, 3, "3 talking-head videos, 60s, screen inserts", 18, 6, 13),
      b("c10", "Nightfall Studios", true, "Gaming", "First hour with friends: co-op launch night", "We said one round. It was four hours.", 800, 1100, 2, "2 videos, 30–60s, gameplay + face cam", 14, 3, 17),
      b("c11", "Verde Skin", true, "Skincare & beauty", "Sensitive skin, honest routine, 30 days", "My skin barrier was a mess in October. This is day 30.", 650, 900, 3, "3 videos: day 1, 7 and 30", 35, 12, 21),
      b("c12", "Hearth & Oak", true, "Home & lifestyle", "Making a rented flat feel like home", "No drilling, no deposit drama, one weekend", 600, 800, 3, "3 vertical videos, before/after same angle", 20, 6, 9, { shipping: "Ships in 3 days" }),
      b("c13", "Little Orbit", false, "Parenting & family", "The bedtime routine our whole family kept", "We tried six routines. This is the one that stuck.", 600, 750, 2, "2 videos, 45s, natural light at home", 24, 3, 6),
      b("c14", "Stride Lab", true, "Fitness & wellness", "Training for your first 10k with your crew", "Week one, we could barely run 2k together", 700, 1000, 4, "4 videos across a 4-week block", 40, 6, 12, { shipping: "Shoes ship this week" }),
      /* mid budgets: $300 – $600 per video */
      b("c15", "Kettle & Crumb", true, "Food & drink", "Sunday batch cooking for a busy week", "Two hours on Sunday, dinner sorted till Thursday", 350, 500, 3, "3 overhead + face-cam videos, 60s", 16, 3, 19),
      b("c16", "Atlas Carry", true, "Travel", "Carry-on only for 10 days", "Everything I packed fits under the seat. Here it is.", 400, 550, 2, "2 videos, 45s, one packing flat-lay", 22, 3, 10, { shipping: "Bag ships in 2 days" }),
      b("c17", "Thread Theory", false, "Fashion & style", "Five outfits from one capsule wardrobe", "Twelve pieces, five days, zero repeats people notice", 300, 450, 3, "3 vertical try-on videos", 19, 0, 14),
      b("c18", "Pocket Plan", true, "Personal finance", "Our first shared budget as a couple", "We stopped arguing about money. This app helped.", 350, 500, 2, "2 videos, screen + face", 15, 6, 7),
      b("c19", "Pixel Hearth", true, "Gaming", "Cosy games night setup tour", "The corner where our group plays every Friday", 300, 450, 2, "2 videos, 30s, setup + gameplay", 12, 3, 15),
      b("c20", "Bloom Baby Co", true, "Parenting & family", "Real mornings with a toddler", "7am chaos, but make it calm", 300, 400, 3, "3 videos, 30–45s", 26, 3, 8, { shipping: "Ships in 4 days" }),
      b("c21", "Peak Pantry", false, "Fitness & wellness", "Post-run fuel with your running club", "What our club eats after the Saturday long run", 320, 420, 2, "2 videos, 45s", 17, 0, 11),
      b("c22", "Glasshouse Tech", true, "Tech & gadgets", "A desk setup the whole studio shares", "Four of us, one desk, no cable chaos", 400, 600, 2, "2 videos, tabletop 4K", 23, 6, 9, { shipping: "Ships in 3 days" }),
      /* the original six briefs, now with full terms */
      b("c3", "NorthPeak", true, "Tech & gadgets", "Travel kettle unboxing + week-later follow-up", "I took this kettle on three trips. Week-later verdict.", 300, 300, 2, "2 videos, tabletop 4K", 12, 1, 9),
      b("c2", "GlowLab", true, "Skincare & beauty", "Vitamin C serum: 30-day diary, 3 cuts", "Day 1 to day 30, same light, same angle", 250, 250, 3, "3 videos: day 1, 7 and 30", 33, 3, 27),
      b("c4", "FormFit", false, "Fitness & wellness", "Home workout bands: real 5am sessions", "The 5am crew does not skip leg day", 200, 200, 3, "3 videos, raw + edited", 15, 6, 19),
      b("c6", "Habitual", true, "Tech & gadgets", "Habit app onboarding in 30 seconds", "I tried three habit apps. One stuck.", 195, 195, 2, "2 videos, screen + face", 10, 12, 31),
      b("c1", "Fern & Field", true, "Home & lifestyle", "Entryway drop zone: 3 vertical videos", "Our hallway used to be a shoe avalanche", 180, 180, 3, "3 videos, hook variants, captions", 14, 3, 14, { shipping: "Ships in 3 days" }),
      b("c5", "Saffron & Co", true, "Food & drink", "15-minute weeknight meals: 4 recipes", "Fifteen minutes, one pan, the whole table eats", 150, 150, 4, "4 videos, overhead", 18, 3, 22),
      /* starter budgets */
      b("c23", "Wander Snacks", false, "Travel", "Road-trip snack haul with friends", "Six hours in the car, one bag of snacks", 150, 220, 2, "2 videos, 30s", 13, 0, 18),
      b("c24", "Kin Coins", false, "Personal finance", "Teaching my kid their first allowance", "She saved for three weeks. This is what she bought.", 180, 250, 1, "1 video, 60s", 21, 0, 5),
      /* briefs posted by your Business workspace on this device (Demo Brand) */
      b("c25", "Demo Brand", true, "Home & lifestyle", "Small-space morning routines", "Our tiny kitchen, one calm morning", 250, 700, 3, "3 vertical videos, 30–45s, captions burned in", 21, 3, 0, { businessLocal: true, sample: true, payTerms: "7 days after approval" }),
      b("c26", "Demo Brand", true, "Skincare & beauty", "Sensitive-skin routine, two-week diary", "Week two and my skin finally calmed down", 300, 900, 2, "2 videos: day 1 and day 14", 28, 6, 0, { businessLocal: true, sample: true, payTerms: "Paid on approval" })
    ];
  }
  /* Sample applicants for the Demo Brand briefs, so the hiring desk has someone to compare. */
  function seedApplicants() {
    var t = S.today();
    function a(id, briefId, creatorId, ask, turn, usageOk, note) {
      return { id: id, briefId: briefId, briefVersion: 1, creatorId: creatorId, creatorLocal: false, askCents: ask * 100, turnaroundDays: turn, usageOk: usageOk,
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
    { id: "rhea", name: "Rhea S.", full: "Rhea Sandoval", email: "rhea@rheasandoval.test", li: "rheasandoval.test", niches: ["skincare", "home"], rate: 700, turn: 7, views: "240k", onTime: 99, resp: "~2 hrs", bio: "Calm, cinematic routines for skincare and home brands. Full grade, three hooks per video.", grad: "var(--deep-ocean)", clips: ["Night routine, one lamp", "Bathroom shelf edit", "Two-week barrier diary"] },
    { id: "imani", name: "Imani B.", full: "Imani Brooks", email: "imani@imanibrooks.test", li: "imanibrooks.test", niches: ["fashion"], rate: 950, turn: 6, views: "310k", onTime: 97, resp: "~4 hrs", bio: "Getting dressed for real life: capsule wardrobes, fit notes, honest try-ons.", grad: "var(--graphite)", clips: ["Capsule week, 12 pieces", "Fit notes: wide-leg denim", "Rainy-day layers"] },
    { id: "leo", name: "Leo M.", full: "Leo Marchetti", email: "leo@leomarchetti.test", li: "leomarchetti.test", niches: ["travel"], rate: 1100, turn: 10, views: "420k", onTime: 96, resp: "~6 hrs", bio: "Slow travel by train and ferry. Long-form stories cut into vertical chapters.", grad: "var(--aqua-800)", clips: ["Night train to the coast", "Three towns, one valley", "What I packed for 10 days"] },
    { id: "omar", name: "Omar H.", full: "Omar Haddad", email: "omar@omarhaddad.test", li: "omarhaddad.test", niches: ["finance"], rate: 650, turn: 5, views: "150k", onTime: 100, resp: "~3 hrs", bio: "Household money, explained at the kitchen table. Clear scripts, screen inserts.", grad: "var(--deep-ocean)", clips: ["Our Sunday money meeting", "First shared budget", "Saving for a big trip"] },
    { id: "mina", name: "Mina C.", full: "Mina Cho", email: "mina@minacho.test", li: "minacho.test", niches: ["gaming"], rate: 600, turn: 4, views: "190k", onTime: 98, resp: "~2 hrs", bio: "Co-op nights with friends and cosy setups. Gameplay plus face cam, tight edits.", grad: "var(--graphite)", clips: ["Launch night with the group", "Cosy corner tour", "Four-player chaos"] },
    { id: "ruth", name: "Ruth A.", full: "Ruth Adeyemi", email: "ruth@ruthadeyemi.test", li: "ruthadeyemi.test", niches: ["parenting", "food"], rate: 400, turn: 5, views: "95k", onTime: 99, resp: "~3 hrs", bio: "Family mornings and simple dinners, filmed at home in natural light.", grad: "var(--aqua-600)", clips: ["Toddler morning, calm version", "Dinner in 20 minutes", "Our bedtime routine"] }
  ];

  /* ---------- state ---------- */
  function m() {
    if (!S.state) S.load();
    var st = S.state;
    if (!st.market || !Array.isArray(st.market.briefs)) {
      st.market = { seeded: 1, briefs: seedBriefs(), applications: seedApplicants(), conversations: [], invoiceSeq: {} };
      S.save();
    }
    st.market.conversations = st.market.conversations || [];
    st.market.invoiceSeq = st.market.invoiceSeq || {};
    return st.market;
  }
  function save() { var ok = S.save(); notify(); return ok; }
  var listeners = [];
  function onChange(fn) { listeners.push(fn); }
  function notify() { syncLegacy(); listeners.forEach(function (fn) { try { fn(); } catch (e) { if (root.console) console.error(e); } }); }

  function creatorName() { return (root.CH_AUTH && root.CH_AUTH.name && root.CH_AUTH.role === "creator") ? root.CH_AUTH.name : S.state.people.creator; }
  function businessName() { return S.state.people.business; }

  /* ---------- briefs ---------- */
  function briefs() { return m().briefs.filter(function (b) { return b.status === "open"; }); }
  function brief(id) { return m().briefs.filter(function (b) { return b.id === id; })[0] || null; }
  function bandOf(b) { return BANDS.filter(function (x) { return b.budgetMaxCents >= x.min && b.budgetMinCents <= x.max; }); }
  function budgetLabel(b) {
    var lo = S.fmt(b.budgetMinCents), hi = S.fmt(b.budgetMaxCents);
    return (b.budgetMinCents === b.budgetMaxCents ? lo : lo + "–" + hi) + " per video";
  }
  function totalLabel(b) {
    var lo = b.budgetMinCents * b.count, hi = b.budgetMaxCents * b.count;
    return lo === hi ? S.fmt(lo) : S.fmt(lo) + "–" + S.fmt(hi);
  }
  function usageLabel(b) {
    if (!b.usagePaid || !b.usageMonths) return "Organic only, no paid ads";
    return b.usageMonths === 1 ? "Paid ads, 1 month" : "Paid ads, " + b.usageMonths + " months";
  }
  function deadlineLabel(b) {
    var d = S.daysUntil(b.deadline);
    var nice = new Date(b.deadline + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return "Deliver by " + nice + (d != null && d >= 0 ? " (" + d + (d === 1 ? " day)" : " days)") : "");
  }
  function applicantCount(b) {
    return (b.baseApplicants || 0) + m().applications.filter(function (a) { return a.briefId === b.id && a.status !== "withdrawn"; }).length;
  }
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
    var months = parseInt(f.usageMonths, 10) || 0;
    var b = {
      id: S.uid("brief"), brand: f.brand, verified: false, niche: f.niche, title: f.title, hook: f.hook || "",
      budgetMinCents: min, budgetMaxCents: max, count: count, deliverables: f.deliverables, deadline: f.deadline,
      usageMonths: months, usagePaid: months > 0, channels: f.channels || "", payTerms: f.payTerms, format: f.format || "",
      shots: f.shots || "", banned: f.banned || "", shipping: f.shipping || "", version: 1, createdOn: S.today(), status: "open",
      baseApplicants: 0, sample: false, businessLocal: true, contactEmail: f.email || ""
    };
    m().briefs.unshift(b);
    /* The business's own Command Center campaign, linked to the public brief. */
    var c = { id: S.uid("camp"), name: b.title, status: "Active", objective: b.hook, product: "", audience: b.niche, requirements: b.deliverables + (b.format ? " · " + b.format : ""),
      budgetCents: max * count, hiringTarget: 1, deliverableQty: count, deadline: b.deadline, shipping: b.shipping, feedId: b.id };
    S.state.business.campaigns.unshift(c); b.ccId = c.id;
    save();
    return { ok: true, brief: b };
  }

  /* ---------- applications ---------- */
  function applications(briefId) { return m().applications.filter(function (a) { return a.briefId === briefId && a.status !== "withdrawn"; }); }
  function myApplication(briefId) { return m().applications.filter(function (a) { return a.briefId === briefId && a.creatorLocal && a.status !== "withdrawn"; })[0] || null; }
  function myApplications() { return m().applications.filter(function (a) { return a.creatorLocal && a.status !== "withdrawn"; }); }
  function termsFromBrief(b, askCents, extra) {
    var t = Object.assign(root.CCDeals ? root.CCDeals.emptyTerms() : {}, {
      deliverables: b.count + (b.count === 1 ? " video" : " videos") + (b.deliverables ? " · " + b.deliverables : ""),
      feeCents: askCents * b.count, deadline: b.deadline, usagePaid: !!b.usagePaid, usageOrganic: true,
      usageMonths: b.usagePaid ? b.usageMonths : 0, channels: b.channels || "",
      paymentDueDays: /approval\b/.test(b.payTerms) && /^Paid on/.test(b.payTerms) ? 0 : (parseInt(String(b.payTerms).match(/\d+/), 10) || 7)
    });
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
      note: note, status: "applied", createdOn: S.today(), sample: false, shortlisted: false, dealId: "" };
    /* The deal record both sides work from. The application's terms are version 1, proposed by the creator. */
    var d = S.newDeal({ title: b.title, creatorName: a.creatorName, creatorLocal: true, businessName: b.brand, businessLocal: !!b.businessLocal, campaignId: b.ccId || "", origin: "application" });
    d.feedId = b.id; d.applicationId = a.id;
    S.propose(d, termsFromBrief(b, ask), "creator", false);
    d.messages = [{ at: S.nowStamp(), by: "creator", text: note }];
    S.state.deals.unshift(d);
    a.dealId = d.id;
    m().applications.unshift(a);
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
    return { id: "", name: a.creatorName || "Creator", full: a.creatorName || "Creator", niches: [], rate: Math.round(a.askCents / 100), turn: a.turnaroundDays || 0, views: "No history yet", onTime: null, resp: "", bio: "Applied from this device.", grad: "var(--aqua-600)", clips: [] };
  }
  function quote(a, b) {
    var fee = a.askCents * b.count, usage = 0, m2 = /\+\$(\d+)/.exec(a.usageOk || "");
    if (b.usagePaid && /Organic only/.test(a.usageOk) && m2) usage = parseInt(m2[1], 10) * 100 * b.count;
    return { feeCents: fee, usageFeeCents: usage, totalCents: fee + usage };
  }
  function shortlist(appId, on) {
    var a = m().applications.filter(function (x) { return x.id === appId; })[0]; if (!a) return;
    a.shortlisted = !!on; save();
  }
  function decline(appId) {
    var a = m().applications.filter(function (x) { return x.id === appId; })[0]; if (!a) return;
    a.status = "declined"; a.shortlisted = false;
    var d = a.dealId && S.state.deals.filter(function (x) { return x.id === a.dealId; })[0];
    if (d && !S.agreed(d)) { d.closed = "cancelled"; d.closedReason = "Application declined"; S.log(d, "business", "Declined the application"); }
    save();
  }
  /* Send an offer to an applicant. For an applicant on this device the offer becomes a new
     version on their existing deal (or an acceptance when the terms are the same); for anyone
     else it starts a new deal record with version 1 proposed by the business. */
  function sendOffer(appId, o) {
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
      d = S.newDeal({ title: b.title, creatorName: c.full || c.name, creatorLocal: !!a.creatorLocal, businessName: b.brand, businessLocal: true, campaignId: b.ccId || "", origin: "application" });
      d.feedId = b.id; d.applicationId = a.id;
      S.propose(d, terms, "business", false);
      S.state.deals.unshift(d);
      a.dealId = d.id;
    }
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
      return d.creator.name + (p.email ? " · " + p.email : " · no email on the creator profile yet");
    }
    var bp = S.state.business.profile || {};
    return d.business.name + (bp.email ? " · " + bp.email : " · no email on the business profile yet");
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
  function sampleMessages(convoId) { var s = m().sampleMsgs = m().sampleMsgs || {}; return (s[convoId] = s[convoId] || []); }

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
      apps: applicantCount(b), deliverables: b.count + (b.count === 1 ? " video" : " videos") + " · " + b.deliverables, creatorId: "", mine: !!b.businessLocal, ccId: b.ccId || "", sample: !!b.sample };
  }
  function legacyApplication(a) {
    return { id: a.id, campId: a.briefId, creatorId: a.creatorId || "", creatorName: a.creatorName || "", note: a.note, ask: Math.round(a.askCents / 100),
      status: a.status === "declined" ? "Declined" : a.shortlisted ? "Shortlisted" : a.status === "offered" ? "Offer sent" : "New", demoOwner: !!a.creatorLocal, dealId: a.dealId };
  }
  function syncLegacy() {
    if (legacyCamps) { var c = briefs().map(legacyCampaign); legacyCamps.length = 0; Array.prototype.push.apply(legacyCamps, c); }
    if (legacyApps) { var a = m().applications.filter(function (x) { return x.status !== "withdrawn"; }).map(legacyApplication); legacyApps.length = 0; Array.prototype.push.apply(legacyApps, a); }
  }
  function bindLegacy(camps, apps) { legacyCamps = camps; legacyApps = apps; syncLegacy(); }

  /* Add the professional creators to the directory once, before any view renders. */
  function extendCreators(list) {
    EXTRA_CREATORS.forEach(function (c) { if (!list.some(function (x) { return x.id === c.id; })) list.push(c); });
    return list;
  }

  /* Another tab on this device changed the store: reload and redraw. */
  root.addEventListener && root.addEventListener("storage", function (e) { if (e.key === S.KEY) { S.load(); m(); notify(); } });

  root.Market = {
    NICHES: NICHES, BANDS: BANDS, state: m, save: save, onChange: onChange, notify: notify,
    briefs: briefs, brief: brief, filter: filter, postBrief: postBrief, bandOf: bandOf,
    budgetLabel: budgetLabel, totalLabel: totalLabel, usageLabel: usageLabel, deadlineLabel: deadlineLabel, applicantCount: applicantCount,
    applications: applications, myApplication: myApplication, myApplications: myApplications, apply: apply, withdraw: withdraw,
    creatorOf: creatorOf, quote: quote, shortlist: shortlist, decline: decline, sendOffer: sendOffer, termsFromBrief: termsFromBrief,
    consent: consent, shareContact: shareContact, contactFor: contactFor,
    conversation: conversation, conversationById: conversationById, addMessage: addMessage, sampleMessages: sampleMessages,
    nextInvoiceNumber: nextInvoiceNumber, bindLegacy: bindLegacy, extendCreators: extendCreators, creatorName: creatorName, businessName: businessName,
    _seedBriefs: seedBriefs
  };
})(typeof window !== "undefined" ? window : globalThis);
