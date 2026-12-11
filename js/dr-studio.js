/* CreatorsHire Deal Room v2: the creator's Studio for one deal.

   A private creative workspace tied to the deal's agreed deliverables: hook
   variations with a character and spoken-seconds counter, script beats, shot
   list, CTA, captions, on-screen text and notes. The working draft autosaves
   and stays private; "Save version" snapshots it. Only a version the creator
   shares reaches the brand, who can comment inline and approve the concept or
   request changes (written feedback, capped rounds: the same rules as
   delivery). A version can also get an expiring read-only or comment-only
   link for an agency's client. Nothing here is generated or pre-filled. */
(function (root) {
  "use strict";

  var S = root.CCStore, U = root.CCUI, D = root.DealData, esc = U && U.esc;
  if (!S || !U || !D) return;

  var FIELDS = [["general", "General"], ["hooks", "Hooks"], ["beats", "Script beats"], ["shots", "Shot list"], ["cta", "CTA"], ["captions", "Captions"], ["onScreen", "On-screen text"]];

  function secs(t) { var w = String(t || "").trim() ? String(t).trim().split(/\s+/).length : 0; return Math.round(w / 2.5); }

  function counter(t) { return String(t || "").length + " characters, about " + secs(t) + " seconds spoken"; }

  function deliverables(d) {
    var t = D.terms(d), raw = String(t.deliverables || "");
    return raw.split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function list(name, items, label, ph) {
    return '<fieldset class="st-list" data-list="' + name + '"><legend>' + esc(label) + "</legend><ol>" + items.map(function (x, i) {
      return '<li><label class="sr" for="st-' + name + "-" + i + '">' + esc(label) + " " + (i + 1) + '</label><input id="st-' + name + "-" + i + '" name="' + name + '" value="' + esc(x) + '" placeholder="' + esc(ph) + '"><button type="button" class="ccx-btn small ghost" data-dr="studio-rm" data-list="' + name + '" data-i="' + i + '" aria-label="Remove ' + esc(label.toLowerCase()) + " " + (i + 1) + '">Remove</button></li>';
    }).join("") + '</ol><button type="button" class="ccx-btn small ghost" data-dr="studio-add" data-list="' + name + '">Add ' + esc(label.toLowerCase().replace(/s$/, "").replace(/ list$/, "")) + "</button></fieldset>";
  }

  function readOnly(v) {
    var b = v.body;
    function sec(title, body) { return body ? "<h3>" + esc(title) + "</h3>" + body : ""; }
    var hooks = (b.hooks || []).filter(function (h) { return String(h.text).trim(); });
    return '<section class="dr-card st-read"><header class="dr-sec"><h2>Concept version ' + v.n + (v.label ? ": " + esc(v.label) : "") + "</h2><p>" + (b.deliverable ? "For " + esc(b.deliverable) : "") + "</p></header>" +
      sec("Hooks to test", hooks.length ? "<ol>" + hooks.map(function (h, i) { return "<li><b>Hook " + String.fromCharCode(65 + i) + ":</b> " + esc(h.text) + ' <small class="ccx-muted">' + esc(counter(h.text)) + "</small></li>"; }).join("") + "</ol>" : "") +
      sec("Script beats", (b.beats || []).length ? "<ol>" + b.beats.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" : "") +
      sec("Shot list", (b.shots || []).length ? "<ol>" + b.shots.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" : "") +
      sec("Call to action", b.cta ? "<p>" + esc(b.cta) + "</p>" : "") + sec("Captions", b.captions ? "<p>" + esc(b.captions).replace(/\n/g, "<br>") + "</p>" : "") +
      sec("On-screen text", b.onScreen ? "<p>" + esc(b.onScreen).replace(/\n/g, "<br>") + "</p>" : "") + sec("Notes", b.notes ? "<p>" + esc(b.notes).replace(/\n/g, "<br>") + "</p>" : "") + "</section>";
  }

  function comments(v) {
    return v.comments.length ? '<ul class="st-comments">' + v.comments.map(function (c) { return "<li><b>" + esc(c.author || c.by) + "</b> on " + esc((FIELDS.filter(function (f) { return f[0] === c.field; })[0] || [0, "General"])[1]) + ": " + esc(c.text) + " <small>" + esc(U.date(c.at.slice(0, 10))) + "</small></li>"; }).join("") + "</ul>" : '<p class="ccx-muted">No comments yet.</p>';
  }

  function statusPill(v) { return v.status === "private" ? U.pill("Private") : v.status === "review" ? U.pill("Shared, waiting for review", "review") : v.status === "approved" ? U.pill("Concept approved", "completed") : U.pill("Changes requested", "revisions"); }

  function creatorView(d) {
    var s = D.studio(d), w = s.working, L = D.library(), dl = deliverables(d), a = S.agreed(d);
    var brief = root.Market && d.feedId ? root.Market.brief(d.feedId) : null;
    var h = '<p class="dr-fine">Private to you until you share a version. ' + esc(d.business.name) + " sees only what you share." + (a ? "" : " The concept can start before the Handshake; delivery opens once it is signed.") + "</p>";
    h += '<section class="dr-card st-brief"><header class="dr-sec"><h2>From the brief</h2></header><ul>' + (dl.length ? dl.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") : "<li>No deliverables in the terms yet.</li>") + "</ul>" +
      (brief && brief.hook ? "<p><b>Brand's opening idea:</b> " + esc(brief.hook) + "</p>" : "") + (brief && brief.banned ? "<p><b>Claims to avoid:</b> " + esc(brief.banned) + "</p>" : "") + "</section>";
    h += '<form class="dr-card st-editor" data-dr-studio="' + esc(d.id) + '"><header class="dr-sec"><h2>Working draft</h2><p class="st-saved" aria-live="polite">' + (s.savedAt ? "Saved " + esc(U.rel(s.savedAt)) : "Not saved yet") + "</p></header>" +
      '<label for="st-deliv">Deliverable</label><select id="st-deliv" name="deliverable"><option value="">Choose the deliverable this is for</option>' + dl.map(function (x) { return "<option" + (x === w.deliverable ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select>" +
      '<fieldset class="st-hooks"><legend>Hooks to A/B test</legend><ol>' + w.hooks.map(function (hk, i) {
        return '<li><label for="st-hook-' + i + '">Hook ' + String.fromCharCode(65 + i) + '</label><textarea id="st-hook-' + i + '" name="hook" data-id="' + esc(hk.id) + '" rows="2" maxlength="220" data-dr-count="1">' + esc(hk.text) + '</textarea><p class="dr-counter" aria-live="polite">' + esc(counter(hk.text)) + '</p><div class="dr-row"><button type="button" class="ccx-btn small ghost" data-dr="studio-hook-save" data-i="' + i + '">Save to library</button>' + (w.hooks.length > 1 ? '<button type="button" class="ccx-btn small ghost" data-dr="studio-rm" data-list="hooks" data-i="' + i + '">Remove</button>' : "") + "</div></li>";
      }).join("") + '</ol><div class="dr-row">' + (w.hooks.length < 6 ? '<button type="button" class="ccx-btn small ghost" data-dr="studio-add" data-list="hooks">Add a variation</button>' : "") +
      (L.hooks.length ? '<label class="st-inline">Insert from library <select data-dr-studio-lib="hook"><option value="">Choose a saved hook</option>' + L.hooks.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.text.slice(0, 60)) + "</option>"; }).join("") + "</select></label>" : "") + "</div></fieldset>" +
      list("beats", w.beats, "Script beats", "What happens, in order") + list("shots", w.shots, "Shot list", "Framing, location, action") +
      '<label for="st-cta">Call to action</label><input id="st-cta" name="cta" value="' + esc(w.cta) + '" maxlength="140">' +
      '<label for="st-cap">Captions</label><textarea id="st-cap" name="captions" rows="3">' + esc(w.captions) + "</textarea>" +
      '<label for="st-ost">On-screen text</label><textarea id="st-ost" name="onScreen" rows="2">' + esc(w.onScreen) + "</textarea>" +
      '<label for="st-notes">Notes to yourself</label><textarea id="st-notes" name="notes" rows="2">' + esc(w.notes) + "</textarea>" +
      '<p class="dr-err" role="alert"></p><div class="dr-row"><button type="submit" class="ccx-btn">Save version ' + (s.versions.length + 1) + '</button><button type="button" class="ccx-btn ghost" data-dr="studio-template-save">Save as template</button>' +
      (L.templates.length ? '<label class="st-inline">Apply a template <select data-dr-studio-lib="template"><option value="">Choose</option>' + L.templates.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + "</option>"; }).join("") + "</select></label>" : "") + "</div></form>";
    h += '<section class="dr-card"><header class="dr-sec"><h2>Versions</h2><p>Share one with ' + esc(d.business.name) + " for comments and concept approval.</p></header>" + (s.versions.length ? s.versions.slice().reverse().map(function (v) {
      var links = s.links.filter(function (l) { return l.n === v.n; });
      return '<article class="st-ver"><header><b>Version ' + v.n + "</b> " + statusPill(v) + ' <small class="ccx-muted">saved ' + esc(U.date(v.savedAt.slice(0, 10))) + "</small></header>" +
        (v.decision && v.decision.feedback ? '<p class="dr-quote">“' + esc(v.decision.feedback) + "” <small>" + esc(v.decision.who || "") + "</small></p>" : "") + (v.shared ? comments(v) : "") +
        '<div class="dr-row">' + (v.shared ? "" : '<button type="button" class="ccx-btn small" data-dr="studio-share" data-n="' + v.n + '">Share with ' + esc(d.business.name) + "</button>") +
        (v.shared ? '<button type="button" class="ccx-btn small ghost" data-dr="studio-link" data-n="' + v.n + '">Create outside link</button>' : "") + '<button type="button" class="ccx-btn small ghost" data-dr="studio-restore" data-n="' + v.n + '">Copy into working draft</button></div>' +
        (links.length ? '<ul class="st-links">' + links.map(function (l) {
          var url = location.href.split("#")[0] + "#/deal-room/share/" + l.token, dead = l.revoked || S.daysUntil(l.expiresOn) < 0;
          return "<li>" + (l.mode === "read" ? "Read-only" : "Comment-only") + " link, " + (l.revoked ? "revoked" : dead ? "expired " + esc(U.date(l.expiresOn)) : "expires " + esc(U.date(l.expiresOn))) + (dead ? "" : ' <button type="button" class="ccx-btn small ghost" data-dr="studio-copy" data-url="' + esc(url) + '">Copy link</button><button type="button" class="ccx-btn small ghost" data-dr="studio-revoke" data-token="' + esc(l.token) + '">Revoke</button>') + "</li>";
        }).join("") + "</ul>" : "") + "</article>";
    }).join("") : '<p class="ccx-empty">No versions yet. Save the working draft as version 1 when it is ready to keep.</p>') + "</section>";
    return h;
  }

  function businessView(d) {
    var s = D.studio(d), shared = s.versions.filter(function (v) { return v.shared; }), who = D.acting();
    if (!shared.length) return '<p class="ccx-empty">' + esc(d.creator.name) + " has not shared a concept yet. Their drafts stay private until they choose to share one, and you will be notified when they do.</p>";
    return '<p class="dr-acting">Reviewing as <b>' + esc(who.name) + "</b>, " + esc(D.roleLabel(who.role)) + ". Written feedback is required to request changes; approving needs a Final Approver or Hiring Owner.</p>" + shared.slice().reverse().map(function (v) {
      return readOnly(v) + '<section class="dr-card"><header class="dr-sec"><h2>Comments on version ' + v.n + "</h2><p>" + statusPill(v) + "</p></header>" + comments(v) +
        '<form class="dr-compose" data-dr-studio-comment="' + esc(d.id) + '" data-n="' + v.n + '"><label for="st-cf-' + v.n + '">Comment on</label><select id="st-cf-' + v.n + '" name="field">' + FIELDS.map(function (f) { return '<option value="' + f[0] + '">' + f[1] + "</option>"; }).join("") + "</select>" +
        '<label for="st-ct-' + v.n + '">Comment</label><textarea id="st-ct-' + v.n + '" name="text" rows="2"></textarea><p class="dr-err" role="alert"></p><div class="dr-row"><button class="ccx-btn small ghost" type="submit">Add comment</button>' +
        (v.status === "review" ? '<button type="button" class="ccx-btn small" data-dr="studio-approve" data-id="' + esc(d.id) + '" data-n="' + v.n + '">Approve concept</button><button type="button" class="ccx-btn small ghost" data-dr="studio-changes" data-id="' + esc(d.id) + '" data-n="' + v.n + '">Request changes</button>' : "") + "</div></form></section>";
    }).join("");
  }

  function render(d, role) { return '<div class="st">' + (role === "creator" ? creatorView(d) : businessView(d)) + "</div>"; }

  function readEditor(fm) {
    var w = { hooks: [], beats: [], shots: [] };
    Array.prototype.forEach.call(fm.querySelectorAll('[name="hook"]'), function (t) { w.hooks.push({ id: t.getAttribute("data-id") || S.uid("h"), text: t.value }); });
    Array.prototype.forEach.call(fm.querySelectorAll('[name="beats"]'), function (t) { w.beats.push(t.value); });
    Array.prototype.forEach.call(fm.querySelectorAll('[name="shots"]'), function (t) { w.shots.push(t.value); });
    ["cta", "captions", "onScreen", "notes", "deliverable"].forEach(function (k) { w[k] = fm.elements[k] ? fm.elements[k].value : ""; });
    return w;
  }

  function dealOf(view) { var fm = view.querySelector("[data-dr-studio]"), id = fm ? fm.getAttribute("data-dr-studio") : (view.querySelector("[data-dr-studio-comment]") || { getAttribute: function () { return ""; } }).getAttribute("data-dr-studio-comment"); return { d: D.deal(id), fm: fm }; }

  function rerender() { if (root.CH_route) root.CH_route(true); }
  function toast(m) { if (root.DealRoom) root.DealRoom.toast(m); }

  function handle(a, b, role, view) {
    if (a.indexOf("studio-") !== 0) return false;
    var x = dealOf(view), d = x.d || D.deal(b.getAttribute("data-id")), fm = x.fm; if (!d) return true;
    if (fm) D.saveWorking(d, readEditor(fm));
    var s = D.studio(d), w = s.working, n = +b.getAttribute("data-n"), r;
    if (a === "studio-add") { var l = b.getAttribute("data-list"); if (l === "hooks") w.hooks.push({ id: S.uid("h"), text: "" }); else w[l].push(""); D.save(); rerender(); var last = document.querySelectorAll(l === "hooks" ? '[name="hook"]' : '[name="' + l + '"]'); if (last.length) last[last.length - 1].focus(); }
    else if (a === "studio-rm") { w[b.getAttribute("data-list")].splice(+b.getAttribute("data-i"), 1); D.save(); rerender(); }
    else if (a === "studio-hook-save") { r = D.saveHook((w.hooks[+b.getAttribute("data-i")] || {}).text, ""); toast(r.ok ? "Hook saved to your library." : r.msg); rerender(); }
    else if (a === "studio-template-save") {
      U.form("Save as template", "Keeps the beats, shot list and CTA for future deals. Hooks and captions stay with this deal.", [{ key: "name", label: "Template name", type: "text", required: true }], "Save template", function (v) { var rr = D.saveTemplate(v.name, w); if (!rr.ok) return rr.msg; toast("Template saved."); rerender(); });
    }
    else if (a === "studio-share") { r = D.shareConcept(d, n); toast(r.ok ? "Version " + n + " shared with " + d.business.name + "." : r.msg); rerender(); }
    else if (a === "studio-link") {
      U.form("Outside link to version " + n, "For an agency's client or a teammate without an account. Anyone with the link can open it until it expires or you revoke it.", [{ key: "mode", label: "Access", type: "select", options: [["read", "Read-only"], ["comment", "Comment-only"]], value: "read" }, { key: "days", label: "Expires after (days, 1 to 30)", type: "int", value: 7 }], "Create link", function (v) {
        var rr = D.createLink(d, n, v.mode, v.days); if (!rr.ok) return rr.msg; U.copy(location.href.split("#")[0] + "#/deal-room/share/" + rr.link.token); toast("Link created and copied. It expires " + D.shortDate(rr.link.expiresOn) + "."); rerender();
      });
    }
    else if (a === "studio-revoke") { D.revokeLink(d, b.getAttribute("data-token")); toast("Link revoked."); rerender(); }
    else if (a === "studio-copy") { U.copy(b.getAttribute("data-url")); toast("Link copied."); }
    else if (a === "studio-restore") { var v0 = s.versions.filter(function (v) { return v.n === n; })[0]; if (v0) { s.working = JSON.parse(JSON.stringify(v0.body)); D.save(); toast("Version " + n + " copied into the working draft."); rerender(); } }
    else if (a === "studio-approve") { r = D.conceptDecision(d, n, role, true, ""); if (r.ok) root.CH_seal = "Concept approved"; toast(r.ok ? "Concept approved." : r.msg); rerender(); }
    else if (a === "studio-changes") {
      U.form("Request changes to version " + n, "Say what to change. The creator sees this with the version.", [{ key: "fb", label: "Feedback", type: "textarea", required: true }], "Request changes", function (v) { var rr = D.conceptDecision(d, n, role, false, v.fb); if (!rr.ok) return rr.msg; toast("Changes requested."); rerender(); });
    }
    return true;
  }

  function bind(view, role) {
    var fm = view.querySelector("[data-dr-studio]");
    if (fm) {
      var d = D.deal(fm.getAttribute("data-dr-studio")), timer = null, saved = fm.querySelector(".st-saved");
      fm.addEventListener("input", function (e) {
        if (e.target.getAttribute("data-dr-count")) { var c = e.target.parentNode.querySelector(".dr-counter"); if (c) c.textContent = counter(e.target.value); }
        clearTimeout(timer); timer = setTimeout(function () { D.saveWorking(d, readEditor(fm)); if (saved) saved.textContent = "Saved just now"; }, 500);
      });
      fm.addEventListener("submit", function (e) {
        e.preventDefault(); D.saveWorking(d, readEditor(fm)); var r = D.snapshot(d);
        if (!r.ok) { fm.querySelector(".dr-err").textContent = r.msg; return; }
        toast("Saved as version " + r.v.n + ". It stays private until you share it."); rerender();
      });
      Array.prototype.forEach.call(fm.querySelectorAll("[data-dr-studio-lib]"), function (sel) {
        sel.addEventListener("change", function () {
          if (!sel.value) return; D.saveWorking(d, readEditor(fm)); var w = D.studio(d).working, L = D.library();
          if (sel.getAttribute("data-dr-studio-lib") === "hook") { var hk = L.hooks.filter(function (x) { return x.id === sel.value; })[0]; var empty = w.hooks.filter(function (x) { return !String(x.text).trim(); })[0]; if (empty) empty.text = hk.text; else w.hooks.push({ id: S.uid("h"), text: hk.text }); toast("Hook inserted."); }
          else { var t = L.templates.filter(function (x) { return x.id === sel.value; })[0]; w.beats = t.beats.slice(); w.shots = t.shots.slice(); if (t.cta) w.cta = t.cta; toast("Template applied."); }
          D.save(); rerender();
        });
      });
    }
    Array.prototype.forEach.call(view.querySelectorAll("[data-dr-studio-comment]"), function (cf) {
      cf.addEventListener("submit", function (e) {
        e.preventDefault(); var d2 = D.deal(cf.getAttribute("data-dr-studio-comment")), r = D.conceptComment(d2, +cf.getAttribute("data-n"), role, cf.elements.field.value, cf.elements.text.value);
        if (!r.ok) { cf.querySelector(".dr-err").textContent = r.msg; return; } toast("Comment added."); rerender();
      });
    });
  }

  root.DealStudio = { render: render, readOnly: readOnly, handle: handle, bind: bind, counter: counter };
})(window);
