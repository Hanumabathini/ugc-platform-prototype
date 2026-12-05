/* Brief moderation for platform staff — js/brief-moderation-live.js (competitor-study item 2, HC-15)
 *
 * Mounted by js/admin-live.js for admins and moderators. A flag is private to platform staff:
 * it never hides, holds or blocks a brief (publishing stays instant). admin_briefs,
 * admin_flag_brief and admin_clear_brief_flag re-check the platform role on the server and write
 * audit events. Admins can also change the low-budget hint threshold (admin_set_low_budget_hint);
 * that number only drives the soft "Briefs at this budget get fewer applicants" hint. */
(function (root) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(minor, cur) { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD' }).format(Number(minor) / 100); } catch (e) { return (Number(minor) / 100).toFixed(2) + ' ' + (cur || ''); } }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
  function comp(b) {
    if (b.compensation === 'product') return 'Product only: ' + (b.product_details || '');
    if (b.compensation === 'unpaid') return 'Unpaid';
    return money(b.budget_minor, b.currency) + (b.deliverable_count > 1 ? ' for ' + b.deliverable_count : '') + (b.product_details ? ' + product' : '');
  }

  function section(isAdmin) {
    return '<section class="admin-section" id="live-briefs" aria-labelledby="live-briefs-title">' +
      '<h2 id="live-briefs-title"><i class="ch-ico i-flag" aria-hidden="true"></i>Briefs</h2>' +
      '<p class="admin-section-intro">Every brief, newest first, flagged ones on top. A flag is a private note for platform staff: it never hides or blocks a brief, and the brand is not told. Free, product-only and unpaid briefs are allowed. Every flag and clear is in the audit log.</p>' +
      (isAdmin ? '<form class="admin-filters" id="live-briefs-hint"><label class="admin-field">Low-budget hint below (per video, in the brief\u2019s currency)<input name="floor" id="live-briefs-floor" type="number" min="0" step="0.01" required></label>' +
        '<label class="admin-field admin-field-grow">Note (recorded)<input name="note" id="live-briefs-floor-note" required minlength="3" maxlength="300" autocomplete="off"></label><button type="submit" class="admin-btn">Save threshold</button></form>' :
        '<p class="admin-count" id="live-briefs-floor-ro"></p>') +
      '<form class="admin-filters" id="live-briefs-form" role="search"><label class="admin-field admin-field-grow">Search briefs<input type="search" name="q" id="live-briefs-q" placeholder="Title, brand or brief ID" autocomplete="off"></label>' +
      '<label class="admin-field"><span><input type="checkbox" id="live-briefs-flagged"> Flagged only</span></label><button type="submit" class="admin-btn">Search</button></form>' +
      '<p class="admin-count" id="live-briefs-msg" role="status"></p>' +
      '<div class="admin-table-wrap"><table class="admin-table" id="live-briefs-table"><thead><tr><th scope="col">Brief</th><th scope="col">Brand</th><th scope="col">Pay</th><th scope="col">Status</th><th scope="col">Applicants</th><th scope="col">Posted</th><th scope="col">Flag</th></tr></thead><tbody id="live-briefs-tbody"></tbody></table></div></section>';
  }
  function row(b) {
    var flag = b.flagged
      ? '<span class="admin-flagged" data-brief-flagged><i class="ch-ico i-flag" aria-hidden="true"></i>Flagged ' + esc(day(b.flagged_at)) + ': ' + esc(b.flag_reason) + '</span> <button type="button" class="admin-btn" data-brief-clear="' + esc(b.brief_id) + '">Clear flag</button>'
      : '<form data-brief-flag="' + esc(b.brief_id) + '" class="admin-inline"><label class="admin-field">Reason<input name="reason" required minlength="3" maxlength="500" autocomplete="off"></label><button type="submit" class="admin-btn">Flag</button></form>';
    return '<tr data-brief-row="' + esc(b.brief_id) + '"><td>' + esc(b.title) + '</td><td>' + esc(b.org_name) + (b.org_website ? '<br><a href="' + esc(b.org_website) + '" rel="noopener nofollow" target="_blank">' + esc(b.org_website) + '</a>' : '<br><span class="admin-muted">No website</span>') + '</td>' +
      '<td>' + esc(comp(b)) + '</td><td>' + esc(b.status) + '</td><td>' + esc(b.applicants) + '</td><td>' + esc(day(b.created_at)) + '</td><td>' + flag + '</td></tr>';
  }

  function mount(wrap, client, role) {
    var anchor = wrap.querySelector('#live-moderation');
    if (!anchor || !client) return Promise.resolve();
    var isAdmin = role === 'admin';
    anchor.insertAdjacentHTML('afterend', section(isAdmin));
    var nav = wrap.querySelector('.admin-sections a[href="#live-moderation"]');
    if (nav) nav.insertAdjacentHTML('afterend', '<a href="#live-briefs">Briefs</a>');
    var el = wrap.querySelector('#live-briefs'), msg = el.querySelector('#live-briefs-msg');
    function rpc(name, args) { return client.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; }); }
    function say(t, bad) { msg.textContent = t; msg.classList.toggle('admin-live-error', !!bad); }
    function settings() {
      return rpc('admin_brief_settings').then(function (r) {
        var s = (r && r[0]) || {}; var v = Number(s.low_budget_per_deliverable_minor) / 100;
        var f = el.querySelector('#live-briefs-floor'); if (f) f.value = String(v);
        var ro = el.querySelector('#live-briefs-floor-ro'); if (ro) ro.textContent = 'Low-budget hint shows below ' + v + ' per video (admins can change this).';
      });
    }
    function load() {
      el.removeAttribute('data-briefs-ready');
      return rpc('admin_briefs', { only_flagged: el.querySelector('#live-briefs-flagged').checked, search: el.querySelector('#live-briefs-q').value.trim() || null, page_offset: 0, page_size: 100 }).then(function (list) {
        list = list || [];
        el.querySelector('#live-briefs-tbody').innerHTML = list.map(row).join('') || '<tr><td colspan="7">No briefs match.</td></tr>';
        if (!msg.classList.contains('admin-live-error') && !msg.getAttribute('data-keep')) say(list.length ? (list[0].total_count + ' brief' + (Number(list[0].total_count) === 1 ? '' : 's') + (list.filter(function (b) { return b.flagged; }).length ? ', ' + list.filter(function (b) { return b.flagged; }).length + ' flagged on this page' : '') + '.') : 'No briefs match.');
        msg.removeAttribute('data-keep');
        el.setAttribute('data-briefs-ready', '1');
      }).catch(function (e) { say(e.message, true); el.setAttribute('data-briefs-ready', 'error'); });
    }
    el.addEventListener('submit', function (ev) {
      var f = ev.target; ev.preventDefault(); msg.classList.remove('admin-live-error');
      if (f.id === 'live-briefs-form') { load(); return; }
      if (f.id === 'live-briefs-hint') {
        var cents = Math.round(parseFloat(f.floor.value) * 100);
        rpc('admin_set_low_budget_hint', { new_minor: cents, change_note: f.note.value.trim() })
          .then(function () { f.note.value = ''; say('Threshold saved. Brands see the hint below this amount per video.'); msg.setAttribute('data-keep', '1'); return settings(); })
          .catch(function (e) { say(e.message, true); });
        return;
      }
      var id = f.getAttribute('data-brief-flag');
      if (id) {
        f.querySelector('button').disabled = true;
        rpc('admin_flag_brief', { target_brief: id, flag_reason: f.reason.value.trim() })
          .then(function () { say('Brief flagged. It stays open; only platform staff see the flag.'); msg.setAttribute('data-keep', '1'); return load(); })
          .catch(function (e) { f.querySelector('button').disabled = false; say(e.message, true); });
      }
    });
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-brief-clear]') : null; if (!b) return;
      b.disabled = true; msg.classList.remove('admin-live-error');
      rpc('admin_clear_brief_flag', { target_brief: b.getAttribute('data-brief-clear'), note: null })
        .then(function () { say('Flag cleared.'); msg.setAttribute('data-keep', '1'); return load(); })
        .catch(function (e) { b.disabled = false; say(e.message, true); });
    });
    return Promise.all([settings().catch(function (e) { say(e.message, true); }), load()]);
  }
  root.CH_BRIEF_MOD = { mount: mount };
})(window);
