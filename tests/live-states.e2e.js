/* Loading, empty and error states on the REAL project (HC-17.08 / 17.07).
 *   offline  brand signs in, then the shared database becomes unreachable: feed, notifications, connected deals
 *            and the Work Hub desk each show a plain-language alert (never the raw "Failed to fetch"), no sample or
 *            browser-only data, and a Try again button; with the network back, Try again recovers each view
 *   empty    the unrelated account sees explicit empty states (no deals, analytics with nothing owed)
 *   real     a real brand's own company page lists no sample creators
 *   demo     signed out, connected deals say "Sign in", not "unreachable"
 * Read-only. LIVE_CREDS=/path/to/test-login.txt node tests/live-states.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
function creds() {
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || '')), admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), third };
}
const NET = /supabase\.co\/(rest|functions|storage)\//;
const RAW = /TypeError|Failed to fetch|NetworkError|PGRST|violates|jwt/i;

(async () => {
  const C = creds();
  const browser = await chromium.launch();
  const errs = [];
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email); await p.fill('#loginPassword', C[who].password); await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    await p.waitForTimeout(1200);
    return { ctx, p };
  }
  const go = (p, h) => p.evaluate(x => { location.hash = '#/feed-reset'; location.hash = x; }, h);
  try {
    const brand = await session('brand'), p = brand.p;
    // real brand's own company page: no sample creators
    await go(p, '#/profile'); await p.waitForTimeout(1500);
    const prof = await p.innerText('#view');
    ok(!/Creators to follow|Jules Ferreira|Tara Okafor/.test(prof), 'real brand: own company page lists no sample creators');

    const VIEWS = [
      { name: 'feed', hash: '#/feed', err: '[data-feed-unavailable]', retry: '[data-feed-retry]', ready: '[data-feed-live][data-feed-ready]:not([data-feed-ready="unavailable"])' },
      { name: 'notifications', hash: '#/notifications', err: '[data-nl-error]', retry: '[data-nl-retry]', ready: '[data-nl-list]' },
      { name: 'connected deals', hash: '#/deal-room/live', err: '[data-live-unreachable]', retry: '[data-live="retry"]', ready: '[data-live-ready="desk"]' },
      { name: 'Work Hub desk', hash: '#/deal-room', err: '#drReal[data-real-error]', retry: '[data-real-retry]', ready: '#drReal[data-real-ready]' }
    ];
    for (const v of VIEWS) {
      await brand.ctx.route(NET, r => r.abort('internetdisconnected'));
      await go(p, v.hash);
      const shown = await p.waitForSelector(v.err, { timeout: 30000 }).then(() => true, () => false);
      ok(shown, 'offline ' + v.name + ': error state shown');
      if (!shown) { await brand.ctx.unroute(NET); continue; }
      const box = await p.locator(v.err).first();
      const t = await box.innerText();
      ok(!RAW.test(t) && /can.t be reached/i.test(t), 'offline ' + v.name + ': plain-language message', t.slice(0, 160));
      ok(await p.locator(v.err + '[role="alert"], ' + v.err + ' [role="alert"], [role="alert"] ' + v.err).count() > 0 || (await box.getAttribute('role')) === 'alert', 'offline ' + v.name + ': announced as an alert');
      ok(!/Sample|Jules Ferreira|0 items waiting/.test(await p.innerText('#view')), 'offline ' + v.name + ': no sample or browser-only data instead');
      if (OUT) await p.screenshot({ path: path.join(OUT, 'offline-' + v.name.replace(/\s+/g, '-') + '.png') });
      await brand.ctx.unroute(NET);
      await p.click(v.retry);
      ok(await p.waitForSelector(v.ready, { timeout: 30000 }).then(() => true, () => false), 'back online ' + v.name + ': Try again recovers');
    }

    // empty states for an account with nothing
    const third = await session('third'), q = third.p;
    await go(q, '#/deal-room/live');
    await q.waitForSelector('[data-an-ready]', { timeout: 30000 });
    const tt = await q.innerText('#view');
    const d = await q.evaluate(async () => (await window.CH_AUTH.client.rpc('my_deals')).data.length);
    ok(d > 0 || /No connected deals yet|Create your brand workspace/.test(tt), 'third: explicit empty state with a next step ("No connected deals yet" or "Create your brand workspace")', d);
    const a = await q.evaluate(async () => (await window.CH_AUTH.client.rpc('my_analytics')).data);
    ok(a.money.length || /No signed deals yet/.test(tt), 'third: analytics say nothing is owed or paid');
    ok(a.upcoming.length || /Nothing due in the next 30 days/.test(tt), 'third: "Nothing due in the next 30 days"');
    await third.ctx.close();
    await brand.ctx.close();

    // signed out
    const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await dctx.route('**/fonts.g*/**', r => r.abort());
    await dctx.route('https://*.supabase.co/**', r => r.abort());
    await dctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const dp = await dctx.newPage();
    await dp.goto(BASE + '/index.html?demo=1#/deal-room/live');
    await dp.waitForSelector('[data-live-unavailable]', { timeout: 20000 });
    const dt = await dp.innerText('[data-live-unavailable]');
    ok(/Sign in to use connected deals/.test(dt) && !/can.t be reached/.test(dt) && await dp.locator('[data-live-unreachable]').count() === 0, 'signed out: connected deals ask to sign in (not "unreachable")', dt.slice(0, 120));
    await dctx.close();
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
