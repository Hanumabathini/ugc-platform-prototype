/* Automatic content approval when the review window lapses (HC-08.13), end to end against the
 * REAL Supabase project. Two phases, because only the database can move a submission back in time:
 *   PHASE=setup  the brand and creator sign a deal with a 2-day review window and the creator submits
 *                round one; the ids go to AUTO_STATE (a JSON file).
 *   (operator)   backdate ONLY that submission by 4 days with SQL, so its window closed yesterday.
 *   PHASE=check  opening the deal applies the approval: both sides see "Approved automatically" with no
 *                review buttons, both are notified, the brand cannot request changes any more, the fee
 *                due date is set, and the third account sees nothing. The test brief is closed afterwards.
 * LIVE_CREDS=... AUTO_STATE=/tmp/auto.json PHASE=setup|check node tests/live-autoapprove.e2e.js [shots-dir] */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
const TEST_ALLOWANCE = 10000;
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
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);

  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const PHASE = process.env.PHASE || 'setup';
  const STATE = process.env.AUTO_STATE;
  ok(!!STATE, 'AUTO_STATE set');
  let brand, creator, third, briefId, closeAtEnd = false;
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    if (PHASE === 'setup') {
      const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
      ok(org && org.org_id, 'brand: organization found');
      const title = 'E2E auto-approval check ' + new Date().toISOString().slice(0, 16);
      const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for automatic approval.',
        budget_minor: 10000, currency: 'usd', deadline: day(10), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
      briefId = brief.data;
      await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
      const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
      await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
      const ag = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creator.me, terms: { amount_minor: 10000, currency: 'USD',
        payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(10), revision_allowance: 1, usage: 'organic', review_days: 2,
        whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
        dispute_procedure: 'Resolve in writing within 10 business days.' } });
      ok(!ag.error, 'brand: proposes terms with a 2-day review window', ag.error);
      const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
      await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
      const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
      ok(!done.error, 'both sign', done.error);
      const sub = await rpc(creator, 'submit_delivery', { target_agreement: ag.data, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/auto', assets: [] });
      ok(!sub.error, 'creator: submits round one', sub.error);
      const subId = await creator.p.evaluate(async b => (await window.CH_AUTH.client.from('delivery_submissions').select('id').eq('brief_id', b).single()).data.id, briefId);
      const dd = (await rpc(brand, 'deal_dates', { target_brief: briefId, target_creator: creator.me })).data || {};
      ok(dd.review && dd.review.due === day(2), 'server: review due in 2 days, not approved yet', JSON.stringify(dd.review));
      fs.writeFileSync(STATE, JSON.stringify({ briefId, creatorId: creator.me, subId }));
      console.log('STATE', JSON.stringify({ briefId, subId }));
    } else {
      closeAtEnd = true;
      const st = JSON.parse(fs.readFileSync(STATE, 'utf8'));
      briefId = st.briefId;
      ok(st.creatorId === creator.me, 'state belongs to this creator account');
      const href = '#/deal-room/live/' + briefId + '/' + creator.me;
      const open = async s => {
        await s.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, href);
        await s.p.waitForSelector('[data-live-ready="deal"] [data-dates]', { timeout: 30000 });
      };
      // The third account first: it must not be able to trigger or see anything.
      const td = await rpc(third, 'deal_dates', { target_brief: briefId, target_creator: creator.me });
      ok(/not found/i.test(td.error || ''), 'third: sees no dates', td.error);
      await open(brand);
      const txt = await brand.p.textContent('[data-live-ready="deal"]');
      ok(/Approved automatically/.test(txt), 'brand: delivery shows Approved automatically');
      ok(/review window closed on/.test(txt) && /Payment is not moved/.test(txt), 'brand: the reason is shown with the delivery');
      ok(!(await brand.p.$('form[data-live-form="review"]')), 'brand: no Approve / Request changes form any more');
      ok(/approved automatically \(review window closed\)/.test(txt), 'brand: timeline records the automatic approval');
      const ch = await rpc(brand, 'review_delivery', { target_submission: st.subId, approve: false, review_feedback: 'Too late?' });
      ok(/approved automatically/.test(ch.error || ''), 'server: changes can no longer be requested', ch.error);
      const ap = await rpc(brand, 'review_delivery', { target_submission: st.subId, approve: true, review_feedback: '' });
      ok(!ap.error, 'server: a late approval is accepted as already approved', ap.error);
      const revs = await brand.p.evaluate(async s => (await window.CH_AUTH.client.from('delivery_reviews').select('decision,auto_approved,reviewed_by').eq('submission_id', s)).data, st.subId);
      ok(revs.length === 1 && revs[0].auto_approved === true && revs[0].reviewed_by === null && revs[0].decision === 'approved', 'server: exactly one automatic review, no reviewer', JSON.stringify(revs));
      const due = await brand.p.evaluate(async b => { const c = window.CH_AUTH.client; const v = (await c.from('agreement_versions').select('id').eq('brief_id', b)).data.map(r => r.id);
        return (await c.from('payment_obligations').select('kind,due_date').in('agreement_id', v)).data; }, briefId);
      ok(due.some(o => o.kind === 'balance' && o.due_date), 'server: the fee due date is set (payment not moved by the app)', JSON.stringify(due));
      await shot(brand.p, 'autoapprove-brand');
      await open(creator);
      ok(/Approved automatically/.test(await creator.p.textContent('[data-live-ready="deal"]')), 'creator: delivery shows Approved automatically');
      const cn = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId);
      ok(cn.some(n => n.kind === 'delivery.approved' && /automatically/.test(n.title)), 'creator: notified of the automatic approval', JSON.stringify(cn.map(n => n.kind + ':' + n.title)));
      const bn = ((await rpc(brand, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId);
      ok(bn.filter(n => n.kind === 'delivery.auto_approved').length === 1, 'brand: notified once', JSON.stringify(bn.map(n => n.kind)));
      const tn = ((await rpc(third, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId);
      ok(tn.length === 0, 'third: no notifications for this deal', tn.length);
      await creator.p.setViewportSize({ width: 390, height: 844 });
      const over = await creator.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(over <= 1, 'phone: deal page fits without sideways scroll', over);
      await shot(creator.p, 'autoapprove-creator-phone');
    }
  } catch (e) {
    ok(false, 'run completed', e.message);
    closeAtEnd = true;
  } finally {
    if (closeAtEnd && briefId && brand) await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'closed' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
