/* Two-sided reviews end to end against the REAL Supabase project.
 * - Server: no review before the deal is closed; the unrelated account cannot read or leave one; ratings
 *   outside 1-5 and comments over 500 characters are refused; the tables cannot be read or edited
 *   directly; closing the deal prompts both sides ("review.prompt").
 * - Creator: the desk lists "Reviews to leave"; the deal card takes one rating + comment; it stays
 *   unpublished until the brand reviews; a second review is refused (no edits).
 * - Brand: sees that the creator reviewed (not what), submits; both are then published; the creator's
 *   profile shows the summary and the brand's comment; the brand desk and open briefs show the brand's
 *   summary; applicants show the creator's summary. New accounts read "No reviews yet".
 * - Report and moderation: the creator reports the brand's review; staff see it in admin.html, hide it with
 *   a reason (comment blanked, average updated), then restore it. Phone: fits 390 px.
 * LIVE_CREDS=... node tests/live-reviews.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'RV' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = r => { if (r.error) throw new Error(r.error); return r.data; };
  const TERMS = { amount_minor: 15000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video (reviews test).',
    revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted',
    cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' };
  const made = [];
  let brand, creator, third, admin, phone;
  const filled = (s, sel) => s.p.waitForFunction(q => { const n = [...document.querySelectorAll(q)]; return n.length && n.every(x => /^(1|hidden|error)$/.test(x.getAttribute('data-review-done') || '')); }, sel, { timeout: 20000 }).then(() => true, () => false);
  const text = (s, sel) => s.p.locator(sel).first().innerText();
  const openDeal = async (s, b, c) => {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(([b, c]) => { location.hash = '#/deal-room/live/' + b + '/' + c; }, [b, c]);
    await s.p.waitForSelector('[data-review-deal][data-review-done="1"]', { timeout: 30000 });
  };
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const me = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const ws = must(await rpc(brand, 'my_workspaces'));
    const org = (ws.find(w => w.is_active) || ws[0]).org_id;
    const csum = async () => (must(await rpc(brand, 'creator_review_summaries', { target_creators: [me] })) || [])[0];
    const osum = async () => (must(await rpc(brand, 'org_review_summaries', { target_orgs: [org] })) || [])[0];
    const c0 = await csum(), o0 = await osum();
    ok(c0 && o0, 'server: summaries readable', JSON.stringify([c0, o0]));

    // a fresh signed, delivered, approved deal
    const deadline = day(20);
    const brief = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' deal', budget_minor: 15000, currency: 'USD', deadline, usage: 'organic' } }));
    made.push(brief);
    must(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' }));
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: brief, target_creator: me }));
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }));
    const ag = must(await rpc(brand, 'propose_agreement', { target_brief: brief, target_creator: me, terms: Object.assign({}, TERMS, { production_deadline: deadline }) }));
    const hash = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }));
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }));
    const sub = must(await rpc(creator, 'submit_delivery', { target_agreement: ag, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/review', assets: [] }));
    must(await rpc(brand, 'review_delivery', { target_submission: sub, approve: true, review_feedback: 'Approved (test)' }));

    const early = await rpc(creator, 'submit_deal_review', { target_brief: brief, target_creator: me, stars: 5, review_comment: 'too early' });
    ok(/closed or completed/.test(early.error || ''), 'server: no review before the deal is closed', early.error);
    const st0 = must(await rpc(creator, 'deal_review_state', { target_brief: brief, target_creator: me }));
    ok(st0.side === 'creator' && st0.can_review === false && st0.mine === null, 'server: state before closing', JSON.stringify(st0));

    // close: creator asks to mark completed, brand accepts
    must(await rpc(creator, 'request_deal_closure', { target_brief: brief, target_creator: me, closure_kind: 'completed', reason: 'All delivered', still_owed_minor: null }));
    const pend = (must(await rpc(brand, 'deal_dates', { target_brief: brief, target_creator: me })).closures || []).find(c => c.status === 'pending');
    must(await rpc(brand, 'answer_deal_closure', { target_closure: pend.id, accept: true, note: '' }));
    const inbox = async s => (must(await rpc(s, 'my_notifications', { page_size: 100 })) || []).filter(n => n.brief_id === brief);
    ok((await inbox(creator)).some(n => n.kind === 'review.prompt'), 'notify: creator prompted to review');
    ok((await inbox(brand)).some(n => n.kind === 'review.prompt'), 'notify: brand prompted to review');

    // guards
    ok(/not found|permission|not allowed/i.test((await rpc(third, 'deal_review_state', { target_brief: brief, target_creator: me })).error || ''), 'third: cannot read the deal review state');
    ok(!!(await rpc(third, 'submit_deal_review', { target_brief: brief, target_creator: me, stars: 1, review_comment: '' })).error, 'third: cannot review someone else\'s deal');
    ok(!!(await rpc(creator, 'submit_deal_review', { target_brief: brief, target_creator: me, stars: 6, review_comment: '' })).error, 'server: rating above 5 refused');
    ok(!!(await rpc(creator, 'submit_deal_review', { target_brief: brief, target_creator: me, stars: 4, review_comment: 'x'.repeat(501) })).error, 'server: comment over 500 characters refused');
    const direct = await creator.p.evaluate(async () => { const r = await window.CH_AUTH.client.from('deal_reviews').select('id').limit(1); return r.error ? r.error.message : JSON.stringify(r.data); });
    ok(/permission denied/.test(direct), 'server: reviews table not readable directly', direct);

    // creator desk prompt and review form
    await creator.p.evaluate(() => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(creator.p, 'desk');
    await creator.p.waitForSelector('[data-review-tasks][data-review-done]', { timeout: 20000 });
    ok(await creator.p.locator(`[data-review-task="${brief}"]`).count() === 1, 'creator desk: "Reviews to leave" lists the closed deal');
    await openDeal(creator, brief, me);
    ok(await creator.p.locator('[data-review-form]').count() === 1, 'creator deal: review form shown');
    ok(await creator.p.locator('[data-review-theirs-none]').count() === 1, 'creator deal: brand has not reviewed yet');
    await creator.p.click('[data-review-form] button[type="submit"]');
    ok(/Pick a rating/.test(await text(creator, '[data-review-msg]')), 'creator deal: rating required');
    await creator.p.check('[data-review-form] input[name="stars"][value="5"]');
    await creator.p.fill('[data-review-form] textarea[name="comment"]', tag + ' clear brief, paid on time');
    ok(await creator.p.locator('[data-review-form] textarea').getAttribute('maxlength') === '500', 'creator deal: comment limited to 500');
    await creator.p.click('[data-review-form] button[type="submit"]');
    await creator.p.waitForSelector('[data-review-mine]', { timeout: 20000 });
    ok(/5\/5/.test(await text(creator, '[data-review-mine]')) && /Not published yet/.test(await text(creator, '[data-review-mine]')), 'creator deal: saved, not published until the brand reviews', await text(creator, '[data-review-mine]'));
    if (OUT) await creator.p.locator('[data-review-deal]').screenshot({ path: path.join(OUT, 'rv-01-creator.png') });
    const again = await rpc(creator, 'submit_deal_review', { target_brief: brief, target_creator: me, stars: 1, review_comment: 'changed my mind' });
    ok(/already/.test(again.error || ''), 'server: no second review (no edits)', again.error);
    ok((await inbox(brand)).some(n => n.kind === 'review.waiting'), 'notify: brand told the creator reviewed');

    // brand: sees that, not what; submits
    const bst = must(await rpc(brand, 'deal_review_state', { target_brief: brief, target_creator: me }));
    ok(bst.theirs_submitted === true && bst.theirs === null, 'brand: knows the creator reviewed, cannot read it yet');
    await openDeal(brand, brief, me);
    ok(await brand.p.locator('[data-review-theirs-waiting]').count() === 1, 'brand deal: "has reviewed" note');
    await brand.p.check('[data-review-form] input[name="stars"][value="4"]');
    await brand.p.fill('[data-review-form] textarea[name="comment"]', tag + ' great hook, one late revision');
    await brand.p.click('[data-review-form] button[type="submit"]');
    await brand.p.waitForSelector('[data-review-mine]', { timeout: 20000 });
    ok(/Published/.test(await text(brand, '[data-review-mine]')), 'brand deal: published at once (both sides reviewed)');
    ok(/5\/5/.test(await text(brand, '[data-review-theirs]')) && (await text(brand, '[data-review-theirs]')).includes(tag + ' clear brief'), 'brand deal: now sees the creator\'s review');
    if (OUT) await brand.p.locator('[data-review-deal]').screenshot({ path: path.join(OUT, 'rv-02-brand.png') });
    ok((await inbox(creator)).some(n => n.kind === 'review.published'), 'notify: creator told both reviews are published');

    const c1 = await csum(), o1 = await osum();
    ok(c1.review_count === c0.review_count + 1 && o1.review_count === o0.review_count + 1, 'server: summaries counted', JSON.stringify([c0, c1, o0, o1]));

    // creator sees the brand's review, reports it
    await openDeal(creator, brief, me);
    ok(/Published/.test(await text(creator, '[data-review-mine]')) && (await text(creator, '[data-review-theirs]')).includes(tag + ' great hook'), 'creator deal: both published');
    await creator.p.click('[data-review-theirs] .rv-report summary');
    await creator.p.fill('[data-review-theirs] [data-review-report] input[name="reason"]', 'Test report: please check this review');
    await creator.p.click('[data-review-theirs] [data-review-report] button');
    await creator.p.waitForSelector('[data-review-reported]', { timeout: 20000 });
    ok(true, 'creator deal: review reported');
    const rid = bst && (must(await rpc(creator, 'deal_review_state', { target_brief: brief, target_creator: me })).theirs || {}).id;

    // profile
    await brand.p.evaluate(id => { location.hash = '#/in/' + id; }, me);
    await brand.p.waitForSelector('[data-review-profile]', { timeout: 30000 });
    await filled(brand, '[data-review-profile] [data-review-c]');
    await filled(brand, '[data-review-profile] [data-review-list-c]');
    const want = await brand.p.evaluate(r => window.CH_REVIEWS.summaryText(r).text, c1);
    ok((await text(brand, '[data-review-profile] [data-review-c]')).trim() === want, 'profile: summary matches the server', want);
    ok((await text(brand, '[data-review-profile] [data-review-list-c]')).includes(tag + ' great hook'), 'profile: brand\'s comment listed');
    if (OUT) await brand.p.locator('[data-review-profile]').screenshot({ path: path.join(OUT, 'rv-03-profile.png') });

    // brand desk, open briefs, applicants
    const open = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' open', budget_minor: 30000, currency: 'USD', deadline: day(25), usage: 'organic' } }));
    made.push(open);
    must(await rpc(brand, 'set_brief_status', { target_brief: open, next_status: 'open' }));
    must(await rpc(creator, 'apply_to_brief', { target_brief: open, read_version: 1, application_note: 'Reviews test' }));
    await brand.p.evaluate(() => { location.hash = '#/settings'; }); await brand.p.waitForTimeout(150);
    await brand.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(brand.p, 'desk');
    await filled(brand, '[data-review-o]');
    const owant = await brand.p.evaluate(r => window.CH_REVIEWS.summaryText(r).text, o1);
    ok((await text(brand, `[data-review-o="${org}"]`)).trim() === owant, 'brand desk: own review summary', owant);
    await filled(brand, `[data-live-briefs] [data-review-c="${me}"]`);
    const appl = brand.p.locator('[data-live-briefs] > li', { hasText: tag + ' open' }).locator(`[data-review-c="${me}"]`);
    ok(await appl.count() === 1 && (await appl.innerText()).trim() === want, 'brand desk: applicant shows the creator\'s reviews');
    await creator.p.evaluate(() => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(creator.p, 'desk');
    await creator.p.fill('form[data-live-form="opp-filter"] input[name="q"]', tag + ' open');
    await act(creator.p, () => creator.p.click('form[data-live-form="opp-filter"] button[type="submit"]'));
    ok(await filled(creator, '[data-live-open] [data-review-b]') && (await text(creator, '[data-live-open] [data-review-b]')).trim() === owant, 'open brief: brand review summary');
    await creator.p.click('[data-live-open] [data-review-list-b] summary');
    await creator.p.waitForSelector('[data-live-open] [data-review-list-b][data-review-done="1"]', { timeout: 20000 });
    ok((await text(creator, '[data-live-open] [data-review-list-b]')).includes(tag + ' clear brief'), 'open brief: brand reviews listed');
    if (OUT) await creator.p.locator('[data-live-open]').first().screenshot({ path: path.join(OUT, 'rv-04-open.png') });

    // new accounts
    const tws = (await rpc(third, 'my_workspaces')).data || [];
    const none = await third.p.evaluate(() => [window.CH_REVIEWS.summaryText(null).text, window.CH_REVIEWS.summaryText({ review_count: 0 }).text]);
    ok(none[0] === 'No reviews yet' && none[1] === none[0], 'new accounts: "No reviews yet"');
    if (tws.length) {
      const ts = (must(await rpc(third, 'org_review_summaries', { target_orgs: [tws[0].org_id] })) || [])[0];
      ok(ts && ts.review_count === 0, 'third: brand without reviews has none', JSON.stringify(ts));
    }

    // moderation
    if (C.admin && rid) {
      admin = await session('admin');
      await admin.p.goto(BASE + '/admin.html');
      await admin.p.waitForSelector('[data-live-ready]', { timeout: 30000 });
      await admin.p.waitForSelector('#live-reviews[data-reviews-ready]', { timeout: 20000 });
      const arow = admin.p.locator(`[data-review-row="${rid}"]`);
      ok(await arow.count() === 1 && /Test report/.test(await arow.innerText()), 'admin: reported review in the queue');
      await arow.locator('input[name="reason"]').fill('Test moderation: hidden');
      await arow.locator('[data-review-hide] button').click();
      await admin.p.waitForFunction(() => /Review hidden/.test(document.querySelector('#live-reviews-msg').textContent), null, { timeout: 20000 });
      const hs = must(await rpc(creator, 'deal_review_state', { target_brief: brief, target_creator: me }));
      ok(hs.theirs && hs.theirs.hidden === true && hs.theirs.comment === '', 'hidden: comment blanked for the other side');
      const c2 = await csum();
      ok(c2.review_count === c1.review_count - 1, 'hidden: removed from the creator\'s average', JSON.stringify([c1, c2]));
      if (OUT) await admin.p.locator('#live-reviews').screenshot({ path: path.join(OUT, 'rv-05-admin.png') });
      await admin.p.check('#live-reviews-all');
      await admin.p.waitForSelector(`[data-review-row="${rid}"] [data-review-restore]`, { timeout: 20000 });
      await admin.p.click(`[data-review-row="${rid}"] [data-review-restore] button`);
      await admin.p.waitForFunction(() => /Review restored/.test(document.querySelector('#live-reviews-msg').textContent), null, { timeout: 20000 });
      ok((await csum()).review_count === c1.review_count, 'restored: counted again');
      ok(/permission|platform|denied/i.test((await rpc(brand, 'admin_review_reports', { only_open: true })).error || ''), 'brand: cannot read the reports queue');
    } else ok(false, 'admin account and review id present');

    phone = await session('creator', { width: 390, height: 844 });
    await openDeal(phone, brief, me);
    const over = await phone.p.evaluate(() => document.documentElement.scrollWidth - 390);
    ok(over <= 0, 'phone: review card fits 390 px', over);
    if (OUT) await phone.p.locator('[data-review-deal]').screenshot({ path: path.join(OUT, 'rv-06-phone.png') });
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    if (brand) for (const id of made) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
