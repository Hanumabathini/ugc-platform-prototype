/* Dispute and escalation records — js/disputes-live.js (HC-08.15)
 *
 * Deal side: mounted by js/deal-live.js into the real deal page (#/deal-room/live/<brief>/<creator>) once the Handshake is
 * signed. Either side records a dispute (payment, delivery, terms, usage, conduct, other) and adds notes; the person who
 * raised it settles it with an outcome or withdraws it; either side can escalate it, which puts it in the platform queue.
 * It never changes the signed terms, the payments or the deal's state, and works on a closed deal.
 * Admin side: DisputesLive.mountAdmin adds a "Disputes" section to the platform console: staff see only the dispute record
 * of escalated disputes (not messages, files or terms) and resolve it with an outcome both sides are told.
 * The database enforces every rule (20261203104000_deal_disputes.sql); this file draws and calls the RPCs. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args, c) {
    c = c || client(); if (!c) return Promise.reject(new Error("Sign in to see disputes."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); }
  function pill(t, tone) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '">' + esc(t) + "</span>"; }
  var KINDS = { payment: "Payment", delivery: "Delivery", terms: "Terms", usage: "Usage rights", conduct: "Conduct", other: "Other" };
  var STATUS = { open: ["Open", "warn"], escalated: ["With platform review", "warn"], resolved: ["Resolved", "completed"], withdrawn: ["Withdrawn", ""] };
  function who(side, o) { return side === o.side ? "you" : side === "creator" ? "the creator" : side === "platform" ? "platform review" : "the brand"; }

  function notesHtml(d, o) {
    if (!d.notes || !d.notes.length) return "";
    return '<ul class="dp-notes">' + d.notes.map(function (n) {
      return '<li data-dp-note><b>' + esc(n.mine ? "You" : n.side === "creator" ? "Creator" : "Brand") + "</b> · " + esc(when(n.at)) + "<br>" + esc(n.body) + "</li>";
    }).join("") + "</ul>";
  }
  function item(d, o) {
    var st = STATUS[d.status] || [d.status, ""], live = d.status === "open" || d.status === "escalated";
    var h = '<li class="dp-item" data-dp-id="' + esc(d.id) + '" data-dp-state="' + esc(d.status) + '"><h3>' + esc(d.title) + "</h3><p>" + pill(KINDS[d.kind] || d.kind) + " " + pill(st[0], st[1]) +
      '<span class="ccx-muted"> raised by ' + esc(who(d.opened_side, o)) + " · " + esc(when(d.opened_at)) + "</span></p>" +
      '<p class="dp-body">' + esc(d.body) + "</p>" + notesHtml(d, o);
    if (d.status === "escalated") h += '<p class="ccx-muted">Escalated ' + esc(when(d.escalated_at)) + ". Platform staff can read this dispute record only, not your messages, files or terms.</p>";
    if (d.status === "resolved") h += '<p data-dp-outcome><b>Outcome (' + esc(who(d.resolved_side, o)) + "):</b> " + esc(d.outcome) + "</p>";
    if (d.status === "withdrawn") h += '<p class="ccx-muted">Withdrawn by ' + esc(who(d.opened_side, o)) + ".</p>";
    if (live && o.canEdit) {
      h += '<form data-dp-note class="dr-fields"><label>Add a note <input name="body" required maxlength="1000"></label><div class="dr-row"><button type="submit" class="ccx-btn small">Add note</button></div></form>';
      h += '<div class="dr-row">';
      if (d.status === "open") h += '<details class="dp-esc"><summary>Escalate to platform review</summary><form data-dp-escalate class="dr-fields"><label>Why are you escalating? <input name="why" required minlength="10" maxlength="1000"></label><div class="dr-row"><button type="submit" class="ccx-btn small">Escalate</button></div></form></details>';
      if (d.mine) h += '<details class="dp-esc"><summary>Settle or withdraw</summary><form data-dp-close class="dr-fields"><label>How was it settled? <input name="outcome" maxlength="1000"></label><div class="dr-row"><button type="submit" class="ccx-btn small" data-dp-as="resolved">Mark resolved</button><button type="submit" class="ccx-btn small ghost" data-dp-as="withdrawn">Withdraw</button></div></form></details>';
      h += "</div>";
    }
    return h + "</li>";
  }

  function draw(el, o, rows) {
    var unresolved = rows.filter(function (d) { return d.status === "open" || d.status === "escalated"; }).length;
    var h = '<header class="dr-sec"><h2 id="dpLive"><span class="ch-ico i-alert" aria-hidden="true"></span>Disputes</h2>' +
      "<p>A written record if something goes wrong. Recording one does not change the signed terms, payments or the deal's state. Either side can add notes or escalate it to platform review; the person who raised it settles or withdraws it.</p></header>";
    h += rows.length ? '<ul class="ccx-list dp-list" data-dp-list>' + rows.map(function (d) { return item(d, o); }).join("") + "</ul>" : '<p class="ccx-muted" data-dp-empty>No disputes on this deal.</p>';
    h += '<p class="dr-err" role="alert" data-dp-err></p>';
    if (!o.canEdit) h += '<p class="ccx-muted">Your role can read disputes; an owner, admin or member of the brand records and answers them.</p>';
    else if (unresolved >= 3) h += '<p class="ccx-muted">A deal can have up to 3 unresolved disputes. Resolve or withdraw one first.</p>';
    else h += '<details class="dp-new"><summary>Record a dispute</summary><form data-dp-add class="dr-fields"><label>About <select name="kind" required>' +
      Object.keys(KINDS).map(function (k) { return '<option value="' + k + '">' + KINDS[k] + "</option>"; }).join("") + "</select></label>" +
      '<label>Title <input name="title" required minlength="3" maxlength="120" placeholder="Payment not received"></label>' +
      '<label>What happened <textarea name="body" required minlength="10" maxlength="2000" rows="3"></textarea></label>' +
      '<div class="dr-row"><button type="submit" class="ccx-btn small">Record dispute</button></div></form></details>';
    el.innerHTML = h;
  }

  function load(el, o) {
    return rpc("list_deal_disputes", { target_brief: o.brief, target_creator: o.creator }).then(function (rows) {
      el.hidden = false; draw(el, o, rows || []); el.setAttribute("data-dp-ready", String((rows || []).length));
    }, function (e) {
      el.hidden = false;
      el.innerHTML = '<p class="dr-err" role="alert">Disputes could not be loaded: ' + esc(errText(e)) + ' <button type="button" class="ccx-btn small ghost" data-dp-retry>Try again</button></p>';
      el.setAttribute("data-dp-ready", "error");
    });
  }

  function mount(el, o) {
    if (!el || !o || !o.brief || !o.creator) return;
    el.setAttribute("aria-labelledby", "dpLive");
    function fail(e) { var t = el.querySelector("[data-dp-err]"); if (t) t.textContent = errText(e); }
    el.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest("[data-dp-retry]")) load(el, o); });
    el.addEventListener("submit", function (ev) {
      var f = ev.target; if (!f.matches) return;
      var li = f.closest("[data-dp-id]"), id = li && li.getAttribute("data-dp-id"), p;
      if (f.matches("[data-dp-add]")) p = rpc("open_deal_dispute", { target_brief: o.brief, target_creator: o.creator, d_kind: f.kind.value, d_title: f.title.value.trim(), d_body: f.body.value.trim() });
      else if (f.matches("[data-dp-note]")) p = rpc("add_deal_dispute_note", { target_dispute: id, n_body: f.body.value.trim() });
      else if (f.matches("[data-dp-escalate]")) p = rpc("escalate_deal_dispute", { target_dispute: id, why: f.why.value.trim() });
      else if (f.matches("[data-dp-close]")) {
        var as = ev.submitter && ev.submitter.getAttribute("data-dp-as") || "resolved";
        if (as === "withdrawn" && !root.confirm("Withdraw this dispute?")) { ev.preventDefault(); return; }
        p = rpc("close_deal_dispute", { target_dispute: id, close_as: as, outcome_note: f.outcome.value.trim() || null });
      } else return;
      ev.preventDefault();
      var btns = f.querySelectorAll("button"); btns.forEach(function (b) { b.disabled = true; });
      p.then(function () { return load(el, o); }, function (e) { btns.forEach(function (b) { b.disabled = false; }); fail(e); });
    });
    load(el, o);
  }

  /* ---------- Platform console ---------- */
  function mountAdmin(wrap, c, role) {
    var anchor = wrap.querySelector("#live-moderation");
    if (!anchor || !c) return Promise.resolve();
    anchor.insertAdjacentHTML("afterend", '<section class="admin-section" id="live-disputes" aria-labelledby="live-disputes-title"><h2 id="live-disputes-title">Disputes</h2>' +
      '<p class="admin-section-intro">Deal disputes that one side escalated for platform review. You see the dispute record only (title, description, notes), never the deal\'s messages, files or terms. Resolving one records an outcome that both sides are told, and is written to the audit log.</p>' +
      '<div class="admin-filters"><label class="admin-field">Show<select id="live-disputes-status"><option value="escalated">Waiting for review</option><option value="resolved">Resolved by platform</option></select></label></div>' +
      '<p class="admin-count" id="live-disputes-msg" role="status"></p><ul class="admin-live-queue" id="live-disputes-list"></ul></section>');
    var nav = wrap.querySelector('.admin-sections a[href="#live-moderation"]');
    if (nav) nav.insertAdjacentHTML("afterend", '<a href="#live-disputes">Disputes</a>');
    var el = wrap.querySelector("#live-disputes"), list = el.querySelector("#live-disputes-list"), msg = el.querySelector("#live-disputes-msg");
    function say(t, bad) { msg.textContent = t; msg.classList.toggle("admin-live-error", !!bad); }
    function row(d) {
      return '<li class="admin-live-item" data-dispute="' + esc(d.id) + '"><p class="admin-live-item-head"><strong>' + esc(d.title) + '</strong> <span class="admin-tag">' + esc(KINDS[d.kind] || d.kind) + "</span> &middot; " +
        esc(d.business_name) + " and " + esc(d.creator_name) + " &middot; " + esc(d.brief_title) + "</p>" +
        '<p class="admin-fineprint">Escalated by the ' + esc(d.escalated_side === "creator" ? "creator" : "brand") + ", " + esc(when(d.escalated_at)) + " &middot; " + esc(d.notes) + (Number(d.notes) === 1 ? " note" : " notes") + "</p>" +
        (d.status === "resolved" ? '<p class="admin-fineprint">Outcome: ' + esc(d.outcome) + "</p>" : '<p class="admin-live-actions"><button type="button" class="admin-btn" data-dispute-open="' + esc(d.id) + '">Read the record</button></p>') +
        '<div data-dispute-detail></div></li>';
    }
    function load() {
      el.removeAttribute("data-disputes-ready");
      return rpc("admin_dispute_queue", { queue_status: el.querySelector("#live-disputes-status").value }, c).then(function (rows) {
        rows = rows || []; list.innerHTML = rows.map(row).join("");
        say(rows.length ? rows.length + (rows.length === 1 ? " dispute." : " disputes.") : "No disputes here.");
        el.setAttribute("data-disputes-ready", String(rows.length));
      }, function (e) { say(errText(e), true); el.setAttribute("data-disputes-ready", "error"); });
    }
    el.addEventListener("change", function (ev) { if (ev.target.id === "live-disputes-status") load(); });
    el.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-dispute-open]"); if (!b) return;
      var li = b.closest("[data-dispute]"), box = li.querySelector("[data-dispute-detail]"), id = b.getAttribute("data-dispute-open");
      b.disabled = true;
      rpc("admin_dispute_detail", { target_dispute: id }, c).then(function (r) {
        b.disabled = false; var d = r && r[0]; if (!d) { say("Dispute not found.", true); return; }
        box.innerHTML = '<p class="dp-body">' + esc(d.body) + "</p>" + '<ul class="dp-notes">' + (d.notes || []).map(function (n) {
          return "<li><b>" + esc(n.side === "creator" ? "Creator" : "Brand") + "</b> · " + esc(when(n.at)) + "<br>" + esc(n.body) + "</li>"; }).join("") + "</ul>" +
          '<form data-dispute-resolve="' + esc(id) + '" class="admin-filters"><label class="admin-field admin-field-grow">Outcome (both sides are told)<input name="outcome" required minlength="3" maxlength="1000" autocomplete="off"></label><button type="submit" class="admin-btn">Resolve</button></form>';
      }, function (e) { b.disabled = false; say(errText(e), true); });
    });
    el.addEventListener("submit", function (ev) {
      var f = ev.target; var id = f.getAttribute && f.getAttribute("data-dispute-resolve"); if (!id) return;
      ev.preventDefault(); f.querySelector("button").disabled = true;
      rpc("admin_resolve_dispute", { target_dispute: id, outcome_note: f.outcome.value.trim() }, c)
        .then(function () { return load(); }).then(function () { say("Resolved. Both sides were told. " + msg.textContent); })
        .catch(function (e) { f.querySelector("button").disabled = false; say(errText(e), true); });
    });
    return load();
  }
  root.DisputesLive = { mount: mount, mountAdmin: mountAdmin };
})(window);
