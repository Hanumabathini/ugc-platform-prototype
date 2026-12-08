/* Your data: export and account deletion on the shared database — js/account-data-live.js (HC-03.12)
 *
 * Mounted by js/app.js into Settings for signed-in real accounts (nothing in the signed-out demo).
 * - Download my data: export_my_data() saved as a JSON file in the browser. Nothing is emailed or
 *   stored elsewhere.
 * - Delete account: the server lists what still blocks it (account_deletion_blockers()). The person
 *   types DELETE; delete_my_account() anonymises and closes the account in one step. Then this page
 *   purges their post and portfolio files with the existing media functions and signs out.
 * The database enforces every rule (20261203090000_account_data_export_deletion.sql). */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function me() { return root.CH_AUTH && root.CH_AUTH.user && root.CH_AUTH.user.id; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  function draw(el, blockers, msg, bad) {
    var h = '<div class="section-head"><h2 id="setData"><span class="ch-ico i-download" aria-hidden="true"></span>Your data</h2><p>Download everything CreatorsHire holds about you, or delete your account.</p></div><div class="card">' +
      '<div class="ch-sec-art"><img src="img/illus/account-data.svg" width="96" height="64" loading="lazy" decoding="async" alt=""><div>' +
      '<p style="margin:0">Your download is one JSON file: profile, portfolio, posts, comments, follows, applications, team memberships, the deals you are the creator on, what you proposed, signed, reviewed or sent, notifications and your own activity log. Other people&rsquo;s messages are not included.</p></div></div>' +
      '<div><button class="btn" type="button" data-acct-export><span class="ch-ico i-download" aria-hidden="true"></span>Download my data</button></div>' +
      '<p class="small" role="status" data-acct-msg' + (bad ? ' style="color:#a1261b"' : "") + '>' + esc(msg || "") + "</p>" +
      '<details data-acct-delete style="margin-top:16px"><summary><span class="ch-ico i-trash" aria-hidden="true"></span>Delete account</summary>' +
      '<p class="small" style="margin:12px 0 8px">Deleting is immediate and cannot be undone. Download your data first. What happens:</p>' +
      '<ul class="small" style="margin:0 0 12px;padding-left:20px">' +
      '<li>Your profile, portfolio, posts, comments, follows, saved briefs, applications and notifications are erased, and your files are removed from storage.</li>' +
      '<li>Signed deals stay for the other side, because they rely on them: terms, deliveries, invoices, payments and deal messages. Your name on them becomes &ldquo;Deleted account&rdquo;.</li>' +
      '<li>You leave every team. You can no longer sign in, and your email address is released.</li></ul>';
    if (blockers === null) h += '<p class="small muted" data-acct-checking>Checking whether anything still needs your attention&hellip;</p>';
    else if (blockers.length) {
      h += '<div class="dr-callout" data-acct-blockers="' + blockers.length + '"><p><span class="ch-ico i-alert" aria-hidden="true"></span><b>Before you can delete this account</b></p><ul class="list">' +
        blockers.map(function (b) {
          var link = b.brief_id ? ' <a href="#/deal-room/live/' + esc(b.brief_id) + (b.code === "open_deal" ? "/" + esc(me()) : "") + '">Open the deal</a>' : b.code === "org_members" ? ' <a href="#/deal-room/team">Team</a>' : "";
          return '<li data-acct-blocker="' + esc(b.code) + '"><span style="flex:1">' + esc(b.message) + link + "</span></li>";
        }).join("") + "</ul></div>";
    } else {
      h += '<form data-acct-form style="display:flex;flex-direction:column;gap:8px">' +
        '<label for="acctConfirm" style="font-weight:600">Type DELETE to confirm</label>' +
        '<input id="acctConfirm" name="confirm" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="10" aria-describedby="acctConfirmHelp">' +
        '<span class="small muted" id="acctConfirmHelp">Capital letters, exactly as shown.</span>' +
        '<div><button class="btn danger" type="submit" data-acct-delete-btn disabled><span class="ch-ico i-trash" aria-hidden="true"></span>Delete my account</button></div></form>';
    }
    h += "</details></div>";
    el.innerHTML = h;
    el.hidden = false;
    el.setAttribute("data-account-ready", "1");
  }

  function download(doc) {
    var blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "creatorshire-data-" + today() + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function purge(c, fn, left) {
    return c.functions.invoke(fn, { body: { action: "purge" } }).then(function (r) {
      var n = r && r.data && r.data.purged;
      return n > 0 && left > 0 ? purge(c, fn, left - 1) : null;
    }, function () { return null; });
  }

  function load(el, msg, bad) {
    return rpc("account_deletion_blockers").then(function (b) { draw(el, b || [], msg, bad); }, function () { draw(el, [], msg, bad); });
  }

  function mount(el) {
    var A = root.CH_AUTH;
    if (!el || !A || A.demo || !A.client || !(A.user && A.user.id)) return; // real accounts only
    draw(el, null);
    el.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-acct-export]"); if (!b) return;
      b.disabled = true;
      var m = el.querySelector("[data-acct-msg]"); if (m) m.textContent = "Preparing your file…";
      rpc("export_my_data").then(function (doc) {
        download(doc);
        if (m) { m.style.color = ""; m.textContent = "Downloaded creatorshire-data-" + today() + ".json."; m.setAttribute("data-acct-exported", "1"); }
      }, function (e) { if (m) { m.style.color = "#a1261b"; m.textContent = errText(e); } }).then(function () { b.disabled = false; });
    });
    el.addEventListener("input", function (ev) {
      if (ev.target.id !== "acctConfirm") return;
      var btn = el.querySelector("[data-acct-delete-btn]"); if (btn) btn.disabled = ev.target.value !== "DELETE";
    });
    el.addEventListener("submit", function (ev) {
      var f = ev.target.closest("[data-acct-form]"); if (!f) return;
      ev.preventDefault();
      if (f.confirm.value !== "DELETE") return;
      var btn = f.querySelector("button"); btn.disabled = true;
      var c = client();
      rpc("delete_my_account", { confirm: "DELETE" }).then(function () {
        root.CH_AUTH.accountDeleted = true; // the auth guard sends the sign-out to the deleted notice
        return Promise.all([purge(c, "feed-media", 10), purge(c, "portfolio-media", 10)]).then(function () {
          return c.auth.signOut({ scope: "local" }).catch(function () {});
        }).then(function () { root.location.replace("auth.html?deleted=1"); });
      }, function (e) { btn.disabled = false; return load(el, errText(e), true); });
    });
    load(el);
  }
  root.CH_ACCOUNT_DATA = { mount: mount };
})(window);
