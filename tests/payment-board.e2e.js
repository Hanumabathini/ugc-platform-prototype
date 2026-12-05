/* Payments board (js/payment-board-live.js, HC-11.03 / 11.08 / 11.09) against fixture answers on the stub project.
 *   the board is closed on the desk and nothing is fetched until it is opened
 *   rows show amount, confirmed, outstanding, due date and the right status pills; filters count rows (a row can match several)
 *   filtering changes the table; the CSV holds only the filtered rows and neutralises formulas
 *   a creator sees "Confirm receipt" for a reported payment; an empty board says so; a failed load shows the reason and retries
 * Arithmetic and visibility are enforced by the database (payment-board.dbtest, tests/live-payment-board.e2e.js).
 * Run: python3 -m http.server 8765 & node tests/payment-board.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa', B1 = '00000000-0000-4000-8000-0000000000b1', B2 = '00000000-0000-4000-8000-0000000000b2', CR = '00000000-0000-4000-8000-0000000000c1';

const row = o => Object.assign({ obligation_id: 'ob-' + Math.random().toString(36).slice(2, 8), brief_id: B1, creator_id: CR, title: 'Spring serum', counterparty: 'Cara Creator', kind: 'deposit', currency: 'USD', amount: 30000, waived: 0, confirmed: 0, awaiting: 0, disputed: 0, outstanding: 30000, due_date: '2026-01-10', last_paid_on: null, settled: false, partial: false, awaiting_receipt: false, is_disputed: false, overdue: false, days_overdue: 0 }, o);
const ROWS = [
  row({ obligation_id: 'ob-1', title: '=Formula deal', kind: 'balance', amount: 70000, confirmed: 20000, outstanding: 50000, partial: true, overdue: true, days_overdue: 30, due_date: '2026-11-01' }),
  row({ obligation_id: 'ob-2', title: 'Spring serum', kind: 'deposit', amount: 30000, confirmed: 30000, outstanding: 0, settled: true, last_paid_on: '2026-11-20', due_date: '2026-11-25' }),
  row({ obligation_id: 'ob-3', brief_id: B2, title: 'Summer reels', kind: 'deposit', amount: 20000, awaiting: 20000, awaiting_receipt: true, outstanding: 20000, due_date: '2027-03-01' }),
  row({ obligation_id: 'ob-4', brief_id: B2, title: 'Summer reels', kind: 'balance', amount: 40000, confirmed: 10000, disputed: 5000, outstanding: 30000, partial: true, is_disputed: true, due_date: '2027-04-01' })
];
const board = (side, rows) => ({ side, generated_at: '2026-12-05T10:00:00Z', total: rows.length, rows });

async function open(b, role, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  const calls = []; let failFor = o.failFirst ? 1 : 0;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch (e) {}
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push({ fn, body });
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role, name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_payment_board') { if (failFor-- > 0) return j({ message: 'Sign in to see payments.' }, 400); return j(board(role === 'creator' ? 'creator' : 'business', o.rows || ROWS)); }
    if (fn === 'search_open_briefs' || fn === 'my_deals') return j([]);
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn === 'my_analytics') return j({ side: role === 'creator' ? 'creator' : 'business', money: [], months: [], deals: [], funnel: {}, completion: {}, upcoming: [] });
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role, org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector('details[data-payment-board]', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls };
}
const D = 'details[data-payment-board]';
async function openBoard(s) { await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-pb-done="1"], [data-pb-error]', { timeout: 5000 }).catch(() => {}); }

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'owner');
    ok(await s.p.locator(D).count() === 1 && !(await s.p.locator(D).evaluate(e => e.open)), 'brand desk: the payments board is there and closed');
    ok(!s.calls.some(c => c.fn === 'my_payment_board'), 'nothing is fetched until it is opened');
    await openBoard(s);
    ok(s.calls.filter(c => c.fn === 'my_payment_board').length === 1, 'opening fetches once');
    const counts = Object.fromEntries((await s.p.locator('[data-pb-filter]').allInnerTexts()).map(t => { const m = t.match(/^(.*) \((\d+)\)$/); return [m[1], +m[2]]; }));
    ok(JSON.stringify(counts) === JSON.stringify({ All: 4, Overdue: 1, 'Partly paid': 2, 'Awaiting receipt': 1, Disputed: 1, Settled: 1 }), 'filter counts (rows can match several)', JSON.stringify(counts));
    ok(await s.p.locator('[data-pb-row]').count() === 4, 'all four rows shown');
    const r1 = await s.p.locator('[data-pb-row="ob-1"]').innerText();
    ok(/\$700\.00/.test(r1) && /\$200\.00/.test(r1) && /\$500\.00/.test(r1) && /Overdue 30 days/.test(r1) && /Partly paid/.test(r1) && /Balance/.test(r1), 'row: amount, confirmed, outstanding, overdue days and partly paid', r1);
    ok(/Settled/.test(await s.p.locator('[data-pb-row="ob-2"]').innerText()) && await s.p.locator('[data-pb-row="ob-2"] [data-pb-flag]').count() === 0, 'row: settled has no warning flags');
    ok(/Awaiting receipt/.test(await s.p.locator('[data-pb-row="ob-3"]').innerText()) && /\$200\.00 reported/.test(await s.p.locator('[data-pb-row="ob-3"]').innerText()), 'row: brand sees Awaiting receipt with the reported amount');
    ok(/Disputed/.test(await s.p.locator('[data-pb-row="ob-4"]').innerText()), 'row: disputed');
    ok(await s.p.locator('[data-pb-row="ob-1"] a').getAttribute('href') === '#/deal-room/live/' + B1 + '/' + CR, 'row: title links to the deal');
    await s.p.click('[data-pb-filter="partial"]');
    ok(await s.p.locator('[data-pb-row]').count() === 2 && await s.p.locator('[data-pb-filter="partial"]').getAttribute('aria-pressed') === 'true', 'filter: Partly paid shows two rows and is marked pressed');
    await s.p.click('[data-pb-filter="overdue"]');
    ok(await s.p.locator('[data-pb-row]').count() === 1, 'filter: Overdue shows one row');
    const dl = s.p.waitForEvent('download');
    await s.p.click('[data-pb-csv]');
    const file = await dl.then(d => d.createReadStream()).then(st => new Promise(res => { let t = ''; st.on('data', c => t += c); st.on('end', () => res(t)); }));
    const lines = file.trim().split(/\r?\n/);
    ok(lines.length === 2 && /^Deal,Creator,Payment,Currency,Amount/.test(lines[0]), 'CSV: header plus only the filtered row', lines.join(' | '));
    ok(/^"'=Formula deal"|^'=Formula deal/.test(lines[1]), 'CSV: a formula in the title is neutralised', lines[1]);
    ok(lines[1].includes(',700.00,200.00,0.00,0.00,0.00,500.00,'), 'CSV: amounts in major units, outstanding last', lines[1]);
    await s.p.click('[data-pb-filter="settled"]'); await s.p.click('[data-pb-filter="all"]');
    ok(await s.p.locator('[data-pb-row]').count() === 4, 'filter: All shows everything again');
    await s.ctx.close();

    s = await open(b, 'creator');
    await openBoard(s);
    ok(/Brand/.test(await s.p.locator('[data-pb-table] thead').innerText()), 'creator: the counterparty column says Brand');
    ok(/Confirm receipt/.test(await s.p.locator('[data-pb-row="ob-3"]').innerText()), 'creator: a reported payment says Confirm receipt');
    await s.ctx.close();

    s = await open(b, 'viewer', { rows: [] });
    await openBoard(s);
    ok(/No signed deals yet/.test(await s.p.locator('[data-pb-empty]').innerText()) && await s.p.locator('[data-pb-filter]').count() === 0, 'empty board says so and has no filters');
    await s.ctx.close();

    s = await open(b, 'owner', { failFirst: true });
    await openBoard(s);
    ok(/Sign in to see payments/.test(await s.p.locator('[data-pb-error]').innerText()), 'a failed load shows the reason');
    await s.p.locator(D + ' > summary').click(); await s.p.locator(D + ' > summary').click(); await s.p.waitForSelector(D + '[data-pb-done="1"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-pb-row]').count() === 4, 'opening again retries after a failure');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
