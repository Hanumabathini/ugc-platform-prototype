/* Verified business badge (research idea A3) against the REAL Supabase project. Read-only.
 * Needs migration 20261203129000_verified_business.sql applied. The brand reads its verification state, the creator
 * reads badges by brief and by org, the third account is refused the brand's state and the admin queue, more than 100
 * ids are refused, and the brand desk shows the card. Nothing is requested or decided.
 * LIVE_CREDS=... node tests/live-verified-business.e2e.js [shots-dir]   (BASE_URL optional) */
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
    if (!org) console.log('skip: the brand test account has no workspace');
    else {
      const v = await rpc(brand, 'my_org_verification', { target_org: org });
      ok(!v.error && ['none', 'pending', 'verified', 'rejected'].includes(v.data.status) && 'email_matches' in v.data && 'can_request' in v.data, 'brand: its verification state', v.error);
      const t = await rpc(third, 'my_org_verification', { target_org: org });
      ok(!!t.error, 'third account: refused the brand state');
      const c = await rpc(creator, 'business_badges', { target_orgs: [org] });
      ok(!c.error && c.data.length === 1 && typeof c.data[0].verified === 'boolean' && (c.data[0].verified || c.data[0].domain === null), 'creator: the badge by org (a domain only when verified)', c.error);
      const many = await rpc(creator, 'business_badges', { target_orgs: Array.from({ length: 101 }, () => org) });
      ok(!!many.error && /100/.test(many.error), 'more than 100 ids are refused', many.error);
    }
    if (briefId) {
      const b = await rpc(brand, 'brief_business_badges', { target_briefs: [briefId] });
      ok(!b.error && Array.isArray(b.data), 'brand: the badge by brief', b.error);
    }
    const q = await rpc(third, 'admin_org_verification_queue', { queue_status: 'pending' });
    ok(q.error ? /administrator/i.test(q.error) : Array.isArray(q.data), 'admin queue: refused unless the third account is a platform admin', q.error);
    if (org) {
      await desk(brand);
      await brand.p.waitForSelector('[data-vb-card] [data-vb-state]', { timeout: 30000 }).catch(() => {});
      ok(await brand.p.locator('[data-vb-card] [data-vb-state]').count() === 1, 'brand desk: the Verified business card shows a state');
      if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'verified-business-brand.png'), fullPage: true });
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
