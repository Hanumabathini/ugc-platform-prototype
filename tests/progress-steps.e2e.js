/* Progress steps, Ask for an update and the halfway check-in (js/progress-steps-live.js, research idea C3), fixture answers.
 *   creator: "Add progress steps" (2 to 4) calls add_progress_steps and reloads Working milestones; steps carry a Step tag
 *   brand: "Ask for an update" on an overdue milestone the creator added (not on its own, not on upcoming ones); a
 *     recent ask shows instead of the button; a refusal is shown
 *   halfway check-in: not open yet shows the date; each side answers On track / Need to talk once; answers listed
 *   switch off: nothing added, nothing read
 * Run: python3 -m http.server 8765 & node tests/progress-steps.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const M = n => '00000000-0000-4000-8000-0000000000e' + n;
const old = '2026-12-01T10:00:00Z';

async function open(b, o = {}) {
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], me = side === 'creator' ? CR : ME;
  const st = { ms: o.noSteps ? [] : [
      { id: M(1), title: 'Shoot', note: 'Progress step', due_date: '2026-12-03', created_side: 'creator', mine: side === 'creator', done: false, done_at: null, done_side: null, overdue: true },
      { id: M(2), title: 'Deliver', note: 'Progress step', due_date: '2026-12-20', created_side: 'creator', mine: side === 'creator', done: false, done_at: null, done_side: null, overdue: false },
      { id: M(3), title: 'Product shipped', note: '', due_date: '2026-12-02', created_side: 'business', mine: side !== 'creator', done: false, done_at: null, done_side: null, overdue: true }],
    checkins: o.answered ? [{ side: 'creator', answer: 'on_track', note: '', answered_at: old }] : [] };
  const progX = () => ({ agreement_id: AG, my_side: side, signed_on: '2026-11-20', deadline: '2026-12-20', halfway_on: o.early ? '2026-12-25' : '2026-12-05', closed: false,
    checkin_open: !o.early, can_answer: !o.early && !st.checkins.some(c => c.side === side), can_add_steps: side === 'creator' && !st.ms.some(m => /Progress step/.test(m.note)), checkins: st.checkins,
    steps: Object.fromEntries(st.ms.filter(m => /Progress step/.test(m.note)).map(m => [m.id, m.title.toLowerCase()])), asked: o.asked ? { [M(1)]: new Date().toISOString() } : {} });
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'list_deal_milestones') return j(st.ms);
    if (fn === 'deal_progress') return j(progX());
    if (fn === 'add_progress_steps') {
      body.steps.forEach((s, i) => st.ms.push({ id: M(5 + i), title: s === 'script' ? 'Script or talking points' : s[0].toUpperCase() + s.slice(1), note: 'Progress step', due_date: '2026-12-1' + i, created_side: 'creator', mine: true, done: false, done_at: null, done_side: null, overdue: false }));
      return j(body.steps.length);
    }
    if (fn === 'ask_milestone_update') return o.refuseAsk ? j({ message: 'An update was already asked for in the last 24 hours.' }, 400) : j('00000000-0000-4000-8000-0000000000f1');
    if (fn === 'answer_halfway_checkin') { st.checkins.push({ side, answer: body.answer, note: body.note, answered_at: old }); return j(progX()); }
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(o.deal ? [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open', my_side: side, my_org_role: side === 'creator' ? null : 'owner',
      executed_agreement_id: AG, latest_agreement_id: AG, latest_version: 1, latest_status: 'executed', delivery_status: 'not_submitted', payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }] : []);
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'search_open_briefs') return j([1, 2].map(n => ({ brief_id: B(n), title: 'Brief ' + n, org_name: 'Brand ' + n, compensation: 'paid', budget_minor: 50000, currency: 'USD', deliverable_count: 1, deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', version: 1, total_count: 2, accepting: true, i_applied: false })));
    if (fn === 'brief_applicants') return j([]);
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, org_id: ORG, version: 1, proposed_by: ME, amount_minor: 80000, currency: 'USD', payment_due_days: 30, deliverables: 'Two videos.', production_deadline: '2026-12-20',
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
  await p.waitForTimeout(700);
  return { ctx, p, calls, bodies, st };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';

(async () => {
  const b = await chromium.launch();
  try {
    // Creator, no steps yet
    let s = await open(b, { side: 'creator', deal: true, noSteps: true, w: 390 });
    await s.p.waitForSelector('[data-ps] [data-ps-add]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('[data-ps-add] input[name=step]').count() === 4 && await s.p.locator('[data-ps-add] input[name=step]:checked').count() === 3, 'creator: Add progress steps with four choices, three ticked');
    ok(/deliver lands on the deadline/.test(await txt(s, '[data-ps-add]')), 'explains the dating');
    await s.p.uncheck('[data-ps-add] input[value=shoot]'); await s.p.uncheck('[data-ps-add] input[value=script]');
    await s.p.click('[data-ps-add] button');
    await s.p.waitForTimeout(300);
    ok(/Pick 2 to 4 steps/.test(await txt(s, '[data-ps-msg]')) && !s.calls.includes('add_progress_steps'), 'one step: refused before calling');
    await s.p.check('[data-ps-add] input[value=shoot]');
    const before = s.calls.filter(c => c === 'list_deal_milestones').length;
    await s.p.click('[data-ps-add] button');
    await s.p.waitForTimeout(900);
    ok((last(s, 'add_progress_steps') || {}).steps.join() === 'shoot,deliver', 'add_progress_steps with the ticked steps');
    ok(s.calls.filter(c => c === 'list_deal_milestones').length > before && await s.p.locator('[data-milestones-live] [data-ms-id]').count() === 2, 'Working milestones reloaded with the new steps', await s.p.locator('[data-milestones-live] [data-ms-id]').count());
    ok(await s.p.locator('[data-milestones-live] [data-ps-step]').count() === 2 && await s.p.locator('[data-ps-add]').count() === 0, 'steps tagged; the add form is gone');
    ok(/Added 2 steps/.test(await txt(s, '[data-ps-msg]')), 'confirmation shown');
    // halfway check-in, creator
    ok(await s.p.locator('[data-ps-checkin]').count() === 1, 'halfway check-in open: On track / Need to talk');
    await s.p.click('[data-ps-checkin] button[value=on_track]');
    await s.p.waitForTimeout(500);
    ok((last(s, 'answer_halfway_checkin') || {}).answer === 'on_track' && await s.p.locator('[data-ps-checkin]').count() === 0 && /You:\s*On track/.test(await txt(s, '[data-ps-answers]')), 'answered once; shows "You: On track"', JSON.stringify(last(s, 'answer_halfway_checkin')) + ' / ' + await txt(s, '[data-ps]'));
    ok(await s.p.locator('[data-milestones-live] [data-ps-ask]').count() === 0, 'creator gets no Ask button on own steps');
    ok(errs.length === 0, 'no page errors (creator)', errs.join(' | '));
    await s.ctx.close();

    // Brand
    s = await open(b, { deal: true, answered: true });
    await s.p.waitForSelector('[data-ps-ask]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator(`[data-ms-id="${M(1)}"] [data-ps-ask]`).count() === 1 && await s.p.locator(`[data-ms-id="${M(2)}"] [data-ps-ask]`).count() === 0 && await s.p.locator(`[data-ms-id="${M(3)}"] [data-ps-ask]`).count() === 0,
      'brand: Ask for an update only on the overdue step the creator added');
    ok(/Creator:\s*On track/.test(await txt(s, '[data-ps-answers]')) && await s.p.locator('[data-ps-checkin]').count() === 1, 'brand sees the creator answer and can answer too');
    await s.p.click(`[data-ms-id="${M(1)}"] [data-ps-ask]`);
    await s.p.waitForTimeout(500);
    ok((last(s, 'ask_milestone_update') || {}).target_milestone === M(1) && /Asked\. A short message is in the thread/.test(await txt(s, `[data-ms-id="${M(1)}"]`)), 'asked: confirmation replaces the button');
    await s.p.fill('[data-ps-checkin] [name=note]', 'Product changed');
    await s.p.click('[data-ps-checkin] button[value=need_to_talk]');
    await s.p.waitForTimeout(500);
    ok((last(s, 'answer_halfway_checkin') || {}).note === 'Product changed' && /You:\s*Need to talk\s*·\s*Product changed/.test(await txt(s, '[data-ps-answers]')), 'need to talk with a note');
    ok(errs.length === 0, 'no page errors (brand)', errs.join(' | '));
    await s.ctx.close();

    s = await open(b, { deal: true, asked: true });
    await s.p.waitForSelector('[data-ps-asked]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator(`[data-ms-id="${M(1)}"] [data-ps-asked]`).count() === 1 && await s.p.locator('[data-ps-ask]').count() === 0, 'a recent ask shows instead of the button');
    await s.ctx.close();

    s = await open(b, { deal: true, refuseAsk: true, early: true });
    await s.p.waitForSelector('[data-ps-ask]', { timeout: 8000 }).catch(() => {});
    await s.p.click('[data-ps-ask]');
    await s.p.waitForTimeout(500);
    ok(/last 24 hours/.test(await txt(s, `[data-ms-id="${M(1)}"]`)), 'a refused ask shows the reason');
    ok(/Opens Dec 25/.test(await txt(s, '[data-ps-opens]')) && await s.p.locator('[data-ps-checkin]').count() === 0, 'check-in not open yet: shows when it opens');
    await s.ctx.close();

    s = await open(b, { off: 'progress_steps', deal: true, side: 'creator', noSteps: true });
    await s.p.waitForTimeout(800);
    ok(await s.p.locator('[data-ps], [data-ps-step], [data-ps-ask]').count() === 0 && !s.calls.some(c => /progress|halfway|ask_milestone/.test(c)), 'switch off: nothing added, nothing read');
    ok(s.calls.includes('list_deal_milestones'), 'switch off: Working milestones still load');
    await s.ctx.close();
  } catch (e) { fail++; console.log('FAIL exception', e && e.stack); }
  await b.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
