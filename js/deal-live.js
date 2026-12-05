/* Creator Hub: Connected deals (the real, shared record).

   Routes:
     #/deal-room/live                         your connected desk: brand or creator
     #/deal-room/live/<briefId>/<creatorId>   one deal, the same record for both sides

   Reads and writes go only through window.DealData.live (js/deal-data.js), which
   talks to Supabase. Row-level security decides what this account can see; every
   action is a server function that re-checks role and state. When the shared
   record is unavailable (signed out, not configured, offline), this page says so
   and points to the browser-only demo, which keeps working. */
(function (root) {
  "use strict";

  var U = root.CCUI;
  function esc(s) { return U ? U.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function L() { return root.DealData && root.DealData.live; }

  var CUR = ["USD", "INR", "GBP", "CAD", "AUD", "EUR"];
  var USAGE = [["organic", "Organic only"], ["paid", "Paid ads only"], ["organic_and_paid", "Organic and paid ads"]];
  var STATUS = { pending: "Waiting for both", partially_accepted: "One side accepted", executed: "Signed by both", superseded: "Replaced by a later version", declined: "Declined", withdrawn: "Withdrawn", expired: "Expired" };

  function money(minor, cur) {
    if (minor == null) return "";
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD" }).format(Number(minor) / 100); } catch (e) { return (Number(minor) / 100).toFixed(2) + " " + (cur || ""); }
  }
  function day(d) { if (!d) return ""; var x = new Date(String(d).length === 10 ? d + "T12:00:00" : d); return isNaN(x) ? String(d) : x.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); }
  function stamp(d) { if (!d) return ""; var x = new Date(d); return isNaN(x) ? String(d) : x.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }); }
  function tz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) { return "UTC"; } }
  function isoIn(days) { var d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }
  function localIn(days) { var d = new Date(); d.setDate(d.getDate() + days); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function pill(t, tone) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '">' + esc(t) + "</span>"; }
  function opts(list, v) { return list.map(function (o) { o = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join(""); }
  function field(label, html) { return "<label>" + esc(label) + " " + html + "</label>"; }
  function usageText(u, days) { var t = (USAGE.filter(function (x) { return x[0] === u; })[0] || [u, u])[1]; return u === "organic" ? t : t + (days ? ", " + days + " days" : ""); }
  /* Competitor-study item 2: free and product-only briefs are allowed and clearly labelled. */
  function compPill(b) {
    var c = b && b.compensation;
    if (c === "product") return '<span class="ccx-pill comp comp-product" data-comp="product"><i class="ch-ico i-gift" aria-hidden="true"></i>Product only</span>';
    if (c === "unpaid") return '<span class="ccx-pill comp comp-unpaid" data-comp="unpaid"><i class="ch-ico i-gift" aria-hidden="true"></i>Free / unpaid</span>';
    return "";
  }
  function compText(b) {
    var c = b && b.compensation;
    if (c === "product") return "No cash fee, product: " + (b.product_details || "");
    if (c === "unpaid") return "No fee (unpaid)";
    return money(b.budget_minor, b.currency) + (b.product_details ? " + product: " + b.product_details : "");
  }
  function short(h) { return h ? h.slice(0, 10) : ""; }
  function dealHref(b, c) { return "#/deal-room/live/" + encodeURIComponent(b) + "/" + encodeURIComponent(c); }

  function head(title, purpose, side) {
    return '<header class="dr-title"><div><h1>' + esc(title) + "</h1><p>" + esc(purpose) + '</p></div><div class="dr-title-fig"><b>' + esc(side === "business" ? "Brand" : side === "creator" ? "Creator" : "") + "</b><span>" + esc(side ? "account, connected" : "") + "</span></div></header>";
  }
  function banner(m) {
    return '<div class="dr-sample" role="note" data-live-banner><p><b>Connected record.</b> Signed in as ' + esc(m.profile.display_name) + " (" + esc(m.side) + "). Everything on this page is saved to the shared Creator Hub database and is visible only to the people on each deal. Overview, Deals, Chat, History, Calendar, Payments, Invoices, Usage rights, Analytics and Team read the same shared record; Briefs, Applicants and Deal Room Settings are still browser-only on this device.</p></div>";
  }
  function mbs(n) { return (Math.round((n || 0) / 104857.6) / 10) + " MB"; }
  function errBox() { return '<p class="dr-err" role="alert" data-live-err></p>'; }

  /* Competitor-study item 2: soft hints next to the budget. They never block publishing.
     The threshold (per deliverable, minor units of the brief's currency) is admin-configurable
     on the server (platform_settings via brief_hints). */
  function mountBriefHints(el, org) {
    var api = L(), form = el.querySelector('form[data-live-form="brief"]'); if (!form || !api || !api.briefHints) return;
    api.briefHints(org.id).then(function (hh) {
      var floor = Number(hh.low_budget_per_deliverable_minor);
      var hint = form.querySelector("[data-brief-hint]");
      var update = function () {
        var comp = form.elements.compensation.value, n = Math.max(1, parseInt(form.elements.count.value, 10) || 1);
        var bud = Math.round(parseFloat(form.elements.budget.value || "0") * 100);
        form.elements.budget.disabled = comp !== "paid";
        if (comp !== "paid") form.elements.budget.value = "";
        var low = comp === "paid" && bud >= 1 && floor > 0 && bud / n < floor;
        var msg = low ? "Briefs at this budget get fewer applicants (under " + money(floor, form.elements.currency.value) + " per video). You can still publish."
          : comp !== "paid" ? "This brief will be labelled " + (comp === "product" ? "Product only" : "Free / unpaid") + " for creators. Briefs without a cash fee get fewer applicants. You can still publish." : "";
        hint.textContent = msg; hint.hidden = !msg; hint.setAttribute("data-low", low ? "1" : comp !== "paid" ? "free" : "");
      };
      ["input", "change"].forEach(function (t) { form.addEventListener(t, function (ev) { if (ev.target && /^(compensation|budget|count|currency)$/.test(ev.target.name)) update(); }); });
      update();
      var wp = el.querySelector("[data-website-prompt]");
      if (wp && !hh.website) {
        wp.hidden = false;
        wp.innerHTML = '<p><i class="ch-ico i-globe" aria-hidden="true"></i><b>Add your company website.</b> Creators check who they will work for; briefs from brands with a website get more applicants. Optional.</p>' +
          (wp.getAttribute("data-can-edit") ? '<form data-live-form="website" data-org="' + esc(org.id) + '" class="dr-row"><label>Website <input name="website" type="text" inputmode="url" autocomplete="url" maxlength="200" placeholder="https://yourbrand.com" required></label><button class="ccx-btn small" type="submit">Save website</button></form>'
            : '<p class="ccx-muted">Ask an owner or admin of ' + esc(org.name) + " to add it.</p>");
      }
      form.setAttribute("data-hints-ready", "1");
    }).catch(function () { /* hints are optional */ });
  }

  /* ---------------- the desk ---------------- */

  // HC-17 / B14: the brand desk fetches applicants only for the briefs on screen (10 at a time).
  var PAGE_BRIEFS = 10, PAGE_LIST = 20;
  /* HC-05.05: edit a draft or open brief. An edit is a new version; earlier versions and signed deals keep their terms. */
  var CHANGE_LABELS = { title: "Title", description: "Description", compensation: "Compensation", product_details: "Product", budget_minor: "Budget", currency: "Currency", deadline: "Deadline", deadline_time_zone: "Deadline time zone", usage: "Usage", paid_usage_days: "Paid usage days", deliverable_count: "Deliverables", revision_allowance: "Revisions included", platforms: "Platforms" };
  function changeValue(k, v, cur) {
    if (v == null || v === "") return "none";
    if (k === "budget_minor") return Number(v) ? money(Number(v), cur) : "no cash";
    if (k === "deadline") return day(v);
    if (k === "usage") return usageText(v, null);
    if (k === "description") return "(text)";
    return String(v).length > 60 ? String(v).slice(0, 57) + "…" : String(v);
  }
  function historyHtml(rows) {
    if (!rows.length) return '<p class="ccx-muted">This brief has not been edited.</p>';
    return '<ol class="lv-history">' + rows.map(function (r) {
      var cur = (r.changes && r.changes.currency && r.changes.currency.to) || null;
      var items = Object.keys(r.changes || {}).map(function (k) {
        var c = r.changes[k];
        return "<li><b>" + esc(CHANGE_LABELS[k] || k) + "</b>: " + (k === "description" ? "edited" : esc(changeValue(k, c.from, cur || "USD")) + " → " + esc(changeValue(k, c.to, cur || "USD"))) + "</li>";
      }).join("");
      return "<li><b>Version " + esc(r.version) + "</b> <span class=\"ccx-muted\">" + esc(String(r.changed_at || "").slice(0, 10)) + "</span><ul>" + items + "</ul></li>";
    }).join("") + "</ol>";
  }
  function editForm(b, a) {
    if (b.status === "closed") return "";
    var waiting = a.filter(function (x) { return x.status !== "withdrawn" && !x.invitation_status; }).length;
    var comp = b.compensation || "paid";
    return '<details class="lv-edit" data-brief-edit="' + esc(b.id) + '"><summary>Edit brief</summary>' +
      '<form data-live-form="brief-edit" data-brief="' + esc(b.id) + '"><div class="dr-fields">' +
      field("Title", '<input name="title" required maxlength="160" value="' + esc(b.title) + '">') +
      field("Compensation", '<select name="compensation">' + opts([["paid", "Paid (cash fee)"], ["product", "Product only (no cash)"], ["unpaid", "Unpaid / free"]], comp) + "</select>") +
      field("Budget", '<input name="budget" type="number" min="0" step="0.01" value="' + (comp === "paid" ? esc((Number(b.budget_minor) / 100).toFixed(2)) : "") + '">') +
      field("Product the creator gets", '<input name="product" maxlength="240" value="' + esc(b.product_details || "") + '">') +
      field("Currency", '<select name="currency">' + opts(CUR, b.currency) + "</select>") +
      field("Deliverables (videos)", '<input name="count" type="number" min="1" max="100" required value="' + esc(b.deliverable_count) + '">') +
      field("Deadline", '<input name="deadline" type="date" required value="' + esc(String(b.deadline).slice(0, 10)) + '">') +
      field("Deadline time zone", '<input name="tz" required maxlength="100" value="' + esc(b.deadline_time_zone) + '">') +
      field("Usage", '<select name="usage">' + opts(USAGE, b.usage) + "</select>") +
      field("Paid usage days (paid only)", '<input name="paidDays" type="number" min="1" max="3650" value="' + esc(b.paid_usage_days || "") + '">') +
      field("Revisions included", '<input name="revisions" type="number" min="0" max="20" value="' + esc(b.revision_allowance) + '">') +
      field("Platforms", '<input name="platforms" maxlength="240" value="' + esc(b.platforms || "") + '">') +
      "</div>" + field("What you need", '<textarea name="description" rows="3" maxlength="5000">' + esc(b.description || "") + "</textarea>") +
      '<p class="lv-hint" data-edit-note>' + (b.status === "open" ? (waiting ? "Saving makes version " + (Number(b.version) + 1) + ". Up to " + waiting + " creator" + (waiting === 1 ? "" : "s") + " who applied (and are not in a deal yet) will be told which terms changed. " : "Saving makes version " + (Number(b.version) + 1) + ". ") : "This brief is still a draft, so nobody is told. ") + "Deals already signed keep the terms they were signed on.</p>" +
      '<div class="dr-row"><button class="ccx-btn small" type="submit">Save changes</button></div></form></details>' +
      (Number(b.version) > 1 ? '<details class="lv-edit" data-brief-history="' + esc(b.id) + '"><summary data-live="brief-history" data-brief="' + esc(b.id) + '">Edit history (' + (Number(b.version) - 1) + ')</summary><div data-history-slot><p class="ccx-muted">Open to load.</p></div></details>' : "");
  }
  function briefItem(b, a) {
    return "<li><div><b>" + esc(b.title) + "</b> " + pill(b.status) + compPill(b) + ' <span class="ccx-muted">v' + esc(b.version) + " · " + esc(compText(b)) + " · due " + esc(day(b.deadline)) + " " + esc(b.deadline_time_zone) + " · " + esc(usageText(b.usage, b.paid_usage_days)) + "</span></div>" +
          (a.length ? "<ul>" + a.map(function (x) {
            return "<li>" + esc(x.creator_name) + (x.headline ? ' <span class="ccx-muted">' + esc(x.headline) + "</span>" : "") + (Number(x.brief_version) < Number(b.version) && x.status !== "withdrawn" && !x.invitation_status ? " " + '<span class="ccx-pill warn" data-stale-app>Applied on v' + esc(x.brief_version) + "; terms changed</span>" : "") + (x.note ? "<br><span class=\"ccx-muted\">“" + esc(x.note) + "”</span>" : "") + '<br><span class="tr-slot" data-track-c="' + esc(x.creator_id) + '"></span> <span class="tr-slot" data-review-c="' + esc(x.creator_id) + '"></span> ' +
              (x.invitation_status ? pill("Invitation " + x.invitation_status) + ' <a href="' + dealHref(b.id, x.creator_id) + '">Open deal</a>' : '<button type="button" class="ccx-btn small" data-live="invite" data-brief="' + esc(b.id) + '" data-creator="' + esc(x.creator_id) + '">Invite to deal</button>') + "</li>";
          }).join("") + "</ul>" : '<p class="ccx-muted">No applicants yet.</p>') + editForm(b, a) + capControl(b, a.filter(function (x) { return x.status !== "withdrawn"; }).length) + "</li>";
  }
  /* Competitor-study item 4: the creator's own deals with the signed date next to the agreed date. */
  function mountMyTrack(el) {
    var slot = el.querySelector("[data-track-mine-slot]"), T = root.CH_TRACK;
    if (!slot || !T) return;
    T.mine().then(function (rows) { slot.innerHTML = T.mineHtml(rows); slot.setAttribute("data-track-mine-ready", "1"); },
      function (e) { slot.innerHTML = '<p class="ccx-muted">Your delivery record did not load: ' + esc(e.message) + "</p>"; slot.setAttribute("data-track-mine-ready", "error"); });
  }
  /* Competitor-study item 3: the business limits applications per brief (off by default). */
  function capControl(b, applied) {
    if (b.status !== "open") return "";
    var on = b.applicant_cap != null, full = on && applied >= Number(b.applicant_cap);
    return '<form data-live-form="cap" data-brief="' + esc(b.id) + '" class="dr-row lv-cap" novalidate' + (full ? ' data-cap-full' : "") + '>' +
      '<label class="lv-cap-on"><input type="checkbox" name="on"' + (on ? " checked" : "") + '> Limit applicants</label>' +
      '<label>Up to <input name="cap" type="number" min="1" max="10000" value="' + esc(on ? b.applicant_cap : Math.max(10, applied + 5)) + '"></label>' +
      '<button class="ccx-btn small ghost" type="submit">Save limit</button>' +
      '<span class="ccx-muted" data-cap-state>' + (on ? (full ? "Closed to new applications: " + applied + " of " + esc(b.applicant_cap) + ". Raise the limit or turn it off to reopen." : applied + " of " + esc(b.applicant_cap) + " places taken.") : "No limit: anyone can apply.") + "</span></form>";
  }
  function moreBriefs(shown, total) {
    if (total <= shown) return "";
    return '<p class="dr-row" data-briefs-more><button type="button" class="ccx-btn small ghost" data-live="more-briefs">Show ' + Math.min(PAGE_BRIEFS, total - shown) + ' more briefs</button> <span class="ccx-muted" data-briefs-count>Showing ' + shown + " of " + total + "</span></p>";
  }
  // Long lists render the first 20 rows; the rest are revealed in place (no extra requests).
  function moreRows(total, what) {
    if (total <= PAGE_LIST) return "";
    return '<p class="dr-row" data-rows-more><button type="button" class="ccx-btn small ghost" data-live="more-rows">Show all ' + total + " " + what + '</button> <span class="ccx-muted">Showing ' + PAGE_LIST + " of " + total + "</span></p>";
  }

  /* HC-03.06: switch the active brand workspace. The server refuses workspaces this account is not
     a member of; the desk then reloads for the new workspace. */
  function workspaceSwitch(orgs) {
    if (!orgs || orgs.length < 2) return "";
    return '<form data-live-form="workspace" class="dr-row ws-switch" data-ws-switch>' +
      '<span class="ch-ico i-switch" aria-hidden="true"></span><label for="lvWorkspace">Workspace</label> <select id="lvWorkspace" name="org">' +
      orgs.map(function (o, i) { return '<option value="' + esc(o.id) + '"' + (i === 0 ? " selected" : "") + ">" + esc(o.name) + " (" + esc(o.role) + ")</option>"; }).join("") +
      '</select> <button class="ccx-btn small ghost" type="submit">Switch</button> <a class="ccx-muted" href="#/settings">All workspaces</a></form>';
  }
  function deskBusiness(m, orgs, briefs, deals, apps) {
    var org = orgs[0];
    if (!org) {
      return '<section class="dr-card"><header class="dr-sec"><h2>Create your brand workspace</h2><p>Briefs and deals belong to a brand. You become its owner and can sign Handshakes for it.</p></header>' +
        '<form data-live-form="org" class="dr-fields">' + field("Brand name", '<input name="name" required maxlength="120" value="' + esc(m.companyHint) + '">') +
        '<div class="dr-row"><button class="ccx-btn" type="submit">Create brand workspace</button></div></form></section>';
    }
    var h = '<section class="dr-card"><header class="dr-sec"><h2>' + esc(org.name) + "</h2><p>Your role: " + esc(org.role) + ". Owners and admins sign Handshakes; members prepare briefs and offers.</p></header>" +
      '<p class="tr-own" data-track-own>Your payment record, as creators see it on your briefs: <span data-track-o="' + esc(org.id) + '" data-track-full></span></p><p class="tr-own">Your reviews from creators: <span data-review-o="' + esc(org.id) + '"></span></p>' + workspaceSwitch(orgs) + "</section>" +
      '<section class="dr-card" data-review-tasks hidden></section>';
    h += '<section class="dr-card" aria-labelledby="lvPost"><header class="dr-sec"><h2 id="lvPost">Post a brief</h2><p>Paid, product-only or unpaid: say which, plus deliverables, a deadline with its time zone, and usage. Publishing is instant; free and product-only briefs are labelled for creators.</p></header>' +
      '<form data-live-form="brief" data-org="' + esc(org.id) + '"><div class="dr-fields">' +
      field("Title", '<input name="title" required maxlength="160" placeholder="30-second demo for a barrier serum">') +
      field("Compensation", '<select name="compensation" data-brief-comp>' + opts([["paid", "Paid (cash fee)"], ["product", "Product only (no cash)"], ["unpaid", "Unpaid / free"]], "paid") + "</select>") +
      field("Budget", '<input name="budget" type="number" min="0" step="0.01" data-brief-budget>') +
      field("Product the creator gets (optional for paid)", '<input name="product" maxlength="240" placeholder="Full-size serum, worth $48" data-brief-product>') +
      field("Currency", '<select name="currency">' + opts(CUR, "USD") + "</select>") +
      field("Deliverables (videos)", '<input name="count" type="number" min="1" max="100" value="1" required>') +
      field("Deadline", '<input name="deadline" type="date" required value="' + isoIn(21) + '">') +
      field("Deadline time zone", '<input name="tz" required maxlength="100" value="' + esc(tz()) + '">') +
      field("Usage", '<select name="usage">' + opts(USAGE, "organic") + "</select>") +
      field("Paid usage days (paid only)", '<input name="paidDays" type="number" min="1" max="3650" placeholder="90">') +
      field("Revisions included", '<input name="revisions" type="number" min="0" max="20" value="1">') +
      field("Platforms", '<input name="platforms" maxlength="240" placeholder="Instagram Reels, TikTok">') +
      "</div>" + '<p class="lv-hint" data-brief-hint role="status" hidden></p>' + field("What you need", '<textarea name="description" rows="3" maxlength="5000" placeholder="Product, hook, must-show moments, what to avoid."></textarea>') +
      '<div class="dr-row"><button class="ccx-btn" type="submit">Publish brief</button></div></form>' +
      '<div class="lv-website" data-website-prompt data-org="' + esc(org.id) + '" data-can-edit="' + (org.role === "owner" || org.role === "admin" ? "1" : "") + '" hidden></div></section>';
    var shown = briefs.slice(0, Math.max(PAGE_BRIEFS, Object.keys(apps).length));
    h += '<section class="dr-card" aria-labelledby="lvBriefs"><header class="dr-sec"><h2 id="lvBriefs">Your briefs and applicants</h2><p>Invite an applicant to start a private deal. An application is interest, not agreement.' +
      (briefs.length > shown.length ? " Newest first; applicants load " + PAGE_BRIEFS + " briefs at a time." : "") + "</p></header>" +
      (briefs.length ? '<ul class="ccx-list" data-live-briefs>' + shown.map(function (b) { return briefItem(b, apps[b.id] || []); }).join("") + "</ul>" + moreBriefs(shown.length, briefs.length) : '<p class="ccx-muted">No briefs yet. Publish one above.</p>') + "</section>";
    return h + dealsList(deals, "business");
  }

  /* HC-04.08: opportunity filters (run on the server by search_open_briefs) and saved briefs.
     Filters are kept for this tab only and never hold an email address. */
  var OPP_KEY = "creatorhub.liveOpp.filters", OPP_FIELDS = ["q", "min", "usage", "platform", "due", "sort", "saved", "notApplied"];
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function oppFilters() {
    var f = {};
    try { var s = JSON.parse(root.sessionStorage.getItem(OPP_KEY) || "{}"); OPP_FIELDS.forEach(function (k) { if (s[k] != null && s[k] !== "") f[k] = s[k]; }); } catch (e) { /* none kept */ }
    if (f.q && EMAIL_RE.test(String(f.q).trim())) delete f.q;
    return f;
  }
  function keepOppFilters(f) { try { root.sessionStorage.setItem(OPP_KEY, JSON.stringify(f || {})); } catch (e) { /* private mode */ } }
  function oppActive(f) { return OPP_FIELDS.some(function (k) { return k !== "sort" && f[k]; }); }
  function oppForm(f, total, shown) {
    return '<form class="dr-filters" data-live-form="opp-filter" data-opp-filters role="search" aria-label="Filter open briefs">' +
      field("Search", '<input name="q" type="search" maxlength="100" autocomplete="off" placeholder="Title, brand, platform" value="' + esc(f.q || "") + '">') +
      field("Minimum budget", '<input name="min" type="number" min="0" step="50" inputmode="decimal" placeholder="Any" value="' + esc(f.min || "") + '">') +
      field("Usage", '<select name="usage">' + opts([["", "Any usage"], ["organic", "Organic only"], ["paid", "Includes paid ads"]], f.usage || "") + "</select>") +
      field("Platform", '<input name="platform" type="text" maxlength="60" placeholder="TikTok, Reels" value="' + esc(f.platform || "") + '">') +
      field("Due within", '<select name="due">' + opts([["", "Any time"], ["7", "7 days"], ["14", "14 days"], ["30", "30 days"], ["90", "90 days"]], f.due || "") + "</select>") +
      field("Sort by", '<select name="sort">' + opts([["newest", "Newest"], ["budget", "Highest budget"], ["deadline", "Soonest deadline"]], f.sort || "newest") + "</select>") +
      '<label class="ccx-check"><input type="checkbox" name="saved" value="1"' + (f.saved ? " checked" : "") + '> Saved only</label>' +
      '<label class="ccx-check"><input type="checkbox" name="notApplied" value="1"' + (f.notApplied ? " checked" : "") + '> Hide briefs I applied to</label>' +
      '<button class="ccx-btn small" type="submit">Apply filters</button>' + (oppActive(f) ?  ' <button class="ccx-btn small ghost" type="button" data-live="opp-clear">Clear filters</button>' : "") +
      '<p class="ccx-muted dr-opp-count" aria-live="polite" data-opp-count>' + total + (total === 1 ? " open brief" : " open briefs") + (oppActive(f) ? (total === 1 ? " matches" : " match") + " these filters" : "") +
      (total > shown ? ". Showing the first " + shown + "; narrow the filters to see the rest" : "") + ".</p></form>";
  }
  function saveBtn(b) {
    return '<button type="button" class="ccx-btn small ghost" data-live="save-brief" data-brief="' + esc(b.brief_id) + '" aria-pressed="' + (b.i_saved ? "true" : "false") + '">' + (b.i_saved ? "Saved" : "Save") + "</button>";
  }

  function deskCreator(m, open, deals, f) {
    f = f || {};
    var h = dealsList(deals, "creator");
    var me = root.CH_AUTH && root.CH_AUTH.user ? root.CH_AUTH.user.id : "";
    if (me) h += '<section class="dr-card" data-review-tasks hidden></section>';
    if (me) h += '<section class="dr-card" aria-labelledby="lvTrack" data-track-desk><header class="dr-sec"><h2 id="lvTrack"><span class="ch-ico i-clock" aria-hidden="true"></span>Your delivery record</h2><p>Brands see this on your profile and card. A deal counts once you deliver or the agreed date passes; on time means your first submission arrived by the agreed date, including approved extensions. Deals cancelled before the date are left out.</p></header>' +
      '<p data-track-c="' + esc(me) + '" data-track-full></p><div data-track-mine-slot><p class="ccx-muted">Loading your deals…</p></div></section>';
    h += '<section class="dr-card" aria-labelledby="lvOpen"><header class="dr-sec"><h2 id="lvOpen">Open briefs</h2><p>Budget, deliverables, deadline and usage are shown before you apply. Applying is always free and is not agreement to terms. You need at least one portfolio piece on your profile to apply. Saved briefs are private to you; a brief leaves your saved list when the brand closes it.</p></header>' +
      oppForm(f, open.length ? Number(open[0].total_count || open.length) : 0, open.length) +
      (open.length ? '<ul class="ccx-list" data-live-open>' + open.map(function (b, i) {
        return "<li" + (i >= PAGE_LIST ? " hidden" : "") + (b.compensation && b.compensation !== "paid" ? ' data-free-brief="' + esc(b.compensation) + '"' : "") + "><div><b>" + esc(b.title) + "</b> " + compPill(b) + "<span class=\"ccx-muted\">" + esc(b.org_name) + "</span><br>" + esc(compText(b)) + " · " + esc(b.deliverable_count) + " deliverable" + (b.deliverable_count === 1 ? "" : "s") + " · due " + esc(day(b.deadline)) + " " + esc(b.deadline_time_zone) + " · " + esc(usageText(b.usage, b.paid_usage_days)) + " · " + esc(b.revision_allowance) + " revision" + (b.revision_allowance === 1 ? "" : "s") + (b.platforms ? " · " + esc(b.platforms) : "") +
          (b.description ? '<br><span class="ccx-muted">' + esc(b.description) + "</span>" : "") + '<br><span class="tr-slot" data-track-b="' + esc(b.brief_id) + '"></span> <span class="tr-slot" data-review-b="' + esc(b.brief_id) + '"></span><details class="rv-more" data-review-list-b="' + esc(b.brief_id) + '"><summary>Reviews of this brand</summary><div data-review-body><p class="ccx-muted">Loading…</p></div></details></div>' +
          saveBtn(b) + (b.applicant_cap != null ? ' <span class="ccx-muted" data-cap-places>' + esc(b.applicant_count) + " of " + esc(b.applicant_cap) + " places</span>" : "") + (b.i_applied ? pill("Applied") : b.accepting === false ? '<span class="ccx-pill warn" data-cap-closed>Applications closed (limit reached)</span>' : '<form data-live-form="apply" data-brief="' + esc(b.brief_id) + '" data-version="' + esc(b.version) + '" class="dr-row"><label class="ccx-muted">Note to the brand <input name="note" maxlength="1000" placeholder="Relevant work, availability"></label><button class="ccx-btn small" type="submit">Apply</button></form>') + "</li>";
      }).join("") + "</ul>" + moreRows(open.length, "open briefs") : '<p class="ccx-muted" data-opp-empty>' + (oppActive(f) ? "No open briefs match these filters." : "No open briefs right now.") + "</p>") + "</section>";
    return h;
  }

  function stateLabel(d) {
    if (d.delivery_status === "approved") return ["Approved", "completed"];
    if (d.executed_agreement_id) return [d.delivery_status === "in_review" ? "Submitted, in review" : d.delivery_status === "changes_requested" ? "In revision" : "Signed, in production", ""];
    if (d.latest_agreement_id) return [STATUS[d.latest_status] || d.latest_status, "review"];
    if (d.invitation_status === "pending") return ["Invited", "review"];
    if (d.invitation_status === "accepted") return ["Invitation accepted, terms next", "review"];
    if (d.invitation_status === "declined") return ["Invitation declined", "warn"];
    return ["Applied", ""];
  }
  function waitingOn(d) {
    if (d.latest_turn) return d.latest_turn;
    if (!d.executed_agreement_id && d.invitation_status === "pending") return "creator";
    if (!d.executed_agreement_id && d.invitation_status === "accepted" && !d.latest_agreement_id) return "business";
    if (d.executed_agreement_id && (d.delivery_status === "not_submitted" || d.delivery_status === "changes_requested")) return "creator";
    if (d.delivery_status === "in_review") return "business";
    if (!d.invitation_status && !d.latest_agreement_id) return "business";
    return null;
  }
  function dealsList(deals, side) {
    return '<section class="dr-card" aria-labelledby="lvDeals"><header class="dr-sec"><h2 id="lvDeals">Connected deals</h2><p>The same record the other side sees, with whose turn it is.</p></header>' +
      (deals.length ? '<ul class="ccx-list" data-live-deals>' + deals.map(function (d, i) {
        var s = stateLabel(d), w = waitingOn(d);
        return '<li' + (i >= PAGE_LIST ? " hidden" : "") + ' data-deal="' + esc(d.brief_id) + ":" + esc(d.creator_id) + '"><a href="' + dealHref(d.brief_id, d.creator_id) + '"><b>' + esc(d.title) + "</b></a> " + pill(s[0], s[1]) +
          ' <span class="ccx-muted">' + esc(side === "business" ? d.creator_name : d.org_name) + (d.executed_version ? " · signed v" + esc(d.executed_version) : d.latest_version ? " · v" + esc(d.latest_version) : "") + "</span> " +
          (w ? pill(w === side ? "Your turn" : "Waiting on the " + (w === "business" ? "brand" : "creator"), w === side ? "warn" : "") : "") + "</li>";
      }).join("") + "</ul>" + moreRows(deals.length, "connected deals") : '<p class="ccx-muted">No connected deals yet.</p>') + "</section>";
  }

  /* ---------------- one deal ---------------- */

  function termsTable(v) {
    var r = [["Fee", money(v.amount_minor, v.currency)], ["Deposit", v.deposit_minor ? money(v.deposit_minor, v.currency) + " due " + day(v.deposit_due_date) : "None"],
      ["Payment due", v.payment_due_days + " days after delivery deadline or approval"], ["Deliverables", v.deliverables], ["Production deadline", day(v.production_deadline)],
      ["Revisions included", v.revision_allowance], ["Review window", v.review_days ? v.review_days + " days from each submission; the brand can extend it once by 7 days. With no decision by then, the content is approved automatically (payment is not moved)" : "None"], ["Usage", usageText(v.usage, v.paid_usage_days)], ["Whitelisting", v.whitelisting === "permitted" ? "Permitted" : "Not permitted"],
      ["AI and likeness", v.ai_and_likeness === "permitted" ? "Permitted" : "Not permitted"], ["Exclusivity", v.exclusivity || "None"], ["Product category", v.category ? catLabel(v.category) : "Not set"],
      ["Category exclusivity", v.exclusivity_days ? v.exclusivity_days + " days from signing: no other " + catLabel(v.category) + " brand in that time" : "None"], ["Cancellation", v.cancellation_terms], ["Disputes", v.dispute_procedure]];
    return '<table class="ccx-table"><tbody>' + r.map(function (x) { return '<tr><th scope="row">' + esc(x[0]) + "</th><td>" + esc(x[1]) + "</td></tr>"; }).join("") + "</tbody></table>";
  }

  function termsForm(kind, seed, brief) {
    var s = seed || {};
    var b = brief || {};
    var cur = s.currency || b.currency || "USD";
    return '<form data-live-form="' + kind + '"' + (s.id ? ' data-agreement="' + esc(s.id) + '" data-hash="' + esc(s.terms_hash) + '"' : "") + '><div class="dr-fields">' +
      field(b.compensation && b.compensation !== "paid" ? "Fee (0 for product-only or unpaid)" : "Fee", '<input name="amount" type="number" min="0" step="0.01" required value="' + esc(s.amount_minor != null ? s.amount_minor / 100 : b.budget_minor ? b.budget_minor / 100 : b.compensation && b.compensation !== "paid" ? 0 : "") + '">') +
      field("Currency", '<select name="currency">' + opts(CUR, cur) + "</select>") +
      field("Payment due (days)", '<input name="dueDays" type="number" min="0" max="180" required value="' + esc(s.payment_due_days != null ? s.payment_due_days : 15) + '">') +
      field("Production deadline", '<input name="deadline" type="date" required value="' + esc(s.production_deadline || b.deadline || isoIn(21)) + '">') +
      field("Revisions included", '<input name="revisions" type="number" min="0" max="20" required value="' + esc(s.revision_allowance != null ? s.revision_allowance : b.revision_allowance != null ? b.revision_allowance : 1) + '">') +
      field("Review window (days, optional)", '<input name="reviewDays" type="number" min="1" max="30" placeholder="None" value="' + esc(s.review_days || "") + '">') +
      field("Offer open for (days)", '<input name="offerDays" type="number" min="1" max="60" required value="14" data-offer-days>') +
      field("Usage", '<select name="usage">' + opts(USAGE, s.usage || b.usage || "organic") + "</select>") +
      field("Paid usage days", '<input name="paidDays" type="number" min="1" max="3650" value="' + esc(s.paid_usage_days || b.paid_usage_days || "") + '">') +
      field("Whitelisting", '<select name="whitelisting">' + opts([["not_permitted", "Not permitted"], ["permitted", "Permitted"]], s.whitelisting || "not_permitted") + "</select>") +
      field("AI and likeness", '<select name="ai">' + opts([["not_permitted", "Not permitted"], ["permitted", "Permitted"]], s.ai_and_likeness || "not_permitted") + "</select>") +
      "</div>" +
      field("Deliverables", '<textarea name="deliverables" rows="2" required maxlength="2000">' + esc(s.deliverables || (b.deliverable_count ? b.deliverable_count + " x " + (b.title || "video") + (b.platforms ? " for " + b.platforms : "") : "")) + "</textarea>") +
      field("Exclusivity", '<input name="exclusivity" maxlength="1000" value="' + esc(s.exclusivity || "") + '" placeholder="None">') +
      '<div class="dr-fields">' +
      field("Product category (optional)", '<select name="category" data-terms-category><option value="">Not set</option>' + opts(CATS, s.category || "") + "</select>") +
      field("Category exclusivity (days after signing, optional)", '<input name="exclDays" type="number" min="1" max="730" placeholder="None" value="' + esc(s.exclusivity_days || "") + '" data-terms-excl-days>') +
      "</div>" +
      field("Cancellation", '<textarea name="cancellation" rows="2" required maxlength="2000">' + esc(s.cancellation_terms || "Either side may cancel in writing before production starts; after that, agreed work to date is paid.") + "</textarea>") +
      field("Disputes", '<textarea name="disputes" rows="2" required maxlength="2000">' + esc(s.dispute_procedure || "Both sides try to resolve it in writing within 10 business days.") + "</textarea>") +
      '<div class="dr-row"><button class="ccx-btn" type="submit">' + esc(kind === "counter" ? "Send counteroffer (you accept it)" : "Send offer") + "</button></div></form>";
  }

  function readTerms(f) {
    var g = function (n) { var el = f.elements[n]; return el ? String(el.value || "").trim() : ""; };
    var usage = g("usage");
    var t = { amount_minor: Math.round(parseFloat(g("amount")) * 100), currency: g("currency"), payment_due_days: parseInt(g("dueDays"), 10),
      deliverables: g("deliverables"), production_deadline: g("deadline"), revision_allowance: parseInt(g("revisions"), 10), usage: usage,
      whitelisting: g("whitelisting"), ai_and_likeness: g("ai"), exclusivity: g("exclusivity"), cancellation_terms: g("cancellation"), dispute_procedure: g("disputes") };
    if (usage !== "organic") { var p = parseInt(g("paidDays"), 10); if (!(p > 0)) throw new Error("Paid usage needs a number of days."); t.paid_usage_days = p; }
    if (g("reviewDays")) { var rd = parseInt(g("reviewDays"), 10); if (!(rd >= 1 && rd <= 30)) throw new Error("Review window: 1 to 30 days, or leave it empty."); t.review_days = rd; }
    if (g("category")) t.category = g("category");
    if (g("exclDays")) {
      var xd = parseInt(g("exclDays"), 10);
      if (!(xd >= 1 && xd <= 730)) throw new Error("Category exclusivity: 1 to 730 days, or leave it empty.");
      if (!t.category) throw new Error("Pick the product category the exclusivity covers.");
      t.exclusivity_days = xd;
    }
    if (g("offerDays")) { var od = parseInt(g("offerDays"), 10); if (!(od >= 1 && od <= 60)) throw new Error("An offer can stay open for 1 to 60 days."); t.offer_valid_days = od; }
    return t;
  }

  function versionBlock(v, x, side, canSign, canManage, isLatest) {
    var acc = function (p) { return v.acceptances.filter(function (a) { return a.party === p; })[0]; };
    var b = acc("business"), c = acc("creator"), st = v.status;
    var mine = side === "business" ? b : c;
    var actions = "";
    if ((st === "pending" || st === "partially_accepted") && !mine && !(x.dates && x.dates.closed)) {
      if (side === "creator") actions = '<div class="dr-row"><button type="button" class="ccx-btn" data-live="accept" data-agreement="' + esc(v.id) + '" data-hash="' + esc(v.terms_hash) + '">Accept version ' + esc(v.version) + '</button><button type="button" class="ccx-btn ghost" data-live="show-counter">Counter</button><button type="button" class="ccx-btn ghost" data-live="decline" data-agreement="' + esc(v.id) + '" data-hash="' + esc(v.terms_hash) + '">Decline</button></div>';
      else if (canSign) actions = '<div class="dr-row"><button type="button" class="ccx-btn" data-live="accept" data-agreement="' + esc(v.id) + '" data-hash="' + esc(v.terms_hash) + '">Accept version ' + esc(v.version) + "</button></div>";
      else actions = '<p class="ccx-muted">Only an owner or admin of the brand can accept for the brand.</p>';
    }
    // HC-07.09: the side that made an open offer can withdraw it; an expired one can still be countered.
    var maker = v.proposed_by === x.row.creator_id ? "creator" : "business";
    var closedDeal = !!(x.dates && x.dates.closed);
    if ((st === "pending" || st === "partially_accepted") && !closedDeal && maker === side && (side === "creator" || canManage))
      actions += '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-live="offer-withdraw" data-agreement="' + esc(v.id) + '">Withdraw this offer</button></div>';
    if (st === "expired" && isLatest && !closedDeal && side === "creator")
      actions += '<div class="dr-row"><button type="button" class="ccx-btn ghost" data-live="show-counter">Counter with new terms</button></div>';
    var win = "";
    if (v.withdrawal) win = '<p class="ccx-muted" data-offer-withdrawn>Withdrawn by the ' + (v.withdrawal.party === "creator" ? "creator" : "brand") + " " + esc(stamp(v.withdrawal.created_at)) + (v.withdrawal.reason ? ": " + esc(v.withdrawal.reason) : "") + ". It can no longer be accepted.</p>";
    else if (v.window && (st === "pending" || st === "partially_accepted")) win = '<p data-offer-until="' + esc(v.window.expires_on) + '">Offer open until the end of ' + esc(day(v.window.expires_on)) + " (" + esc(v.window.valid_days) + " days). After that it cannot be accepted; either side can send new terms.</p>";
    else if (v.window && st === "expired") win = '<p class="ccx-muted" data-offer-expired="' + esc(v.window.expires_on) + '">This offer expired at the end of ' + esc(day(v.window.expires_on)) + ". It can no longer be accepted." + (side === "creator" ? " You can counter with new terms." : " You can send revised terms.") + "</p>";
    return '<article class="dr-card" data-version="' + esc(v.version) + '" data-status="' + esc(st) + '"><header class="dr-sec"><h3>Version ' + esc(v.version) + " " + pill(STATUS[st] || st, st === "executed" ? "completed" : st === "declined" || st === "expired" || st === "withdrawn" ? "warn" : "") + '</h3><p class="ccx-muted">Proposed ' + esc(stamp(v.created_at)) + " by " + esc(v.proposed_by === x.row.creator_id ? "the creator" : "the brand") + ' · terms fingerprint <code data-hash>' + esc(short(v.terms_hash)) + "</code></p></header>" +
      termsTable(v) + win +
      '<p data-acceptances>Brand: ' + (b ? "accepted " + esc(stamp(b.accepted_at)) : "not yet") + " · Creator: " + (c ? "accepted " + esc(stamp(c.accepted_at)) : "not yet") + "</p>" +
      (v.declines.length ? '<p class="ccx-muted">Declined: ' + esc(v.declines[0].reason || "") + "</p>" : "") + actions + "</article>";
  }

  /* HC-12.06: paid usage rights can be renewed by agreement. Either side proposes extra days and
     an optional fee (paid by the business directly to the creator); the other side accepts or
     declines. On the business side only owners and admins (the Handshake signers) can act. */
  var REN_STATUS = { accepted: ["Accepted", "completed"], declined: ["Declined", "warn"], withdrawn: ["Withdrawn", ""], expired: ["Expired, unanswered", ""], pending: ["Waiting for an answer", "review"] };
  /* HC-12.07: signed product category + category exclusivity, and conflicts with the creator's other signed deals. */
  var CATS = [["beauty", "Beauty"], ["home", "Home"], ["tech", "Tech"], ["food", "Food & drink"], ["fitness", "Fitness"], ["fashion", "Fashion"],
    ["finance", "Finance"], ["travel", "Travel"], ["parenting", "Parenting"], ["gaming", "Gaming"], ["other", "Other"]];
  function catLabel(c) { for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === c) return CATS[i][1]; return c || ""; }
  function exclusivitySection(x, side) {
    var e = x.excl;
    if (!e || !e.version || (!e.category && !(e.conflicts || []).length)) return "";
    var list = e.conflicts || [];
    var img = root.CH_IMG && e.category && e.category !== "other" ? root.CH_IMG.cover(e.category, { cls: "ch-sec-cover" }) : '<img src="img/illus/step-handshake.svg" width="96" height="64" loading="lazy" decoding="async" alt="">';
    var h = '<section class="dr-card" aria-labelledby="lvExcl" data-exclusivity-live><header class="dr-sec"><h2 id="lvExcl"><span class="ch-ico i-alert" aria-hidden="true"></span>Category exclusivity</h2>' +
      "<p>Creator Hub compares this deal with the creator's other signed deals in the same product category. A conflict is a warning, not a block: exclusivity wording can have exceptions only the two of you know, so talk it through before you accept.</p></header>";
    h += '<div class="ch-sec-art">' + img + "<div>";
    h += '<p data-excl-terms>Version ' + esc(e.version) + (e.signed ? " (signed)" : " (on the table)") + ": " + (e.category ? "<b>" + esc(catLabel(e.category)) + "</b>" : "no product category") +
      (e.exclusivity_days ? ", exclusive for " + esc(e.exclusivity_days) + " day" + (e.exclusivity_days === 1 ? "" : "s") + (e.from ? " (" + (e.signed ? esc(day(e.from)) + " to " + esc(day(e.until)) : esc(day(localIn(0))) + " to " + esc(day(localIn(e.exclusivity_days))) + ", if signed today") + ")" : "") : ", no category exclusivity") + ".</p>";
    if (!list.length) h += '<p class="ccx-muted" data-excl-clear>' + (e.category ? "No overlap with the creator's other signed " + esc(catLabel(e.category)) + " deals." : "") + "</p>";
    h += "</div></div>";
    if (list.length) {
      h += '<div class="dr-callout" data-excl-conflicts="' + list.length + '"><p><span class="ch-ico i-alert" aria-hidden="true"></span><b>Possible conflict with ' + list.length + " signed deal" + (list.length === 1 ? "" : "s") + "</b></p><ul class=\"ccx-list\">" +
        list.map(function (c) {
          var who = side === "creator" ? '<a href="#/deal-room/live/' + esc(c.other_brief) + "/" + esc(x.row.creator_id) + '">' + esc(c.other_title || "Another deal") + "</a> with " + esc(c.other_org || "another brand") : "Another brand's signed " + esc(catLabel(c.category)) + " deal";
          var why = c.other_exclusive && c.this_exclusive ? "both deals are exclusive" : c.other_exclusive ? "that deal is exclusive" : "this deal is exclusive";
          return '<li data-excl-conflict>' + who + " · " + esc(day(c.other_from)) + (c.other_until && c.other_until !== c.other_from ? " to " + esc(day(c.other_until)) : "") + " · " + esc(why) + "</li>";
        }).join("") + "</ul><p class=\"ccx-muted\">" + (side === "creator" ? "The business sees only the category and dates, never the other brand or deal." : "For the creator's privacy you see only the category and dates. Ask the creator whether their other commitment allows this deal.") + "</p></div>";
    }
    return h + "</section>";
  }

  var USE_STATE = { active: ["Active", "completed"], expiring: ["Ending soon", "warn"], expired: ["Ended", "warn"], not_started: ["Not started", ""], perpetual: ["No expiry", "completed"] };
  function feeText(minor, cur) { return Number(minor) > 0 ? money(minor, cur) + ", paid directly by the business" : "No fee"; }
  function usageSection(x, side) {
    var u = x.usage;
    if (!u || !u.signed) return "";
    var other = side === "business" ? "creator" : "brand";
    var st = USE_STATE[u.state] || [u.state || "", ""];
    var h = '<section class="dr-card" aria-labelledby="lvUsage" data-usage-live><header class="dr-sec"><h2 id="lvUsage"><span class="ch-ico i-calendar" aria-hidden="true"></span>Usage rights</h2>' +
      "<p>Paid usage runs from delivery approval for the signed number of days. To keep using the content after that, one side proposes a renewal (extra days and an optional fee) and the other accepts. Creator Hub never holds the fee; the business pays the creator directly. Unanswered requests expire after 14 days.</p></header>";
    h += '<div class="ch-sec-art"><img src="img/illus/usage-renewal.svg" width="96" height="64" loading="lazy" decoding="async" alt=""><div>';
    h += '<p data-usage-state="' + esc(u.state) + '">' + esc(usageText(u.usage, u.paid_usage_days)) + " " + pill(st[0], st[1]);
    if (u.ends_on) h += ' · paid usage <b data-usage-end>' + esc(day(u.starts_on)) + " to " + esc(day(u.ends_on)) + "</b>" + (u.days_left >= 0 ? " (" + esc(u.days_left) + " day" + (u.days_left === 1 ? "" : "s") + " left)" : " (ended " + esc(-u.days_left) + " day" + (u.days_left === -1 ? "" : "s") + " ago)");
    if (u.renewed_days) h += ' <span class="ccx-muted" data-usage-renewed>includes ' + esc(u.renewed_days) + " renewed day" + (u.renewed_days === 1 ? "" : "s") + "</span>";
    h += "</p>";
    if (u.state === "perpetual") return h + '<p class="ccx-muted">Organic use does not expire, so there is nothing to renew. Paid ads need a new Handshake version.</p></div></div></section>';
    if (u.state === "not_started") return h + '<p class="ccx-muted" data-usage-wait>The clock starts when the brand approves the delivery. Renewals open after that.</p></div></div></section>';
    h += "</div></div>";
    var list = u.renewals || [], pending = list.filter(function (r) { return r.status === "pending"; })[0];
    if (pending) {
      var who = pending.mine ? "You" : pending.requested_side === "business" ? "The brand" : "The creator";
      var verb = pending.requested_side === "business" ? " asked for " : " offered ";
      h += '<div class="dr-callout" data-renewal-pending="' + esc(pending.id) + '"><p><b>' + esc(who) + esc(verb) + esc(pending.extra_days) + " more day" + (pending.extra_days === 1 ? "" : "s") + " of paid usage</b>. Fee: " + esc(feeText(pending.fee_minor, pending.currency)) + "." +
        (pending.note ? " Note: " + esc(pending.note) : "") + ' <span class="ccx-muted">Expires ' + esc(day(pending.expires_on)) + " if unanswered.</span></p>" +
        (pending.mine ? '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-live="ren-withdraw" data-ren="' + esc(pending.id) + '">Withdraw request</button></div>' :
          u.can_answer ? '<div class="dr-row"><button type="button" class="ccx-btn small" data-live="ren-accept" data-ren="' + esc(pending.id) + '" data-days="' + esc(pending.extra_days) + '">Accept renewal</button> <button type="button" class="ccx-btn small ghost" data-live="ren-decline" data-ren="' + esc(pending.id) + '">Decline</button></div>' :
          '<p class="ccx-muted" data-renewal-signers>An owner or admin of the brand answers renewal requests.</p>') + "</div>";
    } else if (u.can_answer) {
      h += '<form data-live-form="ren-request" class="dr-filters" aria-label="' + (side === "business" ? "Ask for a usage renewal" : "Offer a usage renewal") + '">' +
        field("Extra days", '<input name="days" type="number" required min="1" max="3650" step="1" inputmode="numeric" placeholder="30">') +
        field("Fee (" + u.currency + "), 0 for none", '<input name="fee" type="number" min="0" step="0.01" inputmode="decimal" value="0">') +
        field("Note for the " + other + " (optional)", '<input name="note" type="text" maxlength="500" placeholder="Where the ads will run">') +
        '<button class="ccx-btn small" type="submit">' + (side === "business" ? "Ask for a renewal" : "Offer a renewal") + "</button></form>";
    } else h += '<p class="ccx-muted" data-renewal-signers>Owners and admins of the brand can ask for a renewal.</p>';
    var past = list.filter(function (r) { return r.status !== "pending"; });
    if (past.length) h += '<h3>Renewal history</h3><ul class="ccx-list" data-renewal-history>' + past.map(function (r) {
      var s2 = REN_STATUS[r.status] || [r.status, ""];
      return '<li data-renewal="' + esc(r.status) + '"><b>+' + esc(r.extra_days) + " day" + (r.extra_days === 1 ? "" : "s") + "</b> · " + esc(feeText(r.fee_minor, r.currency)) + " · " + (r.requested_side === "business" ? "asked by the brand" : "offered by the creator") + " " + esc(day(r.created_at)) + " " + pill(s2[0], s2[1]) +
        (r.decision_note ? ' <span class="ccx-muted">' + esc(r.decision_note) + "</span>" : "") + (r.current ? "" : ' <span class="ccx-muted">(earlier signed version)</span>') + "</li>";
    }).join("") + "</ul>";
    return h + "</section>";
  }

  /* HC-08.08 / HC-08.11: the delivery deadline moves only by a mutual request; the review
     window comes from the signed terms and the brand can extend it once by 7 days. */
  var EXT_STATUS = { approved: ["Approved", "completed"], declined: ["Declined", "warn"], withdrawn: ["Withdrawn", ""], expired: ["Expired, date stands", ""], pending: ["Waiting for an answer", "review"] };
  function datesSection(x, side, canAct) {
    var d = x.dates;
    if (!d || !d.signed) return "";
    var other = side === "business" ? "creator" : "brand", today = new Date().toISOString().slice(0, 10);
    var exts = d.extensions || [], pending = exts.filter(function (e) { return e.kind === "delivery" && e.status === "pending"; })[0];
    var h = '<section class="dr-card" aria-labelledby="lvDates" data-dates><header class="dr-sec"><h2 id="lvDates">Dates</h2><p>The delivery deadline changes only when one side asks with a reason and the other agrees. Unanswered requests expire after 7 days and the date stands. Price, scope and rights do not change.</p></header>';
    h += '<p data-deadline>Delivery deadline: <b>' + esc(day(d.deadline)) + "</b>" + (d.deadline !== d.signed_deadline ? ' <span class="ccx-muted">(signed: ' + esc(day(d.signed_deadline)) + ", moved by agreement)</span>" : "") + (d.delivery_approved ? " " + pill("Delivery approved", "completed") : "") + "</p>";
    if (pending) {
      var who = pending.mine ? "You" : pending.requested_side === "business" ? "The brand" : "The creator";
      h += '<div class="dr-callout" data-ext-pending="' + esc(pending.id) + '"><p><b>' + esc(who) + " asked to move the deadline to " + esc(day(pending.to_date)) + "</b> (from " + esc(day(pending.from_date)) + "). Reason: " + esc(pending.reason) + ' <span class="ccx-muted">Expires ' + esc(day(pending.expires_on)) + " if unanswered.</span></p>" +
        (pending.mine ? '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-live="ext-withdraw" data-ext="' + esc(pending.id) + '">Withdraw request</button></div>' :
          canAct ? '<div class="dr-row"><button type="button" class="ccx-btn small" data-live="ext-approve" data-ext="' + esc(pending.id) + '">Approve new date</button> <button type="button" class="ccx-btn small ghost" data-live="ext-decline" data-ext="' + esc(pending.id) + '">Decline</button></div>' : '<p class="ccx-muted">An owner, admin or member of the brand answers this request.</p>') + "</div>";
    } else if (canAct && !d.delivery_approved) {
      var min = d.deadline > today ? d.deadline : today;
      h += '<form data-live-form="ext-request" class="dr-filters" aria-label="Ask to move the deadline">' +
        field("New deadline", '<input name="date" type="date" required min="' + esc(min) + '">') +
        field("Reason for the " + other, '<input name="reason" type="text" required minlength="8" maxlength="500" placeholder="What changed, in a sentence">') +
        '<button class="ccx-btn small" type="submit">Ask to move the deadline</button></form>';
    }
    var rv = d.review;
    if (!d.review_days) h += '<p class="ccx-muted" data-review-window="none">No review window in the signed terms, so deliveries are never approved automatically.</p>';
    else if (rv) {
      var late = rv.due < today;
      h += '<p data-review-window="open">Round ' + esc(rv.round) + " submitted " + esc(day(rv.submitted_on)) + ". Review due <b>" + esc(day(rv.due)) + "</b>" + (rv.extended ? " " + pill("Extended once") : "") + (late ? " " + pill("Review window closed", "warn") : "") + "</p>" +
        '<p class="ccx-muted" data-auto-approval>With no decision by the end of that day, the content is approved automatically. Payment is not moved: the fee due date starts from the next day.</p>' +
        (side === "business" && canAct && !d.review_extension_used && !late ? '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-live="review-extend">Extend review by 7 days (once per deal)</button></div>' : "");
    } else h += '<p class="ccx-muted" data-review-window="idle">Review window: ' + esc(d.review_days) + " days from each submission" + (d.review_extension_used ? "; the one-time extension is used." : "; the brand can extend it once by 7 days.") + "</p>";
    var past = exts.filter(function (e) { return e !== pending; });
    if (past.length) {
      h += '<details data-ext-history><summary>Extension history (' + past.length + ")</summary><ul class=\"ccx-list\">" + past.map(function (e) {
        var st = EXT_STATUS[e.status] || [e.status, ""];
        return "<li>" + (e.kind === "review" ? "Review window extended to " + esc(day(e.to_date)) + " by the brand" :
          esc(e.mine ? "You" : e.requested_side === "business" ? "Brand" : "Creator") + " asked for " + esc(day(e.to_date)) + " (from " + esc(day(e.from_date)) + "): " + esc(e.reason)) +
          " " + pill(st[0], st[1]) + (e.decision_note ? ' <span class="ccx-muted">' + esc(e.decision_note) + "</span>" : "") + "</li>";
      }).join("") + "</ul></details>";
    }
    return h + "</section>";
  }

  /* HC-08.14: a signed deal ends only when both sides agree: completed once the delivery is
     approved, or cancelled before then with what the business still pays. No money moves here. */
  var CLOSURE_STATUS = { accepted: ["Accepted", "completed"], declined: ["Declined", "warn"], withdrawn: ["Withdrawn", ""], expired: ["Expired", ""], pending: ["Waiting for an answer", "review"] };
  function closureSection(x, side, canAct) {
    var d = x.dates;
    if (!d || !d.signed) return "";
    var cl = d.closures || [], cur = d.currency || "USD", left = d.money_left || { remaining: 0, waivable: 0 };
    var pending = cl.filter(function (c) { return c.status === "pending"; })[0], done = cl.filter(function (c) { return c.status === "accepted"; })[0];
    var what = function (c) { return c.kind === "completed" ? "mark the deal completed" : "cancel the deal"; };
    var h = '<section class="dr-card" aria-labelledby="lvClose" data-closure><header class="dr-sec"><h2 id="lvClose">Close the deal</h2><p>A signed deal ends only when both sides agree. Mark it completed once the delivery is approved, or cancel it before then and say what the business still pays. Creator Hub never moves money: the business pays the creator directly.</p></header>';
    if (done) {
      h += '<p data-closed="' + esc(done.kind) + '">' + pill(done.kind === "completed" ? "Completed" : "Cancelled", done.kind === "completed" ? "completed" : "warn") + " on " + esc(day(String(done.decided_at).slice(0, 10))) + ". " +
        (done.kind === "cancelled" ? "The business still pays <b>" + esc(money(done.still_owed_minor, done.currency || cur)) + "</b> directly to the creator; the rest of the unpaid fee is waived. " : "Payments carry on as signed. ") +
        '<span class="ccx-muted">No more rounds, terms or extension requests. Messages and payment records still work.</span></p>';
    } else if (pending) {
      var who = pending.mine ? "You" : pending.requested_side === "business" ? "The brand" : "The creator";
      h += '<div class="dr-callout" data-closure-pending="' + esc(pending.id) + '"><p><b>' + esc(who) + " asked to " + esc(what(pending)) + "</b>." +
        (pending.kind === "cancelled" ? " The business would still pay <b>" + esc(money(pending.still_owed_minor, pending.currency || cur)) + "</b>; the rest of the unpaid fee would be waived. Reason: " + esc(pending.reason) : pending.reason ? " Note: " + esc(pending.reason) : "") +
        ' <span class="ccx-muted">Expires ' + esc(day(pending.expires_on)) + " if unanswered.</span></p>" +
        (pending.mine ? '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-live="closure-withdraw" data-closure-id="' + esc(pending.id) + '">Withdraw request</button></div>' :
          canAct ? '<div class="dr-row"><button type="button" class="ccx-btn small" data-live="closure-accept" data-closure-id="' + esc(pending.id) + '" data-kind="' + esc(pending.kind) + '">' + (pending.kind === "completed" ? "Accept: deal completed" : "Accept cancellation") + '</button> <button type="button" class="ccx-btn small ghost" data-live="closure-decline" data-closure-id="' + esc(pending.id) + '">Decline</button></div>' :
          '<p class="ccx-muted">An owner, admin or member of the brand answers this request.</p>') + "</div>";
    } else if (canAct && d.delivery_approved) {
      h += '<form data-live-form="closure-request" data-kind="completed" class="dr-filters" aria-label="Ask to mark the deal completed">' +
        field("Note for the " + (side === "business" ? "creator" : "brand") + " (optional)", '<input name="reason" type="text" maxlength="500" placeholder="Thanks, all delivered">') +
        '<button class="ccx-btn small" type="submit">Ask to mark completed</button></form>';
    } else if (canAct) {
      var max = Number(left.remaining || 0), min = Math.max(max - Number(left.waivable || 0), 0);
      h += '<form data-live-form="closure-request" data-kind="cancelled" class="dr-filters" aria-label="Ask to cancel the deal">' +
        field("What the business still pays (" + esc(cur) + ", " + esc((min / 100).toFixed(2)) + " to " + esc((max / 100).toFixed(2)) + ")", '<input name="owed" type="number" inputmode="decimal" step="0.01" min="' + esc((min / 100).toFixed(2)) + '" max="' + esc((max / 100).toFixed(2)) + '" required value="' + esc((min / 100).toFixed(2)) + '">') +
        field("Reason for the " + (side === "business" ? "creator" : "brand"), '<input name="reason" type="text" required minlength="8" maxlength="500" placeholder="What changed, in a sentence">') +
        '<button class="ccx-btn small ghost" type="submit">Ask to cancel the deal</button></form>' +
        '<p class="ccx-muted">Not yet confirmed received: ' + esc(money(max, cur)) + (min ? "; " + esc(money(min, cur)) + " is reported as paid and stays owed until the creator confirms or disputes it" : "") + ". Check the signed cancellation terms before you agree an amount.</p>";
    }
    var past = cl.filter(function (c) { return c !== pending && c !== done; });
    if (past.length) {
      h += '<details data-closure-history><summary>Closure requests (' + past.length + ")</summary><ul class=\"ccx-list\">" + past.map(function (c) {
        var st = CLOSURE_STATUS[c.status] || [c.status, ""];
        return "<li>" + esc(c.mine ? "You" : c.requested_side === "business" ? "Brand" : "Creator") + " asked to " + esc(what(c)) + (c.kind === "cancelled" ? " (" + esc(money(c.still_owed_minor, c.currency || cur)) + " still paid)" : "") + (c.reason ? ": " + esc(c.reason) : "") +
          " " + pill(st[0], st[1]) + (c.decision_note ? ' <span class="ccx-muted">' + esc(c.decision_note) + "</span>" : "") + "</li>";
      }).join("") + "</ul></details>";
    }
    return h + "</section>";
  }

  function dealView(m, x, orgRole) {
    var row = x.row, side = row.my_side, them = side === "business" ? row.creator_name : row.org_name;
    var canSign = orgRole === "owner" || orgRole === "admin";
    var canManage = canSign || orgRole === "member";
    var latest = x.versions[x.versions.length - 1];
    var executed = x.versions.filter(function (v) { return v.id === row.executed_agreement_id; })[0];
    x.versions.forEach(function (v) { v.status = v.id === row.latest_agreement_id ? row.latest_status : v.id === row.executed_agreement_id ? "executed" : v.declines.length ? "declined" : "superseded"; });
    var s = stateLabel(row), w = waitingOn(row), closed = x.dates && x.dates.closed;
    if (closed) { s = closed === "completed" ? ["Completed", "completed"] : ["Cancelled", "warn"]; w = ""; }
    var h = '<p><a class="ccx-back" href="#/deal-room/live">All connected deals</a></p>' +
      head(row.title, (side === "business" ? "With " : "For ") + them + ". One record, the same for both sides.", side) +
      (side === "business" ? '<p class="ccx-muted"><a href="#/in/' + esc(row.creator_id) + '" data-live-creator-profile>View ' + esc(them) + '’s creator profile</a></p>' : "") +
      '<section class="dr-card" data-live-status><p>' + pill(s[0], s[1]) + " " + (w ? pill(w === side ? "Your turn" : "Waiting on the " + (w === "business" ? "brand" : "creator"), w === side ? "warn" : "") : "") +
      (executed ? ' <b data-signed-version>Signed version ' + esc(executed.version) + "</b> · fingerprint <code>" + esc(short(executed.terms_hash)) + "</code>" : "") + "</p></section>";

    // Milestones and licence clock, from the signed terms and payment obligations (same rules as the desk pages).
    if (root.DealReal && root.DealReal._normalise) {
      var nx = x;
      if (executed && x.dates && x.dates.deadline && x.dates.deadline !== executed.production_deadline) {
        nx = Object.assign({}, x, { versions: x.versions.map(function (v) { return v.id === executed.id ? Object.assign({}, v, { production_deadline: x.dates.deadline }) : v; }) });
      }
      var nd = root.DealReal._normalise(nx);
      h += '<section class="dr-card" aria-labelledby="lvMs" data-milestones><header class="dr-sec"><h2 id="lvMs">Milestones</h2><p>Stage: ' + esc(nd.stage.label) + ". Dates come from the signed version; the delivery deadline also moves when both sides agree an extension (see Dates).</p></header>" +
        (nd.milestones.length ? '<ul class="ccx-list">' + nd.milestones.map(function (ms) { return '<li data-milestone="' + esc(ms.source) + '"><b>' + esc(day(ms.date)) + "</b> · " + esc(ms.label) + " " + (ms.done ? pill("Done", "completed") : ms.overdue ? pill("Overdue", "warn") : pill("Upcoming")) + "</li>"; }).join("") + "</ul>" : '<p class="ccx-muted">No dated milestones yet. They appear once both sides sign the same version.</p>') +
        (nd.rights ? '<p data-rights>Usage: ' + esc(nd.rights.scope) + (nd.rights.perpetual ? ", no expiry" : nd.rights.end ? ", " + esc(day(nd.rights.start)) + " to " + esc(day(nd.rights.end)) : ". " + esc(nd.rights.text)) + "</p>" : "") + "</section>";
    }

    h += datesSection(x, side, (side === "creator" || canManage) && !closed);
    h += usageSection(x, side);
    h += exclusivitySection(x, side);
    h += closureSection(x, side, side === "creator" || canManage);
    /* Two-sided reviews: filled by js/reviews-live.js once the deal is closed or completed. */
    if (x.dates && x.dates.closed) h += '<section class="dr-card" data-review-deal data-brief="' + esc(row.brief_id) + '" data-creator="' + esc(row.creator_id) + '"><p class="ccx-muted">Loading reviews…</p></section>';

    // Brief and invitation
    var b = x.brief || {};
    h += '<section class="dr-card"><header class="dr-sec"><h2>Brief ' + compPill(b) + '</h2><p>Version ' + esc(b.version) + " · " + esc(compText(b)) + (b.compensation && b.compensation !== "paid" ? "" : " budget") + " · " + esc(b.deliverable_count) + " deliverable(s) · due " + esc(day(b.deadline)) + " " + esc(b.deadline_time_zone) + " · " + esc(usageText(b.usage, b.paid_usage_days)) + "</p></header>" +
      (b.description ? "<p>" + esc(b.description) + "</p>" : "") +
      (row.invitation_status === "pending" && side === "creator" ? '<div class="dr-row"><button type="button" class="ccx-btn" data-live="invite-yes" data-invitation="' + esc(row.invitation_id) + '" data-version="' + esc(row.invitation_version) + '">Accept invitation to discuss terms</button><button type="button" class="ccx-btn ghost" data-live="invite-no" data-invitation="' + esc(row.invitation_id) + '" data-version="' + esc(row.invitation_version) + '">Decline</button></div>' : "") +
      (!row.invitation_status && side === "business" && canManage ? '<button type="button" class="ccx-btn" data-live="invite" data-brief="' + esc(row.brief_id) + '" data-creator="' + esc(row.creator_id) + '">Invite to deal</button>' : "") +
      (row.invitation_status ? '<p class="ccx-muted">Invitation: ' + esc(row.invitation_status) + "</p>" : "") + "</section>";

    // Handshake
    h += '<section class="dr-card" aria-labelledby="lvHs"><header class="dr-sec"><h2 id="lvHs">Digital Handshake</h2><p>Work starts only when both sides accept the same version. Signed versions cannot be edited; a change is a new version both accept again.</p></header>';
    if (!x.versions.length) {
      h += row.invitation_status === "accepted" ? (side === "business" && canManage ? termsForm("propose", null, b) : '<p class="ccx-muted">Waiting for the brand to send terms.</p>') : '<p class="ccx-muted">Terms can be sent once the creator accepts an invitation.</p>';
    } else {
      h += x.versions.slice().reverse().map(function (v) { return versionBlock(v, x, side, canSign, canManage, v === latest); }).join("");
      var open = latest && (latest.status === "pending" || latest.status === "partially_accepted" || latest.status === "expired");
      if (side === "creator" && open && !closed) h += '<div data-live-counter hidden><h3>Counteroffer</h3>' + termsForm("counter", latest, b) + "</div>";
      if (side === "business" && canManage && !closed && latest && (latest.status === "declined" || latest.status === "executed" || latest.status === "withdrawn" || latest.status === "expired") && !(x.summary && Number(x.summary.reported_unconfirmed_minor || 0) + Number(x.summary.confirmed_minor || 0) > 0))
        h += '<details><summary>' + esc(latest.status === "executed" ? "Propose an amendment (both must accept it; signed terms stay in force until then)" : "Send revised terms") + "</summary>" + termsForm("propose", latest, b) + "</details>";
    }
    h += "</section>";

    // Contacts
    h += '<section class="dr-card" aria-labelledby="lvContact"><header class="dr-sec"><h2 id="lvContact">Contact details</h2><p>Hidden until both sides accept the same version and both choose to share.</p></header>';
    if (!executed) h += '<p data-contacts="locked">Locked: no signed version yet.</p>';
    else {
      var myParty = side === "business" ? "business" : "creator";
      var mineC = x.consents.filter(function (c) { return c.agreement_id === executed.id && c.party === myParty && !c.withdrawn_at; })[0];
      var canShare = side === "creator" || canSign;
      h += (x.contacts.length ? '<ul data-contacts="open">' + x.contacts.map(function (c) { return "<li><b>" + esc(c.name) + "</b> " + [c.email, c.phone, c.handle].filter(Boolean).map(esc).join(" · ") + (c.email || c.phone || c.handle ? "" : '<span class="ccx-muted">has not added contact details yet</span>') + "</li>"; }).join("") + "</ul>" : '<p data-contacts="locked">Hidden until both sides choose to share.</p>') +
        (canShare ? '<div class="dr-row"><button type="button" class="ccx-btn small' + (mineC ? " ghost" : "") + '" data-live="consent" data-agreement="' + esc(executed.id) + '" data-yes="' + (mineC ? "0" : "1") + '">' + (mineC ? "Stop sharing my contact details" : "Share my contact details") + "</button></div>" : "") +
        '<form data-live-form="contact" class="dr-fields">' + field("Your email", '<input name="email" type="email" maxlength="254">') + field("Phone", '<input name="phone" maxlength="40">') + field("Handle", '<input name="handle" maxlength="120">') + '<div class="dr-row"><button class="ccx-btn small ghost" type="submit">Save my contact card</button></div></form>';
    }
    h += "</section>";

    // Delivery
    h += '<section class="dr-card" aria-labelledby="lvDel"><header class="dr-sec"><h2 id="lvDel">Delivery</h2><p>Each round is kept: V1, V2 and so on are never overwritten. Feedback is pinned to its round. Each round is linked to the concept version the brand had approved when it was submitted.</p></header>';
    if (!executed) h += '<p class="ccx-muted">Delivery opens after the Handshake.</p>';
    else {
      h += x.submissions.length ? '<ol data-rounds>' + x.submissions.map(function (sub) {
        return '<li data-round="' + esc(sub.round) + '"><b>V' + esc(sub.round) + "</b> " + (sub.concept_version ? '<span data-concept-link="' + esc(sub.concept_version) + '">' + pill("Built on approved concept v" + sub.concept_version, "completed") + "</span> " : "") + (sub.content_url ? '<a href="' + esc(sub.content_url) + '" rel="noopener" target="_blank">' + esc(sub.content_url) + "</a>" : "") + ' <span class="ccx-muted">' + esc(stamp(sub.created_at)) + "</span>" + (sub.note ? "<br>" + esc(sub.note) : "") + roundFiles(sub, x.media || []) +
          (sub.review ? "<br>" + pill(sub.review.auto_approved ? "Approved automatically" : sub.review.decision === "approved" ? "Approved" : "Changes requested", sub.review.decision === "approved" ? "completed" : "revisions") + (sub.review.feedback ? " " + esc(sub.review.feedback) : "") :
            side === "business" && canManage && !closed ? '<form data-live-form="review" data-submission="' + esc(sub.id) + '"><label>Feedback (required to request changes) <textarea name="feedback" rows="2" maxlength="4000"></textarea></label><div class="dr-row"><button class="ccx-btn small" type="submit" name="act" value="approve">Approve V' + esc(sub.round) + '</button><button class="ccx-btn small ghost" type="submit" name="act" value="changes">Request changes</button></div></form>' : ' <span class="ccx-muted">In review</span>') + "</li>";
      }).join("") + "</ol>" : '<p class="ccx-muted">Nothing submitted yet.</p>';
      var openRound = row.delivery_status === "not_submitted" || row.delivery_status === "changes_requested";
      if (side === "creator" && row.delivery_status !== "approved" && !closed) {
        var mine = (x.media || []).filter(function (md) { return md.state !== "deleted"; }), used = attachedRounds(x.submissions);
        var ready = mine.filter(function (md) { return md.state === "verified" && !used[md.id]; });
        h += '<div data-media-panel><h3>Your files</h3><p class="ccx-muted">JPEG, PNG or WebP images and MP4 or MOV videos, up to 50 MB each. Files stay private: the brand sees a file only after you submit it in a round. Files are kept exactly as uploaded; there is no editing.</p>' +
          (mine.length ? '<ul class="ccx-list" data-media-list>' + mine.map(function (md) {
            var st = md.state === "verified" ? (used[md.id] ? "In V" + used[md.id].join(", V") : "Ready") : md.state === "pending" ? "Not checked" : "Rejected";
            return '<li data-media="' + esc(md.id) + '" data-media-state="' + esc(md.state) + '"><b>' + esc(md.display_name) + '</b> <span class="ccx-muted">' + esc(size(md.byte_size)) + "</span> " + pill(st, md.state === "verified" ? "completed" : md.state === "pending" ? "warn" : "revisions") +
              (md.reject_reason ? ' <span class="ccx-muted">' + esc(md.reject_reason) + "</span>" : "") +
              (!used[md.id] ? ' <button class="ccx-btn small ghost" type="button" data-live="media-delete" data-media-id="' + esc(md.id) + '">Delete</button>' : "") + "</li>";
          }).join("") + "</ul>" : '<p class="ccx-muted" data-media-empty>No files uploaded yet.</p>') +
          '<form data-live-form="media" data-agreement="' + esc(executed.id) + '"><label>Add files <input name="files" type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" required></label><div class="dr-row"><button class="ccx-btn small" type="submit">Upload</button></div>' +
            '<p class="small lv-upload" role="status" aria-live="polite" data-upload-progress hidden><progress max="100" value="0"></progress> <span></span></p>' +
            '<p class="small muted" style="margin:4px 0 0">Large videos upload in parts. If the connection drops, the upload continues by itself; if it stops, choose the same file again and it carries on from where it stopped.</p></form></div>';
        if (openRound) h += '<form data-live-form="submit" data-agreement="' + esc(executed.id) + '"><div class="dr-fields">' + field("Link to the cut (https://, optional when files are attached)", '<input name="url" type="url" pattern="https://.*" placeholder="https://drive.example/your-cut">') + field("Note", '<input name="note" maxlength="2000">') + "</div>" +
          (ready.length ? '<fieldset data-media-pick><legend>Files in this round</legend>' + ready.map(function (md) { return '<label><input type="checkbox" name="asset" value="' + esc(md.id) + '" checked> ' + esc(md.display_name) + "</label>"; }).join(" ") + "</fieldset>" : "") +
          '<div class="dr-row"><button class="ccx-btn" type="submit">Submit V' + (x.submissions.length + 1) + "</button></div></form>";
      }
    }
    h += "</section>";

    // Payments
    h += '<section class="dr-card" aria-labelledby="lvPay"><header class="dr-sec"><h2 id="lvPay">Payments</h2><p>The brand pays the creator directly. Creator Hub never holds money. A reported payment is not counted as received until the creator confirms it.</p></header>';
    if (!executed) h += '<p class="ccx-muted">Payment terms start with the signed version.</p>';
    else {
      var sm = x.summary || {};
      h += '<p data-pay-summary>Owed ' + esc(money(sm.owed_minor, sm.currency)) + " · <b>Reported by brand, not yet confirmed " + esc(money(sm.reported_unconfirmed_minor, sm.currency)) + "</b> · <b>Confirmed received " + esc(money(sm.confirmed_minor, sm.currency)) + "</b> · Outstanding " + esc(money(sm.outstanding_minor, sm.currency)) + (Number(sm.disputed_minor) ? " · Disputed " + esc(money(sm.disputed_minor, sm.currency)) : "") + "</p>";
      h += '<ul class="ccx-list">' + x.obligations.filter(function (o) { return o.agreement_id === executed.id; }).map(function (o) {
        var owedHere = Number(o.amount_minor) - Number(o.waived_minor || 0);
        return "<li><b>" + esc(o.kind === "deposit" ? "Deposit" : "Fee") + "</b> " + esc(money(owedHere, o.currency)) + (o.waived_minor ? ' <span class="ccx-muted" data-waived>(signed ' + esc(money(o.amount_minor, o.currency)) + "; " + esc(money(o.waived_minor, o.currency)) + " waived by cancellation)</span>" : "") + " due " + esc(day(o.due_date)) +
          (o.reports.length ? "<ul>" + o.reports.map(function (r) {
            return "<li>Brand reported " + esc(money(r.amount_minor, o.currency)) + " paid " + esc(day(r.paid_on)) + " by " + esc(r.method) + (r.reference ? " (" + esc(r.reference) + ")" : "") + " " +
              (r.receipt ? pill(r.receipt.status === "confirmed" ? "Receipt confirmed by creator" : "Disputed by creator", r.receipt.status === "confirmed" ? "completed" : "warn") + (r.receipt.note ? " " + esc(r.receipt.note) : "") :
                side === "creator" ? '<button type="button" class="ccx-btn small" data-live="received" data-report="' + esc(r.id) + '">Confirm received</button> <button type="button" class="ccx-btn small ghost" data-live="dispute" data-report="' + esc(r.id) + '">Not received</button>' : pill("Awaiting creator confirmation")) + "</li>";
          }).join("") + "</ul>" : "") +
          (side === "business" && canSign && owedHere > 0 ? '<form data-live-form="pay" data-obligation="' + esc(o.id) + '" class="dr-row"><label>Amount <input name="amount" type="number" min="0.01" step="0.01" required value="' + esc(owedHere / 100) + '"></label><label>Paid on <input name="date" type="date" required value="' + new Date().toISOString().slice(0, 10) + '"></label><label>Method <input name="method" required maxlength="60" value="Bank transfer"></label><label>Reference <input name="ref" maxlength="200"></label><button class="ccx-btn small" type="submit">Report payment made</button></form>' : "") + "</li>";
      }).join("") + "</ul>";
    }
    h += "</section>";

    // Work History and rehire
    h += '<section class="dr-card" aria-labelledby="lvWork"><header class="dr-sec"><h2 id="lvWork">Work History</h2><p>Created automatically when the brand approves a delivery, whether or not it is paid. Private to both sides; a public card needs both to approve the exact text.</p></header>';
    if (!x.work) h += '<p class="ccx-muted" data-work="none">No approved work yet.</p>';
    else {
      h += '<p data-work="entry"><b>' + esc(x.work.title) + "</b> approved " + esc(stamp(x.work.approved_at)) + "</p>";
      var card = x.card;
      // HC-12.09: either side can withdraw its approval at any time; the card leaves the public portfolio at once.
      if (card) {
        var cOk = card.creator_approved_hash === card.card_hash, bOk = card.business_approved_hash === card.card_hash;
        var myHash = side === "creator" ? card.creator_approved_hash : card.business_approved_hash, iOk = myHash === card.card_hash;
        h += '<p data-card-public="' + (cOk && bOk ? "1" : "0") + '">Card: <b>' + esc(card.headline) + "</b> " + esc(card.summary) + " · Creator " + (cOk ? "approved" : "not approved") + " · Brand " + (bOk ? "approved" : "not approved") + "</p>" +
          '<p class="ccx-muted">' + (cOk && bOk ? "Public on the creator\u2019s portfolio. Either side can withdraw its approval to take it down right away." : "Private. It becomes public on the creator\u2019s portfolio only when both sides approve this exact text.") + "</p>" +
          '<div class="dr-row">' + (iOk ? "" : '<button type="button" class="ccx-btn small" data-live="card-yes" data-entry="' + esc(x.work.id) + '" data-hash="' + esc(card.card_hash) + '">Approve this exact card</button>') +
          (myHash ? '<button type="button" class="ccx-btn small ghost" data-live="card-no" data-entry="' + esc(x.work.id) + '" data-public="' + (cOk && bOk ? "1" : "0") + '">Withdraw my approval</button>' : "") + "</div>";
      }
      h += '<form data-live-form="card" data-entry="' + esc(x.work.id) + '" class="dr-fields">' + field("Card headline", '<input name="headline" required maxlength="120" value="' + esc(card ? card.headline : x.work.title) + '">') + field("Summary (no fees or terms)", '<input name="summary" maxlength="600" value="' + esc(card ? card.summary : "") + '">') + '<div class="dr-row"><button class="ccx-btn small ghost" type="submit">Save card text (clears both approvals)</button></div></form>';
      if (side === "business" && canManage) h += '<form data-live-form="rehire" class="dr-row"><label>New deadline <input name="deadline" type="date" required value="' + isoIn(30) + '"></label><button class="ccx-btn" type="submit">Rehire: new brief, same scope, fresh terms</button></form><p class="ccx-muted">Rehire copies the brief scope into a new brief and invites ' + esc(row.creator_name) + " again. No fee, rights, signatures or messages carry over.</p>";
    }
    h += "</section>";

    // Working milestones (HC-08.07): drawn by js/milestones-live.js after the page renders
    if (executed) h += '<section class="dr-card" data-milestones-live hidden></section>';
    // Disputes and escalation (HC-08.15): drawn by js/disputes-live.js; works on a closed deal too
    if (executed) h += '<section class="dr-card" data-disputes-live hidden></section>';

    // Portfolio permission (HC-04.06): drawn by js/consent-live.js after the page renders
    if (executed) h += '<section class="dr-card" data-consent-live hidden></section>';

    // Creator Studio (HC-09): drawn by js/studio-live.js after the page renders
    h += '<section class="dr-card st-live" data-studio-live aria-labelledby="stLive"><p class="dr-skel">Loading the Studio…</p></section>';

    // Messages
    h += '<section class="dr-card" aria-labelledby="lvChat"><header class="dr-sec"><h2 id="lvChat">Messages</h2><p>Only the two sides of this deal can read these.</p></header>' +
      (x.messages.length ? '<ul class="dr-chat">' + x.messages.map(function (msg) { return '<li class="dr-msg"><b>' + esc(msg.sender_id === m.id ? "You" : msg.sender_id === row.creator_id ? row.creator_name : row.org_name) + '</b> <span class="ccx-muted">' + esc(stamp(msg.created_at)) + "</span><br>" + esc(msg.body) + "</li>"; }).join("") + "</ul>" : '<p class="ccx-muted">No messages yet.</p>') +
      '<form data-live-form="msg" class="dr-compose"><label for="lvMsg">Message</label><textarea id="lvMsg" name="body" rows="2" maxlength="4000" required></textarea><div class="dr-row"><button class="ccx-btn small" type="submit">Send</button></div></form></section>';

    // Decision timeline (from records both sides can read; routine messages excluded)
    var ev = [];
    if (row.applied_at) ev.push([row.applied_at, "Creator applied"]);
    ((x.dates && x.dates.closures) || []).forEach(function (c) {
      ev.push([c.created_at, (c.requested_side === "business" ? "Brand" : "Creator") + " asked to " + (c.kind === "completed" ? "mark the deal completed" : "cancel the deal")]);
      if (c.status === "accepted") ev.push([c.decided_at, c.kind === "completed" ? "Deal completed" : "Deal cancelled, " + money(c.still_owed_minor, c.currency) + " still paid"]);
      if (c.status === "declined") ev.push([c.decided_at, (c.kind === "completed" ? "Completion" : "Cancellation") + " declined"]);
    });
    x.versions.forEach(function (v) {
      ev.push([v.created_at, "Version " + v.version + " proposed by the " + (v.proposed_by === row.creator_id ? "creator" : "brand")]);
      v.acceptances.forEach(function (a) { ev.push([a.accepted_at, (a.party === "business" ? "Brand" : "Creator") + " accepted version " + v.version]); });
      v.declines.forEach(function (d) { ev.push([d.declined_at || d.created_at, "Creator declined version " + v.version]); });
      if (v.withdrawal) ev.push([v.withdrawal.created_at, (v.withdrawal.party === "creator" ? "Creator" : "Brand") + " withdrew version " + v.version]);
    });
    x.submissions.forEach(function (sub) { ev.push([sub.created_at, "V" + sub.round + " submitted"]); if (sub.review) ev.push([sub.review.created_at, "V" + sub.round + (sub.review.auto_approved ? " approved automatically (review window closed)" : sub.review.decision === "approved" ? " approved" : " changes requested")]); });
    x.obligations.forEach(function (o) { o.reports.forEach(function (r) { ev.push([r.reported_at, "Brand reported a payment"]); if (r.receipt) ev.push([r.receipt.responded_at, r.receipt.status === "confirmed" ? "Creator confirmed receipt" : "Creator disputed a payment"]); }); });
    ev.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    h += '<section class="dr-card" aria-labelledby="lvTl"><header class="dr-sec"><h2 id="lvTl">Decision timeline</h2><p>Times shown in your time zone.</p></header><ol>' + ev.map(function (e) { return "<li>" + esc(stamp(e[0])) + " · " + esc(e[1]) + "</li>"; }).join("") + "</ol></section>";
    return h;
  }

  /* ---------------- mount and actions ---------------- */

  function size(n) { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function attachedRounds(subs) {
    var m = {}; (subs || []).forEach(function (s) { (s.asset_ids || []).forEach(function (id) { (m[id] = m[id] || []).push(s.round); }); }); return m;
  }
  // Each round lists its own files. Bytes load only through short-lived signed URLs (hydrateMedia).
  function roundFiles(sub, media) {
    var ids = sub.asset_ids || []; if (!ids.length) return "";
    var by = {}; media.forEach(function (md) { by[md.id] = md; });
    return '<div class="lv-files" data-round-files>' + ids.map(function (id) {
      var md = by[id]; if (!md) return '<span class="ccx-muted">A file that is no longer available</span>';
      var kind = /^video\//.test(md.mime_type) ? "video" : "image";
      return '<figure class="lv-file" data-file="' + esc(md.id) + '" data-file-kind="' + kind + '" data-file-path="' + esc(md.object_path) + '" data-file-name="' + esc(md.display_name) + '">' +
        (kind === "video" ? '<video controls preload="metadata" playsinline aria-label="' + esc(md.display_name) + '"></video>' : '<img alt="' + esc(md.display_name) + '" loading="lazy">') +
        '<figcaption>' + esc(md.display_name) + ' <span class="ccx-muted">' + esc(size(md.byte_size)) + '</span> <a data-file-download rel="noopener" hidden>Download</a></figcaption></figure>';
    }).join("") + "</div>";
  }
  function hydrateMedia(el, api) {
    var figs = [].slice.call(el.querySelectorAll("[data-file-path]")); if (!figs.length || !api.mediaUrls) return;
    api.mediaUrls(figs.map(function (f) { return { object_path: f.getAttribute("data-file-path") }; })).then(function (urls) {
      figs.forEach(function (f) {
        var u = urls[f.getAttribute("data-file-path")]; if (!u) { f.setAttribute("data-file-denied", ""); return; }
        var m = f.querySelector("img,video"); if (m) m.src = u;
        var a = f.querySelector("[data-file-download]"); a.href = u + (u.indexOf("?") < 0 ? "?" : "&") + "download=" + encodeURIComponent(f.getAttribute("data-file-name")); a.hidden = false;
        f.setAttribute("data-file-ready", "");
      });
    }, function () { figs.forEach(function (f) { f.setAttribute("data-file-denied", ""); }); });
  }

  function render(el, parts) {
    var api = L();
    el.removeAttribute("data-live-ready");
    el.innerHTML = '<p class="dr-skel" aria-busy="true">Loading the shared record…</p>';
    if (!api) { el.innerHTML = unavailable("The connection module did not load."); return Promise.resolve(); }
    return api.available(true).then(function (ok) {
      if (!ok) {
        var why = api.unavailableReason && api.unavailableReason();
        el.innerHTML = why === "unreachable" ? unreachable(api.unavailableError()) : unavailable("Sign in to use connected deals.");
        return;
      }
      return api.me(true).then(function (m) {
        if (parts[0] && parts[1]) {
          // deal_dates first: it applies an automatic approval (HC-08.13) before the deal is read.
          var datesP = api.dealDates ? api.dealDates(parts[0], parts[1]).catch(function () { return null; }) : Promise.resolve(null);
          return datesP.then(function (dates) { return Promise.all([api.deal(parts[0], parts[1]), m.side === "business" ? api.orgs() : Promise.resolve([]), dates,
            api.dealUsage ? api.dealUsage(parts[0], parts[1]).catch(function () { return null; }) : null,
            api.dealExclusivity ? api.dealExclusivity(parts[0], parts[1]).catch(function () { return null; }) : null]); }).then(function (r) {
            if (r[0]) { r[0].dates = r[2]; r[0].usage = r[3]; r[0].excl = r[4]; }
            var x = r[0];
            if (!x) { el.innerHTML = '<div data-live-denied>' + head("Deal not available", "It does not exist, or this account is not a party to it. Deals are visible only to the invited creator and the brand's team.", m.side) + '<p><a href="#/deal-room/live">All connected deals</a></p></div>'; return; }
            var org = r[1].filter(function (o) { return o.id === x.row.org_id; })[0];
            el.innerHTML = banner(m) + errBox() + dealView(m, x, x.row.my_org_role || (org && org.role));
            el.setAttribute("data-live-ready", "deal");
            hydrateMedia(el, api);
            var stEl = el.querySelector("[data-studio-live]");
            if (stEl && root.StudioLive) {
              var terms = x.versions.filter(function (v) { return v.id === x.row.executed_agreement_id; })[0] || x.versions[x.versions.length - 1] || {};
              root.StudioLive.mount(stEl, { brief: x.row.brief_id, creator: x.row.creator_id, deliverables: terms.deliverables || "",
                counterparty: x.row.my_side === "business" ? x.row.creator_name : x.row.org_name });
            } else if (stEl) stEl.innerHTML = '<p class="dr-err" data-st-unavailable>The Studio did not load. Reload the page to try again.</p>';
            var msEl = el.querySelector("[data-milestones-live]");
            if (msEl && root.MilestonesLive) root.MilestonesLive.mount(msEl, { brief: x.row.brief_id, creator: x.row.creator_id, side: x.row.my_side,
              canEdit: x.row.my_side === "creator" || (x.row.my_org_role || (org && org.role)) !== "viewer", closed: !!(x.dates && x.dates.closed) });
            var dpEl = el.querySelector("[data-disputes-live]");
            if (dpEl && root.DisputesLive) root.DisputesLive.mount(dpEl, { brief: x.row.brief_id, creator: x.row.creator_id, side: x.row.my_side,
              canEdit: x.row.my_side === "creator" || (x.row.my_org_role || (org && org.role)) !== "viewer" });
            var pcEl = el.querySelector("[data-consent-live]");
            if (pcEl && root.ConsentLive) root.ConsentLive.mount(pcEl, { brief: x.row.brief_id, creator: x.row.creator_id,
              counterparty: x.row.my_side === "business" ? x.row.creator_name : x.row.org_name });
          });
        }
        if (m.side === "business") {
          return api.orgs().then(function (orgs) {
            return Promise.all([orgs[0] ? api.orgBriefs(orgs[0].id) : [], api.deals()]).then(function (r) {
              var briefs = r[0];
              var first = briefs.slice(0, el._briefsShown || PAGE_BRIEFS);
              return Promise.all(first.map(function (b) { return api.applicants(b.id); })).then(function (lists) {
                var apps = {}; first.forEach(function (b, i) { apps[b.id] = lists[i]; });
                el._briefs = briefs;
                el.innerHTML = banner(m) + head("Connected deals", "Post a brief, invite an applicant, agree exact terms, then deliver and record payment, on the shared record.", "business") + errBox() + '<p class="an-jump"><button type="button" class="btn small ghost" data-an-jump>Jump to your numbers</button></p>' + deskBusiness(m, orgs, briefs, r[1], apps) + '<section class="dr-card an-live" data-analytics-live aria-labelledby="anTitle"></section>';
                el.setAttribute("data-live-ready", "desk");
                mountAnalytics(el);
                if (orgs[0]) mountBriefHints(el, orgs[0]);
              });
            });
          });
        }
        var f = oppFilters();
        return Promise.all([api.searchBriefs(f), api.deals()]).then(function (r) {
          el.innerHTML = banner(m) + head("Connected deals", "Apply to briefs, answer invitations, accept exact terms, deliver and confirm payment, on the shared record.", "creator") + errBox() + '<p class="an-jump"><button type="button" class="btn small ghost" data-an-jump>Jump to your numbers</button></p>' + deskCreator(m, r[0], r[1], f) + '<section class="dr-card an-live" data-analytics-live aria-labelledby="anTitle"></section>';
          el.setAttribute("data-live-ready", "desk");
          mountMyTrack(el);
          mountAnalytics(el);
        });
      });
    }).catch(function (e) {
      el.innerHTML = unavailable(e && e.message);
    });
  }

  // "Your numbers" (HC-14) under the desk, from my_analytics(); the deal lists come first.
  function mountAnalytics(el) {
    var an = el.querySelector("[data-analytics-live]");
    if (!an) return;
    if (root.AnalyticsLive) root.AnalyticsLive.mount(an);
    else an.innerHTML = '<p class="dr-err" data-an-error>Your numbers did not load. Reload the page to try again.</p>';
  }

  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function unreachable(e) {
    return '<div data-live-unavailable data-live-unreachable role="alert">' + head("Connected deals can\u2019t be loaded", errText(e), "") +
      '<p>Your deals are safe on the shared record; nothing was changed. <button type="button" class="ccx-btn small" data-live="retry">Try again</button></p></div>';
  }

  function unavailable(why) {
    return '<div data-live-unavailable>' + head("Connected deals are unavailable", why || "The shared record could not be reached.", "") +
      '<p>The rest of the Deal Room keeps working as a browser-only demo on this device. <a href="#/deal-room">Open the Deal Room</a> · <a href="auth.html">Sign in</a></p></div>';
  }

  /* One reader for the post form and the edit form, so both apply the same rules. */
  function readBriefTerms(g) {
    var comp = g("compensation") || "paid", bud = Math.round(parseFloat(g("budget") || "0") * 100);
    if (comp === "paid" && !(bud >= 1)) throw new Error("Add a budget above zero, or choose Product only or Unpaid.");
    if (comp === "product" && !g("product")) throw new Error("Say which product the creator gets.");
    var usage = g("usage"), t = { title: g("title"), description: g("description"), compensation: comp, product_details: g("product"), budget_minor: comp === "paid" ? bud : 0, currency: g("currency"), deadline: g("deadline"), deadline_time_zone: g("tz"), usage: usage, deliverable_count: parseInt(g("count"), 10), revision_allowance: parseInt(g("revisions"), 10), platforms: g("platforms") };
    if (usage !== "organic") { var pd = parseInt(g("paidDays"), 10); if (!(pd > 0)) throw new Error("Paid usage needs a number of days."); t.paid_usage_days = pd; }
    if (!t.deadline_time_zone) throw new Error("Add the deadline time zone.");
    return t;
  }

  function act(el, parts, p) {
    var errEl = el.querySelector("[data-live-err]");
    if (errEl) errEl.textContent = "";
    el.setAttribute("aria-busy", "true");
    return Promise.resolve().then(p).then(function (next) {
      el.removeAttribute("aria-busy");
      if (next && next.go) { location.hash = next.go; return; }
      return render(el, parts);
    }, function (e) {
      // Some failures change the record too (a rejected upload is listed as Rejected): reload, then explain.
      if (e && e.reload) return render(el, parts).then(function () { show(e); });
      // HC-08.13: a review refused because the window closed; reload to show the automatic approval.
      if (/approved automatically/.test(errText(e))) return render(el, parts).then(function () { show(e); });
      show(e);
    });
    function show(e) {
      el.removeAttribute("aria-busy");
      var t = el.querySelector("[data-live-err]");
      if (t) { t.textContent = errText(e); t.scrollIntoView({ block: "center" }); }
    }
  }

  function moreBriefsClick(el, t) {
    var api = L(), list = el.querySelector("[data-live-briefs]"), all = el._briefs || [];
    if (!list || !api) return;
    var have = list.children.length, next = all.slice(have, have + PAGE_BRIEFS);
    t.disabled = true; t.textContent = "Loading applicants…";
    Promise.all(next.map(function (b) { return api.applicants(b.id); })).then(function (lists) {
      list.insertAdjacentHTML("beforeend", next.map(function (b, i) { return briefItem(b, lists[i] || []); }).join(""));
      el._briefsShown = list.children.length;
      var row = el.querySelector("[data-briefs-more]");
      if (row) row.outerHTML = moreBriefs(list.children.length, all.length);
      var first = list.children[have]; if (first) { first.setAttribute("tabindex", "-1"); first.focus(); }
    }, function (e) {
      t.disabled = false; t.textContent = "Try again";
      var err = el.querySelector("[data-live-err]"); if (err) err.textContent = "Applicants could not be loaded: " + ((e && e.message) || "network error");
    });
  }

  function saveBriefClick(el, t) {
    var api = L(); if (!api) return;
    var keep = t.getAttribute("aria-pressed") !== "true";
    var err = el.querySelector("[data-live-err]"); if (err) err.textContent = "";
    t.disabled = true;
    api.saveBrief(t.getAttribute("data-brief"), keep).then(function (saved) {
      t.disabled = false; t.setAttribute("aria-pressed", saved ? "true" : "false"); t.textContent = saved ? "Saved" : "Save";
    }, function (e) {
      t.disabled = false;
      if (err) err.textContent = errText(e);
    });
  }

  /* HC-13.06: when a realtime notification concerns the open deal (or the desk), say so at once with a
     "Show the latest" button. The page is never reloaded under the person: a half-typed message, an open
     form or a running action stays exactly as it is until they choose to reload. */
  function liveRefresh(el, parts) {
    function onLive(ev) {
      if (!document.body.contains(el)) { document.removeEventListener("ch-live-change", onLive); return; }
      var d = (ev && ev.detail) || {}, onDeal = !!(parts[0] && parts[1]);
      if (onDeal && !(d.brief_id === parts[0] && d.creator_id === parts[1])) return;
      if (!onDeal && parts.length) return;
      if (!el.hasAttribute("data-live-ready")) return; // still loading: the fresh render includes the change
      var n = el.querySelector("[data-live-changed]");
      if (!n) {
        el.insertAdjacentHTML("afterbegin", '<p class="dr-callout lv-changed" data-live-changed role="status"><span>' + (onDeal ? "This deal" : "Your deals") + ' changed just now.</span> <button type="button" class="ccx-btn small" data-live="live-latest">Show the latest</button></p>');
        n = el.querySelector("[data-live-changed]");
      }
      n.setAttribute("data-live-changed", String(Date.now()));
    }
    document.addEventListener("ch-live-change", onLive);
  }

  function mount(el, parts) {
    if (!el) return;
    parts = parts || [];
    render(el, parts);
    liveRefresh(el, parts);
    var api = L();
    el.addEventListener("click", function (ev) {
      var t = ev.target.closest("[data-live]"); if (!t || !el.contains(t)) return;
      var k = t.getAttribute("data-live"), ds = t.dataset;
      if (k === "live-latest") { var y = window.scrollY; t.disabled = true; render(el, parts).then(function () { window.scrollTo(0, y); }); return; }
      if (k === "retry") { t.disabled = true; t.textContent = "Trying again\u2026"; render(el, parts); return; }
      if (k === "more-rows") {
        var sec = t.closest("section"); if (sec) [].forEach.call(sec.querySelectorAll("ul.ccx-list > li[hidden]"), function (li) { li.hidden = false; });
        var row = t.closest("[data-rows-more]"); var next = row && row.previousElementSibling && row.previousElementSibling.children[PAGE_LIST];
        if (row) row.remove();
        if (next) { var f = next.querySelector("a, button, input"); if (f) f.focus(); }
        return;
      }
      if (k === "more-briefs") { moreBriefsClick(el, t); return; }
      if (k === "opp-clear") { keepOppFilters({}); render(el, parts); return; }
      if (k === "save-brief") { saveBriefClick(el, t); return; }
      if (k === "brief-history") {
        var hs = t.parentNode.querySelector("[data-history-slot]"), hapi = L();
        if (!hs || !hapi || hs.getAttribute("data-loaded")) return;
        hapi.briefChanges(ds.brief).then(function (rows) { hs.innerHTML = historyHtml(rows); hs.setAttribute("data-loaded", "1"); }, function (e) { hs.innerHTML = '<p class="ccx-muted">The history did not load: ' + esc(errText(e)) + "</p>"; });
        return;
      }
      if (k === "show-counter") { var c = el.querySelector("[data-live-counter]"); if (c) { c.hidden = false; c.querySelector("input").focus(); } return; }
      t.disabled = true;
      act(el, parts, function () {
        if (k === "invite") return api.invite(ds.brief, ds.creator).then(function () { return { go: dealHref(ds.brief, ds.creator) }; });
        if (k === "invite-yes") return api.answerInvite(ds.invitation, parseInt(ds.version, 10), true);
        if (k === "invite-no") return api.answerInvite(ds.invitation, parseInt(ds.version, 10), false);
        if (k === "accept") return api.accept(ds.agreement, ds.hash);
        if (k === "decline") { var r = root.prompt("Reason for declining (shared with the brand):", ""); if (!r) return; return api.decline(ds.agreement, ds.hash, r); }
        if (k === "offer-withdraw") { var wr = root.prompt("Withdraw this offer? It can no longer be accepted. Reason (optional, shared with the other side):", ""); if (wr === null) return; return api.withdrawOffer(ds.agreement, wr); }
        if (k === "consent") return api.consent(ds.agreement, ds.yes === "1");
        if (k === "received") return api.answerPayment(ds.report, true, "");
        if (k === "dispute") { var n = root.prompt("What is wrong with this payment?", ""); if (!n) return; return api.answerPayment(ds.report, false, n); }
        if (k === "card-yes") return api.approveCard(ds.entry, ds.hash, true);
        if (k === "card-no") { if (ds.public === "1" && !root.confirm("Withdraw your approval? The card is taken off the creator\u2019s public portfolio right away.")) return; return api.approveCard(ds.entry, null, false); }
        if (k === "ext-approve") return api.answerExtension(ds.ext, true, "");
        if (k === "ext-decline") { var dn = root.prompt("Why not? (optional, shared with the other side)", ""); if (dn === null) return; return api.answerExtension(ds.ext, false, dn); }
        if (k === "ext-withdraw") return api.withdrawExtension(ds.ext);
        if (k === "ren-accept") { if (!root.confirm("Accept this renewal? Paid usage is extended by " + ds.days + " days for both sides.")) return; return api.answerRenewal(ds.ren, true, ""); }
        if (k === "ren-decline") { var rn = root.prompt("Why not? (optional, shared with the other side)", ""); if (rn === null) return; return api.answerRenewal(ds.ren, false, rn); }
        if (k === "ren-withdraw") return api.withdrawRenewal(ds.ren);
        if (k === "closure-accept") { if (!root.confirm(ds.kind === "completed" ? "Mark this deal completed? No more rounds or terms can be added; payments carry on as signed." : "Cancel this deal? No more work can be added, and the rest of the unpaid fee is waived.")) return; return api.answerClosure(ds.closureId, true, "").then(function (r) { if (r === "expired") { var ce = new Error("This request expired because the deal changed since it was made (signed terms, a payment or the delivery). Ask again if it is still needed."); ce.reload = true; throw ce; } }); }
        if (k === "closure-decline") { var cn = root.prompt("Why not? (optional, shared with the other side)", ""); if (cn === null) return; return api.answerClosure(ds.closureId, false, cn); }
        if (k === "closure-withdraw") return api.withdrawClosure(ds.closureId);
        if (k === "review-extend") { if (!root.confirm("Extend the review window by 7 days? This can be done once per deal.")) return; return api.extendReview(parts[0], parts[1]); }
        if (k === "media-delete") { if (!root.confirm("Delete this file? It has not been submitted, so the brand never saw it.")) return; return api.deleteMedia(ds.mediaId); }
      });
    });
    el.addEventListener("submit", function (ev) {
      var f = ev.target.closest("form[data-live-form]"); if (!f) return;
      ev.preventDefault();
      var k = f.getAttribute("data-live-form"), ds = f.dataset, g = function (n) { return f.elements[n] ? String(f.elements[n].value || "").trim() : ""; };
      var submitter = ev.submitter;
      // HC-18.15: one request per submit; a second click or Enter while it is pending is ignored.
      if (f.hasAttribute("data-live-pending")) return;
      var subs = [].slice.call(f.querySelectorAll('button[type="submit"], button:not([type])'));
      f.setAttribute("data-live-pending", ""); subs.forEach(function (b) { b.disabled = true; });
      var done = function () { f.removeAttribute("data-live-pending"); subs.forEach(function (b) { b.disabled = false; }); };
      act(el, parts, function () {
        if (k === "workspace") return api.switchWorkspace(g("org")).then(function () { if (root.CH_WORKSPACE) root.CH_WORKSPACE.changed(); });
        if (k === "ext-request") return api.requestExtension(parts[0], parts[1], g("date"), g("reason"));
        if (k === "ren-request") {
          var rd = parseInt(g("days"), 10); if (!(rd >= 1 && rd <= 3650)) throw new Error("Renew for 1 to 3650 days.");
          var rf = Math.round(parseFloat(g("fee") || "0") * 100); if (!(rf >= 0)) throw new Error("The fee must be zero or more.");
          return api.requestRenewal(parts[0], parts[1], rd, rf, g("note"));
        }
        if (k === "closure-request") {
          if (ds.kind === "cancelled") { var ow = Math.round(parseFloat(g("owed")) * 100); if (!(ow >= 0)) throw new Error("Enter what the business still pays (0 or more)."); return api.requestClosure(parts[0], parts[1], "cancelled", g("reason"), ow); }
          return api.requestClosure(parts[0], parts[1], "completed", g("reason"), null);
        }
        if (k === "opp-filter") {
          var nf = {};
          ["q", "min", "usage", "platform", "due", "sort"].forEach(function (n) { var v = g(n); if (v) nf[n] = v; });
          if (nf.q && EMAIL_RE.test(nf.q)) delete nf.q;
          if (nf.sort === "newest") delete nf.sort;
          if (f.elements.saved && f.elements.saved.checked) nf.saved = true;
          if (f.elements.notApplied && f.elements.notApplied.checked) nf.notApplied = true;
          keepOppFilters(nf);
          return;
        }
        if (k === "org") return api.createOrg(g("name"));
        if (k === "website") return api.setOrgWebsite(ds.org, g("website"));
        if (k === "cap") {
          if (!(f.elements.on && f.elements.on.checked)) return api.setApplicantCap(ds.brief, null);
          var cn = parseInt(g("cap"), 10); if (!(cn >= 1 && cn <= 10000)) throw new Error("Set a limit from 1 to 10000, or untick Limit applicants.");
          return api.setApplicantCap(ds.brief, cn);
        }
        if (k === "brief") return api.postBrief(ds.org, readBriefTerms(g));
        if (k === "brief-edit") return api.reviseBrief(ds.brief, readBriefTerms(g));
        if (k === "apply") return api.apply(ds.brief, parseInt(ds.version, 10), g("note"));
        if (k === "propose") return api.propose(parts[0], parts[1], readTerms(f));
        if (k === "counter") return api.counter(ds.agreement, ds.hash, readTerms(f));
        if (k === "contact") return api.saveContact({ email: g("email"), phone: g("phone"), handle: g("handle") });
        if (k === "submit") {
          var assets = [].slice.call(f.querySelectorAll('input[name="asset"]:checked')).map(function (c) { return c.value; });
          if (!g("url") && !assets.length) throw new Error("Add a link or choose at least one uploaded file.");
          return api.submit(ds.agreement, g("note"), g("url"), assets);
        }
        if (k === "media") {
          var files = [].slice.call((f.elements.files && f.elements.files.files) || []);
          if (!files.length) throw new Error("Choose a file to upload.");
          var bad = files.map(api.mediaProblem).filter(Boolean); if (bad.length) throw new Error(bad.join(" "));
          var prog = f.querySelector("[data-upload-progress]");
          var onProgress = function (file) { return function (sent, total, from) {
            if (!prog) return;
            prog.hidden = false;
            prog.querySelector("progress").value = total ? Math.round(sent * 100 / total) : 0;
            prog.querySelector("span").textContent = "Uploading “" + file.name + "”: " + mbs(sent) + " of " + mbs(total) + (from ? " (continued from " + mbs(from) + ")" : "");
            prog.setAttribute("data-sent", String(sent)); prog.setAttribute("data-from", String(from || 0));
          }; };
          return files.reduce(function (p, file) { return p.then(function () { return api.uploadMedia(ds.agreement, file, onProgress(file)); }); }, Promise.resolve())
            .catch(function (err) { err.reload = true; throw err; });
        }
        if (k === "review") { var approve = !submitter || submitter.value === "approve"; if (!approve && !g("feedback")) throw new Error("Write what should change before requesting a revision."); return api.review(ds.submission, approve, g("feedback")); }
        if (k === "pay") return api.reportPayment(ds.obligation, Math.round(parseFloat(g("amount")) * 100), g("date"), g("method"), g("ref"));
        if (k === "card") return api.saveCard(ds.entry, g("headline"), g("summary"));
        if (k === "msg") return api.sendMessage(parts[0], parts[1], g("body"));
        if (k === "rehire") return api.rehire(parts[0], parts[1], g("deadline")).then(function (id) { return { go: dealHref(id, parts[1]) }; });
      }).then(done, done);
    });
  }

  root.DealLive = { mount: mount };
})(window);
