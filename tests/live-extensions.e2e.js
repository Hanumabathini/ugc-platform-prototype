/* Deadline and review-window extensions (HC-08.08, HC-08.11) end to end against the REAL
 * Supabase project. The brand and creator sign a deal with a 3-day review window. Then:
 * - In the Deal Room the creator asks to move the deadline and the brand approves; both see the
 *   new date and the signed date.
 * - The brand asks again and the creator declines; the date stands.
 * - After a submission the brand extends the review window once (7 days), and a second try is refused.
 * - The unrelated third account sees no dates and cannot answer a request.
 * The test brief is closed afterwards.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-extensions.e2e.js [shots-dir]   (BASE_URL optional) */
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
  let brand, creator, third, briefId;
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
    ok(org && org.org_id, 'brand: organization found');
    const title = 'E2E extension check ' + new Date().toISOString().slice(0, 16);
    const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for deadline extensions.',
      budget_minor: 10000, currency: 'usd', deadline: day(10), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
    briefId = brief.data;
    await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
    const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
    await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
    const ag = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creator.me, terms: { amount_minor: 10000, currency: 'USD',
      payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(10), revision_allowance: 1, usage: 'organic', review_days: 3,
      whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
      dispute_procedure: 'Resolve in writing within 10 business days.' } });
    ok(!ag.error, 'brand: proposes terms with a 3-day review window', ag.error);
    const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
    await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(!done.error, 'both sign', done.error);

    const href = '#/deal-room/live/' + briefId + '/' + creator.me;
    const open = async s => {
      await s.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, href);
      await s.p.waitForSelector('[data-live-ready="deal"] [data-dates]', { timeout: 30000 });
    };
    const fmt = iso => creator.p.evaluate(d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }), iso);

    // creator asks in the Deal Room
    await open(creator);
    ok(/3 days from each submission/.test(await creator.p.textContent('[data-live-ready="deal"]')), 'creator: signed terms show the review window');
    await creator.p.fill('form[data-live-form="ext-request"] input[name="date"]', day(17));
    await creator.p.fill('form[data-live-form="ext-request"] input[name="reason"]', 'The product shipment arrived a week late.');
    await creator.p.click('form[data-live-form="ext-request"] button[type="submit"]');
    await creator.p.waitForSelector('[data-ext-pending] [data-live="ext-withdraw"]', { timeout: 20000 });
    ok(/You asked to move the deadline to/.test(await creator.p.textContent('[data-ext-pending]')), 'creator: request shown as waiting, with Withdraw');

    // brand approves
    await open(brand);
    ok(/The creator asked to move the deadline/.test(await brand.p.textContent('[data-ext-pending]')) && /arrived a week late/.test(await brand.p.textContent('[data-ext-pending]')), 'brand: sees the request and the reason');
    await brand.p.click('[data-live="ext-approve"]');
    await brand.p.waitForFunction(() => !document.querySelector('[data-ext-pending]') && document.querySelector('[data-deadline]'), null, { timeout: 20000 });
    const dl = await brand.p.textContent('[data-deadline]');
    ok(dl.includes(await fmt(day(17))) && /signed: .*moved by agreement/.test(dl), 'brand: new deadline shown with the signed date', dl);
    const dd = (await rpc(creator, 'deal_dates', { target_brief: briefId, target_creator: creator.me })).data || {};
    ok(dd.deadline === day(17) && dd.signed_deadline === day(10), 'server: effective deadline moved, signed date kept', JSON.stringify([dd.deadline, dd.signed_deadline]));

    // brand asks, creator declines
    await brand.p.fill('form[data-live-form="ext-request"] input[name="date"]', day(24));
    await brand.p.fill('form[data-live-form="ext-request"] input[name="reason"]', 'Our launch moved by a week.');
    await brand.p.click('form[data-live-form="ext-request"] button[type="submit"]');
    await brand.p.waitForSelector('[data-ext-pending]', { timeout: 20000 });
    const req = ((await rpc(brand, 'deal_dates', { target_brief: briefId, target_creator: creator.me })).data.extensions || []).find(e => e.status === 'pending');
    const th = await rpc(third, 'answer_deadline_extension', { target_extension: req.id, approve: true, note: '' });
    ok(/not found/i.test(th.error || ''), 'third: cannot answer the request', th.error);
    const td = await rpc(third, 'deal_dates', { target_brief: briefId, target_creator: creator.me });
    ok(/not found/i.test(td.error || ''), 'third: sees no dates', td.error);
    await open(creator);
    creator.p.once('dialog', d => d.accept('I have another shoot that week.'));
    await creator.p.click('[data-live="ext-decline"]');
    await creator.p.waitForFunction(() => !document.querySelector('[data-ext-pending]') && document.querySelector('[data-ext-history]'), null, { timeout: 20000 });
    ok((await creator.p.textContent('[data-deadline]')).includes(await fmt(day(17))), 'creator: declined, the agreed date stands');
    ok(/Declined/.test(await creator.p.textContent('[data-ext-history]')), 'creator: history lists the declined request');

    // review window: submit, then the brand extends once
    const sub = await rpc(creator, 'submit_delivery', { target_agreement: ag.data, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/ext', assets: [] });
    ok(!sub.error, 'creator: submits round one', sub.error);
    await open(brand);
    ok((await brand.p.textContent('[data-review-window="open"]')).includes(await fmt(day(3))), 'brand: review due in 3 days');
    brand.p.once('dialog', d => d.accept());
    await brand.p.click('[data-live="review-extend"]');
    await brand.p.waitForFunction(() => { const r = document.querySelector('[data-review-window="open"]'); return r && /Extended once/.test(r.textContent); }, null, { timeout: 20000 });
    ok((await brand.p.textContent('[data-review-window="open"]')).includes(await fmt(day(10))), 'brand: review due moved by 7 days');
    ok(!(await brand.p.$('[data-live="review-extend"]')), 'brand: the extension button is gone');
    const again = await rpc(brand, 'extend_review_window', { target_brief: briefId, target_creator: creator.me });
    ok(/extended once/.test(again.error || ''), 'server: second review extension refused', again.error);
    const cx = await rpc(creator, 'extend_review_window', { target_brief: briefId, target_creator: creator.me });
    ok(/Only the business/.test(cx.error || ''), 'server: the creator cannot extend the review window', cx.error);
    const kinds = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId).map(n => n.kind);
    ok(kinds.includes('extension.approved') && kinds.includes('extension.requested') && kinds.includes('review.extended'), 'creator: notified of the approval, the brand request and the review extension', JSON.stringify(kinds));
    await shot(brand.p, 'extensions-brand');
    await brand.p.setViewportSize({ width: 390, height: 844 });
    const over = await brand.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: Dates section fits without sideways scroll', over);
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    if (briefId && brand) await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'closed' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
