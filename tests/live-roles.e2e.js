/* Reviewer and approver roles (HC-03.08) end to end against the REAL Supabase project.
 * A signed deal with one submitted delivery; the unrelated test account joins the brand as a REVIEWER:
 *   - the deal page shows it "Request changes" and a private recommendation form, no Approve button
 *   - review_delivery(approve) is refused ("Reviewers can ask for changes"); accept_agreement is refused
 *   - its recommendation is saved and the owner sees it; the creator reads none (function and table)
 *   - it can ask for changes; the creator submits round 2
 * The owner then makes it an APPROVER: the page shows Approve, approving through the page works; signing and
 * preparing a brief are still refused.
 * Cleanup: the account's original role (or its absence) is restored; the brief is closed.
 * LIVE_CREDS=... node tests/live-roles.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
function creds() {
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  const admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), admin, third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'brand, creator and third test accounts present');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    const t0 = Date.now();
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    console.log('sign-in', who, (Date.now() - t0) + ' ms');
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  const ready = (p, kind) => p.waitForSelector('[data-live-ready' + (kind ? '="' + kind + '"' : '') + '], [data-live-unavailable], [data-live-denied]', { timeout: 30000 });
  async function desk(s) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(s.p, 'desk');
  }
  async function act(p, fn) {
    await fn();
    await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
    await p.waitForTimeout(250);
    await ready(p);
    return await p.locator('[data-live-err]').first().innerText().catch(() => '');
  }
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const tag = 'RL' + Date.now().toString(36);
  const made = [];
  let brand, creator, third, orgId, thirdId, original = null, joined = false;
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error); return r.data; };
  const dealUrl = (b, c) => '#/deal-room/live/' + b + '/' + c;
  async function openDeal(s, briefId, creatorId) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(h => { location.hash = h; }, dealUrl(briefId, creatorId));
    await s.p.waitForSelector('[data-rounds]', { timeout: 30000 });
  }
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    const creatorId = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    thirdId = await third.p.evaluate(() => window.CH_AUTH.user.id);

    // a signed deal with one submitted delivery
    const briefId = must(await rpc(brand, 'create_brief', { target_org: orgId, terms: { title: tag + ' roles', description: 'roles test', budget_minor: 40000, currency: 'USD', deadline: day(20), deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 1, revision_allowance: 2, platforms: 'TikTok' } }), 'create_brief');
    made.push(briefId);
    must(await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' }), 'open');
    must(await rpc(creator, 'apply_to_brief', { target_brief: briefId, read_version: 1, application_note: 'roles test' }), 'apply');
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creatorId }), 'invite');
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }), 'respond');
    const ag = must(await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creatorId, terms: { amount_minor: 40000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video.', production_deadline: day(10), revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' } }), 'propose');
    const hash = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id)).data[0].terms_hash, ag);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'creator accepts');
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'brand accepts');
    const sub1 = must(await rpc(creator, 'submit_delivery', { target_agreement: ag, submission_note: 'Round one', url: 'https://example.com/v1', assets: [] }), 'submit 1');

    // the unrelated account becomes a reviewer (or is changed to one if it is already on the team)
    const team = must(await rpc(brand, 'org_team', { target_org: orgId }), 'org_team');
    const mine = (team || []).find(m => m.user_id === thirdId && !m.pending);
    if (mine) { original = mine.role; must(await rpc(brand, 'set_org_member_role', { target_org: orgId, target_user: thirdId, new_role: 'reviewer' }), 'role reviewer'); }
    else {
      must(await rpc(brand, 'invite_org_member_by_email', { target_org: orgId, invitee_email: C.third.email, offered_role: 'reviewer' }), 'invite reviewer');
      const invs = must(await rpc(third, 'my_org_invitations'), 'my_org_invitations');
      const mineInv = (invs || []).find(i => i.org_id === orgId);
      if (!mineInv) throw new Error('the reviewer invitation did not arrive');
      must(await rpc(third, 'respond_to_org_email_invitation', { target_invitation: mineInv.id, accept: true }), 'accept invitation'); joined = true;
    }

    // reviewer: server rules
    let r = await rpc(third, 'review_delivery', { target_submission: sub1, approve: true, review_feedback: 'Looks good' });
    ok(/Reviewers can ask for changes/.test(r.error || ''), 'reviewer: approving is refused', r.error);
    r = await rpc(third, 'accept_agreement', { target_agreement: ag, quoted_hash: hash });
    ok(!!r.error, 'reviewer: signing is refused', r.error);
    r = await rpc(third, 'recommend_delivery', { target_submission: sub1, recommend_approve: true, rec_note: 'Reads well to me.' });
    ok(!r.error, 'reviewer: leaves a private recommendation', r.error);
    r = await rpc(brand, 'delivery_recommendations_for', { target_submission: sub1 });
    ok(!r.error && r.data.length === 1 && r.data[0].recommendation === 'approve' && r.data[0].org_role === 'reviewer', 'owner: sees the recommendation with the role', JSON.stringify(r));
    r = await rpc(creator, 'delivery_recommendations_for', { target_submission: sub1 });
    ok(!r.error && r.data.length === 0, 'creator: reads no recommendations (function)', r.error);
    const tbl = await creator.p.evaluate(async () => { const x = await window.CH_AUTH.client.from('delivery_recommendations').select('submission_id'); return { n: (x.data || []).length, e: x.error && x.error.message }; });
    ok(tbl.n === 0, 'creator: reads no recommendations (table)', JSON.stringify(tbl));

    // reviewer: the page
    await openDeal(third, briefId, creatorId);
    const rl = third.p.locator('[data-round="1"]');
    ok(await rl.locator('button[value="changes"]').count() === 1 && await rl.locator('button[value="approve"]').count() === 0, 'reviewer page: Request changes, no Approve');
    ok(await rl.locator('[data-live-form="recommend"]').count() === 1 && /Reads well to me/.test(await rl.locator('[data-recs]').innerText()), 'reviewer page: recommendation form and the saved note');
    await shot(third.p, 'roles-reviewer-deal');
    const err1 = await act(third.p, async () => { await rl.locator('textarea[name=feedback]').fill('Open on the product sooner.'); await rl.locator('button[value="changes"]').click(); });
    ok(err1 === '', 'reviewer page: asking for changes works', err1);
    must(await rpc(creator, 'submit_delivery', { target_agreement: ag, submission_note: 'Round two', url: 'https://example.com/v2', assets: [] }), 'submit 2');

    // approver
    must(await rpc(brand, 'set_org_member_role', { target_org: orgId, target_user: thirdId, new_role: 'approver' }), 'role approver');
    r = await rpc(third, 'accept_agreement', { target_agreement: ag, quoted_hash: hash });
    ok(!!r.error, 'approver: signing is still refused', r.error);
    r = await rpc(third, 'create_brief', { target_org: orgId, terms: { title: tag + ' nope', budget_minor: 1000, currency: 'USD', deadline: day(5), usage: 'organic' } });
    ok(!!r.error, 'approver: preparing a brief is refused', r.error);
    await openDeal(third, briefId, creatorId);
    const al = third.p.locator('[data-round="2"]');
    ok(await al.locator('button[value="approve"]').count() === 1 && await al.locator('button[value="changes"]').count() === 1 && await al.locator('[data-live-form="recommend"]').count() === 0, 'approver page: Approve and Request changes');
    await shot(third.p, 'roles-approver-deal');
    const err2 = await act(third.p, async () => { await al.locator('button[value="approve"]').click(); });
    ok(err2 === '', 'approver page: approving round 2 works', err2);
    const done = await rpc(brand, 'my_deals');
    const st = (done.data || []).filter(d => d.brief_id === briefId).map(d => d.delivery_status);
    ok(st.length === 1 && st[0] === 'approved', 'the delivery is approved', JSON.stringify(st));
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    try {
      if (brand && orgId && thirdId) {
        if (original) await rpc(brand, 'set_org_member_role', { target_org: orgId, target_user: thirdId, new_role: original });
        else if (joined) await rpc(brand, 'remove_org_member', { target_org: orgId, target_user: thirdId });
      }
    } catch (e) { /* the run output shows any failure above */ }
    if (brand) for (const id of made) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
