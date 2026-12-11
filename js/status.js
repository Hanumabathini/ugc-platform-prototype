/* CreatorsHire status page (HC-19.06): public, read-only checks from the browser. */
(function () {
  'use strict';
  var cfg = window.CH_AUTH_CONFIG || {};
  var list = document.getElementById('status-list');
  var summary = document.getElementById('status-summary');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function timed(url, init) {
    var t0 = performance.now();
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 15000);
    init = init || {}; init.signal = ctl.signal; init.cache = 'no-store';
    return fetch(url, init).then(function (r) {
      clearTimeout(timer);
      return r.text().then(function (text) { return { status: r.status, text: text, ms: Math.round(performance.now() - t0) }; });
    });
  }
  var checks = [
    { name: 'Website', run: function () {
      return timed('index.html?status=' + Date.now()).then(function (r) { if (r.status !== 200) throw new Error('HTTP ' + r.status); return r; });
    } },
    { name: 'Sign-in service', run: function () {
      return timed(cfg.url + '/auth/v1/health', { headers: { apikey: cfg.publishableKey } }).then(function (r) { if (r.status !== 200) throw new Error('HTTP ' + r.status); return r; });
    } },
    { name: 'Database', run: function () {
      return timed(cfg.url + '/rest/v1/rpc/health_check', { method: 'POST', headers: { apikey: cfg.publishableKey, 'content-type': 'application/json' }, body: '{}' })
        .then(function (r) { if (r.status !== 200 || !JSON.parse(r.text).ok) throw new Error('HTTP ' + r.status); r.note = 'schema ' + (JSON.parse(r.text).latest_migration || 'unknown'); return r; });
    } }
  ];
  function run() {
    summary.textContent = 'Checking…';
    list.innerHTML = checks.map(function (c, i) { return '<li class="card status-item" data-status-check="' + i + '"><strong>' + esc(c.name) + '</strong> <span class="tag">Checking</span></li>'; }).join('');
    var failed = 0;
    Promise.all(checks.map(function (c, i) {
      var li = list.querySelector('[data-status-check="' + i + '"]');
      return c.run().then(function (r) {
        li.setAttribute('data-ok', 'true');
        li.innerHTML = '<strong>' + esc(c.name) + '</strong> <span class="tag">Operational</span> <span class="muted">' + r.ms + ' ms' + (r.note ? ', ' + esc(r.note) : '') + '</span>';
      }, function (e) {
        failed++;
        li.setAttribute('data-ok', 'false');
        li.innerHTML = '<strong>' + esc(c.name) + '</strong> <span class="tag status-bad">Not responding</span> <span class="muted">' + esc(e.name === 'AbortError' ? 'timed out' : e.message) + '</span>';
      });
    })).then(function () {
      summary.textContent = failed ? failed + ' of ' + checks.length + ' checks failed at ' + new Date().toLocaleTimeString() + '.' : 'All systems operational at ' + new Date().toLocaleTimeString() + '.';
      document.body.setAttribute('data-status-done', failed ? 'degraded' : 'ok');
    });
  }
  document.getElementById('status-again').addEventListener('click', run);
  run();
})();
