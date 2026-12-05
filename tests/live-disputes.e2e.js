/* Disputes and escalation records on a signed deal (HC-08.15) end to end against the REAL Supabase project.
 * The brand and creator sign a deal. Then in the Deal Room:
 * - a dispute needs a signed deal; the creator records one (kind, title, description) and the brand is notified;
 * - the brand sees it, adds a note, the creator sees the note; a third account sees nothing and cannot write;
 * - only the person who raised a dispute sees Settle or withdraw; the brand cannot settle the creator's dispute (server);
 * - the brand escalates it with a reason; the platform queue ("Test Admin") shows it with the record only; staff resolve it
 *   with an outcome and both sides are notified and see the outcome;
 * - the creator settles a second dispute herself, and withdraws a third; the signed terms never change;
 * - a dispute can still be recorded after the deal is closed; the page fits a phone.
 * The test brief is closed afterwards and every dispute it created is closed.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-disputes.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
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
  let admin, brand, creator, third, briefId;
  try {
    ok(!!C.admin, 'admin test account present');
    [brand, creator, third, admin] = await Promise.all([session('brand'), session('creator'), session('third'), session('admin')]);
    const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
    ok(org && org.org_id, 'brand: organization found');
    const title = 'E2E disputes check ' + new Date().toISOString().slice(0, 16);
    const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for dispute records.',
      budget_minor: 10000, currency: 'usd', deadline: day(20), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
    briefId = brief.data;
    await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
    const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
    await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
    const terms = { amount_minor: 10000, currency: 'USD', payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(20), revision_allowance: 1, usage: 'organic',
      whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
      dispute_procedure: 'Resolve in writing within 10 business days.' };
    const ag = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creator.me, terms });
    ok(!ag.error, 'brand: proposes terms', ag.error);
    const href = '#/deal-room/live/' + briefId + '/' + creator.me;
    const open = async s => {
      await s.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, href);
      await s.p.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 });
      await s.p.waitForSelector('[data-disputes-live] [data-dp-ready]', { timeout: 30000 });
    };
    const early = await rpc(creator, 'open_deal_dispute', { target_brief: briefId, target_creator: creator.me, d_kind: 'payment', d_title: 'Too early', d_body: 'Before the deal was signed.' });
    ok(/once both sides have signed/.test(early.error || ''), 'server: no dispute before signing', early.error);
    const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
    await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(!done.error, 'both sign', done.error);

    // creator records a dispute in the Deal Room
    await open(creator);
    ok(/No disputes on this deal/.test(await creator.p.textContent('[data-disputes-live]')), 'creator: empty state before any dispute');
    await creator.p.click('[data-disputes-live] .dp-new summary');
    await creator.p.selectOption('[data-dp-add] select[name="kind"]', 'payment');
    await creator.p.fill('[data-dp-add] input[name="title"]', 'Payment not received');
    await creator.p.fill('[data-dp-add] textarea[name="body"]', 'The first payment is ten days past its due date.');
    await creator.p.click('[data-dp-add] button[type="submit"]');
    await creator.p.waitForSelector('[data-dp-list] [data-dp-id]', { timeout: 20000 });
    const ctext = await creator.p.textContent('[data-dp-list]');
    ok(/Payment not received/.test(ctext) && /raised by you/.test(ctext) && /Open/.test(ctext), 'creator: the dispute is listed as raised by you');
    ok(!!(await creator.p.$('[data-dp-id] form[data-dp-close]')), 'creator: the person who raised it sees Settle or withdraw');
    ok(!!(await creator.p.$('[data-dp-id] form[data-dp-escalate]')), 'creator: sees Escalate');

    // brand sees it, is notified, adds a note
    await open(brand);
    await brand.p.waitForSelector('[data-dp-list] [data-dp-id]', { timeout: 20000 });
    ok(/Payment not received/.test(await brand.p.textContent('[data-dp-list]')) && /raised by the creator/.test(await brand.p.textContent('[data-dp-list]')), 'brand: sees the dispute');
    ok(!(await brand.p.$('[data-dp-id] form[data-dp-close]')), "brand: no Settle or withdraw on the creator's dispute");
    const kinds = ((await rpc(brand, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId).map(n => n.kind);
    ok(kinds.includes('dispute.opened'), 'brand: notified of the dispute', JSON.stringify(kinds));
    await brand.p.fill('[data-dp-id] form[data-dp-note] input[name="body"]', 'Finance is checking this today.');
    await brand.p.click('[data-dp-id] form[data-dp-note] button[type="submit"]');
    await brand.p.waitForSelector('[data-dp-note]:has-text("Finance is checking")', { timeout: 20000 });
    ok(true, 'brand: adds a note');
    const rows = (await rpc(brand, 'list_deal_disputes', { target_brief: briefId, target_creator: creator.me })).data || [];
    const d1 = rows[0];
    const bad = await rpc(brand, 'close_deal_dispute', { target_dispute: d1.id, close_as: 'resolved', outcome_note: 'Brand closes it' });
    ok(/Only the person who raised/.test(bad.error || ''), "server: the brand cannot settle the creator's dispute", bad.error);

    // creator sees the note; third account is locked out
    await creator.p.reload(); await creator.p.waitForSelector('[data-dp-list] [data-dp-id]', { timeout: 30000 });
    ok(/Finance is checking/.test(await creator.p.textContent('[data-dp-list]')), 'creator: sees the brand note');
    const tl = await rpc(third, 'list_deal_disputes', { target_brief: briefId, target_creator: creator.me });
    ok(/not found/i.test(tl.error || ''), 'third: cannot list disputes', tl.error);
    const tn = await rpc(third, 'add_deal_dispute_note', { target_dispute: d1.id, n_body: 'hello' });
    ok(/not found/i.test(tn.error || ''), 'third: cannot add a note', tn.error);
    const tq = await third.p.evaluate(async () => (await window.CH_AUTH.client.from('deal_disputes').select('id')).data.length);
    ok(tq === 0, 'third: reads no rows from the table', tq);
    const tadmin = await rpc(third, 'admin_dispute_queue', { queue_status: 'escalated' });
    ok(/Only platform administrators/.test(tadmin.error || ''), 'third: cannot read the platform queue', tadmin.error);

    // brand escalates; the platform queue shows it; staff resolve it
    await open(brand);
    await brand.p.waitForSelector('[data-dp-list] [data-dp-id]', { timeout: 20000 });
    await brand.p.click('[data-dp-id] details.dp-esc summary:has-text("Escalate")');
    await brand.p.fill('[data-dp-escalate] input[name="why"]', 'We disagree about the amount owed.');
    await brand.p.click('[data-dp-escalate] button[type="submit"]');
    await brand.p.waitForSelector('[data-dp-id][data-dp-state="escalated"]', { timeout: 20000 });
    ok(/With platform review/.test(await brand.p.textContent('[data-dp-list]')), 'brand: the dispute shows as with platform review');
    ok(!(await brand.p.$('[data-dp-id] form[data-dp-escalate]')), 'brand: cannot escalate twice');
    await admin.p.goto(BASE + '/admin.html');
    await admin.p.waitForSelector('[data-live-ready]', { timeout: 30000 });
    await admin.p.waitForSelector('#live-disputes[data-disputes-ready]', { timeout: 20000 });
    await admin.p.waitForSelector('[data-dispute]:has-text("Payment not received")', { timeout: 20000 });
    ok(true, 'admin: the escalated dispute is in the platform queue');
    await admin.p.click('[data-dispute]:has-text("Payment not received") [data-dispute-open]');
    await admin.p.waitForSelector('[data-dispute]:has-text("Payment not received") form[data-dispute-resolve]', { timeout: 20000 });
    const rec = await admin.p.textContent('[data-dispute]:has-text("Payment not received") [data-dispute-detail]');
    ok(/ten days past/.test(rec) && /Finance is checking/.test(rec) && /Escalated for platform review/.test(rec), 'admin: reads the dispute record with notes');
    await shot(admin.p, 'disputes-admin');
    await admin.p.fill('[data-dispute]:has-text("Payment not received") form[data-dispute-resolve] input[name="outcome"]', 'Brand pays the agreed amount within five days.');
    await admin.p.click('[data-dispute]:has-text("Payment not received") form[data-dispute-resolve] button[type="submit"]');
    await admin.p.waitForFunction(() => !document.querySelector('[data-dispute]:has(strong)') || ![...document.querySelectorAll('[data-dispute] strong')].some(s => /Payment not received/.test(s.textContent)), null, { timeout: 20000 });
    ok(true, 'admin: resolves it and it leaves the waiting list');
    for (const s of [brand, creator]) {
      await open(s);
      await s.p.waitForSelector('[data-dp-id][data-dp-state="resolved"]', { timeout: 20000 });
      ok(/Brand pays the agreed amount/.test(await s.p.textContent('[data-dp-outcome]')) && /platform review/.test(await s.p.textContent('[data-dp-outcome]')), 'both sides see the platform outcome');
    }
    const ck = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId).map(n => n.kind);
    ok(ck.includes('dispute.escalated') && ck.includes('dispute.resolved'), 'creator: notified of the escalation and the outcome', JSON.stringify(ck));
    await shot(creator.p, 'disputes-creator');

    // the creator settles a second one herself and withdraws a third
    const mk = (t) => rpc(creator, 'open_deal_dispute', { target_brief: briefId, target_creator: creator.me, d_kind: 'delivery', d_title: t, d_body: 'Details for ' + t + ' go here.' });
    await mk('Second issue'); await mk('Third issue');
    await open(creator);
    await creator.p.waitForSelector('[data-dp-id]:has-text("Second issue")', { timeout: 20000 });
    await creator.p.click('[data-dp-id]:has-text("Second issue") details.dp-esc summary:has-text("Settle")');
    await creator.p.fill('[data-dp-id]:has-text("Second issue") form[data-dp-close] input[name="outcome"]', 'Sorted out by message.');
    await creator.p.click('[data-dp-id]:has-text("Second issue") form[data-dp-close] button[data-dp-as="resolved"]');
    await creator.p.waitForSelector('[data-dp-id]:has-text("Second issue")[data-dp-state="resolved"]', { timeout: 20000 });
    ok(/Sorted out by message/.test(await creator.p.textContent('[data-dp-id]:has-text("Second issue") [data-dp-outcome]')), 'creator: settles her own dispute with an outcome');
    creator.p.once('dialog', d => d.accept());
    await creator.p.click('[data-dp-id]:has-text("Third issue") details.dp-esc summary:has-text("Settle")');
    await creator.p.click('[data-dp-id]:has-text("Third issue") form[data-dp-close] button[data-dp-as="withdrawn"]');
    await creator.p.waitForSelector('[data-dp-id]:has-text("Third issue")[data-dp-state="withdrawn"]', { timeout: 20000 });
    ok(true, 'creator: withdraws a dispute');

    // signed terms untouched; closed deal still takes a dispute; phone fit
    const after = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash, production_deadline').eq('id', id).single()).data, ag.data);
    ok(after.terms_hash === hash && after.production_deadline === day(20), 'signed terms and deadline are unchanged', JSON.stringify(after));
    const cl = await rpc(brand, 'request_deal_closure', { target_brief: briefId, target_creator: creator.me, closure_kind: 'cancelled', reason: 'Campaign was cancelled', still_owed_minor: 0 });
    if (!cl.error) await rpc(creator, 'answer_deal_closure', { target_closure: cl.data, accept: true, note: '' });
    const late = await mk('After the deal closed');
    ok(!late.error, 'a dispute can still be recorded on a closed deal', (cl.error || '') + (late.error || ''));
    if (late.data) await rpc(creator, 'close_deal_dispute', { target_dispute: late.data, close_as: 'withdrawn', outcome_note: null });
    await brand.p.setViewportSize({ width: 390, height: 844 });
    await open(brand);
    const over = await brand.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: disputes fit without sideways scroll', over);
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
