/* Revision scope tags + add-on offers (js/revision-scope-live.js, research idea C2) against fixture answers.
 *   brand, round in review: rounds line (signed used/left); Request changes is tagged first; inside the brief calls
 *     request_revision(in_brief); outside the brief opens an add-on form prefilled from the feedback and sends
 *     propose_addon (no revision used); a usable add-on round can be picked; earlier rounds show their tag;
 *     Approve is unchanged (review_delivery path)
 *   creator: an open add-on from the brand can be accepted (with the terms hash), declined with a note or countered
 *   brand member (not owner/admin): told only an owner or admin can answer; own open add-on can be withdrawn
 *   switch off: plain review form, no add-ons
 * Rules are enforced by the database (revision-scope.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/revision-scope.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const S1 = '00000000-0000-4000-8000-0000000000d1', S2 = '00000000-0000-4000-8000-0000000000d2';
const AD1 = '00000000-0000-4000-8000-0000000000e1', AD2 = '00000000-0000-4000-8000-0000000000e2';
const old = '2026-11-01T10:00:00Z';
function addon(id, o) { return Object.assign({ id, title: 'Extra 15s cut-down', details: 'For Stories.', amount_minor: 15000, currency: 'USD', extra_days: 3, extra_rounds: 1, proposed_side: 'business', status: 'open', terms_hash: 'hash-' + id, submission_id: null, replaces: null, response_note: '', responded_at: null, created_at: old, rounds_used: 0 }, o); }

async function open(b, o = {}) {
  const side = o.side || 'business', role = o.role || 'owner';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  const me = side === 'creator' ? CR : ME;
  const state = { rounds: Object.assign({ signed: 2, signed_used: 1, addon: 0, addon_used: 0 }, o.rounds || {}), addons: (o.addons || []).slice(), tags: { [S1]: { scope: 'in_brief', addon_id: null, round: 1 } } };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    const deal = [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open',
      my_side: side, my_org_role: side === 'creator' ? null : role, executed_agreement_id: AG, latest_agreement_id: AG, latest_version: 1, latest_status: 'executed',
      delivery_status: 'in_review', payment_status: 'not_due', application_status: null, invitation_status: 'accepted', latest_round: 2 }];
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role, name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(deal);
    if (fn === 'deal_addons') return j({ side, can_sign: side === 'creator' || role === 'owner' || role === 'admin', can_manage: true, rounds: state.rounds, addons: state.addons, tags: state.tags });
    if (fn === 'request_revision') { if (o.refuse) return j({ message: 'All 2 agreed revision rounds are used.' }, 400); return j('changes_requested'); }
    if (fn === 'propose_addon') { const a = JSON.parse(body); state.addons.unshift(addon(AD2, { title: a.title, details: a.details, amount_minor: a.amount_minor, extra_days: a.extra_days, extra_rounds: a.extra_rounds, proposed_side: side })); return j(AD2); }
    if (fn === 'respond_addon') { const a = JSON.parse(body); const x = state.addons.find(y => y.id === a.target_addon); x.status = a.accept ? 'accepted' : 'declined'; x.response_note = a.note; return j(x.status); }
    if (fn === 'withdraw_addon') { const a = JSON.parse(body); state.addons.find(y => y.id === a.target_addon).status = 'withdrawn'; return j(null); }
    if (fn === 'review_delivery') return j('approved');
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, version: 1, proposed_by: ME, amount_minor: 80000, currency: 'USD', payment_due_days: 30, deliverables: 'Two videos.', production_deadline: '2026-12-20',
      revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j([V]);
    if (t === 'agreement_acceptances') return j([{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }]);
    if (t === 'delivery_submissions') return j([{ id: S1, brief_id: BR, creator_id: CR, round: 1, agreement_id: AG, note: 'Round one', content_url: 'https://example.test/v1', asset_ids: [], created_at: old },
      { id: S2, brief_id: BR, creator_id: CR, round: 2, agreement_id: AG, note: 'Round two', content_url: 'https://example.test/v2', asset_ids: [], created_at: old }]);
    if (t === 'delivery_reviews') return j([{ submission_id: S1, decision: 'changes_requested', feedback: 'Shorter hook', reviewed_by: ME, created_at: old }]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role, org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.type() === 'prompt' ? d.accept('Not this week.') : d.accept());
  await p.goto(BASE + '#/deal-room/live/' + BR + '/' + CR);
  await p.waitForSelector('[data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(500);
  return { ctx, p, calls, bodies, state };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const RF = 'form[data-live-form="review"]';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b);
    await s.p.waitForSelector('[data-rs-rounds]', { timeout: 5000 }).catch(() => {});
    ok(/1 of 2 signed rounds used \(1 left\)/.test(await txt(s, '[data-rs-rounds]')), 'rounds line: signed rounds used and left');
    ok(await s.p.locator('li[data-round="1"] [data-rs-tag="in_brief"]').count() === 1, 'round 1 shows its tag: inside the brief');
    ok(await s.p.locator(RF + ' [data-rs-scope] input[name=rs_scope]').count() === 2 && await s.p.locator(RF + ' input[value=in_brief]').isChecked(), 'review form: tag first; inside the brief is the default while rounds are left');
    await s.p.fill(RF + ' textarea[name=feedback]', 'Shorter hook. Brighter light.');
    await s.p.click(RF + ' button[value=changes]');
    await s.p.waitForTimeout(500);
    const r1 = last(s, 'request_revision');
    ok(r1 && r1.target_submission === S2 && r1.scope === 'in_brief' && r1.target_addon === null && r1.feedback === 'Shorter hook. Brighter light.', 'inside the brief: request_revision(in_brief)', JSON.stringify(r1));
    ok(!s.calls.includes('review_delivery'), 'and not the untagged review_delivery');
    await s.ctx.close();

    s = await open(b, { w: 390 });
    await s.p.waitForSelector(RF + ' [data-rs-scope]', { timeout: 5000 }).catch(() => {});
    await s.p.check(RF + ' input[value=new]');
    await s.p.fill(RF + ' textarea[name=feedback]', 'Add a 15s cut for Stories. Same footage.');
    await s.p.click(RF + ' button[value=changes]');
    await s.p.waitForSelector('[data-rs-form]', { timeout: 5000 }).catch(() => {});
    ok(!s.calls.includes('request_revision') && !s.calls.includes('review_delivery'), 'outside the brief: no revision is used');
    ok(await s.p.inputValue('[data-rs-form] [name=title]') === 'Add a 15s cut for Stories' && await s.p.inputValue('[data-rs-form] [name=details]') === 'Add a 15s cut for Stories. Same footage.', 'the add-on form is prefilled from the feedback');
    ok(/Outside the brief: send it as an add-on offer/.test(await txt(s, '[data-rs-ok]')), 'says what happens instead');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390 with the add-on form open');
    await s.p.fill('[data-rs-form] [name=amount]', '150');
    await s.p.click('[data-rs-form] button[type=submit]');
    await s.p.waitForSelector('[data-rs-addon="' + AD2 + '"]', { timeout: 5000 }).catch(() => {});
    const pa = last(s, 'propose_addon');
    ok(pa && pa.target_brief === BR && pa.target_creator === CR && pa.amount_minor === 15000 && pa.extra_days === 3 && pa.extra_rounds === 1 && pa.target_submission === S2, 'sends propose_addon in minor units, linked to the round', JSON.stringify(pa));
    ok(/Waiting for an answer/.test(await txt(s, '[data-rs-addon="' + AD2 + '"]')) && await s.p.locator('[data-rs-addon="' + AD2 + '"] [data-rs-withdraw]').count() === 1, 'the add-on is listed, waiting, and can be withdrawn by the brand');
    ok(await s.p.locator('[data-rs-new], [data-rs-form]').count() === 0, 'no second offer while one of yours is open');
    await s.p.click('[data-rs-withdraw="' + AD2 + '"]');
    await s.p.waitForTimeout(600);
    ok(last(s, 'withdraw_addon') && last(s, 'withdraw_addon').target_addon === AD2, 'withdraw calls withdraw_addon');
    await s.ctx.close();

    s = await open(b, { rounds: { signed_used: 2, addon: 2, addon_used: 1 }, addons: [addon(AD1, { status: 'accepted', extra_rounds: 2, rounds_used: 1, title: 'Raw footage' })] });
    await s.p.waitForSelector(RF + ' [data-rs-scope]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator(RF + ' input[value=in_brief]').isDisabled() && await s.p.locator(RF + ' input[value="addon:' + AD1 + '"]').isChecked(), 'no signed rounds left: the usable add-on round is the default');
    ok(/1 of 2 left/.test(await txt(s, RF + ' [data-rs-scope]')) && /add-on rounds used \(1 left\)/.test(await txt(s, '[data-rs-rounds]')), 'add-on rounds left are shown');
    await s.p.fill(RF + ' textarea[name=feedback]', 'Swap the b-roll.');
    await s.p.click(RF + ' button[value=changes]');
    await s.p.waitForTimeout(500);
    const r2 = last(s, 'request_revision');
    ok(r2 && r2.scope === 'addon' && r2.target_addon === AD1, 'uses the add-on round', JSON.stringify(r2));
    await s.ctx.close();

    s = await open(b, { refuse: true });
    await s.p.waitForSelector(RF + ' [data-rs-scope]', { timeout: 5000 }).catch(() => {});
    await s.p.fill(RF + ' textarea[name=feedback]', 'x y z');
    await s.p.click(RF + ' button[value=changes]');
    await s.p.waitForTimeout(400);
    ok(/All 2 agreed revision rounds/.test(await txt(s, RF + ' [data-rs-error]')) && !(await s.p.locator(RF + ' button[value=changes]').isDisabled()), 'a refusal shows the reason');
    await s.p.click(RF + ' button[value=approve]');
    await s.p.waitForTimeout(400);
    ok(s.calls.includes('review_delivery') && !s.bodies.some(x => x[0] === 'review_delivery' && JSON.parse(x[1]).approve === false), 'Approve is unchanged (review_delivery)');
    await s.ctx.close();

    s = await open(b, { side: 'creator', addons: [addon(AD1)] });
    await s.p.waitForSelector('[data-rs-addon="' + AD1 + '"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator(RF).count() === 0 && await s.p.locator('[data-rs-scope]').count() === 0, 'creator: no review form, no tag chooser');
    ok(/\$150 · \+3 days · 1 revision round/.test(await txt(s, '[data-rs-addon="' + AD1 + '"]')) && /proposed by the brand/.test(await txt(s, '[data-rs-addon="' + AD1 + '"]')), 'creator: sees what, price, days and rounds');
    await s.p.click('[data-rs-counter="' + AD1 + '"]');
    ok(await s.p.inputValue('[data-rs-form] [name=amount]') === '150' && await s.p.inputValue('[data-rs-form] [name=title]') === 'Extra 15s cut-down', 'counter: the form starts from their offer');
    await s.p.click('[data-rs-close]');
    await s.p.click('[data-rs-accept="' + AD1 + '"]');
    await s.p.waitForTimeout(600);
    const ac = last(s, 'respond_addon');
    ok(ac && ac.target_addon === AD1 && ac.accept === true && ac.expected_hash === 'hash-' + AD1, 'accept sends the terms hash', JSON.stringify(ac));
    await s.ctx.close();

    s = await open(b, { side: 'creator', addons: [addon(AD1)] });
    await s.p.waitForSelector('[data-rs-decline="' + AD1 + '"]', { timeout: 5000 }).catch(() => {});
    await s.p.click('[data-rs-decline="' + AD1 + '"]');
    await s.p.waitForTimeout(600);
    const dc = last(s, 'respond_addon');
    ok(dc && dc.accept === false && dc.note === 'Not this week.', 'decline sends the note');
    await s.p.waitForSelector('[data-rs-addon="' + AD1 + '"][data-status="declined"]', { timeout: 5000 }).catch(() => {});
    ok(/Reply: .Not this week/.test(await txt(s, '[data-rs-addon="' + AD1 + '"]')), 'the reply is shown on the record');
    await s.ctx.close();

    s = await open(b, { role: 'member', addons: [addon(AD1, { proposed_side: 'creator' })] });
    await s.p.waitForSelector('[data-rs-addon="' + AD1 + '"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-rs-accept]').count() === 0 && /Only an owner or admin/.test(await txt(s, '[data-rs-addon="' + AD1 + '"]')), 'brand member: told only an owner or admin can answer');
    await s.ctx.close();

    s = await open(b, { off: 'revision_scope' });
    ok(await s.p.locator(RF).count() === 1 && await s.p.locator('[data-rs-scope], [data-rs-addons], [data-rs-rounds]').count() === 0 && !s.calls.includes('deal_addons'), 'switch off: plain review form, nothing added');
    await s.p.fill(RF + ' textarea[name=feedback]', 'Shorter hook');
    await s.p.click(RF + ' button[value=changes]');
    await s.p.waitForTimeout(400);
    ok(s.bodies.some(x => x[0] === 'review_delivery'), 'switch off: Request changes uses review_delivery as before');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
