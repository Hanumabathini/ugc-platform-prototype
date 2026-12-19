/* Creator home (js/creator-home-live.js, research idea R1), fixture answers on the stub project.
 *   creator on Home: greeting with the first name, summary row (open deals with waiting count, owed with overdue count,
 *     paid this month, several currencies joined), this month's checklist with progress; auto items are marks, not
 *     controls; the rate check ticks and unticks through set_home_check; a refused tick rolls back and shows the reason
 *   a failed load shows the reason and Try again reloads; 390px has no sideways scroll; tiles link to the deal desk
 *   business accounts: nothing added, nothing read; switch off (creator_home): nothing added, nothing read
 * Sums, months and privacy are enforced by the database (creator-home.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/creator-home.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const HOME = (rates) => ({ name: 'Fixture Ana Rivera', month: '2026-12-01',
  summary: { open_deals: 3, waiting_on_you: 2, owed: { USD: 70000, EUR: 12050 }, overdue: 1, paid_this_month: { USD: 30000 }, awaiting_receipt: 1 },
  checklist: [{ item: 'reply', auto: true, done: false, count: 2 }, { item: 'receipts', auto: true, done: false, count: 1 }, { item: 'overdue', auto: true, done: false, count: 1 },
    { item: 'portfolio', auto: true, done: true, count: null }, { item: 'rates', auto: false, done: !!rates, count: null }] });

async function open(b, role, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role, name: 'Fixture Ana Rivera' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], st = { rates: false, failLoad: o.failLoad || 0 };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(r.request().postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'creator_home') { if (st.failLoad-- > 0) return j({ message: 'Only creator accounts have a creator home.' }, 400); return j(o.home || HOME(st.rates)); }
    if (fn === 'set_home_check') { if (o.refuse) return j({ message: 'That item is worked out from your deals and cannot be ticked by hand.' }, 400); st.rates = !!body.done; return j(HOME(st.rates)); }
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'profiles') return j([{ id: ME, account_type: role, display_name: 'Fixture Ana Rivera' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/feed');
  await p.waitForSelector('section[data-feed-shared]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(800);
  return { ctx, p, calls, bodies, st };
}
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'creator');
    await s.p.waitForSelector('[data-chh][data-chh-ready]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-chh]').count() === 1, 'creator Home: the creator home card is there');
    ok(await s.p.evaluate(() => { const a = document.querySelector('[data-chh]'), f = document.querySelector('section[data-feed-shared]'); return !!(a && f && (a.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'it sits above the community feed');
    ok(/^Good (morning|afternoon|evening), Fixture$/.test((await txt(s, '#chhTitle')).trim()), 'greeting with the first name', await txt(s, '#chhTitle'));
    ok(/December 2026 at a glance/.test(await txt(s, '[data-chh]')), 'says which month');
    const open1 = await txt(s, '[data-chh-tile="open"]'), owed = await txt(s, '[data-chh-tile="owed"]'), paid = await txt(s, '[data-chh-tile="paid"]');
    ok(/Open deals/.test(open1) && /\b3\b/.test(open1) && /2 waiting on you/.test(open1), 'open deals tile', open1);
    ok(/Owed to you/.test(owed) && /€120\.50 \+ \$700/.test(owed) && /1 payment overdue/.test(owed), 'owed tile joins currencies and counts overdue', owed);
    ok(/Paid this month/.test(paid) && /\$300/.test(paid) && /1 reported, waiting for you to confirm/.test(paid), 'paid this month tile', paid);
    ok((await s.p.locator('[data-chh-tile]').evaluateAll(a => a.map(x => x.getAttribute('href')))).every(h => h === '#/deal-room/live'), 'tiles link to the deal desk');
    ok(/never holds or moves money/.test(await txt(s, '[data-chh]')), 'says Creator Hub never holds money');
    ok((await txt(s, '[data-chh-progress]')) === '1 of 5 done', 'checklist progress', await txt(s, '[data-chh-progress]'));
    ok(/Reply to deals waiting on you\s*2 waiting/.test(await txt(s, '[data-chh-item="reply"]')), 'auto item with its count');
    ok(await s.p.locator('[data-chh-item="portfolio"] .chh-mark.done').count() === 1 && await s.p.locator('[data-chh-item="reply"] input, [data-chh-item="portfolio"] input').count() === 0, 'auto items are marks, not controls');
    ok((await s.p.locator('[data-chh-item="portfolio"] a').getAttribute('href')) === '#/profile', 'portfolio item links to the profile');
    await s.p.check('[data-chh-tick="rates"]');
    await s.p.waitForFunction(() => document.querySelector('[data-chh-progress]') && document.querySelector('[data-chh-progress]').textContent === '2 of 5 done', null, { timeout: 5000 }).catch(() => {});
    const tick = s.bodies.filter(x => x[0] === 'set_home_check').map(x => x[1]);
    ok(tick.length === 1 && tick[0].check_item === 'rates' && tick[0].done === true && (await txt(s, '[data-chh-progress]')) === '2 of 5 done', 'ticking the rate check saves it', JSON.stringify(tick));
    await s.p.uncheck('[data-chh-tick="rates"]');
    await s.p.waitForFunction(() => document.querySelector('[data-chh-progress]').textContent === '1 of 5 done', null, { timeout: 5000 }).catch(() => {});
    ok(s.bodies.filter(x => x[0] === 'set_home_check').pop()[1].done === false && !(await s.p.isChecked('[data-chh-tick="rates"]')), 'unticking saves it');
    ok(s.calls.filter(f => f === 'creator_home').length === 1, 'home read once');
    await s.ctx.close();

    s = await open(b, 'creator', { refuse: true });
    await s.p.waitForSelector('[data-chh-ready]', { timeout: 5000 }).catch(() => {});
    await s.p.check('[data-chh-tick="rates"]');
    await s.p.waitForSelector('[data-chh-error]:not([hidden])', { timeout: 5000 }).catch(() => {});
    ok(/cannot be ticked by hand/.test(await txt(s, '[data-chh-error]')) && !(await s.p.isChecked('[data-chh-tick="rates"]')) && await s.p.isEnabled('[data-chh-tick="rates"]'), 'a refused tick rolls back and shows the reason');
    await s.ctx.close();

    s = await open(b, 'creator', { failLoad: 1 });
    await s.p.waitForSelector('[data-chh-load-error]', { timeout: 5000 }).catch(() => {});
    ok(/Only creator accounts have a creator home/.test(await txt(s, '[data-chh-load-error]')), 'a failed load shows the reason');
    await s.p.click('[data-chh-retry]');
    await s.p.waitForSelector('[data-chh-ready]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-chh-tile]').count() === 3, 'Try again reloads');
    await s.ctx.close();

    s = await open(b, 'creator', { home: { name: '', month: '2026-12-01', summary: { open_deals: 0, waiting_on_you: 0, owed: {}, overdue: 0, paid_this_month: {}, awaiting_receipt: 0 },
      checklist: [{ item: 'reply', auto: true, done: true, count: 0 }, { item: 'rates', auto: false, done: false, count: null }] } });
    await s.p.waitForSelector('[data-chh-ready]', { timeout: 5000 }).catch(() => {});
    const z = await txt(s, '[data-chh]');
    ok(/Nothing waiting on you/.test(z) && /Nothing overdue/.test(z) && (z.match(/\$0/g) || []).length === 2 && /^Good (morning|afternoon|evening)$/.test((await txt(s, '#chhTitle')).trim()), 'quiet month: zeros and no name', z.slice(0, 200));
    ok(!/\b0 waiting\b/.test(await txt(s, '[data-chh-item="reply"]')), 'no zero counts on done items');
    await s.ctx.close();

    s = await open(b, 'creator', { w: 390 });
    await s.p.waitForSelector('[data-chh-ready]', { timeout: 5000 }).catch(() => {});
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px: no sideways scroll');
    await s.ctx.close();

    s = await open(b, 'business');
    ok(!s.calls.includes('creator_home') && await s.p.locator('[data-chh]').count() === 0, 'business Home: nothing added, nothing read');
    await s.ctx.close();
    s = await open(b, 'creator', { off: 'creator_home' });
    ok(await s.p.locator('section[data-feed-shared]').count() === 1 && !s.calls.includes('creator_home') && await s.p.locator('[data-chh]').count() === 0, 'switch off: nothing added, nothing read');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
