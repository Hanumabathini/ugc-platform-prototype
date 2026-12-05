/* Recommended creators on a brief (js/brief-recs-live.js, platform upgrade 1) against fixture answers on the stub project.
 *   an open brief on the brand desk has a collapsed "Recommended creators"; a closed brief has none; creators never see it
 *   nothing is fetched until it is opened; cards show score, reasons, rate fit, portfolio count and a profile link
 *   one click invites (invite_creator with the brief and creator) and swaps to Invited + Open deal; a refused invite shows the reason
 *   empty state; a failed load shows the reason and retries
 * Ranking, exclusions and privacy are enforced by the database (brief-recommendations.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/brief-recs.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa';
const B1 = '00000000-0000-4000-8000-0000000000b1', B2 = '00000000-0000-4000-8000-0000000000b2';
const C1 = '00000000-0000-4000-8000-0000000000c1', C2 = '00000000-0000-4000-8000-0000000000c2';
const bv = (title) => [{ version: 1, title, description: '', budget_minor: 60000, currency: 'USD', deadline: '2026-12-30', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }];
const BRIEFS = [
  { id: B1, org_id: ORG, status: 'open', current_version: 1, created_at: '2026-12-01T10:00:00Z', applicant_cap: null, brief_versions: bv('Serum demo') },
  { id: B2, org_id: ORG, status: 'closed', current_version: 1, created_at: '2026-11-01T10:00:00Z', applicant_cap: null, brief_versions: bv('Old launch') }
];
const REC = [
  { creator_id: C1, name: 'Fixture Ana', headline: 'Skincare routines', niches: ['Skincare'], formats: ['Vertical video'], rate_usd: 250, availability: 'available', portfolio_count: 3, matched: ['Skincare', 'Vertical video'], counted: 0, on_time_pct: null, review_count: 0, average_rating: null, rate_fit: 'fits', score: 75, reasons: ['Brief mentions Skincare, Vertical video', 'New on Creator Hub: fewer than 3 deals to judge timing', 'Rate $250 fits your $300 per deliverable'] },
  { creator_id: C2, name: 'Fixture Ben', headline: '', niches: ['Skincare'], formats: [], rate_usd: 400, availability: 'limited', portfolio_count: 1, matched: ['Skincare'], counted: 6, on_time_pct: 100, review_count: 3, average_rating: 4.7, rate_fit: 'above', score: 50, reasons: ['Brief mentions Skincare', '100% on time over 6 Creator Hub deals', 'Rated 4.7 of 5 by 3 brands', 'Rate $400 is above your $300 per deliverable', 'Limited availability right now'] }
];

async function open(b, role, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], state = { armed: false }; let failFor = o.failFirst ? 1 : 0;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) { calls.push(fn); bodies.push([fn, r.request().postData()]); }
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'brief_recommendations') { if (state.armed && failFor-- > 0) return j({ message: 'Sign in to see recommendations.' }, 400); return j(o.rows || REC); }
    if (fn === 'invite_creator') { const body = JSON.parse(r.request().postData() || '{}'); if (o.refuse && body.target_creator === C2) return j({ message: 'This creator already has an invitation.' }, 400); return j('00000000-0000-4000-8000-0000000000e1'); }
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j(role === 'creator' ? [] : BRIEFS);
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls, bodies, state };
}
const D = 'details[data-recs-b="' + B1 + '"]';
async function openIt(s) { s.state.armed = true; await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-rec-done="1"], [data-rec-load-error]', { timeout: 5000 }).catch(() => {}); }

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'owner');
    ok(await s.p.locator(D).count() === 1 && !(await s.p.locator(D).evaluate(e => e.open)), 'open brief: Recommended creators is there and closed');
    ok(await s.p.locator('details[data-recs-b="' + B2 + '"]').count() === 0, 'closed brief: no recommendations');
    ok(!s.calls.includes('brief_recommendations'), 'nothing is fetched until it is opened');
    await openIt(s);
    ok(s.calls.filter(f => f === 'brief_recommendations').length === 1 && await s.p.locator('[data-rec]').count() === 2, 'opening fetches once and shows two cards');
    ok(JSON.parse(s.bodies.find(x => x[0] === 'brief_recommendations')[1]).target_brief === B1, 'asks for this brief');
    ok(/Follower counts are never used/.test(await s.p.locator(D).innerText()), 'says what the ranking uses');
    const a = await s.p.locator('[data-rec="' + C1 + '"]').innerText();
    ok(/Fixture Ana/.test(a) && /75/.test(a) && /Brief mentions Skincare, Vertical video/.test(a) && /Rate \$250 fits your \$300 per deliverable/.test(a) && /Fits your budget/.test(a) && /3 portfolio pieces/.test(a), 'card: name, score, reasons, rate fit, portfolio', a);
    const bn = await s.p.locator('[data-rec="' + C2 + '"]').innerText();
    ok(/100% on time over 6/.test(bn) && /Rated 4\.7 of 5 by 3 brands/.test(bn) && /Above budget/.test(bn) && /1 portfolio piece\b/.test(bn) && /Limited availability/.test(bn), 'card: record, reviews, above budget, singular piece', bn);
    ok((await s.p.locator('[data-rec="' + C1 + '"] a').first().getAttribute('href')) === '#/in/' + C1, 'name links to the profile');
    ok(await s.p.locator('[data-rec="' + C1 + '"] .ch-avatar').count() === 1, 'uses the image system avatar');
    await s.p.click('[data-rec-invite="' + C1 + '"]');
    await s.p.waitForSelector('[data-rec="' + C1 + '"] [data-rec-invited]', { timeout: 5000 }).catch(() => {});
    const inv = s.bodies.filter(x => x[0] === 'invite_creator').map(x => JSON.parse(x[1]));
    ok(inv.length === 1 && inv[0].target_brief === B1 && inv[0].target_creator === C1, 'one click calls invite_creator with this brief and creator', JSON.stringify(inv));
    ok((await s.p.locator('[data-rec="' + C1 + '"] a[href="#/deal-room/live/' + B1 + '/' + C1 + '"]').count()) === 1, 'invited card links to the deal');
    await s.ctx.close();

    s = await open(b, 'owner', { refuse: true });
    await openIt(s);
    await s.p.click('[data-rec-invite="' + C2 + '"]');
    await s.p.waitForSelector('[data-rec="' + C2 + '"] [data-rec-error]', { timeout: 5000 }).catch(() => {});
    ok(/already has an invitation/.test(await s.p.locator('[data-rec="' + C2 + '"] [data-rec-error]').innerText().catch(() => '')) && await s.p.locator('[data-rec-invite="' + C2 + '"]').isEnabled(), 'a refused invite shows the reason and can be retried');
    await s.ctx.close();

    s = await open(b, 'owner', { w: 390 });
    await openIt(s);
    const over = await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    ok(!over, '390px: no sideways scroll with the cards open');
    await s.ctx.close();

    s = await open(b, 'creator');
    ok(await s.p.locator('details[data-recs-b]').count() === 0, 'creator desk: no recommendations');
    await s.ctx.close();

    s = await open(b, 'owner', { rows: [] });
    await openIt(s);
    ok(/No listed creator matches this brief yet/.test(await s.p.locator('[data-rec-empty]').innerText()), 'empty state');
    await s.ctx.close();

    s = await open(b, 'owner', { failFirst: true });
    await openIt(s);
    // Since the Muse fixes (main 58d56a9), CH_errText turns a server "Sign in ..." refusal on a signed-in page into the
    // session-slow wording (CH_SESSION_TEXT) instead of asking to sign in again.
    ok(/couldn\u2019t confirm your sign-in just now|Sign in to see recommendations/.test(await s.p.locator('[data-rec-load-error]').innerText()), 'a failed load shows the reason');
    await s.p.locator(D + ' > summary').click(); await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-rec-done="1"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-rec]').count() === 2, 'opening again retries after a failure');
    await s.ctx.close();
    s = await open(b, 'owner', { off: 'brief_recs' });
    ok(await s.p.locator('[data-live-ready="desk"]').count() === 1 && await s.p.locator('details[data-recs-b]').count() === 0 && !s.calls.includes('brief_recommendations'), 'feature switch off: no Recommended creators, nothing fetched');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
