/* Creator Hub plans: one source for what each plan includes, the Creator Plans / Business Plans page,
   and the quiet Pro markers used by the Command Center and the own profile.
   Matrix approved by the founder on 2026-12-03. Prices are PROPOSALS and are labelled that way.
   There is no payment provider: choosing a plan only turns on a local preview on this device.
   Real entitlements need accounts and server-side checks (Supabase), which are not built yet. */
(function (root) {
  "use strict";
  var KEY = "creatorhub.plan.v1";
  var NOTE = "Billing isn't live yet, so nothing is charged. A preview stays on this device only.";

  var PLANS = {
    creator: [
      { id: "free", name: "Creator Free", price: "$0", per: "always", proposed: false,
        lede: "Your place in the community.",
        feats: ["Full profile, portfolio, services and rates", "Home, Network and Messages", "Browse briefs to see what brands are looking for", "Command Center: content planner and services"] },
      { id: "pro", name: "Creator Pro", price: "$19–29", per: "a month", proposed: true,
        lede: "Where brand work happens.",
        feats: ["Apply to briefs and receive offers", "Digital Handshake agreements", "Deals, invoices and payment tracking", "Rights calendar with renewal reminders", "Analytics, brand relationships and a media kit"] }
    ],
    business: [
      { id: "free", name: "Free account", price: "$0", per: "always", proposed: false,
        lede: "Join the community and get to know creators.",
        feats: ["Company page, Home and Network", "Find Creators: browse and search", "Usage terms on every deal"] },
      { id: "brief", name: "Pay per brief", price: "$49–99", per: "per brief", proposed: true,
        lede: "Post one brief when you need one.",
        feats: ["One brief, live for 30 days", "Messages and Digital Handshake with applicants", "Command Center for that brief: deals, approvals, budget"] },
      { id: "subscription", name: "Business", price: "Price to be set", per: "", proposed: true,
        lede: "Run an ongoing creator program.",
        feats: ["Briefs included (number to be set)", "Creator roster for rehiring", "Asset library with usage terms", "Performance by creator and campaign", "Rights calendar and renewal reminders"] },
      { id: "agency", name: "Agency seats", price: "$149–299", per: "a month", proposed: true,
        lede: "Many brands, one team.",
        feats: ["Everything in Business", "Up to 20 brands in one workspace", "Shared pipeline and team seats", "Cross-brand creator roster"] }
    ]
  };

  /* The feature-by-plan matrix, as approved. "—" means not included. */
  var MATRIX = {
    creator: {
      cols: ["Creator Free", "Creator Pro"],
      rows: [
        ["Profile", "Full profile, portfolio, services and rates", "Adds a media kit page you can share"],
        ["Home, Network, Messages", "Everything", "Everything"],
        ["Find Deals", "Browse briefs", "Apply, receive offers, pitch templates"],
        ["Digital Handshake", "—", "Agree terms with brands"],
        ["Command Center: Overview, Content, Services", "Everything", "Everything"],
        ["Command Center: Deals, Earnings", "—", "Deals, invoices, payment tracking, receipt confirmation"],
        ["Command Center: Analytics", "—", "Trends by brand, platform and month; rate history"],
        ["Command Center: Rights", "—", "Expiry calendar and renewal reminders"],
        ["Command Center: Brands", "—", "Prospects, notes and follow-up dates"],
        ["Insights", "—", "Which companies viewed your profile, once real view events exist"]
      ]
    },
    business: {
      cols: ["Free account", "Pay per brief", "Business", "Agency seats"],
      rows: [
        ["Company page, Home, Network", "Yes", "Yes", "Yes", "Yes"],
        ["Find Creators", "Browse and search", "Yes", "Yes", "Yes"],
        ["Post a Deal", "—", "One brief, 30 days", "Briefs included", "Briefs included, per brand"],
        ["Messages and Digital Handshake", "—", "With your applicants", "Yes", "Yes"],
        ["Command Center: Overview, Campaigns, Deals, Approvals, Budget", "—", "For that brief", "Yes", "Yes"],
        ["Command Center: Roster", "—", "—", "Rehire list", "Cross-brand roster"],
        ["Command Center: Assets", "—", "—", "Asset library", "Per brand"],
        ["Command Center: Performance", "—", "—", "By creator and campaign", "Per brand and rolled up"],
        ["Command Center: Rights", "Terms on each deal", "Terms on each deal", "Calendar and reminders", "Per brand"],
        ["Team seats and brands", "—", "—", "1 brand", "Up to 20 brands"]
      ]
    }
  };

  var ALWAYS_FREE = ["Your profile and portfolio", "Home, Network and Messages", "Verification and reliability history", "Where you appear in search"];

  /* Command Center tabs that belong to a paid plan. Everything else in the Command Center stays open. */
  var CC_PAID = {
    creator: {
      "my-deals": { title: "Your brand deals live here", body: "Every collaboration on one record: brief, agreement, drafts, deadlines and payment.", what: ["Apply to briefs and accept offers", "Digital Handshake agreements", "Drafts, deadlines and approvals"], free: "Your content planner, services and profile stay on Creator Free." },
      earnings: { title: "Get paid and keep track of it", body: "Invoices for each deal, and a clear record of what the brand reported paid and what you received.", what: ["Invoices from the deal record", "Payment reported and receipt confirmed, kept separate", "Chase steps for late invoices"], free: "Your content planner, services and profile stay on Creator Free." },
      relationships: { title: "Track every brand relationship in one place", body: "Keep prospects, notes and follow-up dates next to the brands you already work with.", what: ["Prospects and outreach log", "Follow-up dates that appear in Coming up", "Start a deal from a relationship"], free: "Your network and messages stay on Creator Free." },
      analytics: { title: "See what your work earns over time", body: "Trends by brand, platform and month, built only from deals and posts you record here.", what: ["Earnings by brand and platform", "Month-by-month trend", "Your rate history"], free: "Your content planner stays on Creator Free." },
      rights: { title: "Never miss a usage renewal", body: "A calendar of every licence you have granted, with reminders before each one ends.", what: ["Expiry calendar across deals", "Reminders at 30, 14 and 7 days", "Renewal offers from the deal record"], free: "Your content planner stays on Creator Free." }
    },
    business: {
      roster: { title: "Rehire the creators who delivered", body: "A roster built from finished collaborations, so the next brief starts with people you trust.", what: ["Creators from completed deals", "Notes and rehire history", "Offer a new deal from the roster"], free: "Past collaborators are always listed in Deals." },
      assets: { title: "Every approved asset, with its usage terms", body: "One library for the content you have licensed, and what you may do with it.", what: ["Approved content by campaign", "Usage window on each asset", "Search by creator or channel"], free: "Approved drafts stay on each deal." },
      performance: { title: "Know which creators move results", body: "Results you report, by creator and by campaign, side by side with spend.", what: ["Results by creator", "Results by campaign", "Cost per result from your own numbers"], free: "Spend totals are always on your Budget tab." },
      rights: { title: "Stay inside every licence", body: "A calendar of the usage rights you hold, with reminders before each one ends.", what: ["Expiry calendar across campaigns", "Reminders at 30, 14 and 7 days", "Renewal requests from the deal record"], free: "Usage terms are always shown on each deal." }
    }
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function kindOf(r) { return r === "creator" ? "creator" : "business"; }
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { s = null; }
    s = s && typeof s === "object" ? s : {};
    return { creator: s.creator === "pro" ? "pro" : "free", business: ["brief", "subscription", "agency"].indexOf(s.business) > -1 ? s.business : "free" };
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* preview still works for this visit */ } }

  function get(r) { return state[kindOf(r)]; }
  function plan(r) { var k = kindOf(r), id = state[k]; return PLANS[k].filter(function (p) { return p.id === id; })[0]; }
  function paid(r) { return get(r) !== "free" && !(kindOf(r) === "business" && get(r) === "brief"); }
  function set(r, id) {
    var k = kindOf(r);
    if (!PLANS[k].some(function (p) { return p.id === id; })) return;
    state[k] = id; save();
    try { root.dispatchEvent(new CustomEvent("creatorhub:plan", { detail: { kind: k, plan: id } })); } catch (e) {}
  }
  function label(r) { return kindOf(r) === "creator" ? "Pro" : "Business"; }

  /* ---------- Command Center hooks ---------- */
  function ccIsPaid(r, key) { return !!(CC_PAID[kindOf(r)] || {})[key]; }
  function ccMark(r, key) { return ccIsPaid(r, key) ? ' <span class="plx-mark">' + label(r) + "</span>" : ""; }
  function ccLocked(r, key) {
    var k = kindOf(r), m = (CC_PAID[k] || {})[key];
    if (!m || paid(r)) return "";
    var target = k === "creator" ? "pro" : "subscription", p = PLANS[k].filter(function (x) { return x.id === target; })[0];
    return '<section class="plx-lock" aria-labelledby="plxLockTitle"><p class="plx-kicker">' + esc(p.name) + " · " + esc(priceLine(p)) + "</p>" +
      '<h2 id="plxLockTitle">' + esc(m.title) + "</h2><p class=\"plx-stand\">" + esc(m.body) + "</p>" +
      "<ul>" + m.what.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" +
      '<p class="plx-free"><b>Free on every plan:</b> ' + esc(m.free) + "</p>" +
      '<div class="plx-actions"><button type="button" class="plx-btn primary" data-plan-preview="' + k + ":" + target + '">Preview ' + esc(p.name) + "</button>" +
      '<a class="plx-btn" href="#/pricing">Compare plans</a></div><p class="plx-note">' + esc(NOTE) + "</p></section>";
  }

  function ccNote(r, key) {
    if (!ccIsPaid(r, key) || paid(r)) return "";
    return '<p class="plx-dealnote">Records you are already part of stay open on every plan. ' + (kindOf(r) === "creator" ? "New applications and offers need Creator Pro." : "New briefs need a paid plan.") + ' <a href="#/pricing">Compare plans</a></p>';
  }

  /* ---------- Own profile hook: media kit ---------- */
  function profileAction(r) {
    /* The media kit page itself is not built yet, so Pro members see nothing here until it is. */
    if (kindOf(r) !== "creator" || paid(r)) return "";
    return '<a class="pf-btn quiet" href="#/pricing">Media kit <span class="plx-mark">Pro</span></a>';
  }


  /* A short, honest dialog for actions that need a paid plan (for example applying on Creator Free). */
  var ASKS = {
    apply: { title: "Applying to brand deals is part of Creator Pro", body: "Creator Free is your place in the community: profile, feed, network and messages. Creator Pro is where brand work happens: applying, offers, agreements and getting paid." }
  };
  function askUpgrade(what) {
    var a = ASKS[what] || ASKS.apply, d = document.getElementById("plxAsk");
    if (!d) { d = document.createElement("dialog"); d.id = "plxAsk"; d.className = "plx-ask"; d.setAttribute("aria-labelledby", "plxAskTitle"); document.body.appendChild(d); }
    var p = PLANS.creator[1];
    d.innerHTML = '<p class="plx-kicker">' + esc(p.name) + " · " + esc(priceLine(p)) + '</p><h2 id="plxAskTitle">' + esc(a.title) + '</h2><p class="plx-stand">' + esc(a.body) + "</p>" +
      '<div class="plx-actions"><button type="button" class="plx-btn primary" data-plan-preview="creator:pro" data-close>Preview Creator Pro</button><a class="plx-btn" href="#/pricing" data-close>Compare plans</a><button type="button" class="plx-btn quiet" data-close>Not now</button></div><p class="plx-note">' + esc(NOTE) + "</p>";
    d.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", function () { d.close(); }); });
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }

  /* ---------- Plans page ---------- */
  function priceLine(p) { return p.proposed ? (p.per ? p.price + " " + p.per : p.price) + (p.price.indexOf("$") > -1 ? ", proposed" : "") : "Free"; }
  function card(k, p) {
    var cur = state[k] === p.id;
    var btn = cur
      ? '<p class="plx-current">' + (p.id === "free" ? "Your plan" : "Previewing on this device") + "</p>"
      : '<button type="button" class="plx-btn' + (p.id === "free" ? "" : " primary") + '" data-plan-preview="' + k + ":" + p.id + '">' + (p.id === "free" ? "Switch back to Free" : "Preview " + esc(p.name)) + "</button>";
    return '<article class="plx-card' + (cur ? " current" : "") + '"><header><h3>' + esc(p.name) + "</h3>" + (cur ? '<span class="plx-mark">Current</span>' : "") + "</header>" +
      '<p class="plx-price"><b' + (p.price.indexOf("$") < 0 ? ' class="tbd"' : "") + '>' + esc(p.price) + "</b>" + (p.per ? " <span>" + esc(p.per) + "</span>" : "") + "</p>" +
      (p.proposed ? '<p class="plx-proposed">Proposed price, not final</p>' : '<p class="plx-proposed">No card needed</p>') +
      '<p class="plx-lede">' + esc(p.lede) + "</p><ul>" + p.feats.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" + btn + "</article>";
  }
  function table(k) {
    var m = MATRIX[k];
    return '<div class="plx-tablewrap" role="region" aria-label="Compare plans" tabindex="0"><table class="plx-table"><thead><tr><th scope="col">Feature</th>' +
      m.cols.map(function (c) { return '<th scope="col">' + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      m.rows.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + "</th>" + r.slice(1).map(function (c) { return "<td" + (c === "—" ? ' class="no"' : "") + ">" + (c === "—" ? '<span aria-label="Not included">—</span>' : esc(c)) + "</td>"; }).join("") + "</tr>"; }).join("") +
      "</tbody></table></div>";
  }
  function page(r) {
    var k = kindOf(r), c = k === "creator";
    return '<div class="plx">' +
      '<header class="plx-head"><p class="plx-kicker">' + (c ? "Creator Plans" : "Business Plans") + "</p>" +
      "<h1>" + (c ? "Belong for free. Go Pro when you are ready for brand work." : "Meet creators for free. Pay when you post a brief.") + "</h1>" +
      '<p class="plx-stand">' + (c
        ? "Creator Free is your place in the community: your profile, the feed, your network and messages, and a look at every open brief. Creator Pro is where brand work happens: applying, offers, Digital Handshake agreements, invoices and getting paid."
        : "Your company page, the network and creator search are free. Pay for one brief at a time, or subscribe when you run an ongoing program with a roster, an asset library and performance tracking.") + "</p></header>" +
      '<div class="plx-billing" role="note"><b>Billing isn\'t live yet.</b> Prices are proposals and nothing is charged. Choosing a plan turns on a preview on this device only.</div>' +
      '<div class="plx-cards ' + k + '">' + PLANS[k].map(function (p) { return card(k, p); }).join("") + "</div>" +
      '<section class="plx-sec"><h2>What each plan includes</h2>' + table(k) + "</section>" +
      '<section class="plx-sec plx-always"><h2>Always free, for everyone</h2><p>Trust and visibility are never for sale. No plan buys a badge, a higher place in search, or a better reliability record.</p><ul>' +
      ALWAYS_FREE.map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "</ul></section>" +
      "</div>";
  }
  function render(el, r) { if (el) el.innerHTML = page(r); }

  /* One click handler for every preview button, wherever it is rendered. */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-plan-preview]");
    if (!b) return;
    var parts = b.getAttribute("data-plan-preview").split(":");
    set(parts[0], parts[1]);
  });

  root.Plans = { PLANS: PLANS, get: get, plan: plan, paid: paid, set: set, render: render, ccMark: ccMark, ccLocked: ccLocked, ccNote: ccNote, profileAction: profileAction, askUpgrade: askUpgrade, NOTE: NOTE };
})(window);
