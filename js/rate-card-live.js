/* Rate card, "Fits your rate" and the public media kit (platform upgrade 2, 20261203118000_rate_cards_media_kit.sql).
 *   - Own profile (#/profile, signed-in creator): a "Rate card" section to set up to 12 per-deliverable prices
 *     (save_rate_card replaces the whole card) and a "Media kit" section to publish kit.html?c=<link>
 *     (set_media_kit; off by default, rates on the kit only when ticked). The server validates everything.
 *   - Someone else's profile (#/in/<uuid>): the creator's rates, read with creator_rate_card(), which follows the
 *     same visibility rule as the profile itself.
 *   - Creator desk (#/deal-room/live): open paid briefs carry [data-fit-per][data-fit-cur] (budget per deliverable,
 *     minor units). When it meets the creator's lowest per-item price in that currency, a "Fits your rate" tag
 *     is shown. Computed in the browser; nothing is stored or sent.
 * Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.rate_card === false) return;
  var KINDS = [["ugc_video", "UGC video"], ["short_video", "Short video (under 30s)"], ["long_video", "Long video (60s+)"], ["photo_set", "Photo set"],
    ["hook_variations", "Extra hooks"], ["voiceover", "Voiceover"], ["unboxing", "Unboxing"], ["tutorial", "Tutorial / how-to"],
    ["testimonial", "Testimonial"], ["raw_footage", "Raw footage"], ["usage_window", "Paid usage window"], ["other", "Other"]];
  var UNITS = [["per_item", "each"], ["per_set", "per set"], ["per_window", "per usage window"], ["per_hour", "per hour"]];
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var S = { card: null, at: 0, pending: null, draft: null };

  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function kindLabel(k, label) { if (k === "other" || label) return label || "Other"; for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][1]; return k; }
  function unitLabel(u) { for (var i = 0; i < UNITS.length; i++) if (UNITS[i][0] === u) return UNITS[i][1]; return ""; }
  function money(minor, cur) {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100); }
    catch (e) { return (minor / 100).toFixed(2) + " " + cur; }
  }
  function myCard(force) {
    if (!force && S.card && Date.now() - S.at < 60000) return Promise.resolve(S.card);
    if (S.pending) return S.pending;
    S.pending = rpc("my_rate_card").then(function (c) { S.card = c || { items: [], kit: null }; S.at = Date.now(); S.pending = null; return S.card; },
      function (e) { S.pending = null; throw e; });
    return S.pending;
  }
  function isCreator() { return !!(root.ProfileLive && root.ProfileLive.enabled && root.ProfileLive.enabled()); }
  function kitUrl(slug) { return new URL("kit.html?c=" + encodeURIComponent(slug), location.href).href; }

  /* ---- Fits your rate ---- */
  function lowest(items, cur) {
    var per = (items || []).filter(function (x) { return x.currency === cur && x.unit === "per_item"; });
    if (!per.length) return null;
    return Math.min.apply(null, per.map(function (x) { return Number(x.price_minor); }));
  }
  function paintFits() {
    var slots = document.querySelectorAll("[data-fit-per]:not([data-fit-done])");
    if (!slots.length || !client()) return;
    Array.prototype.forEach.call(slots, function (n) { n.setAttribute("data-fit-done", "wait"); });
    myCard(false).then(function (card) {
      Array.prototype.forEach.call(document.querySelectorAll('[data-fit-done="wait"]'), function (n) {
        var low = lowest(card.items, n.getAttribute("data-fit-cur")), per = Number(n.getAttribute("data-fit-per"));
        n.setAttribute("data-fit-done", "1");
        if (low != null && per >= low) n.innerHTML = '<span class="rk-fit" data-rate-fits title="' + esc(money(per, n.getAttribute("data-fit-cur")) + " per deliverable; your lowest price is " + money(low, n.getAttribute("data-fit-cur"))) + '"><span class="ch-ico i-check" aria-hidden="true"></span>Fits your rate</span>';
      });
    }, function () { Array.prototype.forEach.call(document.querySelectorAll('[data-fit-done="wait"]'), function (n) { n.setAttribute("data-fit-done", "1"); }); });
  }

  /* ---- read-only rates (someone else's profile) ---- */
  function ratesList(items) {
    if (!items || !items.length) return '<p class="muted" data-rk-none>No prices listed yet.</p>';
    return '<ul class="rk-list">' + items.map(function (x) {
      return "<li><span><b>" + esc(kindLabel(x.deliverable, x.label)) + "</b>" + (x.note ? '<br><span class="muted small">' + esc(x.note) + "</span>" : "") +
        '</span><span class="rk-price">' + esc(money(Number(x.price_minor), x.currency)) + ' <span class="muted small">' + esc(unitLabel(x.unit)) + "</span></span></li>";
    }).join("") + "</ul>";
  }
  function mountView(anchor, id) {
    anchor.insertAdjacentHTML("afterend", '<div class="pf-card pf-sec rk-sec" data-rate-view="' + esc(id) + '"><h2><span class="ch-ico i-payments" aria-hidden="true"></span>Rates</h2><div data-rk-body><p class="muted">Loading…</p></div>' +
      '<p class="small muted">Starting prices set by the creator. The fee for a deal is agreed in the deal terms.</p></div>');
    var box = document.querySelector('[data-rate-view="' + id + '"] [data-rk-body]');
    rpc("creator_rate_card", { target: id }).then(function (items) { box.innerHTML = ratesList(items); },
      function (e) { box.innerHTML = '<p class="dr-err" data-rk-error>' + esc(errText(e)) + "</p>"; });
  }

  /* ---- editor (own profile) ---- */
  function rowHtml(x, i) {
    x = x || { deliverable: "ugc_video", label: "", price_minor: "", currency: "USD", unit: "per_item", note: "" };
    var price = x.price_minor === "" || x.price_minor == null ? "" : (Number(x.price_minor) / 100).toFixed(Number(x.price_minor) % 100 ? 2 : 0);
    return '<fieldset class="rk-row" data-rk-row="' + i + '"><legend class="sr-only">Price ' + (i + 1) + "</legend>" +
      '<label>What<select name="deliverable">' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (k[0] === x.deliverable ? " selected" : "") + ">" + esc(k[1]) + "</option>"; }).join("") + "</select></label>" +
      '<label><span>Name <span class="muted small">(optional)</span></span><input name="label" maxlength="60" value="' + esc(x.label) + '"></label>' +
      '<label>Price<input name="price" type="number" min="0" max="1000000" step="0.01" inputmode="decimal" required value="' + esc(price) + '"></label>' +
      '<label>Currency<input name="currency" maxlength="3" size="4" autocapitalize="characters" value="' + esc(x.currency || "USD") + '"></label>' +
      '<label>Unit<select name="unit">' + UNITS.map(function (u) { return '<option value="' + u[0] + '"' + (u[0] === x.unit ? " selected" : "") + ">" + esc(u[1]) + "</option>"; }).join("") + "</select></label>" +
      '<label class="rk-note"><span>Note <span class="muted small">(optional)</span></span><input name="note" maxlength="140" value="' + esc(x.note) + '" placeholder="e.g. 15-45s, one revision"></label>' +
      '<button type="button" class="pf-btn quiet sm" data-rk-remove="' + i + '" aria-label="Remove price ' + (i + 1) + '"><span class="ch-ico i-trash" aria-hidden="true"></span>Remove</button></fieldset>';
  }
  function readRows(sec) {
    return Array.prototype.map.call(sec.querySelectorAll("[data-rk-row]"), function (f) {
      var g = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value : ""; };
      var p = String(g("price")).trim();
      return { deliverable: g("deliverable"), label: g("label").trim(), price_minor: p === "" ? "" : Math.round(Number(p) * 100), currency: g("currency").trim().toUpperCase() || "USD", unit: g("unit"), note: g("note").trim() };
    });
  }
  function editorHtml(card) {
    var k = card.kit || { slug: "", public: false, show_rates: false };
    var rows = S.draft || card.items || [];
    return '<section class="pf-card pf-sec rk-sec" data-rate-card aria-labelledby="rkTitle"><h2 id="rkTitle"><span class="ch-ico i-payments" aria-hidden="true"></span>Rate card</h2>' +
      '<p class="muted small">Your starting price for each kind of deliverable. Brands who can open your profile see them, and open briefs show <b>Fits your rate</b> when the budget per deliverable meets your lowest “each” price in that currency.</p>' +
      '<form data-rk-form novalidate><div data-rk-rows>' + (rows.length ? rows.map(rowHtml).join("") : '<p class="muted" data-rk-none>No prices yet. Add your first one.</p>') + "</div>" +
      '<p class="rk-actions"><button type="button" class="pf-btn sm" data-rk-add' + (rows.length >= 12 ? " disabled" : "") + '>+ Add a price</button> <button type="submit" class="pf-btn primary sm" data-rk-save>Save rate card</button></p>' +
      '<p class="rk-status" role="status" data-rk-status></p><p class="dr-err" role="alert" data-rk-error></p></form></section>' +
      '<section class="pf-card pf-sec rk-sec" data-media-kit aria-labelledby="mkTitle"><h2 id="mkTitle"><span class="ch-ico i-globe" aria-hidden="true"></span>Media kit</h2>' +
      '<p class="muted small">A public page you can share with brands outside Creator Hub. It shows your name, headline, about, niches, formats, languages, turnaround, the portfolio pieces your profile shows, your on-time record once 3 deals count and your published reviews once there are 2. It never shows your email, location, deal fees or contracts.</p>' +
      '<form data-kit-form novalidate><label class="rk-check"><input type="checkbox" name="public"' + (k.public ? " checked" : "") + "> Publish my media kit</label>" +
      '<label class="rk-check"><input type="checkbox" name="rates"' + (k.show_rates ? " checked" : "") + "> Show my rate card on it</label>" +
      '<label class="rk-slug">Link<span class="rk-prefix">' + esc(kitUrl("").replace(/c=$/, "c=")) + '</span><input name="slug" maxlength="40" pattern="[a-z0-9-]{3,40}" required value="' + esc(k.slug || "") + '" placeholder="your-name"></label>' +
      '<p class="rk-actions"><button type="submit" class="pf-btn primary sm" data-kit-save>Save media kit</button>' +
      (k.slug && k.public ? ' <a class="pf-btn sm" data-kit-link href="' + esc(kitUrl(k.slug)) + '" target="_blank" rel="noopener">Open my kit</a> <button type="button" class="pf-btn quiet sm" data-kit-copy="' + esc(kitUrl(k.slug)) + '">Copy link</button>' : "") +
      '</p><p class="rk-status" role="status" data-kit-status>' + (k.slug && !k.public ? "Saved but not published: nobody can open it." : "") + '</p><p class="dr-err" role="alert" data-kit-error></p></form></section>';
  }
  function mountEditor(anchor) {
    anchor.insertAdjacentHTML("afterend", '<div data-rk-host><section class="pf-card pf-sec rk-sec" data-rate-card><h2><span class="ch-ico i-payments" aria-hidden="true"></span>Rate card</h2><p class="muted">Loading…</p></section></div>');
    var host = document.querySelector("[data-rk-host]");
    myCard(true).then(function (card) { host.innerHTML = editorHtml(card); }, function (e) {
      host.innerHTML = '<section class="pf-card pf-sec rk-sec" data-rate-card><h2>Rate card</h2><p class="dr-err" data-rk-load-error>' + esc(errText(e)) + ' <button type="button" class="pf-btn sm" data-rk-retry>Try again</button></p></section>';
    });
  }
  function repaint(msgSel, msg) {
    var host = document.querySelector("[data-rk-host]"); if (!host) return;
    host.innerHTML = editorHtml(S.card);
    if (msgSel) { var m = host.querySelector(msgSel); if (m) m.textContent = msg; }
  }

  function scan() {
    if (!client()) return;
    paintFits();
    var h = String(location.hash || "");
    if (/^#\/profile/.test(h) && isCreator()) {
      var hero = document.querySelector("#pfRoot .pf-creator .pf-hero");
      if (hero && !document.querySelector("[data-rk-host]")) mountEditor(hero);
    }
    var m = h.match(/^#\/in\/([0-9a-f-]{36})/i);
    if (m && UUID.test(m[1])) {
      var ready = document.querySelector('[data-pl-public="ready"]');
      if (ready && !document.querySelector('[data-rate-view="' + m[1] + '"]')) mountView(document.querySelector("[data-review-profile]") || ready, m[1]);
    }
  }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var sec = t.closest("[data-rate-card]");
    if (t.closest("[data-rk-add]") && sec) { S.draft = readRows(sec); S.draft.push(null); repaint(); var rows = document.querySelectorAll("[data-rk-row]"); if (rows.length) rows[rows.length - 1].querySelector("select").focus(); return; }
    var rm = t.closest("[data-rk-remove]");
    if (rm && sec) { S.draft = readRows(sec); S.draft.splice(+rm.getAttribute("data-rk-remove"), 1); repaint(); return; }
    if (t.closest("[data-rk-retry]")) { var host = document.querySelector("[data-rk-host]"); if (host) { var a = host.previousElementSibling; host.remove(); if (a) mountEditor(a); } return; }
    var cp = t.closest("[data-kit-copy]");
    if (cp) {
      var url = cp.getAttribute("data-kit-copy"), st = document.querySelector("[data-kit-status]");
      var done = function () { if (st) st.textContent = "Link copied."; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { if (st) st.textContent = url; });
      else if (st) st.textContent = url;
    }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (f.matches && f.matches("[data-rk-form]")) {
      e.preventDefault();
      var items = readRows(f), err = f.querySelector("[data-rk-error]"), st = f.querySelector("[data-rk-status]");
      err.textContent = "";
      var bad = items.filter(function (x) { return x.price_minor === "" || !(x.price_minor >= 0); }).length;
      if (bad) { err.textContent = "Enter a price for every row, or remove it."; return; }
      st.textContent = "Saving…"; f.querySelector("[data-rk-save]").disabled = true;
      rpc("save_rate_card", { items: items }).then(function (card) {
        S.card = card; S.at = Date.now(); S.draft = null;
        Array.prototype.forEach.call(document.querySelectorAll("[data-fit-per]"), function (n) { n.removeAttribute("data-fit-done"); n.innerHTML = ""; });
        repaint("[data-rk-status]", "Saved · " + card.items.length + " price" + (card.items.length === 1 ? "" : "s") + ".");
      }, function (x) { S.draft = items; repaint("[data-rk-error]", errText(x)); });
    }
    if (f.matches && f.matches("[data-kit-form]")) {
      e.preventDefault();
      var kerr = f.querySelector("[data-kit-error]"), kst = f.querySelector("[data-kit-status]");
      kerr.textContent = ""; kst.textContent = "Saving…"; f.querySelector("[data-kit-save]").disabled = true;
      S.draft = (document.querySelector("[data-rate-card]") && readRows(document.querySelector("[data-rate-card]"))) || null;
      rpc("set_media_kit", { make_public: f.elements["public"].checked, show_rates: f.elements["rates"].checked, kit_slug: f.elements["slug"].value.trim().toLowerCase() }).then(function (card) {
        S.card.kit = card.kit; S.at = Date.now();
        repaint("[data-kit-status]", card.kit.public ? "Published. Anyone with the link can open it." : "Saved but not published: nobody can open it.");
      }, function (x) { repaint("[data-kit-error]", errText(x)); var b = document.querySelector("[data-kit-form] [data-kit-save]"); if (b) b.disabled = false; });
    }
  });

  var queued = false;
  function soon() { if (queued) return; queued = true; (root.requestAnimationFrame || setTimeout)(function () { queued = false; scan(); }); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  root.addEventListener("hashchange", function () { S.draft = null; soon(); });
  document.addEventListener("ch-auth-ready", function () { S.card = null; soon(); });
  root.RateCardLive = { lowest: lowest, money: money, kitUrl: kitUrl, _state: S };
})(typeof window !== "undefined" ? window : this);
