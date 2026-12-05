/* Free applying check for platform staff — js/free-applying-live.js (HC-16.01)
 *
 * Mounted by js/admin-live.js for admins and moderators. free_applying_audit() re-checks the platform
 * role on the server and inspects the live schema: no plan, subscription or boost tables; no plan or
 * ranking column on applications; no function that reads or writes applications mentions plans, tiers,
 * premium, priority or boosts; applied time is fixed by the server; applicants are listed first come,
 * first seen. Read only. */
(function (root) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mount(wrap, client, role) {
    var anchor = wrap.querySelector('#live-overview');
    if (!anchor || !client || !role) return Promise.resolve();
    anchor.insertAdjacentHTML('afterend', '<section class="admin-section" id="live-free-apply" aria-labelledby="live-free-apply-title">' +
      '<h2 id="live-free-apply-title"><i class="ch-ico i-check" aria-hidden="true"></i>Free applying check</h2>' +
      '<p class="admin-section-intro">Applying to briefs is free for every creator, and no plan can change who may apply or the order brands see applicants in (oldest first). These checks run on the live database each time this page opens.</p>' +
      '<p class="admin-count" id="live-free-apply-msg" role="status">Checking…</p>' +
      '<div class="admin-table-wrap"><table class="admin-table" id="live-free-apply-table"><thead><tr><th scope="col">Check</th><th scope="col">Result</th><th scope="col">Detail</th></tr></thead><tbody></tbody></table></div></section>');
    var el = wrap.querySelector('#live-free-apply'), msg = el.querySelector('#live-free-apply-msg');
    return client.rpc('free_applying_audit', {}).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      var rows = r.data || [], bad = rows.filter(function (c) { return !c.ok; }).length;
      el.querySelector('tbody').innerHTML = rows.map(function (c) {
        return '<tr data-free-check="' + (c.ok ? 'ok' : 'fail') + '"><td>' + esc(c.check_name) + '</td><td>' + (c.ok ? 'Pass' : '<b class="admin-live-error">Fail</b>') + '</td><td>' + esc(c.detail) + '</td></tr>';
      }).join('');
      msg.textContent = bad ? bad + ' of ' + rows.length + ' checks failed. Applying may no longer be free or first come, first seen.' : 'All ' + rows.length + ' checks pass.';
      msg.classList.toggle('admin-live-error', !!bad);
      el.setAttribute('data-free-ready', bad ? 'fail' : 'ok');
    }).catch(function (e) { msg.textContent = 'Check did not run: ' + e.message; msg.classList.add('admin-live-error'); el.setAttribute('data-free-ready', 'error'); });
  }
  root.CH_FREE_APPLY = { mount: mount };
})(window);
