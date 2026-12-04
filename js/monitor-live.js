/* Operational monitoring for platform admins — js/monitor-live.js (HC-15.10, HC-19.06)
 *
 * Mounted by js/admin-live.js for the admin role only; admin_monitoring() re-checks the role on
 * the server. Everything shown comes from real sources:
 *   - a live probe from this browser (public.health_check through the API, Supabase Auth health),
 *   - the scheduled "Health check" GitHub Actions runs (public API of this public repository),
 *   - admin_monitoring(hours): database and storage size, signups, activity, refusals recorded by
 *     the app (js/auth-client.js logs API errors with log_client_refusal), rate-limit hits and
 *     accounts at a limit now, moderation escalations, suspensions and support access.
 * Nothing here runs in the signed-out demo. */
(function (root) {
  'use strict';
  var REPO = 'Hanumabathini/ugc-platform-prototype';
  var FREE_DB = 500 * 1024 * 1024, FREE_STORAGE = 1024 * 1024 * 1024; // Supabase Free plan quotas
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function mb(b) { return b == null ? 'unknown' : (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB'; }
  function pct(b, cap) { return b == null ? '' : ' (' + Math.round(100 * b / cap) + '% of the Free plan ' + (cap >= 1073741824 ? '1 GB' : '500 MB') + ')'; }
  function stat(n, l, tone) { return '<div class="admin-live-stat' + (tone ? ' ' + tone : '') + '"><span class="admin-live-stat-n">' + esc(n) + '</span><span class="admin-live-stat-l">' + esc(l) + '</span></div>'; }
  var KIND = { rate_limit: 'Rate limit', permission: 'Not allowed', validation: 'Invalid input', not_found: 'Not found', refused: 'Refused by a rule', session: 'Session ended', network: 'Network', other: 'Other' };
  var LIMIT = { messages: 'Messages', briefs: 'Deals posted', invitations: 'Creator invitations', applications: 'Applications', org_email_invitations: 'Team invitations', post_reports: 'Feed reports' };

  function section() {
    return '<section class="admin-section" id="live-monitor" aria-labelledby="live-monitor-title">' +
      '<h2 id="live-monitor-title">Monitoring</h2>' +
      '<p class="admin-section-intro">Health and activity from real data: a live check from this browser, the scheduled health checks, and counts from the shared database. Refusals are API errors the app showed to signed-in people (at most 60 per account per hour are kept, for 30 days); test accounts appear here too.</p>' +
      '<div class="admin-filters"><label class="admin-field">Window<select id="live-monitor-hours"><option value="24">Last 24 hours</option><option value="168">Last 7 days</option><option value="720">Last 30 days</option></select></label>' +
      '<button type="button" class="admin-btn" id="live-monitor-refresh">Refresh</button></div>' +
      '<p class="admin-count" id="live-monitor-msg" role="status"></p>' +
      '<div id="live-monitor-body"></div></section>';
  }

  function probe(client) {
    var t0 = Date.now(), cfg = root.CH_AUTH_CONFIG || {};
    var db = client.rpc('health_check').then(function (r) { return { ok: !r.error && r.data && r.data.ok, ms: Date.now() - t0, detail: r.error ? r.error.message : 'latest migration ' + (r.data.latest_migration || 'unknown') }; },
      function (e) { return { ok: false, ms: Date.now() - t0, detail: e.message }; });
    var t1 = Date.now();
    var auth = (cfg.url ? fetch(cfg.url + '/auth/v1/health', { headers: { apikey: cfg.publishableKey } }) : Promise.reject(new Error('no project URL')))
      .then(function (r) { return { ok: r.ok, ms: Date.now() - t1, detail: 'HTTP ' + r.status }; }, function (e) { return { ok: false, ms: Date.now() - t1, detail: e.message }; });
    return Promise.all([db, auth]);
  }
  function scheduled() {
    return fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/health-check.yml/runs?per_page=8', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { if (!r.ok) throw new Error('GitHub answered HTTP ' + r.status); return r.json(); })
      .then(function (j) { return j.workflow_runs || []; });
  }

  function draw(m, live, runs, runsErr) {
    var h = '', act = m.activity || {}, ref = m.refusals || {}, rl = m.rate_limits || {}, mod = m.moderation || {}, acc = m.accounts || {}, hl = m.health || {};
    var win = m.window_hours === 24 ? 'last 24 hours' : m.window_hours === 168 ? 'last 7 days' : 'last ' + Math.round(m.window_hours / 24) + ' days';
    // health
    var okRuns = runs.filter(function (r) { return r.conclusion === 'success'; }).length;
    h += '<h3>Health</h3><ul class="admin-live-health" data-monitor-health>' +
      '<li data-monitor-probe="db" class="' + (live[0].ok ? 'ok' : 'bad') + '"><b>' + (live[0].ok ? 'OK' : 'FAIL') + '</b> Database through the API, ' + esc(live[0].ms) + ' ms, ' + esc(live[0].detail) + '</li>' +
      '<li data-monitor-probe="auth" class="' + (live[1].ok ? 'ok' : 'bad') + '"><b>' + (live[1].ok ? 'OK' : 'FAIL') + '</b> Supabase Auth, ' + esc(live[1].ms) + ' ms, ' + esc(live[1].detail) + '</li>' +
      '<li>Database size ' + esc(mb(hl.database_bytes)) + esc(pct(hl.database_bytes, FREE_DB)) + '; file storage ' + esc(mb(hl.storage_bytes)) + esc(pct(hl.storage_bytes, FREE_STORAGE)) + ' in ' + esc(hl.storage_objects == null ? '?' : hl.storage_objects) + ' files</li></ul>' +
      '<p class="admin-fineprint" data-monitor-scheduled>' + (runsErr ? 'Scheduled checks could not be read: ' + esc(runsErr) :
        'Scheduled health checks (every 6 hours): ' + okRuns + ' of the last ' + runs.length + ' passed. ' + runs.slice(0, 5).map(function (r) {
          return '<a href="' + esc(r.html_url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.conclusion || r.status) + ', ' + esc(when(r.created_at)) + '</a>';
        }).join(' &middot; ')) + '</p>';
    // signups and activity
    h += '<h3>Accounts and activity, ' + esc(win) + '</h3><div class="admin-live-stats">' +
      stat((m.signups || {}).in_window, 'New accounts') + stat(act.active_accounts, 'Accounts that changed something') + stat(act.posts, 'Feed posts') + stat(act.comments, 'Comments') +
      stat(act.briefs, 'Deals posted') + stat(act.applications, 'Applications') + stat(act.messages, 'Messages') + stat(act.agreements_signed, 'Agreement signatures') +
      stat(act.deliveries, 'Deliveries') + stat(act.uploads, 'Uploads') + stat(act.notifications, 'Notifications') + stat(acc.total, 'Accounts in total') + '</div>';
    var days = (m.signups || {}).by_day || [];
    h += '<details><summary>Signups by day (14 days)</summary><div class="admin-table-wrap"><table class="admin-table" data-monitor-signups><thead><tr><th scope="col">Day</th><th scope="col">Creators</th><th scope="col">Businesses</th></tr></thead><tbody>' +
      days.map(function (d) { return '<tr><td>' + esc(d.day) + '</td><td>' + esc(d.creators) + '</td><td>' + esc(d.businesses) + '</td></tr>'; }).join('') + '</tbody></table></div></details>';
    // refusals
    var kinds = Object.keys(ref.by_kind || {}).sort(function (a, b) { return ref.by_kind[b] - ref.by_kind[a]; });
    h += '<h3>Errors and refusals, ' + esc(win) + '</h3><p data-monitor-refusals="' + esc(ref.total) + '">' + esc(ref.total) + ' from ' + esc(ref.accounts) + (ref.accounts === 1 ? ' account' : ' accounts') +
      (kinds.length ? ': ' + kinds.map(function (k) { return esc(KIND[k] || k) + ' ' + esc(ref.by_kind[k]); }).join(', ') : '') + '.</p>' +
      ((ref.top || []).length ? '<div class="admin-table-wrap"><table class="admin-table" data-monitor-top><thead><tr><th scope="col">Function</th><th scope="col">Kind</th><th scope="col">Count</th><th scope="col">Last</th></tr></thead><tbody>' +
        ref.top.map(function (x) { return '<tr><td><code>' + esc(x.fn) + '</code></td><td>' + esc(KIND[x.kind] || x.kind) + '</td><td>' + esc(x.count) + '</td><td>' + esc(when(x.last)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      ((ref.recent || []).length ? '<details><summary>Latest ' + ref.recent.length + '</summary><ul class="admin-fineprint" data-monitor-recent>' + ref.recent.map(function (x) {
        return '<li>' + esc(when(x.at)) + ' &middot; ' + esc(x.account) + ' &middot; <code>' + esc(x.fn) + '</code> ' + esc(KIND[x.kind] || x.kind) + (x.code ? ' (' + esc(x.code) + ')' : '') + ': ' + esc(x.message) + (x.route ? ' &middot; ' + esc(x.route) : '') + '</li>';
      }).join('') + '</ul></details>' : '');
    // rate limits
    h += '<h3>Rate limits</h3><p>' + esc(rl.hits_reported) + ' rate-limit refusals in the ' + esc(win) + '; ' + esc(rl.accounts_with_overrides) + ' accounts have an admin-set override (the test accounts).</p>' +
      '<div class="admin-table-wrap"><table class="admin-table" data-monitor-limits><thead><tr><th scope="col">Limit</th><th scope="col">Default</th><th scope="col">Accounts at the limit now</th></tr></thead><tbody>' +
      (rl.limits || []).map(function (l) { return '<tr><td>' + esc(LIMIT[l.limit] || l.limit) + '</td><td>' + esc(l['default']) + ' per ' + esc(l.per) + '</td><td>' + esc(l.accounts_at_limit) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    // moderation and access
    h += '<h3>Moderation and access</h3><div class="admin-live-stats">' +
      stat(mod.open_escalations, 'Open escalations', mod.open_escalations ? 'admin-live-stat-alert' : '') + stat(mod.open_severe, 'Open severe escalations', mod.open_severe ? 'admin-live-stat-alert' : '') +
      stat(mod.escalated_in_window, 'Escalated, ' + win) + stat(mod.resolved_in_window, 'Resolved, ' + win) + stat(mod.open_reports, 'Open reports') +
      stat(acc.suspended, 'Suspended accounts') + stat(acc.support_access_active, 'Active support access') + '</div>' +
      (mod.oldest_open ? '<p class="admin-fineprint">Oldest open escalation: ' + esc(when(mod.oldest_open)) + '. Review it in the Moderation queue.</p>' : '');
    return h;
  }

  function mount(wrap, client) {
    var anchor = wrap.querySelector('#live-overview');
    if (!anchor || !client) return;
    anchor.insertAdjacentHTML('afterend', section());
    var nav = wrap.querySelector('.admin-sections a[href="#live-overview"]');
    if (nav) nav.insertAdjacentHTML('afterend', '<a href="#live-monitor">Monitoring</a>');
    var body = wrap.querySelector('#live-monitor-body'), msg = wrap.querySelector('#live-monitor-msg'), sel = wrap.querySelector('#live-monitor-hours'), el = wrap.querySelector('#live-monitor');
    function load() {
      el.removeAttribute('data-monitor-ready');
      msg.textContent = 'Checking…'; msg.classList.remove('admin-live-error');
      var runsErr = '';
      return Promise.all([
        client.rpc('admin_monitoring', { window_hours: Number(sel.value) }).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; }),
        probe(client),
        scheduled().catch(function (e) { runsErr = e.message; return []; })
      ]).then(function (res) {
        body.innerHTML = draw(res[0], res[1], res[2], runsErr);
        msg.textContent = 'Updated ' + when(res[0].generated_at) + '.';
        el.setAttribute('data-monitor-ready', '1');
      }).catch(function (e) { msg.textContent = e.message; msg.classList.add('admin-live-error'); el.setAttribute('data-monitor-ready', 'error'); });
    }
    sel.addEventListener('change', load);
    wrap.querySelector('#live-monitor-refresh').addEventListener('click', load);
    return load();
  }

  root.CH_MONITOR = { mount: mount };
})(window);
