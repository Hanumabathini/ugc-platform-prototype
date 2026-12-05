/* Applicant close-out (js/closeout-live.js, research idea A4) against fixture answers.
 *   brand desk: each applicant shows its state (open with the No-response date, closed with reason and message,
 *     no response, invited); Close (one) takes a reason and an editable template, swaps the template with the reason
 *     unless edited, and calls close_applications([id]); Close all open calls close_applications(null); refusals show;
 *     Cancel closes the form
 *   creator desk: "Your applications" with state, reason and message
 *   switch off: nothing added
 * Run: python3 -m http.server 8765 & node tests/closeout.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', BR = '00000000-0000-4000-8000-0000000000b1';
const C = n => '00000000-0000-4000-8000-0000000000c' + n, A = n => '00000000-0000-4000-8000-0000000000a' + n;
const old = '2026-11-20T10:00:00Z';

async function open(b, o = {}) {
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  const states = [
    { application_id: A(1), creator_id: C(1), state: 'open', reason: null, message: null, decided_at: null, applied_at: old, expires_on: '2026-12-20' },
    { application_id: A(2), creator_id: C(2), state: 'closed', reason: 'budget', message: 'Next month maybe.', decided_at: '2026-12-01T10:00:00Z', applied_at: old, expires_on: '2026-12-20' },
    { application_id: A(3), creator_id: C(3), state: 'no_response', reason: null, message: null, decided_at: null, applied_at: '2026-10-01T10:00:00Z', expires_on: '2026-10-31' },
    { application_id: A(4), creator_id: C(4), state: 'invited', reason: null, message: null, decided_at: null, applied_at: old, expires_on: '2026-12-20' }];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([]);
    if (fn === 'brief_applicants') return j([1, 2, 3, 4].map(n => ({ application_id: A(n), creator_id: C(n), creator_name: 'Creator ' + n, headline: '', brief_version: 1, note: '', status: 'applied', applied_at: old, invitation_status: n === 4 ? 'pending' : null })));
    if (fn === 'brief_applicant_states') return j(states);
    if (fn === 'close_applications') {
      const a = JSON.parse(body);
      if (o.refuse) return j({ message: 'You cannot manage applicants for this organization.' }, 400);
      let n = 0; states.forEach(s => { if ((a.target_applications === null || a.target_applications.includes(s.application_id)) && ['open', 'no_response', 'brief_closed'].includes(s.state)) { s.state = 'closed'; s.reason = a.close_reason; s.message = a.close_message; s.decided_at = '2026-12-05T10:00:00Z'; n++; } });
      return j(n);
    }
    if (fn === 'my_applications') return j([{ application_id: A(7), brief_id: BR, title: 'Serum demo', org_name: 'Fixture Brand', state: 'closed', reason: 'filled', message: 'Thanks, see you next time.', decided_at: '2026-12-02T10:00:00Z', applied_at: old, expires_on: '2026-12-20' },
      { application_id: A(8), brief_id: BR, title: 'Lamp launch', org_name: 'Other Brand', state: 'open', reason: null, message: null, decided_at: null, applied_at: old, expires_on: '2026-12-20' }]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j([{ id: BR, status: 'open', current_version: 1, created_at: old, applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', budget_minor: 80000, currency: 'USD', deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid' }] }]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector('[data-live-ready="desk"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(600);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const AP = n => 'li[data-applicant="' + A(n) + '"]';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b);
    await s.p.waitForSelector(AP(1) + ' [data-co-slot]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('li[data-brief-row="' + BR + '"] li[data-applicant]').count() === 4, 'fixture: the brief lists four applicants');
    ok(/Open/.test(await txt(s, AP(1) + ' [data-co-slot]')) && /No response after Dec 20, 2026/.test(await txt(s, AP(1) + ' [data-co-slot]')), 'open: says when it reads as No response');
    ok(/Closed/.test(await txt(s, AP(2) + ' [data-co-slot]')) && /Over the brief's budget/.test(await txt(s, AP(2) + ' [data-co-slot]')) && /Next month maybe/.test(await txt(s, AP(2) + ' [data-co-message]')), 'closed: reason and message');
    ok(/No response/.test(await txt(s, AP(3) + ' [data-co-slot]')) && await s.p.locator(AP(3) + ' [data-co-one]').count() === 1, 'no response: can still be closed with a reason');
    ok(/Invited/.test(await txt(s, AP(4) + ' [data-co-slot]')) && await s.p.locator(AP(4) + ' [data-co-one]').count() === 0 && await s.p.locator(AP(2) + ' [data-co-one]').count() === 0, 'invited and closed: no Close button');
    ok(/Close all open applicants \(2\)/.test(await txt(s, '[data-co-all]')), 'Close all open counts the open ones');
    await s.p.click(AP(1) + ' [data-co-one]');
    ok(await s.p.locator(AP(1) + ' [data-co-form]').count() === 1 && /We have filled this brief/.test(await s.p.inputValue(AP(1) + ' [data-co-form] textarea')), 'Close opens a reason and a polite template');
    await s.p.selectOption(AP(1) + ' [name=reason]', 'not_a_fit');
    ok(/different style/.test(await s.p.inputValue(AP(1) + ' [data-co-form] textarea')), 'the template follows the reason');
    await s.p.fill(AP(1) + ' [data-co-form] textarea', 'Loved your reel, just not this brief.');
    await s.p.selectOption(AP(1) + ' [name=reason]', 'timing');
    ok(await s.p.inputValue(AP(1) + ' [data-co-form] textarea') === 'Loved your reel, just not this brief.', 'an edited message is kept when the reason changes');
    await s.p.click(AP(1) + ' [data-co-form] button[type=submit]');
    await s.p.waitForSelector(AP(1) + ' [data-co-state="closed"]', { timeout: 5000 }).catch(() => {});
    const a = last(s, 'close_applications');
    ok(a && a.target_brief === BR && JSON.stringify(a.target_applications) === JSON.stringify([A(1)]) && a.close_reason === 'timing' && a.close_message === 'Loved your reel, just not this brief.', 'sends close_applications for that applicant', JSON.stringify(a));
    ok(/1 applicant told/.test(await txt(s, '[data-co-done]')) && /timing did not work out/.test(await txt(s, AP(1) + ' [data-co-slot]')), 'confirms and repaints the state');
    ok(/Close all open applicants \(1\)/.test(await txt(s, '[data-co-all]')), 'the open count drops');
    await s.p.click('[data-co-all]');
    ok(await s.p.locator('[data-co-bar] + [data-co-form]').count() === 1, 'Close all open opens the form under the button');
    await s.p.click('[data-co-form] button[type=submit]');
    await s.p.waitForTimeout(600);
    const all = last(s, 'close_applications');
    ok(all && all.target_applications === null && all.close_reason === 'filled', 'Close all open sends close_applications(null, filled)');
    ok(await s.p.locator('[data-co-one]').count() === 0 && await s.p.locator('[data-co-all]').count() === 0, 'nothing left to close');
    const n = s.calls.length; await s.p.waitForTimeout(700);
    ok(s.calls.length === n, 'settles: no repeated reads while idle', s.calls.length - n);
    await s.ctx.close();

    s = await open(b, { refuse: true, w: 390 });
    await s.p.waitForSelector(AP(1) + ' [data-co-one]', { timeout: 6000 }).catch(() => {});
    await s.p.click(AP(1) + ' [data-co-one]');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390 with the form open');
    await s.p.click(AP(1) + ' [data-co-form] button[type=submit]');
    await s.p.waitForTimeout(400);
    ok(/cannot manage/.test(await txt(s, '[data-co-error]')), 'a refusal shows the reason');
    await s.p.click('[data-co-cancel]');
    ok(await s.p.locator('[data-co-form]').count() === 0 && await s.p.locator(AP(1) + ' [data-co-one]').count() === 1, 'Cancel closes the form');
    await s.ctx.close();

    s = await open(b, { side: 'creator' });
    await s.p.waitForSelector('[data-co-mine]', { timeout: 6000 }).catch(() => {});
    const mine = await txt(s, '[data-co-mine]');
    ok(/Your applications/.test(mine) && /Serum demo/.test(mine) && /The brief was filled/.test(mine) && /Thanks, see you next time/.test(mine), 'creator: closed application with reason and message', mine);
    ok(/No reply by Dec 20, 2026 reads as No response/.test(mine), 'creator: open application says when it lapses');
    await s.ctx.close();

    s = await open(b, { off: 'closeout' });
    ok(await s.p.locator('li[data-applicant]').count() === 4 && await s.p.locator('[data-co-slot], [data-co-all]').count() === 0 && !s.calls.includes('brief_applicant_states'), 'switch off: nothing added');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
