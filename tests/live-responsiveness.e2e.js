/* Responsiveness on both sides (research idea A5) against the REAL Supabase project. Read-only.
 * Needs migration 20261203128000_responsiveness.sql applied. The brand reads its own answer time and the creator's
 * reply time, the creator reads the brand's answer time by org and by brief, anonymous reads are refused, more than
 * 100 ids are refused, and both desks show the new slots. Nothing is written.
 * LIVE_CREDS=... node tests/live-responsiveness.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const org = await brand.p.evaluate(async () => { const o = await DealData.live.orgs(); return o[0] && o[0].id; });
    const briefId = org ? await brand.p.evaluate(async id => { const b = await DealData.live.orgBriefs(id); return b[0] && b[0].id; }, org) : null;
    const me = await creator.p.evaluate(() => window.CH_AUTH && CH_AUTH.user && CH_AUTH.user.id);
    const shape = (r, keys) => !r.error && Array.isArray(r.data) && r.data.every(x => keys.every(k => k in x));
    if (org) {
      const o = await rpc(brand, 'org_responsiveness', { target_orgs: [org] });
      ok(shape(o, ['org_id', 'counted', 'answered', 'within_3d', 'within_3d_pct', 'median_hours']) && o.data.length === 1, 'brand: its own answer time', o.error);
      const c = await rpc(creator, 'org_responsiveness', { target_orgs: [org] });
      ok(!c.error && c.data.length === 1 && c.data[0].counted === o.data[0].counted, 'creator: the same figure for that brand', c.error);
      const many = await rpc(third, 'org_responsiveness', { target_orgs: Array.from({ length: 101 }, () => org) });
      ok(!!many.error && /100/.test(many.error), 'more than 100 ids are refused', many.error);
    } else console.log('skip: the brand test account has no workspace');
    if (briefId) {
      const b = await rpc(brand, 'brief_responsiveness', { target_briefs: [briefId] });
      ok(shape(b, ['brief_id', 'counted', 'within_3d_pct']), 'brand: answer time by brief', b.error);
    }
    if (me) {
      const r = await rpc(brand, 'creator_responsiveness', { target_creators: [me] });
      ok(!r.error && Array.isArray(r.data), 'brand: the creator reply time (empty when the profile is hidden)', r.error);
      const own = await rpc(creator, 'creator_responsiveness', { target_creators: [me] });
      ok(shape(own, ['creator_id', 'counted', 'within_day', 'within_day_pct', 'median_hours']) && own.data.length === 1, 'creator: own reply time', own.error);
    }
    const anon = await brand.p.evaluate(async ([u, k]) => {
      const r = await fetch(u + '/rest/v1/rpc/creator_responsiveness', { method: 'POST', headers: { apikey: k, 'Content-Type': 'application/json' }, body: JSON.stringify({ target_creators: [] }) });
      return r.status;
    }, [await brand.p.evaluate(() => CH_AUTH_CONFIG.url), await brand.p.evaluate(() => CH_AUTH_CONFIG.publishableKey)]);
    ok(anon === 401 || anon === 403 || anon === 404, 'anonymous: refused', anon);
    await desk(brand);
    await brand.p.waitForSelector('[data-resp-o] [data-resp-state]', { timeout: 30000 }).catch(() => {});
    ok(await brand.p.locator('[data-resp-o] [data-resp-state]').count() === 1, 'brand desk: own answer time shows');
    await desk(creator);
    await creator.p.waitForSelector('[data-resp-c] [data-resp-state]', { timeout: 30000 }).catch(() => {});
    ok(await creator.p.locator('[data-resp-c] [data-resp-state]').count() >= 1, 'creator desk: own reply time shows');
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'responsiveness-creator.png'), fullPage: true });
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
