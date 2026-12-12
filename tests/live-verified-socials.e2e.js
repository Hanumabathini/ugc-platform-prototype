/* Verified socials (platform upgrade 6) against the REAL Supabase project. Needs 20261203122000_verified_socials.sql live.
 * The creator links a throwaway Pinterest handle with numbers, the brand sees it unverified and self-reported with no code,
 * the third account cannot remove it, the creator asks for a bio-code review, the admin sees it in the queue and rejects it
 * with a reason (no badge is ever granted), and the creator removes it. Cleanup: the handle is removed at the end.
 * LIVE_CREDS=... node tests/live-verified-socials.e2e.js [shots-dir]   (BASE_URL optional) */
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

  const tag = 'chtest' + Date.now().toString(36);
  let brand, creator, third, admin, sid = null;
  try {
    brand = await session('brand'); creator = await session('creator'); third = await session('third');
    if (C.admin) admin = await session('admin');
    const pre = (await rpc(creator, 'my_socials')).data;
    ok(pre && Array.isArray(pre.socials), 'creator: my_socials answers');
    if (pre.socials.some(s => s.platform === 'pinterest')) { ok(false, 'creator already has a Pinterest handle; not touching it'); throw new Error('skip'); }
    const s = await rpc(creator, 'save_social', { social_platform: 'pinterest', social_handle: '@' + tag, follower_count: 1234, engagement: 2.5 });
    sid = s.data && s.data.id;
    ok(!s.error && s.data.handle === tag && s.data.stats_source === 'self_reported' && /^CH-/.test(s.data.bio_code), 'creator: handle saved, self-reported, with a bio code', s.error);
    const me = creator.p.evaluate(() => window.CH_AUTH.user.id);
    const pub = await rpc(brand, 'creator_socials_of', { target: await me });
    const row = (pub.data || []).find(x => x.handle === tag);
    ok(row && row.verified === false && !('bio_code' in row) && row.stats_source === 'self_reported', 'brand: sees it unverified, self-reported, no code', pub.error);
    ok(!!(await rpc(third, 'remove_social', { target_social: sid })).error, 'third account cannot remove it');
    const rq = await rpc(creator, 'request_social_verification', { target_social: sid, verify_method: 'bio_code' });
    ok(!rq.error && rq.data.status === 'pending', 'creator: bio-code review requested', rq.error);
    if (admin) {
      const q = await rpc(admin, 'admin_social_queue', { queue_status: 'pending' });
      ok(!q.error && (q.data || []).some(x => x.id === sid), 'admin: request is in the queue', q.error);
      const rj = await rpc(admin, 'admin_review_social', { target_social: sid, approve: false, note: 'Live test: no code in bio.' });
      ok(rj.data === 'rejected', 'admin: rejected with a reason', rj.error);
    }
    await creator.p.evaluate(() => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(() => { location.hash = '#/profile'; });
    await creator.p.waitForSelector('[data-socials] [data-sv="pinterest"]', { timeout: 30000 });
    ok(/@chtest/.test(await creator.p.locator('[data-socials] [data-sv="pinterest"]').innerText()), 'profile page lists it');
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'socials-own.png'), fullPage: true });
  } catch (e) { if (e.message !== 'skip') ok(false, 'run', e.stack); }
  if (sid && creator) { const r = await rpc(creator, 'remove_social', { target_social: sid }); ok(!r.error, 'cleanup: removed', r.error); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
