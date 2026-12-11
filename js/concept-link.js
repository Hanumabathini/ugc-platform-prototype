/* Shared concept page (HC-09.08): concept.html#t=<token>
 *
 * No sign-in. The token is the credential: it sits in the URL fragment (never sent to the web
 * server or in Referer headers) and is checked on the database by concept_by_link(), which
 * stores only a SHA-256 hash and refuses revoked or expired links. Comment-only links can add
 * a named comment through comment_by_link(). */
(function () {
  'use strict';
  var cfg = window.CH_AUTH_CONFIG || {};
  var box = document.getElementById('concept');
  var FIELDS = { general: 'General', hooks: 'Hooks', beats: 'Script beats', shots: 'Shot list', cta: 'Call to action', captions: 'Captions', onScreen: 'On-screen text' };
  var token = (/[#&]t=([0-9a-f]{64})/i.exec(location.hash) || [])[1] || '';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function rpc(name, args) {
    return fetch(cfg.url + '/rest/v1/rpc/' + name, { method: 'POST', cache: 'no-store',
      headers: { apikey: cfg.publishableKey, 'content-type': 'application/json' }, body: JSON.stringify(args) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.message) || 'Request failed.'); return j; }); });
  }
  function list(title, items) { return items && items.length ? '<h3>' + esc(title) + '</h3><ol>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : ''; }
  function text(title, t) { return t ? '<h3>' + esc(title) + '</h3><p>' + esc(t).replace(/\n/g, '<br>') + '</p>' : ''; }
  function fail(msg) { box.innerHTML = '<div class="card" data-concept-error><h2>This link cannot be opened</h2><p>' + esc(msg) + '</p><p class="muted">Ask the creator for a new link.</p></div>'; }

  function render(c) {
    var b = c.body || {};
    var h = '<article class="card st-shared" data-concept-mode="' + esc(c.mode) + '"><p class="muted">' + esc(c.creator) + ' for ' + esc(c.business) + ' · ' + esc(c.title) +
      ' · <span data-concept-expires>link expires ' + esc(when(c.expires_at)) + '</span>' + (c.mode === 'read' ? ' · read-only' : ' · you can comment') + '</p>' +
      '<h2>Concept version ' + esc(c.version) + (c.label ? ': ' + esc(c.label) : '') + '</h2>' +
      (b.deliverable ? '<p><b>For:</b> ' + esc(b.deliverable) + '</p>' : '') +
      (b.hooks && b.hooks.length ? '<h3>Hooks to test</h3><ol>' + b.hooks.map(function (x, i) { return '<li><b>Hook ' + String.fromCharCode(65 + i) + ':</b> ' + esc(x) + '</li>'; }).join('') + '</ol>' : '') +
      list('Script beats', b.beats) + list('Shot list', b.shots) + text('Call to action', b.cta) + text('Captions', b.captions) + text('On-screen text', b.onScreen) + '</article>';
    if (c.mode === 'comment') {
      h += '<section class="card" data-concept-comments><h2>Comments</h2>' + (c.comments.length ? '<ul class="list">' + c.comments.map(function (x) {
        return '<li><span><b>' + esc(x.author) + '</b> on ' + esc(FIELDS[x.field] || 'General') + ': ' + esc(x.body) + '<br><span class="small muted">' + esc(when(x.created_at)) + '</span></span></li>';
      }).join('') + '</ul>' : '<p class="muted">No comments yet.</p>') +
        '<form id="concept-comment" class="stack"><label for="cc-name">Your name</label><input id="cc-name" name="name" required maxlength="80" autocomplete="name">' +
        '<label for="cc-field">About</label><select id="cc-field" name="field">' + Object.keys(FIELDS).map(function (k) { return '<option value="' + k + '">' + esc(FIELDS[k]) + '</option>'; }).join('') + '</select>' +
        '<label for="cc-body">Comment</label><textarea id="cc-body" name="body" required maxlength="2000" rows="3"></textarea>' +
        '<p class="small muted">The creator and the business can read your comment and your name.</p>' +
        '<p><button class="btn" type="submit">Add comment</button></p><p class="small" role="alert" data-concept-err></p></form></section>';
    }
    box.innerHTML = h;
    var f = document.getElementById('concept-comment');
    if (f) f.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = f.querySelector('[data-concept-err]'); err.textContent = '';
      rpc('comment_by_link', { token: token, guest: f.elements.name.value, comment_field: f.elements.field.value, comment_body: f.elements.body.value })
        .then(load, function (x) { err.textContent = x.message; });
    });
  }
  function load() {
    if (!token) { fail('This link is incomplete. Copy the whole link the creator sent.'); return; }
    if (!cfg.url || !cfg.publishableKey) { fail('CreatorsHire is not configured on this site.'); return; }
    rpc('concept_by_link', { token: token }).then(render, function (e) { fail(e.message); });
  }
  load();
})();
