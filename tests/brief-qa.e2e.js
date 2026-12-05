/* Brief Q&A and screening question (js/brief-qa-live.js, research idea A2) against fixture answers.
 *   creator: each open brief has Questions (answered count); opening lists answered and own waiting questions;
 *     Ask sends ask_brief_question and repaints; a refusal (contact details) shows; a screened brief adds a
 *     required answer to Apply, which then goes through apply_with_answer; an unscreened brief applies as before
 *   brand: set the screening question; questions to answer with the asker; Answer and Hide; each applicant's
 *     screening answer under their name
 *   one brief_qa_summary call for the briefs on screen; switch off: nothing added, apply unchanged
 * Run: python3 -m http.server 8765 & node tests/brief-qa.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', BR = '00000000-0000-4000-8000-0000000000b1';
const B = n => '00000000-0000-4000-8000-0000000000b' + n, C = n => '00000000-0000-4000-8000-0000000000c' + n, A = n => '00000000-0000-4000-8000-0000000000a' + n, Q = n => '00000000-0000-4000-8000-0000000000e' + n;
const old = '2026-11-20T10:00:00Z';

async function open(b, o = {}) {
  const side = o.side || 'creator';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  const st = { qs: [{ id: Q(1), body: 'Is the deadline firm?', answer: 'Yes, it is firm.', answered_at: '2026-12-02T10:00:00Z', created_at: old, mine: false, asker_name: side === 'creator' ? null : 'Creator 1' },
    { id: Q(2), body: 'Do you need raw footage?', answer: null, answered_at: null, created_at: old, mine: side === 'creator', asker_name: side === 'creator' ? null : 'Creator 2' }], screen: { [B(1)]: 'Do you have dry skin?', [BR]: 'Do you have dry skin?' } };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'brief_qa_summary') return j(body.target_briefs.map(x => ({ brief_id: x, answered: st.qs.filter(q => q.answer).length, waiting: st.qs.filter(q => !q.answer).length, screening_question: st.screen[x] || null })));
    if (fn === 'brief_questions') return j(st.qs);
    if (fn === 'ask_brief_question') {
      if (/@/.test(body.question)) return j({ message: 'Leave out contact details (email, phone, links or handles). Questions are public once answered.' }, 400);
      st.qs.unshift({ id: Q(9), body: body.question, answer: null, answered_at: null, created_at: old, mine: true, asker_name: null }); return j(Q(9));
    }
    if (fn === 'answer_brief_question') { const q = st.qs.find(x => x.id === body.target_question); q.answer = body.answer_text; q.answered_at = '2026-12-05T10:00:00Z'; return j(null); }
    if (fn === 'hide_brief_question') { st.qs = st.qs.filter(x => x.id !== body.target_question); return j(null); }
    if (fn === 'set_screening_question') { st.screen[body.target_brief] = body.question || undefined; return j(body.question || null); }
    if (fn === 'brief_screening_answers') return j([{ application_id: A(1), creator_id: C(1), question: 'Do you have dry skin?', answer: 'Yes, very dry.', created_at: old }]);
    if (fn === 'apply_with_answer' || fn === 'apply_to_brief') return j(A(7));
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([]);
    if (fn === 'brief_applicants') return j([1, 2].map(n => ({ application_id: A(n), creator_id: C(n), creator_name: 'Creator ' + n, headline: '', brief_version: 1, note: '', status: 'applied', applied_at: old, invitation_status: null })));
    if (fn === 'search_open_briefs') return j([1, 2].map(n => ({ brief_id: B(n), title: 'Brief ' + n, org_name: 'Brand ' + n, compensation: 'paid', budget_minor: 50000, currency: 'USD', deliverable_count: 1, deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', version: 1, total_count: 2, accepting: true, i_applied: false })));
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
  await p.waitForTimeout(700);
  return { ctx, p, calls, bodies, st };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, { w: 390 });
    await s.p.waitForSelector(`[data-qa-b="${B(1)}"] [data-qa-sum]`, { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-live-open] [data-qa-b]').count() === 2 && /Questions \(1 answered, 1 waiting\)/.test(await txt(s, `[data-qa-b="${B(1)}"] summary`)), 'creator: Questions on each open brief with counts');
    ok(s.calls.filter(c => c === 'brief_qa_summary').length === 1 && !s.calls.includes('brief_questions'), 'one summary call; lists load when opened');
    ok(await s.p.locator(`li:has([data-qa-b="${B(1)}"]) [data-qa-screen] textarea[required]`).count() === 1 && /Do you have dry skin\?/.test(await txt(s, `li:has([data-qa-b="${B(1)}"]) [data-qa-screen]`)), 'screened brief: a required answer on Apply');
    ok(await s.p.locator(`li:has([data-qa-b="${B(2)}"]) [data-qa-screen]`).count() === 0, 'unscreened brief: Apply unchanged');
    await s.p.click(`[data-qa-b="${B(1)}"] summary`);
    await s.p.waitForSelector(`[data-qa-b="${B(1)}"] [data-qa-ask]`, { timeout: 4000 }).catch(() => {});
    const box = await txt(s, `[data-qa-b="${B(1)}"]`);
    ok(/Is the deadline firm\?/.test(box) && /Yes, it is firm\./.test(box) && /your question/.test(box) && /Waiting for the brand/.test(box), 'opened: answered and own waiting questions', box);
    await s.p.fill(`[data-qa-ask="${B(1)}"] textarea`, 'Write to me at ana@example.org');
    await s.p.click(`[data-qa-ask="${B(1)}"] button[type=submit]`); await s.p.waitForTimeout(300);
    ok(/Leave out contact details/.test(await txt(s, `[data-qa-b="${B(1)}"] [data-qa-msg]`)), 'a refusal shows the reason');
    await s.p.fill(`[data-qa-ask="${B(1)}"] textarea`, 'Can I film in my kitchen?');
    await s.p.click(`[data-qa-ask="${B(1)}"] button[type=submit]`);
    await s.p.waitForSelector(`[data-qa-b="${B(1)}"] [data-qa-q="${Q(9)}"]`, { timeout: 4000 }).catch(() => {});
    ok(last(s, 'ask_brief_question').question === 'Can I film in my kitchen?' && last(s, 'ask_brief_question').target_brief === B(1) && /Can I film in my kitchen\?/.test(await txt(s, `[data-qa-b="${B(1)}"]`)), 'Ask sends the question and repaints the list');
    ok(/Sent\. You will be notified/.test(await txt(s, `[data-qa-b="${B(1)}"] [data-qa-msg]`)), 'confirms');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390');
    const f1 = `li:has([data-qa-b="${B(1)}"]) form[data-live-form="apply"]`;
    await s.p.fill(f1 + ' [name=note]', 'Hi'); await s.p.fill(f1 + ' [name=screening]', 'Yes, very dry in winter.');
    await s.p.click(f1 + ' button[type=submit]'); await s.p.waitForTimeout(700);
    const aw = last(s, 'apply_with_answer');
    ok(aw && aw.target_brief === B(1) && aw.screening_answer === 'Yes, very dry in winter.' && aw.application_note === 'Hi' && aw.read_version === 1 && !s.calls.includes('apply_to_brief'), 'Apply on a screened brief goes through apply_with_answer', JSON.stringify(aw));
    await s.ctx.close();

    s = await open(b);
    const f2 = `li:has([data-qa-b="${B(2)}"]) form[data-live-form="apply"]`;
    await s.p.waitForSelector(`[data-qa-b="${B(2)}"] [data-qa-sum]`, { timeout: 6000 }).catch(() => {});
    await s.p.click(f2 + ' button[type=submit]'); await s.p.waitForTimeout(700);
    ok(s.calls.includes('apply_to_brief') && !s.calls.includes('apply_with_answer'), 'Apply on an unscreened brief is unchanged');
    await s.ctx.close();

    s = await open(b, { side: 'business' });
    await s.p.waitForSelector(`[data-qa-brand="${BR}"] [data-qa-sum]`, { timeout: 6000 }).catch(() => {});
    ok(await s.p.inputValue(`[data-qa-screen-form="${BR}"] input`) === 'Do you have dry skin?' && /Questions \(1 answered, 1 to answer\)/.test(await txt(s, `[data-qa-brand="${BR}"] summary`)), 'brand: the screening question and the questions to answer');
    await s.p.waitForSelector(`[data-qa-answer-of="${A(1)}"]`, { timeout: 4000 }).catch(() => {});
    ok(/Do you have dry skin\? Yes, very dry\./.test(await txt(s, `[data-qa-answer-of="${A(1)}"]`)) && await s.p.locator(`[data-qa-answer-of]`).count() === 1, 'brand: the applicant\'s screening answer under their name');
    await s.p.click(`[data-qa-brand-list="${BR}"] summary`);
    await s.p.waitForSelector(`[data-qa-answer-form="${Q(2)}"]`, { timeout: 4000 }).catch(() => {});
    ok(/Creator 2/.test(await txt(s, `[data-qa-q="${Q(2)}"]`)) && await s.p.locator('[data-qa-ask]').count() === 0, 'brand: who asked, an answer form, no Ask form');
    await s.p.fill(`[data-qa-answer-form="${Q(2)}"] textarea`, 'Yes, please send raw clips.');
    await s.p.click(`[data-qa-answer-form="${Q(2)}"] button[type=submit]`);
    await s.p.waitForSelector(`[data-qa-q="${Q(2)}"] .qa-ans`, { timeout: 4000 }).catch(() => {});
    ok(last(s, 'answer_brief_question').target_question === Q(2) && /Yes, please send raw clips\./.test(await txt(s, `[data-qa-q="${Q(2)}"]`)) && /Answered\. Everyone/.test(await txt(s, `[data-qa-brand="${BR}"] > [data-qa-msg]`)), 'Answer sends once and repaints');
    s.st.qs.push({ id: Q(3), body: 'Spam?', answer: null, created_at: old, mine: false, asker_name: 'Creator 3' });
    await s.p.click(`[data-qa-brand-list="${BR}"] summary`); await s.p.click(`[data-qa-brand-list="${BR}"] summary`);
    await s.p.waitForSelector(`[data-qa-hide="${Q(3)}"]`, { timeout: 4000 }).catch(() => {});
    await s.p.click(`[data-qa-hide="${Q(3)}"]`); await s.p.waitForTimeout(500);
    ok(last(s, 'hide_brief_question').target_question === Q(3) && await s.p.locator(`[data-qa-q="${Q(3)}"]`).count() === 0, 'Hide removes a question');
    await s.p.fill(`[data-qa-screen-form="${BR}"] input`, '');
    await s.p.click(`[data-qa-screen-form="${BR}"] button[type=submit]`); await s.p.waitForTimeout(400);
    ok(last(s, 'set_screening_question').question === '' && /Removed\. Applying no longer asks/.test(await txt(s, `[data-qa-brand="${BR}"] > [data-qa-msg]`)), 'removing the screening question');
    await s.p.fill(`[data-qa-screen-form="${BR}"] input`, 'Which city are you in?');
    await s.p.click(`[data-qa-screen-form="${BR}"] button[type=submit]`); await s.p.waitForTimeout(400);
    ok(last(s, 'set_screening_question').question === 'Which city are you in?' && /Saved\. Applicants now answer it/.test(await txt(s, `[data-qa-brand="${BR}"] > [data-qa-msg]`)), 'saving a screening question');
    const n = s.calls.length; await s.p.waitForTimeout(800);
    ok(s.calls.length === n, 'settles: no repeated reads while idle', s.calls.slice(n).join(','));
    await s.ctx.close();

    s = await open(b, { off: 'brief_qa' });
    const f3 = `[data-live-open] > li:first-child form[data-live-form="apply"]`;
    ok(await s.p.locator('[data-qa-b], [data-qa-screen]').count() === 0 && !s.calls.some(c => /qa|question|screening/.test(c)), 'switch off: nothing added, nothing read');
    await s.p.click(f3 + ' button[type=submit]'); await s.p.waitForTimeout(600);
    ok(s.calls.includes('apply_to_brief'), 'switch off: Apply unchanged');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
