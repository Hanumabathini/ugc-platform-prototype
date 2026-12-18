/* Find Creators on the shared database (HC-05.06, HC-05.07, HC-05.09, HC-05.10), for signed-in
 * business accounts. The signed-out demo keeps the sample directory in app.js.
 *
 *   - search (HC-05.06): search_creators() searches listed creators only, by name, headline, skills,
 *     niches and location, with filters (HC-05.07) from creator_search_facets(): niche, format,
 *     language, highest rate, availability and open to deals; sorted and paged on the server, 20 at a time.
 *   - comparison (HC-05.09): tick two to four creators and compare_creators() lays their rates,
 *     turnaround, availability, formats, usage and past work side by side, including how many signed
 *     deals each has with your organizations.
 *   - shortlists (HC-05.10): named lists that belong to your organization (org_shortlists()); every
 *     member reads them, owners, admins and members change them, viewers only read. A creator who stops
 *     being listed stays on the list without their details.
 * The server decides everything (20261203087000_creator_discovery.sql,
 * 20261203087100_creator_shortlists_compare.sql); this file only renders and calls it. */
(function (root) {
  "use strict";
  var PAGE = 20;
  var S = { rosterIds: [], rosterEdit: false, roster: null, q: "", niche: "", format: "", lang: "", rate: "", avail: "", open: true, sort: "recent", page: 0,
    rows: [], total: 0, facets: null, compare: [], cmpRows: null, orgs: [], org: "", lists: [], list: "",
    msg: "", err: "", loading: false, blocked: "", box: null, seq: 0 };
  var AVAIL = { available: "Available", limited: "Limited availability", unavailable: "Not taking work" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function signedIn() { var A = root.CH_AUTH; return !!(A && A.user && !A.demo && A.client); }
  function rpc(name, args) {
    if (!signedIn()) return Promise.reject(new Error("Sign in to find creators."));
    return root.CH_AUTH.client.rpc(name, args || {}).then(function (r) {
      if (r.error) throw new Error(r.error.message || "That did not work.");
      return r.data;
    });
  }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function money(n) { return n == null || n === "" ? "Rate on request" : "$" + Number(n).toLocaleString("en-US") + " per video"; }
  function turn(n) { return n == null ? "" : n + "-day turnaround"; }
  function chips(list) { list = arr(list); return list.length ? '<div class="chip-row cl-chips">' + list.map(function (x) { return '<span class="chip">' + esc(x) + '</span>'; }).join("") + "</div>" : ""; }
  function opts(items, cur, any) {
    return '<option value="">' + esc(any) + "</option>" + arr(items).map(function (f) {
      var v = f && typeof f === "object" ? f.value : f, c = f && typeof f === "object" && f.count != null ? " (" + f.count + ")" : "";
      return '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + ">" + esc(v) + c + "</option>";
    }).join("");
  }
  function currentList() { return S.lists.filter(function (l) { return l.id === S.list; })[0] || null; }
  function canEditOrg() { var o = S.orgs.filter(function (x) { return x.id === S.org; })[0]; return !!o && o.role !== "viewer"; }

  function filtersHtml() {
    var f = S.facets || {};
    return '<form class="card cl-filters" data-cl-form role="search" aria-label="Find creators">' +
      '<div class="cl-row"><label for="clQ">Search</label><input id="clQ" type="search" autocomplete="off" maxlength="80" placeholder="Name, skill, niche or city" value="' + esc(S.q) + '">' +
      '<button class="btn" type="submit">Search</button></div>' +
      '<div class="cl-row cl-wrap">' +
      '<label>Niche <select id="clNiche">' + opts(f.niches, S.niche, "Any niche") + "</select></label>" +
      '<label>Format <select id="clFormat">' + opts(f.formats, S.format, "Any format") + "</select></label>" +
      '<label>Language <select id="clLang">' + opts(f.languages, S.lang, "Any language") + "</select></label>" +
      '<label>Highest rate ($) <input id="clRate" type="number" min="1" max="100000" step="1" inputmode="numeric" value="' + esc(S.rate) + '"></label>' +
      '<label>Availability <select id="clAvail">' +
      [["", "Any"], ["not_unavailable", "Taking work"], ["available", "Available"], ["limited", "Limited"], ["unavailable", "Not taking work"]].map(function (a) { return '<option value="' + a[0] + '"' + (a[0] === S.avail ? " selected" : "") + ">" + a[1] + "</option>"; }).join("") + "</select></label>" +
      '<label>Sort <select id="clSort">' +
      [["recent", "Recently updated"], ["rate_low", "Rate: low to high"], ["rate_high", "Rate: high to low"], ["turnaround", "Fastest turnaround"], ["name", "Name"]].map(function (a) { return '<option value="' + a[0] + '"' + (a[0] === S.sort ? " selected" : "") + ">" + a[1] + "</option>"; }).join("") + "</select></label>" +
      '<label class="cl-check"><input id="clOpen" type="checkbox"' + (S.open ? " checked" : "") + "> Open to deals only</label>" +
      "</div></form>";
  }

  function cardHtml(c) {
    var on = S.compare.some(function (x) { return x.id === c.creator_id; });
    var meta = [c.location, money(c.rate_usd), turn(c.turnaround_days), AVAIL[c.availability] || "", c.portfolio_count ? c.portfolio_count + " portfolio piece" + (c.portfolio_count === 1 ? "" : "s") : "No portfolio yet"].filter(Boolean);
    var list = currentList(), inList = list && arr(list.entries).some(function (e) { return e.creator_id === c.creator_id; });
    return '<article class="card cl-card" data-cl-card="' + esc(c.creator_id) + '">' +
      '<div class="cl-head">' + (root.CH_IMG ? root.CH_IMG.avatar(c.name, c.avatar_url) : "") + '<h3 class="cl-name"><a href="#/in/' + esc(c.creator_id) + '">' + esc(c.name) + "</a></h3></div>" +
      (c.headline ? "<p>" + esc(c.headline) + "</p>" : "") +
      '<p class="small muted">' + esc(meta.join(" · ")) + (c.open_to_deals === false ? " · Not open to new deals" : "") + "</p>" +
      '<p class="small tr-slot" data-track-c="' + esc(c.creator_id) + '"></p>' +
      '<p class="small tr-slot" data-review-c="' + esc(c.creator_id) + '"></p>' +
      chips(c.niches) +
      '<div class="cl-actions"><label class="cl-check"><input type="checkbox" data-cl-cmp="' + esc(c.creator_id) + '" data-cl-cmp-name="' + esc(c.name) + '"' + (on ? " checked" : "") + (!on && S.compare.length >= 4 ? " disabled" : "") + "> Compare</label>" +
      (list && list.can_edit ? (inList ? '<span class="small muted" data-cl-in-list>On ' + esc(list.name) + "</span>"
        : '<button class="btn small" type="button" data-cl-add="' + esc(c.creator_id) + '">Save to ' + esc(list.name) + "</button>") : "") +
      (S.rosterEdit && S.org ? (S.rosterIds.indexOf(c.creator_id) >= 0 ? '<span class="small muted" data-cl-in-roster>On your roster</span>'
        : '<button class="btn small" type="button" data-cl-roster-add="' + esc(c.creator_id) + '">Add to roster</button>') : "") +
      "</div></article>";
  }

  function resultsHtml() {
    if (S.err) return '<div class="empty" data-cl-error><b>Search did not load.</b>' + esc(S.err) + ' <button class="linkbtn" type="button" data-cl-retry>Try again</button></div>';
    if (S.loading && !S.rows.length) return '<p class="small muted">Searching…</p>';
    if (!S.rows.length) return '<div class="empty" data-search data-cl-empty><b>No creators match.</b>Only creators who list their profile appear here. Try fewer filters.</div>';
    var from = S.page * PAGE + 1, to = S.page * PAGE + S.rows.length;
    return '<p class="small muted" data-cl-count>' + S.total + " creator" + (S.total === 1 ? "" : "s") + " · showing " + from + "–" + to + "</p>" +
      '<div class="creator-grid" data-cl-results>' + S.rows.map(cardHtml).join("") + "</div>" +
      (S.total > PAGE ? '<div class="toolbar cl-pager"><button class="btn small" type="button" data-cl-prev' + (S.page ? "" : " disabled") + '>Previous</button>' +
        '<span class="small muted">Page ' + (S.page + 1) + " of " + Math.ceil(S.total / PAGE) + "</span>" +
        '<button class="btn small" type="button" data-cl-next' + (to < S.total ? "" : " disabled") + ">Next</button></div>" : "");
  }

  function compareHtml() {
    if (!S.compare.length) return "";
    var h = '<section class="card cl-compare" data-cl-compare aria-label="Compare creators"><h2>Compare</h2><p class="small muted">' +
      S.compare.map(function (x) { return esc(x.name) + ' <button class="linkbtn" type="button" data-cl-uncmp="' + esc(x.id) + '" aria-label="Remove ' + esc(x.name) + ' from comparison">Remove</button>'; }).join(" · ") + "</p>" +
      '<button class="btn small" type="button" data-cl-docompare' + (S.compare.length >= 2 ? "" : " disabled") + ">" + (S.compare.length >= 2 ? "Compare " + S.compare.length + " creators" : "Pick at least two") + "</button>";
    if (S.cmpRows) {
      var R = S.cmpRows;
      var line = function (label, fn) { return "<tr><th scope=\"row\">" + esc(label) + "</th>" + R.map(function (r) { return "<td>" + fn(r) + "</td>"; }).join("") + "</tr>"; };
      var list = function (k) { return function (r) { return esc(arr(r[k]).join(", ") || "—"); }; };
      h += '<div class="cl-table-wrap"><table class="nl-table cl-table" data-cl-compare-table><thead><tr><th scope="col">Creator</th>' +
        R.map(function (r) { return '<th scope="col"><a href="#/in/' + esc(r.creator_id) + '">' + esc(r.name) + "</a></th>"; }).join("") + "</tr></thead><tbody>" +
        line("Rate", function (r) { return esc(money(r.rate)); }) +
        line("Turnaround", function (r) { return esc(r.turn == null ? "—" : r.turn + " days"); }) +
        line("Availability", function (r) { return esc(AVAIL[r.availability] || "—"); }) +
        line("Open to deals", function (r) { return r.open_to_deals ? "Yes" : "No"; }) +
        line("Niches", list("niches")) + line("Formats", list("formats")) + line("Languages", list("languages")) +
        line("Skills", list("skills")) + line("Usage offered", list("usage")) +
        line("On-time delivery", function (r) { return '<span data-track-c="' + esc(r.creator_id) + '" data-track-full></span>'; }) +
        line("Reviews", function (r) { return '<span data-review-c="' + esc(r.creator_id) + '"></span>'; }) +
        line("Portfolio pieces", function (r) { return esc(r.portfolio_count); }) +
        line("Public work cards", function (r) { return esc(r.public_cards); }) +
        line("Signed deals with you", function (r) { return esc(r.deals_with_us); }) +
        "</tbody></table></div>" +
        (R.length < S.compare.length ? '<p class="small muted">Some creators are no longer listed and are left out.</p>' : "");
    }
    return h + "</section>";
  }

  function shortlistsHtml() {
    var h = '<section class="section cl-lists" data-cl-shortlists><div class="section-head"><h2>Shortlists</h2><p>Saved for your whole team. Members can change them; viewers can read them.</p></div><div class="card">';
    if (!S.orgs.length) return h + '<div class="empty" data-cl-noorg><b>No brand yet.</b>Create your brand in the <a href="#/deal-room/live">Deal Room</a> to keep shortlists.</div></div></section>';
    if (S.orgs.length > 1) h += '<label>Brand <select id="clOrg">' + S.orgs.map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === S.org ? " selected" : "") + ">" + esc(o.name || "Brand") + "</option>"; }).join("") + "</select></label> ";
    if (S.lists.length) h += '<label>Shortlist <select id="clList">' + S.lists.map(function (l) { return '<option value="' + esc(l.id) + '"' + (l.id === S.list ? " selected" : "") + ">" + esc(l.name) + " (" + arr(l.entries).length + ")</option>"; }).join("") + "</select></label>";
    if (canEditOrg()) h += '<form class="cl-row" data-cl-newlist><label for="clNewList">New shortlist</label><input id="clNewList" maxlength="60" placeholder="e.g. Spring launch"><button class="btn small" type="submit">Create shortlist</button></form>';
    else h += '<p class="small muted" data-cl-readonly>You are a viewer on this brand, so shortlists are read-only.</p>';
    var l = currentList();
    if (!l) return h + (S.lists.length ? "" : '<p class="small muted" data-cl-nolists>No shortlists yet.</p>') + "</div></section>";
    if (l.can_edit) h += '<form class="cl-row" data-cl-rename><label for="clRename">Name</label><input id="clRename" maxlength="60" value="' + esc(l.name) + '"><button class="btn small" type="submit">Rename</button>' +
      '<button class="btn small" type="button" data-cl-dellist>Delete shortlist</button></form>';
    var ents = arr(l.entries);
    h += ents.length ? '<ul class="list" data-cl-entries>' + ents.map(function (e) {
      var head = e.visible ? '<a href="#/in/' + esc(e.creator_id) + '">' + esc(e.name) + "</a> <span class=\"small muted\">" + esc([e.headline, money(e.rate), turn(e.turn)].filter(Boolean).join(" · ")) + '</span><br><span class="small tr-slot" data-track-c="' + esc(e.creator_id) + '"></span> <span class="small tr-slot" data-review-c="' + esc(e.creator_id) + '"></span>'
        : '<span class="muted">No longer listed</span>';
      return '<li data-cl-entry="' + esc(e.creator_id) + '"><span style="flex:1">' + head +
        (l.can_edit ? '<br><label class="small">Note <input data-cl-note="' + esc(e.creator_id) + '" maxlength="280" value="' + esc(e.note) + '"></label> <button class="linkbtn" type="button" data-cl-savenote="' + esc(e.creator_id) + '">Save note</button>'
          : (e.note ? '<br><span class="small">' + esc(e.note) + "</span>" : "")) + "</span>" +
        (e.visible ? '<label class="cl-check small"><input type="checkbox" data-cl-cmp="' + esc(e.creator_id) + '" data-cl-cmp-name="' + esc(e.name) + '"' + (S.compare.some(function (x) { return x.id === e.creator_id; }) ? " checked" : "") + "> Compare</label>" : "") +
        (l.can_edit ? ' <button class="linkbtn" type="button" data-cl-remove="' + esc(e.creator_id) + '">Remove</button>' : "") + "</li>";
    }).join("") + "</ul>" : '<p class="small muted" data-cl-listempty>Nobody on this shortlist yet. Use “Save to ' + esc(l.name) + '” on a creator.</p>';
    return h + "</div></section>";
  }

  /* The filter form is drawn once per mount (and when facets arrive) so typing and picking filters is
     never interrupted; everything else is redrawn from state. */
  function drawForm() {
    var box = S.box; if (!box || !box.isConnected || S.blocked) return;
    var f = box.querySelector("[data-cl-formslot]"); if (!f) return;
    f.innerHTML = filtersHtml(); bindForm(box);
  }
  /* Muse fixes: say why this is closed and what the layout switch can and cannot do, right here, not
     only in Settings. Sample creators belong to the signed-out demo; a signed-in account sees real,
     listed creators only, and only a business account can search them. */
  function previewing() { var A = root.CH_AUTH; return !!(A && A.role === "creator" && root.role === "brand"); }
  function blockedHtml() {
    var why = previewing()
      ? "You are previewing the business layout from a creator account. The switch in Settings changes the layout only: it does not turn this account into a business, so business tools stay closed."
      : "This account was created as a creator account.";
    return '<div class="empty cl-gate" data-cl-creator><b>' + esc(S.blocked) + "</b>" +
      "<p>" + esc(why) + "</p>" +
      '<ul class="cl-gate-list" data-cl-gate-limits>' +
      "<li>Find Creators searches real creators who chose to be listed. Only business accounts can search them, invite them or make offers.</li>" +
      "<li>Sample creators are not shown to signed-in accounts. They appear only in the signed-out demo, so a real account never mistakes a sample for a real person.</li>" +
      "<li>To hire creators, create a separate business account with another email address.</li></ul>" +
      '<p class="cl-gate-actions"><a class="btn small" href="#/campaigns">Find Deals</a>' +
      (previewing() ? ' <button type="button" class="btn small ghost" data-cl-back-creator>Back to the creator layout</button>' : "") +
      ' <a class="small" href="#/settings">Layout switch in Settings</a></p></div>';
  }
  function bindBlocked(box) {
    var b = box.querySelector("[data-cl-back-creator]");
    if (b) b.addEventListener("click", function () { if (typeof root.setRole === "function") root.setRole("creator"); });
  }
  function draw() {
    var box = S.box; if (!box || !box.isConnected) return;
    if (S.blocked) { box.innerHTML = blockedHtml(); bindBlocked(box); return; }
    if (!box.querySelector("[data-cl-formslot]")) {
      box.innerHTML = '<p class="cl-msg small" data-cl-msg role="status"></p><div data-cl-formslot></div><div data-cl-cmpslot></div><div data-cl-resslot></div><div data-cl-listslot></div><div data-cl-rosterslot></div>';
      drawForm();
    }
    var a = document.activeElement, fid = a && box.contains(a) && !a.closest("[data-cl-formslot]") ? a.id || "" : "";
    box.querySelector("[data-cl-msg]").textContent = S.msg;
    box.querySelector("[data-cl-cmpslot]").innerHTML = compareHtml();
    box.querySelector("[data-cl-resslot]").innerHTML = resultsHtml();
    box.querySelector("[data-cl-listslot]").innerHTML = shortlistsHtml();
    box.setAttribute("data-cl-ready", S.loading ? "0" : "1");
    if (fid) { var n = document.getElementById(fid); if (n) n.focus(); }
    bind(box);
  }

  function search() {
    var my = ++S.seq; S.loading = true; S.err = ""; draw();
    return rpc("search_creators", { search_text: S.q || null, niche_filter: S.niche || null, format_filter: S.format || null, language_filter: S.lang || null,
      max_rate_usd: S.rate ? Number(S.rate) : null, availability_filter: S.avail || null, open_only: S.open, sort_by: S.sort, page_size: PAGE, page_offset: S.page * PAGE })
      .then(function (rows) { if (my !== S.seq) return; S.rows = arr(rows); S.total = S.rows.length ? Number(S.rows[0].total_count) || S.rows.length : 0; },
        function (e) { if (my !== S.seq) return; if (/business accounts/i.test(e.message)) S.blocked = e.message; else S.err = e.message; })
      .then(function () { if (my !== S.seq) return; S.loading = false; draw(); });
  }
  function loadLists() {
    if (!S.org) { S.lists = []; S.list = ""; return Promise.resolve(); }
    return rpc("org_shortlists", { target_org: S.org }).then(function (l) {
      S.lists = arr(l); if (!S.lists.some(function (x) { return x.id === S.list; })) S.list = S.lists[0] ? S.lists[0].id : "";
    }, function (e) { S.msg = "Shortlists did not load: " + e.message; });
  }
  function act(p, done) {
    S.msg = "Saving…"; draw();
    return Promise.resolve(p).then(function (r) { return loadLists().then(function () { S.msg = typeof done === "function" ? done(r) : done; }); },
      function (e) { S.msg = e.message; }).then(draw);
  }
  function readFilters(box) {
    var v = function (id) { var n = box.querySelector("#" + id); return n ? n.value : ""; };
    S.q = v("clQ").trim(); S.niche = v("clNiche"); S.format = v("clFormat"); S.lang = v("clLang");
    S.rate = v("clRate").trim(); S.avail = v("clAvail"); S.sort = v("clSort") || "recent";
    var o = box.querySelector("#clOpen"); S.open = !!(o && o.checked); S.page = 0; S.msg = "";
  }
  function bindForm(box) {
    var form = box.querySelector("[data-cl-form]");
    if (!form) return;
    form.addEventListener("submit", function (e) { e.preventDefault(); readFilters(box); search(); });
    ["clNiche", "clFormat", "clLang", "clAvail", "clSort", "clOpen"].forEach(function (id) { var n = box.querySelector("#" + id); if (n) n.addEventListener("change", function () { readFilters(box); search(); }); });
  }
  function bind(box) {
    var on = function (sel, fn) { Array.prototype.forEach.call(box.querySelectorAll("[data-cl-cmpslot] " + sel + ", [data-cl-resslot] " + sel + ", [data-cl-listslot] " + sel), function (n) { n.addEventListener(n.tagName === "FORM" ? "submit" : (n.type === "checkbox" || n.tagName === "SELECT" ? "change" : "click"), function (e) { if (n.tagName === "FORM") e.preventDefault(); fn(n, e); }); }); };
    on("[data-cl-retry]", function () { search(); });
    on("[data-cl-prev]", function () { if (S.page) { S.page--; search(); } });
    on("[data-cl-next]", function () { S.page++; search(); });
    on("[data-cl-cmp]", function (n) {
      var id = n.getAttribute("data-cl-cmp");
      S.compare = S.compare.filter(function (x) { return x.id !== id; });
      if (n.checked && S.compare.length < 4) S.compare.push({ id: id, name: n.getAttribute("data-cl-cmp-name") });
      S.cmpRows = null; draw();
    });
    on("[data-cl-uncmp]", function (n) { var id = n.getAttribute("data-cl-uncmp"); S.compare = S.compare.filter(function (x) { return x.id !== id; }); S.cmpRows = null; draw(); });
    on("[data-cl-docompare]", function () {
      S.msg = "Comparing…"; draw();
      rpc("compare_creators", { target_creators: S.compare.map(function (x) { return x.id; }) })
        .then(function (r) { S.cmpRows = arr(r); S.msg = ""; }, function (e) { S.msg = e.message; }).then(draw);
    });
    on("#clOrg", function (n) { S.org = n.value; S.list = ""; loadLists().then(draw); });
    on("#clList", function (n) { S.list = n.value; draw(); });
    on("[data-cl-newlist]", function () {
      var n = box.querySelector("#clNewList"), name = n ? n.value.trim() : "";
      if (!name) { S.msg = "Name the shortlist first."; draw(); return; }
      act(rpc("create_shortlist", { target_org: S.org, list_name: name }).then(function (id) { S.list = id; return id; }), "Shortlist “" + name + "” created.");
    });
    on("[data-cl-rename]", function () { var n = box.querySelector("#clRename"); act(rpc("rename_shortlist", { target_list: S.list, list_name: n ? n.value : "" }), "Shortlist renamed."); });
    on("[data-cl-dellist]", function () {
      var l = currentList(); if (!l || !root.confirm("Delete the shortlist “" + l.name + "” for everyone on your team?")) return;
      act(rpc("delete_shortlist", { target_list: l.id }).then(function () { S.list = ""; }), "Shortlist deleted.");
    });
    on("[data-cl-add]", function (n) { var l = currentList(); act(rpc("shortlist_creator", { target_list: S.list, target_creator: n.getAttribute("data-cl-add"), entry_note: "" }), "Saved to " + (l ? l.name : "the shortlist") + "."); });
    on("[data-cl-savenote]", function (n) {
      var id = n.getAttribute("data-cl-savenote"), inp = box.querySelector('[data-cl-note="' + id + '"]');
      act(rpc("shortlist_creator", { target_list: S.list, target_creator: id, entry_note: inp ? inp.value : "" }), "Note saved.");
    });
    on("[data-cl-roster-add]", function (n) {
      var id = n.getAttribute("data-cl-roster-add"); n.disabled = true;
      if (S.roster) S.roster.add(id).then(function () { S.msg = "Added to your roster."; draw(); }, function (e) { S.msg = e.message || "Could not add."; draw(); });
    });
    on("[data-cl-remove]", function (n) { act(rpc("unshortlist_creator", { target_list: S.list, target_creator: n.getAttribute("data-cl-remove") }), "Removed from the shortlist."); });
  }

  function mount(box) {
    S.box = box; S.blocked = ""; S.msg = ""; S.facets = S.facets || null;
    var L = root.DealData && root.DealData.live;
    var orgsP = L && L.orgs ? L.orgs().then(function (o) { S.orgs = arr(o).filter(function (x) { return x && x.id; }); if (!S.orgs.some(function (x) { return x.id === S.org; })) S.org = S.orgs[0] ? S.orgs[0].id : ""; }, function () { S.orgs = []; }) : Promise.resolve();
    var facetsP = rpc("creator_search_facets").then(function (f) { S.facets = f && typeof f === "object" ? f : {}; },
      function (e) { if (/business accounts/i.test(e.message)) S.blocked = e.message; else S.facets = {}; });
    draw();
    return Promise.all([orgsP, facetsP]).then(function () {
      if (S.blocked) { draw(); return; }
      drawForm();
      var slot = box.querySelector("[data-cl-rosterslot]");
      if (slot && S.org && root.RosterLive) {
        var fresh = slot.cloneNode(false); fresh.removeAttribute("data-ro-bound"); slot.parentNode.replaceChild(fresh, slot); slot = fresh;
        root.RosterLive.mount(slot, { org: S.org, canEdit: canEditOrg(), onChange: function (ids, canEdit) { S.rosterIds = ids; S.rosterEdit = canEdit; if (S.rows.length) draw(); } })
          .then(function (api) { S.roster = api; });
      }
      return loadLists().then(search);
    });
  }

  root.CreatorsLive = { mount: mount, state: function () { return S; } };
})(window);
