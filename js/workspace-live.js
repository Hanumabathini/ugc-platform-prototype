/* Workspaces: authorized workspace switching — js/workspace-live.js (HC-03.06)
 *
 * Mounted by js/app.js into Settings for signed-in real business accounts (nothing in the demo).
 * Lists the brand workspaces this account belongs to, its role in each and which one is active,
 * and switches the active one. The choice is kept on the server (switch_workspace), so it follows
 * the account to other devices, and the server refuses a workspace this account is not a member
 * of. Switching never changes what a role may do: every action still checks the role for that
 * workspace (20261203091000_workspace_switching.sql). */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function L() { return root.DealData && root.DealData.live; }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  var ROLE = { owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer" };
  var CAN = { owner: "signs Handshakes and manages the team", admin: "signs Handshakes and manages the team", member: "prepares briefs and offers", viewer: "can see, cannot change" };

  function draw(el, list, msg, bad) {
    var h = '<div class="section-head"><h2 id="setWorkspace"><span class="ch-ico i-switch" aria-hidden="true"></span>Workspaces</h2>' +
      '<p>The brand you act for. Briefs, deals and the team belong to the active workspace.</p></div><div class="card">' +
      '<div class="ch-sec-art"><img src="img/illus/workspaces.svg" width="96" height="64" loading="lazy" decoding="async" alt=""><div>' +
      '<p style="margin:0">Switching changes which brand the Deal Room, Creators and Team pages show. It does not change your role: what you can do in each workspace is set by its owner.</p></div></div>';
    if (!list.length) {
      h += '<p class="small muted" data-ws-none style="margin:12px 0 0">No workspace yet. <a href="#/deal-room/live">Create your brand workspace</a> in the Deal Room.</p>';
    } else {
      h += '<ul class="list ws-list" data-ws-list="' + list.length + '">' + list.map(function (o) {
        return '<li data-ws-item="' + esc(o.id) + '"' + (o.active ? ' data-ws-active aria-current="true"' : "") + '>' +
          '<span style="flex:1"><b>' + esc(o.name) + '</b><br><span class="small muted">' + esc(ROLE[o.role] || o.role) + " · " + esc(CAN[o.role] || "") + "</span></span>" +
          (o.active ? '<span class="pill" data-ws-badge><span class="ch-ico i-check" aria-hidden="true"></span>Active</span>'
            : '<button class="btn ghost" type="button" data-ws-to="' + esc(o.id) + '">Switch to ' + esc(o.name) + "</button>") + "</li>";
      }).join("") + "</ul>";
    }
    h += '<p class="small" role="status" data-ws-msg' + (bad ? ' style="color:#a1261b"' : "") + ">" + esc(msg || "") + "</p></div>";
    el.innerHTML = h;
    el.hidden = false;
    el.setAttribute("data-workspace-ready", "1");
  }

  function changed() {
    try { root.dispatchEvent(new CustomEvent("ch:workspace-changed")); } catch (e) {}
  }

  function mount(el) {
    var A = root.CH_AUTH, api = L();
    if (!el || !A || A.demo || !A.client || !(A.user && A.user.id) || !api || !api.me) return; // real accounts only
    api.me().then(function (m) {
      if (!m || m.side !== "business") return; // creators have no workspaces
      return api.orgs().then(function (list) { draw(el, list || []); });
    }).catch(function () {});
    el.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-ws-to]"); if (!b || !el.contains(b)) return;
      var name = b.closest("li").querySelector("b").textContent;
      [].forEach.call(el.querySelectorAll("[data-ws-to]"), function (x) { x.disabled = true; });
      api.switchWorkspace(b.getAttribute("data-ws-to")).then(function (list) {
        draw(el, list || [], "Now working in " + name + ".");
        changed();
        var a = el.querySelector("[data-ws-active]"); if (a) { a.setAttribute("tabindex", "-1"); a.focus(); }
      }, function (e) {
        return api.orgs().then(function (list) { draw(el, list || [], errText(e), true); }, function () { draw(el, [], errText(e), true); });
      });
    });
  }

  root.CH_WORKSPACE = { mount: mount, changed: changed };
})(window);
