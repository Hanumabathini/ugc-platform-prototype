/* Invoices on the deal page and polite late-payment reminders (platform upgrade 8, 20261203124000_invoice_reminders.sql).
 * Already in place: invoices issued from the signed payment items (issue_invoice), the printable / PDF invoice page
 * (#/deal-room/invoices/<id>) and the automatic payment-due notices (7 and 1 days before, on the day, once overdue).
 * This adds:
 *   Deal page, Payments: under each payment item, its invoice (number, Print or PDF) or, for the creator, "Issue invoice";
 *     and the reminder panel for that invoice.
 *   Invoice page: the same reminder panel under the document (not printed).
 *   Reminder panel: what is still open on the payment record (confirmed receipts only), the due date and days overdue,
 *     every reminder sent so far (both sides see them), and for the creator "Send a polite reminder" with a preview of the
 *     courteous message the brand team gets and an optional note. The server allows one from 3 days before the due date,
 *     at most every 3 days and 5 per invoice, and never once paid in full.
 * Nothing here moves money or changes a payment state. Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.invoice_reminders === false) return;
  var S = { inv: {}, busy: {}, status: {}, open: {} };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function me() { var A = root.CH_AUTH; return A && A.user ? A.user.id : null; }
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
  function day(d) { if (!d) return ""; var x = new Date(String(d).length === 10 ? d + "T12:00:00Z" : d); return x.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function when(t) { return t ? new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""; }
  function href(id) { return "#/deal-room/invoices/" + encodeURIComponent(id); }
  function dealIds() { var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m ? [decodeURIComponent(m[1]), decodeURIComponent(m[2])] : null; }
  function docId() { var m = /^#\/deal-room\/invoices\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m ? decodeURIComponent(m[1]) : null; }

  var WHY = {
    paid: "Paid in full on the payment record. No reminder needed.",
    superseded: "This invoice was replaced by amended terms, so it is no longer payable.",
    not_due: "Reminders open 3 days before the due date. Automatic notices also go out 7 days and 1 day before, on the day and once overdue.",
    limit: "You have sent 5 reminders for this invoice, the most allowed. Talk it through in the deal chat, or open a dispute.",
    recent: "You sent a reminder in the last 3 days."
  };
  function dueText(s) {
    var late = Number(s.days_overdue || 0);
    if (late > 0) return "due " + day(s.due_date) + " (" + late + " day" + (late === 1 ? "" : "s") + " ago)";
    return "due " + day(s.due_date);
  }
  function preview(s, note) {
    return "A friendly reminder: invoice " + s.number + " has " + money(s.outstanding_minor, s.currency) + " still open, " + dueText(s) +
      ". If it is already on its way, thank you, and please record it in the deal room so it can be confirmed." + (note ? " Note: " + note : "");
  }
  function panel(s) {
    var open = Number(s.outstanding_minor || 0), late = Number(s.days_overdue || 0), id = s.invoice_id;
    var h = '<div class="ir-panel" data-ir-panel="' + esc(id) + '"><p class="ir-sum" data-ir-summary><b>' + esc(open > 0 ? money(open, s.currency) + " still open" : "Nothing open") + "</b> of " + esc(money(s.amount_minor, s.currency)) +
      " · " + esc(dueText(s)) + (late > 0 && open > 0 ? ' <span class="ccx-pill warn" data-ir-late>Overdue</span>' : "") +
      ' <span class="ccx-muted small">From the payment record: only payments the creator confirmed count.</span></p>';
    if (s.is_creator) {
      if (s.can_send) {
        h += S.open[id] ? '<form class="ir-form" data-ir-form="' + esc(id) + '"><p class="small">The brand team (owners, admins and members) gets this in their notifications:</p>' +
            '<blockquote class="ir-preview" data-ir-preview>' + esc(preview(s, "")) + "</blockquote>" +
            '<label class="ir-note"><span>Add a note (optional)</span><textarea name="note" rows="2" maxlength="500" placeholder="For example: happy to resend the bank details."></textarea></label>' +
            '<div class="dr-row"><button type="submit" class="ccx-btn small primary">Send reminder</button> <button type="button" class="ccx-btn small ghost" data-ir-cancel="' + esc(id) + '">Cancel</button></div>' +
            '<p class="dr-err" role="alert" data-ir-error></p></form>'
          : '<p class="dr-row"><button type="button" class="ccx-btn small" data-ir-start="' + esc(id) + '">Send a polite reminder</button> <span class="ccx-muted small">' + esc((s.max_count - s.sent_count) + " of " + s.max_count + " left for this invoice") + "</span></p>";
      } else {
        h += '<p class="ccx-muted small" data-ir-blocked="' + esc(s.blocked_reason || "") + '">' + esc(WHY[s.blocked_reason] || "A reminder cannot be sent now.") +
          (s.blocked_reason === "recent" && s.next_allowed_at ? " The next one can go after " + esc(when(s.next_allowed_at)) + "." : "") + "</p>";
      }
    } else if (open > 0 && s.blocked_reason !== "superseded") {
      h += '<p class="ccx-muted small" data-ir-brand>When this is paid, report it on the payment item above so the creator can confirm it. The creator can send a polite reminder from 3 days before the due date.</p>';
    }
    var list = s.reminders || [];
    if (list.length) h += '<details class="ir-list" data-ir-list' + (s.is_creator ? "" : " open") + '><summary>' + esc(list.length + " reminder" + (list.length === 1 ? "" : "s") + " sent") + "</summary><ul>" +
      list.map(function (r) { return "<li><b>" + esc(when(r.created_at)) + "</b> · " + esc(money(r.outstanding_minor, s.currency)) + " open" + (r.days_overdue > 0 ? ", " + esc(r.days_overdue) + " days overdue" : "") + (r.note ? '<div class="ccx-muted">“' + esc(r.note) + "”</div>" : "") + "</li>"; }).join("") + "</ul></details>";
    return h + '<p class="ir-ok" role="status" data-ir-ok></p></div>';
  }
  function load(id, box, msg) {
    return rpc("invoice_reminder_status", { target_invoice: id }).then(function (s) {
      S.status[id] = s;
      var slot = box.querySelector("[data-ir-slot]") || box;
      slot.innerHTML = s ? panel(s) : "";
      if (msg) { var ok = slot.querySelector("[data-ir-ok]"); if (ok) ok.textContent = msg; }
    }, function (e) { var slot = box.querySelector("[data-ir-slot]") || box; slot.innerHTML = '<p class="ccx-muted small" data-ir-unavailable>Reminders are not available right now (' + esc(errText(e)) + ").</p>"; });
  }

  function mountDeal() {
    var ids = dealIds(); if (!ids) return;
    var lis = Array.prototype.slice.call(document.querySelectorAll('[data-live-ready="deal"] li[data-obligation-row]')).filter(function (li) { return !li.querySelector(":scope > [data-inv-box]"); });
    if (!lis.length) return;
    var key = lis.map(function (li) { return li.getAttribute("data-obligation-row"); }).join(",");
    if (S.busy[key]) return; S.busy[key] = 1;
    var A = root.CH_AUTH || {}, creator = A.role ? A.role === "creator" : ids[1] === me(); // the server still refuses anyone but the creator
    client().from("invoices").select("id,number,obligation_id,amount_minor,currency,due_date").in("obligation_id", key.split(",")).then(function (r) {
      delete S.busy[key];
      if (r.error) return;
      lis.forEach(function (li) {
        if (li.querySelector(":scope > [data-inv-box]")) return;
        var ob = li.getAttribute("data-obligation-row");
        var inv = (r.data || []).filter(function (x) { return x.obligation_id === ob; })[0];
        var h = '<div class="ir-box" data-inv-box="' + esc(ob) + '">';
        if (inv) h += '<p class="ir-inv">Invoice <a href="' + esc(href(inv.id)) + '" data-ir-invoice><b>' + esc(inv.number) + '</b></a> · <a href="' + esc(href(inv.id)) + '" data-ir-print>Print or PDF</a></p><div data-ir-slot><p class="ccx-muted small">Loading reminders…</p></div>';
        else if (creator) h += '<p class="ir-inv"><span class="ccx-muted">No invoice yet.</span> <button type="button" class="ccx-btn small" data-ir-issue="' + esc(ob) + '">Issue invoice</button> <span class="ccx-muted small">Numbered by the server from the signed terms. An invoice is a request, not a payment.</span></p><p class="dr-err" role="alert" data-ir-error></p>';
        else h += '<p class="ir-inv ccx-muted small" data-ir-none>No invoice issued yet. The creator issues it from the signed terms.</p>';
        li.insertAdjacentHTML("beforeend", h + "</div>");
        if (inv) load(inv.id, li.querySelector("[data-inv-box]"));
      });
    }, function () { delete S.busy[key]; });
  }
  function mountDoc() {
    var id = docId(); if (!id) return;
    var art = document.querySelector("[data-real-invoice-doc]");
    if (!art || (art.nextElementSibling && art.nextElementSibling.hasAttribute("data-ir-doc"))) return;
    art.insertAdjacentHTML("afterend", '<section class="dr-card ir-doc no-print" data-ir-doc><h2>Payment reminders</h2><div data-ir-slot><p class="ccx-muted small">Loading…</p></div></section>');
    load(id, art.nextElementSibling);
  }
  function mount() { if (!client()) return; try { mountDeal(); mountDoc(); } catch (e) { /* never break the page */ } }
  var t = 0;
  function soon() { if (t) return; t = setTimeout(function () { t = 0; mount(); }, 60); }

  function boxOf(el) { return el.closest("[data-inv-box], [data-ir-doc]"); }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-ir-start], [data-ir-cancel], [data-ir-issue]");
    if (!b) return;
    if (b.hasAttribute("data-ir-issue")) {
      b.disabled = true;
      var box = boxOf(b);
      rpc("issue_invoice", { target_obligation: b.getAttribute("data-ir-issue"), instructions: "" }).then(function () {
        if (box) box.parentNode.removeChild(box); mount();
      }, function (e) { b.disabled = false; var er = box && box.querySelector("[data-ir-error]"); if (er) er.textContent = errText(e); });
      return;
    }
    var id = b.getAttribute("data-ir-start") || b.getAttribute("data-ir-cancel");
    S.open[id] = b.hasAttribute("data-ir-start");
    var slot = boxOf(b).querySelector("[data-ir-slot]");
    slot.innerHTML = panel(S.status[id]);
    var ta = slot.querySelector("textarea"); if (ta) ta.focus();
  });
  document.addEventListener("input", function (ev) {
    var f = ev.target.closest && ev.target.closest("[data-ir-form]"); if (!f) return;
    var pv = f.querySelector("[data-ir-preview]"), s = S.status[f.getAttribute("data-ir-form")];
    if (pv && s) pv.textContent = preview(s, String(f.elements.note.value || "").trim());
  });
  document.addEventListener("submit", function (ev) {
    var f = ev.target.closest && ev.target.closest("[data-ir-form]"); if (!f) return;
    ev.preventDefault();
    var id = f.getAttribute("data-ir-form"), note = String(f.elements.note.value || "").trim(), er = f.querySelector("[data-ir-error]"), btn = f.querySelector('[type="submit"]');
    if (note.length > 500) { er.textContent = "Keep the note to 500 characters or fewer."; return; }
    btn.disabled = true; er.textContent = "";
    rpc("send_invoice_reminder", { target_invoice: id, note: note }).then(function () {
      S.open[id] = false; load(id, boxOf(f), "Reminder sent to the brand team. It is kept with this invoice.");
    }, function (e) { btn.disabled = false; er.textContent = errText(e); });
  });
  root.addEventListener("hashchange", soon);
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  soon();
})(window);
