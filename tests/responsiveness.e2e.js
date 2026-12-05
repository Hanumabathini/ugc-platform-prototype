/* Responsiveness on both sides (js/responsiveness-live.js, research idea A5) against fixture answers.
 *   brand desk: each applicant shows the creator's reply time next to the track record (fewer than 3 messages
 *     reads "not enough", never 0%); the brand's own answer time shows on its desk
 *   creator desk: open briefs show each brand's answer time; "Fastest-answering brands first" reorders them and
 *     "As listed" restores the order
 *   Find Creators: cards show reply time in one batched call; "Replies within a day" hides the others on the page
 *   switch off: nothing added, nothing fetched
 * Run: python3 -m http.server 8765 & node tests/responsiveness.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', BR = '00000000-0000-4000-8000-0000000000b1';
const C = n => '00000000-0000-4000-8000-0000000000' + String(10 + n), A = n => '00000000-0000-4000-8000-0000000000a' + n, B = n => '00000000-0000-4000-8000-0000000000b' + n;
const old = '2026-11-20T10:00:00Z';
const cresp = x => {
  const n = Number(x.slice(-2)) - 10;
  if (n === 1) return { creator_id: x, counted: 1, within_day: 1, within_day_pct: 100, median_hours: 2 };
  if (n % 2 === 0) return { creator_id: x, counted: 10, within_day: 9, within_day_pct: 90, median_hours: 3.4 };
  return { creator_id: x, counted: 5, within_day: 2, within_day_pct: 40, median_hours: 30 };
};
const bresp = { [B(1)]: [5, 4, 1, 20, 60], [B(2)]: [8, 8, 8, 100, 0.5], [B(3)]: [2, 2, 2, 100, 1] };

async function open(b, o = {}) {
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'creator_responsiveness') return j(body.target_creators.map(cresp));
    if (fn === 'org_responsiveness') return j(body.target_orgs.map(x => ({ org_id: x, counted: 12, answered: 11, within_3d: 10, within_3d_pct: 83, median_hours: 26 })));
    if (fn === 'brief_responsiveness') return j(body.target_briefs.filter(x => bresp[x]).map(x => { const v = bresp[x]; return { brief_id: x, counted: v[0], answered: v[1], within_3d: v[2], within_3d_pct: v[3], median_hours: v[4] }; }));
    if (fn === 'creator_delivery_records') return j(body.target_creators.map(x => ({ creator_id: x, counted: 4, delivered: 4, on_time: 3, on_time_pct: 75, median_days_early: 1.5, extended: 0, missed: 0 })));
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([]);
    if (fn === 'brief_applicants') return j([1, 2, 3].map(n => ({ application_id: A(n), creator_id: C(n), creator_name: 'Creator ' + n, headline: '', brief_version: 1, note: '', status: 'applied', applied_at: old, invitation_status: null })));
    if (fn === 'search_open_briefs') return j([1, 2, 3, 4].map(n => ({ brief_id: B(n), title: 'Brief ' + n, org_name: 'Brand ' + n, compensation: 'paid', budget_minor: 50000, currency: 'USD', deliverable_count: 1, deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', version: 1, total_count: 4, accepting: true, i_applied: false })));
    if (fn === 'creator_search_facets') return j({ niches: [], formats: [], languages: [] });
    if (fn === 'search_creators') return j([1, 2, 3, 4].map(n => ({ creator_id: C(n), name: 'Fixture ' + n, headline: '', location: 'Austin', niches: [], formats: [], languages: [], skills: [], rate_usd: 100, turnaround_days: 2, availability: 'available', open_to_deals: true, portfolio_count: 1, updated_at: '2026-12-01', total_count: 4 })));
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j([{ id: BR, status: 'open', current_version: 1, created_at: old, applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', budget_minor: 80000, currency: 'USD', deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid' }] }]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  if (o.creators) {
    await p.goto(BASE + '#/creators');
    await p.waitForSelector('[data-creators-live][data-cl-ready="1"]', { timeout: 15000 }).catch(() => {});
  } else {
    await p.goto(BASE + '#/deal-room/live');
    await p.waitForSelector('[data-live-ready="desk"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  }
  await p.waitForTimeout(700);
  return { ctx, p, calls, bodies };
}
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const order = s => s.p.$$eval('[data-live-open] > li', ls => ls.filter(l => !l.hidden).map(l => (l.querySelector('b') || {}).textContent));

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b);
    await s.p.waitForSelector(`[data-track-c="${C(2)}"] + [data-resp-c] [data-resp-state]`, { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-resp-c]').count() === 3, 'brand desk: a reply-time slot next to each applicant', await s.p.locator('[data-resp-c]').count());
    ok(/Replies within a day: 9 of 10 messages \(90%\) · typically 3 hours/.test(await txt(s, `[data-resp-c="${C(2)}"]`)), 'fast creator: share and typical time');
    ok(/Reply time: not enough messages yet/.test(await txt(s, `[data-resp-c="${C(1)}"]`)) && !/%/.test(await txt(s, `[data-resp-c="${C(1)}"]`)), 'under 3 messages: not enough yet, no percentage');
    ok(/2 of 5 messages \(40%\) · typically 30 hours/.test(await txt(s, `[data-resp-c="${C(3)}"]`)), 'slow creator');
    ok(s.calls.filter(c => c === 'creator_responsiveness').length === 1, 'one batched call for all applicants', s.calls.filter(c => c === 'creator_responsiveness').length);
    ok(/Answers applicants within 3 days: 10 of 12 \(83%\) · typically 26 hours · 1 not answered/.test(await txt(s, `[data-resp-o="${ORG}"]`)), 'brand desk: own answer time');
    const n = s.calls.length; await s.p.waitForTimeout(800);
    ok(s.calls.length === n, 'settles: no repeated reads while idle', s.calls.length - n);
    await s.ctx.close();

    s = await open(b, { side: 'creator' });
    await s.p.waitForSelector(`[data-resp-b="${B(2)}"] [data-resp-state]`, { timeout: 6000 }).catch(() => {});
    ok(/Answers applicants within 3 days: 8 of 8 \(100%\) · typically under an hour/.test(await txt(s, `[data-resp-b="${B(2)}"]`)), 'open brief: brand answer time');
    ok(/1 of 5 \(20%\) · typically 3 days · 1 not answered/.test(await txt(s, `[data-resp-b="${B(1)}"]`)), 'slow brand: days and unanswered count');
    ok(/not enough applicants yet/.test(await txt(s, `[data-resp-b="${B(3)}"]`)), 'new brand: not enough yet');
    ok(await s.p.locator(`[data-resp-b="${B(4)}"] [data-resp-state]`).count() === 0, 'no figure returned: slot stays empty');
    ok(JSON.stringify(await order(s)) === JSON.stringify(['Brief 1', 'Brief 2', 'Brief 3', 'Brief 4']), 'listed order first');
    await s.p.selectOption('[data-resp-sort]', 'fast'); await s.p.waitForTimeout(200);
    ok(JSON.stringify(await order(s)) === JSON.stringify(['Brief 2', 'Brief 1', 'Brief 3', 'Brief 4']), 'fastest-answering brands first; not enough data goes last', JSON.stringify(await order(s)));
    await s.p.selectOption('[data-resp-sort]', ''); await s.p.waitForTimeout(200);
    ok(JSON.stringify(await order(s)) === JSON.stringify(['Brief 1', 'Brief 2', 'Brief 3', 'Brief 4']), 'As listed restores the order');
    ok(/Replies within a day: 2 of 5 messages/.test(await txt(s, `[data-resp-c="${ME}"]`)), 'creator desk: own reply time next to the delivery record');
    await s.ctx.close();

    s = await open(b, { creators: true, w: 390 });
    await s.p.waitForSelector(`[data-cl-card="${C(4)}"] [data-resp-state]`, { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-cl-card] [data-resp-c] [data-resp-state]').count() === 4, 'Find Creators: reply time on every card');
    ok(s.calls.filter(c => c === 'creator_responsiveness').length === 1 && s.calls.filter(c => c === 'creator_delivery_records').length <= 2, 'one batched call; the track record is still batched');
    const searches = s.calls.filter(c => c === 'search_creators').length;
    await s.p.check('#clFast'); await s.p.waitForTimeout(300);
    const vis = await s.p.$$eval('[data-cl-card]', cs => cs.filter(c => !c.hidden).map(c => c.getAttribute('data-cl-card')));
    ok(JSON.stringify(vis) === JSON.stringify([C(2), C(4)]), 'Replies within a day keeps only the fast repliers', JSON.stringify(vis));
    ok(/Showing 2 of 4 creators on this page/.test(await txt(s, '[data-resp-filter-note]')), 'says what the filter covers');
    ok(s.calls.filter(c => c === 'search_creators').length === searches, 'filter runs on the page, no new search');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390');
    await s.p.uncheck('#clFast'); await s.p.waitForTimeout(200);
    ok(await s.p.locator('[data-cl-card]:not([hidden])').count() === 4 && await s.p.locator('[data-resp-filter-note]').count() === 0, 'unchecking shows them all again');
    await s.ctx.close();

    s = await open(b, { off: 'responsiveness' });
    ok(await s.p.locator('[data-track-c]').count() === 3 && await s.p.locator('[data-resp-c], [data-resp-o]').count() === 0 && !s.calls.some(c => /responsiveness/.test(c)), 'switch off: nothing added, nothing fetched');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
