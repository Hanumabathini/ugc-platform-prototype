/* Packages on the rate card (research idea E2, switch "packages"; builds on js/rate-card-live.js, upgrade 2).
 * Server: 20261203137000_rate_packages.sql. Prices are always computed on the server from the creator's own rate card.
 *   Own profile (#/profile): a "Packages" section under the rate card: up to 6 packages of 1 to 4 deliverable lines,
 *     an optional volume discount (0-50%), optional paid usage (priced from the "Paid usage window" rate), revisions.
 *   Someone else's profile (#/in/<uuid>): the packages with their price and saving, and "Hire this package":
 *     it opens the deal with this creator (or says to invite them first) with the package ready in the offer form.
 *   Offer form (send terms on a deal page): "Start from a package" fills fee, currency, deliverables, revisions and
 *     usage from package_offer_draft. Everything stays editable; nothing is agreed until both sides sign.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && (root.CH_FEATURES.packages === false || root.CH_FEATURES.rate_card === false)) return;
  var KINDS = [["ugc_video", "UGC video"], ["short_video", "Short video (under 30s)"], ["long_video", "Long video (60s+)"], ["photo_set", "Photo set"],
    ["hook_variations", "Extra hooks"], ["voiceover", "Voiceover"], ["unboxing", "Unboxing"], ["tutorial", "Tutorial / how-to"],
    ["testimonial", "Testimonial"], ["raw_footage", "Raw footage"], ["other", "Other"]];
  var KEY = "creatorhub.hirePackage", UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var S = { mine: null, draft: null, view: {}, forms: {}, t: 0 };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; }); }
  function money(m, cur) { return root.RateCardLive ? root.RateCardLive.money(Number(m), cur) : (Number(m) / 100).toFixed(2) + " " + cur; }
  function kind(k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][1]; return k; }
  function isCreator() { return !!(root.ProfileLive && root.ProfileLive.enabled && root.ProfileLive.enabled()); }
  function linesText(p) { return (p.lines || []).map(function (l) { return l.quantity + " × " + kind(l.deliverable); }).join(", "); }
  function priceHtml(p) {
    var q = p.quote || {};
    if (!q.priced) return '<span class="pk-unpriced" data-pk-unpriced>No price: add a rate for ' + esc(q.missing === "currency" ? "one currency only" : kind(q.missing)) + " on your rate card.</span>";
    return '<b class="pk-price">' + esc(money(q.total_minor, q.currency)) + "</b>" + (Number(q.discount_minor) > 0 ? ' <span class="pk-save" data-pk-save>saves ' + esc(money(q.discount_minor, q.currency)) + " (" + esc(p.discount_pct) + "%)</span>" : "");
  }
  function cardHtml(p, hire) {
    return '<li class="pk-item" data-pk-id="' + esc(p.id) + '"><div><b>' + esc(p.name) + "</b> " + priceHtml(p) + '<br><span class="muted small">' + esc(linesText(p)) +
      " · " + esc(p.revisions) + " revision" + (p.revisions === 1 ? "" : "s") + (p.usage_days ? " · paid usage " + esc(p.usage_days) + " days" : " · organic use") + (p.note ? " · " + esc(p.note) : "") + "</span></div>" +
      (hire ? '<button type="button" class="pf-btn sm" data-pk-hire="' + esc(p.id) + '">Hire this package</button>' : "") + "</li>";
  }

  /* ---- own profile editor ---- */
  function lineRow(l, i) {
    l = l || { deliverable: "ugc_video", quantity: 1 };
    return '<span class="pk-line" data-pk-line="' + i + '"><label>What<select name="deliverable">' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (k[0] === l.deliverable ? " selected" : "") + ">" + esc(k[1]) + "</option>"; }).join("") +
      '</select></label><label>How many<input name="quantity" type="number" min="1" max="20" step="1" value="' + esc(l.quantity) + '"></label></span>';
  }
  function pkRow(p, i) {
    p = p || { name: "", lines: [{ deliverable: "ugc_video", quantity: 1 }], discount_pct: 0, usage_days: null, revisions: 1, note: "" };
    var lines = (p.lines || []).slice(0, 4);
    return '<fieldset class="pk-row" data-pk-row="' + i + '"><legend>Package ' + (i + 1) + (p.quote ? " · " + (p.quote.priced ? esc(money(p.quote.total_minor, p.quote.currency)) : "no price") : "") + "</legend>" +
      '<label class="pk-name">Name<input name="name" maxlength="60" required value="' + esc(p.name) + '" placeholder="Three-video pack"></label>' +
      '<div class="pk-lines">' + lines.map(lineRow).join("") + (lines.length < 4 ? '<button type="button" class="pf-btn quiet sm" data-pk-addline="' + i + '">+ Add a deliverable</button>' : "") + "</div>" +
      '<label>Volume discount (%)<input name="discount" type="number" min="0" max="50" step="1" value="' + esc(p.discount_pct) + '"></label>' +
      '<label>Paid usage (days, optional)<input name="usage" type="number" min="1" max="3650" step="1" value="' + esc(p.usage_days || "") + '" placeholder="None"></label>' +
      '<label>Revisions<input name="revisions" type="number" min="0" max="20" step="1" value="' + esc(p.revisions) + '"></label>' +
      '<label class="pk-note">Note (optional)<input name="note" maxlength="140" value="' + esc(p.note) + '"></label>' +
      '<button type="button" class="pf-btn quiet sm" data-pk-remove="' + i + '">Remove package</button></fieldset>';
  }
  function readPk(sec) {
    return [].map.call(sec.querySelectorAll("[data-pk-row]"), function (f) {
      var g = function (n) { var el = f.querySelector(':scope > label [name="' + n + '"]'); return el ? String(el.value).trim() : ""; };
      return { name: g("name"), discount_pct: g("discount") === "" ? 0 : Number(g("discount")), usage_days: g("usage") === "" ? null : Number(g("usage")), revisions: g("revisions") === "" ? 1 : Number(g("revisions")), note: g("note"),
        lines: [].map.call(f.querySelectorAll("[data-pk-line]"), function (l) { return { deliverable: l.querySelector("[name=deliverable]").value, quantity: Number(l.querySelector("[name=quantity]").value) }; }) };
    });
  }
  function editorHtml() {
    var list = S.draft || S.mine || [];
    return '<section class="pf-card pf-sec pk-sec" data-pk-own aria-labelledby="pkTitle"><h2 id="pkTitle"><span class="ch-ico i-payments" aria-hidden="true"></span>Packages</h2>' +
      '<p class="muted small">Fixed bundles built from your rate card, such as one video or a three-video pack with a volume discount. The price is worked out from your rates, so it changes when they do. Brands who can open your profile see them and can start an offer from one; they can still edit every term before sending.</p>' +
      '<form data-pk-form novalidate><div data-pk-rows>' + (list.length ? list.map(pkRow).join("") : '<p class="muted" data-pk-none>No packages yet.</p>') + "</div>" +
      '<p class="rk-actions"><button type="button" class="pf-btn sm" data-pk-add' + (list.length >= 6 ? " disabled" : "") + '>+ Add a package</button> <button type="submit" class="pf-btn primary sm" data-pk-saveb>Save packages</button></p>' +
      '<p class="rk-status" role="status" data-pk-status></p><p class="dr-err" role="alert" data-pk-error></p></form></section>';
  }
  function paintOwn(msgSel, msg) {
    var el = document.querySelector("[data-pk-host]"); if (!el) return;
    el.innerHTML = editorHtml();
    if (msgSel) { var m = el.querySelector(msgSel); if (m) m.textContent = msg; }
  }
  function mountOwn() {
    var rk = document.querySelector("[data-rk-host]");
    if (!rk || document.querySelector("[data-pk-host]")) return;
    rk.insertAdjacentHTML("afterend", '<div data-pk-host><section class="pf-card pf-sec pk-sec" data-pk-own><h2>Packages</h2><p class="muted">Loading…</p></section></div>');
    rpc("my_rate_packages").then(function (list) { S.mine = list || []; S.draft = null; paintOwn(); }, function (e) { var el = document.querySelector("[data-pk-host]"); if (el) el.innerHTML = '<section class="pf-card pf-sec pk-sec" data-pk-own><h2>Packages</h2><p class="dr-err" data-pk-load-error>' + esc(e.message) + "</p></section>"; });
  }

  /* ---- someone else's profile ---- */
  function mountView(id) {
    var rv = document.querySelector('[data-rate-view="' + id + '"]');
    if (!rv || document.querySelector('[data-pk-view="' + id + '"]')) return;
    rv.insertAdjacentHTML("afterend", '<div class="pf-card pf-sec pk-sec" data-pk-view="' + esc(id) + '" hidden></div>');
    var el = document.querySelector('[data-pk-view="' + id + '"]');
    rpc("creator_rate_packages", { target: id }).then(function (list) {
      if (!el.isConnected || !list || !list.length) return;
      S.view[id] = list;
      var biz = !isCreator();
      el.innerHTML = '<h2><span class="ch-ico i-payments" aria-hidden="true"></span>Packages</h2><ul class="pk-list">' + list.map(function (p) { return cardHtml(p, biz); }).join("") + "</ul>" +
        '<p class="small muted">Prices come from the creator\'s rate card. Starting an offer from a package fills in the terms; you can change them before sending.</p><p class="pk-msg" role="status" data-pk-msg></p>';
      el.hidden = false;
    }, function () {});
  }
  function hire(id, creator) {
    var el = document.querySelector('[data-pk-view="' + creator + '"]'), msg = el && el.querySelector("[data-pk-msg]");
    var api = root.DealData && root.DealData.live;
    if (!api || !api.deals) { if (msg) msg.textContent = "Open your deals desk first."; return; }
    api.deals().then(function (rows) {
      var open = (rows || []).filter(function (d) { return d.creator_id === creator && d.my_side === "business" && !d.executed_agreement_id && d.brief_status === "open"; });
      try { root.sessionStorage.setItem(KEY, JSON.stringify({ pkg: id, creator: creator, at: Date.now() })); } catch (e) {}
      if (open.length === 1) { location.hash = "#/deal-room/live/" + open[0].brief_id + "/" + creator; return; }
      if (!msg) return;
      if (!open.length) { msg.innerHTML = "Invite this creator to one of your open briefs first. When they accept, choose this package in the offer form."; return; }
      msg.innerHTML = "Choose the brief: " + open.map(function (d) { return '<a href="#/deal-room/live/' + esc(d.brief_id) + "/" + esc(creator) + '" data-pk-deal>' + esc(d.title || "Untitled brief") + "</a>"; }).join(" · ");
    }, function (e) { if (msg) msg.textContent = e.message; });
  }

  /* ---- offer form ---- */
  function setField(f, n, v) {
    var el = f.elements[n]; if (!el || v == null) return;
    if (el.tagName === "SELECT" && ![].some.call(el.options, function (o) { return o.value === String(v); })) el.insertAdjacentHTML("beforeend", '<option value="' + esc(v) + '">' + esc(v) + "</option>");
    el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function applyDraft(f, d) {
    setField(f, "amount", (Number(d.amount_minor) / 100).toFixed(Number(d.amount_minor) % 100 ? 2 : 0));
    setField(f, "currency", d.currency); setField(f, "deliverables", d.deliverables); setField(f, "revisions", d.revision_allowance);
    setField(f, "usage", d.usage); setField(f, "paidDays", d.paid_usage_days || "");
    var m = f.querySelector("[data-pk-applied]"); if (m) m.textContent = 'Filled from "' + d.package_name + '" (' + money(d.amount_minor, d.currency) + "). Check and edit anything before sending.";
  }
  function offerPicker(f, creator) {
    if (f.querySelector("[data-pk-pick]")) return;
    var put = function (list) {
      if (!f.isConnected || f.querySelector("[data-pk-pick]") || !list || !list.length) return;
      f.insertAdjacentHTML("afterbegin", '<div class="pk-pick" data-pk-pick><label>Start from a package <select data-pk-select><option value="">Choose a package</option>' +
        list.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + " · " + esc(money(p.quote.total_minor, p.quote.currency)) + "</option>"; }).join("") +
        '</select></label><p class="ccx-muted small" role="status" data-pk-applied></p></div>');
      var want = null; try { want = JSON.parse(root.sessionStorage.getItem(KEY) || "null"); } catch (e) {}
      if (want && want.creator === creator && Date.now() - want.at < 3600000 && list.some(function (p) { return p.id === want.pkg; })) {
        try { root.sessionStorage.removeItem(KEY); } catch (e) {}
        var sel = f.querySelector("[data-pk-select]"); sel.value = want.pkg; pick(f, want.pkg);
      }
    };
    if (S.forms[creator] && Date.now() - S.forms[creator].at < 30000) { put(S.forms[creator].list); return; }
    S.forms[creator] = { at: Date.now(), list: [] };
    rpc("creator_rate_packages", { target: creator }).then(function (list) { S.forms[creator] = { at: Date.now(), list: list || [] }; put(list); }, function () {});
  }
  function pick(f, id) {
    var m = f.querySelector("[data-pk-applied]");
    if (!id) { if (m) m.textContent = ""; return; }
    if (m) m.textContent = "Filling in the package…";
    rpc("package_offer_draft", { target_package: id }).then(function (d) { if (f.isConnected) applyDraft(f, d); }, function (e) { if (m) m.textContent = e.message; });
  }

  function scan() {
    if (!client()) return;
    var h = String(location.hash || "");
    if (/^#\/profile/.test(h) && isCreator()) mountOwn();
    var m = h.match(/^#\/in\/([0-9a-f-]{36})/i); if (m && UUID.test(m[1])) mountView(m[1].toLowerCase());
    var d = h.match(/^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i);
    if (d) [].forEach.call(document.querySelectorAll('form[data-live-form="propose"]'), function (f) { offerPicker(f, d[2].toLowerCase()); });
  }
  if (typeof document !== "undefined") {
    document.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null; if (!t) return;
      var sec = t.closest("[data-pk-own]");
      if (t.closest("[data-pk-add]") && sec) { S.draft = readPk(sec); S.draft.push(null); paintOwn(); return; }
      var rm = t.closest("[data-pk-remove]"); if (rm && sec) { S.draft = readPk(sec); S.draft.splice(+rm.getAttribute("data-pk-remove"), 1); paintOwn(); return; }
      var al = t.closest("[data-pk-addline]"); if (al && sec) { S.draft = readPk(sec); var p = S.draft[+al.getAttribute("data-pk-addline")]; if (p.lines.length < 4) p.lines.push({ deliverable: "hook_variations", quantity: 1 }); paintOwn(); return; }
      var hb = t.closest("[data-pk-hire]"); if (hb) { var v = hb.closest("[data-pk-view]"); hire(hb.getAttribute("data-pk-hire"), v.getAttribute("data-pk-view")); }
    });
    document.addEventListener("change", function (e) { var s = e.target.closest && e.target.closest("[data-pk-select]"); if (s) pick(s.closest("form"), s.value); });
    document.addEventListener("submit", function (e) {
      var f = e.target;
      // A saved rate card reprices the packages: read them again once it is saved.
      if (f.matches && f.matches("[data-rk-form]")) { setTimeout(function () { if (!S.draft && document.querySelector("[data-pk-host]")) rpc("my_rate_packages").then(function (l) { S.mine = l || []; paintOwn(); }, function () {}); }, 1200); return; }
      if (!f.matches || !f.matches("[data-pk-form]")) return;
      e.preventDefault();
      var list = readPk(f.closest("[data-pk-own]"));
      for (var i = 0; i < list.length; i++) if (list[i].name.length < 2) { f.querySelector("[data-pk-error]").textContent = "Give package " + (i + 1) + " a name."; return; }
      f.querySelector("[data-pk-saveb]").disabled = true; f.querySelector("[data-pk-status]").textContent = "Saving…";
      rpc("save_rate_packages", { packages: list }).then(function (out) { S.mine = out || []; S.draft = null; paintOwn("[data-pk-status]", "Saved · " + S.mine.length + " package" + (S.mine.length === 1 ? "" : "s") + "."); },
        function (x) { S.draft = list; paintOwn("[data-pk-error]", x.message); });
    });
  }
  function soon() { if (S.t) return; S.t = setTimeout(function () { S.t = 0; scan(); }, 90); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
          var n = list[i].addedNodes[j];
          if (n.nodeType !== 1 || (n.closest && n.closest("[data-pk-host], [data-pk-view], [data-pk-pick]"))) continue;
          soon(); return;
        }
      }).observe(document.body, { childList: true, subtree: true });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
    root.addEventListener && root.addEventListener("hashchange", function () { S.draft = null; soon(); });
  }
})(typeof window !== "undefined" ? window : this);
