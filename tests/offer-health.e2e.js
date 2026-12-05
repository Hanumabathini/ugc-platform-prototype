/* Offer health check (js/offer-health-live.js, research idea B1) against fixture answers.
 *   rules: CH_OFFER_HEALTH.check flags perpetual wording, long paid usage, AI and likeness, unlimited / many revisions,
 *     long payment terms, missing cancellation, wide or long exclusivity, whitelisting with organic usage; standard terms
 *     raise nothing
 *   drafting (brand, first offer form): the panel updates as fields change, explains why, offers safer presets that fill
 *     the field, links to Help, and never blocks sending
 *   reviewing (creator, open offer): the same flags under the version, no presets, accepting still works
 *   switch off: no panel, sending unchanged
 * Run: python3 -m http.server 8765 & node tests/offer-health.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const old = '2026-11-01T10:00:00Z';
const RISKY = { id: AG, brief_id: BR, creator_id: CR, version: 1, proposed_by: ME, amount_minor: 50000, currency: 'USD', payment_due_days: 90, deliverables: 'Two videos. Brand owns the content in perpetuity.',
  production_deadline: '2026-12-20', revision_allowance: 6, usage: 'organic_and_paid', paid_usage_days: 730, whitelisting: 'permitted', ai_and_likeness: 'permitted', exclusivity: 'No other brand for the term',
  exclusivity_days: 180, category: 'beauty', cancellation_terms: 'None', dispute_procedure: 'Talk first.', terms_hash: 'h', created_at: old, status: 'pending' };

async function open(b, o = {}) {
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  const me = side === 'creator' ? CR : ME, offered = !!o.offered;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    const deal = [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open',
      my_side: side, my_org_role: side === 'creator' ? null : 'owner', executed_agreement_id: null, latest_agreement_id: offered ? AG : null, latest_version: offered ? 1 : null, latest_status: offered ? 'pending' : null,
      delivery_status: null, payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }];
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(deal);
    if (fn === 'propose_agreement') return j(AG);
    if (fn === 'accept_agreement') return j(null);
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j(offered ? [RISKY] : []);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/deal-room/live/' + BR + '/' + CR);
  await p.waitForSelector('[data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(400);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const keys = s => s.p.$$eval('form[data-live-form="propose"] [data-oh-flag]', els => els.map(e => e.getAttribute('data-oh-flag')).sort().join(','));
const F = 'form[data-live-form="propose"]';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b);
    const std = { payment_due_days: 15, revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', exclusivity: '', cancellation_terms: 'Either side may cancel in writing before production starts.', deliverables: 'Two videos.' };
    const rule = async t => (await s.p.evaluate(t2 => window.CH_OFFER_HEALTH.check(t2).map(f => f.key + ':' + f.level), t)).sort().join(',');
    ok(await rule(std) === '', 'rules: standard terms raise nothing');
    ok(await rule(RISKY) === 'excl_long:watch,excl_wide:high,likeness:high,no_cancellation:high,payment_long:high,perpetual:high,revisions_many:watch,usage_long:high', 'rules: the risky offer raises each flag', await rule(RISKY));
    ok(await rule(Object.assign({}, std, { usage: 'paid', paid_usage_days: 400 })) === 'usage_long:watch', 'rules: 366-729 paid days is worth checking, 730+ is a close look');
    ok(await rule(Object.assign({}, std, { payment_due_days: 45 })) === 'payment_long:watch' && await rule(Object.assign({}, std, { payment_due_days: 30 })) === '', 'rules: 31-60 payment days is worth checking; 30 is fine');
    ok(await rule(Object.assign({}, std, { deliverables: 'Unlimited revisions until the brand is happy.', revision_allowance: 9 })) === 'revisions_unlimited:high', 'rules: unlimited-revision wording wins over the count');
    ok(await rule(Object.assign({}, std, { whitelisting: 'permitted' })) === 'whitelist_mismatch:watch', 'rules: whitelisting with organic-only usage');
    ok(await rule(Object.assign({}, std, { cancellation_terms: 'n/a' })) === 'no_cancellation:high', 'rules: n/a is not a cancellation clause');

    ok(await s.p.locator(F).count() === 1, 'fixture: brand sees the first offer form');
    ok(await s.p.locator(F + ' [data-oh-clear]').count() === 1, 'drafting: default terms show a clear result');
    ok(await s.p.locator(F + ' [data-oh-panel] + .dr-row button[type=submit]').count() === 1, 'drafting: the panel sits just above Send offer');
    await s.p.fill(F + ' [name=dueDays]', '90');
    await s.p.selectOption(F + ' [name=ai]', 'permitted');
    await s.p.fill(F + ' [name=revisions]', '7');
    await s.p.fill(F + ' [name=cancellation]', 'None');
    ok(await keys(s) === 'likeness,no_cancellation,payment_long,revisions_many', 'drafting: flags follow the fields as they change', await keys(s));
    const ptxt = await s.p.locator(F + ' [data-oh-panel]').innerText();
    ok(/4 things people often dispute \(3 worth a close look\)/.test(ptxt) && /not legal advice/.test(ptxt) && /never block sending/.test(ptxt), 'drafting: plain-language header; informs, never blocks', ptxt);
    ok(await s.p.locator(F + ' [data-oh-panel] a[href="help.html#reading-an-offer"]').count() === 1, 'drafting: links to Reading an offer in Help');
    await s.p.click(F + ' [data-oh-flag="likeness"] summary');
    ok(/face, voice or likeness/.test(await s.p.locator(F + ' [data-oh-flag="likeness"] details').innerText()), 'drafting: Why it matters explains the clause');
    await s.p.click(F + ' [data-oh-preset="payment_long"]');
    ok(await s.p.inputValue(F + ' [name=dueDays]') === '30' && !(await keys(s)).includes('payment_long'), 'preset: Use 30 days fills the field and clears the flag');
    ok(await s.p.locator(F + ' [data-oh-flag="likeness"] details[open]').count() === 1, 'an open explainer stays open while the panel updates');
    await s.p.click(F + ' [data-oh-preset="likeness"]');
    await s.p.click(F + ' [data-oh-preset="no_cancellation"]');
    ok(await s.p.inputValue(F + ' [name=ai]') === 'not_permitted' && /work to date is paid/.test(await s.p.inputValue(F + ' [name=cancellation]')), 'presets: likeness off, standard cancellation clause');
    await s.p.click(F + ' button[type=submit]');
    await s.p.waitForTimeout(500);
    const a = last(s, 'propose_agreement');
    ok(a && a.terms && a.terms.revision_allowance === 7 && a.terms.payment_due_days === 30 && a.terms.ai_and_likeness === 'not_permitted', 'a remaining flag (7 revisions) does not block sending', JSON.stringify(a && a.terms));
    await s.ctx.close();

    s = await open(b, { side: 'creator', offered: true, w: 390 });
    const art = 'article[data-version="1"]';
    await s.p.waitForSelector(art + ' [data-oh-panel="review"]', { timeout: 5000 }).catch(() => {});
    const rk = await s.p.$$eval(art + ' [data-oh-flag]', els => els.map(e => e.getAttribute('data-oh-flag')).sort().join(','));
    ok(rk === 'excl_long,excl_wide,likeness,no_cancellation,payment_long,perpetual,revisions_many,usage_long', 'reviewing: the creator sees the flags on the open offer', rk);
    ok(await s.p.locator(art + ' [data-oh-preset]').count() === 0 && /never block accepting/.test(await s.p.locator(art + ' [data-oh-panel]').innerText()), 'reviewing: no presets; never blocks accepting');
    ok(await s.p.locator(art + ' table + [data-oh-panel]').count() === 1, 'reviewing: shown right under the terms');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390');
    await s.p.click(art + ' [data-live="accept"]');
    await s.p.waitForTimeout(400);
    ok(s.calls.includes('accept_agreement'), 'reviewing: Accept still works');
    await s.ctx.close();

    s = await open(b, { side: 'business', offered: true });
    await s.p.waitForSelector('article[data-version="1"] [data-oh-panel]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('article[data-version="1"] [data-oh-flag]').count() === 8, 'reviewing: the brand sees the same checks');
    await s.ctx.close();

    s = await open(b, { off: 'offer_health' });
    ok(await s.p.locator(F).count() === 1 && await s.p.locator('[data-oh-panel]').count() === 0 && !(await s.p.evaluate(() => !!window.CH_OFFER_HEALTH)), 'switch off: no panel');
    await s.p.click(F + ' button[type=submit]');
    await s.p.waitForTimeout(400);
    ok(s.calls.includes('propose_agreement'), 'switch off: sending unchanged');
    await s.ctx.close();
    s = await open(b, { side: 'creator', offered: true, off: 'offer_health' });
    ok(await s.p.locator('article[data-version="1"]').count() === 1 && await s.p.locator('[data-oh-panel]').count() === 0, 'switch off: no review panel');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
