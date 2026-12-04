/* Portfolio permission on the shared database — js/consent-live.js (HC-04.06)
 *
 * Mounted by js/deal-live.js into the real deal page (#/deal-room/live/<brief>/<creator>).
 * A creator who links paid work from this deal to their portfolio asks the brand first; until the
 * brand's owner, admin or member grants it, the piece is hidden from everyone but the creator.
 * The brand can grant, decline, or later withdraw; after a decline the creator can ask again (three
 * requests per deal). The database enforces every rule (20261203076000_portfolio_consent.sql);
 * this file only draws portfolio_consent() and calls decide_portfolio_consent() /
 * request_portfolio_consent(). Nothing here runs in the signed-out demo. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see portfolio permission."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }
  function pill(t, tone) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '">' + esc(t) + "</span>"; }
  var LABEL = { pending: ["Waiting for the brand", "review"], granted: ["Shown on the portfolio", "completed"], declined: ["Declined: stays hidden", "revisions"], revoked: ["Withdrawn: hidden again", "revisions"] };

  function signed(items) {
    var c = client(), paths = items.map(function (x) { return x.media && x.media.path; }).filter(Boolean);
    if (!c || !paths.length) return Promise.resolve({});
    return c.storage.from("portfolio-media").createSignedUrls(paths, 600).then(function (r) {
      var m = {}; (r.data || []).forEach(function (x) { if (x.signedUrl && !x.error) m[x.path] = x.signedUrl; }); return m;
    }, function () { return {}; });
  }
  function itemHtml(x, urls) {
    var u = x.media && urls[x.media.path], link = /^https?:\/\/[^\s"'<>]+$/i.test(x.link || "") ? x.link : "";
    return "<li><b>" + esc(x.title) + "</b>" + (x.format ? ' <span class="ccx-muted">' + esc(x.format) + "</span>" : "") +
      (x.result ? "<br>" + esc(x.result) : "") +
      (u ? (/^video\//.test(x.media.mime) ? '<br><video src="' + esc(u) + '" controls preload="metadata" muted playsinline class="pc-media" aria-label="' + esc(x.title) + '"></video>'
        : '<br><img src="' + esc(u) + '" alt="' + esc(x.title) + '" class="pc-media">') : "") +
      (link ? '<br><a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">Open the link</a>' : "") + "</li>";
  }

  function draw(el, o, d, urls) {
    var h = '<header class="dr-sec"><h2 id="pcLive">Portfolio permission</h2><p>Paid work from this deal shows on the creator\u2019s public portfolio only after the brand agrees. Until then only the creator sees it.</p></header>';
    var st = d.status;
    if (!st) {
      h += d.side === "creator"
        ? '<p class="ccx-muted" data-pc-status="none">To show work from this deal on your portfolio, add it in <a href="#/profile" data-pc-edit>Edit profile</a> as a paid piece and choose this deal. ' + esc(o.counterparty || "The brand") + " is asked first.</p>"
        : '<p class="ccx-muted" data-pc-status="none">' + esc(o.counterparty || "The creator") + " has not asked to show work from this deal on their portfolio.</p>";
      el.innerHTML = h; return;
    }
    var lab = LABEL[st] || [st, ""];
    h += '<p data-pc-status="' + esc(st) + '">' + pill(lab[0], lab[1]) + ' <span class="ccx-muted">asked ' + esc(when(d.requested_at)) + (d.decided_at ? " \u00b7 decided " + esc(when(d.decided_at)) : "") + "</span></p>";
    if (d.note) h += "<p><b>Note from the brand:</b> " + esc(d.note) + "</p>";
    h += d.items.length ? '<ul class="pc-items" data-pc-items>' + d.items.map(function (x) { return itemHtml(x, urls); }).join("") + "</ul>"
      : '<p class="ccx-muted">No portfolio piece is linked to this deal right now.</p>';
    h += '<p class="dr-err" role="alert" data-pc-err></p>';
    if (d.side === "business" && d.can_decide) {
      h += '<div class="dr-fields"><label>Note to the creator (optional) <input data-pc-note maxlength="300"></label></div><div class="dr-row">' +
        (st !== "granted" ? '<button type="button" class="ccx-btn small" data-pc-act="grant">Allow it on the portfolio</button>' : "") +
        (st === "pending" ? '<button type="button" class="ccx-btn small ghost" data-pc-act="decline">Decline</button>' : "") +
        (st === "granted" ? '<button type="button" class="ccx-btn small ghost" data-pc-act="revoke">Withdraw permission</button>' : "") + "</div>";
    } else if (d.side === "business") {
      h += '<p class="ccx-muted">Your role can view this request; an owner, admin or member decides.</p>';
    } else if (st === "declined" || st === "revoked") {
      h += (d.requests < 3 ? '<div class="dr-row"><button type="button" class="ccx-btn small" data-pc-act="ask">Ask again</button><span class="ccx-muted">' + (3 - d.requests) + " request" + (3 - d.requests === 1 ? "" : "s") + " left for this deal</span></div>"
        : '<p class="ccx-muted">You have asked three times; the brand\u2019s decision stands.</p>');
    }
    el.innerHTML = h;
  }

  function load(el, o) {
    return rpc("portfolio_consent", { target_brief: o.brief, target_creator: o.creator }).then(function (d) {
      if (!d || (!d.status && !d.eligible)) { el.hidden = true; el.setAttribute("data-pc-ready", "hidden"); return; }
      el.hidden = false;
      return signed(d.items || []).then(function (urls) { draw(el, o, d, urls); el.setAttribute("data-pc-ready", d.status || "none"); });
    }, function (e) {
      el.hidden = false;
      el.innerHTML = '<p class="dr-err" role="alert" data-pc-ready="error">Portfolio permission could not be loaded: ' + esc(errText(e)) + ' <button type="button" class="ccx-btn small ghost" data-pc-act="retry">Try again</button></p>';
      el.setAttribute("data-pc-ready", "error");
    });
  }

  function mount(el, o) {
    if (!el || !o || !o.brief || !o.creator) return;
    el.setAttribute("aria-labelledby", "pcLive");
    el.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-pc-act]"); if (!b || !el.contains(b)) return;
      var k = b.getAttribute("data-pc-act"), note = el.querySelector("[data-pc-note]"), n = note ? note.value.trim() : "";
      if (k === "retry") { load(el, o); return; }
      if (k === "revoke" && !root.confirm("Withdraw permission? The piece is hidden from the creator\u2019s public portfolio right away.")) return;
      b.disabled = true;
      var p = k === "ask" ? rpc("request_portfolio_consent", { target_brief: o.brief })
        : rpc("decide_portfolio_consent", { target_brief: o.brief, target_creator: o.creator, grant_consent: k === "grant", decision_note: n });
      p.then(function () { return load(el, o); }, function (e) {
        b.disabled = false; var t = el.querySelector("[data-pc-err]"); if (t) t.textContent = errText(e);
      });
    });
    load(el, o);
  }
  root.ConsentLive = { mount: mount };
})(window);
