/* Chart filters on "Your numbers" (js/analytics-live.js, HC-14.10) against fixture answers on the stub project.
 *   defaults show everything (6 months, every deal, the first currency in the chart)
 *   currency, months, delivery and payment filters narrow the tiles, the monthly chart and the per-deal table
 *   the CSV holds exactly the filtered rows; a formula in a title is neutralised
 *   an empty result says so; Clear filters restores everything; the funnel and upcoming list never change
 *   the currency filter only appears with more than one currency
 * Figures themselves are checked against the database in tests/live-analytics.e2e.js.
 * Run: python3 -m http.server 8765 & node tests/analytics-filters.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa', CR = '00000000-0000-4000-8000-0000000000c1';
const bid = n => '00000000-0000-4000-8000-0000000000b' + n;
const ym = back => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const deal = o => Object.assign({ brief_id: bid(1), creator_id: CR, title: 'Spring serum', counterparty: 'Cara Creator', currency: 'USD', agreed: 100000, confirmed: 100000, outstanding: 0, waived: 0, closed: null, delivery: 'approved' }, o);
const DEALS = [
  deal({ brief_id: bid(1), title: '=Formula deal', agreed: 200000, confirmed: 50000, outstanding: 150000, delivery: 'not_submitted' }),
  deal({ brief_id: bid(2), title: 'Spring serum', delivery: 'approved' }),
  deal({ brief_id: bid(3), title: 'Summer reels', currency: 'EUR', agreed: 80000, confirmed: 0, outstanding: 80000, delivery: 'in_review' }),
  deal({ brief_id: bid(4), title: 'Cancelled shoot', agreed: 60000, confirmed: 0, outstanding: 0, waived: 60000, closed: 'cancelled', delivery: 'not_submitted' })
];
const money = (cur, o) => Object.assign({ currency: cur, agreed: 0, confirmed: 0, awaiting: 0, disputed: 0, outstanding: 0, waived: 0, overdue: 0 }, o);
const analytics = (side, multi) => ({ side, generated_at: '2026-12-05T10:00:00Z',
  money: multi ? [money('EUR', { agreed: 80000, outstanding: 80000 }), money('USD', { agreed: 360000, confirmed: 150000, outstanding: 150000, waived: 60000, overdue: 50000 })] : [money('USD', { agreed: 360000, confirmed: 150000, outstanding: 150000 })],
  months: [{ month: ym(0), currency: 'USD', confirmed: 20000 }, { month: ym(2), currency: 'USD', confirmed: 30000 }, { month: ym(4), currency: 'USD', confirmed: 100000 }, { month: ym(1), currency: 'EUR', confirmed: 5000 }],
  deals: multi ? DEALS : DEALS.filter(d => d.currency === 'USD'),
  funnel: { applications: 5, invitations: 2, invitations_accepted: 2, in_negotiation: 1, signed: 4, application_to_signed_pct: 40, invitation_to_signed_pct: 100, open_briefs: 3 },
  completion: { signed: 4, approved: 1, in_review: 1, changes_requested: 0, not_submitted: 2, paid_in_full: 1 },
  upcoming: [{ kind: 'payment', on_date: '2026-12-10', title: 'Spring serum', counterparty: 'Cara Creator', brief_id: bid(1), creator_id: CR, detail: 'Balance USD 1500.00 due' }] });

async function open(b, role, multi) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role, name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_analytics') return j(analytics(role === 'creator' ? 'creator' : 'business', multi));
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role, org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector('[data-an-ready]', { timeout: 15000 }).catch(() => {});
  return { ctx, p };
}
const rows = s => s.p.locator('[data-an-deals] tbody tr');
const pick = (s, name, v) => s.p.selectOption('[data-an-f="' + name + '"]', v);
async function csvOf(s) {
  const dl = s.p.waitForEvent('download'); await s.p.click('[data-an-csv]');
  const st = await dl.then(d => d.createReadStream());
  return (await new Promise(res => { let t = ''; st.on('data', c => t += c); st.on('end', () => res(t)); })).trim().split(/\r?\n/);
}

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'owner', true);
    ok(await s.p.locator('[data-an-filters]').count() === 1, 'the filter bar is on "Your numbers"');
    ok(await rows(s).count() === 4 && await s.p.locator('[data-an-months] tbody tr').count() === 6 && await s.p.locator('[data-an-money]').count() === 2, 'defaults: every deal, six months, both currencies');
    ok(/\(EUR\)/.test(await s.p.locator('.an-h3').filter({ hasText: 'by month' }).innerText()), 'defaults: the chart uses the first currency (EUR), as before');

    await pick(s, 'cur', 'USD');
    ok(await rows(s).count() === 3 && await s.p.locator('[data-an-money]').count() === 1 && /\(USD\)/.test(await s.p.locator('.an-h3').filter({ hasText: 'by month' }).innerText()), 'currency USD: three deals, one set of tiles, USD chart');
    ok(await s.p.locator('[data-an-f=cur]').evaluate(e => e === document.activeElement), 'the changed filter keeps focus');
    await pick(s, 'period', '3');
    ok(await s.p.locator('[data-an-months] tbody tr').count() === 3, 'months: last 3 shows three rows');
    const m3 = await s.p.locator('[data-an-months]').innerText();
    ok(/\$200/.test(m3) && !/\$1,000/.test(m3), 'months: the older $1,000 month is gone, this month $200 stays', m3);
    await pick(s, 'delivery', 'not_submitted');
    ok(await rows(s).count() === 2, 'delivery: not submitted (USD) is two deals');
    await pick(s, 'pay', 'owing');
    ok(await rows(s).count() === 1 && /Formula deal/.test(await rows(s).first().innerText()), 'payment: still to pay narrows to the deal with money outstanding');
    const lines = await csvOf(s);
    ok(lines.length === 2 && /Formula deal/.test(lines[1]) && /^(")?'=Formula deal/.test(lines[1]), 'CSV: header plus only the filtered row, formula neutralised', lines.join(' | '));
    await pick(s, 'pay', 'paid'); await pick(s, 'delivery', 'in_review');
    ok(await s.p.locator('[data-an-empty=deals]').count() === 1 && /No deals match/.test(await s.p.locator('[data-an-empty=deals]').innerText()), 'an empty result says so');
    ok(await s.p.locator('[data-an-funnel]').count() === 1 && await s.p.locator('[data-an-upcoming] li').count() === 1, 'funnel and upcoming are untouched by filters');
    await pick(s, 'delivery', ''); await pick(s, 'pay', 'closed'); await pick(s, 'cur', 'USD');
    ok(await rows(s).count() === 1 && /Cancelled shoot/.test(await rows(s).first().innerText()), 'payment: closed early shows the cancelled deal');
    await pick(s, 'pay', 'paid');
    ok(await rows(s).count() === 1 && /Spring serum/.test(await rows(s).first().innerText()), 'payment: paid in full excludes the cancelled deal');
    await s.p.click('[data-an-reset]');
    ok(await rows(s).count() === 4 && await s.p.locator('[data-an-months] tbody tr').count() === 6 && await s.p.locator('[data-an-reset]').count() === 1 && await s.p.locator('[data-an-reset]').isHidden(), 'Clear filters restores everything and hides itself');
    ok((await csvOf(s)).length === 5, 'CSV after clearing: all four deals');
    await s.ctx.close();

    s = await open(b, 'creator', false);
    ok(await s.p.locator('[data-an-f=cur]').count() === 0, 'one currency: no currency filter');
    ok(await s.p.locator('[data-an-f=period]').count() === 1 && /Still to be paid/.test(await s.p.locator('[data-an-f=pay]').innerText()), 'creator wording on the payment filter');
    await pick(s, 'delivery', 'approved');
    ok(await rows(s).count() === 1, 'creator: delivery filter works');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
