/* Deadline and payment reminders (HC-13.03) on the shared database, end to end, against the REAL
 * Supabase project: the brand signs a deal with the creator whose production deadline is in 2 days
 * and whose deposit is due tomorrow (UTC). Opening notifications gives both sides a "due in 2 days"
 * delivery reminder and a "due in 1 day" payment reminder, once, linking to the deal page; the
 * unrelated third account gets none. The deposit is then confirmed (no more payment reminders).
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-reminders.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const mine = await rpc(brand, 'my_hire_allowances');
    const org = (mine.data || [])[0];
    ok(org && org.org_id, 'brand: organization found', mine.error);
    const title = 'E2E reminder check ' + new Date().toISOString().slice(0, 16);
    const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for deadline reminders.',
      budget_minor: 10000, currency: 'usd', deadline: day(2), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
    ok(!brief.error, 'brand: creates a deal due in 2 days', brief.error);
    briefId = brief.data;
    await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
    const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
    await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
    const ag = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creator.me, terms: { amount_minor: 10000, currency: 'USD', deposit_minor: 3000,
      deposit_due_date: day(1), payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(2), revision_allowance: 1, extra_revision_fee_minor: 0, usage: 'organic',
      whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
      dispute_procedure: 'Resolve in writing within 10 business days.' } });
    ok(!ag.error, 'brand: proposes deadline in 2 days, deposit due tomorrow', ag.error);
    const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
    await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(!done.error, 'both sign', done.error);

    const remind = async s => ((await rpc(s, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId && /^(deadline|payment_due)\./.test(n.kind));
    const c = await remind(creator);
    ok(c.some(n => n.kind === 'deadline.3' && n.title === 'Delivery due in 2 days: ' + title && n.category === 'deliveries'), 'creator: delivery due in 2 days', JSON.stringify(c.map(n => n.kind + ' ' + n.title)));
    ok(c.some(n => n.kind === 'payment_due.1' && /Deposit payment of USD 30\.00 from /.test(n.body) && n.category === 'payments'), 'creator: deposit due tomorrow', JSON.stringify(c.map(n => n.body)));
    const b = await remind(brand);
    ok(b.some(n => n.kind === 'deadline.3') && b.some(n => n.kind === 'payment_due.1' && /Pay the creator directly/.test(n.body)), 'brand: both reminders, pay directly', JSON.stringify(b.map(n => n.kind)));
    ok((await remind(creator)).length === c.length, 'creator: opening again does not repeat them');
    ok((await remind(third)).length === 0, 'third: no reminders for a deal it is not part of');

    // in the app: the reminder is listed and opens the deal page
    await creator.p.evaluate(() => { location.hash = '#/notifications'; });
    const item = creator.p.locator('li[data-nl-kind="deadline.3"]', { hasText: 'Delivery due in 2 days: ' + title }).first();
    await item.waitFor({ timeout: 20000 });
    const href = await item.locator('[data-nl-open]').getAttribute('href');
    ok(href === '#/deal-room/live/' + briefId + '/' + creator.me, 'creator: reminder listed and opens the deal page', href);
    await shot(creator.p, 'reminders-creator');

    // the deposit is paid and confirmed: payment reminders stop
    const obs = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('payment_obligations').select('id,kind').eq('agreement_id', id)).data, ag.data);
    const dep = (obs || []).find(o => o.kind === 'deposit');
    const rep = await rpc(brand, 'report_payment', { target_obligation: dep.id, paid_amount_minor: 3000, paid_date: day(0), paid_method: 'Bank transfer', paid_reference: 'E2E-R' });
    ok(!rep.error, 'brand: reports the deposit', rep.error);
    const conf = await rpc(creator, 'respond_to_payment_report', { target_report: rep.data, received: true, response_note: '' });
    ok(!conf.error, 'creator: confirms it', conf.error);
    const after = await remind(brand);
    ok(after.filter(n => /^payment_due\./.test(n.kind)).length === b.filter(n => /^payment_due\./.test(n.kind)).length, 'brand: no new payment reminder once the deposit is confirmed', JSON.stringify(after.map(n => n.kind)));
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
