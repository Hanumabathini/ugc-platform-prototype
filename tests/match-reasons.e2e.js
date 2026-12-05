/* Why this match and recommended briefs for creators (js/match-reasons-live.js, research idea E3), fixture answers on the stub project.
 *   creator desk: "Recommended briefs" above Open briefs with score and reasons; reasons against the creator are shown muted;
 *     "See brief" scrolls to the brief in Open briefs; empty state; a failed load shows the reason
 *   Open briefs: a "Fits you" line on briefs that match (one brief_matches call with the listed ids), none on the rest
 *   home feed: the same card; "See brief" goes to the desk and opens that brief there
 *   brand desk: recommended creators get "Available now" when the creator is available
 *   business accounts never fetch brief_matches; switch off (match_reasons): nothing added, nothing read, no "Available now"
 * Ranking, exclusions and privacy are enforced by the database (match-reasons.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/match-reasons.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const B1 = '00000000-0000-4000-8000-0000000000b1', B2 = '00000000-0000-4000-8000-0000000000b2', B3 = '00000000-0000-4000-8000-0000000000b3';
const C1 = '00000000-0000-4000-8000-0000000000c1', C2 = '00000000-0000-4000-8000-0000000000c2';
const OB = (id, title, budget) => ({ brief_id: id, version: 1, org_name: 'Fixture Brand', title, description: 'Show the texture.', budget_minor: budget, currency: 'USD', deadline: '2026-12-30',
  deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', published_at: '2026-12-01T10:00:00Z', i_applied: false,
  i_am_staff: false, i_saved: false, total_count: 3, compensation: 'paid', product_details: '', applicant_cap: null, applicant_count: null, accepting: true });
const OPEN = [OB(B1, 'Serum vertical video', 60000), OB(B2, 'Cleanser quick demo', 30000), OB(B3, 'Gaming chair unboxing', 10000)];
const M = (id, title, score, matched, fit, reasons, extra) => Object.assign({ brief_id: id, version: 1, title, org_name: 'Fixture Brand', budget_minor: 60000, currency: 'USD', deadline: '2026-12-30',
  compensation: 'paid', deliverable_count: 2, matched, budget_fit: fit, days_left: 20, score, reasons }, extra || {});
const RECS = [M(B1, 'Serum vertical video', 90, ['Skincare', 'Vertical video'], 'fits', ['Mentions your Skincare, Vertical video', '$300 per deliverable meets your $200 rate', 'Due in 20 days; your usual turnaround is 5 days', 'You are marked available now']),
  M(B2, 'Cleanser quick demo', 30, ['Skincare'], 'below', ['Mentions your Skincare', '$150 per deliverable is under your $200 rate', 'Due in 3 days, sooner than your usual 5 days', 'You are marked available now'], { budget_minor: 30000, days_left: 3 })];
const FITS = RECS.concat([M(B3, 'Gaming chair unboxing', 10, [], 'below', ['$25 per deliverable is under your $200 rate', 'You are marked available now'])]);
const BRIEFS = [{ id: B1, org_id: ORG, status: 'open', current_version: 1, created_at: '2026-12-01T10:00:00Z', applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 60000, currency: 'USD', deadline: '2026-12-30', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }];
const REC = [{ creator_id: C1, name: 'Fixture Ana', headline: '', niches: ['Skincare'], formats: [], rate_usd: 250, availability: 'available', portfolio_count: 3, matched: ['Skincare'], counted: 0, on_time_pct: null, review_count: 0, average_rating: null, rate_fit: 'fits', score: 75, reasons: ['Brief mentions Skincare'] },
  { creator_id: C2, name: 'Fixture Ben', headline: '', niches: ['Skincare'], formats: [], rate_usd: 400, availability: 'limited', portfolio_count: 1, matched: ['Skincare'], counted: 0, on_time_pct: null, review_count: 0, average_rating: null, rate_fit: 'above', score: 50, reasons: ['Brief mentions Skincare', 'Limited availability right now'] }];

async function open(b, role, hash, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(r.request().postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'brief_matches') {
      if (o.fail) return j({ message: 'Only creator accounts get matching briefs.' }, 400);
      if (!body.target_briefs) return j(o.empty ? [] : RECS);
      return j(FITS.filter(x => body.target_briefs.includes(x.brief_id)));
    }
    if (fn === 'search_open_briefs' || fn === 'open_briefs') return j(role === 'creator' ? OPEN : []);
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'brief_recommendations') return j(REC);
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn === 'feed_posts' || fn === 'community_feed') return j([]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j(role === 'creator' ? [] : BRIEFS);
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ' ' + hash + ': ' + e.message));
  await p.goto(BASE + hash);
  if (/deal-room/.test(hash)) await p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(900);
  return { ctx, p, calls, bodies };
}
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'creator', '#/deal-room/live');
    await s.p.waitForSelector('[data-mr-desk][data-mr-ready]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-mr-desk]').count() === 1, 'creator desk: Recommended briefs is there');
    ok(await s.p.evaluate(() => { const a = document.querySelector('[data-mr-desk]'), o = document.getElementById('lvOpen'); return !!(a && o && (a.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'it sits above Open briefs');
    const head = await txt(s, '[data-mr-desk]');
    ok(/Follower counts are never used/.test(head), 'says what the ranking uses');
    const c1 = await txt(s, '[data-mr-brief="' + B1 + '"]');
    ok(/Serum vertical video/.test(c1) && /90/.test(c1) && /Mentions your Skincare, Vertical video/.test(c1) && /\$300 per deliverable meets your \$200 rate/.test(c1) && /\$600 for 2 deliverables/.test(c1) && /due in 20 days/.test(c1), 'card: title, score, budget, deadline, reasons', c1);
    ok(await s.p.locator('[data-mr-brief="' + B2 + '"] .mr-why .mr-minus').count() === 2, 'reasons against the creator are shown muted');
    const recCalls = s.bodies.filter(x => x[0] === 'brief_matches' && !x[1].target_briefs).length;
    ok(recCalls === 1, 'recommendations fetched once', recCalls);
    // Fits you lines
    await s.p.waitForSelector('[data-mr-fit]', { timeout: 5000 }).catch(() => {});
    const fitCalls = s.bodies.filter(x => x[0] === 'brief_matches' && x[1].target_briefs);
    ok(fitCalls.length === 1 && [B1, B2, B3].every(i => fitCalls[0][1].target_briefs.includes(i)), 'one call for the listed briefs', JSON.stringify(fitCalls));
    const f1 = await txt(s, '[data-live-open] [data-mr-fit="' + B1 + '"]');
    ok(/Fits you/.test(f1) && /Mentions your Skincare, Vertical video/.test(f1) && /meets your \$200 rate/.test(f1) && !/available now/.test(f1), 'Fits you line: the two best reasons', f1);
    const f2 = await txt(s, '[data-live-open] [data-mr-fit="' + B2 + '"]');
    ok(/Mentions your Skincare/.test(f2) && !/under your/.test(f2) && !/sooner/.test(f2), 'Fits you line leaves out reasons against', f2);
    ok(await s.p.locator('[data-mr-fit="' + B3 + '"]').count() === 0, 'no line on a brief that does not match');
    await s.p.waitForTimeout(400);
    ok(s.bodies.filter(x => x[0] === 'brief_matches' && x[1].target_briefs).length === 1, 'no repeat calls after the lines are added');
    await s.p.click('[data-mr-see="' + B1 + '"]');
    await s.p.waitForTimeout(300);
    ok(await s.p.evaluate(id => { const li = document.activeElement; return !!(li && li.matches('li.mr-flash') && li.querySelector('[data-track-b="' + id + '"]')); }, B1), 'See brief focuses that brief in Open briefs');
    await s.ctx.close();

    s = await open(b, 'creator', '#/deal-room/live', { w: 390 });
    await s.p.waitForSelector('[data-mr-desk][data-mr-ready]', { timeout: 5000 }).catch(() => {});
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px: no sideways scroll');
    await s.ctx.close();

    s = await open(b, 'creator', '#/feed');
    await s.p.waitForSelector('[data-mr-home][data-mr-ready]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-mr-home] [data-mr-brief]').count() === 2, 'home feed: the same two recommended briefs');
    await s.p.click('[data-mr-home] [data-mr-go="' + B2 + '"]');
    await s.p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
    await s.p.waitForFunction(() => document.activeElement && document.activeElement.matches('li.mr-flash'), null, { timeout: 5000 }).catch(() => {});
    ok(await s.p.evaluate(id => { const li = document.activeElement; return !!(li && li.querySelector('[data-track-b="' + id + '"]')); }, B2), 'See brief from home opens the desk on that brief');
    await s.ctx.close();

    s = await open(b, 'creator', '#/deal-room/live', { empty: true });
    await s.p.waitForSelector('[data-mr-empty]', { timeout: 5000 }).catch(() => {});
    ok(/No open brief matches your profile yet/.test(await txt(s, '[data-mr-empty]')), 'empty state');
    await s.ctx.close();

    s = await open(b, 'creator', '#/deal-room/live', { fail: true });
    await s.p.waitForSelector('[data-mr-error]', { timeout: 5000 }).catch(() => {});
    ok(/Only creator accounts get matching briefs/.test(await txt(s, '[data-mr-error]')) && await s.p.locator('[data-mr-fit]').count() === 0, 'a failed load shows the reason; no lines');
    await s.ctx.close();

    s = await open(b, 'owner', '#/deal-room/live');
    ok(!s.calls.includes('brief_matches') && await s.p.locator('[data-mr-desk]').count() === 0, 'business desk: no recommended briefs, nothing fetched');
    await s.p.locator('details[data-recs-b="' + B1 + '"] > summary').click();
    await s.p.waitForSelector('[data-rec="' + C1 + '"]', { timeout: 5000 }).catch(() => {});
    ok(/Available now/.test(await txt(s, '[data-rec="' + C1 + '"] .rc-why')) && !/Available now/.test(await txt(s, '[data-rec="' + C2 + '"] .rc-why')), 'recommended creators: Available now only for an available creator');
    await s.ctx.close();
    s = await open(b, 'owner', '#/feed');
    ok(!s.calls.includes('brief_matches') && await s.p.locator('[data-mr-home]').count() === 0, 'business home: nothing added, nothing fetched');
    await s.ctx.close();

    for (const hash of ['#/deal-room/live', '#/feed']) {
      s = await open(b, 'creator', hash, { off: 'match_reasons' });
      ok(!s.calls.includes('brief_matches') && await s.p.locator('[data-mr-desk], [data-mr-home], [data-mr-fit]').count() === 0, 'switch off ' + hash + ': nothing added, nothing read');
      await s.ctx.close();
    }
    s = await open(b, 'owner', '#/deal-room/live', { off: 'match_reasons' });
    await s.p.locator('details[data-recs-b="' + B1 + '"] > summary').click();
    await s.p.waitForSelector('[data-rec="' + C1 + '"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-rec]').count() === 2 && !/Available now/.test(await txt(s, '[data-rec="' + C1 + '"] .rc-why')), 'switch off: recommended creators unchanged');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
