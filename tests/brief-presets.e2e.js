/* Brief presets, clarity meter and fixed/flexible split (js/brief-builder-live.js, research idea A1), fixture answers.
 *   Post a brief: presets fill only empty fields; the clarity meter counts the ten checks and lists what is missing;
 *     publishing still works with a thin brief; the spec is saved with set_brief_spec right after create_brief; a
 *     failed save says the brief is published but the details did not save
 *   creator: open briefs show "What's fixed and what's yours", loaded when opened (once); no spec says so
 *   deal page: the same view under the status card
 *   switch off: plain form, nothing added, nothing read
 * Run: python3 -m http.server 8765 & node tests/brief-presets.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', NEW = '00000000-0000-4000-8000-0000000000bf';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const B = n => '00000000-0000-4000-8000-0000000000b' + n;
const old = '2026-12-01T10:00:00Z';
const SPEC = { brief_id: B(1), version: 1, spec_version: 1, score: 9, total: 10, can_edit: false, checks: [],
  spec: { preset: 'product_demo', length_seconds: 30, aspect: '9:16', freedom: 'balanced', dos: ['Show the dropper'], donts: ['No other brands'], refs: ['https://example.com/ref'], fixed: ['cta'], flexible: ['hook', 'setting'] } };

async function open(b, o = {}) {
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], me = side === 'creator' ? CR : ME;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'create_brief') return j(NEW);
    if (fn === 'set_brief_status') return j(null);
    if (fn === 'set_brief_spec') return o.refuseSpec ? j({ message: 'Reference links must start with https://.' }, 400) : j(Object.assign({}, SPEC, { brief_id: body.target_brief }));
    if (fn === 'brief_spec') return j(body.target_brief === B(2) ? { brief_id: B(2), version: 1, spec_version: null, spec: null, score: 3, total: 10, checks: [] } : Object.assign({}, SPEC, { brief_id: body.target_brief }));
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'search_open_briefs') return j([1, 2].map(n => ({ brief_id: B(n), title: 'Brief ' + n, org_name: 'Brand ' + n, compensation: 'paid', budget_minor: 50000, currency: 'USD', deliverable_count: 1, deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', version: 1, total_count: 2, accepting: true, i_applied: false })));
    if (fn === 'my_deals') return j(o.deal ? [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open', my_side: side, my_org_role: side === 'creator' ? null : 'owner',
      executed_agreement_id: AG, latest_agreement_id: AG, latest_version: 1, latest_status: 'executed', delivery_status: 'not_submitted', payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }] : []);
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, version: 1, proposed_by: ME, amount_minor: 80000, currency: 'USD', payment_due_days: 30, deliverables: 'Two videos.', production_deadline: '2026-12-20',
      revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, created_at: old, applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j(o.deal ? [V] : []);
    if (t === 'agreement_acceptances') return j(o.deal ? [{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }] : []);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + (o.deal ? '#/deal-room/live/' + BR + '/' + CR : '#/deal-room/live'));
  await p.waitForSelector('[data-live-ready="desk"], [data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(600);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const F = 'form[data-live-form="brief"]';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, { w: 390 });
    await s.p.waitForSelector(F + ' [data-bb-meter] b', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator(F + ' [data-bb-presets] [data-bb-preset]').count() === 5 && await s.p.locator(F + ' [data-bb]').count() === 1, 'Post a brief: four presets, From scratch and the creative details');
    ok(/Clarity 1 of 10/.test(await txt(s, F + ' [data-bb-meter]')) && /Thin/.test(await txt(s, F + ' [data-bb-meter]')) && await s.p.locator(F + ' [data-bb-miss="length"]').count() === 1, 'empty form: thin, with what is missing (revisions has a default)');
    await s.p.fill(F + ' [name=title]', 'Serum demo for winter');
    await s.p.fill(F + ' [name=platforms]', 'Pinterest');
    await s.p.click('[data-bb-preset="product_demo"]');
    ok(await s.p.inputValue(F + ' [name=platforms]') === 'Pinterest' && /^Product: /.test(await s.p.inputValue(F + ' [name=description]')), 'a preset fills only the empty fields');
    ok(await s.p.inputValue(F + ' [name=bbLength]') === '30' && await s.p.inputValue(F + ' [name=bbAspect]') === '9:16' && /Show the product in use/.test(await s.p.inputValue(F + ' [name=bbDos]')) && await s.p.inputValue(F + ' [name=bbPart_cta]') === 'fixed' && await s.p.inputValue(F + ' [name=bbPart_hook]') === 'flexible', 'length, aspect, dos and the fixed/flexible split filled');
    ok(await s.p.getAttribute('[data-bb-preset="product_demo"]', 'aria-pressed') === 'true', 'the chosen preset is marked');
    ok(/Clarity 8 of 10/.test(await txt(s, F + ' [data-bb-meter]')) && await s.p.locator(F + ' [data-bb-miss="refs"]').count() === 1 && await s.p.locator(F + ' [data-bb-miss="description"]').count() === 1, 'meter: 8 of 10, references and a real description missing', await txt(s, F + ' [data-bb-meter]'));
    await s.p.fill(F + ' [name=description]', 'Product: barrier serum. Who it is for: dry winter skin. The one feature to show: the dropper and the texture. Call to action: shop the link.');
    await s.p.fill(F + ' [name=bbRefs]', 'https://example.com/ref-1\n\n');
    ok(/Clarity 10 of 10/.test(await txt(s, F + ' [data-bb-meter]')) && /Clear/.test(await txt(s, F + ' [data-bb-meter]')), 'meter: clear at 10 of 10');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390');
    await s.p.fill(F + ' [name=budget]', '400');
    await s.p.click(F + ' button[type=submit]');
    await s.p.waitForTimeout(900);
    const sp = last(s, 'set_brief_spec');
    ok(s.calls.indexOf('create_brief') >= 0 && s.calls.indexOf('set_brief_spec') > s.calls.indexOf('create_brief') && sp && sp.target_brief === NEW, 'publishing saves the spec right after create_brief', s.calls.join(','));
    ok(sp && sp.spec.preset === 'product_demo' && sp.spec.length_seconds === 30 && sp.spec.aspect === '9:16' && JSON.stringify(sp.spec.refs) === '["https://example.com/ref-1"]' && sp.spec.fixed.includes('cta') && sp.spec.flexible.includes('hook') && sp.spec.dos.length === 3, 'the spec carries the details', JSON.stringify(sp));
    await s.ctx.close();

    s = await open(b, { refuseSpec: true });
    await s.p.waitForSelector(F + ' [data-bb-meter] b', { timeout: 6000 }).catch(() => {});
    await s.p.fill(F + ' [name=title]', 'Thin brief');
    await s.p.fill(F + ' [name=budget]', '100');
    await s.p.click(F + ' button[type=submit]');
    await s.p.waitForTimeout(900);
    ok(s.calls.includes('create_brief') && s.calls.includes('set_brief_spec'), 'a thin brief still publishes');
    await s.p.waitForSelector('[data-bb-error]', { timeout: 4000 }).catch(() => {});
    ok(/published, but its creative details did not save: Reference links/.test(await txt(s, '[data-bb-error]')), 'a failed spec save says so');
    await s.ctx.close();

    s = await open(b, { side: 'creator' });
    await s.p.waitForSelector(`[data-bb-view="${B(1)}"]`, { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-live-open] [data-bb-view]').count() === 2 && !s.calls.includes('brief_spec'), 'creator: one view per open brief, nothing read until opened');
    await s.p.click(`[data-bb-view="${B(1)}"] summary`);
    await s.p.waitForSelector(`[data-bb-view="${B(1)}"] [data-bb-fixed]`, { timeout: 4000 }).catch(() => {});
    const v = await txt(s, `[data-bb-view="${B(1)}"]`);
    ok(/Fixed by the brand\s+Call to action/.test(v) && /Up to you\s+Opening hook\s+Setting/.test(v) && /30 seconds · 9:16 · Balanced/.test(v) && /Show the dropper/.test(v) && /No other brands/.test(v), 'fixed, flexible, length, dos and don\'ts', v);
    ok((await s.p.getAttribute(`[data-bb-view="${B(1)}"] [data-bb-refs] a`, 'rel')) === 'noopener nofollow noreferrer', 'reference links open safely');
    await s.p.click(`[data-bb-view="${B(1)}"] summary`); await s.p.click(`[data-bb-view="${B(1)}"] summary`); await s.p.waitForTimeout(200);
    ok(s.calls.filter(c => c === 'brief_spec').length === 1, 'opening again does not read again');
    await s.p.click(`[data-bb-view="${B(2)}"] summary`);
    await s.p.waitForSelector(`[data-bb-view="${B(2)}"] [data-bb-none]`, { timeout: 4000 }).catch(() => {});
    ok(/has not added creative details/.test(await txt(s, `[data-bb-view="${B(2)}"]`)), 'no spec: says so');
    ok(await s.p.locator('[data-bb-presets]').count() === 0, 'creator: no builder');
    await s.ctx.close();

    s = await open(b, { side: 'creator', deal: true });
    await s.p.waitForSelector('[data-live-status] ~ .bb-deal [data-bb-view]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator(`.bb-deal [data-bb-view="${BR}"]`).count() === 1, 'deal page: the view sits under the status card');
    await s.p.click('.bb-deal summary');
    await s.p.waitForSelector('.bb-deal [data-bb-fixed]', { timeout: 4000 }).catch(() => {});
    ok(/Up to you/.test(await txt(s, '.bb-deal')), 'deal page: loads the spec');
    await s.ctx.close();

    s = await open(b, { off: 'brief_presets' });
    ok(await s.p.locator(F).count() === 1 && await s.p.locator('[data-bb], [data-bb-presets], [data-bb-view]').count() === 0, 'switch off: plain form');
    await s.p.fill(F + ' [name=title]', 'Plain brief'); await s.p.fill(F + ' [name=budget]', '100');
    await s.p.click(F + ' button[type=submit]'); await s.p.waitForTimeout(700);
    ok(s.calls.includes('create_brief') && !s.calls.some(c => /brief_spec/.test(c)), 'switch off: publishing reads and writes no spec');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
