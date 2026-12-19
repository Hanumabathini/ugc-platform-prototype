/* Brand kit on briefs — js/brand-kit-live.js (research idea R3)
 *
 * Business desk: a "Brand kit" card for the active workspace. Owners and admins upload a logo (PNG, JPG or WebP up to
 * 2 MB, to the private brand-kit bucket), pick up to 6 colours and write the tone of voice, do's and don'ts; other members
 * see it read-only. Creator desk: open briefs from a brand with a kit get a "Brand kit" panel. Deal page (both sides):
 * the brand kit of that deal's brief. Logos are shown through short-lived signed links; only uploaded logos are used.
 * Server: 20261203141000_brand_kits.sql (my_brand_kit, save_brand_kit, brief_brand_kits). Switch: CH_FEATURES.brand_kit. */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.brand_kit === false) return;
  var BUCKET = "brand-kit", TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }, MAX = 2097152;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.client && A.user && !A.demo ? A.client : null; }
  function isCreator() { var A = root.CH_AUTH, m = A && A.user && A.user.user_metadata; return !!(m && m.role === "creator"); }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see the brand kit."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e, mode) { return root.CH_errText ? root.CH_errText(e, mode) : (e && e.message) || "That did not work."; }
  var urls = {};
  function signed(path) {
    if (!path) return Promise.resolve("");
    if (urls[path]) return Promise.resolve(urls[path]);
    var c = client(); if (!c) return Promise.resolve("");
    return c.storage.from(BUCKET).createSignedUrl(path, 3600).then(function (r) { var u = r && r.data && r.data.signedUrl || ""; if (u) urls[path] = u; return u; }, function () { return ""; });
  }
  function fillLogos(box) {
    Array.prototype.forEach.call(box.querySelectorAll("img[data-bk-logo]:not([src])"), function (img) {
      signed(img.getAttribute("data-bk-logo")).then(function (u) { if (u) img.src = u; else img.replaceWith(Object.assign(root.document.createElement("span"), { className: "bk-nologo", textContent: "Logo unavailable" })); });
    });
  }
  function view(k) {
    if (!k) return "";
    var sw = (k.colours || []).map(function (c) { return '<li><span class="bk-sw" style="background:' + esc(c) + '" aria-hidden="true"></span><code>' + esc(c) + "</code></li>"; }).join("");
    var block = function (t, v, key) { return v ? '<div class="bk-block" data-bk-' + key + '><h4>' + t + "</h4><p>" + esc(v) + "</p></div>" : ""; };
    return '<div class="bk-view">' + (k.logo_path ? '<img class="bk-logo" data-bk-logo="' + esc(k.logo_path) + '" alt="' + esc(k.org_name || "Brand") + ' logo">' : "") +
      (sw ? '<ul class="bk-colours" aria-label="Brand colours">' + sw + "</ul>" : "") +
      block("Tone of voice", k.tone, "tone") + block("Do", k.dos, "dos") + block("Don't", k.donts, "donts") + "</div>";
  }

  // ---- business desk: the active workspace's kit
  var OWN = { org: null, kit: null, draft: null, edit: false };
  function ownForm() {
    var d = OWN.draft;
    var cols = d.colours.map(function (c, i) { return '<span class="bk-col"><input type="color" value="' + esc(c) + '" data-bk-colour="' + i + '" aria-label="Colour ' + (i + 1) + '"><button type="button" class="ccx-btn small ghost" data-bk-delcol="' + i + '" aria-label="Remove colour ' + (i + 1) + '">Remove</button></span>'; }).join("");
    return '<form data-bk-form novalidate>' +
      '<div class="bk-logo-row">' + (d.logo_path ? '<img class="bk-logo" data-bk-logo="' + esc(d.logo_path) + '" alt="Current logo">' : '<span class="ccx-muted" data-bk-nologo>No logo yet.</span>') +
      '<label class="ccx-btn small ghost bk-upload">Upload logo<input type="file" accept="image/png,image/jpeg,image/webp" data-bk-file></label><span class="ccx-muted bk-fine">PNG, JPG or WebP up to 2 MB. Upload your own logo only.</span></div>' +
      '<fieldset class="bk-cols"><legend>Colours (up to 6)</legend>' + cols + (d.colours.length < 6 ? '<button type="button" class="ccx-btn small ghost" data-bk-addcol>+ Add colour</button>' : "") + "</fieldset>" +
      '<label>Tone of voice<textarea name="tone" rows="2" maxlength="400" placeholder="Warm, plain, no hype.">' + esc(d.tone) + "</textarea></label>" +
      '<label>Do<textarea name="dos" rows="2" maxlength="600" placeholder="Show the texture in daylight.">' + esc(d.dos) + "</textarea></label>" +
      '<label>Don\'t<textarea name="donts" rows="2" maxlength="600" placeholder="No before/after claims.">' + esc(d.donts) + "</textarea></label>" +
      '<p class="dr-err" role="alert" data-bk-error></p><p class="bk-actions"><button type="submit" class="ccx-btn small" data-bk-save>Save brand kit</button> <button type="button" class="ccx-btn small ghost" data-bk-cancel>Cancel</button> <span class="ccx-muted" role="status" data-bk-status></span></p></form>';
  }
  function readDraft(f) {
    var d = OWN.draft;
    d.colours = Array.prototype.map.call(f.querySelectorAll("[data-bk-colour]"), function (i) { return i.value; });
    d.tone = f.tone.value; d.dos = f.dos.value; d.donts = f.donts.value;
  }
  function paintOwn(box, status) {
    var can = box.getAttribute("data-bk-can") === "1", body = box.querySelector("[data-bk-body]");
    if (OWN.edit) { body.innerHTML = ownForm(); if (status) box.querySelector("[data-bk-status]").textContent = status; }
    else body.innerHTML = (OWN.kit ? view(OWN.kit) : '<p class="ccx-muted" data-bk-empty>No brand kit yet.' + (can ? " Add your logo, colours and tone so creators get them right first time." : " An owner or admin can add one.") + "</p>") +
      (can ? '<p class="bk-actions"><button type="button" class="ccx-btn small" data-bk-edit>' + (OWN.kit ? "Edit brand kit" : "Add brand kit") + '</button> <span class="ccx-muted" role="status" data-bk-status>' + esc(status || "") + "</span></p>" : "");
    fillLogos(box);
  }
  function loadOwn(box) {
    box.querySelector("[data-bk-body]").innerHTML = '<p class="ccx-muted" data-bk-loading>Loading…</p>';
    rpc("my_brand_kit", { target_org: OWN.org }).then(function (k) { OWN.kit = k || null; OWN.edit = false; box.setAttribute("data-bk-ready", "1"); paintOwn(box); },
      function (e) { box.querySelector("[data-bk-body]").innerHTML = '<p class="dr-err" data-bk-load-error>' + esc(errText(e, "read")) + "</p>"; });
  }
  function upload(box, file) {
    var err = box.querySelector("[data-bk-error]"); err.textContent = "";
    if (!TYPES[file.type]) { err.textContent = "Choose a PNG, JPG or WebP image."; return; }
    if (file.size > MAX) { err.textContent = "That image is over 2 MB. Choose a smaller one."; return; }
    var rand = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    var path = OWN.org + "/logo-" + rand + "." + TYPES[file.type];
    box.querySelector("[data-bk-status]").textContent = "Uploading…";
    client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }).then(function (r) {
      if (r.error) throw r.error;
      readDraft(box.querySelector("[data-bk-form]")); OWN.draft.logo_path = path; paintOwn(box, "Logo uploaded. Save to use it.");
    }).catch(function (e) { box.querySelector("[data-bk-status]").textContent = ""; err.textContent = errText(e); });
  }

  // ---- creator desk + deal page
  var KITS = {}, ASKED = {};
  function kitsFor(ids) {
    var want = ids.filter(function (id) { return !ASKED[id]; }).slice(0, 100);
    if (!want.length) return Promise.resolve();
    want.forEach(function (id) { ASKED[id] = 1; });
    return rpc("brief_brand_kits", { target_briefs: want }).then(function (rows) {
      want.forEach(function (id) { if (KITS[id] === undefined) KITS[id] = null; });
      (Array.isArray(rows) ? rows : []).forEach(function (r) { if (r && r.brief_id) KITS[r.brief_id] = r.kit; });
    }, function () { want.forEach(function (id) { KITS[id] = null; }); });
  }
  function briefPanels(doc) {
    var slots = doc.querySelectorAll("[data-live-open] [data-track-b]"), ids = [];
    Array.prototype.forEach.call(slots, function (s) { ids.push(s.getAttribute("data-track-b")); });
    if (!ids.length) return;
    var paint = function () {
      Array.prototype.forEach.call(slots, function (s) {
        var id = s.getAttribute("data-track-b"), li = s.closest("li");
        if (!li || !KITS[id] || li.querySelector("[data-bk-b]")) return;
        var d = doc.createElement("details"); d.className = "bk-brief"; d.setAttribute("data-bk-b", id);
        d.innerHTML = '<summary><span class="bk-dot" style="background:' + esc((KITS[id].colours || [])[0] || "#dfe6e6") + '" aria-hidden="true"></span>Brand kit</summary>' + view(KITS[id]);
        s.parentNode.insertBefore(d, s);
        d.addEventListener("toggle", function () { if (d.open) fillLogos(d); });
      });
    };
    if (ids.every(function (id) { return ASKED[id]; })) paint(); else kitsFor(ids).then(paint);
  }
  function dealCard(doc) {
    var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/.exec(root.location.hash || "");
    var hs = doc.getElementById("lvHs"), sec = hs && hs.closest("section");
    if (!m || !sec || doc.querySelector("[data-bk-deal]")) return;
    var id = m[1];
    var box = doc.createElement("section"); box.className = "dr-card bk"; box.setAttribute("data-bk-deal", id); box.setAttribute("aria-labelledby", "bkDealTitle"); box.hidden = true;
    sec.parentNode.insertBefore(box, sec);
    kitsFor([id]).then(function () {
      var k = KITS[id]; if (!k || !box.isConnected) return;
      box.hidden = false;
      box.innerHTML = '<header class="dr-sec"><h2 id="bkDealTitle"><span class="ch-ico i-flag" aria-hidden="true"></span>' + esc(k.org_name || "Brand") + " brand kit</h2><p>Logo, colours and tone for this brand. Use them in the work you deliver.</p></header>" + view(k);
      fillLogos(box);
    });
  }

  function scan() {
    var doc = root.document; if (!doc || !client()) return;
    var wp = doc.querySelector("[data-website-prompt][data-org]"), lb = doc.getElementById("lvBriefs");
    if (wp && lb && !isCreator()) {
      var org = wp.getAttribute("data-org"), cur = doc.querySelector("[data-bk-own]");
      if (cur && cur.getAttribute("data-bk-org") !== org) { cur.remove(); cur = null; }
      if (!cur) {
        var sec = lb.closest("section"), box = doc.createElement("section");
        box.className = "dr-card bk"; box.setAttribute("data-bk-own", ""); box.setAttribute("data-bk-org", org); box.setAttribute("data-bk-can", wp.getAttribute("data-can-edit") ? "1" : "");
        box.setAttribute("aria-labelledby", "bkTitle");
        box.innerHTML = '<header class="dr-sec"><h2 id="bkTitle"><span class="ch-ico i-flag" aria-hidden="true"></span>Brand kit</h2><p>Creators see your logo, colours, tone of voice and do\'s and don\'ts on your briefs and deals.</p></header><div data-bk-body></div>';
        sec.parentNode.insertBefore(box, sec);
        OWN.org = org; OWN.kit = null; OWN.edit = false; loadOwn(box);
      }
    }
    if (isCreator() && doc.querySelector("[data-live-open]")) briefPanels(doc);
    dealCard(doc);
  }

  if (root.document) {
    root.document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-bk-edit], [data-bk-cancel], [data-bk-addcol], [data-bk-delcol]"); if (!t) return;
      var box = t.closest("[data-bk-own]"); if (!box) return;
      if (t.hasAttribute("data-bk-edit")) { var k = OWN.kit || {}; OWN.draft = { logo_path: k.logo_path || "", colours: (k.colours || []).slice(), tone: k.tone || "", dos: k.dos || "", donts: k.donts || "" }; OWN.edit = true; paintOwn(box); return; }
      if (t.hasAttribute("data-bk-cancel")) { OWN.edit = false; paintOwn(box); return; }
      readDraft(box.querySelector("[data-bk-form]"));
      if (t.hasAttribute("data-bk-addcol") && OWN.draft.colours.length < 6) OWN.draft.colours.push("#1a7f86");
      if (t.hasAttribute("data-bk-delcol")) OWN.draft.colours.splice(+t.getAttribute("data-bk-delcol"), 1);
      paintOwn(box);
    });
    root.document.addEventListener("change", function (e) {
      var t = e.target; if (!t.matches || !t.matches("[data-bk-file]") || !t.files || !t.files[0]) return;
      upload(t.closest("[data-bk-own]"), t.files[0]);
    });
    root.document.addEventListener("submit", function (e) {
      var f = e.target; if (!f.matches || !f.matches("[data-bk-form]")) return;
      e.preventDefault(); e.stopPropagation();
      var box = f.closest("[data-bk-own]"); readDraft(f);
      var d = OWN.draft, btn = f.querySelector("[data-bk-save]"); btn.disabled = true;
      rpc("save_brand_kit", { target_org: OWN.org, kit: { logo_path: d.logo_path || null, colours: d.colours, tone: d.tone, dos: d.dos, donts: d.donts } }).then(function (k) {
        OWN.kit = k; OWN.edit = false; paintOwn(box, "Saved.");
      }, function (err) { btn.disabled = false; f.querySelector("[data-bk-error]").textContent = errText(err); });
    }, true);
    var timer = null, queue = function () { if (timer) return; timer = root.setTimeout(function () { timer = null; scan(); }, 60); };
    var start = function () { if (root.MutationObserver) new root.MutationObserver(queue).observe(root.document.body, { childList: true, subtree: true }); scan(); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start); else start();
    root.addEventListener("hashchange", function () { var d = root.document.querySelector("[data-bk-deal]"); if (d) d.remove(); queue(); });
  }
  root.BrandKitLive = { scan: scan };
})(typeof window !== "undefined" ? window : globalThis);
