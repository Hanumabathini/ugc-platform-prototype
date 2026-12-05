/* Working milestones on a signed deal — js/milestones-live.js (HC-02.08 / HC-08.07)
 *
 * Mounted by js/deal-live.js into the real deal page (#/deal-room/live/<brief>/<creator>).
 * The dates in the signed terms stay derived from the signed version and cannot be edited here. These are the steps the
 * two sides agree between themselves inside the signed deal ("script draft", "product shipped"): either side adds one
 * (up to 20), the person who added it edits or removes it while it is open, either side marks it done or reopens it,
 * and the other side is notified. The database enforces every rule (20261203103000_deal_milestones.sql); this file only
 * draws list_deal_milestones() and calls add / update / set_done / delete. Nothing here runs in the signed-out demo. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see milestones."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function day(iso) { var d = new Date(String(iso).slice(0, 10) + "T12:00:00"); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function pill(t, tone) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '">' + esc(t) + "</span>"; }
  function iso(offset) { var d = new Date(); d.setDate(d.getDate() + offset); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }

  function item(r, o) {
    var open = !r.done, canAct = o.canEdit && !o.closed;
    return '<li class="ms-item' + (r.done ? " ms-done" : "") + '" data-ms-id="' + esc(r.id) + '" data-ms-state="' + (r.done ? "done" : r.overdue ? "overdue" : "open") + '">' +
      "<b>" + esc(day(r.due_date)) + "</b> · " + esc(r.title) + " " + (r.done ? pill("Done", "completed") : r.overdue ? pill("Overdue", "warn") : pill("Upcoming")) +
      '<span class="ccx-muted"> added by ' + esc(r.mine ? "you" : r.created_side === "creator" ? "the creator" : "the brand") + (r.done ? ", finished by " + esc(r.done_side === o.side ? "you" : r.done_side === "creator" ? "the creator" : "the brand") : "") + "</span>" +
      (r.note ? '<br><span class="ms-note">' + esc(r.note) + "</span>" : "") +
      (canAct ? '<div class="dr-row ms-actions"><button type="button" class="ccx-btn small ' + (open ? "" : "ghost") + '" data-ms-act="' + (open ? "done" : "reopen") + '">' + (open ? "Mark done" : "Reopen") + "</button>" +
        (r.mine && open ? '<details class="ms-edit"><summary>Edit</summary><form data-ms-edit class="dr-fields"><label>Name <input name="title" required minlength="3" maxlength="120" value="' + esc(r.title) + '"></label>' +
          '<label>Due <input name="due" type="date" required value="' + esc(String(r.due_date).slice(0, 10)) + '"></label><label>Note (optional) <input name="note" maxlength="500" value="' + esc(r.note) + '"></label>' +
          '<div class="dr-row"><button type="submit" class="ccx-btn small">Save</button><button type="button" class="ccx-btn small ghost" data-ms-act="remove">Remove</button></div></form></details>' : "") + "</div>" : "") +
      "</li>";
  }

  function draw(el, o, rows) {
    var h = '<header class="dr-sec"><h2 id="msLive"><span class="ch-ico i-calendar" aria-hidden="true"></span>Working milestones</h2>' +
      "<p>Steps the two sides agree inside this signed deal. They do not change the signed terms, payments or deadlines.</p></header>";
    h += rows.length ? '<ul class="ccx-list" data-ms-list>' + rows.map(function (r) { return item(r, o); }).join("") + "</ul>" : '<p class="ccx-muted" data-ms-empty>No working milestones yet.</p>';
    h += '<p class="dr-err" role="alert" data-ms-err></p>';
    if (o.closed) h += '<p class="ccx-muted">This deal is closed, so milestones are read-only.</p>';
    else if (!o.canEdit) h += '<p class="ccx-muted">Your role can view milestones; an owner, admin or member of the brand adds and finishes them.</p>';
    else if (rows.length >= 20) h += '<p class="ccx-muted">A deal can have up to 20 working milestones.</p>';
    else h += '<form data-ms-add class="dr-fields"><label>Milestone <input name="title" required minlength="3" maxlength="120" placeholder="Script draft shared"></label>' +
      '<label>Due <input name="due" type="date" required min="' + iso(0) + '" value="' + iso(7) + '"></label><label>Note (optional) <input name="note" maxlength="500"></label>' +
      '<div class="dr-row"><button type="submit" class="ccx-btn small">Add milestone</button></div></form>';
    el.innerHTML = h;
  }

  function load(el, o) {
    return rpc("list_deal_milestones", { target_brief: o.brief, target_creator: o.creator }).then(function (rows) {
      el.hidden = false; draw(el, o, rows || []); el.setAttribute("data-ms-ready", String((rows || []).length));
    }, function (e) {
      el.hidden = false;
      el.innerHTML = '<p class="dr-err" role="alert" data-ms-ready="error">Milestones could not be loaded: ' + esc(errText(e)) + ' <button type="button" class="ccx-btn small ghost" data-ms-act="retry">Try again</button></p>';
      el.setAttribute("data-ms-ready", "error");
    });
  }

  function mount(el, o) {
    if (!el || !o || !o.brief || !o.creator) return;
    el.setAttribute("aria-labelledby", "msLive");
    function fail(e) { var t = el.querySelector("[data-ms-err]"); if (t) t.textContent = errText(e); }
    el.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-ms-act]"); if (!b || !el.contains(b)) return;
      var k = b.getAttribute("data-ms-act"), li = b.closest("[data-ms-id]"), id = li && li.getAttribute("data-ms-id");
      if (k === "retry") { load(el, o); return; }
      if (k === "remove" && !root.confirm("Remove this milestone?")) return;
      b.disabled = true;
      var p = k === "remove" ? rpc("delete_deal_milestone", { target_milestone: id }) : rpc("set_deal_milestone_done", { target_milestone: id, is_done: k === "done" });
      p.then(function () { return load(el, o); }, function (e) { b.disabled = false; fail(e); });
    });
    el.addEventListener("submit", function (ev) {
      var f = ev.target; if (!f.matches || !(f.matches("[data-ms-add]") || f.matches("[data-ms-edit]"))) return;
      ev.preventDefault();
      var btn = f.querySelector('button[type="submit"]'), v = { title: f.title.value.trim(), due: f.due.value, note: f.note.value.trim() };
      if (btn) btn.disabled = true;
      var li = f.closest("[data-ms-id]");
      var p = li ? rpc("update_deal_milestone", { target_milestone: li.getAttribute("data-ms-id"), m_title: v.title, m_due: v.due, m_note: v.note })
        : rpc("add_deal_milestone", { target_brief: o.brief, target_creator: o.creator, m_title: v.title, m_due: v.due, m_note: v.note });
      p.then(function () { return load(el, o); }, function (e) { if (btn) btn.disabled = false; fail(e); });
    });
    load(el, o);
  }
  root.MilestonesLive = { mount: mount };
})(window);
