/* Company profile and setup checklist — js/company-profile-live.js (HC-05.02, HC-05.01)
 *
 * Brand desk: a "Company profile" card (section[data-company-card]) with a short setup checklist (profile, website, first brief,
 * team) and, for owners and admins, a form for about, industry, country and team size. Members and viewers read it.
 * Creators: a "About this brand" disclosure (details[data-company-b="<brief>"]) on each open brief, loaded when opened. It shows
 * the website, a short description, industry, country, team size and how many creators the brand has hired through Creator Hub.
 * Nothing is verified: the text is written by the brand. The server rules are in 20261203114000_company_profiles.sql
 * (set_org_profile, my_company_profile, company_profile_for_brief, org_onboarding). js/deal-live.js only renders the two hooks. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see company profiles."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  var INDUSTRY = { beauty: "Beauty", home: "Home", tech: "Tech", food: "Food and drink", fitness: "Fitness", fashion: "Fashion", finance: "Finance", travel: "Travel", parenting: "Parenting", gaming: "Gaming", other: "Other" };
  var SIZE = { solo: "Just me", "2-10": "2 to 10 people", "11-50": "11 to 50 people", "51-200": "51 to 200 people", "201+": "More than 200 people" };
  var STEP = {
    profile: ["Describe your company", "About, industry and country."],
    website: ["Add your website", "Creators look you up before they apply."],
    brief: ["Publish your first brief", "Drafts count; publishing is a separate step."],
    team: ["Invite a teammate", "A second member or a pending invitation."]
  };
  function countryName(code) {
    try { return new Intl.DisplayNames(["en"], { type: "region" }).of(String(code).toUpperCase()) || code; } catch (e) { return code; }
  }
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : ""; }
  function opts(map, cur, blank) {
    return '<option value="">' + esc(blank) + "</option>" + Object.keys(map).map(function (k) { return '<option value="' + esc(k) + '"' + (k === cur ? " selected" : "") + ">" + esc(map[k]) + "</option>"; }).join("");
  }

  /* ---- creator side ---- */
  function aboutHtml(p) {
    var chips = [];
    if (p.industry) chips.push('<li data-company-industry>' + esc(INDUSTRY[p.industry] || p.industry) + "</li>");
    if (p.country) chips.push('<li data-company-country>' + esc(countryName(p.country)) + "</li>");
    if (p.size_band) chips.push('<li data-company-size>' + esc(SIZE[p.size_band] || p.size_band) + "</li>");
    var hires = Number(p.hires || 0);
    var h = "";
    if (p.about) h += '<p class="cp-about" data-company-about>' + esc(p.about) + "</p>";
    if (chips.length) h += '<ul class="cp-chips">' + chips.join("") + "</ul>";
    if (safeUrl(p.website)) h += '<p><i class="ch-ico i-globe" aria-hidden="true"></i><a href="' + esc(safeUrl(p.website)) + '" rel="noopener nofollow noreferrer" target="_blank" data-company-site>' + esc(p.website) + "</a></p>";
    if (hires > 0) h += '<p class="ccx-muted" data-company-hires>' + hires + " creator" + (hires === 1 ? "" : "s") + " hired through Creator Hub.</p>";
    if (!h) h = '<p class="ccx-muted" data-company-empty>' + esc(p.name || "This brand") + " has not added a profile yet.</p>";
    return h + '<p class="ccx-muted small">Written by the brand. Creator Hub does not verify it.</p>';
  }
  function bindBrief(d) {
    d.setAttribute("data-company-bound", "1");
    d.addEventListener("toggle", function () {
      if (!d.open || d.getAttribute("data-company-done")) return;
      d.setAttribute("data-company-done", "loading");
      var box = d.querySelector("[data-company-body]") || d;
      rpc("company_profile_for_brief", { target_brief: d.getAttribute("data-company-b") }).then(function (p) {
        box.innerHTML = aboutHtml(p || {}); d.setAttribute("data-company-done", "1");
      }, function (e) { box.innerHTML = '<p class="ccx-muted">' + esc(errText(e)) + "</p>"; d.removeAttribute("data-company-done"); });
    });
  }

  /* ---- brand side ---- */
  function checklistHtml(ob) {
    var steps = (ob && ob.steps) || [];
    return '<p class="cp-progress" data-company-progress><b>' + esc(ob.done) + " of " + esc(ob.total) + " set up.</b></p>" +
      '<ol class="cp-steps" data-company-steps>' + steps.map(function (s) {
        var t = STEP[s.key] || [s.key, ""];
        return '<li data-step="' + esc(s.key) + '" data-done="' + (s.done ? "1" : "") + '"><i class="ch-ico ' + (s.done ? "i-check" : "i-clock") + '" aria-hidden="true"></i> <b>' + esc(t[0]) + "</b>" + (s.done ? ' <span class="ccx-pill completed">Done</span>' : ' <span class="ccx-muted">' + esc(t[1]) + "</span>") + "</li>";
      }).join("") + "</ol>";
  }
  function formHtml(p, id) {
    return '<form data-company-form data-org="' + esc(id) + '" class="dr-fields" novalidate>' +
      '<label>About your company <textarea name="about" rows="4" maxlength="1000" placeholder="What you sell, who it is for, the kind of creators you work with.">' + esc(p.about || "") + "</textarea></label>" +
      '<label>Industry <select name="industry">' + opts(INDUSTRY, p.industry, "Not set") + "</select></label>" +
      '<label>Country (two letters) <input name="country" maxlength="2" autocomplete="country" pattern="[A-Za-z]{2}" placeholder="US" value="' + esc(p.country || "") + '"></label>' +
      '<label>Team size <select name="size">' + opts(SIZE, p.size_band, "Not set") + "</select></label>" +
      '<div class="dr-row"><button class="ccx-btn small" type="submit">Save profile</button></div></form>';
  }
  function readHtml(p, orgName) {
    return aboutHtml(Object.assign({ name: orgName }, p, { hires: 0 })) + '<p class="ccx-muted">Ask an owner or admin to change the company profile.</p>';
  }
  function mountCard(sec) {
    var id = sec.getAttribute("data-org");
    sec.setAttribute("data-company-state", "loading");
    return Promise.all([rpc("my_company_profile", { target_org: id }), rpc("org_onboarding", { target_org: id })]).then(function (r) {
      var p = r[0] || {}, ob = r[1] || { steps: [], done: 0, total: 0 };
      sec.hidden = false;
      sec.innerHTML = '<header class="dr-sec"><h2><i class="ch-ico i-network" aria-hidden="true"></i>Company profile</h2><p>Creators see this on your open briefs. Everything is optional and written by you.</p></header>' +
        (ob.complete ? "" : checklistHtml(ob)) + (p.can_edit ? formHtml(p, id) : readHtml(p, p.name)) +
        '<p class="lv-msg" role="status" data-company-msg></p>';
      sec.setAttribute("data-company-state", ob.complete ? "complete" : "open");
      var f = sec.querySelector("form");
      if (f) f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = sec.querySelector("[data-company-msg]"), btn = f.querySelector("button"), country = f.elements.country.value.trim();
        if (country && !/^[A-Za-z]{2}$/.test(country)) { msg.textContent = "Country is a two-letter code such as US or GB."; msg.setAttribute("data-bad", "1"); return; }
        btn.disabled = true; msg.removeAttribute("data-bad"); msg.textContent = "";
        rpc("set_org_profile", { target_org: id, new_about: f.elements.about.value, new_industry: f.elements.industry.value || null, new_country: country || null, new_size: f.elements.size.value || null })
          .then(function () { return mountCard(sec).then(function () { var m = sec.querySelector("[data-company-msg]"); if (m) m.textContent = "Saved."; }); },
            function (e) { btn.disabled = false; msg.textContent = errText(e); msg.setAttribute("data-bad", "1"); });
      });
    }, function (e) { sec.hidden = false; sec.innerHTML = '<p class="ccx-muted">The company profile did not load: ' + esc(errText(e)) + "</p>"; sec.setAttribute("data-company-state", "error"); });
  }

  function scan() {
    var doc = root.document; if (!doc) return;
    Array.prototype.forEach.call(doc.querySelectorAll("details[data-company-b]:not([data-company-bound])"), bindBrief);
    Array.prototype.forEach.call(doc.querySelectorAll("section[data-company-card]:not([data-company-state])"), mountCard);
  }
  if (root.document) {
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 50); };
    var start = function () {
      if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true });
      scan();
    };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
  }
  root.CompanyProfileLive = { scan: scan, aboutHtml: aboutHtml };
})(typeof window !== "undefined" ? window : globalThis);
