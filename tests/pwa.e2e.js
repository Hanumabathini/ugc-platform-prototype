/* Installable app + push (js/pwa.js, sw.js, manifest.webmanifest, platform upgrade 7) in Chromium against the stub project.
 *   manifest linked; the service worker registers and controls the page; after browsing signed in, the cache holds only
 *   this site's own files (no stub API answers); offline reload still opens the app
 *   install bar on beforeinstallprompt: Install calls prompt(); Not now hides it for 30 days
 *   Notifications > App and push: without a VAPID key push says it is not set up; with one, Turn on subscribes and saves
 *   save_push_device with base64url keys; Turn off unsubscribes and calls delete_push_device; a refusal shows the reason
 *   switch off: no manifest, no worker (an earlier one is unregistered), no bar, no card
 * Run: python3 -m http.server 8765 & node tests/pwa.e2e.js */
// Let context routes see requests the service worker makes too (the stubbed config must apply to controlled pages).
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const VAPID = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const PUSH_STUB = () => {
  window.__push = { subs: 0, unsubs: 0, key: null, perm: 'granted' };
  let sub = null;
  const mk = () => ({ endpoint: 'https://push.example.test/ep-1', getKey: k => new Uint8Array(k === 'p256dh' ? 65 : 16).fill(k === 'p256dh' ? 4 : 7).buffer,
    unsubscribe: () => { window.__push.unsubs++; sub = null; return Promise.resolve(true); } });
  PushManager.prototype.subscribe = function (o) { window.__push.subs++; window.__push.key = o.applicationServerKey.length; sub = mk(); return Promise.resolve(sub); };
  PushManager.prototype.getSubscription = function () { return Promise.resolve(sub); };
  Notification.requestPermission = () => Promise.resolve(window.__push.perm);
  Object.defineProperty(Notification, 'permission', { get: () => 'default' });
};

async function open(b, hash, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 }, serviceWorkers: 'allow' });
  await signedIn(ctx, { role: 'creator', name: 'Fixture Me' });
  await ctx.addInitScript(() => { window.__chPwaTest = true; });
  const cfg = `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'${o.vapid ? `,vapidPublicKey:'${VAPID}'` : ''}};` + (o.off ? `window.CH_FEATURES={${o.off}:false};` : '');
  await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: cfg }));
  if (o.push) await ctx.addInitScript(PUSH_STUB);
  const calls = [], bodies = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) { calls.push(fn); bodies.push([fn, r.request().postData() || '{}']); }
    if (fn === 'save_push_device') return o.refuse ? j({ message: 'Push is on for 10 devices already. Turn it off on one first.' }, 400) : j('00000000-0000-4000-8000-0000000000d1');
    if (fn === 'delete_push_device') return j(true);
    if (fn === 'my_notifications' || fn === 'my_usage_rights') return j([]);
    if (fn === 'my_notification_settings') return j({ disabled_categories: [], mutes: [], email_opt_in: false });
    if (fn === 'unread_notification_count') return j(0);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'profiles') return j([{ id: ME, account_type: 'creator', display_name: 'Fixture Me' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(hash + ': ' + e.message));
  await p.goto(ROOT + '/index.html' + hash);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const ready = p => p.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active));

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, '#/feed');
    ok((await s.p.getAttribute('link[rel="manifest"]', 'href')) === 'manifest.webmanifest', 'manifest is linked');
    const man = await s.p.evaluate(() => fetch('manifest.webmanifest').then(r => r.json()));
    ok(man.name === 'Creator Hub' && man.display === 'standalone' && man.icons.length === 2, 'manifest loads');
    ok(await ready(s.p), 'service worker registers');
    await s.p.reload(); await s.p.waitForTimeout(800);
    ok(await s.p.evaluate(() => !!navigator.serviceWorker.controller && /\/sw\.js$/.test(navigator.serviceWorker.controller.scriptURL)), 'it controls the page after reload');
    await s.p.evaluate(() => fetch('https://stub-project.supabase.test/rest/v1/rpc/my_deals', { method: 'POST', body: '{}' }).catch(() => null));
    await s.p.evaluate(() => fetch('https://stub-project.supabase.test/rest/v1/profiles?select=*').catch(() => null));
    await s.p.waitForTimeout(400);
    const keys = await s.p.evaluate(async () => { const out = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) out.push(n + ' ' + r.url); } return out; });
    ok(keys.length > 0 && keys.every(k => k.startsWith('ch-static-v1 ' + ROOT)), 'cache holds this site\'s files', keys.slice(0, 3).join(' | '));
    ok(!keys.some(k => /stub-project|\/rest\/v1|\/auth\/v1|\/storage\/v1/.test(k)), 'no API answer is ever cached', keys.filter(k => /supabase|rest/.test(k)).join(' | '));
    // install bar (fresh context: the first page is not yet controlled by the worker, so the stubbed config applies)
    await s.ctx.close();
    s = await open(b, '#/feed');
    await s.p.waitForSelector('.brand-name', { timeout: 15000 });
    await s.p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
    ok(await s.p.locator('[data-pwa-bar]').isVisible(), 'install bar appears when the browser offers install');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'bar: no sideways scroll');
    await s.p.click('[data-pwa-bar] [data-pwa-install]');
    ok(await s.p.evaluate(() => window.__prompted === true) && await s.p.locator('[data-pwa-bar]').count() === 0, 'Install opens the browser prompt and the bar goes');
    await s.p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; window.dispatchEvent(e); });
    await s.p.click('[data-pwa-later]');
    ok(await s.p.locator('[data-pwa-bar]').count() === 0 && Number(await s.p.evaluate(() => localStorage.getItem('ch.pwa.install-hidden-until'))) > Date.now() + 29 * 864e5, 'Not now hides it for 30 days');
    await s.p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; window.dispatchEvent(e); });
    ok(await s.p.locator('[data-pwa-bar]').count() === 0, 'stays hidden after Not now');
    await s.ctx.close();
    s = await open(b, '#/feed'); await ready(s.p); await s.p.reload(); await s.p.waitForTimeout(800);
    await s.ctx.setOffline(true);
    await s.p.reload().catch(() => {});
    await s.p.waitForSelector('.brand-name', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('.brand-name').count() > 0 && /#\/feed/.test(await s.p.evaluate(() => location.hash)), 'offline reload still opens Creator Hub from the cache', (await s.p.evaluate(() => location.href + ' :: ' + document.title + ' :: ' + document.body.innerText.slice(0, 200)).catch(e => e.message)));
    await s.ctx.setOffline(false);
    await s.ctx.close();

    // push card without a key
    s = await open(b, '#/notifications');
    await s.p.waitForSelector('[data-pwa-card] [data-pwa-push-row]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('[data-pwa-push="not-configured"]').count() === 1, 'no VAPID key: push says it is not set up yet');
    ok(/never message text, files or payment details/.test(await s.p.locator('[data-pwa-card]').innerText()), 'card explains what push shows');
    await s.ctx.close();

    // push on / off with a key (push service stubbed)
    s = await open(b, '#/notifications', { vapid: true, push: true });
    await s.p.waitForSelector('[data-pwa-push-on]', { timeout: 15000 }).catch(() => {});
    await s.p.click('[data-pwa-push-on]');
    await s.p.waitForSelector('[data-pwa-push="on"]', { timeout: 5000 }).catch(() => {});
    const sv = last(s, 'save_push_device');
    ok(sv && sv.sub_endpoint === 'https://push.example.test/ep-1' && /^[A-Za-z0-9_-]+$/.test(sv.sub_p256dh) && sv.sub_p256dh.length === 87 && sv.sub_auth.length === 22, 'Turn on saves the endpoint with base64url keys', JSON.stringify(sv));
    ok(await s.p.evaluate(() => window.__push.key) === 65, 'subscribes with the decoded VAPID key');
    await s.p.click('[data-pwa-push-off]');
    await s.p.waitForSelector('[data-pwa-push-on]', { timeout: 5000 }).catch(() => {});
    ok(last(s, 'delete_push_device') && last(s, 'delete_push_device').sub_endpoint === 'https://push.example.test/ep-1' && await s.p.evaluate(() => window.__push.unsubs) === 1, 'Turn off unsubscribes and removes the device');
    await s.ctx.close();

    s = await open(b, '#/notifications', { vapid: true, push: true, refuse: true, w: 390 });
    await s.p.waitForSelector('[data-pwa-push-on]', { timeout: 15000 }).catch(() => {});
    await s.p.click('[data-pwa-push-on]');
    await s.p.waitForTimeout(500);
    ok(/10 devices/.test(await s.p.locator('[data-pwa-error]').innerText()) && await s.p.evaluate(() => window.__push.unsubs) === 1, 'a refused save shows the reason and undoes the browser subscription');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'card: no sideways scroll at 390');
    await s.ctx.close();

    // switch off: an earlier worker is removed
    s = await open(b, '#/feed');
    await ready(s.p);
    await s.ctx.unroute('**/js/auth-config.js');
    await s.ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={pwa:false};` }));
    await s.p.reload(); await s.p.waitForTimeout(1200);
    ok(await s.p.locator('link[rel="manifest"]').count() === 0, 'switch off: manifest link removed');
    ok((await s.p.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length))) === 0, 'switch off: the earlier worker is unregistered');
    await s.p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; window.dispatchEvent(e); });
    ok(await s.p.locator('[data-pwa-bar]').count() === 0, 'switch off: no install bar');
    await s.ctx.close();
    s = await open(b, '#/notifications', { off: 'pwa' });
    await s.p.waitForSelector('[data-nl-prefs]', { timeout: 15000 }).catch(() => {});
    await s.p.waitForTimeout(300);
    ok(await s.p.locator('[data-pwa-card]').count() === 0, 'switch off: no App and push card');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
