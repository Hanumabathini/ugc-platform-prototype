/* Social stats on creator profiles (research idea R4) against the REAL Supabase project. Read-only.
 * Needs migrations 20261203122000_verified_socials.sql and 20261203142000_social_stats.sql applied. The creator reads
 * their own summary; the brand runs a reach search, reads summaries for listed creators, and sees the profile strip and
 * the Search by reach panel; the creator cannot run the reach search. Nothing is changed.
 * LIVE_CREDS=... node tests/live-social-stats.e2e.js [shots-dir]   (BASE_URL optional) */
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
  ok(C.brand && C.creator, 'brand and creator test accounts present');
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
    const [brand, creator] = [await session('brand'), await session('creator')];
    const cid = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const own = await rpc(creator, 'creator_social_stats', { target_creators: [cid] });
    ok(!own.error && Array.isArray(own.data) && own.data.every(r => r.creator_id === cid && typeof r.stats.accounts === 'number'), 'creator: reads their own summary (or none without accounts)', own.error);
    const r = await rpc(brand, 'creator_reach_search', { min_followers: 0, verified_only: false, platform_filter: null, page_size: 10, page_offset: 0 });
    ok(!r.error && Array.isArray(r.data), 'brand: reach search runs', r.error);
    const sorted = (r.data || []).map(x => Number(x.stats && x.stats.total_followers || 0));
    ok(sorted.every((v, i) => !i || sorted[i - 1] >= v), 'reach search: biggest first', sorted.join());
    const x = await rpc(creator, 'creator_reach_search', {});
    ok(!!x.error, 'creator account: reach search refused', x.error);
    const ids = (r.data || []).map(y => y.creator_id);
    if (ids.length) {
      const m = await rpc(brand, 'creator_social_stats', { target_creators: ids });
      ok(!m.error && (m.data || []).length === ids.length, 'brand: summaries for listed creators', m.error);
      await brand.p.evaluate(h => { location.hash = h; }, '#/in/' + ids[0]);
      await brand.p.waitForSelector('[data-ss-strip]', { timeout: 20000 }).catch(() => {});
      ok(await brand.p.locator('[data-ss-strip]').count() === 1, 'profile: the stats strip');
      if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'social-stats-profile.png'), fullPage: true });
    } else console.log('skip: no listed creator has linked accounts');
    await brand.p.evaluate(() => { location.hash = '#/creators'; });
    await brand.p.waitForSelector('[data-ss-reach-panel]', { timeout: 20000 }).catch(() => {});
    ok(await brand.p.locator('[data-ss-reach-panel]').count() === 1, 'Find Creators: Search by reach panel');
    if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'social-stats-creators.png'), fullPage: true });
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
