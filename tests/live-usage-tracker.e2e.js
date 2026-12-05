/* Usage-rights tracker (platform upgrade 4) end to end against the REAL Supabase project. Read-only: nothing is sent.
 * Brand and creator: usage_assets returns one row per licence (same count as my_usage_licences), no storage paths, and the
 * desk card lists them; the third account sees none of the brand's licences; signed out is refused.
 * Needs 20261203120000_usage_tracker.sql applied live.
 * LIVE_CREDS=... node tests/live-usage-tracker.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  const admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), admin, third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'brand, creator and third test accounts present');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    const t0 = Date.now();
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    console.log('sign-in', who, (Date.now() - t0) + ' ms');
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  const ready = (p, kind) => p.waitForSelector('[data-live-ready' + (kind ? '="' + kind + '"' : '') + '], [data-live-unavailable], [data-live-denied]', { timeout: 30000 });
  async function desk(s) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(s.p, 'desk');
  }

  let brand, creator, third;
  try {
    brand = await session('brand'); creator = await session('creator'); third = await session('third');
    for (const [who, s] of [['brand', brand], ['creator', creator]]) {
      const r = await rpc(s, 'usage_assets');
      ok(!r.error && Array.isArray(r.data), who + ': usage_assets answers', r.error);
      const lic = (await rpc(s, 'my_usage_licences')).data || [];
      ok(r.data && r.data.length === lic.length, who + ': one row per licence (' + lic.length + ')', (r.data || []).length);
      ok(!JSON.stringify(r.data || []).includes('storage_path') && (r.data || []).every(x => (x.assets || []).every(a => !('path' in a))), who + ': no storage paths');
      await desk(s);
      await s.p.click('[data-usage-tracker] > summary');
      await s.p.waitForSelector('[data-usage-tracker][data-ut-done], [data-ut-load-error]', { timeout: 30000 });
      ok(await s.p.locator('[data-ut-load-error]').count() === 0 && await s.p.locator('[data-ut-state]').count() === (r.data || []).length, who + ': desk card lists them');
      if (OUT) await s.p.screenshot({ path: path.join(OUT, 'usage-' + who + '.png'), fullPage: true });
    }
    const mine = new Set(((await rpc(brand, 'usage_assets')).data || []).map(x => x.agreement_id));
    const other = (await rpc(third, 'usage_assets')).data || [];
    ok(!other.some(x => mine.has(x.agreement_id)), 'third account sees none of the brand\'s licences');
    ok((await third.p.evaluate(async () => (await window.CH_AUTH.client.rpc('usage_assets')).error === null)), 'third account call works (own rows only)');
    ok((await brand.p.evaluate(async () => { const c = window.supabase.createClient(window.CH_AUTH_CONFIG.url, window.CH_AUTH_CONFIG.publishableKey, { auth: { persistSession: false } }); return !!(await c.rpc('usage_assets')).error; })), 'signed out: refused');
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
