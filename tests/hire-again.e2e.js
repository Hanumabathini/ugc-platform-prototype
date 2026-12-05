/* Hire again, prefilled from the previous terms (js/hire-again-live.js, platform upgrade 5) against fixture answers.
 *   done deal (brand owner): "Hire again with the same terms" loads hire_again_terms and shows an editor with the signed
 *     fee, usage, paid days, revisions, payment days, permissions, deliverables and the suggested deadline; validation;
 *     sending calls hire_again with the edited terms and goes to the new deal; a refusal shows the reason; Cancel closes it
 *   new deal (invitation accepted, no offer yet): the first offer form is filled from hire_again_draft with a note;
 *     no draft leaves the form as it was; creator side never asks for it
 *   switch off: no button, no prefill, the existing Rehire form still works
 * Permissions are enforced by the database (hire-again.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/hire-again.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', NB = '00000000-0000-4000-8000-0000000000b9', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const old = '2026-11-01T10:00:00Z';
const TERMS = { source_brief: BR, source_title: 'Serum demo', creator_id: CR, creator_name: 'Fixture Creator', signed_version: 1, suggested_deadline: '2026-12-26', span_days: 21,
  compensation: 'paid', deliverable_count: 2, platforms: 'TikTok',
  terms: { amount_minor: 80000, currency: 'USD', payment_due_days: 30, deliverables: 'Two 30s vertical videos.', revision_allowance: 2, usage: 'organic_and_paid', paid_usage_days: 90,
    whitelisting: 'permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Cancel before production.', dispute_procedure: 'Talk first.' } };
const DRAFT = { source_brief: BR, source_title: 'Serum demo', created_at: old,
  terms: Object.assign({}, TERMS.terms, { amount_minor: 90000, paid_usage_days: 60, production_deadline: '2026-12-28', category: 'beauty', exclusivity_days: 30, review_days: 5 }) };

async function open(b, deal, o = {}) {
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  const me = side === 'creator' ? CR : ME;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    const done = [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open',
      my_side: side, my_org_role: side === 'creator' ? null : 'owner', executed_agreement_id: AG, latest_agreement_id: AG, latest_version: 1,
      delivery_status: 'approved', payment_status: 'not_due', application_status: null, invitation_status: 'accepted', latest_round: 1 }];
    const fresh = [{ brief_id: NB, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open',
      my_side: side, my_org_role: side === 'creator' ? null : 'owner', executed_agreement_id: null, latest_agreement_id: null, latest_version: null,
      delivery_status: null, payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }];
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(done.concat(fresh));
    if (fn === 'hire_again_terms') { if (o.failTerms) return j({ message: 'Hire again starts from approved work with this creator.' }, 400); return j(TERMS); }
    if (fn === 'hire_again') { if (o.refuse) return j({ message: 'Choose a new deadline in the future.' }, 400); return j(NB); }
    if (fn === 'hire_again_draft') return j(o.noDraft ? null : DRAFT);
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const isNew = (u.search || '').includes(NB);
    const V = { id: AG, brief_id: BR, creator_id: CR, version: 1, proposed_by: ME, amount_minor: 80000, currency: 'USD', payment_due_days: 30, deliverables: 'Two 30s vertical videos.', production_deadline: '2026-11-20',
      revision_allowance: 2, usage: 'organic_and_paid', paid_usage_days: 90, whitelisting: 'permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: isNew ? NB : BR, org_id: ORG, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: isNew ? 90000 : 80000, currency: 'USD', deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic_and_paid', paid_usage_days: 60, deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j(isNew ? [] : [V]);
    if (t === 'agreement_acceptances') return j(isNew ? [] : [{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }]);
    if (t === 'delivery_submissions') return j(isNew ? [] : [{ id: 'd1', brief_id: BR, creator_id: CR, round: 1, agreement_id: AG, note: 'Round one', content_url: 'https://example.test/v1', asset_ids: [], created_at: old }]);
    if (t === 'delivery_reviews') return j(isNew ? [] : [{ submission_id: 'd1', decision: 'approved', feedback: null, reviewed_by: ME, created_at: old }]);
    if (t === 'work_history_entries') return j(isNew ? [] : [{ id: 'w1', brief_id: BR, creator_id: CR, org_id: ORG, agreement_id: AG, submission_id: 'd1', title: 'Serum demo', deliverables: 'Two 30s vertical videos.', approved_at: old }]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/deal-room/live/' + deal + '/' + CR);
  await p.waitForSelector('[data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(400);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const val = (s, n) => s.p.locator('[data-ha-form] [name="' + n + '"]').inputValue();

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, BR);
    ok(await s.p.locator('form[data-live-form="rehire"]').count() === 1, 'fixture: done deal shows the existing Rehire form');
    ok(await s.p.locator('[data-hire-again] [data-ha-open]').count() === 1, 'a Hire again with the same terms button sits next to it');
    ok(!s.calls.includes('hire_again_terms'), 'nothing is fetched until clicked');
    await s.p.click('[data-ha-open]');
    await s.p.waitForSelector('[data-ha-form]', { timeout: 5000 }).catch(() => {});
    const a0 = last(s, 'hire_again_terms');
    ok(a0 && a0.source_brief === BR && a0.target_creator === CR, 'reads hire_again_terms for this deal', JSON.stringify(a0));
    ok(await val(s, 'amount') === '800' && await val(s, 'currency') === 'USD' && await val(s, 'deadline') === '2026-12-26' && await val(s, 'dueDays') === '30', 'fee, currency, suggested deadline, payment days prefilled');
    ok(await val(s, 'usage') === 'organic_and_paid' && await val(s, 'paidDays') === '90' && await val(s, 'revisions') === '2' && await val(s, 'whitelisting') === 'permitted' && await val(s, 'ai') === 'not_permitted', 'usage, paid days, revisions, permissions prefilled');
    ok(await val(s, 'deliverables') === 'Two 30s vertical videos.', 'deliverables prefilled');
    const ft = await s.p.locator('[data-ha-form]').innerText();
    ok(/version 1 of .Serum demo/.test(ft) && /invites Fixture Creator/.test(ft) && /nothing is signed until both of you accept/.test(ft), 'source and what happens next are explained');
    await s.p.fill('[data-ha-form] [name=paidDays]', '0');
    await s.p.evaluate(() => { document.querySelector('[data-ha-form]').noValidate = true; });
    await s.p.click('[data-ha-form] button[type=submit]');
    ok(/1 to 3650/.test(await s.p.locator('[data-ha-error]').innerText()) && !s.calls.includes('hire_again'), 'bad paid days are refused before sending');
    await s.p.fill('[data-ha-form] [name=paidDays]', '60'); await s.p.fill('[data-ha-form] [name=amount]', '900');
    await s.p.click('[data-ha-form] button[type=submit]');
    await s.p.waitForFunction(nb => location.hash.includes(nb), NB, { timeout: 5000 }).catch(() => {});
    const a1 = last(s, 'hire_again');
    ok(a1 && a1.source_brief === BR && a1.target_creator === CR && a1.new_deadline === '2026-12-26' && a1.terms.amount_minor === 90000 && a1.terms.paid_usage_days === 60 && a1.terms.usage === 'organic_and_paid' && a1.terms.whitelisting === 'permitted' && a1.terms.payment_due_days === 30, 'sends the edited terms in minor units', JSON.stringify(a1));
    ok((await s.p.evaluate(() => location.hash)) === '#/deal-room/live/' + NB + '/' + CR, 'goes to the new deal');
    await s.p.waitForSelector('[data-ha-prefilled]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('[data-ha-prefilled]').count() === 1, 'the new deal opens with the offer form filled');
    await s.ctx.close();

    s = await open(b, NB);
    await s.p.waitForSelector('[data-ha-prefilled]', { timeout: 8000 }).catch(() => {});
    const pf = 'form[data-live-form="propose"]';
    const v = n => s.p.locator(pf + ' [name="' + n + '"]').inputValue();
    ok(await v('amount') === '900' && await v('paidDays') === '60' && await v('deadline') === '2026-12-28' && await v('dueDays') === '30' && await v('usage') === 'organic_and_paid', 'first offer: fee, paid days, deadline, payment days, usage from the draft');
    ok(await v('whitelisting') === 'permitted' && await v('revisions') === '2' && await v('reviewDays') === '5' && await v('category') === 'beauty' && await v('exclDays') === '30' && await v('cancellation') === 'Cancel before production.', 'first offer: permissions, revisions, review window, exclusivity and clauses from the draft');
    ok(/Filled in from your hire-again terms \(from .Serum demo., \$900\)/.test(await s.p.locator('[data-ha-prefilled]').innerText()), 'note says where it came from');
    ok(s.calls.filter(f => f === 'hire_again_draft').length === 1 && JSON.parse(s.bodies.find(x => x[0] === 'hire_again_draft')[1]).target_brief === NB, 'draft read once for this deal');
    ok(!s.calls.includes('propose_agreement'), 'nothing is offered until the brand sends it');
    await s.ctx.close();

    s = await open(b, NB, { noDraft: true });
    await s.p.waitForTimeout(400);
    ok(await s.p.locator('[data-ha-prefilled]').count() === 0 && (await s.p.locator('form[data-live-form="propose"] [name=amount]').inputValue()) === '900', 'no draft: the form keeps its brief defaults');
    await s.ctx.close();

    s = await open(b, NB, { side: 'creator' });
    ok(!s.calls.includes('hire_again_draft') && await s.p.locator('[data-ha-prefilled]').count() === 0, 'creator side: no draft is asked for');
    await s.ctx.close();

    s = await open(b, BR, { failTerms: true, w: 390 });
    await s.p.click('[data-ha-open]');
    await s.p.waitForSelector('[data-ha-load-error]', { timeout: 5000 }).catch(() => {});
    ok(/approved work/.test(await s.p.locator('[data-ha-load-error]').innerText()) && !(await s.p.locator('[data-ha-open]').isDisabled()), 'a refused load shows the reason; the button works again');
    await s.ctx.close();

    s = await open(b, BR, { refuse: true, w: 390 });
    await s.p.click('[data-ha-open]');
    await s.p.waitForSelector('[data-ha-form]', { timeout: 5000 }).catch(() => {});
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390 with the editor open');
    await s.p.click('[data-ha-form] button[type=submit]');
    await s.p.waitForTimeout(400);
    ok(/future/.test(await s.p.locator('[data-ha-error]').innerText()) && !(await s.p.locator('[data-ha-form] button[type=submit]').isDisabled()), 'a refusal shows the reason');
    await s.p.click('[data-ha-cancel]');
    ok(await s.p.locator('[data-ha-form]').count() === 0 && await s.p.locator('[data-ha-open]').isVisible(), 'Cancel closes the editor');
    await s.ctx.close();

    s = await open(b, BR, { off: 'hire_again' });
    ok(await s.p.locator('[data-hire-again]').count() === 0 && await s.p.locator('form[data-live-form="rehire"]').count() === 1, 'switch off: no button; Rehire stays');
    await s.ctx.close();
    s = await open(b, NB, { off: 'hire_again' });
    ok(!s.calls.includes('hire_again_draft') && await s.p.locator('[data-ha-prefilled]').count() === 0, 'switch off: no prefill');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
