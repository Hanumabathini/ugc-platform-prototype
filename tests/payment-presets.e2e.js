/* Kill fee and payment-term presets (js/payment-presets-live.js, research idea B2), fixture answers.
 *   offer builder: Net 7/15/30/45 presets set the due days; a deposit share with a due date goes into the terms as
 *     deposit_minor/deposit_due_date; the kill fee is written into the Cancellation wording as one fixed sentence
 *     (replacing an old one, keeping the rest); "write my own" leaves the wording alone; a preview gives the amounts
 *   amendment form: reads the current deposit from agreement_kill_fee
 *   cancel a signed deal: the signed kill fee, work started or not, confirmed payments and a suggested amount;
 *     "Use this amount" fills the form; free-text terms say there is no figure
 *   switch off: plain form, nothing added, nothing read
 * Run: python3 -m http.server 8765 & node tests/payment-presets.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const old = '2026-12-01T10:00:00Z';
const KF = { set: true, mode: 'if_started', percent: 30, sentence: 'Kill fee: 30% of the fee if work has started.', agreement_id: AG, version: 1, amount_minor: 80000, currency: 'USD',
  deposit_minor: 20000, deposit_due_date: '2026-12-09', payment_due_days: 30, fee_minor: 24000, work_started: true, started_by: 'delivery', due_minor: 24000,
  confirmed_minor: 20000, min_owed_minor: 0, max_owed_minor: 60000, suggested_owed_minor: 4000, cancellable: true };

async function open(b, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'propose_agreement') return j(AG);
    if (fn === 'agreement_kill_fee') return j(KF);
    if (fn === 'deal_kill_fee') return j(o.freeText ? { set: false, fee_minor: 0, due_minor: 0, suggested_owed_minor: null, currency: 'USD', max_owed_minor: 60000, min_owed_minor: 0 } : KF);
    if (fn === 'my_workspaces') return j([{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open', my_side: 'business', my_org_role: 'owner',
      executed_agreement_id: o.fresh ? null : AG, latest_agreement_id: o.fresh ? null : AG, latest_version: o.fresh ? null : 1, latest_status: o.fresh ? null : 'executed', delivery_status: 'not_submitted', payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }]);
    if (fn === 'my_concept_studio') return j({ side: 'business', versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_dates') return j(o.fresh ? null : { signed: true, deadline: '2026-12-20', signed_deadline: '2026-12-20', delivery_approved: false, extensions: [], closures: [], currency: 'USD', money_left: { remaining: 60000, waivable: 60000 } });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, org_id: ORG, version: 1, proposed_by: ME, amount_minor: 80000, currency: 'USD', deposit_minor: 20000, deposit_due_date: '2026-12-09', payment_due_days: 30, deliverables: 'Two videos.', production_deadline: '2026-12-20',
      revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Kill fee: 30% of the fee if work has started. Either side may cancel in writing.', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, created_at: old, applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j(o.fresh ? [] : [V]);
    if (t === 'agreement_acceptances') return j(o.fresh ? [] : [{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }]);
    if (t === 'org_memberships') return j([{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/deal-room/live/' + BR + '/' + CR);
  await p.waitForSelector('[data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(700);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const F = 'form[data-live-form="propose"]';

(async () => {
  const b = await chromium.launch();
  try {
    // New offer
    let s = await open(b, { fresh: true, w: 390 });
    await s.p.waitForSelector(F + ' [data-pp]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator(F + ' [data-pp]').count() === 1 && await s.p.locator(F + ' [data-pp-due]').count() === 4, 'offer builder: presets block with Net 7/15/30/45');
    ok(await s.p.getAttribute(F + ' [data-pp-due="15"]', 'aria-pressed') === 'true', 'the default 15 days shows as Net 15');
    ok(await s.p.inputValue(F + ' [name=ppKill]') === 'custom' && /Either side may cancel/.test(await s.p.inputValue(F + ' [name=cancellation]')), 'default wording has no kill fee figure: "write my own" is selected and the wording is untouched');
    ok(!s.calls.includes('agreement_kill_fee'), 'a new offer reads nothing');
    await s.p.click(F + ' [data-pp-due="30"]');
    ok(await s.p.inputValue(F + ' [name=dueDays]') === '30' && await s.p.getAttribute(F + ' [data-pp-due="30"]', 'aria-pressed') === 'true', 'Net 30 sets the due days');
    await s.p.fill(F + ' [name=amount]', '800');
    await s.p.selectOption(F + ' [name=ppKill]', 'if_started');
    await s.p.fill(F + ' [name=ppKillPct]', '30'); await s.p.dispatchEvent(F + ' [name=ppKillPct]', 'change');
    const w1 = await s.p.inputValue(F + ' [name=cancellation]');
    ok(/^Kill fee: 30% of the fee if work has started\. Either side may cancel in writing before production starts/.test(w1), 'the kill fee sentence is written first, the rest of the wording kept', w1);
    await s.p.selectOption(F + ' [name=ppKill]', 'any_time');
    const w2 = await s.p.inputValue(F + ' [name=cancellation]');
    ok(/^Kill fee: 30% of the fee if cancelled at any time\. Either side/.test(w2) && (w2.match(/Kill fee:/g) || []).length === 1, 'changing it replaces the sentence (only one)', w2);
    ok(/\$240\.00 \(30%\) whenever the deal is cancelled/.test(await txt(s, F + ' [data-pp-preview]')), 'preview gives the kill fee amount', await txt(s, F + ' [data-pp-preview]'));
    ok(await s.p.isDisabled(F + ' [name=ppDepositDue]'), 'no deposit: no due date');
    await s.p.selectOption(F + ' [name=ppDeposit]', '25');
    ok(!(await s.p.isDisabled(F + ' [name=ppDepositDue]')) && /Deposit \$200\.00 due .*the rest, \$600\.00, is due 30 days/.test(await txt(s, F + ' [data-pp-preview]')), 'deposit 25%: amount, due date and the balance in the preview', await txt(s, F + ' [data-pp-preview]'));
    await s.p.fill(F + ' [name=ppDepositDue]', '2026-12-12');
    await s.p.click(F + ' button[type=submit]');
    await s.p.waitForTimeout(800);
    const t1 = (last(s, 'propose_agreement') || {}).terms || {};
    ok(t1.deposit_minor === 20000 && t1.deposit_due_date === '2026-12-12' && t1.payment_due_days === 30, 'sent terms carry the deposit and due days', JSON.stringify(t1).slice(0, 300));
    ok(/^Kill fee: 30% of the fee if cancelled at any time\. /.test(t1.cancellation_terms || ''), 'sent cancellation wording carries the kill fee sentence');
    ok(errs.length === 0, 'no page errors (new offer)', errs.join(' | '));
    await s.ctx.close();

    // Signed deal: amendment form reads the deposit; cancel form shows the kill fee
    s = await open(b, {});
    await s.p.waitForSelector('[data-pp-fee] [data-pp-fee-due]', { timeout: 6000 }).catch(() => {});
    const fee = await txt(s, '[data-pp-fee]');
    ok(/Signed kill fee:.*30% of the fee if work has started\. Work has started \(a delivery is in\)/.test(fee.replace(/\s+/g, ' ')), 'cancel form: signed kill fee and that work has started', fee);
    ok(/Kill fee due: \$240\.00; already confirmed received: \$200\.00\. Suggested amount still to pay: \$40\.00/.test(fee.replace(/\s+/g, ' ')), 'due, confirmed and suggested amounts');
    await s.p.click('[data-pp-use]');
    ok(await s.p.inputValue('form[data-live-form="closure-request"][data-kind="cancelled"] [name=owed]') === '40.00', '"Use this amount" fills the cancellation form');
    ok(s.calls.filter(c => c === 'deal_kill_fee').length === 1, 'deal_kill_fee read once');
    await s.p.locator(F).first().evaluate(f => { const d = f.closest('details'); if (d) d.open = true; });
    await s.p.waitForTimeout(300);
    ok(s.calls.includes('agreement_kill_fee') && await s.p.inputValue(F + ' [name=ppDeposit]') === '25' && await s.p.inputValue(F + ' [name=ppDepositDue]') === '2026-12-09', 'amendment form: current deposit (25%) and its date read from the terms');
    ok(await s.p.inputValue(F + ' [name=ppKill]') === 'if_started' && await s.p.inputValue(F + ' [name=ppKillPct]') === '30', 'amendment form: kill fee read from the signed wording');
    ok(await s.p.getAttribute(F + ' [data-pp-due="30"]', 'aria-pressed') === 'true', 'amendment form: Net 30 marked');
    await s.p.selectOption(F + ' [name=ppKill]', 'custom');
    ok((await s.p.inputValue(F + ' [name=cancellation]')).startsWith('Kill fee: 30%'), '"write my own" leaves the wording as it is');
    ok(errs.length === 0, 'no page errors (signed deal)', errs.join(' | '));
    await s.ctx.close();

    s = await open(b, { freeText: true });
    await s.p.waitForSelector('[data-pp-fee-none]', { timeout: 6000 }).catch(() => {});
    ok(/no kill fee figure/.test(await txt(s, '[data-pp-fee]')) && await s.p.locator('[data-pp-use]').count() === 0, 'free-text terms: no figure, nothing suggested');
    await s.ctx.close();

    // Switch off
    s = await open(b, { off: 'payment_presets' });
    await s.p.waitForTimeout(600);
    ok(await s.p.locator('[data-pp], [data-pp-fee]').count() === 0 && !s.calls.some(c => /kill_fee/.test(c)), 'switch off: nothing added, nothing read');
    ok(await s.p.locator('form[data-live-form="closure-request"][data-kind="cancelled"]').count() === 1, 'switch off: the plain cancel form is still there');
    await s.ctx.close();
  } catch (e) { fail++; console.log('FAIL exception', e && e.stack); }
  await b.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
