/* Intro video link on the profile and on applications (research idea E1) against the REAL Supabase project.
 * Read-only. Needs migration 20261203136000_intro_video.sql applied. The creator reads its own intro, the brand
 * reads intros for its briefs, the third account cannot read the brand's applicant intros, a business account
 * cannot set a profile intro, and a bad link is refused by the server. Nothing is saved.
 * LIVE_CREDS=... node tests/live-intro-video.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const mine = await rpc(creator, 'my_intro_video');
    ok(!mine.error && (mine.data === null || typeof mine.data.url === 'string'), 'creator: reads its own intro (or none)', mine.error);
    const host = await rpc(creator, 'intro_video_host', { video_url: 'https://evil.example/v/1' });
    ok(!host.error && host.data === null, 'server: a link on another site has no host', host.error);
    const biz = await rpc(brand, 'set_intro_video', { video_url: 'https://www.loom.com/share/0123456789abcdef', video_seconds: 45, video_caption: '' });
    ok(!!biz.error && /Only creator accounts/.test(biz.error.message || ''), 'brand: cannot set a profile intro; nothing saved', biz.error);
    const orgs = await brand.p.evaluate(async () => (await DealData.live.orgs()) || []);
    const briefs = orgs[0] ? await brand.p.evaluate(async id => (await DealData.live.orgBriefs(id)) || [], orgs[0].id || orgs[0].org_id) : [];
    const ids = briefs.slice(0, 10).map(b => b.id);
    const bv = await rpc(brand, 'brief_intro_videos', { target_briefs: ids });
    ok(!bv.error && Array.isArray(bv.data), 'brand: reads applicant intros for its briefs', bv.error);
    const tv = await rpc(third, 'brief_intro_videos', { target_briefs: ids });
    ok(!tv.error && (tv.data || []).length === 0, 'third account: sees no applicant intros of the brand', tv.error);
    await brand.p.evaluate(h => { location.hash = h; }, '#/deal-room/live');
    await brand.p.waitForSelector('[data-live-ready="desk"]', { timeout: 30000 }).catch(() => {});
    await brand.p.waitForTimeout(1500);
    ok((bv.data || []).length === 0 || await brand.p.locator('[data-iv-applicant]').count() >= 1, 'desk: applicants with an intro show it');
    if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'intro-video-desk.png'), fullPage: true });
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
