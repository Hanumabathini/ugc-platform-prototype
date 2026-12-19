/* Disclosure requirement and delivery check (research idea B4) against the REAL Supabase project. Read-only.
 * Needs migration 20261203133000_disclosure.sql applied. The brand reads the disclosure on its newest brief, the third
 * account cannot set one, a deal party reads the per-round record, and the desks show the new parts. Nothing is set,
 * ticked or changed.
 * LIVE_CREDS=... node tests/live-disclosure.e2e.js [shots-dir]   (BASE_URL optional) */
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
  try {
    [brand, creator, third] = [await session('brand'), await session('creator'), await session('third')];
    const briefId = await brand.p.evaluate(async () => { const o = await DealData.live.orgs(); const b = o[0] ? await DealData.live.orgBriefs(o[0].id) : []; return b[0] && b[0].id; });
    if (!briefId) console.log('skip: the brand test account has no brief');
    else {
      const d = await rpc(brand, 'brief_disclosure', { target_brief: briefId });
      ok(!d.error && d.data && 'disclosure' in d.data && d.data.can_edit === true, 'brand: disclosure on its newest brief, editable', d.error);
      const t = await rpc(third, 'set_brief_disclosure', { target_brief: briefId, words: '#ad', placements: ['spoken'], note: '' });
      ok(!!t.error, 'third account: cannot set a disclosure', t.error);
    }
    const deals = await brand.p.evaluate(async () => (await DealData.live.deals()) || []);
    const one = deals[0];
    if (one) {
      const x = await rpc(brand, 'deal_disclosure', { target_brief: one.brief_id, target_creator: one.creator_id });
      ok(!x.error && x.data && Array.isArray(x.data.rounds) && x.data.can_confirm === false, 'brand: per-round disclosure record, no tick rights', x.error);
      const y = await rpc(third, 'deal_disclosure', { target_brief: one.brief_id, target_creator: one.creator_id });
      ok(!!y.error, 'third account: refused', y.error);
    } else console.log('skip: no deal on the brand test account');
    await desk(brand);
    await brand.p.waitForSelector('[data-ds-new]', { timeout: 30000 }).catch(() => {});
    ok(await brand.p.locator('[data-ds-new]').count() === 1, 'brand desk: disclosure block on Post a brief');
    if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'disclosure-brand.png'), fullPage: true });
    await desk(creator);
    await creator.p.waitForTimeout(1500);
    const n = await creator.p.locator('[data-live-open] > li').count();
    ok(n === 0 || await creator.p.locator('[data-live-open] [data-ds-view]').count() === n, 'creator desk: "Disclosure needed" on every open brief', n);
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
