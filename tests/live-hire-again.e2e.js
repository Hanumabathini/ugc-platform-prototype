/* Hire again (platform upgrade 5) against the REAL Supabase project. Read-only: no brief is created.
 * Brand: hire_again_terms on a deal with approved work returns the signed terms (no hash or ids) and a future deadline;
 * the deal page opens the prefilled editor. Creator and third account are refused. Needs 20261203121000_hire_again.sql live.
 * LIVE_CREDS=... node tests/live-hire-again.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const deals = ((await rpc(brand, 'my_deals')).data || []).filter(d => d.delivery_status === 'approved');
    ok(deals.length > 0, 'brand has a deal with approved work');
    const d = deals[0];
    if (d) {
      const r = await rpc(brand, 'hire_again_terms', { source_brief: d.brief_id, target_creator: d.creator_id });
      ok(!r.error && r.data && r.data.terms && Number(r.data.terms.amount_minor) >= 0 && !('terms_hash' in r.data.terms), 'brand: signed terms come back', r.error);
      ok(r.data && r.data.suggested_deadline > new Date().toISOString().slice(0, 10), 'brand: suggested deadline is in the future');
      const c = await rpc(creator, 'hire_again_terms', { source_brief: d.brief_id, target_creator: d.creator_id });
      ok(!!c.error, 'creator: refused');
      const t = await rpc(third, 'hire_again_terms', { source_brief: d.brief_id, target_creator: d.creator_id });
      ok(!!t.error, 'third account: refused');
      const dr = await rpc(brand, 'hire_again_draft', { target_brief: d.brief_id, target_creator: d.creator_id });
      ok(!dr.error, 'brand: hire_again_draft answers (null for a deal not started by hire again)', dr.error);
      await brand.p.evaluate(([b, c2]) => { location.hash = '#/deal-room/live/' + b + '/' + c2; }, [d.brief_id, d.creator_id]);
      await ready(brand.p, 'deal');
      await brand.p.click('[data-ha-open]');
      await brand.p.waitForSelector('[data-ha-form], [data-ha-load-error]', { timeout: 30000 });
      ok(await brand.p.locator('[data-ha-form]').count() === 1, 'deal page: the prefilled editor opens');
      if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'hire-again.png'), fullPage: true });
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
