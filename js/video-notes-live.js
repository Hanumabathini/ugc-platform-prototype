/* Timestamped video feedback in the deal room (platform upgrade 3, 20261203119000_delivery_video_notes.sql).
 *   Under every video of a delivery round ([data-round][data-sub] figure[data-file-kind="video"]) a notes panel:
 *     - the brand (who can manage the brief, round not yet reviewed: data-vn-top="1") pauses at a moment and pins a note
 *       there ("Add a note at 0:12"); add_video_note stores the moment in milliseconds;
 *     - either side replies under a note (data-vn-reply="1"); replies share the note's moment; one level deep;
 *     - clicking a time seeks the video there; notes can be marked resolved / reopened; the author can delete a note
 *       with no replies in its first 10 minutes (the server enforces all of it);
 *   - "Request changes" for that round includes the open notes in its feedback text ("Timestamped notes:" lines),
 *     so the revision request carries them; the checkbox lets the brand leave them out.
 * Signed out (the demo) nothing here runs. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.video_notes === false) return;
  var S = { notes: {}, pending: {} };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in first."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || "That did not work."); return r.data; });
  }
  function mmss(ms) {
    var t = Math.max(0, Math.floor(Number(ms || 0) / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : String(m).padStart(2, "0")) + ":" + String(s).padStart(2, "0");
  }
  function when(ts) { try { return new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } }
  function fresh(ts) { return Date.now() - new Date(ts).getTime() < 10 * 60 * 1000; }

  function load(sub, force) {
    if (!force && S.notes[sub]) return Promise.resolve(S.notes[sub]);
    if (S.pending[sub] && !force) return S.pending[sub];
    S.pending[sub] = rpc("video_notes", { target_submission: sub }).then(function (rows) { S.notes[sub] = rows || []; delete S.pending[sub]; return S.notes[sub]; },
      function (e) { delete S.pending[sub]; throw e; });
    return S.pending[sub];
  }
  function byMoment(a, b) { return a.at_ms - b.at_ms || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0); }
  function openNotes(sub) { return (S.notes[sub] || []).filter(function (n) { return !n.parent_id && !n.resolved_at; }).sort(byMoment); }

  function noteHtml(n, replies, li) {
    var canReply = li.getAttribute("data-vn-reply") === "1";
    return '<li class="vn-note' + (n.resolved_at ? " vn-resolved" : "") + '" data-vn-note="' + esc(n.id) + '">' +
      '<div class="vn-head"><button type="button" class="vn-time" data-vn-seek="' + esc(n.at_ms) + '" aria-label="Play from ' + esc(mmss(n.at_ms)) + '"><span class="ch-ico i-clock" aria-hidden="true"></span>' + esc(mmss(n.at_ms)) + "</button> " +
      "<b>" + esc(n.author_name) + '</b> <span class="ccx-muted">' + esc(when(n.created_at)) + "</span>" + (n.resolved_at ? ' <span class="vn-tag" data-vn-resolved>Resolved</span>' : "") + "</div>" +
      '<p class="vn-body">' + esc(n.body) + "</p>" +
      (replies.length ? '<ul class="vn-replies">' + replies.map(function (r) {
        return '<li data-vn-note="' + esc(r.id) + '"><b>' + esc(r.author_name) + '</b> <span class="ccx-muted">' + esc(when(r.created_at)) + '</span><p class="vn-body">' + esc(r.body) + "</p>" +
          (r.mine && fresh(r.created_at) ? '<button type="button" class="vn-link" data-vn-delete="' + esc(r.id) + '">Delete</button>' : "") + "</li>";
      }).join("") + "</ul>" : "") +
      '<div class="vn-acts">' +
      (canReply ? '<details class="vn-reply"><summary>Reply</summary><form data-vn-form="reply" data-vn-parent="' + esc(n.id) + '"><label class="sr-only" for="vnr' + esc(n.id) + '">Reply</label><textarea id="vnr' + esc(n.id) + '" name="body" rows="2" maxlength="1000" required></textarea><button type="submit" class="ccx-btn small">Send reply</button></form></details>' : "") +
      (canReply ? '<button type="button" class="vn-link" data-vn-resolve="' + esc(n.id) + '" data-vn-to="' + (n.resolved_at ? "0" : "1") + '">' + (n.resolved_at ? "Reopen" : "Mark resolved") + "</button>" : "") +
      (n.mine && fresh(n.created_at) && !replies.length ? '<button type="button" class="vn-link" data-vn-delete="' + esc(n.id) + '">Delete</button>' : "") +
      "</div></li>";
  }
  function panelHtml(li, media) {
    var sub = li.getAttribute("data-sub"), rows = (S.notes[sub] || []).filter(function (n) { return n.media_id === media; });
    var tops = rows.filter(function (n) { return !n.parent_id; }).sort(byMoment);
    var top = li.getAttribute("data-vn-top") === "1";
    return '<p class="vn-title"><span class="ch-ico i-messages" aria-hidden="true"></span><b>Timestamped notes</b> <span class="ccx-muted">' + (tops.length ? tops.length + " note" + (tops.length === 1 ? "" : "s") + ", " + tops.filter(function (n) { return !n.resolved_at; }).length + " open" : "None yet") + "</span></p>" +
      (top ? '<form data-vn-form="note"><p class="vn-hint ccx-muted">Pause the video where something should change, then write the note.</p><label for="vnn' + esc(media) + '">Note at <span data-vn-now>00:00</span></label>' +
        '<textarea id="vnn' + esc(media) + '" name="body" rows="2" maxlength="1000" required placeholder="e.g. Logo is cut off here"></textarea><button type="submit" class="ccx-btn small" data-vn-add>Add a note at <span data-vn-now>00:00</span></button></form>' : "") +
      (tops.length ? '<ol class="vn-list">' + tops.map(function (n) { return noteHtml(n, rows.filter(function (r) { return r.parent_id === n.id; }), li); }).join("") + "</ol>" : "") +
      '<p class="dr-err" role="alert" data-vn-error></p>';
  }
  function paint(li) {
    Array.prototype.forEach.call(li.querySelectorAll('figure[data-file-kind="video"]'), function (fig) {
      var box = fig.nextElementSibling && fig.nextElementSibling.matches("[data-vn]") ? fig.nextElementSibling : null;
      if (!box) { fig.insertAdjacentHTML("afterend", '<div class="vn" data-vn="' + esc(fig.getAttribute("data-file")) + '"></div>'); box = fig.nextElementSibling; }
      var keep = box.querySelector('[data-vn-form="note"] textarea'), typed = keep ? keep.value : "";
      box.innerHTML = panelHtml(li, fig.getAttribute("data-file"));
      if (typed) box.querySelector('[data-vn-form="note"] textarea').value = typed;
      tick(fig);
    });
    reviewHook(li);
  }
  function tick(fig) {
    var v = fig.querySelector("video"), box = fig.nextElementSibling; if (!v || !box) return;
    Array.prototype.forEach.call(box.querySelectorAll("[data-vn-now]"), function (n) { n.textContent = mmss((v.currentTime || 0) * 1000); });
  }
  function reviewHook(li) {
    var form = li.querySelector('form[data-live-form="review"]'); if (!form) return;
    var open = openNotes(li.getAttribute("data-sub")), lab = form.querySelector("[data-vn-include-wrap]");
    if (!open.length) { if (lab) lab.remove(); return; }
    var txt = "Add the " + open.length + " open timestamped note" + (open.length === 1 ? "" : "s") + " to a change request";
    if (lab) { lab.querySelector("span").textContent = txt; return; }
    var row = form.querySelector(".dr-row");
    row.insertAdjacentHTML("beforebegin", '<label class="vn-include" data-vn-include-wrap><input type="checkbox" data-vn-include checked> <span>' + esc(txt) + "</span></label>");
  }
  function feedbackLines(li) {
    var names = {};
    Array.prototype.forEach.call(li.querySelectorAll('figure[data-file-kind="video"]'), function (f) { names[f.getAttribute("data-file")] = f.getAttribute("data-file-name"); });
    var open = openNotes(li.getAttribute("data-sub")), many = Object.keys(names).length > 1;
    return "Timestamped notes:\n" + open.map(function (n) { return mmss(n.at_ms) + (many && names[n.media_id] ? " (" + names[n.media_id] + ")" : "") + " " + n.body; }).join("\n");
  }

  function scan() {
    if (!client()) return;
    Array.prototype.forEach.call(document.querySelectorAll("[data-round][data-sub]:not([data-vn-bound])"), function (li) {
      if (!li.querySelector('figure[data-file-kind="video"]')) return;
      li.setAttribute("data-vn-bound", "1");
      var sub = li.getAttribute("data-sub");
      delete S.notes[sub];
      load(sub, true).then(function () { paint(li); }, function (e) {
        Array.prototype.forEach.call(li.querySelectorAll('figure[data-file-kind="video"]'), function (fig) {
          fig.insertAdjacentHTML("afterend", '<div class="vn" data-vn="' + esc(fig.getAttribute("data-file")) + '"><p class="dr-err" data-vn-load-error>Notes did not load: ' + esc(errText(e)) + ' <button type="button" class="ccx-btn small ghost" data-vn-retry>Try again</button></p></div>');
        });
      });
    });
  }
  function errBox(t) { var b = t.closest("[data-vn]"); return b && b.querySelector("[data-vn-error]"); }
  function refresh(li) { return load(li.getAttribute("data-sub"), true).then(function () { paint(li); }); }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var li = t.closest("[data-round][data-sub]"); if (!li) return;
    var seek = t.closest("[data-vn-seek]");
    if (seek) {
      var box = seek.closest("[data-vn]"), fig = box && box.previousElementSibling, v = fig && fig.querySelector("video");
      if (v) { try { v.currentTime = Number(seek.getAttribute("data-vn-seek")) / 1000; } catch (x) {} v.focus(); tick(fig); }
      return;
    }
    var rs = t.closest("[data-vn-resolve]"), del = t.closest("[data-vn-delete]");
    if (rs || del) {
      var eb = errBox(t); if (eb) eb.textContent = "";
      (rs ? rpc("resolve_video_note", { target_note: rs.getAttribute("data-vn-resolve"), is_resolved: rs.getAttribute("data-vn-to") === "1" })
          : rpc("delete_video_note", { target_note: del.getAttribute("data-vn-delete") }))
        .then(function () { return refresh(li); }, function (x) { if (eb) eb.textContent = errText(x); });
      return;
    }
    if (t.closest("[data-vn-retry]")) {
      Array.prototype.forEach.call(li.querySelectorAll("[data-vn]"), function (b) { b.remove(); });
      li.removeAttribute("data-vn-bound"); scan();
    }
  });
  // Capture phase: runs before the deal page's own submit handler reads the feedback.
  document.addEventListener("submit", function (e) {
    var f = e.target, li = f && f.closest && f.closest("[data-round][data-sub]"); if (!li) return;
    if (f.matches('form[data-live-form="review"]')) {
      var sb = e.submitter, inc = f.querySelector("[data-vn-include]");
      if (sb && sb.value === "changes" && inc && inc.checked && openNotes(li.getAttribute("data-sub")).length) {
        var ta = f.querySelector('textarea[name="feedback"]'), extra = feedbackLines(li);
        if (ta.value.indexOf("Timestamped notes:") < 0) ta.value = (ta.value.trim() ? ta.value.trim() + "\n\n" : "") + extra;
        ta.value = ta.value.slice(0, 4000);
      }
      return;
    }
    var kind = f.getAttribute && f.getAttribute("data-vn-form"); if (!kind) return;
    e.preventDefault();
    var box = f.closest("[data-vn]"), fig = box.previousElementSibling, v = fig.querySelector("video"), eb = box.querySelector("[data-vn-error]");
    var body = f.elements.body.value.trim(); eb.textContent = "";
    if (!body) { eb.textContent = "Write the note first."; return; }
    var btn = f.querySelector("button[type=submit]"); btn.disabled = true;
    rpc("add_video_note", { target_submission: li.getAttribute("data-sub"), target_media: box.getAttribute("data-vn"),
      at_ms: kind === "note" ? Math.floor((v && v.currentTime || 0) * 1000) : null, note_body: body, reply_to: kind === "reply" ? f.getAttribute("data-vn-parent") : null })
      .then(function () { f.reset(); return refresh(li); }, function (x) { btn.disabled = false; eb.textContent = errText(x); });
  }, true);

  // Media events do not bubble; listen in the capture phase so re-rendered videos are covered too.
  ["timeupdate", "seeked", "seeking", "loadedmetadata", "pause"].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var v = e.target; if (!v || v.tagName !== "VIDEO") return;
      var fig = v.closest('figure[data-file-kind="video"]'); if (fig && fig.closest("[data-round][data-sub]")) tick(fig);
    }, true);
  });

  var queued = false;
  function soon() { if (queued) return; queued = true; (root.requestAnimationFrame || setTimeout)(function () { queued = false; scan(); }); }
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("ch-auth-ready", soon);
  root.VideoNotesLive = { mmss: mmss, _state: S };
})(typeof window !== "undefined" ? window : this);
