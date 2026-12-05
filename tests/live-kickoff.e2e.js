/* Kick-off checklist (research idea C1) against the REAL Supabase project. Read-only.
 * Needs migration 20261203126000_kickoff_checklist.sql applied. Uses the newest signed deal between the brand and creator
 * test accounts: both read kickoff_status (10 ticks total, the same agreement), the third account is refused, an unknown
 * item is refused, and the deal page shows the checklist card. No box is ticked.
 * LIVE_CREDS=... node tests/live-kickoff.e2e.js [shots-dir]   (BASE_URL optional) */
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
    [brand, creator, third] = [await session('brand'), await session('creator'), await session('third')];
    const d = ((await rpc(brand, 'my_deals', {})).data || []).filter(x => x.executed_agreement_id)[0];
    if (!d) console.log('skip: no signed deal between the test accounts');
    else {
      const b = await rpc(brand, 'kickoff_status', { target_brief: d.brief_id, target_creator: d.creator_id });
      ok(!b.error && b.data && b.data.total === 10 && b.data.side === 'business', 'brand: kick-off status', b.error);
      const c = await rpc(creator, 'kickoff_status', { target_brief: d.brief_id, target_creator: d.creator_id });
      ok(!c.error && c.data && c.data.agreement_id === b.data.agreement_id && c.data.side === 'creator', 'creator: the same agreement', c.error);
      const t = await rpc(third, 'kickoff_status', { target_brief: d.brief_id, target_creator: d.creator_id });
      ok(!!t.error, 'third account: refused');
      const bad = await rpc(creator, 'confirm_kickoff', { target_brief: d.brief_id, target_creator: d.creator_id, target_item: 'vibes', done: true, note: '' });
      ok(!!bad.error, 'an unknown item is refused');
      await creator.p.evaluate(([x, y]) => { location.hash = '#/deal-room/live/' + x + '/' + y; }, [d.brief_id, d.creator_id]);
      await ready(creator.p, 'deal');
      await creator.p.waitForSelector('[data-kickoff]', { timeout: 30000 }).catch(() => {});
      ok(await creator.p.locator('[data-kickoff]').count() === 1, 'deal page: checklist card shown');
      if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'kickoff.png'), fullPage: true });
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
