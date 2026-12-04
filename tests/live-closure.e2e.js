/* Deal closure and cancellation (HC-08.14) end to end against the REAL Supabase project.
 * Deal A: the creator submits, the brand approves, the creator asks to mark the deal completed in the
 *   Deal Room and the brand accepts. Both see Completed, no more rounds or reviews, the fee still owed.
 * Deal B: before any delivery the brand asks to cancel with USD 25.00 still paid; the creator declines.
 *   The creator then asks with the same amount and the brand accepts: the rest of the fee is waived,
 *   payments are capped at 25.00 and no more work can be added.
 * The unrelated third account sees nothing and cannot answer. Test briefs are closed afterwards.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-closure.e2e.js [shots-dir]   (BASE_URL optional) */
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
  let brand, creator, third; const briefs = [];
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
    ok(org && org.org_id, 'brand: organization found');
    async function signed(tag) {
      const title = 'E2E closure ' + tag + ' ' + new Date().toISOString().slice(0, 16);
      const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for closing and cancelling.',
        budget_minor: 10000, currency: 'usd', deadline: day(10), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
      const briefId = brief.data; briefs.push(briefId);
      await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
      const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
      await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
      const ag = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creator.me, terms: { amount_minor: 10000, currency: 'USD',
        payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(10), revision_allowance: 1, usage: 'organic',
        whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
        dispute_procedure: 'Resolve in writing within 10 business days.' } });
      const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
      await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
      const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
      ok(!done.error, 'deal ' + tag + ': both sign', done.error);
      return { briefId, ag: ag.data, title };
    }
    const open = async (s, briefId) => {
      const href = '#/deal-room/live/' + briefId + '/' + creator.me;
      await s.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, href);
      await s.p.waitForSelector('[data-live-ready="deal"] [data-closure]', { timeout: 30000 });
    };
    const txt = (s, sel) => s.p.textContent(sel);

    // ---- Deal A: completion
    const A = await signed('A');
    await open(creator, A.briefId);
    ok(await creator.p.$('form[data-live-form="closure-request"][data-kind="cancelled"]'), 'A creator: before approval only cancelling is offered');
    const sub = await rpc(creator, 'submit_delivery', { target_agreement: A.ag, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/close', assets: [] });
    const rv = await rpc(brand, 'review_delivery', { target_submission: sub.data, approve: true, review_feedback: 'Great' });
    ok(!sub.error && !rv.error, 'A: submitted and approved', sub.error || rv.error);
    await open(creator, A.briefId);
    await creator.p.fill('form[data-live-form="closure-request"][data-kind="completed"] input[name="reason"]', 'All delivered, thanks!');
    await creator.p.click('form[data-live-form="closure-request"][data-kind="completed"] button[type="submit"]');
    await creator.p.waitForSelector('[data-closure-pending] [data-live="closure-withdraw"]', { timeout: 20000 });
    ok(/You asked to mark the deal completed/.test(await txt(creator, '[data-closure-pending]')), 'A creator: request shown as waiting, with Withdraw');
    const pend = ((await rpc(brand, 'deal_dates', { target_brief: A.briefId, target_creator: creator.me })).data.closures || []).find(c => c.status === 'pending');
    const tA = await rpc(third, 'answer_deal_closure', { target_closure: pend.id, accept: true, note: '' });
    ok(/not found/i.test(tA.error || ''), 'third: cannot answer the request', tA.error);
    const tD = await rpc(third, 'deal_dates', { target_brief: A.briefId, target_creator: creator.me });
    ok(/not found/i.test(tD.error || ''), 'third: sees no closure state', tD.error);
    await open(brand, A.briefId);
    ok(/The creator asked to mark the deal completed/.test(await txt(brand, '[data-closure-pending]')) && /All delivered/.test(await txt(brand, '[data-closure-pending]')), 'A brand: sees the request and the note');
    brand.p.once('dialog', d => d.accept());
    await brand.p.click('[data-live="closure-accept"]');
    await brand.p.waitForSelector('[data-closed="completed"]', { timeout: 20000 });
    ok(/Completed/.test(await txt(brand, '[data-live-status]')), 'A brand: status shows Completed');
    ok(/Payments carry on as signed/.test(await txt(brand, '[data-closed]')), 'A brand: payments carry on as signed');
    ok(!!(await brand.p.$('form[data-live-form="pay"]')), 'A brand: can still report the fee payment');
    ok(!(await brand.p.$('details form[data-live-form="propose"]')), 'A brand: no amendment form on a closed deal');
    const sumA = (await rpc(brand, 'payment_summary', { target_agreement: A.ag })).data[0];
    ok(Number(sumA.outstanding_minor) === 10000, 'A server: completion does not change what is owed', JSON.stringify(sumA));
    const pA = await rpc(brand, 'propose_agreement', { target_brief: A.briefId, target_creator: creator.me, terms: { amount_minor: 20000, currency: 'USD', payment_due_days: 15, deliverables: 'More', production_deadline: day(10), revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y' } });
    ok(/closed/.test(pA.error || ''), 'A server: new terms refused on a closed deal', pA.error);
    await open(creator, A.briefId);
    ok(/Completed/.test(await txt(creator, '[data-live-status]')) && !(await creator.p.$('form[data-live-form="ext-request"]')), 'A creator: Completed, no extension form');
    ok(/Deal completed/.test(await txt(creator, '[data-live-ready="deal"]')), 'A creator: timeline records the completion');
    await creator.p.evaluate(() => { location.hash = '#/deal-room/deals?stage=completed'; });
    await creator.p.waitForFunction(t => document.body.textContent.includes(t), A.title, { timeout: 30000 }).catch(() => {});
    ok((await creator.p.textContent('body')).includes(A.title), 'A creator: desk lists the deal under Completed');

    // ---- Deal B: cancellation
    const B = await signed('B');
    await open(brand, B.briefId);
    ok((await txt(brand, '[data-closure]')).includes('100.00'), 'B brand: form shows the amount not yet received');
    await brand.p.fill('form[data-live-form="closure-request"] input[name="owed"]', '25');
    await brand.p.fill('form[data-live-form="closure-request"] input[name="reason"]', 'Our launch was cancelled.');
    await brand.p.click('form[data-live-form="closure-request"] button[type="submit"]');
    await brand.p.waitForSelector('[data-closure-pending]', { timeout: 20000 });
    await open(creator, B.briefId);
    ok(/The brand asked to cancel the deal/.test(await txt(creator, '[data-closure-pending]')) && /25\.00/.test(await txt(creator, '[data-closure-pending]')), 'B creator: sees the cancellation and the amount');
    creator.p.once('dialog', d => d.accept('I already booked the shoot.'));
    await creator.p.click('[data-live="closure-decline"]');
    await creator.p.waitForFunction(() => !document.querySelector('[data-closure-pending]') && document.querySelector('[data-closure-history]'), null, { timeout: 20000 });
    ok(/Declined/.test(await txt(creator, '[data-closure-history]')), 'B creator: declined, the deal continues');
    await creator.p.fill('form[data-live-form="closure-request"] input[name="owed"]', '25');
    await creator.p.fill('form[data-live-form="closure-request"] input[name="reason"]', 'I am ill and cannot film this month.');
    await creator.p.click('form[data-live-form="closure-request"] button[type="submit"]');
    await creator.p.waitForSelector('[data-closure-pending] [data-live="closure-withdraw"]', { timeout: 20000 });
    await open(brand, B.briefId);
    brand.p.once('dialog', d => d.accept());
    await brand.p.click('[data-live="closure-accept"]');
    await brand.p.waitForSelector('[data-closed="cancelled"]', { timeout: 20000 });
    ok(/Cancelled/.test(await txt(brand, '[data-live-status]')) && /still pays/.test(await txt(brand, '[data-closed]')) && /25\.00/.test(await txt(brand, '[data-closed]')), 'B brand: Cancelled, 25.00 still paid');
    ok(/75\.00 waived by cancellation/.test(await txt(brand, '[data-waived]')), 'B brand: payments show the waived part');
    ok((await brand.p.inputValue('form[data-live-form="pay"] input[name="amount"]')) === '25', 'B brand: payment form defaults to what is still owed');
    const sumB = (await rpc(brand, 'payment_summary', { target_agreement: B.ag })).data[0];
    ok(Number(sumB.outstanding_minor) === 2500, 'B server: outstanding is 25.00', JSON.stringify(sumB));
    const obl = await brand.p.evaluate(async a => (await window.CH_AUTH.client.from('payment_obligations').select('id').eq('agreement_id', a).eq('kind', 'balance').single()).data.id, B.ag);
    const over = await rpc(brand, 'report_payment', { target_obligation: obl, paid_amount_minor: 5000, paid_date: day(0), paid_method: 'Bank transfer', paid_reference: 'E2E' });
    ok(/cannot exceed/.test(over.error || ''), 'B server: payment above what is still owed refused', over.error);
    const sB = await rpc(creator, 'submit_delivery', { target_agreement: B.ag, submission_note: 'Late', url: 'https://example.com/creator-hub-test/late', assets: [] });
    ok(/closed \(cancelled\)/.test(sB.error || ''), 'B server: no submissions after cancelling', sB.error);
    await open(creator, B.briefId);
    ok(!(await creator.p.$('form[data-live-form="submit"]')) && /Cancelled/.test(await txt(creator, '[data-live-status]')), 'B creator: Cancelled, no submit form');
    ok(/Delivery deadline \(deal cancelled, nothing to deliver\)/.test(await txt(creator, '[data-milestones]')), 'B creator: the delivery milestone is closed, not upcoming');
    const cn = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === B.briefId).map(n => n.kind);
    const bn = ((await rpc(brand, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === B.briefId).map(n => n.kind);
    ok(cn.includes('closure.requested') && cn.includes('closure.accepted'), 'B creator: notified of the request and the acceptance', JSON.stringify(cn));
    ok(bn.includes('closure.declined') && bn.includes('closure.requested'), 'B brand: notified of the decline and the creator request', JSON.stringify(bn));
    const tn = ((await rpc(third, 'my_notifications', { page_size: 100 })).data || []).filter(n => briefs.includes(n.brief_id));
    ok(tn.length === 0, 'third: no notifications for these deals', tn.length);
    await shot(brand.p, 'closure-brand');
    await creator.p.setViewportSize({ width: 390, height: 844 });
    const ov = await creator.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(ov <= 1, 'phone: closure section fits without sideways scroll', ov);
    await shot(creator.p, 'closure-creator-phone');
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    for (const b of briefs) if (brand) await rpc(brand, 'set_brief_status', { target_brief: b, next_status: 'closed' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
