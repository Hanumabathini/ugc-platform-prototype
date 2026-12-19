/* Social account verification queue in the admin console (platform upgrade 6, js/socials-live.js).
 * Mounted by js/admin-live.js for admins and moderators. Each request shows the handle (opens the public profile),
 * the method: the one-time bio code to look for, or the private screenshot (a 5-minute signed link);
 * the creator's self-reported numbers; optional checked numbers; Verify, or Reject with a reason.
 * admin_review_social() re-checks the role, refuses reviewing your own account, notifies the creator and writes the audit log. */
(function (root) {
  'use strict';
  if (root.CH_FEATURES && root.CH_FEATURES.verified_socials === false) return;
  var URLS = { tiktok: 'https://www.tiktok.com/@', instagram: 'https://www.instagram.com/', youtube: 'https://www.youtube.com/@', x: 'https://x.com/', pinterest: 'https://www.pinterest.com/', facebook: 'https://www.facebook.com/' };
  var NAMES = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', x: 'X', pinterest: 'Pinterest', facebook: 'Facebook' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function section() {
    return '<section class="admin-section" id="live-socials" aria-labelledby="live-socials-title"><h2 id="live-socials-title">Social verification</h2>' +
      '<p class="admin-section-intro">Creators ask for a Verified badge on a social handle. For a <strong>bio code</strong>, open the account and check the code is in its bio. For a <strong>screenshot</strong>, check it shows that handle while signed in. Enter the follower count and engagement only if the proof shows them; otherwise the creator\u2019s numbers stay marked self-reported. There is no platform API check yet.</p>' +
      '<p class="admin-count" id="live-socials-msg" role="status"></p><ul class="admin-live-queue" id="live-socials-list"></ul></section>';
  }
  function item(s) {
    var url = (URLS[s.platform] || '#') + encodeURIComponent(s.handle) + (/instagram|pinterest/.test(s.platform) ? '/' : '');
    var proof = s.method === 'bio_code'
      ? '<p>Look for <code data-soc-code>' + esc(s.bio_code) + '</code> in the bio.</p>'
      : '<p><button type="button" class="admin-btn" data-soc-shot="' + esc(s.id) + '" data-path="' + esc(s.proof_path) + '">Open the screenshot</button></p>';
    return '<li class="admin-live-item" data-soc="' + esc(s.id) + '"><p><strong>' + esc(s.creator_name) + '</strong> · ' + esc(NAMES[s.platform] || s.platform) +
      ' <a href="' + esc(url) + '" target="_blank" rel="noopener nofollow noreferrer">@' + esc(s.handle) + '</a> · asked ' + esc(when(s.requested_at)) + '</p>' + proof +
      '<p class="admin-fineprint">Creator says: ' + (s.followers != null ? esc(Number(s.followers).toLocaleString()) + ' followers' : 'no follower count') + (s.engagement_pct != null ? ', ' + esc(Number(s.engagement_pct)) + '% engagement' : '') + '</p>' +
      '<form class="admin-live-inline" data-soc-form="' + esc(s.id) + '"><label class="admin-field">Checked followers<input name="followers" type="number" min="0" step="1" placeholder="Only if shown"></label>' +
      '<label class="admin-field">Checked engagement %<input name="engagement" type="number" min="0" max="100" step="0.01" placeholder="Only if shown"></label>' +
      '<label class="admin-field">Reason (to reject)<input name="note" maxlength="500" placeholder="What is missing"></label>' +
      '<button type="submit" class="admin-btn" value="approve">Verify</button> <button type="submit" class="admin-btn" value="reject">Reject</button></form></li>';
  }
  function mount(wrap, client, role) {
    var anchor = wrap.querySelector('#live-moderation');
    if (!anchor || !client) return Promise.resolve();
    anchor.insertAdjacentHTML('afterend', section());
    var nav = wrap.querySelector('.admin-sections a[href="#live-moderation"]');
    if (nav) nav.insertAdjacentHTML('afterend', '<a href="#live-socials">Socials</a>');
    var el = wrap.querySelector('#live-socials'), msg = el.querySelector('#live-socials-msg'), list = el.querySelector('#live-socials-list');
    function say(t, bad) { msg.textContent = t; msg.classList.toggle('admin-live-error', !!bad); }
    function rpc(n, a) { return client.rpc(n, a || {}).then(function (r) { if (r.error) throw new Error(r.error.message || 'Request failed.'); return r.data; }); }
    function load() {
      return rpc('admin_social_queue', { queue_status: 'pending' }).then(function (rows) {
        rows = rows || []; list.innerHTML = rows.map(item).join('');
        if (!msg.getAttribute('data-keep')) say(rows.length ? rows.length + ' waiting for review.' : 'Nothing waiting.');
        msg.removeAttribute('data-keep');
      }).catch(function (e) { say(e.message, true); });
    }
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-soc-shot]'); if (!b) return;
      b.disabled = true;
      client.storage.from('social-proofs').createSignedUrl(b.getAttribute('data-path'), 300).then(function (r) {
        b.disabled = false;
        if (r.error || !r.data) { say((r.error && r.error.message) || 'Could not open the screenshot.', true); return; }
        var u = r.data.signedUrl || r.data.signedURL;
        b.insertAdjacentHTML('afterend', ' <a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" data-soc-link>Screenshot (link works for 5 minutes)</a>');
        b.remove();
      });
    });
    el.addEventListener('submit', function (ev) {
      var f = ev.target; if (!f.matches('[data-soc-form]')) return;
      ev.preventDefault();
      var approve = !ev.submitter || ev.submitter.value === 'approve';
      var g = function (n) { return String(f.elements[n].value || '').trim(); };
      if (!approve && g('note').length < 3) { say('Say what is missing before rejecting (3 characters or more).', true); return; }
      Array.prototype.forEach.call(f.querySelectorAll('button'), function (x) { x.disabled = true; });
      rpc('admin_review_social', { target_social: f.getAttribute('data-soc-form'), approve: approve, note: g('note') || null,
        checked_followers: approve && g('followers') !== '' ? parseInt(g('followers'), 10) : null,
        checked_engagement: approve && g('engagement') !== '' ? parseFloat(g('engagement')) : null })
        .then(function (st) { say(st === 'verified' ? 'Verified. The creator was notified.' : 'Rejected. The creator was told why.'); msg.setAttribute('data-keep', '1'); return load(); })
        .catch(function (e) { Array.prototype.forEach.call(f.querySelectorAll('button'), function (x) { x.disabled = false; }); say(e.message, true); });
    });
    return load();
  }
  root.CH_SOCIAL_REVIEW = { mount: mount };
})(window);
