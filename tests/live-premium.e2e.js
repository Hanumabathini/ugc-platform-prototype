/* Premium plans (HUB-14) against the REAL Supabase project, READ-ONLY and free-plan only: it never grants a plan,
 * never saves a link and never records a view (granting needs an admin and leaves an audit row).
 * Needs migration 20261203143000_premium_plans.sql applied. Not run by CI (see tests/run-live-serial.sh).
 * - my_plan() for the business and creator test accounts: account type, paid sign-up "coming_soon", free plans
 * - Brand Pro features are refused to a free workspace: advanced search, report; the free search still works
 * - Creator Pro features: stats say { pro: false }, saving a link is refused; plan_badges answers a list
 * - signed out: every premium function is refused
 * - with CH_FEATURES.premium turned on in the page, #/plans shows the four tiers and only disabled "coming soon" buttons
 * LIVE_CREDS=... node tests/live-premium.e2e.js   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
function creds() {
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  const admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator') };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator, 'brand and creator test accounts present');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who, premium) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    // js/auth-config.js keeps switches set before it loads (Object.assign over window.CH_FEATURES)
    if (premium) await ctx.addInitScript(() => { window.CH_FEATURES = { premium: true }; });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await p.goto(BASE + '/auth.html');
    if (!who) return { ctx, p };
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  let brand, creator;
  try {
    [brand, creator] = await Promise.all([session('brand'), session('creator')]);
    let r = await rpc(brand, 'my_plan');
    ok(!r.error && r.data.account_type === 'business' && r.data.paid_sign_up === 'coming_soon' && Array.isArray(r.data.workspaces), 'brand: my_plan', JSON.stringify(r));
    const free = (r.data && r.data.workspaces || []).filter(w => w.plan === 'free');
    ok(free.length > 0, 'brand: at least one free workspace (test accounts are never granted a plan)');
    r = await rpc(brand, 'creator_advanced_search', { search_text: null, niche_filter: null, min_followers: null, platform_filter: null, verified_only: false, min_completed_deals: null, min_on_time_pct: null, page_size: 10, page_offset: 0 });
    ok(r.error && /Brand Pro/.test(r.error), 'free workspace: advanced search refused', r.error);
    if (free[0]) { r = await rpc(brand, 'org_performance_report', { target_org: free[0].org_id, months: 12 });
      ok(r.error && /Brand Pro/.test(r.error), 'free workspace: performance report refused', r.error); }
    r = await rpc(brand, 'search_creators', { search_text: null, niche_filter: null, format_filter: null, language_filter: null, max_rate_usd: null, availability_filter: null, open_only: false, sort_by: 'recent', page_size: 5, page_offset: 0 });
    ok(!r.error, 'the free creator search still answers', r.error);
    r = await rpc(creator, 'my_plan');
    ok(!r.error && r.data.account_type === 'creator' && r.data.creator && r.data.creator.plan === 'free', 'creator: my_plan free', JSON.stringify(r));
    r = await rpc(creator, 'my_profile_stats', { days: 30 });
    ok(!r.error && r.data.pro === false && r.data.views === undefined, 'creator: stats say not Pro and show no numbers', JSON.stringify(r));
    r = await rpc(creator, 'set_portfolio_link', { new_slug: 'live-check-never-saved' });
    ok(r.error && /Creator Pro/.test(r.error), 'creator: portfolio link refused on the free plan', r.error);
    r = await rpc(brand, 'plan_badges', { target_creators: [creator.me] });
    ok(!r.error && Array.isArray(r.data) && r.data.length === 0, 'plan_badges: a free creator has no label', JSON.stringify(r));
    const anon = await session(null);
    await anon.p.addScriptTag({ path: VENDOR });
    const cfg = await anon.p.evaluate(() => window.CH_AUTH_CONFIG || null);
    if (cfg) {
      const out = await anon.p.evaluate(async c => { const cl = window.supabase.createClient(c.url, c.publishableKey); const res = [];
        for (const n of ['my_plan', 'plan_badges', 'my_profile_stats', 'creator_advanced_search', 'record_profile_view']) { const r = await cl.rpc(n, {}); res.push(n + ':' + (r.error ? 'refused' : 'ANSWERED')); } return res; }, cfg);
      ok(out.every(x => /refused/.test(x)), 'signed out: premium functions refused', out.join(' '));
    }
    await anon.ctx.close();
    const pv = await session('brand', true);
    await pv.p.evaluate(() => { location.hash = '#/plans'; });
    await pv.p.waitForSelector('[data-premium-pricing] [data-pm-tier]', { timeout: 20000 }).catch(() => {});
    ok(await pv.p.locator('[data-pm-tier]').count() === 4 && await pv.p.locator('[data-pm-soon]').evaluateAll(a => a.length > 0 && a.every(x => x.disabled)), 'premium on: four tiers, only disabled "coming soon" buttons');
    await pv.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  for (const s of [brand, creator]) if (s) await s.ctx.close();
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
