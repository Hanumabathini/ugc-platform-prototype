/* Hire again, prefilled from the previous terms (platform upgrade 5, 20261203121000_hire_again.sql).
 *   Deal page, Work History (brand owners/admins/members, after approved work): "Hire again with the same terms" opens an
 *   editor prefilled from the terms both sides signed (fee, usage, revisions, payment days, deliverables, permissions) and a
 *   suggested deadline (today + the old signing-to-deadline span). Sending creates an open brief, invites the creator, and
 *   keeps the edited terms as a private draft.
 *   New deal page: once the creator accepts the invitation, the brand's first offer form is filled from that draft, with a
 *   note to check it. Nothing is offered or signed until the brand sends the offer and both sides accept it as usual.
 * Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.hire_again === false) return;
  var S = { drafts: {} };
  var CUR = ["USD", "INR", "GBP", "CAD", "AUD", "EUR"];
  var USAGE = [["organic", "Organic only"], ["paid", "Paid ads only"], ["organic_and_paid", "Organic and paid ads"]];
  var PERM = [["not_permitted", "Not permitted"], ["permitted", "Permitted"]];
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function ids() { var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m ? [decodeURIComponent(m[1]), decodeURIComponent(m[2])] : null; }
  function opts(list, cur) {
    if (typeof list[0] === "string") { if (cur && list.indexOf(cur) < 0) list = list.concat([cur]); return list.map(function (x) { return '<option value="' + esc(x) + '"' + (x === cur ? " selected" : "") + ">" + esc(x) + "</option>"; }).join(""); }
    return list.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === cur ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("");
  }
  function money(minor, cur) {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100); }
    catch (e) { return (minor / 100).toFixed(2) + " " + cur; }
  }
  function lab(t, inner, cls) { return '<label class="ha-f' + (cls ? " " + cls : "") + '"><span>' + esc(t) + "</span>" + inner + "</label>"; }

  function editor(p) {
    var t = p.terms || {};
    return '<form data-ha-form class="ha-form"><p class="small">Prefilled from the terms you both signed (version ' + esc(p.signed_version) + ' of \u201c' + esc(p.source_title) + '\u201d). Change anything before you send.</p>' +
      '<div class="ha-grid">' +
      lab("Fee", '<input name="amount" type="number" min="0" step="0.01" required value="' + esc(Number(t.amount_minor || 0) / 100) + '">') +
      lab("Currency", '<select name="currency">' + opts(CUR, t.currency || "USD") + "</select>") +
      lab("New deadline", '<input name="deadline" type="date" required value="' + esc(p.suggested_deadline) + '">') +
      lab("Payment due (days)", '<input name="dueDays" type="number" min="0" max="180" required value="' + esc(t.payment_due_days != null ? t.payment_due_days : 15) + '">') +
      lab("Revisions included", '<input name="revisions" type="number" min="0" max="20" required value="' + esc(t.revision_allowance != null ? t.revision_allowance : 1) + '">') +
      lab("Usage", '<select name="usage">' + opts(USAGE, t.usage || "organic") + "</select>") +
      lab("Paid usage days", '<input name="paidDays" type="number" min="1" max="3650" value="' + esc(t.paid_usage_days || "") + '">') +
      lab("Whitelisting", '<select name="whitelisting">' + opts(PERM, t.whitelisting || "not_permitted") + "</select>") +
      lab("AI and likeness", '<select name="ai">' + opts(PERM, t.ai_and_likeness || "not_permitted") + "</select>") +
      "</div>" + lab("Deliverables", '<textarea name="deliverables" rows="2" required maxlength="2000">' + esc(t.deliverables || "") + "</textarea>", "ha-wide") +
      '<p class="small ccx-muted">This opens a new brief with these terms and invites ' + esc(p.creator_name || "the creator") + ". When they accept, your first offer is filled in from here; nothing is signed until both of you accept it.</p>" +
      '<div class="dr-row"><button type="submit" class="ccx-btn">Open the brief and invite</button> <button type="button" class="ccx-btn ghost" data-ha-cancel>Cancel</button></div>' +
      '<p class="dr-err" role="alert" data-ha-error></p></form>';
  }
  function readForm(f) {
    var g = function (n) { return String(f.elements[n].value || "").trim(); };
    var amt = Math.round(parseFloat(g("amount")) * 100), usage = g("usage");
    if (!(amt >= 0)) throw new Error("Enter a fee of 0 or more.");
    if (!g("deadline")) throw new Error("Choose a new deadline.");
    var t = { amount_minor: amt, currency: g("currency"), payment_due_days: parseInt(g("dueDays"), 10), revision_allowance: parseInt(g("revisions"), 10),
      usage: usage, whitelisting: g("whitelisting"), ai_and_likeness: g("ai"), deliverables: g("deliverables") };
    if (usage !== "organic") { var p = parseInt(g("paidDays"), 10); if (!(p >= 1 && p <= 3650)) throw new Error("Paid usage needs 1 to 3650 days."); t.paid_usage_days = p; }
    if (!t.deliverables) throw new Error("Describe the deliverables.");
    return { deadline: g("deadline"), terms: t };
  }
  function mountButton() {
    var rh = document.querySelector('[data-live-ready="deal"] form[data-live-form="rehire"]');
    if (!rh || rh.parentNode.querySelector("[data-hire-again]")) return;
    rh.insertAdjacentHTML("afterend", '<div class="ha-box" data-hire-again><button type="button" class="ccx-btn" data-ha-open>Hire again with the same terms</button>' +
      '<span class="ccx-muted small"> Starts from the fee, usage and permissions you both signed.</span><div data-ha-body></div></div>');
  }
  var FIELD = { amount: function (t) { return Number(t.amount_minor) / 100; }, currency: "currency", dueDays: "payment_due_days", deadline: "production_deadline",
    revisions: "revision_allowance", reviewDays: "review_days", usage: "usage", paidDays: "paid_usage_days", whitelisting: "whitelisting", ai: "ai_and_likeness",
    deliverables: "deliverables", exclusivity: "exclusivity", category: "category", exclDays: "exclusivity_days", cancellation: "cancellation_terms", disputes: "dispute_procedure" };
  function fill(f, d) {
    var t = d.terms || {};
    Object.keys(FIELD).forEach(function (n) {
      var el = f.elements[n]; if (!el) return;
      var v = typeof FIELD[n] === "function" ? FIELD[n](t) : t[FIELD[n]];
      if (v == null) return;
      if (el.tagName === "SELECT" && !Array.prototype.some.call(el.options, function (o) { return o.value === String(v); })) el.insertAdjacentHTML("beforeend", '<option value="' + esc(v) + '">' + esc(v) + "</option>");
      el.value = String(v);
    });
    f.setAttribute("data-ha-filled", "1");
    f.insertAdjacentHTML("beforebegin", '<p class="ha-note" data-ha-prefilled>Filled in from your hire-again terms (from \u201c' + esc(d.source_title || "your previous deal") + "\u201d" +
      (t.amount_minor != null ? ", " + esc(money(Number(t.amount_minor), t.currency)) : "") + "). Check them, then send the offer.</p>");
  }
  function prefill() {
    var f = document.querySelector('[data-live-ready="deal"] form[data-live-form="propose"]:not([data-agreement]):not([data-ha-filled]):not([data-ha-asked])');
    var k = ids(); if (!f || !k) return;
    var key = k.join("/");
    f.setAttribute("data-ha-asked", "1");
    var got = S.drafts[key] !== undefined ? Promise.resolve(S.drafts[key]) : rpc("hire_again_draft", { target_brief: k[0], target_creator: k[1] }).then(function (d) { S.drafts[key] = d || null; return S.drafts[key]; }, function () { return null; });
    got.then(function (d) { if (d && d.terms && f.isConnected) fill(f, d); });
  }
  function scan() { if (!client()) return; mountButton(); prefill(); }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var open = t.closest("[data-ha-open]"), cancel = t.closest("[data-ha-cancel]");
    if (open) {
      var box = open.closest("[data-hire-again]"), body = box.querySelector("[data-ha-body]"), k = ids(); if (!k) return;
      open.disabled = true; body.innerHTML = '<p class="ccx-muted">Loading the signed terms…</p>';
      rpc("hire_again_terms", { source_brief: k[0], target_creator: k[1] }).then(function (p) {
        body.innerHTML = editor(p); open.hidden = true;
      }, function (x) { open.disabled = false; body.innerHTML = '<p class="dr-err" data-ha-load-error>' + esc(errText(x)) + "</p>"; });
    }
    if (cancel) {
      var b2 = cancel.closest("[data-hire-again]"); b2.querySelector("[data-ha-body]").innerHTML = "";
      var o = b2.querySelector("[data-ha-open]"); o.hidden = false; o.disabled = false;
    }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.matches || !f.matches("[data-ha-form]")) return;
    e.preventDefault();
    var eb = f.querySelector("[data-ha-error]"), btn = f.querySelector('button[type="submit"]'), k = ids(), v;
    eb.textContent = "";
    try { v = readForm(f); } catch (x) { eb.textContent = x.message; return; }
    btn.disabled = true;
    rpc("hire_again", { source_brief: k[0], target_creator: k[1], new_deadline: v.deadline, terms: v.terms }).then(function (id) {
      location.hash = "#/deal-room/live/" + encodeURIComponent(id) + "/" + encodeURIComponent(k[1]);
    }, function (x) { btn.disabled = false; eb.textContent = errText(x); });
  });
  var queued = false;
  function soon() { if (queued) return; queued = true; (root.requestAnimationFrame || setTimeout)(function () { queued = false; scan(); }); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("ch-auth-ready", soon);
  root.HireAgainLive = { _state: S };
})(typeof window !== "undefined" ? window : this);
