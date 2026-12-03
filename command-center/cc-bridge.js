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
      unread: !d.sample && msgs.some(function (m) { return m.by === other && m.at > last; }), cat: "deals", locked: !(root.Market && root.Market.contactFor(d, s).shown), msgs: list };
  }
  /* A conversation started before any deal (Find Creators "Message"). Saved in the shared record. */
  function directConvo(c) {
    var msgs = c.messages || [], lastAt = msgs.length ? msgs[msgs.length - 1].at : c.createdOn;
    return { id: "conv:" + c.id, convId: c.id, cc: true, name: c.withName, initials: initials(c.withName), bg: "var(--deep-ocean)", headline: "New conversation", time: msgs.length ? ago(lastAt) : "new", at: lastAt || "",
      unread: false, cat: "focused", locked: true,
      msgs: [{ from: "them", name: "Creator Hub", time: "", text: "New conversation with " + c.withName + ". Contact details stay private until you both accept the same terms and each of you chooses to share.", sys: true }].concat(msgs.map(function (m) { return { from: "me", name: "You", time: ago(m.at), text: m.text }; })) };
  }
  function syncConvos() {
    for (var i = CONVOS.length - 1; i >= 0; i--) if (CONVOS[i].cc) CONVOS.splice(i, 1);
    /* messages typed into the built-in sample conversations, so they survive a refresh */
    if (root.Market) CONVOS.forEach(function (c) {
      var extra = root.Market.sampleMessages(c.id); c._base = c._base || c.msgs.length;
      c.msgs.length = c._base; extra.forEach(function (m) { c.msgs.push({ from: "me", name: "You", time: ago(m.at), text: m.text }); });
      if (extra.length) c.time = ago(extra[extra.length - 1].at);
    });
    var s = side(), list = mine(s).filter(function (d) { return d[S.other(s)].local || (d.messages || []).length; }).map(function (d) { return dealConvo(d, s); });
    if (root.Market) list = list.concat(root.Market.state().conversations.filter(function (c) { return c.side === s; }).map(directConvo));
    list.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    for (var j = list.length - 1; j >= 0; j--) CONVOS.unshift(list[j]);
  }
  function dealOf(convoId) { return convoId && convoId.indexOf("deal:") === 0 ? D.find(convoId.slice(5)) : null; }
  function convOf(convoId) { return convoId && convoId.indexOf("conv:") === 0 && root.Market ? root.Market.conversationById(convoId.slice(5)) : null; }

  /* Agreed terms and per-person contact sharing, shown at the top of a deal thread. */
  function consentPanel(d) {
    var M = root.Market, s = side(), other = S.other(s), a = S.agreed(d), p = S.pending(d), c = M.consent(d);
    var h = '<div class="ccb-terms"><p class="ccb-h">' + (a ? "Agreed: version " + a.n + " · " + money(S.termsTotal(a.terms)) : "No terms agreed yet") + "</p>";
    if (a && p) h += '<p class="ccb-sub">Version ' + p.n + " is proposed and waiting. Version " + a.n + " stays the agreement until both sides accept the new one.</p>";
    if (!a) { h += '<p class="ccb-sub">Contact details stay private until you both accept the same version of the terms. After that, each of you decides whether to share.</p></div>'; return h; }
    var them = M.contactFor(d, s);
    h += '<div class="ccb-contact"><div><b>Your contact details</b><span>' + (c[s] ? "Shared with " + esc(d[other].name) + "." : "Not shared. " + esc(d[other].name) + " cannot see them.") + "</span></div>" +
      '<button type="button" class="btn small' + (c[s] ? " ghost" : "") + '" data-ccb-share="' + (c[s] ? "0" : "1") + '">' + (c[s] ? "Stop sharing" : "Share my contact details") + "</button></div>";
    h += '<div class="ccb-contact"><div><b>' + esc(d[other].name) + "</b><span>" + esc(them.shown ? them.text : them.why) + "</span></div></div>";
    return h + "</div>";
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-ccb-share]"); if (!b) return;
    var d = dealOf(selConvo); if (!d || !root.Market) return;
    var r = root.Market.shareContact(d, side(), b.dataset.ccbShare === "1");
    if (!r.ok) { U.toast(r.msg); return; }
    syncConvos(); origRenderConvos(); root.renderThread();
  });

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
      if (root.Market) box.insertAdjacentHTML("afterbegin", consentPanel(d));
      var pill = document.getElementById("thLockPill"), seesThem = root.Market && root.Market.contactFor(d, side()).shown;
      if (pill) { pill.className = "pill " + (seesThem ? "green" : "amber"); pill.textContent = seesThem ? d[S.other(side())].name.split(" ")[0] + " shared contact" : "Contact private"; }
      var note = document.getElementById("threadLockNote");
      if (note) note.textContent = root.Market && root.Market.contactFor(d, side()).shown ? "" : "Contact details stay private until both sides accept the same terms and each person chooses to share their own.";
    }
  };
  var origSend = root.sendThreadMsg;
  root.sendThreadMsg = function () {
    var d = dealOf(selConvo), cv = convOf(selConvo);
    if (cv) {
      var inp0 = document.getElementById("msgInput"), v0 = inp0.value.trim(), flag0 = document.getElementById("msgFlag");
      if (!v0) return;
      if (typeof LEAK_RE !== "undefined" && LEAK_RE.test(v0)) { flag0.style.display = "block"; flag0.textContent = "⚠ Blocked by the leak filter: contact details, handles and links stay private until you both accept the same terms and each person chooses to share. The message was not sent."; return; }
      flag0.style.display = "none"; root.Market.addMessage(cv, v0); inp0.value = ""; msgSendState(); renderConvos(); renderThread();
      U.toast(cv.withName + " is not on this device, so the message is saved here only.");
      return;
    }
    if (!d) {
      var c0 = CONVOS.filter(function (x) { return x.id === selConvo; })[0], inp1 = document.getElementById("msgInput"), v1 = inp1.value.trim();
      if (!c0 || !v1 || !root.Market) return origSend();
      if (c0.locked && typeof LEAK_RE !== "undefined" && LEAK_RE.test(v1)) return origSend();
      root.Market.sampleMessages(c0.id).push({ at: new Date().toISOString(), text: v1 }); root.Market.save();
      document.getElementById("msgFlag").style.display = "none"; inp1.value = ""; msgSendState(); renderConvos(); renderThread();
      return;
    }
    var inp = document.getElementById("msgInput"), v = inp.value.trim(), flag = document.getElementById("msgFlag");
    if (!v) return;
    var shared = S.agreed(d) && root.Market && root.Market.consent(d)[side()];
    if (!shared && typeof LEAK_RE !== "undefined" && LEAK_RE.test(v)) { flag.style.display = "block"; flag.textContent = S.agreed(d) ? "⚠ Not sent: choose “Share my contact details” at the top of this thread before sending contact details, handles or links." : "⚠ Blocked by the leak filter: contact details, handles and links stay private until both sides accept the same terms and each person chooses to share. The message was not sent."; return; }
    flag.style.display = "none";
    d.messages = d.messages || []; d.messages.push({ at: new Date().toISOString(), by: side(), text: v });
    seen(d, side()).msg = new Date().toISOString();
    if (!S.save()) U.toast(S.error);
    inp.value = ""; msgSendState(); renderConvos(); renderThread();
    if (!d[S.other(side())].local) U.toast(d[S.other(side())].name + " is not on this device, so the message is saved here only.");
  };

  /* Find Deals applications and Post a Deal briefs are written by js/market.js into this same record. */

  /* Find Creators / Rehire: an offer is a real version 1 of the terms, sent from the business workspace. */
  root.offerCreator = function (cid) {
    if (role !== "brand") { toast("Switch to Business to send an offer"); return; }
    var c = CREATORS.find(function (x) { return x.id === cid; });
    var r = c ? st().business.roster.filter(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); })[0] : null;
    D.newDealForm("business", { rosterId: r ? r.id : c ? "new" : "local", creatorNew: r ? "" : c ? c.name : "", origin: "invitation", terms: c ? { feeCents: (c.rate || 0) * 100, deliverables: "1 video" } : {} });
  };

  root.CCBridge = {
    refresh: refresh,
    openConversation: function (id) {
      location.hash = "#/messaging";
      setTimeout(function () { syncConvos(); openThread("conv:" + id); }, 80);
    },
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
