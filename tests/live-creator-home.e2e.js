/* Creator home (research idea R1) end to end against the REAL Supabase project (needs migration
 * 20261203139000_creator_home). The creator reads creator_home, sees the summary row on Home and ticks the rate check;
 * the brand is refused. Cleanup: the rate check is put back as it was.
 * LIVE_CREDS=... node tests/live-creator-home.e2e.js [shots-dir]   (BASE_URL optional) */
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
  let creator, brand, before = null;
  try {
    creator = await session('creator');
    brand = await session('brand');
    const h = await rpc(creator, 'creator_home');
    ok(!h.error && h.data && h.data.summary && Array.isArray(h.data.checklist) && h.data.checklist.length === 5, 'creator: creator_home answers', h.error || JSON.stringify(h.data).slice(0, 200));
    before = h.data ? h.data.checklist.find(x => x.item === 'rates').done : null;
    ok(/Only creator accounts/.test((await rpc(brand, 'creator_home')).error || ''), 'brand: refused');
    ok(/worked out from your deals/.test((await rpc(creator, 'set_home_check', { check_item: 'receipts', done: true })).error || ''), 'auto items cannot be ticked by hand');
    await creator.p.evaluate(() => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(() => { location.hash = '#/feed'; });
    await creator.p.waitForSelector('[data-chh][data-chh-ready]', { timeout: 30000 }).catch(() => {});
    ok(await creator.p.locator('[data-chh-tile]').count() === 3, 'Home: summary row shown');
    const tick = creator.p.locator('[data-chh-tick="rates"]');
    if (before) await tick.uncheck(); else await tick.check();
    await creator.p.waitForTimeout(1500);
    const after = (await rpc(creator, 'creator_home')).data.checklist.find(x => x.item === 'rates').done;
    ok(after === !before, 'the rate check ticks through the page');
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'creator-home.png'), fullPage: true });
  } catch (e) { ok(false, 'run', e.stack); }
  finally {
    try { if (creator && before !== null) await rpc(creator, 'set_home_check', { check_item: 'rates', done: before }); } catch (e) {}
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
