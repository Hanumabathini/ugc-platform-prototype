/* Review scores by dimension and abuse exclusion (js/review-dimensions-live.js, research idea D1), fixture answers.
 *   deal review form: three named 1-5 scores per side (brand: content quality, professionalism, followed the brief;
 *     creator: brief clarity, replied on time, paid as agreed); all three or none; sent with submit_review_scores
 *     after the review; a refusal says the review is saved but the scores are not
 *   the other side's review shows its scores; a review by a flagged account is marked Not counted
 *   desk: the workspace's per-dimension averages under its review summary
 *   admin console: flagged accounts, flag with a reason, clear
 *   switch off: nothing added, nothing read
 * Run: python3 -m http.server 8765 & node tests/review-dimensions.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', U2 = '00000000-0000-4000-8000-0000000000d2', FL = '00000000-0000-4000-8000-0000000000f9';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const R1 = '00000000-0000-4000-8000-0000000000e1', R2 = '00000000-0000-4000-8000-0000000000e2';
const B = n => '00000000-0000-4000-8000-0000000000b' + n;
const M = n => '00000000-0000-4000-8000-0000000000f' + n;
const old = '2026-12-01T10:00:00Z';

async function open(b, o = {}) {
  if (o.admin) return openAdmin(b, o);
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], me = side === 'creator' ? CR : ME;
  const st = { rv: { side, can_review: !o.mine, mine: o.mine ? { id: R1, rating: 5, comment: '', published: false, publishes_at: '2026-12-19T00:00:00Z' } : null,
      theirs: o.noTheirs ? null : { id: R2, rating: 4, comment: 'Clear brief.', created_at: old, hidden: false } }, ms: o.noSteps ? [] : [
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
    if (fn === 'deal_review_state') return j(st.rv);
    if (fn === 'submit_deal_review') { st.rv.mine = { id: R1, rating: body.stars, comment: body.review_comment, published: true }; st.rv.can_review = false; return j(R1); }
    if (fn === 'submit_review_scores') return o.refuseScores ? j({ message: 'Scores are added with the review, within a day of writing it.' }, 400) : j({ review_id: R1, scores: body.scores, counted: true });
    if (fn === 'review_score_details') return j((body.target_reviews || []).filter(id => id === R2).map(id => ({ review_id: id, reviewer_side: side === 'creator' ? 'business' : 'creator', counted: !o.flagged,
      scores: side === 'creator' ? { content_quality: 4, followed_brief: 3, professionalism: 5 } : { brief_clarity: 5, paid_as_agreed: 4, replied_on_time: 3 } })));
    if (fn === 'org_review_summaries') return j((body.target_orgs || []).map(id => ({ org_id: id, review_count: 3, average_rating: 4.3 })));
    if (fn === 'org_review_dimensions') return j((body.target_orgs || []).flatMap(id => [['brief_clarity', 4.7], ['replied_on_time', 4.0], ['paid_as_agreed', 5.0]].map(d => ({ org_id: id, dimension: d[0], review_count: 3, average_score: d[1] }))));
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
    if (fn === 'deal_dates') return j({ closed: true, closed_at: old, state: 'closed' });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary') return j(null);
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

async function openAdmin(b, o) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role: 'business', name: 'Fixture Admin' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], st = { flags: [{ flag_id: FL, user_id: U2, display_name: 'Swap Account', reason: 'Swapped five-star reviews with a friend.', flagged_at: old, cleared_at: null, reviews_written: 4 }] };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'platform_role') return j('moderator');
    if (fn === 'admin_review_abuse_flags') return j(st.flags);
    if (fn === 'admin_flag_review_abuse') { if (o.refuseFlag) return j({ message: 'This account is already flagged.' }, 400); st.flags.push({ flag_id: FL, user_id: body.target_user, display_name: 'New Flag', reason: body.flag_reason, flagged_at: old, cleared_at: null, reviews_written: 1 }); return j(FL); }
    if (fn === 'admin_clear_review_abuse') { st.flags = st.flags.filter(f => f.user_id !== body.target_user); return j(null); }
    if (fn) return j([]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'admin@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('admin: ' + e.message));
  await p.goto(BASE.replace('index.html', 'admin.html'));
  await p.waitForSelector('#admin-live[data-live-ready]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(700);
  return { ctx, p, calls, bodies, st };
}
(async () => {
  const b = await chromium.launch();
  try {
    // Brand on a closed deal
    let s = await open(b, { deal: true, noSteps: true });
    await s.p.waitForSelector('[data-review-form] [data-rd-form]', { timeout: 8000 }).catch(() => {});
    let t = await txt(s, '[data-review-deal]');
    ok(await s.p.locator('[data-review-form] [data-rd-form="business"] [role=radiogroup]').count() === 3 && /Content quality/.test(t) && /Professionalism/.test(t) && /Followed the brief/.test(t), 'brand: three named scores in the review form', t.slice(0, 400));
    ok(await s.p.locator('[data-review-form] .rv-pick + [data-rd-form]').count() === 1, 'the scores sit under the star rating');
    await s.p.waitForSelector('[data-review-theirs] [data-rd-item] .rd-scores', { timeout: 5000 }).catch(() => {});
    ok(/Brief clarity 5\s*·\s*Paid as agreed 4\s*·\s*Replied on time 3/.test(await txt(s, '[data-review-theirs]')) && !(await s.p.locator('[data-rd-uncounted]').count()), "the creator's review shows its scores", await txt(s, '[data-review-theirs]'));
    // partial: blocked
    await s.p.check('[data-review-form] input[name=stars][value="5"]');
    await s.p.check('[data-review-form] input[name=rd_content_quality][value="4"]');
    await s.p.click('[data-review-form] button[type=submit]');
    await s.p.waitForTimeout(300);
    ok(/Give all three scores, or none/.test(await txt(s, '[data-review-msg]')) && !s.calls.includes('submit_deal_review'), 'two of three: told, nothing sent');
    await s.p.check('[data-review-form] input[name=rd_professionalism][value="5"]');
    await s.p.check('[data-review-form] input[name=rd_followed_brief][value="3"]');
    await s.p.click('[data-review-form] button[type=submit]');
    await s.p.waitForSelector('[data-rd-mine]', { timeout: 5000 }).catch(() => {});
    const sc = last(s, 'submit_review_scores');
    ok(s.calls.indexOf('submit_deal_review') > -1 && s.calls.indexOf('submit_review_scores') > s.calls.indexOf('submit_deal_review'), 'review first, then the scores');
    ok(sc && sc.target_brief === BR && sc.target_creator === CR && JSON.stringify(sc.scores) === JSON.stringify({ content_quality: 4, professionalism: 5, followed_brief: 3 }), 'scores sent for this deal', JSON.stringify(sc));
    ok(/Content quality 4\s*·\s*Followed the brief 3\s*·\s*Professionalism 5/.test(await txt(s, '[data-review-mine]')), 'your review shows your scores', await txt(s, '[data-review-mine]'));
    let n = s.calls.length; await s.p.waitForTimeout(800);
    ok(s.calls.length === n, 'settles: no repeated reads', s.calls.slice(n).join(','));
    await s.ctx.close();

    // stars only: no scores call
    s = await open(b, { deal: true, noSteps: true, noTheirs: true, w: 390 });
    await s.p.waitForSelector('[data-review-form] [data-rd-form]', { timeout: 8000 }).catch(() => {});
    await s.p.check('[data-review-form] input[name=stars][value="4"]');
    await s.p.click('[data-review-form] button[type=submit]');
    await s.p.waitForSelector('[data-review-mine]', { timeout: 5000 }).catch(() => {});
    await s.p.waitForTimeout(400);
    ok(s.calls.includes('submit_deal_review') && !s.calls.includes('submit_review_scores') && !(await s.p.locator('[data-rd-err]').count()), 'stars only: the review alone, no scores call');
    ok(!s.calls.includes('review_score_details'), 'nothing to look up when there are no listed reviews');
    ok(await s.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'phone: no sideways scroll');
    await s.ctx.close();

    // scores refused
    s = await open(b, { deal: true, noSteps: true, refuseScores: true });
    await s.p.waitForSelector('[data-review-form] [data-rd-form]', { timeout: 8000 }).catch(() => {});
    await s.p.check('[data-review-form] input[name=stars][value="5"]');
    for (const d of ['content_quality', 'professionalism', 'followed_brief']) await s.p.check(`[data-review-form] input[name=rd_${d}][value="5"]`);
    await s.p.click('[data-review-form] button[type=submit]');
    await s.p.waitForSelector('[data-rd-err]', { timeout: 5000 }).catch(() => {});
    ok(/Your review is saved, but the scores were not: Scores are added with the review/.test(await txt(s, '[data-rd-err]')), 'a refusal says the review is saved, the scores not');
    await s.ctx.close();

    // creator side, the brand's review written by a flagged account
    s = await open(b, { side: 'creator', deal: true, noSteps: true, flagged: true });
    await s.p.waitForSelector('[data-review-form] [data-rd-form]', { timeout: 8000 }).catch(() => {});
    t = await txt(s, '[data-review-form]');
    ok(await s.p.locator('[data-rd-form="creator"]').count() === 1 && /Brief clarity/.test(t) && /Replied on time/.test(t) && /Paid as agreed/.test(t), 'creator: the three brand scores', t);
    await s.p.waitForSelector('[data-rd-uncounted]', { timeout: 5000 }).catch(() => {});
    ok(/Content quality 4/.test(await txt(s, '[data-review-theirs]')) && /Not counted/.test(await txt(s, '[data-rd-uncounted]')), 'flagged reviewer: scores shown, marked Not counted');
    await s.ctx.close();

    // desk: averages under the workspace summary
    s = await open(b, {});
    await s.p.waitForSelector('[data-review-o] + [data-rd-sum]', { timeout: 8000 }).catch(() => {});
    await s.p.waitForTimeout(400);
    ok(/Brief clarity 4\.7\s*·\s*Paid as agreed 5\s*·\s*Replied on time 4/.test(await txt(s, '[data-rd-sum]')), 'desk: per-dimension averages under the summary', await txt(s, '[data-rd-sum]'));
    ok(last(s, 'org_review_dimensions').target_orgs[0] === ORG, 'reads org_review_dimensions for the workspace');
    await s.ctx.close();

    // admin
    s = await open(b, { admin: true });
    await s.p.waitForSelector('#live-review-abuse[data-rd-ready]', { timeout: 8000 }).catch(() => {});
    t = await txt(s, '#live-review-abuse');
    ok(await s.p.locator('#live-reviews + #live-review-abuse').count() === 1 && await s.p.locator('.admin-sections a[href="#live-review-abuse"]').count() === 1, 'admin: section after Reported reviews, with a nav link');
    ok(/Swap Account/.test(t) && /Swapped five-star/.test(t) && /4 review\(s\) written/.test(t) && /1 flagged account\./.test(t), 'admin: open flags listed', t.slice(0, 300));
    await s.p.fill('[data-rd-flag] input[name=user]', U2.replace('d2', 'd3'));
    await s.p.fill('[data-rd-flag] input[name=reason]', 'Revenge reviews after a refused offer.');
    await s.p.click('[data-rd-flag] button');
    await s.p.waitForFunction(() => /Flagged\./.test(document.querySelector('#live-review-abuse-msg').textContent), null, { timeout: 5000 }).catch(() => {});
    ok(last(s, 'admin_flag_review_abuse') && last(s, 'admin_flag_review_abuse').flag_reason === 'Revenge reviews after a refused offer.' && /New Flag/.test(await txt(s, '#live-review-abuse-list')), 'admin: flag with a reason, list reloads');
    await s.p.fill(`[data-rd-clear="${U2}"] input[name=note]`, 'Checked: not swapped.');
    await s.p.click(`[data-rd-clear="${U2}"] button`);
    await s.p.waitForFunction(() => /Cleared\./.test(document.querySelector('#live-review-abuse-msg').textContent), null, { timeout: 5000 }).catch(() => {});
    ok(last(s, 'admin_clear_review_abuse').target_user === U2 && last(s, 'admin_clear_review_abuse').note === 'Checked: not swapped.' && !/Swap Account/.test(await txt(s, '#live-review-abuse-list')), 'admin: clear with a note');
    await s.ctx.close();
    s = await open(b, { admin: true, refuseFlag: true });
    await s.p.waitForSelector('#live-review-abuse[data-rd-ready]', { timeout: 8000 }).catch(() => {});
    await s.p.fill('[data-rd-flag] input[name=user]', U2);
    await s.p.fill('[data-rd-flag] input[name=reason]', 'Revenge reviews after a refused offer.');
    await s.p.click('[data-rd-flag] button');
    await s.p.waitForSelector('#live-review-abuse-msg.admin-live-error', { timeout: 5000 }).catch(() => {});
    ok(/already flagged/.test(await txt(s, '#live-review-abuse-msg')) && await s.p.locator('[data-rd-flag] button:not([disabled])').count() === 1, 'admin: a refusal shows; the button works again');
    await s.ctx.close();

    // switch off
    s = await open(b, { deal: true, noSteps: true, off: 'review_dimensions' });
    await s.p.waitForSelector('[data-review-form]', { timeout: 8000 }).catch(() => {});
    await s.p.waitForTimeout(500);
    ok(await s.p.locator('[data-review-form]').count() === 1 && await s.p.locator('[data-rd-form], [data-rd-item], [data-rd-sum]').count() === 0 && !s.calls.some(c => /review_score|review_dimensions/.test(c)), 'switch off: the plain review form, nothing read');
    await s.ctx.close();
    s = await open(b, { admin: true, off: 'review_dimensions' });
    ok(await s.p.locator('#live-review-abuse').count() === 0 && !s.calls.includes('admin_review_abuse_flags'), 'switch off: no admin section');
    await s.ctx.close();
  } catch (e) { fail++; console.log('FAIL crashed', e.stack); }
  ok(!errs.length, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
