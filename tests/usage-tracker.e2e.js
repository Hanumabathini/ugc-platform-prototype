/* Usage-rights tracker on the connected desk (js/usage-tracker-live.js, platform upgrade 4) against fixture answers.
 *   a collapsed card loads usage_assets once when opened; rows show the state (ended, ending in N days, active, perpetual,
 *   not started), the approved round's files, territories, and a waiting renewal offer; one click sends request_usage_renewal
 *   with the suggested days and fee; "Change" validates and sends edited terms; a refusal shows the reason; empty and
 *   failed loads say so; the switch hides it. Licence logic and privacy are tested in usage-tracker.dbtest.cjs.
 * Run: python3 -m http.server 8765 & node tests/usage-tracker.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const BASE = ROOT + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const row = (n, o) => Object.assign({ agreement_id: '00000000-0000-4000-8000-0000000000a' + n, brief_id: '00000000-0000-4000-8000-0000000000b' + n, creator_id: ME, my_side: 'creator',
  title: 'Brief ' + n, counterparty: 'Fixture Brand', usage: 'paid', paid_usage_days: 60, territories: ['US', 'CA'], starts_on: '2026-10-01', ends_on: '2026-11-30', days_left: -5,
  state: 'expired', currency: 'USD', round: 2, content_url: null, assets: [{ id: 'f' + n, name: 'cut-' + n + '.mp4', mime: 'video/mp4' }], pending: null,
  suggest_days: 60, suggest_fee_minor: 15000, can_renew: true }, o);
const ROWS = [row(1),
  row(2, { state: 'expiring', days_left: 12, ends_on: '2026-12-17', pending: { id: 'p2', extra_days: 30, fee_minor: 9000, requested_side: 'business', mine: false, created_at: '2026-12-01T00:00:00Z' } }),
  row(3, { state: 'active', days_left: 80, ends_on: '2027-02-23', suggest_fee_minor: null, territories: ['worldwide'], content_url: 'https://example.test/post/3' }),
  row(4, { usage: 'organic', paid_usage_days: null, state: 'perpetual', ends_on: null, days_left: null, suggest_days: null, can_renew: false }),
  row(5, { state: 'not_started', round: null, assets: [], ends_on: null, days_left: null, starts_on: null })];

async function open(b, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: 'creator', name: 'Fixture Me' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = []; let loads = 0;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = r.request().postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'usage_assets') { loads++; if (o.failFirst && loads === 1) return j({ message: 'Network trouble' }, 500); return j(o.rows || ROWS); }
    if (fn === 'request_usage_renewal') { if (o.refuse) return j({ message: 'A renewal offer is already waiting on this deal.' }, 409); return j({ id: 'new' }); }
    if (fn === 'my_workspaces') return j([]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'profiles') return j([{ id: ME, account_type: 'creator', display_name: 'Fixture Me' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(300);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
async function openCard(s) { await s.p.click('[data-usage-tracker] > summary'); await s.p.waitForSelector('[data-usage-tracker][data-ut-done], [data-ut-load-error]', { timeout: 5000 }).catch(() => {}); }

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b);
    ok(await s.p.locator('[data-usage-tracker]').count() === 1 && !(await s.p.locator('[data-usage-tracker]').evaluate(d => d.open)), 'desk: one collapsed Usage rights card');
    ok(!s.calls.includes('usage_assets'), 'nothing is fetched until it is opened');
    await openCard(s);
    const states = await s.p.locator('[data-ut-state]').evaluateAll(x => x.map(e => e.getAttribute('data-ut-state')));
    ok(JSON.stringify(states) === JSON.stringify(['expired', 'expiring', 'active', 'perpetual', 'not_started']), 'one row per licence in the server order', JSON.stringify(states));
    const t = await s.p.locator('[data-usage-tracker]').innerText();
    ok(/Paid use ended Nov 30, 2026/.test(t) && /Ends in 12 days/.test(t) && /Active until Feb 23, 2027/.test(t) && /Organic: no end date/.test(t) && /Starts when the delivery is approved/.test(t), 'state chips', t.slice(0, 400));
    ok(/2 licences ended or ending within 30 days/.test(t), 'summary of ended or ending licences');
    ok(/cut-1\.mp4/.test(t) && /V2 approved/.test(t) && /US, CA/.test(t) && /Worldwide/.test(t) && /example\.test\/post\/3/.test(t) && /No approved delivery yet/.test(t), 'assets, round, territories and link per licence');
    ok(/Paid ads · 60 days signed/.test(t) && /Organic use/.test(t), 'usage type and signed window');
    ok(/Renewal offer waiting for your answer: \+30 days for \$90/.test(t) && await s.p.locator('[data-ut="00000000-0000-4000-8000-0000000000a2"] [data-ut-one]').count() === 0, 'a waiting offer shows instead of a new one');
    ok((await s.p.getAttribute('[data-ut="00000000-0000-4000-8000-0000000000a2"] [data-ut-pending] a', 'href')) === '#/deal-room/live/00000000-0000-4000-8000-0000000000b2/' + ME, 'answer link goes to the deal');
    ok(await s.p.locator('[data-ut="00000000-0000-4000-8000-0000000000a4"] [data-ut-renew]').count() === 0, 'organic licences have no renewal');
    ok(/90, 60, 30 and 7 days/.test(t) && /never holds money/.test(t), 'reminder schedule and no-money note');
    ok((await s.p.locator('[data-ut-one]').first().innerText()) === 'Offer +60 days for $150', 'one-click label uses the suggestion', await s.p.locator('[data-ut-one]').first().innerText());
    await s.p.click('[data-ut-one]');
    await s.p.waitForFunction(() => document.querySelector('[data-usage-tracker][data-ut-done]'), null, { timeout: 5000 }).catch(() => {});
    await s.p.waitForTimeout(300);
    const a = last(s, 'request_usage_renewal');
    ok(a && a.target_brief === '00000000-0000-4000-8000-0000000000b1' && a.target_creator === ME && a.extra_days === 60 && a.fee_minor === 15000 && a.note === '', 'one click sends the suggested renewal', JSON.stringify(a));
    ok(s.calls.filter(f => f === 'usage_assets').length === 2, 'the list reloads after sending');
    // no known fee: the form is open; validation
    const f3 = '[data-ut-form="00000000-0000-4000-8000-0000000000a3"]';
    ok(await s.p.locator('[data-ut="00000000-0000-4000-8000-0000000000a3"] [data-ut-one]').count() === 0 && await s.p.locator(f3).isVisible(), 'no earlier fee: the edit form is open instead of one click');
    await s.p.fill(f3 + ' [name=days]', '0'); await s.p.fill(f3 + ' [name=fee]', '50');
    await s.p.evaluate(sel => document.querySelector(sel).requestSubmit ? (document.querySelector(sel).noValidate = true, document.querySelector(sel).requestSubmit()) : 0, f3);
    ok(/1 to 3650/.test(await s.p.locator('[data-ut="00000000-0000-4000-8000-0000000000a3"] [data-ut-error]').innerText()), 'bad days are refused before sending');
    await s.p.fill(f3 + ' [name=days]', '45'); await s.p.fill(f3 + ' [name=fee]', '120.50'); await s.p.fill(f3 + ' [name=note]', 'Spring push');
    await s.p.click(f3 + ' button[type=submit]');
    await s.p.waitForTimeout(500);
    const a3 = last(s, 'request_usage_renewal');
    ok(a3 && a3.extra_days === 45 && a3.fee_minor === 12050 && a3.note === 'Spring push' && a3.target_brief === '00000000-0000-4000-8000-0000000000b3', 'edited terms are sent in minor units', JSON.stringify(a3));
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 1280');
    await s.ctx.close();

    s = await open(b, { refuse: true, w: 390 });
    await openCard(s);
    await s.p.click('[data-ut-one]');
    await s.p.waitForTimeout(500);
    ok(/already waiting/.test(await s.p.locator('[data-ut-renew] [data-ut-error]').first().innerText()) && !(await s.p.locator('[data-ut-one]').first().isDisabled()), 'a refusal shows the reason and the button works again');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390');
    await s.ctx.close();

    s = await open(b, { rows: [] });
    await openCard(s);
    ok(/No signed deals yet/.test(await s.p.locator('[data-usage-tracker]').innerText()), 'empty state');
    await s.ctx.close();

    s = await open(b, { failFirst: true });
    await openCard(s);
    ok(await s.p.locator('[data-ut-load-error]').count() === 1, 'a failed load says so');
    await s.p.click('[data-usage-tracker] > summary'); await s.p.click('[data-usage-tracker] > summary');
    await s.p.waitForSelector('[data-usage-tracker][data-ut-done]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-ut-state]').count() === 5, 'reopening tries again');
    await s.ctx.close();

    s = await open(b, { off: 'usage_tracker' });
    ok(await s.p.locator('[data-usage-tracker]').count() === 0 && !s.calls.includes('usage_assets'), 'feature switch off: no card, no calls');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
