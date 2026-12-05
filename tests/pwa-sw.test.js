/* sw.js rules without a browser (platform upgrade 7): what may be cached, and what a push shows.
 * Run: node tests/pwa-sw.test.js */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const ORIGIN = 'https://hanumabathini.github.io', SCOPE = ORIGIN + '/ugc-platform-prototype/';
let pass = 0;
function t(name, fn) { return Promise.resolve().then(fn).then(() => { pass++; console.log('ok  ', name); }); }
function load() {
  const L = {}, shown = [], puts = [];
  const self = { location: new URL(SCOPE + 'sw.js'), registration: { scope: SCOPE, showNotification: (title, o) => { shown.push([title, o]); return Promise.resolve(); } },
    addEventListener: (k, f) => { L[k] = f; }, skipWaiting() {}, clients: { claim: () => Promise.resolve(), matchAll: () => Promise.resolve([]), openWindow: u => { shown.push(['open', u]); return Promise.resolve(); } } };
  const caches = { open: () => Promise.resolve({ put: (r, res) => { puts.push(r.url); return Promise.resolve(); } }), match: () => Promise.resolve(null), keys: () => Promise.resolve([]), delete: () => Promise.resolve(true) };
  const ctx = { self, caches, URL, Response: { error: () => 'ERR' }, console, Promise,
    fetch: () => Promise.resolve({ status: 200, type: 'basic', headers: new Map([['content-type', 'text/html']]), clone() { return this; } }) };
  ctx.fetch.headers = null;
  vm.createContext(ctx); vm.runInContext(src, ctx);
  return { L, shown, puts, ctx };
}
function req(url, o = {}) { return { url, method: o.method || 'GET', mode: o.mode || 'cors', headers: { get: k => (o.headers || {})[k] || null } }; }
function fetchEv(r) { let responded = null; return { ev: { request: r, respondWith: p => { responded = p; } }, get responded() { return responded; } }; }

(async () => {
  const sw = load();
  const handled = r => { const f = fetchEv(r); sw.L.fetch(f.ev); return f.responded !== null; };
  await t('own static files and pages are handled', () => {
    assert.ok(handled(req(SCOPE + 'index.html', { mode: 'navigate' })));
    assert.ok(handled(req(SCOPE + 'js/app.js')));
    assert.ok(handled(req(SCOPE + 'css/app.css')));
    assert.ok(handled(req(SCOPE + 'img/app/icon.svg')));
  });
  await t('the Supabase API, storage, auth and functions are never handled (other origin)', () => {
    for (const u of ['https://fzslnrmxewcthtjnqqhy.supabase.co/rest/v1/rpc/my_deals', 'https://fzslnrmxewcthtjnqqhy.supabase.co/auth/v1/user',
      'https://fzslnrmxewcthtjnqqhy.supabase.co/storage/v1/object/sign/deal-media/x', 'https://fzslnrmxewcthtjnqqhy.supabase.co/functions/v1/deal-media']) assert.equal(handled(req(u)), false, u);
  });
  await t('same-origin API-looking paths, signed links, non-GET and authorised requests are never handled', () => {
    assert.equal(handled(req(SCOPE + 'rest/v1/x.js')), false);
    assert.equal(handled(req(SCOPE + 'img/a.png?token=abc')), false);
    assert.equal(handled(req(SCOPE + 'js/app.js', { method: 'POST' })), false);
    assert.equal(handled(req(SCOPE + 'js/app.js', { headers: { authorization: 'Bearer x' } })), false);
    assert.equal(handled(req(SCOPE + 'data/export.json')), false, 'json files are not static assets');
  });
  await t('only plain 200 non-JSON answers are stored', async () => {
    const s2 = load();
    s2.ctx.fetch = () => Promise.resolve({ status: 200, type: 'basic', headers: new Map([['content-type', 'application/json']]), clone() { return this; } });
    const f = fetchEv(req(SCOPE + 'index.html', { mode: 'navigate' })); s2.L.fetch(f.ev); await f.responded; await new Promise(r => setTimeout(r, 5));
    assert.equal(s2.puts.length, 0, 'JSON is not stored');
    s2.ctx.fetch = () => Promise.resolve({ status: 206, type: 'basic', headers: new Map([['content-type', 'video/mp4']]), clone() { return this; } });
    const g = fetchEv(req(SCOPE + 'img/x.png')); s2.L.fetch(g.ev); await g.responded; await new Promise(r => setTimeout(r, 5));
    assert.equal(s2.puts.length, 0, 'partial answers are not stored');
    s2.ctx.fetch = () => Promise.resolve({ status: 200, type: 'basic', headers: new Map([['content-type', 'text/css']]), clone() { return this; } });
    const h = fetchEv(req(SCOPE + 'css/app.css')); s2.L.fetch(h.ev); await h.responded; await new Promise(r => setTimeout(r, 5));
    assert.deepEqual(s2.puts, [SCOPE + 'css/app.css']);
  });
  await t('push shows the title and body and links inside the app only', async () => {
    const s3 = load();
    let w; s3.L.push({ data: { json: () => ({ title: 'Deal signed', body: 'Both sides signed version 2.', url: '#/deal-room/live/b/c', tag: 'agreement.executed' }) }, waitUntil: p => { w = p; } }); await w;
    assert.equal(s3.shown[0][0], 'Deal signed');
    assert.equal(s3.shown[0][1].body, 'Both sides signed version 2.');
    assert.equal(s3.shown[0][1].data.url, SCOPE + 'index.html#/deal-room/live/b/c');
    s3.L.push({ data: { json: () => ({ title: 'x', url: 'https://evil.example/phish' }) }, waitUntil: p => { w = p; } }); await w;
    assert.equal(s3.shown[1][1].data.url, SCOPE + 'index.html#/notifications', 'outside links are replaced');
    s3.L.push({ data: null, waitUntil: p => { w = p; } }); await w;
    assert.equal(s3.shown[2][0], 'Creator Hub');
  });
  await t('clicking a notification opens its link', async () => {
    const s4 = load(); let w;
    s4.L.notificationclick({ notification: { close() {}, data: { url: SCOPE + 'index.html#/feed' } }, waitUntil: p => { w = p; } }); await w;
    assert.deepEqual(s4.shown[0], ['open', SCOPE + 'index.html#/feed']);
  });
  await t('manifest: light colours, local icons, scoped start', () => {
    const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
    assert.equal(m.display, 'standalone');
    assert.equal(m.background_color, '#F5F8F7');
    assert.equal(m.scope, './');
    assert.ok(m.icons.every(i => fs.existsSync(path.join(__dirname, '..', i.src))), 'icons exist');
    assert.ok(m.icons.some(i => i.purpose === 'maskable'));
  });
  console.log(`\n${pass} passed, 0 failed`);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
