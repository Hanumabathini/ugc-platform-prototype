/* Support access on the shared database — js/support-live.js (HC-15.07)
 *
 * Mounted by js/app.js into Settings for signed-in real accounts (nothing in the signed-out demo).
 * The account holder can let CreatorsHire support see a read-only summary of the account for 1-72
 * hours, see every grant (including any an admin opened with a justification) and how often support
 * looked, and end their own grant early. The database enforces every rule and audits every grant,
 * view and revocation (20261203079000_support_access.sql). */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }

  function draw(el, list, msg, bad) {
    var active = list.filter(function (g) { return g.active; });
    var h = '<div class="section-head"><h2 id="setSupport">Support access</h2><p>Let CreatorsHire support see a read-only summary of your account while they help you.</p></div><div class="card">' +
      '<p class="small" style="margin:0 0 12px">Support sees your name, email, account status, organizations and activity counts. They cannot read your messages, files or payment details, and cannot change anything. Every look is logged and shown here.</p>' +
      (active.length ? active.map(function (g) {
        return '<div class="support-grant" data-sup-active="' + esc(g.id) + '"><p style="margin:0"><b>' + (g.source === "user" ? "Support can see your account" : "CreatorsHire support opened read-only access") + '</b> until ' + esc(when(g.expires_at)) + '.</p>' +
          '<p class="small muted" style="margin:4px 0">Reason: ' + esc(g.reason) + ' &middot; viewed ' + esc(g.views) + (g.views === 1 ? " time" : " times") + (g.last_viewed_at ? ", last " + esc(when(g.last_viewed_at)) : "") + '</p>' +
          (g.source === "user" ? '<button class="btn small ghost" type="button" data-sup-end="' + esc(g.id) + '">End access now</button>' : '<p class="small muted" style="margin:0">Opened by a CreatorsHire admin with the reason above. It ends on its own at the time shown.</p>') + '</div>';
      }).join("") : '<p class="small muted" data-sup-none style="margin:0 0 12px">Support cannot see your account right now.</p>') +
      '<form data-sup-form style="display:flex;flex-direction:column;gap:8px;margin-top:12px">' +
      '<label for="supReason" style="font-weight:600">What do you need help with?</label><textarea id="supReason" name="reason" rows="2" maxlength="500" required></textarea>' +
      '<label for="supHours" style="font-weight:600">For how long?</label><select id="supHours" name="hours"><option value="1">1 hour</option><option value="4" selected>4 hours</option><option value="24">24 hours</option><option value="72">3 days</option></select>' +
      '<div><button class="btn" type="submit">' + (active.some(function (g) { return g.source === "user"; }) ? "Replace with a new grant" : "Grant read-only access") + '</button></div></form>' +
      '<p class="small" role="status" data-sup-msg' + (bad ? ' style="color:#a1261b"' : "") + '>' + esc(msg || "") + '</p>' +
      (list.length ? '<details style="margin-top:8px"><summary>History</summary><ul class="list" data-sup-history>' + list.map(function (g) {
        return '<li><span style="flex:1">' + esc(g.opened_by_name) + ': ' + esc(g.reason) + '<br><span class="small muted">' + esc(when(g.created_at)) + ' &ndash; ' +
          (g.active ? "active until " + esc(when(g.expires_at)) : g.revoked_at ? "ended " + esc(when(g.revoked_at)) : "expired " + esc(when(g.expires_at))) + ' &middot; ' + esc(g.views) + ' views</span></span></li>';
      }).join("") + "</ul></details>" : "") + "</div>";
    el.innerHTML = h;
    el.hidden = false;
    el.setAttribute("data-support-ready", "1");
  }

  function load(el, msg, bad) {
    el.removeAttribute("data-support-ready");
    return rpc("my_support_access").then(function (list) { draw(el, Array.isArray(list) ? list : [], msg, bad); }, function (e) {
      el.hidden = false; el.innerHTML = '<div class="section-head"><h2 id="setSupport">Support access</h2></div><div class="card"><p class="small" role="alert">' + esc(errText(e)) + "</p></div>";
      el.setAttribute("data-support-ready", "error");
    });
  }

  function mount(el) {
    var A = root.CH_AUTH;
    if (!el || !A || A.demo || !A.client || !(A.user && A.user.id)) return; // real accounts only; nothing in the demo
    el.addEventListener("submit", function (ev) {
      var f = ev.target.closest("[data-sup-form]"); if (!f) return;
      ev.preventDefault();
      var reason = f.reason.value.trim();
      if (reason.length < 10) { var m = el.querySelector("[data-sup-msg]"); if (m) m.textContent = "Tell support what you need help with (at least 10 characters)."; f.reason.focus(); return; }
      f.querySelector("button").disabled = true;
      rpc("grant_support_access", { access_hours: Number(f.hours.value), access_reason: reason })
        .then(function () { return load(el, "Support can now see a read-only summary of your account until the time shown."); },
              function (e) { return load(el, errText(e), true); });
    });
    el.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-sup-end]"); if (!b) return;
      b.disabled = true;
      rpc("revoke_support_access", { grant_id: b.getAttribute("data-sup-end") })
        .then(function () { return load(el, "Support access ended."); }, function (e) { return load(el, errText(e), true); });
    });
    return load(el);
  }

  root.CH_SUPPORT = { mount: mount };
})(window);
