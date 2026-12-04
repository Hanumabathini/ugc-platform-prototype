/* Creator Studio on the shared database — js/studio-live.js (HC-09)
 *
 * Mounted by js/deal-live.js into the real deal page (#/deal-room/live/<brief>/<creator>).
 * Creator: a private working draft (hooks to A/B test, script beats, shot list, CTA, captions,
 * on-screen text, notes), numbered versions, restore, share one version for review, comments,
 * expiring read-only / comment-only links for an agency's client, and a private hook and
 * template library. Business: shared versions only, comments, approve or request changes
 * (written feedback, capped rounds). Every rule is enforced by the database functions
 * (migration 20261203072000_concept_studio); this file only draws and calls them.
 * The signed-out demo keeps js/dr-studio.js on browser storage. */
(function (root) {
  'use strict';

  var FIELDS = [['general', 'General'], ['hooks', 'Hooks'], ['beats', 'Script beats'], ['shots', 'Shot list'], ['cta', 'CTA'], ['captions', 'Captions'], ['onScreen', 'On-screen text']];
  var FIELD = {}; FIELDS.forEach(function (f) { FIELD[f[0]] = f[1]; });

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client();
    if (!c) return Promise.reject(new Error('Sign in to use the Studio.'));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message || 'Request failed.'); return r.data; });
  }
  function secs(t) { var w = String(t || '').trim() ? String(t).trim().split(/\s+/).length : 0; return Math.round(w / 2.5); }
  function counter(t) { return String(t || '').length + ' characters, about ' + secs(t) + ' seconds spoken'; }
  function pill(t, tone) { return '<span class="ccx-pill' + (tone ? ' ' + tone : '') + '">' + esc(t) + '</span>'; }
  function status(v) {
    return v.status === 'private' ? pill('Private') : v.status === 'review' ? pill('Shared, waiting for review', 'review') :
      v.status === 'approved' ? pill('Concept approved', 'completed') : pill('Changes requested', 'revisions');
  }
  function blank() { return { deliverable: '', hooks: ['', ''], beats: [], shots: [], cta: '', captions: '', onScreen: '', notes: '' }; }
  function lines(t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  function deliverables(s) { return String(s || '').split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean); }

  function readOnly(b) {
    function list(title, items) { return items && items.length ? '<h4>' + esc(title) + '</h4><ol>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : ''; }
    function text(title, t) { return t ? '<h4>' + esc(title) + '</h4><p>' + esc(t).replace(/\n/g, '<br>') + '</p>' : ''; }
    return (b.deliverable ? '<p><b>For:</b> ' + esc(b.deliverable) + '</p>' : '') +
      (b.hooks && b.hooks.length ? '<h4>Hooks to test</h4><ol>' + b.hooks.map(function (x, i) { return '<li><b>Hook ' + String.fromCharCode(65 + i) + ':</b> ' + esc(x) + ' <small class="ccx-muted">' + esc(counter(x)) + '</small></li>'; }).join('') + '</ol>' : '') +
      list('Script beats', b.beats) + list('Shot list', b.shots) + text('Call to action', b.cta) + text('Captions', b.captions) + text('On-screen text', b.onScreen) + text('Notes', b.notes);
  }
  function comments(v, canComment) {
    var h = '<div class="st-comments-wrap"><h4>Comments</h4>' + (v.comments.length ? '<ul class="st-comments">' + v.comments.map(function (c) {
      return '<li data-st-comment><b>' + esc(c.author) + '</b> on ' + esc(FIELD[c.field] || 'General') + ': ' + esc(c.body) + ' <small class="ccx-muted">' + esc(when(c.created_at)) + '</small></li>';
    }).join('') + '</ul>' : '<p class="ccx-muted">No comments yet.</p>');
    if (canComment) h += '<form data-st-form="comment" data-version="' + esc(v.id) + '" class="dr-row st-comment-form"><label>On <select name="field">' +
      FIELDS.map(function (f) { return '<option value="' + f[0] + '">' + esc(f[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="st-grow">Comment <input name="body" required maxlength="2000"></label><button class="ccx-btn small" type="submit">Comment</button></form>';
    return h + '</div>';
  }

  function creatorView(s, ctx) {
    var w = (s.draft && s.draft.body) || blank(), lib = s.library || [], dl = deliverables(ctx.deliverables);
    var hooks = w.hooks && w.hooks.length ? w.hooks.slice() : ['', ''];
    var inReview = s.versions.some(function (v) { return v.status === 'review'; });
    var libHooks = lib.filter(function (x) { return x.kind === 'hook'; }), libTpl = lib.filter(function (x) { return x.kind === 'template'; });
    var h = '<p class="dr-fine">Private to you until you share a version. ' + esc(ctx.counterparty) + ' sees only versions you share. Saved on the shared database.</p>';
    h += '<form class="st-editor" data-st-form="draft"><header class="dr-sec"><h3>Working draft</h3><p class="st-saved" data-st-saved aria-live="polite">' +
      (s.draft ? 'Saved ' + esc(when(s.draft.updated_at)) : 'Not saved yet') + '</p></header>' +
      '<label for="st-deliv">Deliverable</label>' + (dl.length ? '<select id="st-deliv" name="deliverable"><option value="">Choose the deliverable this is for</option>' +
        dl.map(function (x) { return '<option' + (x === w.deliverable ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'
        : '<input id="st-deliv" name="deliverable" maxlength="200" value="' + esc(w.deliverable) + '">') +
      '<fieldset class="st-hooks"><legend>Hooks to A/B test (up to 6)</legend><ol>' + hooks.map(function (t, i) {
        return '<li><label for="st-hook-' + i + '">Hook ' + String.fromCharCode(65 + i) + '</label><textarea id="st-hook-' + i + '" name="hook" rows="2" maxlength="220" data-st-count>' + esc(t) + '</textarea>' +
          '<p class="dr-counter" aria-live="polite">' + esc(counter(t)) + '</p><div class="dr-row"><button type="button" class="ccx-btn small ghost" data-st="hook-save" data-i="' + i + '">Save to library</button></div></li>';
      }).join('') + '</ol>' + (hooks.length < 6 ? '<button type="button" class="ccx-btn small ghost" data-st="hook-add">Add a variation</button>' : '') + '</fieldset>' +
      '<label for="st-beats">Script beats (one per line)</label><textarea id="st-beats" name="beats" rows="4" maxlength="9000">' + esc((w.beats || []).join('\n')) + '</textarea>' +
      '<label for="st-shots">Shot list (one per line)</label><textarea id="st-shots" name="shots" rows="4" maxlength="9000">' + esc((w.shots || []).join('\n')) + '</textarea>' +
      '<label for="st-cta">Call to action</label><input id="st-cta" name="cta" maxlength="300" value="' + esc(w.cta) + '">' +
      '<label for="st-captions">Captions</label><textarea id="st-captions" name="captions" rows="2" maxlength="2200">' + esc(w.captions) + '</textarea>' +
      '<label for="st-onscreen">On-screen text</label><textarea id="st-onscreen" name="onScreen" rows="2" maxlength="1000">' + esc(w.onScreen) + '</textarea>' +
      '<label for="st-notes">Notes to yourself</label><textarea id="st-notes" name="notes" rows="2" maxlength="4000">' + esc(w.notes) + '</textarea>' +
      '<div class="dr-row st-actions"><button class="ccx-btn small ghost" type="submit" data-st-submit="draft">Save draft</button>' +
      '<label>Version label <input name="label" maxlength="80" placeholder="Optional"></label><button class="ccx-btn small" type="submit" data-st-submit="version">Save as a new version</button></div></form>';
    h += '<section class="st-library" data-st-library><h3>Your library</h3><p class="dr-fine">Private to you, reusable on every deal.</p><div class="dr-row">' +
      '<label>Insert a hook <select data-st-insert="hook"><option value="">Choose…</option>' + libHooks.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.body.text) + '</option>'; }).join('') + '</select></label>' +
      '<label>Apply a template <select data-st-insert="template"><option value="">Choose…</option>' + libTpl.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label></div>' +
      '<form data-st-form="template" class="dr-row"><label>Save the beats, shots and CTA as a template <input name="name" maxlength="80" required placeholder="Template name"></label><button class="ccx-btn small ghost" type="submit">Save template</button></form>' +
      (lib.length ? '<ul class="st-lib-list">' + lib.map(function (x) { return '<li data-st-lib="' + esc(x.kind) + '"><span>' + (x.kind === 'hook' ? 'Hook: ' + esc(x.body.text) : 'Template: ' + esc(x.name)) + '</span><button type="button" class="linkbtn" data-st="lib-del" data-id="' + esc(x.id) + '">Remove</button></li>'; }).join('') + '</ul>' : '<p class="ccx-muted">No saved hooks or templates yet.</p>') + '</section>';
    h += '<section data-st-versions><h3>Versions</h3>' + (s.versions.length ? s.versions.map(function (v) {
      var links = v.links || [];
      return '<article class="st-version" data-st-version="' + esc(v.version) + '" data-st-status="' + esc(v.status) + '"><header class="dr-sec"><h4>Version ' + esc(v.version) + (v.label ? ': ' + esc(v.label) : '') + '</h4><p>' + status(v) + ' <span class="ccx-muted">saved ' + esc(when(v.created_at)) + '</span></p></header>' +
        (v.feedback && v.status === 'changes' ? '<p class="st-feedback"><b>Requested by ' + esc(v.decided_by_name || 'the business') + ':</b> ' + esc(v.feedback) + '</p>' : '') +
        (v.status === 'approved' ? '<p class="st-feedback"><b>Approved by ' + esc(v.decided_by_name || 'the business') + '</b> ' + esc(when(v.decided_at)) + '. Filming can start.</p>' : '') +
        '<details><summary>Show this version</summary>' + readOnly(v.body) + '</details>' +
        '<div class="dr-row">' + (v.status === 'private' && !inReview ? '<button type="button" class="ccx-btn small" data-st="share" data-id="' + esc(v.id) + '">Share with ' + esc(ctx.counterparty) + ' for review</button>' : '') +
        '<button type="button" class="ccx-btn small ghost" data-st="restore" data-id="' + esc(v.id) + '">Copy into the draft</button></div>' +
        (v.shared_at ? comments(v, true) +
          '<div class="st-links"><h4>Outside links</h4><p class="dr-fine">For an agency\'s client: a read-only or comment-only link to this version, expiring in 1 to 30 days. The link is shown once.</p>' +
          '<form data-st-form="link" data-version="' + esc(v.id) + '" class="dr-row"><label>Access <select name="mode"><option value="read">Read-only</option><option value="comment">Comment-only</option></select></label>' +
          '<label>Expires in (days) <input name="days" type="number" min="1" max="30" value="7"></label><button class="ccx-btn small ghost" type="submit">Create link</button></form>' +
          '<div data-st-newlink></div>' +
          (links.length ? '<ul class="st-link-list">' + links.map(function (l) {
            return '<li data-st-link="' + (l.active ? 'active' : 'inactive') + '">' + (l.mode === 'read' ? 'Read-only' : 'Comment-only') + ' · created ' + esc(when(l.created_at)) + ' · ' +
              (l.revoked_at ? 'revoked' : l.active ? 'expires ' + esc(when(l.expires_at)) : 'expired') +
              (l.active ? ' <button type="button" class="linkbtn" data-st="revoke" data-id="' + esc(l.id) + '">Revoke</button>' : '') + '</li>';
          }).join('') + '</ul>' : '') + '</div>' : '') + '</article>';
    }).join('') : '<p class="ccx-muted" data-st-none>No versions yet. Save the draft as a version, then share it for review.</p>') + '</section>';
    return h;
  }

  function businessView(s, ctx) {
    var h = '<p class="dr-fine">' + esc(ctx.counterparty) + '\'s working draft stays private. You see only versions they share. Concept rounds used: ' +
      esc(s.rounds_used) + ' of ' + esc(s.round_cap) + ' (the agreed revisions plus one).</p>';
    if (!s.versions.length) return h + '<p class="ccx-muted" data-st-none>No concept shared yet.</p>';
    return h + s.versions.map(function (v) {
      return '<article class="st-version" data-st-version="' + esc(v.version) + '" data-st-status="' + esc(v.status) + '"><header class="dr-sec"><h4>Concept version ' + esc(v.version) + (v.label ? ': ' + esc(v.label) : '') + '</h4><p>' + status(v) + ' <span class="ccx-muted">shared ' + esc(when(v.shared_at)) + '</span></p></header>' +
        readOnly(v.body) + (v.feedback ? '<p class="st-feedback"><b>' + (v.status === 'approved' ? 'Approval note' : 'Changes requested') + ' (' + esc(v.decided_by_name || '') + '):</b> ' + esc(v.feedback) + '</p>' : '') +
        comments(v, s.can_review) +
        (v.status === 'review' && s.can_review ? '<form data-st-form="decide" data-version="' + esc(v.id) + '" class="st-decide"><label for="st-fb-' + esc(v.version) + '">Feedback (required to request changes)</label>' +
          '<textarea id="st-fb-' + esc(v.version) + '" name="feedback" rows="2" maxlength="2000"></textarea><div class="dr-row">' +
          '<button class="ccx-btn small" type="submit" data-st-submit="approve">Approve concept</button><button class="ccx-btn small ghost" type="submit" data-st-submit="changes">Request changes</button></div></form>' : '') +
        '</article>';
    }).join('');
  }

  function readDraft(f) {
    return { deliverable: f.elements.deliverable.value, hooks: Array.prototype.map.call(f.querySelectorAll('[name="hook"]'), function (t) { return t.value; }),
      beats: lines(f.elements.beats.value), shots: lines(f.elements.shots.value), cta: f.elements.cta.value,
      captions: f.elements.captions.value, onScreen: f.elements.onScreen.value, notes: f.elements.notes.value };
  }

  function mount(el, ctx) {
    if (!el) return Promise.resolve();
    el.setAttribute('aria-busy', 'true');
    return rpc('my_concept_studio', { target_brief: ctx.brief, target_creator: ctx.creator }).then(function (s) {
      el.removeAttribute('aria-busy');
      el.innerHTML = '<header class="dr-sec"><h2 id="stLive">Studio</h2><p>Plan the concept before filming: hooks, beats, shots and copy, reviewed by both sides.</p></header>' +
        '<p class="dr-err" role="alert" data-st-err></p><p class="st-ok" role="status" data-st-ok></p>' +
        (s.side === 'creator' ? creatorView(s, ctx) : businessView(s, ctx));
      el.setAttribute('data-st-ready', s.side);
      bind(el, ctx, s);
    }, function (e) {
      el.removeAttribute('aria-busy');
      el.innerHTML = '<header class="dr-sec"><h2 id="stLive">Studio</h2></header><p class="dr-err" data-st-unavailable>' + esc(e.message) + '</p>';
    });
  }

  function bind(el, ctx, s) {
    var err = el.querySelector('[data-st-err]'), okEl = el.querySelector('[data-st-ok]');
    function run(p, msg, keep) {
      err.textContent = '';
      return Promise.resolve().then(p).then(function (r) {
        if (keep) { okEl.textContent = msg; return r; }
        return mount(el, ctx).then(function () { var o = el.querySelector('[data-st-ok]'); if (o && msg) o.textContent = msg; return r; });
      }, function (e) { err.textContent = e.message; err.scrollIntoView({ block: 'center' }); });
    }
    var f = el.querySelector('[data-st-form="draft"]');
    function saveDraft() { return rpc('save_concept_draft', { target_brief: ctx.brief, draft: readDraft(f) }); }
    el.addEventListener('input', function (e) {
      if (e.target.hasAttribute('data-st-count')) { var c = e.target.parentNode.querySelector('.dr-counter'); if (c) c.textContent = counter(e.target.value); }
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-st]'); if (!b) return;
      var k = b.getAttribute('data-st'), id = b.getAttribute('data-id');
      if (k === 'hook-add') {
        var ol = el.querySelector('.st-hooks ol'), n = ol.children.length;
        if (n >= 6) return;
        var li = document.createElement('li');
        li.innerHTML = '<label for="st-hook-' + n + '">Hook ' + String.fromCharCode(65 + n) + '</label><textarea id="st-hook-' + n + '" name="hook" rows="2" maxlength="220" data-st-count></textarea>' +
          '<p class="dr-counter" aria-live="polite">' + esc(counter('')) + '</p>';
        ol.appendChild(li); li.querySelector('textarea').focus();
        if (n + 1 >= 6) b.hidden = true;
        return;
      }
      if (k === 'hook-save') { var t = f.querySelectorAll('[name="hook"]')[+b.getAttribute('data-i')]; run(function () { return rpc('save_library_item', { item_kind: 'hook', item_name: '', item_body: { text: t.value }, item_tags: '' }); }, 'Hook saved to your library.'); }
      if (k === 'lib-del') run(function () { return rpc('delete_library_item', { target_item: id }); }, 'Removed from your library.');
      if (k === 'share') run(function () { return rpc('share_concept_version', { target_version: id }); }, 'Shared. ' + ctx.counterparty + ' can now review it.');
      if (k === 'restore') run(function () { return rpc('restore_concept_version', { target_version: id }); }, 'Copied into the working draft.');
      if (k === 'revoke') run(function () { return rpc('revoke_concept_link', { target_link: id }); }, 'Link revoked. It stops working immediately.');
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-st-insert]'), function (sel) {
      sel.addEventListener('change', function () {
        if (!sel.value) return;
        var item = (s.library || []).filter(function (x) { return x.id === sel.value; })[0], d = readDraft(f);
        if (sel.getAttribute('data-st-insert') === 'hook') { var i = d.hooks.findIndex(function (x) { return !String(x).trim(); }); if (i >= 0) d.hooks[i] = item.body.text; else if (d.hooks.length < 6) d.hooks.push(item.body.text); }
        else { d.beats = item.body.beats.slice(); d.shots = item.body.shots.slice(); if (item.body.cta) d.cta = item.body.cta; }
        run(function () { return rpc('save_concept_draft', { target_brief: ctx.brief, draft: d }); }, sel.getAttribute('data-st-insert') === 'hook' ? 'Hook inserted.' : 'Template applied.');
      });
    });
    el.addEventListener('submit', function (e) {
      var form = e.target.closest('[data-st-form]'); if (!form) return;
      e.preventDefault();
      var kind = form.getAttribute('data-st-form'), btn = e.submitter && e.submitter.getAttribute('data-st-submit');
      if (kind === 'draft') {
        if (btn === 'version') run(function () { return saveDraft().then(function () { return rpc('save_concept_version', { target_brief: ctx.brief, version_label: form.elements.label.value }); }); },
          'Saved as a new version. It stays private until you share it.');
        else run(saveDraft, 'Draft saved.');
      }
      if (kind === 'template') run(function () { return rpc('save_library_item', { item_kind: 'template', item_name: form.elements.name.value, item_body: readDraft(f), item_tags: '' }); }, 'Template saved to your library.');
      if (kind === 'comment') run(function () { return rpc('add_concept_comment', { target_version: form.getAttribute('data-version'), comment_field: form.elements.field.value, comment_body: form.elements.body.value }); }, 'Comment added.');
      if (kind === 'decide') run(function () { return rpc('decide_concept', { target_version: form.getAttribute('data-version'), approve: btn !== 'changes', decision_feedback: form.elements.feedback.value }); },
        btn === 'changes' ? 'Changes requested. The creator has been notified.' : 'Concept approved. The creator has been notified.');
      if (kind === 'link') {
        var box = form.parentNode.querySelector('[data-st-newlink]');
        rpc('create_concept_link', { target_version: form.getAttribute('data-version'), link_mode: form.elements.mode.value, valid_days: Number(form.elements.days.value) || 7 }).then(function (l) {
          var url = new URL('concept.html', location.href.split('#')[0]).href + '#t=' + l.token;
          mount(el, ctx).then(function () {
            var nb = el.querySelector('[data-st-form="link"][data-version="' + form.getAttribute('data-version') + '"]');
            nb = nb && nb.parentNode.querySelector('[data-st-newlink]');
            if (nb) nb.innerHTML = '<label>Copy this link now (it is shown once) <input readonly data-st-url value="' + esc(url) + '"></label><p class="dr-fine">' + (l.mode === 'read' ? 'Read-only' : 'Comment-only') + ', expires ' + esc(when(l.expires_at)) + '.</p>';
            var inp = nb && nb.querySelector('input'); if (inp) { inp.focus(); inp.select(); }
          });
        }, function (x) { err.textContent = x.message; if (box) box.textContent = ''; });
      }
    });
  }

  root.StudioLive = { mount: mount, counter: counter };
})(window);
