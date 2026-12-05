/* Team roles on the delivery review (js/deal-live.js, js/deal-real.js, HC-03.08) against fixture answers on the
 * stub project. One submitted delivery waiting for a decision, seen by each business role:
 *   owner / member  Approve and Request changes (+ recommendations from the team, read-only list)
 *   approver        Approve and Request changes
 *   reviewer        Request changes only, plus a private recommendation form; no Approve button
 *   viewer          no review form, just "In review"
 * The reviewer's recommendation goes to recommend_delivery; Team lists the six roles with their rights.
 * Behaviour against the real database is tests/live-roles.e2e.js and org-roles.dbtest.
 * Run: python3 -m http.server 8765 & node tests/org-roles.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa', BRIEF = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1';
const AG = '00000000-0000-4000-8000-0000000000a1', SUB = '00000000-0000-4000-8000-0000000000d1';
const version = { id: AG, brief_id: BRIEF, creator_id: CR, org_id: ORG, version: 1, amount_minor: 100000, currency: 'USD', payment_due_days: 15, deliverables: 'Two vertical videos.', production_deadline: '2027-02-01', revision_allowance: 1, usage: 'organic', paid_usage_days: null, whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either side may cancel in writing.', dispute_procedure: 'Written attempt first.', terms_hash: 'h1', proposed_by: ME, created_at: '2026-12-01T10:00:00Z' };
const dealRow = role => ({ brief_id: BRIEF, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Cara Creator', title: 'Spring serum', brief_status: 'open', brief_version: 1, my_side: 'business', my_org_role: role, application_status: 'applied', applied_at: '2026-11-30T10:00:00Z', invitation_id: 'i1', invitation_status: 'accepted', invitation_version: 1, latest_agreement_id: AG, latest_version: 1, latest_status: 'executed', latest_turn: null, latest_hash: 'h1', executed_agreement_id: AG, executed_version: 1, delivery_status: 'submitted', last_activity: '2026-12-02T10:00:00Z' });

async function open(b, role) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role: 'business', name: 'Fixture User' });
  const calls = []; const recs = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch (e) {}
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push({ fn, body });
    if (fn === 'my_workspaces') return j([{ org_id: ORG, role, name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([dealRow(role)]);
    if (fn === 'delivery_recommendations_for') return j(recs.map(x => Object.assign({}, x)));
    if (fn === 'recommend_delivery') { recs.push({ user_id: ME, name: 'Fixture User', org_role: role, recommendation: body.recommend_approve ? 'approve' : 'changes', note: body.rec_note, updated_at: '2026-12-03T10:00:00Z' }); return j(null); }
    if (fn === 'review_delivery') return j(body.approve ? 'approved' : 'changes_requested');
    if (fn === 'deal_dates' || fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_contacts') return j(fn === 'deal_contacts' ? [] : {});
    if (fn === 'my_concept_studio') return j({ side: 'business', draft: null, library: null, versions: [], round_cap: 2 });
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j([{ id: BRIEF, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Spring serum', description: '', budget_minor: 100000, currency: 'USD', deadline: '2027-02-01', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j([version]);
    if (t === 'delivery_submissions') return j([{ id: SUB, brief_id: BRIEF, creator_id: CR, agreement_id: AG, round: 1, note: 'First cut', content_url: 'https://example.com/v1', created_at: '2026-12-02T09:00:00Z' }]);
    if (t === 'org_memberships') return j([{ role, org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
  await p.goto(BASE + '#/deal-room/live/' + BRIEF + '/' + CR);
  await p.waitForSelector('[data-rounds]', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls, recs };
}
const li = p => p.locator('[data-round="1"]');

(async () => {
  const b = await chromium.launch();
  try {
    for (const role of ['owner', 'member', 'approver']) {
      const s = await open(b, role);
      const l = li(s.p);
      ok(await l.locator('[data-live-form="review"]').count() === 1 && await l.locator('button[value="approve"]').count() === 1 && await l.locator('button[value="changes"]').count() === 1, role + ': Approve and Request changes');
      ok(await l.locator('[data-live-form="recommend"]').count() === 0, role + ': no recommendation form (they decide)');
      await s.ctx.close();
    }
    let s = await open(b, 'reviewer'); let l = li(s.p);
    ok(await l.locator('[data-live-form="review"]').count() === 1 && await l.locator('button[value="changes"]').count() === 1 && await l.locator('button[value="approve"]').count() === 0, 'reviewer: Request changes only, no Approve');
    ok(/Reviewers ask for changes/.test(await l.innerText()), 'reviewer: told who approves');
    ok(await l.locator('[data-live-form="recommend"]').count() === 1, 'reviewer: recommendation form');
    await l.locator('[data-live-form="recommend"] button[type=submit]').click();
    await s.p.waitForTimeout(300);
    ok(s.calls.filter(c => c.fn === 'recommend_delivery').length === 0, 'reviewer: with no choice made nothing is sent (the radio is required)');
    await l.locator('[data-live-form="recommend"] input[value="approve"]').check();
    await l.locator('[data-live-form="recommend"] textarea').fill('Looks right to me.');
    await l.locator('[data-live-form="recommend"] button[type=submit]').click();
    await s.p.waitForSelector('[data-recs] li', { timeout: 5000 });
    const sent = s.calls.filter(c => c.fn === 'recommend_delivery').pop().body;
    ok(sent.target_submission === SUB && sent.recommend_approve === true && sent.rec_note === 'Looks right to me.', 'reviewer: recommend_delivery gets the choice and note', JSON.stringify(sent));
    ok(/Recommends approving/.test(await s.p.locator('[data-recs]').innerText()) && /Looks right to me/.test(await s.p.locator('[data-recs]').innerText()) && /creator does not see/.test(await s.p.locator('[data-rec-panel]').innerText()), 'the saved recommendation is listed, marked private');
    await l.locator('textarea[name=feedback]').fill('Open on the product sooner.');
    await l.locator('button[value="changes"]').click();
    await s.p.waitForFunction(() => true);
    await s.p.waitForTimeout(400);
    const rv = s.calls.filter(c => c.fn === 'review_delivery').pop();
    ok(rv && rv.body.approve === false && rv.body.review_feedback === 'Open on the product sooner.', 'reviewer: Request changes goes to review_delivery with feedback', JSON.stringify(rv));
    await s.ctx.close();

    s = await open(b, 'viewer'); l = li(s.p);
    ok(await l.locator('[data-live-form]').count() === 0 && /In review/.test(await l.innerText()), 'viewer: no review or recommendation form, just In review');
    await s.ctx.close();

    // the owner sees what the reviewer recommended (read-only list above the review form)
    s = await open(b, 'owner'); s.recs.push({ user_id: 'x', name: 'Rae Reviewer', org_role: 'reviewer', recommendation: 'changes', note: 'Hook is slow.', updated_at: '2026-12-03T10:00:00Z' });
    await s.p.reload(); await s.p.waitForSelector('[data-recs]', { timeout: 15000 });
    ok(/Rae Reviewer/.test(await s.p.locator('[data-recs]').innerText()) && /Recommends changes/.test(await s.p.locator('[data-recs]').innerText()) && /Reviewer/.test(await s.p.locator('[data-recs]').innerText()), 'owner: sees the reviewer recommendation with role');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
