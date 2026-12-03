/* Find Deals: open briefs from the shared marketplace store (js/market.js).
   Every card shows Budget, Deliverables, Deadline and Paid usage in that order.
   Desktop: list and brief side by side. Phones: tapping a card opens its brief as its own
   view (#/campaigns/<id>) with Apply always visible; Back returns to the same scroll position. */
(function (root) {
  "use strict";
  var M = root.Market, S = root.CCStore;
  if (!M || !S) return;

  var ui = { q: "", niche: "", band: "", usage: "", sort: "budget", sel: "", listScroll: 0, applyOpen: false, msg: "" };
  try { var saved = JSON.parse(root.sessionStorage.getItem("creatorhub.findDeals.filters") || "{}"); ["q", "niche", "band", "usage", "sort"].forEach(function (k) { if (typeof saved[k] === "string") ui[k] = saved[k]; }); } catch (e) {}
  function keepFilters() { try { root.sessionStorage.setItem("creatorhub.findDeals.filters", JSON.stringify({ q: ui.q, niche: ui.niche, band: ui.band, usage: ui.usage, sort: ui.sort })); } catch (e) {} }

  function h(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function narrow() { return root.matchMedia ? root.matchMedia("(max-width: 760px)").matches : root.innerWidth <= 760; }
  function isCreator() { return typeof role !== "undefined" && role === "creator"; }
  function page() { return typeof currentPage !== "undefined" ? currentPage : ""; }
  function el(id) { return document.getElementById(id); }
  function initial(s) { return h(String(s || "?").trim().charAt(0).toUpperCase()); }

  /* The four terms, always in this order. */
  function terms(b, big) {
    var rows = [
      ["Budget per video", M.budgetLabel(b).replace(" per video", ""), "Up to " + M.totalLabel(b).split("–").pop() + " for " + b.count + (b.count === 1 ? " video" : " videos")],
      ["Deliverables", b.count + (b.count === 1 ? " video" : " videos"), b.deliverables],
      ["Deadline", M.deadlineLabel(b).replace(/ \(.*/, ""), (function () { var d = S.daysUntil(b.deadline); return d == null ? "" : d < 0 ? "Past due" : d + (d === 1 ? " day left" : " days left"); })()],
      ["Paid usage", b.usagePaid ? b.usageMonths + (b.usageMonths === 1 ? " month" : " months") : "None", b.usagePaid ? "Paid ads" + (b.channels ? " on " + b.channels : "") : "Organic posting only"]
    ];
    return '<dl class="fd-terms' + (big ? " big" : "") + '">' + rows.map(function (r) {
      return '<div><dt>' + r[0] + '</dt><dd>' + h(r[1]) + (big && r[2] ? '<span>' + h(r[2]) + '</span>' : "") + "</dd></div>";
    }).join("") + "</dl>";
  }

  function filters() {
    var opt = function (v, l, cur) { return '<option value="' + h(v) + '"' + (v === cur ? " selected" : "") + ">" + h(l) + "</option>"; };
    return '<div class="fd-filters" role="search" aria-label="Filter open briefs">' +
      '<label class="fd-f fd-q"><span>Search</span><input id="fdQ" type="search" autocomplete="off" placeholder="Brand, title or niche" value="' + h(ui.q) + '"></label>' +
      '<label class="fd-f"><span>Niche</span><select id="fdNiche">' + opt("", "All niches", ui.niche) + M.NICHES.map(function (n) { return opt(n, n, ui.niche); }).join("") + "</select></label>" +
      '<label class="fd-f"><span>Budget per video</span><select id="fdBand">' + opt("", "Any budget", ui.band) + M.BANDS.map(function (b) { return opt(b.id, b.label.replace(" per video", ""), ui.band); }).join("") + "</select></label>" +
      '<label class="fd-f"><span>Usage</span><select id="fdUsage">' + opt("", "Any usage", ui.usage) + opt("paid", "Includes paid ads", ui.usage) + opt("organic", "Organic only", ui.usage) + "</select></label>" +
      '<label class="fd-f"><span>Sort</span><select id="fdSort">' + opt("budget", "Highest budget", ui.sort) + opt("deadline", "Soonest deadline", ui.sort) + opt("newest", "Newest", ui.sort) + "</select></label>" +
      "</div>";
  }

  function card(b) {
    var mine = M.myApplication(b.id), n = M.applicantCount(b);
    return '<article class="fd-card' + (b.id === ui.sel ? " selected" : "") + '" data-brief="' + h(b.id) + '">' +
      '<div class="fd-card-top"><span class="fd-logo" aria-hidden="true">' + initial(b.brand) + "</span>" +
      '<span class="fd-brand">' + h(b.brand) + (b.verified ? ' <span class="fd-verified" title="Business details checked">Verified</span>' : "") + "</span>" +
      '<span class="fd-niche">' + h(b.niche) + "</span></div>" +
      '<h3 class="fd-title"><a href="#/campaigns/' + h(b.id) + '" data-open="' + h(b.id) + '">' + h(b.title) + "</a></h3>" +
      terms(b, false) +
      '<div class="fd-card-foot"><span>' + n + (n === 1 ? " applicant" : " applicants") + (b.businessLocal ? " · your brief" : b.sample ? " · sample brief" : "") + "</span>" +
      (mine ? '<span class="fd-applied">Applied</span>' : "") + "</div></article>";
  }

  function applyBox(b) {
    var mine = M.myApplication(b.id);
    if (!isCreator()) {
      if (b.businessLocal) {
        var n = M.applications(b.id).length;
        return '<div class="fd-apply"><p class="fd-apply-h">Your brief</p><p>' + n + (n === 1 ? " person has" : " people have") + ' applied. Review them, compare up to three side by side and send an offer from the hiring desk.</p><a class="btn" href="#/brief">Review applicants</a></div>';
      }
      return '<div class="fd-apply"><p class="fd-apply-h">Viewing as a business</p><p>Creators apply to this brief from their own workspace. Switch to Creator to try applying.</p></div>';
    }
    if (mine) {
      var d = mine.dealId && S.state.deals.filter(function (x) { return x.id === mine.dealId; })[0];
      var st = d ? S.status(d).label : "Sent";
      return '<div class="fd-apply done" id="fdApply"><p class="fd-apply-h">You applied on ' + h(new Date(mine.createdOn + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })) + "</p>" +
        "<p>Your rate: " + S.fmt(mine.askCents) + " per video · Status: " + h(st) + ". " + h(b.brand) + " sees your note and rate, not your contact details.</p>" +
        '<div class="fd-apply-actions">' + (d ? '<a class="btn" href="' + root.CCDeals.dealHref("creator", d.id) + '">Open the deal</a><button type="button" class="btn ghost" data-msg-deal="' + h(d.id) + '">Message ' + h(b.brand) + "</button>" : "") +
        (d && S.agreed(d) ? "" : '<button type="button" class="btn ghost" data-withdraw="' + h(mine.id) + '">Withdraw</button>') + "</div></div>";
    }
    var suggested = Math.round(b.budgetMaxCents / 100);
    return '<form class="fd-apply" id="fdApply" novalidate><p class="fd-apply-h">Apply to ' + h(b.brand) + "</p>" +
      '<div class="fd-apply-grid"><label for="fdAsk">Your rate per video ($)</label><input id="fdAsk" name="ask" inputmode="decimal" value="' + suggested + '" aria-describedby="fdApplyMsg">' +
      '<label for="fdTurn">Turnaround (days)</label><input id="fdTurn" name="turn" inputmode="numeric" value="7" aria-describedby="fdApplyMsg"></div>' +
      '<label for="fdNote">Why you fit this brief</label><textarea id="fdNote" name="note" rows="3" placeholder="Your angle, a past video that fits, when you can film" aria-describedby="fdApplyMsg"></textarea>' +
      '<p class="fd-apply-msg" id="fdApplyMsg" role="alert">' + h(ui.msg) + "</p>" +
      '<button class="btn" type="submit">Send application</button>' +
      '<p class="fd-fine">Applying is not an agreement. ' + h(b.brand) + " sees your rate and note; your contact details stay private until you both accept the same terms and you choose to share them.</p></form>";
  }

  function briefView(b) {
    if (!b) return '<div class="fd-empty-brief"><p>Pick a brief to read it here.</p></div>';
    var sec = function (t, body) { return body ? '<section class="fd-sec"><h3>' + t + "</h3><p>" + body + "</p></section>" : ""; };
    return '<article class="fd-brief-in" aria-labelledby="fdBriefTitle">' +
      '<button type="button" class="fd-back" data-back="1">← Back to results</button>' +
      '<p class="fd-kicker">' + h(b.niche) + " · " + h(b.brand) + (b.verified ? " · Verified" : "") + "</p>" +
      '<h2 id="fdBriefTitle" tabindex="-1">' + h(b.title) + "</h2>" +
      (b.hook ? '<p class="fd-stand">“' + h(b.hook) + "”</p>" : "") +
      terms(b, true) +
      sec("What to make", h(b.deliverables) + (b.format ? ". " + h(b.format) : "") + (b.shots ? ". Shots: " + h(b.shots) : "")) +
      sec("Product", h(b.shipping)) +
      sec("Payment", h(b.payTerms) + ". " + h(b.brand) + " pays you directly. Creator Hub never holds or moves the money; it records when the business reports a payment and when you confirm you received it.") +
      sec("Avoid", h(b.banned)) +
      (b.sample ? '<p class="fd-fine">Sample brief for the prototype. The brand and budget are fictional.</p>' : "") +
      applyBox(b) +
      "</article>";
  }

  function render() {
    var root2 = el("fdRoot"); if (!root2) return;
    var list = M.filter(ui);
    if (!ui.sel || !M.brief(ui.sel)) ui.sel = narrow() ? "" : (list[0] ? list[0].id : "");
    var b = ui.sel ? M.brief(ui.sel) : null;
    var open = narrow() && !!b;
    var band = M.BANDS.filter(function (x) { return x.id === ui.band; })[0];
    root2.className = "fd" + (open ? " fd-open" : "");
    root2.innerHTML = filters() +
      '<p class="fd-count" aria-live="polite"><b>' + list.length + "</b> open " + (list.length === 1 ? "brief" : "briefs") + (band ? " at " + h(band.label.replace(" per video", "")) + " per video" : "") + " · " +
      (ui.sort === "deadline" ? "soonest deadline first" : ui.sort === "newest" ? "newest first" : "highest budget first") + "</p>" +
      '<div class="fd-grid"><div class="fd-list">' +
      (list.length ? list.map(card).join("") : '<div class="fd-none"><p><b>No open briefs match.</b></p><p>Try a wider budget band or another niche.</p><button type="button" class="btn ghost" data-clear="1">Clear filters</button></div>') +
      '</div><aside class="fd-brief" aria-label="Brief">' + briefView(b) + "</aside></div>" +
      (open && isCreator() && !M.myApplication(b.id) ? '<div class="fd-applybar"><span>' + h(M.budgetLabel(b)) + '</span><button type="button" class="btn" data-goapply="1">Apply</button></div>' : "");
    var t = el("liveCount"); if (t) t.textContent = list.length;
  }

  function open(id) {
    ui.msg = "";
    if (narrow()) { ui.listScroll = root.scrollY; location.hash = "#/campaigns/" + id; return; }
    ui.sel = id; render();
    try { history.replaceState(null, "", "#/campaigns/" + id); } catch (e) {}
    var t = el("fdBriefTitle"); if (t) t.focus({ preventScroll: true });
    var aside = document.querySelector(".fd-brief"); if (aside) aside.scrollTop = 0;
  }
  function back() {
    if (/^#\/campaigns\/.+/.test(location.hash)) { history.length > 1 && ui.cameFromList ? history.back() : (location.hash = "#/campaigns"); }
  }
  /* Called by the app router for #/campaigns and #/campaigns/<id>. */
  function onRoute(raw) {
    var id = raw.indexOf("campaigns/") === 0 ? decodeURIComponent(raw.slice(10)) : "";
    var wasOpen = !!(narrow() && ui.sel);
    if (id && M.brief(id)) { ui.cameFromList = narrow() && !ui.sel; ui.sel = id; }
    else if (narrow()) ui.sel = "";
    render();
    if (narrow()) {
      if (ui.sel) { var top = el("fdRoot").getBoundingClientRect().top + root.scrollY - 8; root.scrollTo(0, Math.max(0, top)); var t = el("fdBriefTitle"); if (t) t.focus({ preventScroll: true }); }
      else if (wasOpen) {
        var y = ui.listScroll || 0, last = ui.lastOpen || "";
        var restore = function () { root.scrollTo(0, y); var c = document.querySelector('.fd-card[data-brief="' + last + '"] a'); if (c) c.focus({ preventScroll: true }); };
        restore(); (root.requestAnimationFrame || setTimeout)(restore);
      }
    }
    if (ui.sel) ui.lastOpen = ui.sel;
  }

  function submitApply(form) {
    if (root.Plans && typeof root.Plans.paid === "function" && !root.Plans.paid("creator")) { root.Plans.askUpgrade("apply"); return; }
    var r = M.apply(ui.sel, { ask: form.ask.value, turnaround: form.turn.value, note: form.note.value });
    if (!r.ok) { ui.msg = r.msg; var p = el("fdApplyMsg"); if (p) p.textContent = r.msg; var bad = /rate/.test(r.msg) ? form.ask : form.note; bad.setAttribute("aria-invalid", "true"); bad.focus(); return; }
    ui.msg = "";
    render();
    if (root.toast) root.toast(r.existing ? "You already applied to this brief." : "Application sent to " + M.brief(ui.sel).brand + ". It is saved and stays after a refresh.");
    var box = el("fdApply"); if (box) { box.classList.add("fb-just"); box.scrollIntoView({ block: "nearest" }); }
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t.closest || !t.closest("#fdRoot")) return;
    var a = t.closest("[data-open]"); if (a) { e.preventDefault(); open(a.dataset.open); return; }
    var c = t.closest(".fd-card"); if (c && !t.closest("a,button,input,select,textarea")) { open(c.dataset.brief); return; }
    if (t.closest("[data-back]")) { back(); return; }
    if (t.closest("[data-clear]")) { ui.q = ui.niche = ui.band = ui.usage = ""; keepFilters(); render(); return; }
    if (t.closest("[data-goapply]")) { var f = el("fdAsk"); if (f) { f.scrollIntoView({ block: "center" }); f.focus({ preventScroll: true }); } return; }
    var w = t.closest("[data-withdraw]"); if (w) { M.withdraw(w.dataset.withdraw); render(); if (root.toast) root.toast("Application withdrawn."); return; }
    var md = t.closest("[data-msg-deal]"); if (md && root.CCBridge) { root.CCBridge.openDealThread(md.dataset.msgDeal); return; }
  });
  document.addEventListener("submit", function (e) { if (e.target && e.target.id === "fdApply") { e.preventDefault(); submitApply(e.target); } });
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "fdQ") { ui.q = e.target.value; keepFilters(); var pos = e.target.selectionStart; render(); var q = el("fdQ"); q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
  });
  document.addEventListener("change", function (e) {
    var id = e.target && e.target.id, map = { fdNiche: "niche", fdBand: "band", fdUsage: "usage", fdSort: "sort" };
    if (map[id]) { ui[map[id]] = e.target.value; keepFilters(); render(); var n = el(id); if (n) n.focus(); }
  });
  var lastNarrow = null;
  root.addEventListener("resize", function () { var n = narrow(); if (lastNarrow !== null && n !== lastNarrow && page() === "campaigns") render(); lastNarrow = n; });
  M.onChange(function () { if (page() === "campaigns") render(); });

  root.FD = { render: render, open: open, onRoute: onRoute, ui: ui };
})(window);
