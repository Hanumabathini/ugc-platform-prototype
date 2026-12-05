/* Creator application history (js/application-history-live.js, HC-04.10) against fixture answers on the stub project.
 *   collapsed on the creator desk, nothing extra fetched until it is opened; the brand desk has no such card
 *   one row per brief with a plain stage: waiting, invited, agreeing terms, signed, approved, withdrawn, declined, brief closed
 *   filters with counts; CSV with formula neutralised; empty state; a failed load shows the reason and retries
 * Run: python3 -m http.server 8765 & node tests/application-history.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa';
const bid = n => '00000000-0000-4000-8000-0000000000b' + n;
const base = { creator_id: ME, org_id: ORG, org_name: 'Fixture Brand', my_side: 'creator', brief_status: 'open', application_status: null, applied_at: null, invitation_id: null, invitation_status: null, latest_agreement_id: null, latest_status: null, executed_agreement_id: null, delivery_status: null, last_activity: '2026-11-20T10:00:00Z', creator_name: 'Fixture User' };
const d = (n, o) => Object.assign({}, base, { brief_id: bid(n), title: 'Brief ' + n }, o);
const ROWS = [
  d(1, { title: '=Waiting brief', application_status: 'applied', applied_at: '2026-11-18T10:00:00Z', last_activity: '2026-11-18T10:00:00Z' }),
  d(2, { application_status: 'applied', applied_at: '2026-11-10T10:00:00Z', brief_status: 'closed', last_activity: '2026-11-10T10:00:00Z' }),
  d(3, { application_status: 'withdrawn', applied_at: '2026-11-05T10:00:00Z', last_activity: '2026-11-06T10:00:00Z' }),
  d(4, { invitation_id: 'i4', invitation_status: 'pending', last_activity: '2026-11-21T10:00:00Z' }),
  d(5, { application_status: 'applied', applied_at: '2026-10-01T10:00:00Z', latest_agreement_id: 'a5', latest_status: 'pending', last_activity: '2026-10-05T10:00:00Z' }),
  d(6, { application_status: 'applied', applied_at: '2026-09-01T10:00:00Z', executed_agreement_id: 'e6', delivery_status: 'in_review', last_activity: '2026-09-20T10:00:00Z' }),
  d(7, { application_status: 'applied', applied_at: '2026-08-01T10:00:00Z', executed_agreement_id: 'e7', delivery_status: 'approved', last_activity: '2026-08-30T10:00:00Z' }),
  d(8, { invitation_id: 'i8', invitation_status: 'declined', last_activity: '2026-07-01T10:00:00Z' }),
  d(9, { my_side: 'business', application_status: 'applied', applied_at: '2026-11-22T10:00:00Z', last_activity: '2026-11-22T10:00:00Z' })
];

async function open(b, role, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  const calls = [], state = { armed: false }; let failFor = o.failFirst ? 1 : 0;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push(fn);
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') { if (state.armed && failFor-- > 0) return j({ message: 'Sign in to see your applications.' }, 400); return j(role === 'creator' ? (o.rows || ROWS) : []); }
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls, state };
}
const D = 'details[data-app-history]';
async function openIt(s) { s.state.armed = true; await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-ah-done="1"], [data-ah-error]', { timeout: 5000 }).catch(() => {}); }
const stageOf = (s, n) => s.p.locator('[data-ah-row="' + bid(n) + '"] .ccx-pill').innerText();

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'creator');
    ok(await s.p.locator(D).count() === 1 && !(await s.p.locator(D).evaluate(e => e.open)), 'creator desk: applications card is there and closed');
    const before = s.calls.filter(f => f === 'my_deals').length;
    await openIt(s);
    ok(s.calls.filter(f => f === 'my_deals').length === before + 1, 'opening fetches once');
    ok(await s.p.locator('[data-ah-row]').count() === 8, 'eight creator rows; the business-side row is left out', await s.p.locator('[data-ah-row]').count());
    const want = { 1: 'Applied, waiting for the brand', 2: 'Brief closed', 3: 'You withdrew', 4: 'Invited, your answer is due', 5: 'Agreeing terms', 6: 'Submitted, in review', 7: 'Approved', 8: 'You declined the invitation' };
    for (const n of Object.keys(want)) { const t = await stageOf(s, n); ok(t === want[n], 'stage for brief ' + n + ': ' + want[n], t); }
    const first = await s.p.locator('[data-ah-row]').first().getAttribute('data-ah-row');
    ok(first === bid(4), 'newest activity first', first);
    ok(/applied Nov 18, 2026/.test(await s.p.locator('[data-ah-row="' + bid(1) + '"]').innerText()), 'row shows when you applied');
    ok(/invited Nov 21, 2026/.test(await s.p.locator('[data-ah-row="' + bid(4) + '"]').innerText()), 'invited rows say invited');
    ok(/A closed brief does not say who was hired/.test(await s.p.locator(D).innerText()), 'privacy line is shown');
    ok((await s.p.locator('[data-ah-row="' + bid(1) + '"] a').getAttribute('href')) === '#/deal-room/live/' + bid(1) + '/' + ME, 'title links to the deal');
    const btn = g => s.p.locator('[data-ah-filter="' + g + '"]');
    ok(/All \(8\)/.test(await btn('all').innerText()) && /Waiting \(2\)/.test(await btn('waiting').innerText()) && /Active \(2\)/.test(await btn('active').innerText()) && /Finished \(1\)/.test(await btn('finished').innerText()) && /Closed \(3\)/.test(await btn('closed').innerText()), 'filter buttons carry counts');
    await btn('closed').click();
    ok(await s.p.locator('[data-ah-row]').count() === 3 && (await btn('closed').getAttribute('aria-pressed')) === 'true', 'Closed shows withdrawn, declined and brief closed');
    await btn('finished').click();
    ok(await s.p.locator('[data-ah-row]').count() === 1, 'Finished shows one');
    await btn('all').click();
    const dl = s.p.waitForEvent('download'); await s.p.click('[data-ah-csv]');
    const st = await dl.then(x => x.createReadStream());
    const lines = (await new Promise(res => { let t = ''; st.on('data', c => t += c); st.on('end', () => res(t)); })).trim().split(/\r?\n/);
    ok(lines.length === 9 && /^Brief,Brand,How,Stage/.test(lines[0]), 'CSV: header and eight rows', lines.length);
    ok(lines.some(l => /^(")?'=Waiting brief/.test(l) && /Applied,"?Applied, waiting for the brand"?,2026-11-18/.test(l)), 'CSV: formula neutralised, stage and date present', lines.join(' | '));
    await s.ctx.close();

    s = await open(b, 'owner');
    ok(await s.p.locator(D).count() === 0, 'brand desk: no applications card');
    await s.ctx.close();

    s = await open(b, 'creator', { rows: [] });
    await openIt(s);
    ok(/not applied to a brief or been invited yet/.test(await s.p.locator('[data-ah-empty]').innerText()), 'empty state');
    await s.ctx.close();

    s = await open(b, 'creator', { failFirst: true });
    await openIt(s);
    ok(/Sign in to see your applications/.test(await s.p.locator('[data-ah-error]').innerText()), 'a failed load shows the reason');
    await s.p.locator(D + ' > summary').click(); await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-ah-done="1"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-ah-row]').count() === 8, 'opening again retries after a failure');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
