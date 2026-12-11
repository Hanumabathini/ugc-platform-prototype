/* Kill fee and payment-term presets (research idea B2, switch "payment_presets").
 * Server: 20261203132000_payment_presets.sql (agreement_kill_fee, deal_kill_fee).
 *   Offer builder (send terms, counteroffer, amendment): presets for payment due days, a deposit share with its due
 *     date, and a kill fee (none, a share of the fee if work has started, or a share at any time). The kill fee is
 *     written into the Cancellation wording as one fixed sentence, so it is part of the signed terms and their
 *     fingerprint. The deposit goes into the terms as deposit_minor and deposit_due_date (DealData.live.propose and
 *     .counter are wrapped), so the existing payment due dates and reminders use it.
 *   Cancelling a signed deal: the signed kill fee, whether work has started, what is already confirmed received and a
 *     suggested amount, with "Use this amount". CreatorsHire records the terms; it never collects money.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.payment_presets === false) return;
  var RE = /\s*Kill fee: (none|([0-9]{1,3})% of the fee if (work has started|cancelled at any time))\.\s*/;
  var DUE = [7, 15, 30, 45], DEP = [0, 25, 50, 100], seen = {}, fees = {}, pending = null, wrapped = false, t = 0;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function money(m, cur) { var n = Number(m || 0) / 100; try { return n.toLocaleString("en-US", { style: "currency", currency: cur || "USD" }); } catch (e) { return (cur || "USD") + " " + n.toFixed(2); } }
  function isoIn(n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function day(iso) { var d = new Date(String(iso) + "T12:00:00"); return isNaN(d) ? String(iso || "") : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function parse(text) {
    var m = RE.exec(String(text || ""));
    if (!m) return null;
    if (m[1] === "none") return { mode: "none", pct: 0 };
    var p = parseInt(m[2], 10); if (!(p >= 1 && p <= 100)) return null;
    return { mode: m[3] === "work has started" ? "if_started" : "any_time", pct: p };
  }
  function sentence(mode, pct) {
    if (mode === "none") return "Kill fee: none.";
    if (mode === "if_started") return "Kill fee: " + pct + "% of the fee if work has started.";
    if (mode === "any_time") return "Kill fee: " + pct + "% of the fee if cancelled at any time.";
    return "";
  }
  function stripped(text) { return String(text || "").replace(RE, " ").replace(/\s{2,}/g, " ").trim(); }
  function g(f, n) { var el = f.elements[n]; return el ? String(el.value || "").trim() : ""; }
  function amount(f) { var a = Math.round(parseFloat(g(f, "amount")) * 100); return a >= 0 ? a : 0; }

  function block(f) {
    var k = parse(f.elements.cancellation.value) || { mode: "custom", pct: 25 }, due = parseInt(g(f, "dueDays"), 10);
    var opt = function (v, l, sel) { return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? " selected" : "") + ">" + esc(l) + "</option>"; };
    return '<fieldset class="pp" data-pp><legend>Payment terms and kill fee</legend>' +
      '<div class="pp-row" role="group" aria-label="Payment due presets"><span>Payment due</span>' + DUE.map(function (n) {
        return '<button type="button" class="ccx-btn small ghost" data-pp-due="' + n + '" aria-pressed="' + (due === n) + '">Net ' + n + "</button>"; }).join("") + "</div>" +
      '<div class="dr-fields"><label>Deposit <select name="ppDeposit" data-pp-deposit>' + DEP.map(function (n) { return opt(n, n ? n + "% upfront" : "No deposit", 0); }).join("") + "</select></label>" +
      '<label>Deposit due <input name="ppDepositDue" type="date" data-pp-deposit-due value="' + esc(isoIn(3)) + '" disabled></label>' +
      '<label>Kill fee <select name="ppKill" data-pp-kill>' + opt("none", "No kill fee", k.mode) + opt("if_started", "A share of the fee if work has started", k.mode) +
        opt("any_time", "A share of the fee if cancelled at any time", k.mode) + opt("custom", "Write my own wording (no figure)", k.mode) + "</select></label>" +
      '<label>Kill fee share (%) <input name="ppKillPct" type="number" min="1" max="100" step="1" data-pp-pct value="' + esc(k.pct || 25) + '"></label></div>' +
      '<p class="ccx-muted" data-pp-preview aria-live="polite"></p></fieldset>';
  }
  function sync(f, writeText) {
    var box = f.querySelector("[data-pp]"); if (!box) return;
    var mode = g(f, "ppKill"), pct = parseInt(g(f, "ppKillPct"), 10), dep = parseInt(g(f, "ppDeposit"), 10) || 0, a = amount(f), cur = g(f, "currency") || "USD";
    var pctEl = f.elements.ppKillPct, dd = f.elements.ppDepositDue, due = parseInt(g(f, "dueDays"), 10);
    pctEl.disabled = mode === "none" || mode === "custom"; dd.disabled = !dep; dd.required = !!dep;
    if (!pctEl.disabled && !(pct >= 1 && pct <= 100)) { pctEl.setCustomValidity("Kill fee share: 1 to 100%."); } else pctEl.setCustomValidity("");
    [].forEach.call(box.querySelectorAll("[data-pp-due]"), function (b) { b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-pp-due")) === due)); });
    if (writeText && mode !== "custom" && (mode === "none" || (pct >= 1 && pct <= 100))) {
      var rest = stripped(f.elements.cancellation.value);
      f.elements.cancellation.value = sentence(mode, pct) + (rest ? " " + rest : "");
    }
    var d = dep ? Math.round(a * dep / 100) : 0, parts = [];
    parts.push(d ? "Deposit " + money(d, cur) + " due " + day(g(f, "ppDepositDue")) + "; the rest, " + money(a - d, cur) + ", is due " + (due >= 0 ? due : "?") + " days after the delivery is approved." :
      "No deposit; the full " + money(a, cur) + " is due " + (due >= 0 ? due : "?") + " days after the delivery is approved.");
    parts.push(mode === "none" ? "No kill fee: a cancellation owes only what both sides agree when closing the deal." :
      mode === "custom" ? "Kill fee: written in your own words below, so no amount is suggested on cancellation." :
      "Kill fee: " + (pct >= 1 && pct <= 100 ? money(Math.round(a * pct / 100), cur) + " (" + pct + "%)" : "?") + (mode === "if_started" ? " if work has started (kick-off complete or a delivery submitted)." : " whenever the deal is cancelled."));
    box.querySelector("[data-pp-preview]").textContent = parts.join(" ") + " Both sides see this in the signed record; CreatorsHire never collects money.";
  }
  function enhance(f) {
    if (f.querySelector("[data-pp]") || !f.elements.cancellation || !f.elements.dueDays) return;
    var lab = f.elements.cancellation.closest("label") || f.elements.cancellation;
    lab.insertAdjacentHTML("beforebegin", block(f));
    var ag = f.getAttribute("data-agreement");
    if (ag) rpc("agreement_kill_fee", { target_agreement: ag }).then(function (k) {
      if (!k || !k.deposit_minor || !k.amount_minor) return;
      var share = Math.round(k.deposit_minor * 100 / k.amount_minor), sel = f.elements.ppDeposit;
      if (DEP.indexOf(share) < 0) { sel.insertAdjacentHTML("beforeend", '<option value="' + share + '">' + share + "% upfront (current terms)</option>"); }
      sel.value = String(share); if (k.deposit_due_date) f.elements.ppDepositDue.value = k.deposit_due_date; sync(f, false);
    }, function () {});
    sync(f, false);
  }
  function feeBox(form) {
    var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); if (!m) return;
    if (form.parentNode.querySelector("[data-pp-fee]")) return;
    form.insertAdjacentHTML("afterend", '<div class="dr-callout pp-fee" data-pp-fee aria-live="polite"><p class="ccx-muted">Reading the signed kill fee…</p></div>');
    var key = m[1] + "/" + m[2], el = form.parentNode.querySelector("[data-pp-fee]");
    var show = function (k) {
      if (!el.isConnected) return;
      if (!k) { el.innerHTML = '<p class="ccx-muted">No signed terms yet.</p>'; return; }
      if (!k.set) { el.innerHTML = '<p data-pp-fee-none>The signed cancellation terms have no kill fee figure. Agree an amount from the wording in the Handshake.</p>'; return; }
      var started = k.work_started ? "Work has started (" + (k.started_by === "kickoff" ? "kick-off is complete" : "a delivery is in") + ")." : "Work has not started yet (no completed kick-off or delivery).";
      el.innerHTML = '<p><b>Signed kill fee:</b> ' + esc(k.sentence) + " " + esc(k.mode === "if_started" ? started : "") + "</p>" +
        '<p data-pp-fee-due>Kill fee due: <b>' + esc(money(k.due_minor, k.currency)) + "</b>; already confirmed received: " + esc(money(k.confirmed_minor, k.currency)) +
        ". Suggested amount still to pay: <b data-pp-suggest=\"" + esc(k.suggested_owed_minor) + '">' + esc(money(k.suggested_owed_minor, k.currency)) + "</b>.</p>" +
        '<div class="dr-row"><button type="button" class="ccx-btn small ghost" data-pp-use>Use this amount</button></div>' +
        '<p class="ccx-muted">A suggestion from the signed terms; both sides still agree the amount. CreatorsHire never moves money.</p>';
    };
    if (fees[key] && Date.now() - fees[key].at < 30000) { show(fees[key].k); return; }
    rpc("deal_kill_fee", { target_brief: m[1], target_creator: m[2] }).then(function (k) { fees[key] = { k: k, at: Date.now() }; show(k); },
      function (e) { if (el.isConnected) el.innerHTML = '<p class="ccx-muted" role="status">Could not read the kill fee: ' + esc(e.message) + "</p>"; });
  }
  function wrap() {
    var api = root.DealData && root.DealData.live; if (wrapped || !api || !api.propose || !api.counter) return;
    wrapped = true;
    ["propose", "counter"].forEach(function (name) {
      var orig = api[name];
      api[name] = function () {
        var args = [].slice.call(arguments), terms = args[2], p = pending; pending = null;
        if (p && terms && typeof terms === "object") {
          if (p.deposit_minor > 0) { terms.deposit_minor = p.deposit_minor; terms.deposit_due_date = p.deposit_due_date; }
          else { delete terms.deposit_minor; delete terms.deposit_due_date; }
        }
        return orig.apply(this, args);
      };
    });
  }
  function scan() {
    if (!client()) return;
    wrap();
    [].forEach.call(document.querySelectorAll('form[data-live-form="propose"], form[data-live-form="counter"]'), enhance);
    [].forEach.call(document.querySelectorAll('form[data-live-form="closure-request"][data-kind="cancelled"]'), feeBox);
  }
  if (typeof document !== "undefined") {
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-pp-due], [data-pp-use]"); if (!b) return;
      if (b.hasAttribute("data-pp-due")) { var f = b.closest("form"); f.elements.dueDays.value = b.getAttribute("data-pp-due"); sync(f, false); return; }
      var form = b.closest("[data-pp-fee]").previousElementSibling, v = Number(b.closest("[data-pp-fee]").querySelector("[data-pp-suggest]").getAttribute("data-pp-suggest"));
      if (form && form.elements.owed) { form.elements.owed.value = (v / 100).toFixed(2); form.elements.owed.focus(); }
    });
    document.addEventListener("change", function (ev) { var f = ev.target.closest && ev.target.closest("form"); if (f && f.querySelector("[data-pp]") && /^(pp|dueDays|amount|currency)/.test(ev.target.name || "")) sync(f, /^ppKill/.test(ev.target.name)); });
    document.addEventListener("input", function (ev) { var f = ev.target.closest && ev.target.closest("form"); if (f && f.querySelector("[data-pp]") && /^(ppKillPct|dueDays|amount)$/.test(ev.target.name || "")) sync(f, ev.target.name === "ppKillPct"); });
    // Runs before deal-live.js reads the form (capture phase): the kill fee sentence is in the wording, the deposit is queued for the wrapped call.
    document.addEventListener("submit", function (ev) {
      var f = ev.target; if (!f.querySelector || !f.querySelector("[data-pp]")) return;
      sync(f, true);
      var dep = parseInt(g(f, "ppDeposit"), 10) || 0;
      pending = { deposit_minor: dep ? Math.round(amount(f) * dep / 100) : 0, deposit_due_date: dep ? g(f, "ppDepositDue") : null };
    }, true);
  }
  function soon() { if (t) return; t = setTimeout(function () { t = 0; scan(); }, 80); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
          var n = list[i].addedNodes[j];
          if (n.nodeType !== 1 || (n.closest && n.closest("[data-pp], [data-pp-fee]"))) continue;
          soon(); return;
        }
      }).observe(document.body, { childList: true, subtree: true });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
  }
  root.CH_PAYMENT_PRESETS = { parse: parse, sentence: sentence, stripped: stripped };
})(typeof window !== "undefined" ? window : this);
