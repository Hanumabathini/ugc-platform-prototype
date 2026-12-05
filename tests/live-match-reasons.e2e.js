/* Why this match and recommended briefs for creators (research idea E3) end to end against the REAL Supabase project
 * (needs migration 20261203138000_match_reasons). The creator reads brief_matches; the brand opens a brief naming the
 * creator's first niche; the creator gets it with a "Mentions your" reason, sees Recommended briefs on the desk and a
 * Fits you line on the brief. Cleanup: the brief is closed.
 * LIVE_CREDS=... node tests/live-match-reasons.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'MR' + Date.now().toString(36);
  let creator, brand, brief = null;
  try {
    creator = await session('creator');
    brand = await session('brand');
    const prof = (await rpc(creator, 'my_creator_profile')).data || {};
    const niche = (prof.niches || [])[0] || (prof.formats || [])[0];
    ok(!!niche, 'creator test account has a niche or format on its profile', JSON.stringify(prof.niches));
    const recs = await rpc(creator, 'brief_matches', { target_briefs: null });
    ok(!recs.error && Array.isArray(recs.data) && recs.data.length <= 6, 'creator: brief_matches answers', recs.error);
    ok((recs.data || []).every(r => Array.isArray(r.reasons) && !('description' in r) && !('followers' in r)), 'every match has reasons and no vanity fields');
    ok(/Only creator accounts/.test((await rpc(brand, 'brief_matches', { target_briefs: null })).error || ''), 'brand: refused');

    const orgs = (await rpc(brand, 'my_workspaces')).data || [];
    const org = (orgs.find(o => o.is_active) || orgs[0] || {}).org_id;
    const day = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
    const cb = await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' ' + niche + ' match check', description: 'Match reasons check', platforms: 'TikTok', budget_minor: 60000, currency: 'USD', deadline: day, usage: 'organic', deliverable_count: 2 } });
    brief = cb.data;
    ok(brief && !cb.error, 'brand: brief naming the niche created', cb.error);
    ok(!(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' })).error, 'brand: brief opened');
    const one = await rpc(creator, 'brief_matches', { target_briefs: [brief] });
    const m = (one.data || [])[0];
    ok(m && m.reasons.some(x => x.indexOf('Mentions your') === 0), 'creator: the brief is a match with a "Mentions your" reason', JSON.stringify(one).slice(0, 300));

    await creator.p.evaluate(() => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(creator.p, 'desk');
    await creator.p.waitForSelector('[data-mr-desk][data-mr-ready]', { timeout: 30000 }).catch(() => {});
    ok(await creator.p.locator('[data-mr-desk]').count() === 1, 'desk: Recommended briefs shown');
    await creator.p.waitForSelector('[data-mr-fit="' + brief + '"]', { timeout: 20000 }).catch(() => {});
    ok(/Fits you/.test(await creator.p.locator('[data-mr-fit="' + brief + '"]').innerText().catch(() => '')), 'Open briefs: Fits you line on the new brief');
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'match.png'), fullPage: true });
  } catch (e) { ok(false, 'run', e.stack); }
  finally {
    try { if (brief && brand) await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'closed' }); } catch (e) {}
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
