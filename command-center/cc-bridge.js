/* Creator Hub: connects the rest of the app to the Command Center's shared collaboration record.
   - Find Deals "Apply" opens an application that becomes a deal both sides see.
   - Post a Deal also creates a campaign in the Business Command Center.
   - Find Creators "Offer" opens a real offer (version 1 of the terms) for that creator.
   - Every step one side takes on a deal (offer, counter, acceptance, draft, review, invoice,
     reported payment, confirmed payment, cancellation) becomes a notification for the other side.
   - Each deal has a message thread, shown in Messages for both sides.
   Both workspaces live in this browser until the backend exists, so "the other side" means the
   other workspace on this device. People who are not on this device cannot receive anything yet. */
(function (root) {
  "use strict";
  var S = root.CCStore, D = root.CCDeals, U = root.CCUI;
  if (!S || !D || !U) return;

  function st() { if (!S.state) S.load(); return S.state; }
  function side() { return role === "creator" ? "creator" : "business"; }
  function wsRole() { return role === "creator" ? "creator" : "business"; }
  function initials(n) { var w = String(n || "?").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); return ((w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : (w[0] || "").charAt(1))).toUpperCase(); }
  function ago(iso) {
    var t = Date.parse(iso); if (isNaN(t)) return "";
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 1) return "now"; if (m < 60) return m + "m"; if (m < 1440) return Math.round(m / 60) + "h"; return Math.round(m / 1440) + "d";
  }
  function seen(d, s) { d.seen = d.seen || {}; d.seen[s] = d.seen[s] || {}; return d.seen[s]; }
  function mine(s) { return st().deals.filter(function (d) { return d[s] && d[s].local; }); }
  function save() { if (!S.save()) U.toast(S.error); refresh(); }
  function money(c) { return S.fmt(c || 0); }
  function firstDollars(text) { var m = String(text || "").replace(/,/g, "").match(/\$?\s*(\d+(?:\.\d{1,2})?)/); return m ? Math.round(parseFloat(m[1]) * 100) : 0; }

  /* ---------- notifications from deal activity ---------- */
  function dealNotifs(s) {
    var out = [];
    mine(s).forEach(function (d) {
      var other = S.other(s), last = seen(d, s).notif || "";
      d.events.forEach(function (e, i) {
        if (e.by !== other) return;
        out.push({ cc: true, dealId: d.id, at: e.at, cat: "deals", unread: !d.sample && e.at > last, time: ago(e.at), ini: initials(d[other].name), bg: "var(--deep-ocean)",
          html: "<b>" + esc(d[other].name) + "</b> " + esc(e.text.charAt(0).toLowerCase() + e.text.slice(1)) + (e.recorded ? " (recorded by you)" : "") + " · <b>" + esc(d.title) + "</b>",
          sub: "Open the deal in Command Center" });
      });
    });
    out.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return out.slice(0, 25);
  }
  function syncNotifs() {
    for (var i = NOTIFS.length - 1; i >= 0; i--) if (NOTIFS[i].cc) NOTIFS.splice(i, 1);
    var list = dealNotifs(side());
    for (var j = list.length - 1; j >= 0; j--) NOTIFS.unshift(list[j]);
  }

  /* ---------- one message thread per deal ---------- */
  function offerLine(d, s) {
    var c = S.current(d), a = S.agreed(d), p = S.pending(d), t = c ? c.terms : {};
    var parts = [d.title, "version " + (c ? c.n : 0) + ": " + money(S.termsTotal(t)), t.deliverables || "", t.deadline ? "deliver by " + U.date(t.deadline) : "", t.usagePaid ? "paid usage " + (t.usageMonths || 0) + ((t.usageMonths || 0) === 1 ? " month" : " months") : "organic use only"];
    var state = a && !p ? "Both sides accepted these terms." : p ? (p.accepted[s] ? "Waiting for " + d[S.other(s)].name + " to accept." : "Waiting for your answer in Command Center.") : "";
    return parts.filter(Boolean).join(" · ") + ". " + state;
  }
  function dealConvo(d, s) {
    var other = S.other(s), msgs = d.messages || [], last = seen(d, s).msg || "";
    var lastAt = msgs.length ? msgs[msgs.length - 1].at : (d.events.length ? d.events[d.events.length - 1].at : "");
    var list = [{ from: "them", name: "Creator Hub", time: "", text: "Offer · " + offerLine(d, s), sys: true }].concat(msgs.map(function (m) {
      return { from: m.by === s ? "me" : "them", name: m.by === s ? "You" : d[other].name, time: ago(m.at), text: m.text };
    }));
    return { id: "deal:" + d.id, dealId: d.id, cc: true, name: d[other].name + " · " + d.title, initials: initials(d[other].name), bg: "var(--deep-ocean)", headline: d.title, time: ago(lastAt), at: lastAt,
      unread: !d.sample && msgs.some(function (m) { return m.by === other && m.at > last; }), cat: "deals", locked: !S.agreed(d), msgs: list };
  }
  function syncConvos() {
    for (var i = CONVOS.length - 1; i >= 0; i--) if (CONVOS[i].cc) CONVOS.splice(i, 1);
    var s = side(), list = mine(s).filter(function (d) { return d[S.other(s)].local || (d.messages || []).length; }).map(function (d) { return dealConvo(d, s); });
    list.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    for (var j = list.length - 1; j >= 0; j--) CONVOS.unshift(list[j]);
  }
  function dealOf(convoId) { return convoId && convoId.indexOf("deal:") === 0 ? D.find(convoId.slice(5)) : null; }

  function refresh() {
    try { syncNotifs(); syncConvos(); } catch (e) { return; }
    if (currentPage === "notifications") origRenderNotifs();
    else if (currentPage === "messaging") { origRenderConvos(); if (dealOf(selConvo)) origRenderThreadSafe(); }
    else origUpdateBadges();
  }
  function origRenderThreadSafe() { try { root.renderThread(); } catch (e) {} }

  /* ---------- wrap the app's own functions ---------- */
  var origUpdateBadges = root.updateBadges;
  root.updateBadges = function () { try { syncNotifs(); syncConvos(); } catch (e) {} origUpdateBadges(); };

  var origRenderNotifs = root.renderNotifs;
  root.renderNotifs = function () { syncNotifs(); origRenderNotifs(); };
  var origClickNotif = root.clickNotif;
  root.clickNotif = function (i) {
    var n = NOTIFS[i];
    if (n && n.cc) { var d = D.find(n.dealId); if (d) { seen(d, side()).notif = new Date().toISOString(); S.save(); location.hash = D.dealHref(wsRole(), d.id); } renderNotifs(); return; }
    origClickNotif(i);
  };

  var origRenderConvos = root.renderConvos;
  root.renderConvos = function () { syncConvos(); origRenderConvos(); };
  var origOpenThread = root.openThread;
  root.openThread = function (id) {
    var d = dealOf(id);
    if (d) { seen(d, side()).msg = new Date().toISOString(); S.save(); syncConvos(); }
    origOpenThread(id);
  };
  var origRenderThread = root.renderThread;
  root.renderThread = function () {
    origRenderThread();
    var d = dealOf(selConvo), box = document.getElementById("threadMsgs");
    if (d && box) {
      var first = box.querySelector(".tmsg .tx");
      if (first) first.insertAdjacentHTML("beforeend", ' <a href="' + D.dealHref(wsRole(), d.id) + '">Open the deal</a>');
    }
  };
  var origSend = root.sendThreadMsg;
  root.sendThreadMsg = function () {
    var d = dealOf(selConvo);
    if (!d) return origSend();
    var inp = document.getElementById("msgInput"), v = inp.value.trim(), flag = document.getElementById("msgFlag");
    if (!v) return;
    if (!S.agreed(d) && typeof LEAK_RE !== "undefined" && LEAK_RE.test(v)) { flag.style.display = "block"; flag.textContent = "⚠ Blocked by the leak filter: contact details, handles and links stay masked until both sides accept the same terms. The message was not sent."; return; }
    flag.style.display = "none";
    d.messages = d.messages || []; d.messages.push({ at: new Date().toISOString(), by: side(), text: v });
    seen(d, side()).msg = new Date().toISOString();
    if (!S.save()) U.toast(S.error);
    inp.value = ""; msgSendState(); renderConvos(); renderThread();
    if (!d[S.other(side())].local) U.toast(d[S.other(side())].name + " is not on this device, so the message is saved here only.");
  };

  /* Find Deals: applying creates an application (version 1 of the terms, proposed by the creator). */
  root.applyToCamp = function (campId) {
    if (role !== "creator") { toast("Switch to Creator to apply for a deal"); return; }
    var camp = CAMPAIGNS.find(function (c) { return c.id === campId; }); if (!camp) return;
    var have = st().deals.filter(function (d) { return d.feedId === camp.id && d.creator.local && !d.closed; })[0];
    if (have) { toast("You already applied. Opening the deal."); location.hash = D.dealHref("creator", have.id); return; }
    var fee = firstDollars(camp.budget), n = parseInt(String(camp.deliverables || "").match(/\d+/), 10) || 1;
    D.newDealForm("creator", {
      businessName: camp.brand, businessLocal: !!camp.mine, origin: "application", title: camp.title, campaignId: camp.ccId || "",
      link: { feedId: camp.id },
      terms: { deliverables: camp.deliverables || "", feeCents: fee * n, usageMonths: /12 months/.test(camp.usage) ? 12 : /6 months/.test(camp.usage) ? 6 : /90/.test(camp.usage) ? 3 : 1, usagePaid: !!camp.usage }
    });
    var onHash = function () {
      if (st().deals.some(function (d) { return d.feedId === camp.id && d.creator.local; })) { camp.apps++; window.removeEventListener("hashchange", onHash); if (typeof renderFeed === "function") renderFeed(); refresh(); }
    };
    window.addEventListener("hashchange", onHash);
  };

  /* Post a Deal: the published brief also becomes a campaign in the Business Command Center. */
  var origPostBrief = root.postBrief;
  root.postBrief = function () {
    var before = CAMPAIGNS.length;
    origPostBrief();
    if (CAMPAIGNS.length === before) return;
    var camp = CAMPAIGNS[0], b = readBrief(), dl = Date.parse(b.deadline);
    var n = parseInt(String(b.deliverables).match(/\d+/), 10) || 1;
    var c = { id: S.uid("camp"), name: b.campaignTitle, status: "Active", objective: b.hook, product: "", audience: b.niche, requirements: b.deliverables + (b.format ? " · " + b.format : ""),
      budgetCents: firstDollars(b.budgetRange) * n, hiringTarget: 1, deliverableQty: n, deadline: isNaN(dl) ? "" : new Date(dl).toISOString().slice(0, 10), shipping: "", feedId: camp.id };
    st().business.campaigns.unshift(c); camp.ccId = c.id; camp.mine = true;
    if (!S.save()) U.toast(S.error);
  };

  /* Find Creators / Rehire: an offer is a real version 1 of the terms, sent from the business workspace. */
  root.offerCreator = function (cid) {
    if (role !== "brand") { toast("Switch to Business to send an offer"); return; }
    var c = CREATORS.find(function (x) { return x.id === cid; });
    var r = c ? st().business.roster.filter(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); })[0] : null;
    D.newDealForm("business", { rosterId: r ? r.id : c ? "new" : "local", creatorNew: r ? "" : c ? c.name : "", origin: "invitation", terms: c ? { feeCents: (c.rate || 0) * 100, deliverables: "1 video" } : {} });
  };

  root.CCBridge = {
    refresh: refresh,
    openDealThread: function (id) {
      location.hash = "#/messaging";
      setTimeout(function () { syncConvos(); openThread("deal:" + id); }, 80);
    }
  };

  /* Keep badges and lists current whenever the shared record is saved or the workspace changes. */
  var origSave = S.save;
  S.save = function () { var ok = origSave.apply(S, arguments); setTimeout(refresh, 0); return ok; };
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-workspace]")) setTimeout(function () { refresh(); if (currentPage === "notifications") renderNotifs(); if (currentPage === "messaging") renderConvos(); }, 0); });
  window.addEventListener("hashchange", function () { setTimeout(refresh, 0); });
  window.addEventListener("storage", function (e) { if (e.key === S.KEY) { S.load(); refresh(); } });
  refresh();
})(window);
