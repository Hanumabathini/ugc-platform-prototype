/* Brief builder presets, a clarity meter and a creative-freedom split (research idea A1, switch "brief_presets").
 * Server: 20261203130000_brief_specs.sql (set_brief_spec, brief_spec).
 *   Post a brief: pick a preset (product demo, testimonial, unboxing, app walkthrough) to pre-fill the empty fields,
 *     deliverables, length, aspect ratio, do and don't lists, reference links and which parts are fixed or up to
 *     the creator. A clarity meter lists what is missing. It never blocks publishing. The spec is saved right
 *     after the brief is published (DealData.live.postBrief is wrapped).
 *   Creators (open briefs) and both sides (deal page): "What's fixed and what's yours" opens the saved spec.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.brief_presets === false) return;
  var ASPECTS = [["hook", "Opening hook"], ["script", "Script and talking points"], ["setting", "Setting"], ["on_camera", "Who is on camera"], ["voiceover", "Voiceover"], ["music", "Music"], ["edit_style", "Edit style"], ["cta", "Call to action"]];
  var FREEDOM = { guided: "Guided: follow the brief closely", balanced: "Balanced: key parts fixed, the rest is yours", creative: "Creative: the creator leads" };
  var PRESETS = {
    product_demo: { label: "Product demo", count: 1, len: 30, aspect: "9:16", platforms: "TikTok, Instagram Reels", freedom: "balanced",
      desc: "Product: \nWho it is for: \nThe one feature to show: \nCall to action: ",
      dos: ["Show the product in use in the first 3 seconds", "Close-up of the key feature", "Say the product name out loud"],
      donts: ["No other brands' products in frame", "No claims we have not approved"], fixed: ["cta"], flexible: ["hook", "script", "setting", "edit_style"] },
    testimonial: { label: "Testimonial", count: 1, len: 45, aspect: "9:16", platforms: "TikTok, Instagram Reels", freedom: "creative",
      desc: "Product: \nWhat changed for you after using it: \nHow long you have used it: \nCall to action: ",
      dos: ["Talk to camera about your own experience", "Say how long you have used it"], donts: ["No reading from a script", "No medical or income claims"],
      fixed: ["on_camera"], flexible: ["hook", "script", "setting", "music"] },
    unboxing: { label: "Unboxing", count: 1, len: 30, aspect: "9:16", platforms: "TikTok, YouTube Shorts", freedom: "creative",
      desc: "What arrives in the box: \nThe moment to linger on: \nCall to action: ",
      dos: ["Open the package on camera", "Show every item in the box", "First reaction in your own words"], donts: ["No cut before the product is out of the box"],
      fixed: ["cta"], flexible: ["hook", "music", "edit_style", "voiceover"] },
    app_walkthrough: { label: "App walkthrough", count: 1, len: 60, aspect: "9:16", platforms: "TikTok, YouTube Shorts", freedom: "guided",
      desc: "App: \nWho it is for: \nThe task to show end to end: \nCall to action: ",
      dos: ["Screen-record the first task from start to finish", "Say who the app is for"], donts: ["No personal data on screen", "No made-up results"],
      fixed: ["script", "cta"], flexible: ["hook", "on_camera", "setting", "music"] }
  };
  var pendingSpec = null, lastError = "", viewCache = {}, wrapped = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function lines(v) { return String(v || "").split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean); }

  /* ---------- Builder on Post a brief ---------- */
  function builderHtml() {
    return '<fieldset class="bb-presets" data-bb-presets><legend>Start from a preset</legend>' +
      Object.keys(PRESETS).map(function (k) { return '<button type="button" class="ccx-btn small ghost" data-bb-preset="' + k + '" aria-pressed="false">' + esc(PRESETS[k].label) + "</button>"; }).join(" ") +
      ' <button type="button" class="ccx-btn small ghost" data-bb-preset="custom" aria-pressed="true">From scratch</button><p class="ccx-muted small">A preset fills only the fields that are still empty. Change anything.</p></fieldset>';
  }
  function detailHtml() {
    return '<fieldset class="bb-spec" data-bb><legend>Creative details</legend><div class="dr-fields">' +
      '<label>Video length (seconds) <input name="bbLength" type="number" min="5" max="600" step="1" inputmode="numeric" placeholder="30"></label>' +
      '<label>Aspect ratio <select name="bbAspect"><option value="">Choose</option><option>9:16</option><option>1:1</option><option>4:5</option><option>16:9</option></select></label>' +
      '<label>Creative freedom <select name="bbFreedom">' + Object.keys(FREEDOM).map(function (k) { return '<option value="' + k + '"' + (k === "balanced" ? " selected" : "") + ">" + esc(FREEDOM[k]) + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="dr-fields"><label>Must show and do (one per line) <textarea name="bbDos" rows="3" maxlength="2200"></textarea></label>' +
      '<label>Don\'ts (one per line) <textarea name="bbDonts" rows="3" maxlength="2200"></textarea></label>' +
      '<label>Reference links (one per line, up to 5) <textarea name="bbRefs" rows="2" maxlength="1600" placeholder="https://"></textarea></label></div>' +
      '<div class="bb-split" role="group" aria-label="Fixed or up to the creator"><p class="small"><b>Fixed or up to the creator</b>: creators see this split before they apply.</p>' +
      ASPECTS.map(function (a) { return '<label>' + esc(a[1]) + ' <select name="bbPart_' + a[0] + '" data-bb-part="' + a[0] + '"><option value="">Not said</option><option value="fixed">Fixed by us</option><option value="flexible">Up to the creator</option></select></label>'; }).join("") +
      '</div></fieldset><div class="bb-meter" data-bb-meter role="status" aria-live="polite"></div>';
  }
  function val(f, n) { var e = f.elements[n]; return e ? String(e.value || "").trim() : ""; }
  function readSpec(f) {
    var fixed = [], flexible = [];
    ASPECTS.forEach(function (a) { var v = val(f, "bbPart_" + a[0]); if (v === "fixed") fixed.push(a[0]); else if (v === "flexible") flexible.push(a[0]); });
    var len = parseInt(val(f, "bbLength"), 10);
    return { preset: f.getAttribute("data-bb-current") || "custom", length_seconds: len >= 5 ? len : null, aspect: val(f, "bbAspect") || null, freedom: val(f, "bbFreedom") || "balanced",
      dos: lines(val(f, "bbDos")), donts: lines(val(f, "bbDonts")), refs: lines(val(f, "bbRefs")), fixed: fixed, flexible: flexible };
  }
  function checks(f) {
    var s = readSpec(f);
    return [["title", "A specific title", val(f, "title").length >= 10], ["description", "What you need, in a few sentences", val(f, "description").length >= 80],
      ["platforms", "Where it will be posted", !!val(f, "platforms")], ["length", "Video length", !!s.length_seconds], ["aspect", "Aspect ratio", !!s.aspect],
      ["dos", "At least one must-show or do", s.dos.length > 0], ["donts", "At least one don't", s.donts.length > 0], ["refs", "A reference link", s.refs.length > 0],
      ["split", "What is fixed and what is up to the creator", s.fixed.length + s.flexible.length > 0], ["revisions", "Revisions included", val(f, "revisions") !== ""]];
  }
  function meter(f) {
    var m = f.querySelector("[data-bb-meter]"); if (!m) return;
    var c = checks(f), ok = c.filter(function (x) { return x[2]; }).length, miss = c.filter(function (x) { return !x[2]; });
    var level = ok >= 9 ? "clear" : ok >= 6 ? "fair" : "thin";
    var h = '<p><b>Clarity ' + ok + " of " + c.length + '</b> <span class="bb-level bb-' + level + '" data-bb-level="' + level + '">' + (level === "clear" ? "Clear" : level === "fair" ? "Getting there" : "Thin") + "</span></p>" +
      '<div class="bb-bar" aria-hidden="true"><span style="width:' + Math.round(100 * ok / c.length) + '%"></span></div>' +
      (miss.length ? '<p class="small ccx-muted">Missing: ' + miss.map(function (x) { return '<span data-bb-miss="' + x[0] + '">' + esc(x[1]) + "</span>"; }).join(", ") + ". You can still publish; clear briefs get fewer surprise requests after delivery.</p>" : '<p class="small ccx-muted">Creators will know what is fixed and what is theirs.</p>') +
      (lastError ? '<p class="ccx-error" role="alert" data-bb-error>' + esc(lastError) + "</p>" : "");
    if (m.getAttribute("data-sig") !== h) { m.setAttribute("data-sig", h); m.innerHTML = h; }
  }
  function applyPreset(f, key) {
    f.setAttribute("data-bb-current", key);
    Array.prototype.forEach.call(f.querySelectorAll("[data-bb-preset]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-bb-preset") === key ? "true" : "false"); });
    var p = PRESETS[key]; if (!p) { meter(f); return; }
    var fill = function (n, v) { var e = f.elements[n]; if (e && !String(e.value || "").trim()) e.value = v; };
    fill("description", p.desc); fill("platforms", p.platforms); fill("bbLength", String(p.len)); fill("bbDos", p.dos.join("\n")); fill("bbDonts", p.donts.join("\n"));
    if (f.elements.count && (!f.elements.count.value || f.elements.count.value === "1")) f.elements.count.value = String(p.count);
    if (f.elements.bbAspect && !f.elements.bbAspect.value) f.elements.bbAspect.value = p.aspect;
    if (f.elements.bbFreedom) f.elements.bbFreedom.value = p.freedom;
    ASPECTS.forEach(function (a) { var e = f.elements["bbPart_" + a[0]]; if (e && !e.value) e.value = p.fixed.indexOf(a[0]) >= 0 ? "fixed" : p.flexible.indexOf(a[0]) >= 0 ? "flexible" : ""; });
    meter(f);
  }
  function mountForm() {
    var f = document.querySelector('form[data-live-form="brief"]');
    if (!f || f.querySelector("[data-bb]")) return;
    var first = f.querySelector(".dr-fields");
    if (first) first.insertAdjacentHTML("beforebegin", builderHtml());
    var submit = f.querySelector('button[type="submit"]'), row = submit ? submit.closest(".dr-row") : null;
    if (row) row.insertAdjacentHTML("beforebegin", detailHtml()); else f.insertAdjacentHTML("beforeend", detailHtml());
    f.addEventListener("input", function () { meter(f); });
    f.addEventListener("change", function () { meter(f); });
    meter(f);
    wrap();
  }
  function wrap() {
    var L = root.DealData && root.DealData.live; if (!L || wrapped || !L.postBrief) return;
    var orig = L.postBrief; wrapped = true;
    L.postBrief = function (orgId, terms) {
      var spec = pendingSpec; pendingSpec = null; lastError = "";
      return orig.apply(this, arguments).then(function (id) {
        if (!spec || !id) return id;
        return rpc("set_brief_spec", { target_brief: id, spec: spec }).then(function () { return id; }, function (e) { lastError = "The brief is published, but its creative details did not save: " + e.message; return id; });
      });
    };
  }
  if (typeof document !== "undefined") {
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-bb-preset]"); if (!b) return;
      ev.preventDefault(); applyPreset(b.closest("form"), b.getAttribute("data-bb-preset"));
    });
    document.addEventListener("submit", function (ev) {
      var f = ev.target; if (f.matches && f.matches('form[data-live-form="brief"]') && f.querySelector("[data-bb]")) pendingSpec = readSpec(f);
    }, true);
  }

  /* ---------- What's fixed and what's yours ---------- */
  function viewHtml(r) {
    var s = r && r.spec;
    if (!s) return '<p class="ccx-muted small" data-bb-none>The brand has not added creative details to this brief. Ask in Messages if anything is unclear.</p>';
    var name = function (k) { var a = ASPECTS.filter(function (x) { return x[0] === k; })[0]; return a ? a[1] : k; };
    var list = function (xs) { return "<ul>" + xs.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; };
    var meta = [s.length_seconds ? s.length_seconds + " seconds" : "", s.aspect || "", FREEDOM[s.freedom] || ""].filter(Boolean).join(" · ");
    return (meta ? '<p class="small" data-bb-meta>' + esc(meta) + "</p>" : "") +
      '<div class="bb-cols"><div data-bb-fixed><b>Fixed by the brand</b>' + (s.fixed.length ? list(s.fixed.map(name)) : '<p class="ccx-muted small">Nothing listed.</p>') + "</div>" +
      '<div data-bb-flexible><b>Up to you</b>' + (s.flexible.length ? list(s.flexible.map(name)) : '<p class="ccx-muted small">Nothing listed.</p>') + "</div></div>" +
      (s.dos.length ? '<div data-bb-dos><b>Must show and do</b>' + list(s.dos) + "</div>" : "") + (s.donts.length ? '<div data-bb-donts><b>Don\'ts</b>' + list(s.donts) + "</div>" : "") +
      (s.refs.length ? '<div data-bb-refs><b>References</b><ul>' + s.refs.map(function (u) { return '<li><a href="' + esc(u) + '" target="_blank" rel="noopener nofollow noreferrer">' + esc(u.replace(/^https?:\/\//, "")) + "</a></li>"; }).join("") + "</ul></div>" : "") +
      '<p class="ccx-muted small">Brief clarity ' + esc(r.score) + " of " + esc(r.total) + ". The Handshake still carries the exact terms.</p>";
  }
  function viewSlot(id) { return '<details class="bb-view" data-bb-view="' + esc(id) + '"><summary>What\'s fixed and what\'s yours</summary><div data-bb-body><p class="ccx-muted small">Loading…</p></div></details>'; }
  function mountViews() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-live-open] > li"), function (li) {
      var t = li.querySelector("[data-track-b]"); if (!t || li.querySelector("[data-bb-view]")) return;
      var anchor = li.querySelector("[data-review-list-b]") || t;
      anchor.insertAdjacentHTML("afterend", viewSlot(t.getAttribute("data-track-b")));
    });
    var deal = document.querySelector('[data-live-ready="deal"]'), m = /^#\/deal-room\/live\/([0-9a-f-]{36})\//i.exec(location.hash || "");
    if (deal && m && !deal.querySelector("[data-bb-view]")) {
      var st = deal.querySelector("[data-live-status]");
      if (st) st.insertAdjacentHTML("afterend", '<section class="dr-card bb-deal">' + viewSlot(m[1]) + "</section>");
    }
  }
  function openView(d) {
    var id = d.getAttribute("data-bb-view"), body = d.querySelector("[data-bb-body]");
    if (d.getAttribute("data-bb-loaded")) return;
    d.setAttribute("data-bb-loaded", "1");
    var p = viewCache[id] ? Promise.resolve(viewCache[id]) : rpc("brief_spec", { target_brief: id });
    p.then(function (r) { viewCache[id] = r; body.innerHTML = viewHtml(r); }, function (e) { d.removeAttribute("data-bb-loaded"); body.innerHTML = '<p class="ccx-error">' + esc(e.message) + "</p>"; });
  }
  if (typeof document !== "undefined") document.addEventListener("toggle", function (ev) { var d = ev.target; if (d.matches && d.matches("[data-bb-view]") && d.open) openView(d); }, true);

  var t = 0;
  function soon() { if (t) return; t = setTimeout(function () { t = 0; if (!client()) return; mountForm(); mountViews(); }, 60); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
          var n = list[i].addedNodes[j];
          if (n.nodeType !== 1 || (n.closest && n.closest("[data-bb-meter], [data-bb-view], [data-bb], [data-bb-presets]"))) continue;
          soon(); return;
        }
      }).observe(document.body, { childList: true, subtree: true });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
  }
  root.CH_BRIEF_BUILDER = { presets: PRESETS, viewHtml: viewHtml };
})(typeof window !== "undefined" ? window : this);
