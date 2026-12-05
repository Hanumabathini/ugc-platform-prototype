/* Kick-off checklist (js/kickoff-live.js, research idea C1) against fixture answers.
 *   signed deal (creator): card under the status card; five items labelled for the creator; the other side's ticks;
 *     the shipment record on the product item; ticking calls confirm_kickoff and repaints progress; unticking works;
 *     a refusal reverts the box and shows why
 *   brand side: brand labels; viewer cannot tick; stalled flag after 5 days; complete folds to one line
 *   unsigned deal: nothing shown
 *   switch off: nothing shown, nothing read
 * Run: python3 -m http.server 8765 & node tests/kickoff.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const old = '2026-12-01T10:00:00Z';

async function open(b, o = {}) {
  const side = o.side || 'creator', role = o.role || 'owner';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  const me = side === 'creator' ? CR : ME, signed = o.signed !== false;
  const st = { agreement_id: AG, signed_at: old, deadline: '2026-12-20', deliverables: 'Two videos.', side, can_tick: side === 'creator' || role !== 'viewer',
    ticks: [{ item: 'brief', side: side === 'creator' ? 'business' : 'creator', note: '', confirmed_at: old, by: 'Other' }, { item: 'product', side: side === 'creator' ? 'business' : 'creator', note: 'Shipped Monday', confirmed_at: old, by: 'Other' }],
    done: 2, total: 10, completed_at: o.complete ? '2026-12-03T10:00:00Z' : null, days_since_signing: o.stalled ? 6 : 1, stalled: !!o.stalled,
    shipments: [{ carrier: 'UPS', tracking_reference: '1Z999', shipped_on: '2026-12-01', received_at: null }] };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    const deal = [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open',
      my_side: side, my_org_role: side === 'creator' ? null : role, executed_agreement_id: signed ? AG : null, latest_agreement_id: AG, latest_version: 1, latest_status: signed ? 'executed' : 'pending',
      delivery_status: signed ? 'not_submitted' : null, payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }];
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role, name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(deal);
    if (fn === 'kickoff_status') return j(signed ? st : null);
    if (fn === 'confirm_kickoff') {
      const a = JSON.parse(body);
      if (o.refuse) return j({ message: 'This deal is closed.' }, 400);
      st.ticks = st.ticks.filter(t => !(t.item === a.target_item && t.side === side));
      if (a.done) st.ticks.push({ item: a.target_item, side, note: '', confirmed_at: old, by: 'Me' });
      st.done = st.ticks.length; return j(st);
    }
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, version: 1, proposed_by: ME, amount_minor: 80000, currency: 'USD', payment_due_days: 30, deliverables: 'Two videos.', production_deadline: '2026-12-20',
      revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j([V]);
    if (t === 'agreement_acceptances') return j(signed ? [{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }] : []);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role, org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/deal-room/live/' + BR + '/' + CR);
  await p.waitForSelector('[data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(500);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, { w: 390 });
    await s.p.waitForSelector('[data-kickoff]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-live-status] + [data-kickoff="open"]').count() === 1, 'signed deal: the checklist sits under the status card');
    ok(await s.p.locator('[data-ko-item]').count() === 5 && /Product or assets received/.test(await txt(s, '[data-ko-item="product"]')) && /Brief understood/.test(await txt(s, '[data-ko-item="brief"]')), 'five items, labelled for the creator');
    ok(/2 of 10 confirmed/.test(await txt(s, '[data-ko-progress]')), 'progress');
    ok(/Confirmed/.test(await txt(s, '[data-ko-theirs="product"]')) && /Shipped Monday/.test(await txt(s, '[data-ko-theirs="product"]')) && /Not yet/.test(await txt(s, '[data-ko-theirs="access"]')), "the brand's ticks and notes are shown");
    ok(/UPS 1Z999, shipped Dec 1, 2026, not marked received yet/.test(await txt(s, '[data-ko-shipment]')), 'the product item shows the shipment record');
    ok(/Signed deadline: Dec 20, 2026/.test(await txt(s, '[data-ko-item="deadline"]')), 'the deadline item shows the signed deadline');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390');
    await s.p.check('[data-ko-tick="brief"]');
    await s.p.waitForFunction(() => /3 of 10/.test((document.querySelector('[data-ko-progress]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
    const a = last(s, 'confirm_kickoff');
    ok(a && a.target_brief === BR && a.target_creator === CR && a.target_item === 'brief' && a.done === true, 'ticking calls confirm_kickoff', JSON.stringify(a));
    ok(/3 of 10 confirmed/.test(await txt(s, '[data-ko-progress]')) && await s.p.isChecked('[data-ko-tick="brief"]'), 'progress repaints from the answer');
    await s.p.uncheck('[data-ko-tick="brief"]');
    await s.p.waitForTimeout(400);
    ok(last(s, 'confirm_kickoff').done === false && /2 of 10/.test(await txt(s, '[data-ko-progress]')), 'unticking works until complete');
    ok(!s.calls.includes('kickoff_status') || s.calls.filter(c => c === 'kickoff_status').length === 1, 'status read once');
    await s.ctx.close();

    s = await open(b, { refuse: true });
    await s.p.waitForSelector('[data-ko-tick="access"]', { timeout: 5000 }).catch(() => {});
    await s.p.check('[data-ko-tick="access"]').catch(() => {});
    await s.p.waitForTimeout(400);
    ok(!(await s.p.isChecked('[data-ko-tick="access"]')) && /closed/.test(await txt(s, '[data-ko-error]')), 'a refusal reverts the box and says why');
    await s.ctx.close();

    s = await open(b, { side: 'business', stalled: true });
    await s.p.waitForSelector('[data-kickoff]', { timeout: 5000 }).catch(() => {});
    ok(/Product shipped or assets shared/.test(await txt(s, '[data-ko-item="product"]')) && /Brief is final/.test(await txt(s, '[data-ko-item="brief"]')), 'brand labels');
    ok(/still open 6 days after signing/.test(await txt(s, '[data-ko-stalled]')) && /has not moved/.test(await txt(s, '[data-ko-stalled]')), 'stalled flag after 5 days');
    await s.ctx.close();

    s = await open(b, { side: 'business', role: 'viewer' });
    await s.p.waitForSelector('[data-kickoff]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-ko-tick]:disabled').count() === 5 && await s.p.locator('[data-ko-readonly]').count() === 1, 'viewer: read-only');
    await s.ctx.close();

    s = await open(b, { complete: true });
    await s.p.waitForSelector('[data-kickoff]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-kickoff="complete"]').count() === 1 && /Kick-off complete/.test(await txt(s, '[data-kickoff]')) && await s.p.locator('[data-ko-tick]').count() === 0, 'complete: one line, no boxes');
    await s.ctx.close();

    s = await open(b, { signed: false });
    ok(await s.p.locator('[data-kickoff]').count() === 0, 'unsigned deal: nothing shown');
    await s.ctx.close();

    s = await open(b, { off: 'kickoff' });
    ok(await s.p.locator('[data-live-status]').count() === 1 && await s.p.locator('[data-kickoff]').count() === 0 && !s.calls.includes('kickoff_status'), 'switch off: nothing shown, nothing read');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
