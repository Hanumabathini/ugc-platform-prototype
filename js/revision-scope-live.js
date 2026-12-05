/* Revision scope tags and add-on offers (research idea C2, 20261203125000_revision_scope.sql).
 * Deal page, Delivery:
 *   Rounds line: signed revision rounds used and left, and add-on rounds used and left.
 *   Brand "Request changes": tag it first. Inside the brief uses a signed round; a round from a signed add-on uses that
 *     add-on; outside the brief is not a revision: it opens an add-on offer, prefilled from the feedback, instead.
 *   Each round that had changes requested shows its tag.
 *   Add-ons: what, price, extra days and rounds. Either side proposes; the other side accepts (brand: owner or admin)
 *     or declines; a proposal from the other side replaces an open one (a counter); the proposer can withdraw.
 *     Accepted add-ons are a second signed record. The brand pays the creator directly; nothing moves money here.
 * Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.revision_scope === false) return;
  var S = { data: null, key: "", busy: false, draft: null };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function money(minor, cur) {
    minor = Number(minor || 0);
    try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD", maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100); }
    catch (e) { return (minor / 100).toFixed(2) + " " + cur; }
  }
  function ids() { var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m ? [decodeURIComponent(m[1]), decodeURIComponent(m[2])] : null; }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  var STATUS = { open: ["Waiting for an answer", ""], accepted: ["Signed by both", "completed"], declined: ["Declined", "warn"], withdrawn: ["Withdrawn", "warn"], replaced: ["Replaced by a counter", ""] };
  function pill(t, tone) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '">' + esc(t) + "</span>"; }
  function left(r) { return { signed: Math.max(r.signed - r.signed_used, 0), addon: Math.max(r.addon - r.addon_used, 0) }; }
  function usable(d) { return (d.addons || []).filter(function (a) { return a.status === "accepted" && a.rounds_used < a.extra_rounds; }); }

  function roundsLine(d) {
    var r = d.rounds, l = left(r);
    return '<p class="rs-rounds" data-rs-rounds><b>Revisions:</b> ' + esc(r.signed_used + " of " + r.signed) + " signed rounds used (" + esc(l.signed) + " left)" +
      (r.addon ? " · <b>Add-ons:</b> " + esc(r.addon_used + " of " + r.addon) + " add-on rounds used (" + esc(l.addon) + " left)" : "") +
      ' <span class="ccx-muted small">Requests inside the brief use a signed round. Anything new is an add-on both sides sign.</span></p>';
  }
  function scopeBox(d) {
    var l = left(d.rounds), adds = usable(d), def = l.signed ? "in_brief" : adds.length ? "addon:" + adds[0].id : "new";
    var opt = function (v, label, dis) { return '<label class="rs-opt"><input type="radio" name="rs_scope" value="' + esc(v) + '"' + (v === def ? " checked" : "") + (dis ? " disabled" : "") + "> " + label + "</label>"; };
    return '<fieldset class="rs-scope" data-rs-scope><legend>If you request changes, is it in the brief?</legend>' +
      opt("in_brief", "Inside the brief <span class=\"ccx-muted\">(uses 1 of " + esc(d.rounds.signed) + " signed rounds, " + esc(l.signed) + " left)</span>", !l.signed) +
      adds.map(function (a) { return opt("addon:" + a.id, "Uses the add-on \u201c" + esc(a.title) + "\u201d <span class=\"ccx-muted\">(" + esc(a.extra_rounds - a.rounds_used) + " of " + esc(a.extra_rounds) + " left)</span>", false); }).join("") +
      opt("new", "Outside the brief <span class=\"ccx-muted\">(not a revision: propose an add-on with a price instead)</span>", false) + "</fieldset>";
  }
  function addonForm(d) {
    var dr = S.draft || {};
    return '<form class="rs-form" data-rs-form><h4>Propose an add-on</h4><p class="small ccx-muted">For work outside the signed brief: a new cut, an extra hook, raw footage. ' +
      (d.side === "creator" ? "The brand accepts or declines it." : "The creator accepts or declines it.") + " It becomes a second signed record; the brand pays the creator directly.</p>" +
      '<div class="rs-grid"><label><span>What</span><input name="title" required minlength="3" maxlength="120" value="' + esc(dr.title || "") + '" placeholder="Extra 15s cut-down"></label>' +
      '<label><span>Price</span><input name="amount" type="number" min="0" step="0.01" required value="' + esc(dr.amount || "") + '"></label>' +
      '<label><span>Extra days</span><input name="days" type="number" min="0" max="60" required value="' + esc(dr.days != null ? dr.days : 3) + '"></label>' +
      '<label><span>Revision rounds included</span><input name="rounds" type="number" min="0" max="5" required value="1"></label></div>' +
      '<label class="rs-wide"><span>Details</span><textarea name="details" rows="2" maxlength="2000">' + esc(dr.details || "") + "</textarea></label>" +
      (dr.submission ? '<input type="hidden" name="submission" value="' + esc(dr.submission) + '">' : "") +
      '<div class="dr-row"><button type="submit" class="ccx-btn small primary">Send add-on offer</button> <button type="button" class="ccx-btn small ghost" data-rs-close>Cancel</button></div><p class="dr-err" role="alert" data-rs-error></p></form>';
  }
  function addonsSection(d) {
    var list = d.addons || [], open = list.filter(function (a) { return a.status === "open"; })[0];
    var h = '<div class="rs-addons" data-rs-addons><h3>Add-ons</h3>';
    h += list.length ? '<ul class="ccx-list">' + list.map(function (a) {
      var st = STATUS[a.status] || [a.status, ""], mine = a.proposed_side === d.side;
      var acts = "";
      if (a.status === "open" && !mine) acts = d.can_sign ? '<div class="dr-row"><button type="button" class="ccx-btn small" data-rs-accept="' + esc(a.id) + '">Accept add-on</button> <button type="button" class="ccx-btn small ghost" data-rs-decline="' + esc(a.id) + '">Decline</button> <button type="button" class="ccx-btn small ghost" data-rs-counter="' + esc(a.id) + '">Counter</button></div>'
        : '<p class="ccx-muted small">Only an owner or admin of the brand can accept or decline it.</p>';
      if (a.status === "open" && mine && d.can_manage) acts = '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-rs-withdraw="' + esc(a.id) + '">Withdraw</button></div>';
      return '<li data-rs-addon="' + esc(a.id) + '" data-status="' + esc(a.status) + '"><b>' + esc(a.title) + "</b> " + pill(st[0], st[1]) + "<br>" + esc(money(a.amount_minor, a.currency)) + " · +" + esc(plural(a.extra_days, "day")) + " · " +
        esc(plural(a.extra_rounds, "revision round")) + (a.status === "accepted" ? " (" + esc(a.rounds_used) + " used)" : "") + ' <span class="ccx-muted">proposed by the ' + (a.proposed_side === "creator" ? "creator" : "brand") + "</span>" +
        (a.details ? '<div class="ccx-muted">' + esc(a.details) + "</div>" : "") + (a.response_note ? '<div class="ccx-muted">Reply: \u201c' + esc(a.response_note) + "\u201d</div>" : "") + acts + "</li>";
    }).join("") + "</ul>" : '<p class="ccx-muted small">No add-ons yet.</p>';
    if (d.can_manage && !(open && open.proposed_side === d.side)) h += S.draft ? addonForm(d) : '<p><button type="button" class="ccx-btn small ghost" data-rs-new>Propose an add-on</button></p>';
    return h + '<p class="ir-ok" role="status" data-rs-ok></p></div>';
  }

  function paint() {
    var d = S.data, sec = document.querySelector('[data-live-ready="deal"] section[aria-labelledby="lvDel"]');
    if (!d || !sec || /Delivery opens after the Handshake/.test(sec.textContent)) return;
    var hd = sec.querySelector(":scope > header");
    var old = sec.querySelector("[data-rs-rounds]"); if (old) old.remove();
    if (hd) hd.insertAdjacentHTML("afterend", roundsLine(d));
    Object.keys(d.tags || {}).forEach(function (sid) {
      var t = d.tags[sid], li = sec.querySelector('li[data-round="' + t.round + '"]');
      if (!li || li.querySelector("[data-rs-tag]")) return;
      var a = (d.addons || []).filter(function (x) { return x.id === t.addon_id; })[0];
      li.insertAdjacentHTML("beforeend", ' <span class="ccx-pill rs-tag" data-rs-tag="' + esc(t.scope) + '">' + esc(t.scope === "addon" ? "Add-on round" + (a ? ": " + a.title : "") : "Inside the brief") + "</span>");
    });
    Array.prototype.forEach.call(sec.querySelectorAll('form[data-live-form="review"]'), function (f) {
      var o = f.querySelector("[data-rs-scope]"), keep = o && (o.querySelector("input:checked") || {}).value;
      if (o) o.remove();
      var row = f.querySelector(".dr-row"); if (row) row.insertAdjacentHTML("beforebegin", scopeBox(d));
      if (keep) { var k = f.querySelector('[data-rs-scope] input[value="' + keep + '"]:not(:disabled)'); if (k) k.checked = true; }
    });
    var box = sec.querySelector("[data-rs-addons]"), focus = box && box.contains(document.activeElement);
    var html = addonsSection(d);
    if (box) box.outerHTML = html; else sec.insertAdjacentHTML("beforeend", html);
    if (focus) { var ff = sec.querySelector("[data-rs-form] input"); if (ff) ff.focus(); }
  }
  function load(force) {
    var p = ids(); if (!p || !client()) return;
    var key = p.join("/");
    if (S.busy || (!force && S.key === key && S.data)) { paint(); return; }
    S.busy = true;
    rpc("deal_addons", { target_brief: p[0], target_creator: p[1] }).then(function (d) { S.busy = false; S.key = key; S.data = d; paint(); }, function () { S.busy = false; });
  }
  function reloadDeal() {
    var el = document.querySelector('[data-live-ready="deal"]'); if (!el) return load(true);
    S.data = null;
    var b = document.createElement("button"); b.type = "button"; b.hidden = true; b.setAttribute("data-live", "live-latest"); el.appendChild(b); b.click();
  }
  function say(msg) { var ok = document.querySelector("[data-rs-ok]"); if (ok) ok.textContent = msg; }
  function fail(scope, e) { var er = scope && scope.querySelector("[data-rs-error]"); if (er) er.textContent = errText(e); else { var o = document.querySelector("[data-rs-ok]"); if (o) o.textContent = errText(e); } }

  var t = 0, painting = false;
  function soon() { if (t || painting) return; t = setTimeout(function () { t = 0; var sec = document.querySelector('[data-live-ready="deal"] section[aria-labelledby="lvDel"]'); if (!sec) return; if (sec.querySelector("[data-rs-addons]") && sec.querySelector("[data-rs-rounds]") && !Array.prototype.some.call(sec.querySelectorAll('form[data-live-form="review"]'), function (f) { return !f.querySelector("[data-rs-scope]"); })) return; painting = true; try { load(false); } finally { painting = false; } }, 60); }

  // Request changes: tagged. Inside the brief / add-on round → request_revision; outside → add-on offer form instead.
  document.addEventListener("submit", function (ev) {
    var f = ev.target;
    if (f.matches && f.matches('[data-live-ready="deal"] form[data-live-form="review"]') && S.data && f.querySelector("[data-rs-scope]")) {
      if (!ev.submitter || ev.submitter.value !== "changes") return; // approving is unchanged
      ev.preventDefault(); ev.stopPropagation();
      var fb = String(f.elements.feedback.value || "").trim(), sel = (f.querySelector("[data-rs-scope] input:checked") || {}).value || "";
      var err = f.querySelector("[data-rs-error]") || (f.insertAdjacentHTML("beforeend", '<p class="dr-err" role="alert" data-rs-error></p>'), f.querySelector("[data-rs-error]"));
      if (!fb) { err.textContent = "Write what should change before requesting a revision."; return; }
      if (sel === "new") {
        S.draft = { title: fb.split(/[.\n]/)[0].slice(0, 120), details: fb, submission: f.getAttribute("data-submission"), days: 3 };
        paint();
        var tf = document.querySelector("[data-rs-form] [name=amount]"); if (tf) tf.focus();
        say("Outside the brief: send it as an add-on offer. The round stays in review until you approve or request in-brief changes.");
        return;
      }
      var subs = f.querySelectorAll("button"); Array.prototype.forEach.call(subs, function (b) { b.disabled = true; });
      rpc("request_revision", { target_submission: f.getAttribute("data-submission"), feedback: fb, scope: sel === "in_brief" ? "in_brief" : "addon", target_addon: sel.indexOf("addon:") === 0 ? sel.slice(6) : null })
        .then(reloadDeal, function (e) { Array.prototype.forEach.call(subs, function (b) { b.disabled = false; }); err.textContent = errText(e); });
      return;
    }
    if (f.matches && f.matches("[data-rs-form]")) {
      ev.preventDefault();
      var p = ids(), g = function (n) { return f.elements[n] ? String(f.elements[n].value || "").trim() : ""; };
      var amt = Math.round(parseFloat(g("amount")) * 100);
      if (!(amt >= 0)) return fail(f, new Error("Enter a price of 0 or more."));
      var btn = f.querySelector('[type="submit"]'); btn.disabled = true;
      rpc("propose_addon", { target_brief: p[0], target_creator: p[1], title: g("title"), details: g("details"), amount_minor: amt, extra_days: parseInt(g("days"), 10) || 0,
        extra_rounds: parseInt(g("rounds"), 10), target_submission: g("submission") || null })
        .then(function () { S.draft = null; load(true); setTimeout(function () { say("Add-on offer sent. Nothing changes until the other side accepts it."); }, 50); }, function (e) { btn.disabled = false; fail(f, e); });
    }
  }, true);
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-rs-new], [data-rs-close], [data-rs-accept], [data-rs-decline], [data-rs-withdraw], [data-rs-counter]");
    if (!b || !S.data) return;
    if (b.hasAttribute("data-rs-new")) { S.draft = {}; paint(); var i = document.querySelector("[data-rs-form] [name=title]"); if (i) i.focus(); return; }
    if (b.hasAttribute("data-rs-close")) { S.draft = null; paint(); return; }
    var id = b.getAttribute("data-rs-accept") || b.getAttribute("data-rs-decline") || b.getAttribute("data-rs-withdraw") || b.getAttribute("data-rs-counter");
    var a = (S.data.addons || []).filter(function (x) { return x.id === id; })[0]; if (!a) return;
    if (b.hasAttribute("data-rs-counter")) { S.draft = { title: a.title, details: a.details, amount: Number(a.amount_minor) / 100, days: a.extra_days }; paint(); return; }
    var call;
    if (b.hasAttribute("data-rs-accept")) {
      if (!root.confirm("Accept \u201c" + a.title + "\u201d for " + money(a.amount_minor, a.currency) + ", +" + plural(a.extra_days, "day") + ", " + plural(a.extra_rounds, "revision round") + "? Both sides are then bound by it.")) return;
      call = rpc("respond_addon", { target_addon: id, accept: true, expected_hash: a.terms_hash, note: "" });
    } else if (b.hasAttribute("data-rs-decline")) {
      var n = root.prompt("Why not? (optional, shared with the other side)", ""); if (n === null) return;
      call = rpc("respond_addon", { target_addon: id, accept: false, expected_hash: a.terms_hash, note: n });
    } else call = rpc("withdraw_addon", { target_addon: id });
    b.disabled = true;
    call.then(function () { reloadDeal(); }, function (e) { b.disabled = false; fail(b.closest("li"), e); });
  });
  root.addEventListener("hashchange", function () { S.data = null; S.draft = null; S.key = ""; });
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  soon();
})(window);
