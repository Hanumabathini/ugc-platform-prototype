/* Creator application history (HC-04.10) end to end against the REAL Supabase project. Read-only: nothing is created.
 * The creator opens "Your applications" on the desk: one row per creator-side row of my_deals, each with a stage and a link;
 * the brand desk has no such card; the CSV downloads with a header and one line per row.
 * LIVE_CREDS=... node tests/live-application-history.e2e.js [shots-dir]   (BASE_URL optional) */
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

  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  let creator, brand;
  try {
    creator = await session('creator'); brand = await session('brand');
    const mine = await rpc(creator, 'my_deals');
    ok(!mine.error && Array.isArray(mine.data), 'creator: my_deals answers', mine.error);
    const rows = (mine.data || []).filter(d => d.my_side === 'creator');
    await desk(creator);
    const D = 'details[data-app-history]';
    ok(await creator.p.locator(D).count() === 1 && !(await creator.p.locator(D).evaluate(e => e.open)), 'creator desk: "Your applications" is there and closed');
    await creator.p.locator(D + ' > summary').click();
    await creator.p.waitForSelector(D + '[data-ah-done="1"], [data-ah-error]', { timeout: 30000 });
    ok(await creator.p.locator('[data-ah-error]').count() === 0, 'opening it loads without an error');
    if (rows.length) {
      ok(await creator.p.locator('[data-ah-row]').count() === rows.length, 'one row per creator-side deal row (' + rows.length + ')', await creator.p.locator('[data-ah-row]').count());
      const pills = await creator.p.locator('[data-ah-row] .ccx-pill').allInnerTexts();
      ok(pills.every(t => t.trim().length > 0), 'every row has a stage');
      const dl = creator.p.waitForEvent('download'); await creator.p.click('[data-ah-csv]');
      const csvText = await new Promise(async (res, rej) => { try { const st = await (await dl).createReadStream(); let t = ''; st.on('data', c => t += c); st.on('end', () => res(t)); } catch (e) { rej(e); } });
      ok(/^Brief,Brand,How,Stage/.test(csvText) && csvText.trim().split(/\r?\n/).length === rows.length + 1, 'CSV: header and one line per row');
    } else ok(await creator.p.locator('[data-ah-empty]').count() === 1, 'no rows: empty state shown');
    await shot(creator.p, 'application-history');
    await desk(brand);
    ok(await brand.p.locator('details[data-app-history]').count() === 0, 'brand desk: no applications card');
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
