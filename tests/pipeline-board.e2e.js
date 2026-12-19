/* Deals pipeline board (js/pipeline-board-live.js, research idea R2), fixture answers on the stub project.
 *   creator and brand desks: "Pipeline" above Connected deals with four columns (Lead, In talks, Signed, Paid) and counts;
 *   cards link to the deal, show terms version and status with amount, invoices link to the printable invoice, signed
 *   deals show what is owed and overdue; empty state; a failed load shows the reason and Try again reloads
 *   columns stack at 390px with no sideways scroll; read once; switch off (pipeline_board): nothing added, nothing read
 * Stages, sums and visibility are enforced by the database (deal-pipeline.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/pipeline-board.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const id = n => '00000000-0000-4000-8000-0000000000' + n;
const R = (b, title, stage, o) => Object.assign({ brief_id: id(b), creator_id: id('c1'), title, counterparty: 'Fixture Brand', stage, contract_version: null, contract_status: null,
  amount_minor: null, currency: null, turn: null, outstanding_minor: null, overdue: false, last_activity: '2026-12-04T10:00:00Z', invoices: [] }, o || {});
const PIPE = { side: 'creator', counts: { lead: 1, in_talks: 1, signed: 1, paid: 1 }, rows: [
  R('b1', 'Serum demo', 'lead'),
  R('b2', 'Cleanser launch', 'in_talks', { contract_version: 2, contract_status: 'proposed', amount_minor: 80000, currency: 'USD' }),
  R('b3', 'Toner reels', 'signed', { contract_version: 1, contract_status: 'signed', amount_minor: 100000, currency: 'USD', outstanding_minor: 70000, overdue: true,
    invoices: [{ id: id('e1'), number: 'CH-2026-0007', kind: 'deposit', amount_minor: 30000, currency: 'USD', due_date: '2026-11-20' }] }),
  R('b4', 'Mask unboxing', 'paid', { contract_version: 1, contract_status: 'signed', amount_minor: 50000, currency: 'EUR', outstanding_minor: 0 })] };

async function open(b, role, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role, name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], st = { failLoad: o.failLoad || 0 };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push(fn);
    if (fn === 'deal_pipeline') { if (st.failLoad-- > 0) return j({ message: 'Could not read the pipeline.' }, 400); return j(o.pipe || Object.assign({}, PIPE, { side: role === 'creator' ? 'creator' : 'business' })); }
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role, display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
  await p.waitForSelector('[data-pb][data-pb-ready], [data-pb-error]', { timeout: 5000 }).catch(() => {});
  return { ctx, p, calls };
}
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';

(async () => {
  const b = await chromium.launch();
  try {
    for (const role of ['creator', 'business']) {
      const s = await open(b, role);
      ok(await s.p.locator('[data-pb]').count() === 1, role + ' desk: Pipeline is there');
      ok(await s.p.evaluate(() => { const a = document.querySelector('[data-pb]'), d = document.getElementById('lvDeals'); return !!(a && d && (a.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING)); }), role + ': it sits above Connected deals');
      ok(JSON.stringify(await s.p.locator('[data-pb-col]').evaluateAll(a => a.map(x => [x.getAttribute('data-pb-col'), x.querySelector('[data-pb-count]').textContent]))) === JSON.stringify([['lead', '1'], ['in_talks', '1'], ['signed', '1'], ['paid', '1']]), role + ': four columns with counts');
      if (role === 'creator') {
        ok((await s.p.locator('[data-pb-col="lead"] .pb-title').getAttribute('href')) === '#/deal-room/live/' + id('b1') + '/' + id('c1'), 'card links to the deal');
        ok(/No terms yet/.test(await txt(s, '[data-pb-col="lead"] .pb-card')), 'a lead has no terms yet');
        ok(/Terms v2 proposed · \$800/.test(await txt(s, '[data-pb-col="in_talks"] .pb-card')), 'in talks: proposed terms with the amount');
        const sg = await txt(s, '[data-pb-col="signed"] .pb-card');
        ok(/Terms v1 signed · \$1,000/.test(sg) && /\$700 overdue/.test(sg), 'signed: terms and what is overdue', sg);
        ok((await s.p.locator('[data-pb-invoice="' + id('e1') + '"]').getAttribute('href')) === '#/deal-room/invoice/' + id('e1') && /Invoice CH-2026-0007 · deposit \$300/.test(sg), 'invoice links to the printable invoice');
        const pd = await txt(s, '[data-pb-col="paid"] .pb-card');
        ok(/€500/.test(pd) && !/overdue|to be paid/.test(pd), 'paid: nothing owed shown', pd);
        ok(/never holds or moves the money/.test(await txt(s, '[data-pb]')), 'says Creator Hub never holds money');
        ok(s.calls.filter(f => f === 'deal_pipeline').length === 1, 'read once');
      }
      await s.ctx.close();
    }
    let s = await open(b, 'creator', { w: 390 });
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px: no sideways scroll');
    ok(await s.p.evaluate(() => { const c = [...document.querySelectorAll('[data-pb-col]')]; return c.length === 4 && c[1].getBoundingClientRect().top > c[0].getBoundingClientRect().bottom - 1; }), '390px: columns stack');
    await s.ctx.close();
    s = await open(b, 'creator', { pipe: { side: 'creator', counts: { lead: 0, in_talks: 0, signed: 0, paid: 0 }, rows: [] } });
    ok(/No deals yet/.test(await txt(s, '[data-pb-empty]')), 'empty state');
    await s.ctx.close();
    s = await open(b, 'creator', { failLoad: 1 });
    ok(/Could not read the pipeline/.test(await txt(s, '[data-pb-error]')), 'a failed load shows the reason');
    await s.p.click('[data-pb-retry]');
    await s.p.waitForSelector('[data-pb-ready]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('.pb-card').count() === 4, 'Try again reloads');
    await s.ctx.close();
    s = await open(b, 'creator', { off: 'pipeline_board' });
    ok(await s.p.locator('[data-live-ready="desk"]').count() === 1 && !s.calls.includes('deal_pipeline') && await s.p.locator('[data-pb]').count() === 0, 'switch off: nothing added, nothing read');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
