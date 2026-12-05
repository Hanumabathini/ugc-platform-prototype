/* Two-sided reviews (after a deal is closed or completed). Self-contained:
 *   - [data-review-c="<creator>"] / [data-review-b="<brief>"] / [data-review-o="<org>"]: rating summary
 *     ("4.5 from 3 reviews" or "No reviews yet"), batched like the track record.
 *   - [data-review-list-c="<creator>"]: published reviews of a creator (by brands), on profiles.
 *   - [data-review-list-b="<brief>"] (a <details>): published reviews of the brand, loaded when opened.
 *   - [data-review-deal][data-brief][data-creator]: the deal's review card: leave one 1-5 rating with an
 *     optional comment (500 characters), see the other side's once published, report it.
 *   - [data-review-tasks]: closed deals still waiting for your review (desk prompt).
 *   - CH_REVIEWS.mountAdmin(wrap, client, role): reported reviews for platform staff (hide with a
 *     reason, restore).
 * Publication (both sides reviewed, or 14 days), no edits, report and hide rules are enforced by the
 * server (submit_deal_review, deal_review_state, report_deal_review, admin_hide_review). */
(function (root) {
  "use strict";
  var TTL = 60000, cache = { rc: {}, rb: {}, ro: {} }, pending = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args, c) {
    c = c || client(); if (!c) return Promise.reject(new Error("Sign in to see reviews."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
  }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
  function stars(n) { n = Math.round(Number(n) || 0); var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆"; return '<span class="rv-stars" aria-hidden="true">' + s + "</span>"; }
  function summaryText(r) {
    if (!r || !r.review_count) return { empty: true, text: "No reviews yet" };
    var a = Number(r.average_rating);
    return { text: (a % 1 ? a.toFixed(1) : String(a)) + " out of 5 from " + r.review_count + " review" + (r.review_count === 1 ? "" : "s") };
  }
  function summaryHtml(r) {
    var x = summaryText(r);
    return '<span class="rv-sum' + (x.empty ? " rv-new" : "") + '" data-review-state="' + (x.empty ? "new" : "ready") + '"><span class="ch-ico i-star" aria-hidden="true"></span>' + esc(x.text) + "</span>";
  }
  function reviewItem(r, who, reportable) {
    return '<li class="rv-item" data-review-id="' + esc(r.review_id || r.id) + '"><div>' + stars(r.rating) + ' <b>' + esc(r.rating) + "/5</b>" +
      (who ? ' <span class="ccx-muted">' + esc(who) + "</span>" : "") + ' <span class="ccx-muted">' + esc(day(r.created_at)) + "</span>" +
      (r.hidden ? '<br><span class="ccx-muted" data-review-hidden>Hidden by moderators.</span>' : r.comment ? "<br>" + esc(r.comment) : "") + "</div>" +
      (reportable ? '<details class="rv-report"><summary>Report</summary><form data-review-report="' + esc(r.review_id || r.id) + '"><label>Why should moderators look at this? <input name="reason" minlength="8" maxlength="500" required></label> <button class="ccx-btn small ghost" type="submit">Send report</button></form></details>' : "") +
      "</li>";
  }

  /* ---- summaries (batched) ---- */
  var FN = { rc: ["creator_review_summaries", "target_creators", "creator_id", "data-review-c"], rb: ["brief_review_summaries", "target_briefs", "brief_id", "data-review-b"], ro: ["org_review_summaries", "target_orgs", "org_id", "data-review-o"] };
  function load(kind, ids) {
    var need = ids.filter(function (id, i) { var e = cache[kind][id]; return ids.indexOf(id) === i && !(e && Date.now() - e.at < TTL); });
    if (!need.length) return Promise.resolve();
    var f = FN[kind], parts = []; for (var i = 0; i < need.length; i += 100) parts.push(need.slice(i, i + 100));
    return Promise.all(parts.map(function (part) {
      var a = {}; a[f[1]] = part;
      return rpc(f[0], a).then(function (rows) {
        var now = Date.now(); part.forEach(function (id) { cache[kind][id] = { at: now, rec: null }; });
        (rows || []).forEach(function (r) { cache[kind][r[f[2]]] = { at: now, rec: r, ok: true }; });
      });
    }));
  }
  function fillSummaries(scope) {
    var jobs = [];
    Object.keys(FN).forEach(function (k) {
      var attr = FN[k][3], nodes = Array.prototype.slice.call(scope.querySelectorAll("[" + attr + "]:not([data-review-done])"));
      if (!nodes.length) return;
      nodes.forEach(function (n) { n.setAttribute("data-review-done", "loading"); });
      jobs.push(load(k, nodes.map(function (n) { return n.getAttribute(attr); })).then(function () {
        nodes.forEach(function (n) {
          var e = cache[k][n.getAttribute(attr)];
          if (!e || !e.ok) { n.innerHTML = ""; n.setAttribute("data-review-done", "hidden"); return; }
          n.innerHTML = summaryHtml(e.rec); n.setAttribute("data-review-done", "1");
        });
      }, function () { nodes.forEach(function (n) { n.innerHTML = ""; n.setAttribute("data-review-done", "error"); }); }));
    });
    return Promise.all(jobs);
  }

  /* ---- lists ---- */
  function fillLists(scope) {
    Array.prototype.forEach.call(scope.querySelectorAll("[data-review-list-c]:not([data-review-done])"), function (n) {
      n.setAttribute("data-review-done", "loading");
      rpc("creator_reviews", { target_creator: n.getAttribute("data-review-list-c"), page_size: 20 }).then(function (rows) {
        rows = rows || [];
        n.innerHTML = rows.length ? '<ul class="list rv-list">' + rows.map(function (r) { return reviewItem(r, r.reviewer_org, false); }).join("") + "</ul>" : '<p class="ccx-muted" data-review-none>No reviews yet.</p>';
        n.setAttribute("data-review-done", "1");
      }, function () { n.innerHTML = ""; n.setAttribute("data-review-done", "error"); });
    });
    Array.prototype.forEach.call(scope.querySelectorAll("details[data-review-list-b]:not([data-review-bound])"), function (d) {
      d.setAttribute("data-review-bound", "1");
      d.addEventListener("toggle", function () {
        if (!d.open || d.getAttribute("data-review-done")) return;
        d.setAttribute("data-review-done", "loading");
        var box = d.querySelector("[data-review-body]") || d;
        rpc("brief_brand_reviews", { target_brief: d.getAttribute("data-review-list-b"), page_size: 20 }).then(function (rows) {
          rows = rows || [];
          box.innerHTML = rows.length ? '<ul class="list rv-list">' + rows.map(function (r) { return reviewItem(r, "", false); }).join("") + "</ul>" : '<p class="ccx-muted" data-review-none>No reviews yet.</p>';
          d.setAttribute("data-review-done", "1");
        }, function (e) { box.innerHTML = '<p class="ccx-muted">' + esc(e.message) + "</p>"; d.setAttribute("data-review-done", "error"); });
      });
    });
  }

  /* ---- deal card ---- */
  function dealHtml(s) {
    var other = s.side === "creator" ? "brand" : "creator";
    var h = '<header class="dr-sec"><h2><span class="ch-ico i-star" aria-hidden="true"></span>Reviews</h2><p>Each side leaves one rating from 1 to 5 and an optional comment. Both are published when you have both reviewed, or 14 days after a review is submitted. Reviews cannot be edited.</p></header>';
    if (s.mine) {
      h += '<p data-review-mine>Your review: ' + stars(s.mine.rating) + " <b>" + esc(s.mine.rating) + "/5</b>" + (s.mine.comment ? " · " + esc(s.mine.comment) : "") + "<br><span class=\"ccx-muted\">" +
        (s.mine.hidden ? "Hidden by moderators." : s.mine.published ? "Published." : "Not published yet: it appears when the " + esc(other) + " reviews, or on " + esc(day(s.mine.publishes_at)) + ".") + "</span></p>";
    } else if (s.can_review) {
      h += '<form data-review-form novalidate class="dr-fields" aria-label="Leave your review">' +
        '<fieldset class="rv-pick"><legend>Your rating for the ' + esc(other) + "</legend>" + [1, 2, 3, 4, 5].map(function (n) {
          return '<label><input type="radio" name="stars" value="' + n + '" required> ' + n + "</label>"; }).join(" ") + "</fieldset>" +
        '<label>Comment (optional) <textarea name="comment" maxlength="500" rows="3" placeholder="What went well, what could be better"></textarea></label>' +
        '<p class="ccx-muted small">' + (s.theirs_submitted ? "The " + esc(other) + " has already reviewed; both reviews are published when you submit." : "You cannot change it after you submit.") + "</p>" +
        '<div class="dr-row"><button class="ccx-btn small" type="submit">Submit review</button></div></form>';
    }
    if (s.theirs) h += '<p class="ccx-muted">The ' + esc(other) + "'s review of you:</p><ul class=\"list rv-list\" data-review-theirs>" + reviewItem(s.theirs, "", !s.theirs.hidden) + "</ul>";
    else if (s.theirs_submitted) h += '<p class="ccx-muted" data-review-theirs-waiting>The ' + esc(other) + " has reviewed; you will see it once you review, or after 14 days.</p>";
    else h += '<p class="ccx-muted" data-review-theirs-none>The ' + esc(other) + " has not reviewed yet.</p>";
    return h + '<p class="rv-msg" role="status" data-review-msg></p>';
  }
  function mountDeal(sec) {
    var b = sec.getAttribute("data-brief"), c = sec.getAttribute("data-creator");
    sec.setAttribute("data-review-done", "loading");
    return rpc("deal_review_state", { target_brief: b, target_creator: c }).then(function (s) {
      sec.innerHTML = dealHtml(s || {}); sec.hidden = false; sec.setAttribute("data-review-done", "1");
    }, function (e) { sec.innerHTML = '<p class="ccx-muted">Reviews did not load: ' + esc(e.message) + "</p>"; sec.hidden = false; sec.setAttribute("data-review-done", "error"); });
  }

  /* ---- desk prompt ---- */
  function mountTasks(n) {
    n.setAttribute("data-review-done", "loading");
    return rpc("my_review_tasks").then(function (rows) {
      rows = rows || [];
      if (!rows.length) { n.innerHTML = ""; n.hidden = true; n.setAttribute("data-review-done", "1"); return; }
      n.hidden = false;
      n.innerHTML = '<header class="dr-sec"><h2><span class="ch-ico i-star" aria-hidden="true"></span>Reviews to leave</h2><p>These deals are closed. A short rating helps both sides; reviews publish when you have both reviewed, or after 14 days.</p></header><ul class="list" data-review-task-list>' +
        rows.slice(0, 10).map(function (r) {
          return '<li data-review-task="' + esc(r.brief_id) + '"><span style="flex:1"><b>' + esc(r.title) + "</b> · " + esc(r.other_name) + (r.other_reviewed ? ' <span class="ccx-pill review">They reviewed you</span>' : "") + "</span>" +
            '<a class="ccx-btn small" href="#/deal-room/live/' + encodeURIComponent(r.brief_id) + "/" + encodeURIComponent(r.creator_id) + '">Review</a></li>';
        }).join("") + "</ul>" + (rows.length > 10 ? '<p class="ccx-muted">' + (rows.length - 10) + " more.</p>" : "");
      n.setAttribute("data-review-done", "1");
    }, function () { n.innerHTML = ""; n.hidden = true; n.setAttribute("data-review-done", "error"); });
  }

  function fill(scope) {
    if (!client()) return Promise.resolve();
    scope = scope || document;
    fillLists(scope);
    Array.prototype.forEach.call(scope.querySelectorAll("[data-review-deal]:not([data-review-done])"), mountDeal);
    Array.prototype.forEach.call(scope.querySelectorAll("[data-review-tasks]:not([data-review-done])"), mountTasks);
    return fillSummaries(scope);
  }
  function schedule() { if (pending) return; pending = true; setTimeout(function () { pending = false; fill(document); }, 30); }

  if (typeof document !== "undefined") {
    document.addEventListener("submit", function (ev) {
      var f = ev.target;
      if (f.matches && f.matches("[data-review-form]")) {
        ev.preventDefault();
        var sec = f.closest("[data-review-deal]"), msg = sec.querySelector("[data-review-msg]"), pick = f.querySelector("input[name=stars]:checked");
        if (!pick) { msg.textContent = "Pick a rating from 1 to 5."; return; }
        f.querySelector("button").disabled = true;
        rpc("submit_deal_review", { target_brief: sec.getAttribute("data-brief"), target_creator: sec.getAttribute("data-creator"), stars: Number(pick.value), review_comment: f.comment.value })
          .then(function () { cache = { rc: {}, rb: {}, ro: {} }; return mountDeal(sec); })
          .then(function () { var m = sec.querySelector("[data-review-msg]"); if (m) m.textContent = "Thanks, your review is saved."; })
          .catch(function (e) { msg.textContent = e.message; f.querySelector("button").disabled = false; });
      } else if (f.matches && f.matches("[data-review-report]")) {
        ev.preventDefault();
        var li = f.closest("li"), reason = f.reason.value.trim();
        f.querySelector("button").disabled = true;
        rpc("report_deal_review", { target_review: f.getAttribute("data-review-report"), report_reason: reason }).then(function () {
          f.closest("details").outerHTML = '<p class="ccx-muted small" data-review-reported>Reported. Moderators will take a look.</p>';
        }, function (e) { f.querySelector("button").disabled = false; f.insertAdjacentHTML("beforeend", ' <span class="ccx-muted" data-review-report-err>' + esc(e.message) + "</span>"); });
      }
    });
    if (typeof MutationObserver !== "undefined") {
      var start = function () {
        new MutationObserver(function (list) { for (var i = 0; i < list.length; i++) if (list[i].addedNodes && list[i].addedNodes.length) { schedule(); return; } })
          .observe(document.body, { childList: true, subtree: true });
        schedule();
      };
      if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
      document.addEventListener("ch-auth-ready", schedule);
    }
  }

  /* ---- admin: reported reviews ---- */
  function mountAdmin(wrap, c, role) {
    var anchor = wrap.querySelector("#live-moderation");
    if (!anchor || !c || !role) return Promise.resolve();
    anchor.insertAdjacentHTML("afterend", '<section class="admin-section" id="live-reviews" aria-labelledby="live-reviews-title">' +
      '<h2 id="live-reviews-title"><i class="ch-ico i-star" aria-hidden="true"></i>Reported reviews</h2>' +
      '<p class="admin-section-intro">Reviews either side of a deal reported. Hiding needs a reason, removes the review from profiles, brief cards and averages, and is recorded in the audit log. Reviews themselves cannot be edited.</p>' +
      '<label class="admin-field"><span><input type="checkbox" id="live-reviews-all"> Include resolved</span></label>' +
      '<p class="admin-count" id="live-reviews-msg" role="status"></p><div class="admin-table-wrap"><table class="admin-table" id="live-reviews-table"><thead><tr><th scope="col">Review</th><th scope="col">About</th><th scope="col">Reports</th><th scope="col">Action</th></tr></thead><tbody id="live-reviews-tbody"></tbody></table></div></section>');
    var nav = wrap.querySelector('.admin-sections a[href="#live-moderation"]');
    if (nav) nav.insertAdjacentHTML("afterend", '<a href="#live-reviews">Reviews</a>');
    var el = wrap.querySelector("#live-reviews"), msg = el.querySelector("#live-reviews-msg");
    function say(t, bad) { msg.textContent = t; msg.classList.toggle("admin-live-error", !!bad); }
    function row(r) {
      return '<tr data-review-row="' + esc(r.review_id) + '"><td>' + esc(r.rating) + "/5 by the " + esc(r.reviewer_side === "business" ? "brand" : "creator") + (r.comment ? ": " + esc(r.comment) : "") + '<br><span class="admin-count">' + esc(r.brief_title) + "</span></td>" +
        "<td>" + esc(r.about) + "</td><td>" + esc(r.report_count) + "<br>" + (r.reasons || []).map(esc).join("<br>") + "</td><td>" +
        (r.hidden ? 'Hidden: ' + esc(r.hidden_reason) + ' <form class="admin-inline" data-review-restore="' + esc(r.review_id) + '"><button class="admin-btn" type="submit">Restore</button></form>'
          : '<form class="admin-inline" data-review-hide="' + esc(r.review_id) + '"><label class="admin-field">Reason<input name="reason" required minlength="3" maxlength="500" autocomplete="off"></label><button class="admin-btn" type="submit">Hide review</button></form>') + "</td></tr>";
    }
    function load() {
      el.removeAttribute("data-reviews-ready");
      return rpc("admin_review_reports", { only_open: !el.querySelector("#live-reviews-all").checked }, c).then(function (rows) {
        rows = rows || [];
        el.querySelector("#live-reviews-tbody").innerHTML = rows.map(row).join("") || '<tr><td colspan="4">No reported reviews.</td></tr>';
        if (!msg.getAttribute("data-keep")) say(rows.length + " reported review" + (rows.length === 1 ? "" : "s") + ".");
        msg.removeAttribute("data-keep");
        el.setAttribute("data-reviews-ready", "1");
      }).catch(function (e) { say(e.message, true); el.setAttribute("data-reviews-ready", "error"); });
    }
    el.querySelector("#live-reviews-all").addEventListener("change", load);
    el.addEventListener("submit", function (ev) {
      var f = ev.target; ev.preventDefault();
      var hide = f.getAttribute("data-review-hide"), restore = f.getAttribute("data-review-restore");
      var p = hide ? rpc("admin_hide_review", { target_review: hide, hide_reason: f.reason.value.trim() }, c)
        : restore ? rpc("admin_restore_review", { target_review: restore, restore_note: "Restored from the admin page" }, c) : null;
      if (!p) return;
      f.querySelector("button").disabled = true;
      p.then(function () { say(hide ? "Review hidden. It no longer shows on profiles, brief cards or averages." : "Review restored."); msg.setAttribute("data-keep", "1"); return load(); })
        .catch(function (e) { say(e.message, true); f.querySelector("button").disabled = false; });
    });
    return load();
  }

  root.CH_REVIEWS = { fill: fill, summaryText: summaryText, summaryHtml: summaryHtml, mountAdmin: mountAdmin, clear: function () { cache = { rc: {}, rb: {}, ro: {} }; } };
})(typeof window !== "undefined" ? window : this);
