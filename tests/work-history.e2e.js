/* Creator work history (js/work-history-live.js, HC-04.12 / HC-12.10) against fixture answers on the stub project.
 *   collapsed on the creator desk and nothing is fetched until it is opened; the brand desk has no work history
 *   cards show brand, approval date, amount, usage with territories in words, licence clock and the paid state
 *   CSV: all rows, formula neutralised; empty state; a failed load shows the reason and retries
 * Rows and privacy are enforced by the database (work-history-list.dbtest, tests/live-work-history.e2e.js).
 * Run: python3 -m http.server 8765 & node tests/work-history.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa';
const bid = n => '00000000-0000-4000-8000-0000000000b' + n;
const row = o => Object.assign({ brief_id: bid(1), agreement_id: 'ag-1', org_id: ORG, brand: 'Fixture Brand', title: 'Spring serum', deliverables: 'Two vertical videos.', approved_at: '2026-11-20T10:00:00Z', amount_minor: 100000, currency: 'USD', usage: 'organic', paid_usage_days: null, territories: null, starts_on: null, ends_on: null, days_left: null, licence_state: 'perpetual', paid_in_full: true }, o);
const ROWS = [
  row({ agreement_id: 'ag-1', title: '=Formula reel', usage: 'organic_and_paid', paid_usage_days: 60, territories: ['DE', 'US'], starts_on: '2026-11-20', ends_on: '2027-01-19', days_left: 45, licence_state: 'active', paid_in_full: false }),
  row({ agreement_id: 'ag-2', brief_id: bid(2), title: 'Summer reels', approved_at: '2026-10-01T10:00:00Z', territories: ['worldwide'], amount_minor: 50050, currency: 'EUR' }),
  row({ agreement_id: 'ag-3', brief_id: bid(3), title: 'Old shoot', approved_at: '2026-06-01T10:00:00Z', usage: 'paid', paid_usage_days: 30, ends_on: '2026-07-01', licence_state: 'expired', paid_in_full: true })
];

async function open(b, role, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  const calls = []; let failFor = o.failFirst ? 1 : 0;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push(fn);
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_work_history') { if (failFor-- > 0) return j({ message: 'Sign in to see your work history.' }, 400); return j(o.rows || ROWS); }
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
  return { ctx, p, calls };
}
const D = 'details[data-work-history]';
async function openIt(s) { await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-wh-done="1"], [data-wh-error]', { timeout: 5000 }).catch(() => {}); }

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'creator');
    ok(await s.p.locator(D).count() === 1 && !(await s.p.locator(D).evaluate(e => e.open)), 'creator desk: work history is there and closed');
    ok(!s.calls.includes('my_work_history'), 'nothing is fetched until it is opened');
    await openIt(s);
    ok(s.calls.filter(f => f === 'my_work_history').length === 1 && await s.p.locator('[data-wh-row]').count() === 3, 'opening fetches once and shows three cards');
    ok(/3 approved collaborations, 2 paid in full/.test(await s.p.locator(D).innerText()), 'summary line counts approved and paid in full');
    const r1 = await s.p.locator('[data-wh-row="ag-1"]').innerText();
    ok(/Fixture Brand/.test(r1) && /approved Nov 20, 2026/.test(r1) && /\$1,000/.test(r1) && /Organic and paid, 60 days/.test(r1) && /Germany, United States/.test(r1) && /Ends Jan 19, 2027 \(45 days left\)/.test(r1) && /Payment not settled/.test(r1), 'card: brand, date, amount, usage, territories in words, licence clock, unsettled payment', r1);
    const r2 = await s.p.locator('[data-wh-row="ag-2"]').innerText();
    ok(/Worldwide/.test(r2) && /No expiry/.test(r2) && /Paid in full/.test(r2) && /€500\.50/.test(r2), 'card: worldwide, no expiry, paid in full, euro amount', r2);
    const r3 = await s.p.locator('[data-wh-row="ag-3"]').innerText();
    ok(/Not specified/.test(r3) && /Ended Jul 1, 2026/.test(r3), 'card: territories not specified, licence ended', r3);
    ok((await s.p.locator('[data-wh-row="ag-1"] a').getAttribute('href')) === '#/deal-room/live/' + bid(1) + '/' + ME, 'card: title links to the deal');
    const dl = s.p.waitForEvent('download'); await s.p.click('[data-wh-csv]');
    const st = await dl.then(d => d.createReadStream());
    const lines = (await new Promise(res => { let t = ''; st.on('data', c => t += c); st.on('end', () => res(t)); })).trim().split(/\r?\n/);
    ok(lines.length === 4 && /^Deal,Brand,Approved,Amount/.test(lines[0]) && /^(")?'=Formula reel/.test(lines[1]) && /2026-11-20,1000\.00,USD,organic_and_paid,60,"Germany, United States",2027-01-19,no/.test(lines[1]), 'CSV: header, three rows, formula neutralised, amounts in major units', lines.join(' | '));
    await s.ctx.close();

    s = await open(b, 'owner');
    ok(await s.p.locator(D).count() === 0, 'brand desk: no work history card');
    await s.ctx.close();

    s = await open(b, 'creator', { rows: [] });
    await openIt(s);
    ok(/No approved work yet/.test(await s.p.locator('[data-wh-empty]').innerText()), 'empty state');
    await s.ctx.close();

    s = await open(b, 'creator', { failFirst: true });
    await openIt(s);
    ok(/Sign in to see your work history/.test(await s.p.locator('[data-wh-error]').innerText()), 'a failed load shows the reason');
    await s.p.locator(D + ' > summary').click(); await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-wh-done="1"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-wh-row]').count() === 3, 'opening again retries after a failure');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
