/* CreatorsHire Deal Room bridge (command-center/cc-bridge.js) — REWRITTEN
   for the premium-rebuild shell (Dec 3).

   The old bridge wrapped the ORIGINAL prototype shell's globals
   (root.updateBadges / renderNotifs / renderConvos / openThread /
   sendThreadMsg, bare role / currentPage / CONVOS) and called refresh() at
   load — none of those exist in the rebuild, so it was deliberately NOT
   loaded and every "Message <brand>" button calling
   CCBridge.openDealThread was a guarded no-op: a dead button.

   This rewrite targets the REBUILD shell's globals only:
   - window.AppState / window.CH_AUTH — the signed-in account (per-account
     privacy: threads are namespaced by Supabase user id).
   - window.CH_getRole() / window.role — 'creator' | 'brand' (the Deal Room
     record says 'business' for the brand side; see side()).
   - window.THREADS + window.CH_upsertThread(thread) /
     window.CH_openThread(id) — the shell's messaging state. Threads are
     persisted under this account's namespace BEFORE opening, so the
     shell's per-navigation reload keeps them instead of wiping them.
   - window.CCStore / window.CCDeals / window.CCUI / window.Market — the
     shared Deal Room record and the marketplace store.

   What it does:
   - CCBridge.openDealThread(dealId): opens a REAL conversation for a deal
     (deal messages + the offer line at the top), in the shell's Messages.
   - CCBridge.openConversation(convId): opens a direct conversation
     (Find Creators "Message" before any deal exists).
   - CCBridge.refresh(): re-syncs every deal thread into Messages (called
     on hashchange, after the store saves, and on auth-ready).
   - offerCreator(cid): Find Creators / Shortlist "Offer" — a real version 1
     of the terms from the business side; creators are pointed at Settings,
     never silently flipped.

   It does NOT wrap or replace any shell function: the shell owns its
   renderer, and the bridge only upserts threads and opens them. No
   notifications sync: the shell owns its notification list.
   Deal Room is private per account: every thread upserted here belongs to
   the current account's namespaced store, and switching accounts loads
   only the new account's threads. */

(function (root) {
  "use strict";

  var S = root.CCStore, D = root.CCDeals, U = root.CCUI;

  if (!S || !D || !U) return;

  function st() { if (!S.state) S.load(); return S.state; }

  /* Shell role 'brand' is the Deal Room record's 'business'. */
  function side() {
    try {
      if (typeof root.CH_getRole === "function") return root.CH_getRole() === "brand" ? "business" : "creator";
    } catch (e) {}
    return root.role === "brand" ? "business" : "creator";
  }

  function initials(n) { var w = String(n || "?").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); return ((w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : (w[0] || "").charAt(1))).toUpperCase(); }

  function ago(iso) {
    var t = Date.parse(iso); if (isNaN(t)) return "";
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 1) return "now"; if (m < 60) return m + "m"; if (m < 1440) return Math.round(m / 60) + "h"; return Math.round(m / 1440) + "d";
  }

  function seen(d, s) { d.seen = d.seen || {}; d.seen[s] = d.seen[s] || {}; return d.seen[s]; }

  function mine(s) { return st().deals.filter(function (d) { return d[s] && d[s].local; }); }

  function money(c) { return S.fmt(c || 0); }

  /* ---------- one shell thread per deal ---------- */

  function offerLine(d, s) {
    var c = S.current(d), a = S.agreed(d), p = S.pending(d), t = c ? c.terms : {};
    var parts = [d.title, "version " + (c ? c.n : 0) + ": " + money(S.termsTotal(t)), t.deliverables || "", t.deadline ? "deliver by " + U.date(t.deadline) : "", t.usagePaid ? "paid usage " + (t.usageMonths || 0) + ((t.usageMonths || 0) === 1 ? " month" : " months") : "organic use only"];
    var state = a && !p ? "Both sides accepted these terms." : p ? (p.accepted[s] ? "Waiting for " + d[S.other(s)].name + " to accept." : "Waiting for your answer in Deal Room.") : "";
    return parts.filter(Boolean).join(", ") + ". " + state;
  }

  function dealThread(d, s) {
    var other = S.other(s), msgs = d.messages || [], last = seen(d, s).msg || "";
    var lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
    var lastAt = lastMsg ? lastMsg.at : (d.events.length ? d.events[d.events.length - 1].at : "");
    var list = [{ from: "them", name: "CreatorsHire", time: "", text: "Offer, " + offerLine(d, s) }].concat(msgs.map(function (m) {
      return { from: m.by === s ? "me" : "them", name: m.by === s ? "You" : d[other].name, time: ago(m.at), text: m.text };
    }));
    return {
      id: "deal:" + d.id, name: d[other].name + ", " + d.title,
      preview: lastMsg ? lastMsg.text : "Offer, " + offerLine(d, s),
      time: ago(lastAt), unread: !d.sample && msgs.some(function (m) { return m.by === other && m.at > last; }),
      locked: !(root.Market && root.Market.contactFor(d, s).shown),
      messages: list
    };
  }

  /* A conversation started before any deal (Find Creators "Message").
     Saved in the shared record, per account. */
  function directThread(c) {
    var msgs = c.messages || [], lastAt = msgs.length ? msgs[msgs.length - 1].at : c.createdOn;
    return {
      id: "conv:" + c.id, name: c.withName,
      preview: msgs.length ? msgs[msgs.length - 1].text : "New conversation with " + c.withName + ".",
      time: msgs.length ? ago(lastAt) : "new", unread: false, locked: true,
      messages: [{ from: "them", name: "CreatorsHire", time: "", text: "New conversation with " + c.withName + ". Contact details stay private until you both accept the same terms and each of you chooses to share." }].concat(msgs.map(function (m) { return { from: "me", name: "You", time: ago(m.at), text: m.text }; }))
    };
  }

  /* Persist one thread under this account's namespace when the shell's
     upsert API is not available (e.g. this file loaded before the shell):
     same key scheme the shell uses (creatorhub.u.<uid>.threads.v1). */
  function upsertThreadLocal(thread) {
    try {
      var list = root.THREADS || [];
      var ex = null;
      list.forEach(function (t) { if (t.id === thread.id) ex = t; });
      if (ex) {
        ex.name = thread.name || ex.name; ex.preview = thread.preview || ex.preview; ex.time = thread.time || ex.time;
        if (typeof thread.unread === "number") ex.unread = thread.unread;
        if (typeof thread.locked === "boolean") ex.locked = thread.locked;
        if (Array.isArray(thread.messages)) ex.messages = thread.messages;
      } else { list.unshift(thread); ex = thread; }
      root.THREADS = list;
      var uid = "";
      try { if (root.Market && typeof root.Market.currentUserId === "function") uid = root.Market.currentUserId() || ""; } catch (e) {}
      try { root.localStorage.setItem("creatorhub.u." + (uid || "anon") + ".threads.v1", JSON.stringify(list)); } catch (e2) {}
      return ex;
    } catch (e) { return null; }
  }

  function upsertThread(thread) {
    if (typeof root.CH_upsertThread === "function") { try { return root.CH_upsertThread(thread); } catch (e) {} }
    return upsertThreadLocal(thread);
  }

  function syncDealThreads() {
    try {
      var s = side();
      mine(s).filter(function (d) { return d[S.other(s)].local || (d.messages || []).length; }).forEach(function (d) { upsertThread(dealThread(d, s)); });
      if (root.Market) {
        root.Market.state().conversations.filter(function (c) { return c.side === s; }).forEach(function (c) { upsertThread(directThread(c)); });
      }
    } catch (e) { /* syncing threads must never break the page */ }
  }

  function openThreadId(id) {
    if (typeof root.CH_openThread === "function") { try { root.CH_openThread(id); return; } catch (e) {} }
    /* Fallback for a caller that ran before the shell's thread API existed:
       leave the id for the messaging route to pick up, then navigate. */
    try { root.sessionStorage.setItem("creatorhub.dealThread.pending", id); } catch (e) {}
    root.location.hash = "#/messaging";
  }

  function refresh() { syncDealThreads(); }

  /* ---------- public API: the buttons that used to be dead ---------- */

  root.CCBridge = {
    refresh: refresh,

    openConversation: function (id) {
      syncDealThreads();
      openThreadId("conv:" + id);
    },

    openDealThread: function (id) {
      var d = null;
      try { d = D.find(id); } catch (e) {}
      if (d) { seen(d, side()).msg = new Date().toISOString(); try { S.save(); } catch (e2) {} }
      syncDealThreads();
      openThreadId("deal:" + id);
    }
  };

  /* Find Creators / Shortlist: an offer is a real version 1 of the terms,
     sent from the business side. Role switching lives in Settings only:
     a creator is told where to switch, never flipped here. */
  root.offerCreator = function (cid, btn) {
    if (side() !== "business") {
      /* Inline, next to the button that was clicked (no toast popups). */
      if (btn && btn.parentNode) { var s = btn.nextElementSibling; if (!s || !s.classList || !s.classList.contains("inline-status")) { s = document.createElement("span"); s.className = "inline-status"; s.setAttribute("role", "status"); btn.parentNode.insertBefore(s, btn.nextSibling); } s.textContent = "Switch to Business in Settings to send an offer"; }
      return;
    }
    var list = root.CREATORS || [];
    var c = list.filter(function (x) { return x.id === cid; })[0];
    var r = c ? st().business.roster.filter(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); })[0] : null;
    D.newDealForm("business", { rosterId: r ? r.id : c ? "new" : "local", creatorNew: r ? "" : c ? c.name : "", origin: "invitation", terms: c ? { feeCents: (c.rate || 0) * 100, deliverables: "1 video" } : {} });
  };

  /* Keep threads current whenever the shared record is saved. */
  var origSave = S.save;
  S.save = function () { var ok = origSave.apply(S, arguments); setTimeout(refresh, 0); return ok; };

  root.addEventListener("hashchange", function () { setTimeout(refresh, 0); });

  /* The shell fires this when the session is confirmed; the store's account
     is set by then, so this is the first sync that can see real deals. */
  root.document.addEventListener("ch-auth-ready", function () { setTimeout(refresh, 0); });

  /* S.KEY is the current account's namespaced key, so a storage event from
     another account's key is ignored. */
  root.addEventListener("storage", function (e) { if (e.key === S.KEY) { S.load(); refresh(); } });

  refresh();

})(window);
