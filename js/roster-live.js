/* Private creator roster and rehiring — js/roster-live.js (HC-05.12)
 *
 * Mounted by js/creators-live.js on the brand's Find Creators page. The roster is the creators your organization has worked with
 * (approved work) plus creators you added by hand, with a private note and a "preferred" star. It belongs to the organization:
 * every member reads it, owners, admins and members change it, viewers read only. Creators never see it. "Hire again" starts
 * from the creator's most recent approved brief (rehire_creator) with a new deadline and opens the new deal.
 * The database enforces every rule (20261203105000_private_roster.sql); this file draws org_roster() and calls
 * set_roster_entry / clear_roster_entry / rehire_creator. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see your roster."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function iso(offset) { var d = new Date(); d.setDate(d.getDate() + offset); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }

  function item(r, canEdit) {
    var h = '<li class="ro-item" data-ro-id="' + esc(r.creator_id) + '" data-ro-pref="' + (r.preferred ? "1" : "0") + '"><div class="ro-head">' +
      '<h3><a href="#/in/' + esc(r.creator_id) + '">' + esc(r.name) + "</a>" + (r.preferred ? ' <span class="ro-star" data-ro-preferred><span class="ch-ico i-star" aria-hidden="true"></span> Preferred</span>' : "") + "</h3></div>" +
      (r.headline ? "<p>" + esc(r.headline) + "</p>" : "") +
      '<p class="small muted">' + (r.deals ? esc(r.deals) + (r.deals === 1 ? " approved collaboration" : " approved collaborations") + " · last: " + esc(r.last_title) + ", " + esc(day(r.last_approved_at)) : "Added by hand, no work together yet") + "</p>" +
      (r.note ? '<p class="ro-note" data-ro-note>' + esc(r.note) + "</p>" : "");
    if (!canEdit) return h + "</li>";
    h += '<form class="cl-row ro-edit" data-ro-save><label>Private note <input name="note" maxlength="500" value="' + esc(r.note) + '" placeholder="Only your team sees this"></label>' +
      '<label class="cl-check"><input type="checkbox" name="preferred"' + (r.preferred ? " checked" : "") + "> Preferred</label>" +
      '<button class="btn small" type="submit">Save</button><button class="btn small" type="button" data-ro-act="clear">' + (r.added_by_hand ? "Remove from roster" : "Clear note and star") + "</button></form>";
    if (r.last_brief) h += '<form class="cl-row ro-hire" data-ro-hire="' + esc(r.last_brief) + '"><label>New deadline <input name="deadline" type="date" required min="' + iso(1) + '" value="' + iso(30) + '"></label>' +
      '<button class="btn small primary" type="submit">Hire again</button><span class="small muted">Same scope as ' + esc(r.last_title) + ", new terms to sign.</span></form>";
    return h + "</li>";
  }

  function draw(el, o, rows) {
    var h = '<div class="section-head"><h2 id="roLive"><span class="ch-ico i-network" aria-hidden="true"></span>Your roster</h2>' +
      "<p>Creators you have worked with, plus the ones you add. Notes and stars are private to your team: creators never see them.</p></div>";
    h += rows.length ? '<ul class="ro-list" data-ro-list>' + rows.map(function (r) { return item(r, o.canEdit); }).join("") + "</ul>"
      : '<p class="small muted" data-ro-empty>Nobody yet. Creators appear here after you approve their work, or use “Add to roster” on a creator below.</p>';
    h += '<p class="cl-msg small" role="status" data-ro-msg></p>';
    if (!o.canEdit) h += '<p class="small muted" data-ro-readonly>You are a viewer on this brand, so the roster is read-only.</p>';
    el.innerHTML = '<section class="section cl-lists ro-roster" aria-labelledby="roLive">' + h + "</section>";
  }

  function mount(el, o) {
    if (!el || !o || !o.org) return Promise.resolve();
    var rows = [];
    function say(t) { var m = el.querySelector("[data-ro-msg]"); if (m) m.textContent = t || ""; }
    function load(msg) {
      return rpc("org_roster", { target_org: o.org }).then(function (r) {
        rows = Array.isArray(r) ? r : []; var canEdit = rows.length ? !!rows[0].can_edit : o.canEdit !== false;
        draw(el, { canEdit: canEdit }, rows); el.setAttribute("data-ro-ready", String(rows.length));
        if (msg) say(msg);
        if (o.onChange) o.onChange(rows.map(function (x) { return x.creator_id; }), canEdit);
      }, function (e) {
        el.innerHTML = '<p class="small" role="alert" data-ro-ready="error">Your roster could not be loaded: ' + esc(errText(e)) + ' <button class="linkbtn" type="button" data-ro-act="retry">Try again</button></p>';
        el.setAttribute("data-ro-ready", "error");
      });
    }
    if (!el.getAttribute("data-ro-bound")) {
      el.setAttribute("data-ro-bound", "1");
      el.addEventListener("click", function (ev) {
        var b = ev.target.closest && ev.target.closest("[data-ro-act]"); if (!b) return;
        var k = b.getAttribute("data-ro-act"), li = b.closest("[data-ro-id]");
        if (k === "retry") { load(); return; }
        if (k === "clear" && li) {
          b.disabled = true;
          rpc("clear_roster_entry", { target_org: o.org, target_creator: li.getAttribute("data-ro-id") }).then(function () { return load("Updated."); }, function (e) { b.disabled = false; say(errText(e)); });
        }
      });
      el.addEventListener("submit", function (ev) {
        var f = ev.target; if (!f.matches) return; var li = f.closest("[data-ro-id]"), btn = f.querySelector('button[type="submit"]'), p;
        if (f.matches("[data-ro-save]")) p = rpc("set_roster_entry", { target_org: o.org, target_creator: li.getAttribute("data-ro-id"), entry_note: f.note.value.trim(), is_preferred: !!f.preferred.checked }).then(function () { return load("Saved."); });
        else if (f.matches("[data-ro-hire]")) p = rpc("rehire_creator", { source_brief: f.getAttribute("data-ro-hire"), target_creator: li.getAttribute("data-ro-id"), new_deadline: f.deadline.value })
          .then(function (id) { root.location.hash = "#/deal-room/live/" + id + "/" + li.getAttribute("data-ro-id"); });
        else return;
        ev.preventDefault(); if (btn) btn.disabled = true;
        p.catch(function (e) { if (btn) btn.disabled = false; say(errText(e)); });
      });
    }
    var api = {
      add: function (creator) { return rpc("set_roster_entry", { target_org: o.org, target_creator: creator, entry_note: "", is_preferred: false }).then(function () { return load("Added to your roster."); }); },
      reload: load
    };
    return load().then(function () { return api; });
  }
  root.RosterLive = { mount: mount };
})(window);
