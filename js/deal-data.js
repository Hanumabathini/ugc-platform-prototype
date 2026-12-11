/* CreatorsHire Deal Room v2: the ONE data module.

   Every Deal Room read and write goes through window.DealData. Today it sits
   on the per-account namespaced localStorage stores (CCStore for deals and
   workspace data, Market for briefs and applications). When Supabase lands,
   only this file changes: the pages call DealData, never localStorage.

   Rules this module enforces (see creator-hub-notes/dashboard-research.md):
   - One shared pipeline both desks read: Offered, In progress, Submitted,
     In revision, Approved, Invoiced, Paid. Derived from the record, never typed.
   - Formal submit starts the review clock. If the business stays silent past
     the review window, the CONTENT is auto-approved. Money never moves: the
     auto-approval only starts the invoice due date.
   - The review window can be extended once, by a capped number of days.
   - Delivery deadlines change only by a mutual request (new date + reason);
     the other side approves or declines. Unanswered requests expire after
     7 days and the original date stands. Nothing changes unilaterally.
   - Revision feedback must be written; the round cap comes from the
     Handshake (brief default), extra rounds are out of scope.
   - Usage-rights clock starts on approval; 30/60/90-day reminders; perpetual
     organic rights never trigger an expiry workflow.
   - Exclusivity locks flag overlapping categories across a creator's deals.
   - Payment is tracked, never collected: invoice sent, marked paid by the
     business, confirmed received by the creator, overdue.
   - Sample walkthrough records are labelled and excluded from "your" figures.

   Supabase schema this module would map to (one table per collection, all
   rows carry the participant account ids and are guarded by RLS so only the
   two parties of a deal (plus the business's seats) can read them):
     deals(id, brief_id, business_account, creator_account, title, created_at, closed, closed_reason, sample)
     deal_versions(deal_id, n, proposed_by, proposed_at, terms jsonb, creator_accepted_at, business_accepted_at)
       terms: currency, fee_cents, usage_fee_cents, deposit_cents, payment_due_days, payment_rail,
              timezone, ship_by, first_cut_by, deadline, final_approval_by, review_days, revisions_included,
              usage_organic, usage_paid, usage_months, usage_perpetual, channels, exclusivity_months,
              exclusivity_category, billing_country, eligible_region, audience, language
     deal_messages(deal_id, author_account, body, created_at)          -- deal-scoped chat
     deal_events(deal_id, actor_account, kind, text, created_at)       -- the timeline
     deal_extensions(id, deal_id, kind, requested_by, from_date, to_date, reason, status, decided_by, decided_at)
     deal_deliveries(deal_id, n, ref, note, submitted_at, review_due, status, feedback, decided_by, decided_at, auto_approved)
     deal_invoices(id, deal_id, number, kind, amount_cents, currency, tax_bp, due_on, rail, issued_on,
                   reported_paid_on, reported_ref, receipt_ref, confirmed_on)
     deal_concepts(deal_id, n, body jsonb, shared_at, status, decided_by)  -- creator studio, private until shared
     concept_comments(deal_id, concept_n, author, field, body, created_at)
     share_links(token, deal_id, concept_n, mode, expires_at, revoked_at)
     work_cards(deal_id, text jsonb, creator_consent_at, business_consent_at)
     workspace_members(business_account, member_email, name, role)     -- owner | reviewer | approver
     workspace_settings(account, currency, timezone, reminder_windows int[], review_days, notify jsonb)
     notification_reads(account, notification_key, read_at), deal_mutes(account, deal_id)
     creator_library(account, kind, body jsonb)                          -- saved hooks and templates
     reports(id, reporter_account, target_kind, target_id, reason, created_at) */

(function (root) {
  "use strict";

  var S = root.CCStore;
  if (!S) return;

  var STAGES = [
    { key: "offered", label: "Offered" },
    { key: "progress", label: "In progress" },
    { key: "submitted", label: "Submitted" },
    { key: "revision", label: "In revision" },
    { key: "approved", label: "Approved" },
    { key: "invoiced", label: "Invoiced" },
    { key: "paid", label: "Paid" }
  ];

  var RAILS = [["wise", "Wise"], ["ach", "ACH bank transfer"], ["wire", "International wire"], ["stripe", "Stripe invoice"], ["upi", "UPI or local transfer"], ["paypal", "PayPal"], ["other", "Other, agreed in chat"]];

  var CURRENCIES = ["USD", "EUR", "GBP", "INR", "CAD", "AUD", "SGD", "AED", "BRL", "MXN"];

  var ROLES = [
    ["owner", "Hiring Owner", "Posts briefs, sends offers, signs the Handshake, records payments and manages the team."],
    ["approver", "Final Approver", "Approves delivered work and concepts as final. Can also request revisions."],
    ["reviewer", "Reviewer", "Comments and requests revisions with written feedback. Cannot approve or sign."]
  ];

  /* Which workspace roles may do what on the business side. Creators act for themselves. */
  var PERMS = {
    "post-brief": ["owner"], "send-offer": ["owner"], "sign": ["owner"], "shortlist": ["owner", "approver", "reviewer"],
    "request-revision": ["owner", "approver", "reviewer"], "approve": ["owner", "approver"], "comment": ["owner", "approver", "reviewer"],
    "record-payment": ["owner"], "extend": ["owner", "approver"], "team": ["owner"], "settings": ["owner"]
  };

  var DEFAULTS = {
    currency: "USD", timezone: guessTz(), reminderWindows: [30, 60, 90], reviewDays: 3, reviewExtensionDays: 7, revisionsIncluded: 2,
    deadlineReminderDays: 3, paymentDueDays: 30, paymentRail: "wise",
    notify: { submit: true, revision: true, deadline: true, review: true, invoice: true, usage: true, extension: true, messages: true },
    contact: { email: "", phone: "", handle: "" }
  };

  function guessTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) { return "UTC"; } }

  function side() {
    try { if (typeof root.CH_getRole === "function") return root.CH_getRole() === "brand" ? "business" : "creator"; } catch (e) {}
    return "creator";
  }

  function st() { if (!S.state) S.load(); return S.state; }

  function ws() {
    var s = st();
    if (!s.dealRoom || typeof s.dealRoom !== "object") s.dealRoom = {};
    var w = s.dealRoom;
    w.settings = Object.assign({}, DEFAULTS, w.settings || {});
    w.settings.notify = Object.assign({}, DEFAULTS.notify, (w.settings.notify || {}));
    w.settings.contact = Object.assign({}, DEFAULTS.contact, (w.settings.contact || {}));
    if (!Array.isArray(w.settings.reminderWindows)) w.settings.reminderWindows = DEFAULTS.reminderWindows.slice();
    if (!Array.isArray(w.team)) w.team = [];
    if (!w.notifRead || typeof w.notifRead !== "object") w.notifRead = {};
    if (!Array.isArray(w.reports)) w.reports = [];
    if (!Array.isArray(w.criteria)) w.criteria = [{ id: "fit", label: "Fits the brief" }, { id: "craft", label: "Production craft" }, { id: "rate", label: "Rate within budget" }];
    if (!w.scores || typeof w.scores !== "object") w.scores = {};
    if (!w.library || typeof w.library !== "object") w.library = {};
    if (!Array.isArray(w.library.hooks)) w.library.hooks = [];
    if (!Array.isArray(w.library.templates)) w.library.templates = [];
    if (!w.toasts) w.toasts = [];
    return w;
  }

  function save() { return S.save(); }

  /* ---------- people, team and permissions ---------- */

  function me() {
    var n = S.displayName(side()) || "";
    try { if (!n && root.CH_IDENTITY && root.CH_IDENTITY.name) n = root.CH_IDENTITY.name; } catch (e) {}
    return n || (side() === "business" ? "You" : "You");
  }

  function team() {
    var w = ws();
    if (!w.team.some(function (m) { return m.role === "owner"; })) {
      var email = ""; try { email = (root.CH_AUTH && root.CH_AUTH.user && root.CH_AUTH.user.email) || ""; } catch (e) {}
      w.team.unshift({ id: "me", name: S.displayName("business") || "You", email: email, role: "owner", you: true });
    }
    return w.team;
  }

  function acting() { var w = ws(), t = team(); return t.filter(function (m) { return m.id === w.acting; })[0] || t.filter(function (m) { return m.you; })[0] || t[0]; }

  function setActing(id) { ws().acting = id; save(); }

  function addMember(o) {
    var name = String(o.name || "").trim(), email = String(o.email || "").trim(), role = o.role;
    if (!name) return { ok: false, msg: "Add the person's name." };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, msg: "Enter a work email like name@company.com." };
    if (!ROLES.some(function (r) { return r[0] === role; })) return { ok: false, msg: "Pick a role." };
    if (team().some(function (m) { return m.email.toLowerCase() === email.toLowerCase(); })) return { ok: false, msg: email + " is already on the team." };
    team().push({ id: S.uid("seat"), name: name, email: email, role: role });
    save(); return { ok: true };
  }

  function setRole(id, role) {
    var m = team().filter(function (x) { return x.id === id; })[0]; if (!m) return { ok: false, msg: "Member not found." };
    if (m.role === "owner" && role !== "owner" && team().filter(function (x) { return x.role === "owner"; }).length < 2) return { ok: false, msg: "Keep at least one Hiring Owner." };
    m.role = role; save(); return { ok: true };
  }

  function removeMember(id) {
    var m = team().filter(function (x) { return x.id === id; })[0]; if (!m) return { ok: false, msg: "Member not found." };
    if (m.you) return { ok: false, msg: "You cannot remove yourself." };
    if (m.role === "owner" && team().filter(function (x) { return x.role === "owner"; }).length < 2) return { ok: false, msg: "Keep at least one Hiring Owner." };
    ws().team = team().filter(function (x) { return x.id !== id; }); if (ws().acting === id) ws().acting = ""; save(); return { ok: true };
  }

  function roleLabel(r) { var f = ROLES.filter(function (x) { return x[0] === r; })[0]; return f ? f[1] : r; }

  /* can(action): creators may do creator actions; on the business side the
     acting seat's role decides. Returns "" when allowed, or the reason. */
  function can(action, role) {
    role = role || side();
    if (role !== "business") return "";
    var a = acting(), allowed = PERMS[action];
    if (!allowed || allowed.indexOf(a.role) > -1) return "";
    return "You are acting as " + a.name + ", a " + roleLabel(a.role) + ". " + (action === "approve" ? "Only a Final Approver or Hiring Owner can approve." : "Only a " + allowed.map(roleLabel).join(" or ") + " can do this.");
  }

  /* The names on new deal records come from the signed-in account: the
     business side uses the company_name given at sign-up (Market.businessName
     reads user_metadata), the creator side the person's full name. */
  function syncIdentity() {
    var s = st(), changed = false, biz = "", cr = "";
    try { if (root.Market && typeof root.Market.businessName === "function") biz = root.Market.businessName(); } catch (e) {}
    try { if (typeof root.pfIdentity === "function") { var id = root.pfIdentity(); cr = (id && id.name) || ""; if (!biz && id && id.company) biz = id.company; } } catch (e) {}
    if (biz && s.people.business !== biz) { s.people.business = biz; changed = true; }
    if (cr && s.people.creator !== cr) { s.people.creator = cr; changed = true; }
    if (changed && S.accountId && S.accountId()) save();
    return { business: s.people.business, creator: s.people.creator };
  }

  /* Sample walkthrough: labelled sample records are shown only while this is
     on, and never count toward any figure. Kept per tab session. */
  function sampleMode(on) {
    try {
      if (on === true || on === false) root.sessionStorage.setItem("creatorhub.dr.sample", on ? "1" : "");
      return root.sessionStorage.getItem("creatorhub.dr.sample") === "1";
    } catch (e) { return false; }
  }

  /* ---------- settings ---------- */

  function settings() { return ws().settings; }

  function saveSettings(patch) {
    var s = settings();
    if (patch.currency && CURRENCIES.indexOf(patch.currency) < 0) return { ok: false, msg: "Pick a currency from the list." };
    if (patch.timezone) { try { new Intl.DateTimeFormat("en-US", { timeZone: patch.timezone }); } catch (e) { return { ok: false, msg: "That time zone is not recognised. Use a name like America/Chicago." }; } }
    if (patch.reviewDays != null && !(patch.reviewDays >= 1 && patch.reviewDays <= 14)) return { ok: false, msg: "Review window: 1 to 14 days." };
    if (patch.revisionsIncluded != null && !(patch.revisionsIncluded >= 0 && patch.revisionsIncluded <= 5)) return { ok: false, msg: "Included revision rounds: 0 to 5." };
    Object.keys(patch).forEach(function (k) { if (k === "notify" || k === "contact") Object.assign(s[k], patch[k]); else s[k] = patch[k]; });
    save(); return { ok: true };
  }

  /* ---------- formatting: currency and time zone ---------- */

  function money(cents, cur) {
    cur = cur || settings().currency || "USD";
    var v = (Number(cents) || 0) / 100;
    try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur, minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v); }
    catch (e) { return cur + " " + v.toFixed(2); }
  }

  function tzShort(tz, iso) {
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date((iso || S.today()) + "T12:00:00Z"));
      var p = parts.filter(function (x) { return x.type === "timeZoneName"; })[0]; return p ? p.value : tz;
    } catch (e) { return tz || "UTC"; }
  }

  function tzCity(tz) { return String(tz || "UTC").split("/").pop().replace(/_/g, " "); }
  /* "Chicago time", but plain "UTC" rather than "UTC time". */
  function tzName(tz) { var c = tzCity(tz); return c === "UTC" ? c : c + " time"; }

  /* A due date stamped with its time zone: "Dec 24, 2026, end of day, Chicago time (CST)". */
  function due(iso, tz) {
    if (!iso) return "Not set";
    tz = tz || settings().timezone;
    var d = new Date(iso + "T12:00:00");
    var city = tzCity(tz), abbr = tzShort(tz, iso);
    /* "UTC" is both the city and the abbreviation: say it once, not "UTC time (UTC)". */
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + ", end of day " + (city === abbr ? abbr : city + " time (" + abbr + ")");
  }

  function shortDate(iso) { if (!iso) return "—"; return new Date(iso.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }); }

  /* ---------- deals ---------- */

  function all(opts) {
    opts = opts || {};
    var s = side();
    return S.dealsFor(s).filter(function (d) { return opts.includeSample ? true : !d.sample; });
  }

  function samples() { return S.dealsFor(side()).filter(function (d) { return d.sample; }); }

  function deal(id) { return st().deals.filter(function (d) { return d.id === id; })[0] || null; }

  function terms(d) { var a = S.agreed(d), c = S.current(d); return (a || c || {}).terms || {}; }

  function cur(d) { return terms(d).currency || settings().currency; }

  function tz(d) { return terms(d).timezone || settings().timezone; }

  function counterpart(d, viewer) { return d[S.other(viewer || side())].name; }

  /* The shared pipeline stage, derived from the record. */
  function stage(d) {
    var k = S.status(d).key, m = S.money(d), i;
    if (k === "cancelled" || k === "disputed") return { key: k, label: S.status(d).label, idx: -1 };
    if (k === "draft" || k === "proposal") i = 0;
    else if (k === "production") i = 1;
    else if (k === "review") i = 2;
    else if (k === "revisions") i = 3;
    else if (k === "completed") i = 6;
    else if (k === "payment") i = d.invoices.length ? (m.open || m.reported ? 5 : 4) : 4;
    else i = 1;
    return { key: STAGES[i].key, label: STAGES[i].label, idx: i };
  }

  function daysInStage(d) {
    var since = (d.stageSince && d.stageSince.key === stage(d).key) ? d.stageSince.on : (d.createdOn || S.today());
    return Math.max(0, -S.daysUntil(since));
  }

  /* Who the deal is waiting on right now: "you" | "them" | "" (done). */
  function waitingOn(d, viewer) {
    viewer = viewer || side();
    var p = S.pending(d), L = S.latestDraft(d), a = S.agreed(d), m = S.money(d), them = S.other(viewer);
    if (d.closed) return "";
    var ext = openExtension(d);
    if (ext && ext.by !== viewer) return "you";
    if (p) return p.accepted[viewer] ? "them" : "you";
    if (!a) return viewer === "business" ? "you" : "them";
    if (!L || L.status === "changes") return viewer === "creator" ? "you" : "them";
    if (L.status === "pending") return viewer === "business" ? "you" : "them";
    if (m.notInvoiced > 0) return viewer === "creator" ? "you" : "them";
    if (m.open > 0) return viewer === "business" ? "you" : "them";
    if (m.reported > 0) return viewer === "creator" ? "you" : "them";
    return "";
  }

  /* ---------- milestones, deadlines and extensions ---------- */

  function milestones(d) {
    var t = terms(d), a = S.agreed(d), L = S.latestDraft(d), appr = S.approvedOn(d), first = d.drafts[0], z = tz(d);
    var out = [];
    function add(key, label, date, done, doneOn) {
      if (!date) return;
      var n = S.daysUntil(date);
      out.push({ key: key, label: label, date: date, tz: z, done: !!done, doneOn: doneOn || "", overdue: !done && n < 0, daysLeft: n, dealId: d.id, title: d.title, who: counterpart(d) });
    }
    if (t.shipBy || (d.shipping && d.shipping.required && d.shipping.shipBy)) {
      /* A submitted draft means the product arrived, even if no one recorded the shipment. */
      var shipped = (d.shipping && d.shipping.shippedOn) || (first && first.submittedOn) || "";
      add("ship", "Product ships", t.shipBy || d.shipping.shipBy, !!shipped, shipped);
    }
    add("firstcut", "First cut due", t.firstCutBy, !!first, first && first.submittedOn);
    add("delivery", "Final delivery due", t.deadline, !!(L && (L.status === "pending" || L.status === "approved")) && !!a, L && L.submittedOn);
    var rv = reviewWindow(d);
    if (rv && rv.open) add("review", "Review window closes", rv.dueOn, false);
    add("approval", "Final approval by", t.finalApprovalBy, !!appr, appr);
    d.invoices.forEach(function (i) { add("invoice-" + i.id, "Invoice " + i.number + " due", i.dueOn, !!(i.reportedOn || i.confirmedOn), i.reportedOn || i.confirmedOn); });
    var r = rightsOf(d);
    if (r && r.end) add("usage", "Usage rights end", r.end, false);
    return out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  }

  function nextDeadline(d) { return milestones(d).filter(function (m) { return !m.done; })[0] || null; }

  function extensions(d) { if (!Array.isArray(d.extensions)) d.extensions = []; return d.extensions; }

  function openExtension(d) { return extensions(d).filter(function (x) { return x.kind === "delivery" && x.status === "pending"; })[0] || null; }

  /* Delivery-deadline extension: either side asks for a new date with a reason. */
  function requestExtension(d, by, to, reason, field) {
    field = field || "deadline";
    var a = S.agreed(d); if (!a) return { ok: false, msg: "Deadlines can be extended once both sides have signed the Handshake." };
    if (d.closed) return { ok: false, msg: "This collaboration is closed." };
    if (openExtension(d)) return { ok: false, msg: "There is already an extension request waiting for an answer." };
    var from = a.terms[field] || "";
    if (!to || to <= S.today()) return { ok: false, msg: "Pick a new date after today." };
    if (from && to <= from) return { ok: false, msg: "The new date must be after the current date, " + shortDate(from) + "." };
    if (String(reason || "").trim().length < 8) return { ok: false, msg: "Give a short reason (a sentence) so the other side can decide." };
    var x = { id: S.uid("ext"), kind: "delivery", field: field, by: by, requestedOn: S.today(), requestedAt: S.nowStamp(), from: from, to: to, reason: String(reason).trim(), status: "pending", decidedOn: "", decidedBy: "" };
    extensions(d).push(x);
    S.log(d, by, "Asked to move " + fieldLabel(field).toLowerCase() + " from " + shortDate(from) + " to " + shortDate(to) + ": " + x.reason);
    save(); return { ok: true, ext: x };
  }

  function fieldLabel(f) { return { deadline: "Final delivery", firstCutBy: "First cut", shipBy: "Ship date", finalApprovalBy: "Final approval" }[f] || f; }

  function decideExtension(d, id, viewer, approve, note) {
    var x = extensions(d).filter(function (e) { return e.id === id; })[0];
    if (!x || x.status !== "pending") return { ok: false, msg: "That request is no longer open." };
    if (x.by === viewer) return { ok: false, msg: "The other side decides on your request." };
    var block = can("extend", viewer); if (block) return { ok: false, msg: block };
    x.status = approve ? "approved" : "declined"; x.decidedOn = S.today(); x.decidedBy = viewer; x.note = String(note || "").trim();
    if (approve) {
      /* The agreed date changes in place on the binding version, and the change
         is kept in the extension history and on the timeline. Price, scope and
         rights are untouched, so no new Handshake version is needed. */
      var a = S.agreed(d); a.terms[x.field] = x.to;
      var p = S.pending(d); if (p && p.terms[x.field] === x.from) p.terms[x.field] = x.to;
      S.log(d, viewer, "Approved the new " + fieldLabel(x.field).toLowerCase() + " date: " + shortDate(x.to) + " (was " + shortDate(x.from) + ")");
    } else S.log(d, viewer, "Declined moving " + fieldLabel(x.field).toLowerCase() + " to " + shortDate(x.to) + ". The original date, " + shortDate(x.from) + ", stands" + (x.note ? ". " + x.note : ""));
    save(); return { ok: true };
  }

  function withdrawExtension(d, id, viewer) {
    var x = extensions(d).filter(function (e) { return e.id === id; })[0];
    if (!x || x.status !== "pending" || x.by !== viewer) return { ok: false, msg: "Only the person who asked can withdraw a request." };
    x.status = "withdrawn"; x.decidedOn = S.today(); S.log(d, viewer, "Withdrew the extension request"); save(); return { ok: true };
  }

  /* Review window: the business has reviewDays from a formal submission. One
     extension of reviewExtensionDays, once per deal. */
  function reviewWindow(d) {
    var L = S.latestDraft(d); if (!L || L.status !== "pending") return null;
    var t = terms(d), days = Number(t.reviewDays) || settings().reviewDays || 3;
    var ext = extensions(d).filter(function (x) { return x.kind === "review" && x.draft === L.n; })[0];
    var dueOn = S.addDays(L.submittedOn, days + (ext ? ext.days : 0));
    return { open: true, draft: L.n, dueOn: dueOn, daysLeft: S.daysUntil(dueOn), extended: !!ext, canExtend: !extensions(d).some(function (x) { return x.kind === "review"; }) };
  }

  function extendReview(d, viewer) {
    if (viewer !== "business") return { ok: false, msg: "Only the business can extend its review window." };
    var block = can("extend", viewer); if (block) return { ok: false, msg: block };
    var rw = reviewWindow(d); if (!rw) return { ok: false, msg: "No draft is waiting for review." };
    if (!rw.canExtend) return { ok: false, msg: "The review window can be extended once per collaboration, and that extension is used." };
    var days = settings().reviewExtensionDays || 7;
    extensions(d).push({ id: S.uid("ext"), kind: "review", by: "business", draft: rw.draft, days: days, requestedOn: S.today(), status: "approved" });
    S.log(d, "business", "Extended the review window for draft " + rw.draft + " by " + days + " days (one-time extension)");
    save(); return { ok: true };
  }

  /* ---------- the sweep: timers that run on every view ---------- */

  function sweep() {
    var changed = false;
    S.dealsFor(side()).forEach(function (d) {
      if (d.closed) return;
      var L = S.latestDraft(d), rw = reviewWindow(d);
      if (rw && rw.daysLeft < 0 && L) {
        L.status = "approved"; L.decidedOn = rw.dueOn; L.autoApproved = true;
        S.log(d, "business", "Draft " + L.n + " was approved automatically: the review window closed on " + shortDate(rw.dueOn) + " with no decision. Payment is not affected; the invoice clock starts from this date.");
        changed = true;
      }
      extensions(d).forEach(function (x) {
        if (x.kind === "delivery" && x.status === "pending" && S.daysUntil(S.addDays(x.requestedOn, 7)) < 0) {
          x.status = "expired"; x.decidedOn = S.today(); S.log(d, x.by === "creator" ? "business" : "creator", "Extension request expired after 7 days without an answer. The original date stands"); changed = true;
        }
      });
      var sk = stage(d).key;
      if (!d.stageSince || d.stageSince.key !== sk) { d.stageSince = { key: sk, on: S.today() }; changed = true; }
    });
    if (changed) save();
    return changed;
  }

  /* ---------- rights, renewals and exclusivity ---------- */

  function rightsOf(d) {
    var r = S.rights(d); if (!r) return null;
    var t = r.terms;
    if (t.usagePerpetual) return Object.assign({}, r, { end: "", daysLeft: null, label: r.start ? "Perpetual organic use" : r.label, perpetual: true });
    return r;
  }

  function renewals() {
    var wins = settings().reminderWindows.slice().sort(function (a, b) { return a - b; });
    var out = [];
    all().forEach(function (d) {
      var r = rightsOf(d); if (!r || !r.end || r.perpetual) return;
      var n = r.daysLeft, w = wins.filter(function (x) { return n <= x; })[0];
      if (n != null && n >= 0 && w) out.push({ deal: d, end: r.end, daysLeft: n, window: w });
      else if (n != null && n < 0 && n > -31) out.push({ deal: d, end: r.end, daysLeft: n, window: 0, expired: true });
    });
    return out.sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  }

  function exclusivityWindow(d) {
    var t = terms(d); if (!t.exclusivityMonths || !t.exclusivityCategory) return null;
    var r = S.rights(d), start = (r && r.start) || t.deadline || S.today();
    return { category: String(t.exclusivityCategory).trim().toLowerCase(), label: t.exclusivityCategory, start: start, end: S.addMonths(start, t.exclusivityMonths) };
  }

  /* Conflicts between a creator's exclusivity locks with different brands in the
     same category over overlapping windows. Proposed versions count too, so a
     conflict is flagged before anyone signs. */
  function conflicts(onlyDeal) {
    var list = S.dealsFor("creator").filter(function (d) { return !d.closed && !d.sample; });
    var out = [];
    list.forEach(function (a, i) {
      list.slice(i + 1).forEach(function (b) {
        if (a.business.name === b.business.name) return;
        var wa = exclusivityWindow(a), wb = exclusivityWindow(b); if (!wa || !wb || wa.category !== wb.category) return;
        if (wa.start <= wb.end && wb.start <= wa.end) {
          if (onlyDeal && onlyDeal.id !== a.id && onlyDeal.id !== b.id) return;
          out.push({ a: a, b: b, category: wa.label, from: wa.start > wb.start ? wa.start : wb.start, to: wa.end < wb.end ? wa.end : wb.end });
        }
      });
    });
    return out;
  }

  /* ---------- contact unlock and chat ---------- */

  var LEAK = /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})|(\+?\d[\d\s().-]{7,}\d)|(@[a-z0-9_.]{3,})|(https?:\/\/\S+)|(wa\.me|whatsapp|telegram|t\.me)/i;

  /* Contact details: locked until the Handshake is signed, then each side
     chooses to share its own (Market keeps the per-person consent). */
  function contact(d, viewer) {
    viewer = viewer || side();
    var M = root.Market;
    if (M && typeof M.contactFor === "function") return M.contactFor(d, viewer);
    return S.agreed(d) ? { shown: false, why: "Contact sharing is not available." } : { shown: false, why: "Contact details unlock when both sides sign the Digital Handshake." };
  }

  function shareContact(d, viewer, on) {
    var M = root.Market;
    if (!M || typeof M.shareContact !== "function") return { ok: false, msg: "Contact sharing is not available." };
    return M.shareContact(d, viewer, on);
  }

  function sharing(d, viewer) { return !!(d.consent && d.consent[viewer || side()]); }

  function messages(d) { if (!Array.isArray(d.messages)) d.messages = []; return d.messages; }

  function send(d, by, text) {
    text = String(text || "").trim();
    if (!text) return { ok: false, msg: "Write a message first." };
    if (text.length > 2000) return { ok: false, msg: "Keep messages under 2,000 characters." };
    if (!S.agreed(d) && LEAK.test(text)) return { ok: false, msg: "Contact details, handles and links stay out of chat until the Handshake is signed. Remove them and send again." };
    messages(d).push({ at: S.nowStamp(), by: by, text: text });
    d.seen = d.seen || {}; d.seen[by] = d.seen[by] || {}; d.seen[by].msg = S.nowStamp();
    save(); return { ok: true };
  }

  function unread(d, viewer) {
    viewer = viewer || side();
    var last = (d.seen && d.seen[viewer] && d.seen[viewer].msg) || "";
    return messages(d).filter(function (m) { return m.by !== viewer && m.at > last; }).length;
  }

  function markRead(d, viewer) { d.seen = d.seen || {}; d.seen[viewer] = d.seen[viewer] || {}; d.seen[viewer].msg = S.nowStamp(); save(); }

  /* Chat feed: messages plus the formal events that belong in the conversation
     (versions sent, accepted, extension requests, deliveries), in time order. */
  function feed(d) {
    var items = messages(d).map(function (m) { return { at: m.at, kind: "msg", by: m.by, text: m.text }; });
    d.versions.forEach(function (v) { items.push({ at: v.proposedAt || (v.proposedOn + "T09:00:00.000Z"), kind: "version", by: v.proposedBy, v: v }); });
    extensions(d).filter(function (x) { return x.kind === "delivery"; }).forEach(function (x) { items.push({ at: x.requestedAt || (x.requestedOn + "T10:00:00.000Z"), kind: "extension", by: x.by, x: x }); });
    d.drafts.forEach(function (x) { items.push({ at: x.submittedAt || (x.submittedOn + "T11:00:00.000Z"), kind: "delivery", by: "creator", draft: x }); });
    return items.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
  }

  function muted(d, viewer) { return !!(d.mute && d.mute[viewer || side()]); }

  function setMute(d, viewer, on) { d.mute = d.mute || {}; d.mute[viewer] = !!on; save(); }

  /* ---------- payments ---------- */

  function payState(i) {
    if (i.confirmedOn) return { key: "received", label: "Received", tone: "completed" };
    if (i.reportedOn) return { key: "paid", label: "Marked paid", tone: "review" };
    if (i.dueOn && S.daysUntil(i.dueOn) < 0) return { key: "overdue", label: "Overdue", tone: "warn" };
    return { key: "sent", label: "Invoice sent", tone: "" };
  }

  function invoices(opts) {
    var out = [];
    all(opts).forEach(function (d) { d.invoices.forEach(function (i) { out.push({ deal: d, inv: i, state: payState(i), currency: i.currency || cur(d) }); }); });
    return out.sort(function (a, b) { return (a.inv.dueOn || "") < (b.inv.dueOn || "") ? -1 : 1; });
  }

  /* ---------- creator studio: private concept drafts ---------- */

  function studio(d) {
    d.studio = d.studio || {};
    if (!Array.isArray(d.studio.versions)) d.studio.versions = [];
    if (!d.studio.working) d.studio.working = blankConcept();
    if (!Array.isArray(d.studio.links)) d.studio.links = [];
    return d.studio;
  }

  function blankConcept() { return { hooks: [{ id: S.uid("h"), text: "" }, { id: S.uid("h"), text: "" }], beats: [], shots: [], cta: "", captions: "", onScreen: "", notes: "", deliverable: "" }; }

  function saveWorking(d, body) { var s = studio(d); s.working = body; s.savedAt = S.nowStamp(); save(); return { ok: true }; }

  /* Snapshot the working draft as version n. Private until shared. */
  function snapshot(d, label) {
    var s = studio(d), w = s.working;
    var filled = (w.hooks || []).some(function (h) { return String(h.text).trim(); }) || (w.beats || []).length || (w.shots || []).length || String(w.cta || "").trim();
    if (!filled) return { ok: false, msg: "Add at least one hook, beat, shot or CTA before saving a version." };
    var v = { n: s.versions.length + 1, body: JSON.parse(JSON.stringify(w)), savedAt: S.nowStamp(), label: String(label || "").trim(), shared: false, sharedAt: "", status: "private", comments: [], decision: null };
    s.versions.push(v); save(); return { ok: true, v: v };
  }

  function shareConcept(d, n) {
    var s = studio(d), v = s.versions.filter(function (x) { return x.n === n; })[0];
    if (!v) return { ok: false, msg: "Save a version first." };
    if (v.shared) return { ok: false, msg: "Version " + n + " is already shared." };
    if (s.versions.some(function (x) { return x.shared && x.status === "review"; })) return { ok: false, msg: "Another concept is still waiting for review. Wait for a decision first." };
    v.shared = true; v.sharedAt = S.nowStamp(); v.status = "review";
    S.log(d, "creator", "Shared concept version " + n + " for review before filming");
    save(); return { ok: true };
  }

  function conceptComment(d, n, by, field, text) {
    var v = studio(d).versions.filter(function (x) { return x.n === n; })[0];
    if (!v || !v.shared) return { ok: false, msg: "Comments open once the creator shares this version." };
    text = String(text || "").trim(); if (!text) return { ok: false, msg: "Write a comment first." };
    if (by === "business") { var b = can("comment", by); if (b) return { ok: false, msg: b }; }
    v.comments.push({ id: S.uid("c"), by: by, field: field || "general", text: text, at: S.nowStamp(), author: by === "business" ? acting().name : d.creator.name });
    save(); return { ok: true };
  }

  function conceptDecision(d, n, viewer, approve, feedback) {
    var v = studio(d).versions.filter(function (x) { return x.n === n; })[0];
    if (!v || v.status !== "review") return { ok: false, msg: "This concept is not waiting for review." };
    var block = can(approve ? "approve" : "request-revision", viewer); if (block) return { ok: false, msg: block };
    if (!approve && String(feedback || "").trim().length < 10) return { ok: false, msg: "Write what needs to change (at least a sentence) so the creator can act on it." };
    var cap = (terms(d).revisionsIncluded != null ? terms(d).revisionsIncluded : settings().revisionsIncluded);
    var used = studio(d).versions.filter(function (x) { return x.status === "changes"; }).length;
    if (!approve && used >= cap + 1) return { ok: false, msg: "The concept stage has used its " + (cap + 1) + " review rounds. Approve it, or agree a change in the Handshake." };
    v.status = approve ? "approved" : "changes"; v.decision = { by: viewer, at: S.nowStamp(), who: acting().name, feedback: String(feedback || "").trim() };
    S.log(d, "business", approve ? "Approved concept version " + n + ". Filming can start." : "Asked for changes to concept version " + n + ": " + v.decision.feedback);
    save(); return { ok: true };
  }

  function createLink(d, n, mode, days) {
    var v = studio(d).versions.filter(function (x) { return x.n === n; })[0];
    if (!v || !v.shared) return { ok: false, msg: "Share the version with the brand before creating an outside link." };
    if (["read", "comment"].indexOf(mode) < 0) return { ok: false, msg: "Pick read-only or comment-only." };
    days = Math.max(1, Math.min(30, Number(days) || 7));
    var token = (S.uid("sl") + Math.random().toString(36).slice(2, 10)).replace(/_/g, "");
    var l = { token: token, n: n, mode: mode, createdOn: S.today(), expiresOn: S.addDays(S.today(), days), revoked: false };
    studio(d).links.push(l);
    S.log(d, "creator", "Created a " + (mode === "read" ? "read-only" : "comment-only") + " link to concept version " + n + ", expiring " + shortDate(l.expiresOn));
    save(); return { ok: true, link: l };
  }

  function revokeLink(d, token) { var l = studio(d).links.filter(function (x) { return x.token === token; })[0]; if (!l) return { ok: false }; l.revoked = true; S.log(d, "creator", "Revoked a concept share link"); save(); return { ok: true }; }

  function findLink(token) {
    var hit = null;
    st().deals.forEach(function (d) { ((d.studio || {}).links || []).forEach(function (l) { if (l.token === token) hit = { deal: d, link: l }; }); });
    if (!hit) return { ok: false, msg: "This link does not exist." };
    if (hit.link.revoked) return { ok: false, msg: "The creator revoked this link." };
    if (S.daysUntil(hit.link.expiresOn) < 0) return { ok: false, msg: "This link expired on " + shortDate(hit.link.expiresOn) + "." };
    hit.version = studio(hit.deal).versions.filter(function (x) { return x.n === hit.link.n; })[0];
    hit.ok = true; return hit;
  }

  function library() { return ws().library; }

  function saveHook(text, tags) {
    text = String(text || "").trim(); if (!text) return { ok: false, msg: "Write the hook first." };
    if (library().hooks.some(function (h) { return h.text.toLowerCase() === text.toLowerCase(); })) return { ok: false, msg: "That hook is already in your library." };
    library().hooks.unshift({ id: S.uid("lh"), text: text, tags: String(tags || "").trim(), savedOn: S.today() }); save(); return { ok: true };
  }

  function saveTemplate(name, body) {
    name = String(name || "").trim(); if (!name) return { ok: false, msg: "Name the template." };
    library().templates.unshift({ id: S.uid("lt"), name: name, beats: (body.beats || []).slice(), shots: (body.shots || []).slice(), cta: body.cta || "", savedOn: S.today() }); save(); return { ok: true };
  }

  function removeLibrary(kind, id) { var l = library(); l[kind] = l[kind].filter(function (x) { return x.id !== id; }); save(); return { ok: true }; }

  /* ---------- notifications (derived from real records) ---------- */

  function notifications() {
    var s = settings(), out = [], viewer = side(), read = ws().notifRead;
    function push(d, key, kind, text, href, when) {
      if (d && muted(d, viewer)) return;
      if (s.notify[kind] === false) return;
      out.push({ id: key, kind: kind, text: text, href: href, when: when || S.today(), read: !!read[key], dealId: d ? d.id : "" });
    }
    all().forEach(function (d) {
      var base = "#/deal-room/deals/" + d.id, L = S.latestDraft(d), rw = reviewWindow(d);
      if (L && L.status === "pending" && viewer === "business") push(d, d.id + ":sub:" + L.n, "submit", d.creator.name + " submitted draft " + L.n + " of " + d.title + ".", base + "/delivery", L.submittedOn);
      if (rw && viewer === "business" && rw.daysLeft <= 1) push(d, d.id + ":rw:" + rw.draft + ":" + rw.dueOn, "review", "Review window for " + d.title + " closes " + (rw.daysLeft <= 0 ? "today" : "tomorrow") + ". It auto-approves the content if no decision is made.", base + "/delivery", rw.dueOn);
      if (rw && viewer === "creator") push(d, d.id + ":rwc:" + rw.draft, "review", d.business.name + " is reviewing draft " + rw.draft + " until " + shortDate(rw.dueOn) + ".", base + "/delivery", L.submittedOn);
      if (L && L.status === "changes" && viewer === "creator") push(d, d.id + ":rev:" + L.n, "revision", d.business.name + " asked for changes on draft " + L.n + ".", base + "/delivery", L.decidedOn);
      if (L && L.autoApproved) push(d, d.id + ":auto:" + L.n, "review", "Draft " + L.n + " of " + d.title + " was approved automatically when the review window closed.", base + "/delivery", L.decidedOn);
      var ext = openExtension(d);
      if (ext && ext.by !== viewer) push(d, d.id + ":ext:" + ext.id, "extension", counterpart(d) + " asked to move " + fieldLabel(ext.field).toLowerCase() + " to " + shortDate(ext.to) + ".", base + "/timeline", ext.requestedOn);
      extensions(d).filter(function (x) { return x.kind === "delivery" && x.by === viewer && x.status !== "pending" && x.decidedOn; }).forEach(function (x) {
        push(d, d.id + ":extd:" + x.id, "extension", "Your extension request for " + d.title + " was " + x.status + ".", base + "/timeline", x.decidedOn);
      });
      milestones(d).forEach(function (m) {
        if (m.done || m.key === "usage" || m.key.indexOf("invoice") === 0) return;
        if (m.daysLeft != null && m.daysLeft >= 0 && m.daysLeft <= s.deadlineReminderDays) push(d, d.id + ":dl:" + m.key + ":" + m.date, "deadline", m.label + " for " + d.title + " " + (m.daysLeft === 0 ? "today" : "in " + m.daysLeft + " day" + (m.daysLeft === 1 ? "" : "s")) + ".", base + "/timeline", m.date);
        if (m.overdue) push(d, d.id + ":od:" + m.key + ":" + m.date, "deadline", m.label + " for " + d.title + " passed on " + shortDate(m.date) + ".", base + "/timeline", m.date);
      });
      d.invoices.forEach(function (i) {
        var ps = payState(i);
        if (ps.key === "overdue") push(d, d.id + ":inv-od:" + i.id, "invoice", "Invoice " + i.number + " for " + d.title + " is overdue (due " + shortDate(i.dueOn) + ").", base + "/payments", i.dueOn);
        if (ps.key === "sent" && viewer === "business") push(d, d.id + ":inv:" + i.id, "invoice", d.creator.name + " sent invoice " + i.number + ", due " + shortDate(i.dueOn) + ".", base + "/payments", i.issuedOn);
        if (ps.key === "paid" && viewer === "creator") push(d, d.id + ":paid:" + i.id, "invoice", d.business.name + " marked invoice " + i.number + " as paid. Confirm once it reaches you.", base + "/payments", i.reportedOn);
      });
      var un = unread(d, viewer);
      if (un) push(d, d.id + ":msg:" + messages(d).length, "messages", un + " unread message" + (un === 1 ? "" : "s") + " from " + counterpart(d) + ".", base + "/chat", S.today());
    });
    renewals().forEach(function (r) {
      push(r.deal, r.deal.id + ":use:" + r.window + ":" + r.end, "usage", r.expired ? "Usage rights for " + r.deal.title + " ended on " + shortDate(r.end) + "." : "Usage rights for " + r.deal.title + " end in " + r.daysLeft + " days (" + r.window + "-day reminder).", "#/deal-room/deals/" + r.deal.id + "/agreement", r.end);
    });
    if (viewer === "creator") conflicts().forEach(function (c) {
      push(null, "x:" + c.a.id + ":" + c.b.id, "usage", "Exclusivity conflict in " + c.category + ": " + c.a.business.name + " and " + c.b.business.name + " overlap from " + shortDate(c.from) + " to " + shortDate(c.to) + ".", "#/deal-room/usage-rights", c.from);
    });
    return out.sort(function (a, b) { return a.when < b.when ? 1 : a.when > b.when ? -1 : 0; });
  }

  function markNotif(id, on) { var r = ws().notifRead; if (on === false) delete r[id]; else r[id] = S.nowStamp(); save(); }

  function markAllNotifs() { notifications().forEach(function (n) { ws().notifRead[n.id] = S.nowStamp(); }); save(); }

  /* ---------- reports (trust) ---------- */

  function report(kind, id, reason, detail) {
    var reasons = ["Pay-to-apply or starter-kit fee", "Budget or scope missing or misleading", "Asks to move off-platform before the Handshake", "Impersonation or fake brand", "Harassment or unsafe request", "Other"];
    if (reasons.indexOf(reason) < 0) return { ok: false, msg: "Pick a reason." };
    if (ws().reports.some(function (r) { return r.kind === kind && r.id === id; })) return { ok: false, msg: "You already reported this. Our team reviews every report." };
    ws().reports.push({ rid: S.uid("rep"), kind: kind, id: id, reason: reason, detail: String(detail || "").trim().slice(0, 500), on: S.today() });
    try { if (typeof root.CH_ADMIN_LOG === "function") root.CH_ADMIN_LOG("report.create", "Reported " + kind + " " + id + ": " + reason); } catch (e) {}
    save(); return { ok: true };
  }

  /* ---------- applicants, criteria and shortlist export ---------- */

  function applicants() {
    var M = root.Market; if (!M) return [];
    var uid = M.currentUserId ? M.currentUserId() : "";
    var mine = M.state().briefs.filter(function (b) { return b.businessLocal && (b.ownerUid === uid || b.sample); });
    var out = [];
    mine.forEach(function (b) {
      M.applications(b.id).forEach(function (a) {
        var c = M.creatorOf(a) || {};
        var dl = a.dealId ? deal(a.dealId) : null;
        out.push({ app: a, brief: b, creator: c, name: c.full || c.name || a.creatorName || "Creator", deal: dl, sample: !!(a.sample || b.sample), score: score(a.id) });
      });
    });
    return out;
  }

  function criteria() { return ws().criteria; }

  function setCriteria(list) {
    var clean = list.map(function (l) { return String(l).trim(); }).filter(Boolean).slice(0, 6);
    if (!clean.length) return { ok: false, msg: "Keep at least one criterion." };
    ws().criteria = clean.map(function (l, i) { return { id: "c" + i + "_" + l.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20), label: l }; });
    save(); return { ok: true };
  }

  function setScore(appId, cid, v) { var s = ws().scores; s[appId] = s[appId] || {}; s[appId][cid] = Math.max(0, Math.min(3, Number(v) || 0)); save(); }

  function score(appId) { var s = ws().scores[appId] || {}; return criteria().reduce(function (t, c) { return t + (s[c.id] || 0); }, 0); }

  function scoreOf(appId, cid) { return (ws().scores[appId] || {})[cid] || 0; }

  function shortlistRows() {
    return applicants().filter(function (x) { return x.app.shortlisted; }).map(function (x) {
      var M = root.Market;
      return { name: x.name, brief: x.brief.title, ask: M ? S.fmt(x.app.askCents) + " per video" : "", turnaround: (x.app.turnaroundDays || "—") + " days", score: x.score + " of " + criteria().length * 3,
        criteria: criteria().map(function (c) { return c.label + ": " + scoreOf(x.app.id, c.id) + "/3"; }).join("; "), note: x.app.note || "", sample: x.sample };
    });
  }

  function shortlistCsv() {
    var rows = [["Creator", "Brief", "Rate", "Turnaround", "Score", "Criteria", "Application note", "Sample"]].concat(shortlistRows().map(function (r) { return [r.name, r.brief, r.ask, r.turnaround, r.score, r.criteria, r.note, r.sample ? "yes" : ""]; }));
    return rows.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\n") + "\n";
  }

  /* ---------- metrics for charts (real records only) ---------- */

  function monthKey(iso) { return String(iso || "").slice(0, 7); }

  function monthsBack(n) { var out = [], d = new Date(S.today() + "T12:00:00"); d.setDate(1); for (var i = n - 1; i >= 0; i--) { var x = new Date(d); x.setMonth(d.getMonth() - i); out.push(x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0")); } return out; }

  function filtered(f) {
    f = f || {};
    var from = f.range && f.range !== "all" ? S.addDays(S.today(), -Number(f.range)) : "";
    return all({ includeSample: !!f.sample }).filter(function (d) {
      if (f.brief && (d.feedId || d.jobPostId || "") !== f.brief) return false;
      if (f.who && counterpart(d) !== f.who) return false;
      if (f.stage && stage(d).key !== f.stage) return false;
      if (from && (d.createdOn || "") < from && !(d.invoices || []).some(function (i) { return (i.issuedOn || "") >= from; })) return false;
      return true;
    });
  }

  function metrics(f) {
    var list = filtered(f), primary = settings().currency, other = 0;
    var months = monthsBack(f && f.range === "365" || (f && f.range === "all") ? 12 : 6);
    var byMonth = months.map(function (m) { return { key: m, label: new Date(m + "-15T12:00:00").toLocaleDateString("en-US", { month: "short" }), contracted: 0, confirmed: 0, deals: [] }; });
    list.forEach(function (d) {
      var c = cur(d); if (c !== primary) { other++; return; }
      var a = S.agreed(d);
      if (a) { var on = a.accepted.creator > a.accepted.business ? a.accepted.creator : a.accepted.business; var b = byMonth.filter(function (x) { return x.key === monthKey(on); })[0]; if (b) { b.contracted += S.termsTotal(a.terms); b.deals.push(d.id); } }
      d.invoices.forEach(function (i) { if (!i.confirmedOn) return; var b2 = byMonth.filter(function (x) { return x.key === monthKey(i.confirmedOn); })[0]; if (b2) { b2.confirmed += i.amountCents; if (b2.deals.indexOf(d.id) < 0) b2.deals.push(d.id); } });
    });
    var byStage = STAGES.map(function (s) { var ds = list.filter(function (d) { return stage(d).key === s.key; }); return { key: s.key, label: s.label, count: ds.length, deals: ds.map(function (d) { return d.id; }) }; });
    var pay = { sent: 0, overdue: 0, paid: 0, received: 0, notInvoiced: 0, deals: { sent: [], overdue: [], paid: [], received: [], notInvoiced: [] } };
    list.forEach(function (d) {
      if (cur(d) !== primary) return;
      var m = S.money(d); if (m.notInvoiced) { pay.notInvoiced += m.notInvoiced; pay.deals.notInvoiced.push(d.id); }
      d.invoices.forEach(function (i) { var k = payState(i).key; pay[k] += i.amountCents; if (pay.deals[k].indexOf(d.id) < 0) pay.deals[k].push(d.id); });
    });
    var expiry = list.map(function (d) { var r = rightsOf(d); return r && r.end ? { id: d.id, title: d.title, who: counterpart(d), end: r.end, daysLeft: r.daysLeft } : null; }).filter(Boolean).sort(function (a, b) { return a.daysLeft - b.daysLeft; });
    return { deals: list, byMonth: byMonth, byStage: byStage, pay: pay, expiry: expiry, currency: primary, otherCurrency: other };
  }

  /* ---------- start a new deal with the same counterpart ---------- */

  function repeatTerms(d) {
    var t = JSON.parse(JSON.stringify(terms(d)));
    ["deadline", "firstCutBy", "shipBy", "finalApprovalBy"].forEach(function (k) { t[k] = ""; });
    t.deadline = S.addDays(S.today(), 21);
    return t;
  }

  /* ---------- toasts (short confirmations, announced politely) ---------- */

  function toast(msg) { ws().toasts.push(msg); }

  function takeToasts() { var w = ws(), t = w.toasts.slice(); w.toasts = []; return t; }

  root.DealData = {
    STAGES: STAGES, RAILS: RAILS, CURRENCIES: CURRENCIES, ROLES: ROLES, PERMS: PERMS, DEFAULTS: DEFAULTS,
    side: side, save: save, me: me, syncIdentity: syncIdentity, sampleMode: sampleMode, tzName: tzName,
    team: team, acting: acting, setActing: setActing, addMember: addMember, setRole: setRole, removeMember: removeMember, roleLabel: roleLabel, can: can,
    settings: settings, saveSettings: saveSettings,
    money: money, due: due, tzShort: tzShort, tzCity: tzCity, shortDate: shortDate,
    all: all, samples: samples, deal: deal, terms: terms, cur: cur, tz: tz, counterpart: counterpart,
    stage: stage, daysInStage: daysInStage, waitingOn: waitingOn,
    milestones: milestones, nextDeadline: nextDeadline, extensions: extensions, openExtension: openExtension,
    requestExtension: requestExtension, decideExtension: decideExtension, withdrawExtension: withdrawExtension, fieldLabel: fieldLabel,
    reviewWindow: reviewWindow, extendReview: extendReview, sweep: sweep,
    rights: rightsOf, renewals: renewals, exclusivityWindow: exclusivityWindow, conflicts: conflicts,
    contact: contact, shareContact: shareContact, sharing: sharing, messages: messages, send: send, unread: unread, markRead: markRead, feed: feed, muted: muted, setMute: setMute, LEAK: LEAK,
    payState: payState, invoices: invoices,
    studio: studio, blankConcept: blankConcept, saveWorking: saveWorking, snapshot: snapshot, shareConcept: shareConcept, conceptComment: conceptComment,
    conceptDecision: conceptDecision, createLink: createLink, revokeLink: revokeLink, findLink: findLink,
    library: library, saveHook: saveHook, saveTemplate: saveTemplate, removeLibrary: removeLibrary,
    notifications: notifications, markNotif: markNotif, markAllNotifs: markAllNotifs,
    report: report, applicants: applicants, criteria: criteria, setCriteria: setCriteria, setScore: setScore, score: score, scoreOf: scoreOf,
    shortlistRows: shortlistRows, shortlistCsv: shortlistCsv,
    metrics: metrics, filtered: filtered, repeatTerms: repeatTerms, toast: toast, takeToasts: takeToasts
  };
})(window);

/* ---------------------------------------------------------------------------
   DealData.live: the CONNECTED lane (Supabase project creator-hub-beta).

   Everything above is the browser-local demo store. This adapter is the real,
   shared record for the narrow hiring flow, read and written through the
   reviewed ugc-platform schema (supabase/migrations 20261203010000..061000):

     profiles, organizations, org_memberships   who you are and which brand you act for
     briefs + brief_versions                    a brief; every terms change is a new version
     applications, invitations                  creator interest; the brand's invitation
     agreement_versions + agreement_acceptances the Digital Handshake: immutable versions,
                                                both parties accept the exact terms_hash
     agreement_declines                         a creator's decline of one version
     contact_cards + contact_consents           contacts, released only after both accept
                                                the same version AND both consent
     delivery_submissions, delivery_reviews     V1, V2 ... never overwritten; approval
     work_history_entries, work_cards           private history; public card only with
                                                both approvals of the exact text
     payment_obligations / reports / receipts   owed, brand-reported, creator-confirmed:
                                                reported money is never counted as received
     messages                                   one conversation per brief and creator
     audit_events                               decision log (server-written, append-only)

   Row-level security decides what each account sees; the browser cannot widen
   it. Every write is a server function (rpc) that re-checks the caller's role
   and the record's state, so a stale or forged request fails on the server.

   Graceful fallback: when Supabase is not configured, the visitor is signed
   out, or the schema is unreachable, available() resolves false and the Deal
   Room keeps working on the local demo store above, clearly labelled.
   --------------------------------------------------------------------------- */
(function (root) {
  "use strict";

  var D = root.DealData = root.DealData || {};
  var cache = { ok: null, me: null };

  function client() { var A = root.CH_AUTH; return A && A.configured && A.client ? A.client : null; }

  function fail(error) {
    var e = new Error((error && (error.message || error.hint)) || "The server refused this request.");
    e.code = error && error.code; e.details = error && error.details; throw e;
  }
  function rows(p) { return p.then(function (r) { if (r.error) fail(r.error); return r.data || []; }); }
  function one(p) { return p.then(function (r) { if (r.error) fail(r.error); return r.data; }); }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Not connected.")); return one(c.rpc(name, args || {})); }
  function from(t) { return client().from(t); }

  /* Muse fixes: getSession() also comes back empty when the session exists but the auth server was too
     slow to refresh it. That is not "signed out": while this page has a signed-in user (CH_AUTH.user),
     an empty answer rejects with a CH_SESSION error, so the views say "couldn't load, try again" instead
     of "Sign in". Only a page with no signed-in user resolves null. */
  function sessionError(cause) {
    var e = new Error((root.CH_SESSION_TEXT || "The sign-in could not be confirmed. Try again.") + "");
    e.code = "CH_SESSION"; e.cause = cause; return e;
  }
  function signedInPage() { var A = root.CH_AUTH; return !!(A && A.user && !A.demo); }
  function session() {
    var c = client(); if (!c) return Promise.resolve(null);
    return c.auth.getSession().then(function (r) {
      var s = (r && r.data && r.data.session) || null;
      if (!s && signedInPage()) throw sessionError(r && r.error);
      return s;
    }, function (e) { if (signedInPage()) throw sessionError(e); return null; });
  }

  /* True when this browser can use the shared record: configured, signed in, schema answers. */
  function available(force) {
    if (cache.ok !== null && !force) return Promise.resolve(cache.ok);
    return session().then(function (s) {
      if (!s) { cache.reason = "signed-out"; return (cache.ok = false); }
      // A failure while signed in is "unreachable", not "signed out", and is not cached so Try again can recover.
      // Muse fixes: the my_deals answer is kept for the next deals() call (once, for 10 s), so opening the
      // Overview reads my_deals once instead of twice.
      return rpc("my_deals").then(function (rows) { cache.prefetched = { at: Date.now(), rows: rows }; cache.reason = null; return (cache.ok = true); }, function (e) { cache.reason = "unreachable"; cache.error = e; cache.ok = null; return false; });
    }, function (e) { cache.reason = "unreachable"; cache.error = e; cache.ok = null; return false; });
  }

  /* The signed-in account's profile, created on first use from signup metadata
     (accounts made before the profile trigger existed have none yet). */
  function me(force) {
    if (cache.me && !force) return Promise.resolve(cache.me);
    return session().then(function (s) {
      if (!s) throw new Error("Sign in to use connected deals.");
      var u = s.user, meta = u.user_metadata || {};
      return rows(from("profiles").select("id, account_type, display_name, headline").eq("id", u.id)).then(function (r) {
        if (r[0]) return r[0];
        var type = meta.role === "creator" ? "creator" : meta.role === "business" ? "business" : null;
        if (!type) { var e = new Error("Choose creator or business for this account first."); e.code = "no-role"; throw e; }
        var name = String(meta.full_name || u.email.split("@")[0]).trim().slice(0, 80) || "Member";
        return one(from("profiles").insert({ id: u.id, account_type: type, display_name: name }).select("id, account_type, display_name, headline").single());
      }).then(function (p) {
        cache.me = { id: u.id, email: u.email, companyHint: String(meta.company_name || "").trim(), profile: p, side: p.account_type };
        return cache.me;
      });
    });
  }

  /* Brands the signed-in business account belongs to (owner/admin/member/viewer).
     HC-03.06: the active workspace comes first (my_workspaces(), chosen on the server), so every
     view that acts for orgs[0] acts for the active workspace. */
  function orgs() {
    return me().then(function (m) {
      return rpc("my_workspaces").then(function (r) {
        return (r || []).map(function (x) { return { id: x.org_id, role: x.role, name: x.name, kind: x.kind, active: !!x.is_active }; });
      }, function () {
        return rows(from("org_memberships").select("role, org_id, organizations(id, name, kind)").eq("user_id", m.id)).then(function (r) {
          return r.map(function (x, i) { return { id: x.org_id, role: x.role, name: x.organizations && x.organizations.name, kind: x.organizations && x.organizations.kind, active: i === 0 }; });
        });
      });
    });
  }
  /* HC-03.06: the server refuses a workspace this account is not a member of. */
  function switchWorkspace(orgId) {
    return rpc("switch_workspace", { target_org: orgId }).then(function (r) {
      return (r || []).map(function (x) { return { id: x.org_id, role: x.role, name: x.name, kind: x.kind, active: !!x.is_active }; });
    });
  }
  function createOrg(name) { return rpc("create_organization", { org_name: name, org_kind: "brand" }); }

  /* Briefs: create (draft) then publish; open briefs are the marketplace projection. */
  function postBrief(orgId, terms) {
    return rpc("create_brief", { target_org: orgId, terms: terms }).then(function (id) {
      return rpc("set_brief_status", { target_brief: id, next_status: "open" }).then(function () { return id; });
    });
  }
  function openBriefs() { return rpc("open_briefs"); }
  /* HC-04.08: server-side filters, sorting and paging over open briefs, with this creator's saved flag. */
  function searchBriefs(f) {
    f = f || {};
    var min = parseFloat(f.min);
    return rpc("search_open_briefs", {
      search_text: f.q || null, min_budget_minor: min > 0 ? Math.round(min * 100) : null,
      usage_filter: f.usage || null, platform_text: f.platform || null,
      due_within_days: f.due ? parseInt(f.due, 10) : null, saved_only: !!f.saved, not_applied: !!f.notApplied,
      sort_by: f.sort || "newest", page_size: f.size || 100, page_offset: 0 }).then(function (r) { return r || []; });
  }
  /* Competitor-study item 2: soft hints only (never block publishing). */
  function briefHints(orgId) { return rpc("brief_hints", { target_org: orgId }).then(function (r) { return (r && r[0]) || {}; }); }
  /* Competitor-study item 3: per-brief applicant cap (null = off), enforced in apply_to_brief. */
  function setApplicantCap(briefId, cap) { return rpc("set_applicant_cap", { target_brief: briefId, new_cap: cap == null ? null : cap }); }
  function setOrgWebsite(orgId, url) { return rpc("set_org_website", { target_org: orgId, new_website: url || null }); }
  function saveBrief(briefId, keep) { return rpc("set_brief_saved", { target_brief: briefId, keep: !!keep }); }
  /* HC-08.08 / HC-08.11: deadline and review-window extensions (server rules in deal_dates and friends). */
  function dealDates(briefId, creatorId) { return rpc("deal_dates", { target_brief: briefId, target_creator: creatorId }); }
  function requestExtension(briefId, creatorId, newDate, reason) { return rpc("request_deadline_extension", { target_brief: briefId, target_creator: creatorId, new_date: newDate, reason: reason }); }
  function answerExtension(id, approve, note) { return rpc("answer_deadline_extension", { target_extension: id, approve: !!approve, note: note || "" }); }
  function withdrawExtension(id) { return rpc("withdraw_deadline_extension", { target_extension: id }); }
  /* HC-12.06: usage-rights renewals (server rules in deal_usage and friends). */
  function dealUsage(briefId, creatorId) { return rpc("deal_usage", { target_brief: briefId, target_creator: creatorId }); }
  /* HC-12.07: category exclusivity and conflicts (the business view is redacted on the server). */
  function dealExclusivity(briefId, creatorId) { return rpc("deal_exclusivity", { target_brief: briefId, target_creator: creatorId }); }
  function requestRenewal(briefId, creatorId, days, feeMinor, note) { return rpc("request_usage_renewal", { target_brief: briefId, target_creator: creatorId, extra_days: days, fee_minor: feeMinor || 0, note: note || "" }); }
  function answerRenewal(id, accept, note) { return rpc("answer_usage_renewal", { target_renewal: id, accept: !!accept, note: note || "" }); }
  function withdrawRenewal(id) { return rpc("withdraw_usage_renewal", { target_renewal: id }); }
  /* HC-08.14: closing a signed deal (completed after approval, cancelled before it). The other side decides. */
  function requestClosure(briefId, creatorId, kind, reason, stillOwedMinor) { return rpc("request_deal_closure", { target_brief: briefId, target_creator: creatorId, closure_kind: kind, reason: reason || "", still_owed_minor: kind === "cancelled" ? stillOwedMinor : null }); }
  function answerClosure(id, accept, note) { return rpc("answer_deal_closure", { target_closure: id, accept: !!accept, note: note || "" }); }
  function withdrawClosure(id) { return rpc("withdraw_deal_closure", { target_closure: id }); }
  function extendReview(briefId, creatorId) { return rpc("extend_review_window", { target_brief: briefId, target_creator: creatorId }); }
  function orgBriefs(orgId) {
    return rows(from("briefs").select("id, status, current_version, created_at, applicant_cap, brief_versions(version, title, budget_minor, currency, deadline, deadline_time_zone, usage, paid_usage_days, deliverable_count, revision_allowance, platforms, description, compensation, product_details)").eq("org_id", orgId).order("created_at", { ascending: false }))
      .then(function (r) { return r.map(function (b) { var v = (b.brief_versions || []).filter(function (x) { return x.version === b.current_version; })[0] || {}; return Object.assign({ id: b.id, status: b.status, version: b.current_version, created_at: b.created_at, applicant_cap: b.applicant_cap }, v); }); });
  }
  function briefVersion(briefId) {
    return rows(from("briefs").select("id, status, current_version, brief_versions(version, title, description, budget_minor, currency, deadline, deadline_time_zone, usage, paid_usage_days, deliverable_count, revision_allowance, platforms, compensation, product_details)").eq("id", briefId)).then(function (r) {
      var b = r[0]; if (!b) return null;
      var v = (b.brief_versions || []).filter(function (x) { return x.version === b.current_version; })[0] || {};
      return Object.assign({ id: b.id, status: b.status, version: b.current_version }, v);
    });
  }
  function apply(briefId, version, note) { return rpc("apply_to_brief", { target_brief: briefId, read_version: version, application_note: note || "" }); }
  function applicants(briefId) { return rpc("brief_applicants", { target_brief: briefId }); }
  function invite(briefId, creatorId) { return rpc("invite_creator", { target_brief: briefId, target_creator: creatorId }); }
  function answerInvite(invitationId, version, accept) { return rpc("respond_to_invitation", { target_invitation: invitationId, seen_version: version, accept: !!accept }); }

  /* One row per collaboration, identical for both parties (same ids, same hash). */
  function deals() {
    var p = cache.prefetched; cache.prefetched = null;
    if (p && Date.now() - p.at < 10000 && Array.isArray(p.rows)) return Promise.resolve(p.rows);
    return rpc("my_deals");
  }

  /* Everything one deal needs, each read limited by RLS to the two parties. */
  function deal(briefId, creatorId) {
    // Always a fresh my_deals read: deal_dates() may have just applied an automatic approval.
    cache.prefetched = null;
    return rpc("my_deals").then(function (list) {
      var row = list.filter(function (d) { return d.brief_id === briefId && d.creator_id === creatorId; })[0];
      return row ? detail(row) : null;
    });
  }

  /* One my_deals() row expanded into its records (RLS limits every read to the two parties). */
  function detail(row) {
    var briefId = row.brief_id, creatorId = row.creator_id;
    return Promise.resolve().then(function () {
      var pair = function (t, cols) { return rows(from(t).select(cols || "*").eq("brief_id", briefId).eq("creator_id", creatorId)); };
      return Promise.all([
        briefVersion(briefId),
        rows(from("agreement_versions").select("*").eq("brief_id", briefId).eq("creator_id", creatorId).order("version", { ascending: true })),
        pair("delivery_submissions"),
        pair("messages"),
        pair("work_history_entries"),
        rows(from("deal_media").select("*").eq("brief_id", briefId).eq("creator_id", creatorId).order("created_at", { ascending: true })).catch(function () { return []; }),
        pair("deal_closures").catch(function () { return []; }),
        pair("usage_renewals").catch(function () { return []; })
      ]).then(function (r) {
        var versions = r[1], ids = versions.map(function (v) { return v.id; });
        var subIds = r[2].map(function (s) { return s.id; });
        var none = Promise.resolve([]);
        return Promise.all([
          ids.length ? rows(from("agreement_acceptances").select("*").in("agreement_id", ids)) : none,
          ids.length ? rows(from("agreement_declines").select("*").in("agreement_id", ids)) : none,
          subIds.length ? rows(from("delivery_reviews").select("*").in("submission_id", subIds)) : none,
          ids.length ? rows(from("payment_obligations").select("*").in("agreement_id", ids)) : none,
          ids.length ? rows(from("contact_consents").select("*").in("agreement_id", ids)) : none,
          row.executed_agreement_id ? rpc("deal_contacts", { target_agreement: row.executed_agreement_id }) : none,
          row.executed_agreement_id ? rpc("payment_summary", { target_agreement: row.executed_agreement_id }) : Promise.resolve(null),
          r[4][0] ? rows(from("work_cards").select("*").eq("entry_id", r[4][0].id)) : none,
          ids.length ? rows(from("invoices").select("*").in("agreement_id", ids).order("issued_at", { ascending: true })).catch(function () { return []; }) : none,
          ids.length ? rows(from("agreement_offer_windows").select("*").in("agreement_id", ids)).catch(function () { return []; }) : none,
          ids.length ? rows(from("agreement_withdrawals").select("*").in("agreement_id", ids)).catch(function () { return []; }) : none
        ]).then(function (s) {
          var obIds = s[3].map(function (o) { return o.id; });
          return Promise.all([obIds.length ? rows(from("payment_reports").select("*").in("obligation_id", obIds)) : none,
            obIds.length ? rows(from("obligation_waivers").select("*").in("obligation_id", obIds)).catch(function () { return []; }) : none]).then(function (rw) {
            var reports = rw[0], waivers = rw[1];
            var repIds = reports.map(function (x) { return x.id; });
            return (repIds.length ? rows(from("payment_receipts").select("*").in("report_id", repIds)) : none).then(function (receipts) {
              versions.forEach(function (v) {
                v.acceptances = s[0].filter(function (a) { return a.agreement_id === v.id; });
                v.declines = s[1].filter(function (a) { return a.agreement_id === v.id; });
                v.window = (s[9] || []).filter(function (w) { return w.agreement_id === v.id; })[0] || null;
                v.withdrawal = (s[10] || []).filter(function (w) { return w.agreement_id === v.id; })[0] || null;
              });
              r[2].sort(function (a, b) { return a.round - b.round; }).forEach(function (sub) { sub.review = s[2].filter(function (x) { return x.submission_id === sub.id; })[0] || null; });
              reports.forEach(function (rp) { rp.receipt = receipts.filter(function (x) { return x.report_id === rp.id; })[0] || null; });
              s[3].forEach(function (o) { o.reports = reports.filter(function (x) { return x.obligation_id === o.id; }); o.waived_minor = waivers.filter(function (w) { return w.obligation_id === o.id; }).reduce(function (t, w) { return t + Number(w.waived_minor); }, 0); });
              return {
                row: row, brief: r[0], versions: versions, submissions: r[2], closures: r[6] || [],
                messages: r[3].sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; }),
                work: r[4][0] || null, card: s[7][0] || null,
                obligations: s[3], consents: s[4], contacts: s[5] || [],
                summary: Array.isArray(s[6]) ? s[6][0] : s[6],
                invoices: s[8] || [],
                media: r[5] || [], renewals: r[7] || []
              };
            });
          });
        });
      });
    });
  }

  /* Like Promise.all(list.map(fn)), but at most `limit` calls in flight, in order.
     A desk with ~150 executed deals used to fire ~150 payment_summary RPCs at once,
     which exhausted the small beta instance on 2026-12-04. */
  function mapLimit(list, limit, fn) {
    var out = new Array(list.length), next = 0;
    function worker() {
      if (next >= list.length) return Promise.resolve();
      var i = next++;
      return Promise.resolve(fn(list[i], i)).then(function (v) { out[i] = v; return worker(); });
    }
    var ws = []; for (var k = 0; k < Math.min(limit, list.length); k++) ws.push(worker());
    return Promise.all(ws).then(function () { return out; });
  }

  /* Payment summaries for many deals in one call: payment_summaries(agreements[]), at most
     500 ids per call. Returns one entry per deal, in order: [summaryRow] or null. If the batched
     RPC is unavailable it falls back to payment_summary per deal, at most 4 in flight. */
  function summariesFor(list) {
    var ids = list.map(function (d) { return d.executed_agreement_id; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    if (!ids.length) return Promise.resolve(list.map(function () { return null; }));
    var parts = []; for (var i = 0; i < ids.length; i += 500) parts.push(ids.slice(i, i + 500));
    return Promise.all(parts.map(function (part) { return rpc("payment_summaries", { target_agreements: part }); }))
      .then(function (r) {
        var by = {}; [].concat.apply([], r.map(function (x) { return x || []; })).forEach(function (row) { by[row.agreement_id] = row; });
        return list.map(function (d) { var row = d.executed_agreement_id && by[d.executed_agreement_id]; return row ? [row] : null; });
      }, function () {
        return mapLimit(list, 4, function (d) { return d.executed_agreement_id ? rpc("payment_summary", { target_agreement: d.executed_agreement_id }).catch(function () { return null; }) : Promise.resolve(null); });
      });
  }

  /* Many my_deals() rows at once, for the desks: one query per table (chunked .in()),
     instead of ~12 per deal. Same shape as detail(row) per deal, minus the workroom-only
     contacts and media. payment summaries come from one payment_summaries() call (summariesFor). */
  function detailMany(list) {
    if (!list.length) return Promise.resolve([]);
    var CH = 80, uniq = function (a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); };
    function inAll(table, col, ids, order) {
      ids = uniq(ids); if (!ids.length) return Promise.resolve([]);
      var parts = []; for (var i = 0; i < ids.length; i += CH) parts.push(ids.slice(i, i + CH));
      return Promise.all(parts.map(function (part) { var q = from(table).select("*").in(col, part); if (order) q = q.order(order, { ascending: true }); return rows(q); }))
        .then(function (r) { return [].concat.apply([], r); });
    }
    var briefIds = uniq(list.map(function (d) { return d.brief_id; }));
    var key = function (b, c) { return b + "|" + c; }, keys = {};
    list.forEach(function (d) { keys[key(d.brief_id, d.creator_id)] = 1; });
    var mine = function (rs) { return rs.filter(function (x) { return keys[key(x.brief_id, x.creator_id)]; }); };
    var briefsP = (function () {
      var parts = []; for (var i = 0; i < briefIds.length; i += CH) parts.push(briefIds.slice(i, i + CH));
      return Promise.all(parts.map(function (part) {
        return rows(from("briefs").select("id, status, current_version, brief_versions(version, title, description, budget_minor, currency, deadline, deadline_time_zone, usage, paid_usage_days, deliverable_count, revision_allowance, platforms, compensation, product_details)").in("id", part));
      })).then(function (r) { return [].concat.apply([], r); });
    })();
    return Promise.all([briefsP, inAll("agreement_versions", "brief_id", briefIds, "version"), inAll("delivery_submissions", "brief_id", briefIds),
      inAll("messages", "brief_id", briefIds), inAll("work_history_entries", "brief_id", briefIds),
      inAll("deal_closures", "brief_id", briefIds).catch(function () { return []; }),
      inAll("usage_renewals", "brief_id", briefIds).catch(function () { return []; })]).then(function (r) {
      var versions = mine(r[1]), subs = mine(r[2]), msgs = mine(r[3]), works = mine(r[4]);
      var aIds = versions.map(function (v) { return v.id; });
      return Promise.all([
        inAll("agreement_acceptances", "agreement_id", aIds), inAll("agreement_declines", "agreement_id", aIds),
        inAll("delivery_reviews", "submission_id", subs.map(function (s) { return s.id; })),
        inAll("payment_obligations", "agreement_id", aIds), inAll("contact_consents", "agreement_id", aIds),
        inAll("work_cards", "entry_id", works.map(function (w) { return w.id; })),
        inAll("invoices", "agreement_id", aIds, "issued_at").catch(function () { return []; }),
        summariesFor(list)
      ]).then(function (s) {
        var obIds = s[3].map(function (o) { return o.id; });
        return Promise.all([inAll("payment_reports", "obligation_id", obIds), inAll("obligation_waivers", "obligation_id", obIds).catch(function () { return []; })]).then(function (rw) {
          var reports = rw[0], waivers = rw[1];
          return inAll("payment_receipts", "report_id", reports.map(function (x) { return x.id; })).then(function (receipts) {
            reports.forEach(function (rp) { rp.receipt = receipts.filter(function (x) { return x.report_id === rp.id; })[0] || null; });
            s[3].forEach(function (o) { o.reports = reports.filter(function (x) { return x.obligation_id === o.id; }); o.waived_minor = waivers.filter(function (w) { return w.obligation_id === o.id; }).reduce(function (t, w) { return t + Number(w.waived_minor); }, 0); });
            versions.forEach(function (v) {
              v.acceptances = s[0].filter(function (a) { return a.agreement_id === v.id; });
              v.declines = s[1].filter(function (a) { return a.agreement_id === v.id; });
            });
            subs.forEach(function (sub) { sub.review = s[2].filter(function (x) { return x.submission_id === sub.id; })[0] || null; });
            return list.map(function (row, i) {
              var pairOf = function (rs) { return rs.filter(function (x) { return x.brief_id === row.brief_id && x.creator_id === row.creator_id; }); };
              var b = r[0].filter(function (x) { return x.id === row.brief_id; })[0], brief = null;
              if (b) { var bv = (b.brief_versions || []).filter(function (x) { return x.version === b.current_version; })[0] || {}; brief = Object.assign({ id: b.id, status: b.status, version: b.current_version }, bv); }
              var vs = pairOf(versions).sort(function (a, c) { return a.version - c.version; }), ids = vs.map(function (v) { return v.id; });
              var inIds = function (rs) { return rs.filter(function (x) { return ids.indexOf(x.agreement_id) !== -1; }); };
              var work = pairOf(works)[0] || null, sum = s[7][i];
              return {
                row: row, brief: brief, versions: vs,
                submissions: pairOf(subs).sort(function (a, c) { return a.round - c.round; }),
                messages: pairOf(msgs).sort(function (a, c) { return a.created_at < c.created_at ? -1 : 1; }),
                work: work, card: work ? (s[5].filter(function (x) { return x.entry_id === work.id; })[0] || null) : null,
                obligations: inIds(s[3]), consents: inIds(s[4]), contacts: [],
                summary: Array.isArray(sum) ? sum[0] : sum, invoices: inIds(s[6]), media: [], closures: pairOf(mine(r[5])), renewals: pairOf(mine(r[6]))
              };
            });
          });
        });
      });
    });
  }

  /* The Digital Handshake. Accepting quotes the exact hash the person reviewed. */
  function propose(briefId, creatorId, terms) { return rpc("propose_agreement", { target_brief: briefId, target_creator: creatorId, terms: terms }); }
  function accept(agreementId, hash) { return rpc("accept_agreement", { target_agreement: agreementId, quoted_hash: hash }); }
  function counter(agreementId, hash, terms) { return rpc("counter_agreement", { target_agreement: agreementId, quoted_hash: hash, terms: terms }); }
  function decline(agreementId, hash, reason) { return rpc("decline_agreement", { target_agreement: agreementId, quoted_hash: hash, decline_reason: reason }); }
  /* HC-07.09: the side that made an offer can withdraw it while it is open. */
  function withdrawOffer(agreementId, reason) { return rpc("withdraw_offer", { target_agreement: agreementId, reason: reason || "" }); }

  /* Contacts: my own card (private), consent per executed version. */
  function myContact() { return me().then(function (m) { return rows(from("contact_cards").select("email, phone, handle").eq("user_id", m.id)).then(function (r) { return r[0] || { email: "", phone: "", handle: "" }; }); }); }
  function saveContact(c) {
    var v = { email: c.email || "", phone: c.phone || "", handle: c.handle || "" };
    return me().then(function (m) {
      return rows(from("contact_cards").update(v).eq("user_id", m.id).select("user_id")).then(function (r) {
        return r.length ? r : one(from("contact_cards").insert(Object.assign({ user_id: m.id }, v)));
      });
    });
  }
  function consent(agreementId, yes) { return rpc("set_contact_consent", { target_agreement: agreementId, consent: !!yes }); }

  /* Delivery: numbered rounds, never overwritten; review approves or asks for changes. */
  function submit(agreementId, note, url, assets) { return rpc("submit_delivery", { target_agreement: agreementId, submission_note: note || "", url: url || null, assets: assets && assets.length ? assets : null }); }

  /* Private deal media (20261203066000_deal_media.sql + the deal-media Edge Function).
     The browser checks type and size first for a quick answer; the server checks the
     actual bytes. Files are private: reads are 10-minute signed URLs only. */
  var MEDIA_TYPES = { "image/jpeg": 1, "image/png": 1, "image/webp": 1, "video/mp4": 1, "video/quicktime": 1 };
  var MEDIA_LIMIT = 52428800;
  function mediaProblem(file) {
    if (!file) return "Choose a file.";
    if (!MEDIA_TYPES[file.type]) return "“" + file.name + "” is not a JPEG, PNG or WebP image, or an MP4 or MOV video.";
    if (file.size > MEDIA_LIMIT) return "“" + file.name + "” is larger than 50 MB.";
    if (!file.size) return "“" + file.name + "” is empty.";
    return "";
  }
  function fnError(error) {
    var ctx = error && error.context;
    if (ctx && typeof ctx.json === "function") return ctx.json().then(function (b) { fail({ message: b && b.error }); }, function () { fail(error); });
    fail(error);
  }
  function mediaFn(action, id) {
    return client().functions.invoke("deal-media", { body: { action: action, media: id } }).then(function (r) { return r.error ? fnError(r.error) : r.data; });
  }
  /* HC-10.04: files above RESUMABLE_MIN go up in resumable 6 MB chunks (js/resumable-upload.js).
     A stopped upload continues when the same file is chosen again for the same deal: the
     reserved slot and the upload address are kept in this browser for up to 24 hours. */
  var RESUMABLE_MIN = 6 * 1024 * 1024;
  function reserveMedia(agreementId, file) {
    return rpc("reserve_deal_media", { target_agreement: agreementId, file_name: file.name, file_type: file.type, file_bytes: file.size }).then(function (r) { return Array.isArray(r) ? r[0] : r; });
  }
  function uploadMedia(agreementId, file, onProgress) {
    var why = mediaProblem(file); if (why) return Promise.reject(new Error(why));
    var R = root.CH_RESUMABLE, big = R && file.size > D.live.RESUMABLE_MIN;
    var key = big ? "deal-media." + agreementId + "." + [file.name, file.size, file.lastModified || 0].join("|") : null;
    var prior = key ? R.saved(key) : null;
    var resumedFrom = 0;
    function put(slot, retry) {
      if (!big) {
        return client().storage.from("deal-media").upload(slot.object_path, file, { upsert: false, contentType: file.type, cacheControl: "0" }).then(function (u) {
          if (u.error) fail(u.error); return slot;
        });
      }
      return R.upload({ bucket: "deal-media", path: slot.object_path, file: file, key: key, extra: { media_id: slot.media_id }, onProgress: onProgress })
        .then(function (r) { resumedFrom = r.resumedFrom; return slot; }, function (e) {
          // a kept slot can expire or be cleaned up: start once more with a new reservation
          if (e.fatal && retry) { R.forget(key); return reserveMedia(agreementId, file).then(function (s) { return put(s, false); }); }
          throw e;
        });
    }
    var slotP = prior && prior.extra && prior.extra.media_id && prior.path
      ? Promise.resolve({ media_id: prior.extra.media_id, object_path: prior.path, reused: true })
      : reserveMedia(agreementId, file);
    return slotP.then(function (slot) { return put(slot, !!slot.reused); }).then(function (slot) {
      return mediaFn("verify", slot.media_id).then(function (res) {
        if (res && res.state !== "verified") throw new Error("“" + file.name + "” was rejected: " + (res.reason || "the bytes did not match its type."));
        return Object.assign({ media_id: slot.media_id, resumed_from: resumedFrom, resumable: !!big }, res || {});
      });
    });
  }
  function deleteMedia(id) { return mediaFn("delete", id); }
  function mediaUrls(items) {
    if (!items.length) return Promise.resolve({});
    return client().storage.from("deal-media").createSignedUrls(items.map(function (m) { return m.object_path; }), 600).then(function (r) {
      if (r.error) fail(r.error);
      var out = {}; (r.data || []).forEach(function (x) { if (x.signedUrl && !x.error) out[x.path] = x.signedUrl; }); return out;
    });
  }
  function review(submissionId, approve, feedback) { return rpc("review_delivery", { target_submission: submissionId, approve: !!approve, review_feedback: feedback || "" }); }

  /* Money: the brand reports an outside payment; the creator confirms or disputes it. */
  function reportPayment(obligationId, amountMinor, date, method, ref) { return rpc("report_payment", { target_obligation: obligationId, paid_amount_minor: amountMinor, paid_date: date, paid_method: method, paid_reference: ref || "" }); }
  function answerPayment(reportId, received, note) { return rpc("respond_to_payment_report", { target_report: reportId, received: !!received, response_note: note || "" }); }

  function sendMessage(briefId, creatorId, body) { return rpc("send_message", { target_brief: briefId, target_creator: creatorId, message_body: body }); }
  function saveCard(entryId, headline, summary) { return rpc("save_work_card", { target_entry: entryId, card_headline: headline, card_summary: summary || "" }); }
  function approveCard(entryId, hash, yes) { return rpc("approve_work_card", { target_entry: entryId, quoted_hash: hash, approve: !!yes }); }

  /* Rehire: same scope in a NEW brief and a new invitation; fresh terms required. */
  function rehire(briefId, creatorId, deadline) { return rpc("rehire_creator", { source_brief: briefId, target_creator: creatorId, new_deadline: deadline }); }

  /* Team roster of one brand (members only; see org_team() in the ugc-platform schema). */
  function team(orgId) { return rpc("org_team", { target_org: orgId }); }

  /* Team management (20261203065000_team_management.sql). Invites by email never
     reveal whether an account exists; role changes and removals run under RLS. */
  function inviteByEmail(orgId, email, role) { return rpc("invite_org_member_by_email", { target_org: orgId, invitee_email: email, offered_role: role }); }
  function myOrgInvitations() { return rpc("my_org_invitations"); }
  function answerOrgInvitation(id, yes) { return rpc("respond_to_org_email_invitation", { target_invitation: id, accept: !!yes }); }
  function revokeOrgInvitation(id, kind) { return kind === "email" ? rpc("revoke_org_email_invitation", { target_invitation: id }) : rpc("revoke_org_invitation", { target_invitation: id }); }
  function setMemberRole(orgId, userId, role) { return rpc("set_org_member_role", { target_org: orgId, target_user: userId, new_role: role }); }
  function removeMember(orgId, userId) { return rpc("remove_org_member", { target_org: orgId, target_user: userId }); }

  /* Invoices (20261203064000_invoices.sql): the creator issues one per payment
     obligation; the number is assigned by the server and never reused. */
  function issueInvoice(obligationId, instructions) { return rpc("issue_invoice", { target_obligation: obligationId, instructions: instructions || "" }); }
  function invoice(id) { return rows(from("invoices").select("*").eq("id", id)).then(function (r) { return r[0] || null; }); }

  function reset() { cache.ok = null; cache.me = null; }

  D.live = {
    available: available, me: me, orgs: orgs, switchWorkspace: switchWorkspace, createOrg: createOrg, reset: reset,
    unavailableReason: function () { return cache.reason || null; }, unavailableError: function () { return cache.error || null; },
    postBrief: postBrief, openBriefs: openBriefs, searchBriefs: searchBriefs, saveBrief: saveBrief, briefHints: briefHints, setOrgWebsite: setOrgWebsite, setApplicantCap: setApplicantCap, dealDates: dealDates, requestExtension: requestExtension, answerExtension: answerExtension, withdrawExtension: withdrawExtension, dealUsage: dealUsage, dealExclusivity: dealExclusivity, requestRenewal: requestRenewal, answerRenewal: answerRenewal, withdrawRenewal: withdrawRenewal, extendReview: extendReview, requestClosure: requestClosure, answerClosure: answerClosure, withdrawClosure: withdrawClosure, withdrawOffer: withdrawOffer, orgBriefs: orgBriefs, briefVersion: briefVersion,
    apply: apply, applicants: applicants, invite: invite, answerInvite: answerInvite,
    deals: deals, deal: deal, detail: detail, team: team, propose: propose, accept: accept, counter: counter, decline: decline,
    myContact: myContact, saveContact: saveContact, consent: consent,
    submit: submit, review: review, reportPayment: reportPayment, answerPayment: answerPayment,
    sendMessage: sendMessage, saveCard: saveCard, approveCard: approveCard, rehire: rehire,
    inviteByEmail: inviteByEmail, myOrgInvitations: myOrgInvitations, answerOrgInvitation: answerOrgInvitation,
    revokeOrgInvitation: revokeOrgInvitation, setMemberRole: setMemberRole, removeMember: removeMember,
    issueInvoice: issueInvoice, invoice: invoice,
    detailMany: detailMany, uploadMedia: uploadMedia, RESUMABLE_MIN: RESUMABLE_MIN, deleteMedia: deleteMedia, mediaUrls: mediaUrls, mediaProblem: mediaProblem
  };
})(window);
