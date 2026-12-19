/* Review scores by dimension and abuse exclusion (research idea D1) against the REAL Supabase project.
 * Read-only. Needs migration 20261203135000_review_dimensions.sql applied. Reads the brand workspace's and the creator's
 * per-dimension averages, review_score_details for listed reviews, refuses scores from the third account and the admin
 * flag functions from non-admins, and checks the desk shows the averages line. Nothing is written.
 * LIVE_CREDS=... node tests/live-review-dimensions.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const orgs = await brand.p.evaluate(async () => (await DealData.live.orgs()) || []);
    const org = orgs[0];
    const od = await rpc(brand, 'org_review_dimensions', { target_orgs: org ? [org.id || org.org_id] : [] });
    ok(!od.error && Array.isArray(od.data) && od.data.every(r => ['brief_clarity', 'replied_on_time', 'paid_as_agreed'].includes(r.dimension)), 'brand workspace: averages use only the three brand dimensions', od.error);
    const deals = await brand.p.evaluate(async () => (await DealData.live.deals()) || []);
    const d = deals[0];
    if (d) {
      const cd = await rpc(brand, 'creator_review_dimensions', { target_creators: [d.creator_id] });
      ok(!cd.error && (cd.data || []).every(r => ['content_quality', 'professionalism', 'followed_brief'].includes(r.dimension)), 'creator: averages use only the three creator dimensions', cd.error);
      const t = await rpc(third, 'submit_review_scores', { target_brief: d.brief_id, target_creator: d.creator_id, scores: { brief_clarity: 5, replied_on_time: 5, paid_as_agreed: 5 } });
      ok(!!t.error, 'third account: cannot score a deal it is not on', t.error);
      const rs = await rpc(brand, 'deal_review_state', { target_brief: d.brief_id, target_creator: d.creator_id });
      const ids = [rs.data && rs.data.mine && rs.data.mine.id, rs.data && rs.data.theirs && rs.data.theirs.id].filter(Boolean);
      const det = await rpc(brand, 'review_score_details', { target_reviews: ids });
      ok(!det.error && Array.isArray(det.data), 'review_score_details reads for the deal reviews', det.error);
    } else console.log('skip: no deal on the brand test account');
    for (const [who, s] of [['brand', brand], ['creator', creator]]) {
      const f = await rpc(s, 'admin_review_abuse_flags', { only_open: true });
      ok(!!f.error, who + ': not an admin, the flag list is refused', f.error);
    }
    await brand.p.evaluate(h => { location.hash = h; }, '#/deal-room/live');
    await brand.p.waitForSelector('[data-review-o][data-review-done]', { timeout: 30000 }).catch(() => {});
    await brand.p.waitForTimeout(1500);
    const hasRev = await brand.p.locator('[data-review-o][data-review-done="1"]').count();
    ok(!hasRev || await brand.p.locator('[data-review-o] + [data-rd-sum]').count() === 1, 'desk: the averages line sits under the workspace review summary');
    if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'review-dimensions-desk.png'), fullPage: true });
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
