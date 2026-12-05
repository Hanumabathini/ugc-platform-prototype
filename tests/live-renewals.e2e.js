/* Usage-rights renewals (HC-12.06) end to end against the REAL Supabase project. The brand and
 * creator sign a deal with 30 days of paid usage, and the brand approves the delivery. Then:
 * - Before approval the deal page says renewals open after approval.
 * - In the Deal Room the brand asks for 45 more days with a USD 120 fee; the creator sees the
 *   request with the fee and accepts; both see the new end date (75 days) and "45 renewed days";
 *   my_usage_rights and the Notifications usage table agree.
 * - The creator offers 10 more days and the brand declines; the end date stands and the history
 *   lists both.
 * - The third account cannot see or answer a request; the requester cannot answer their own.
 * - The section shows its illustration and icon and fits a phone.
 * The test brief is closed afterwards.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-renewals.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const title = 'E2E renewal check ' + new Date().toISOString().slice(0, 16);
    const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for usage renewals.',
      budget_minor: 10000, currency: 'usd', deadline: day(10), deadline_time_zone: 'America/Chicago', usage: 'organic_and_paid', paid_usage_days: 30, deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
    briefId = brief.data;
    ok(!brief.error, 'brand: paid-usage brief created', brief.error);
    await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
    const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
    await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
    const ag = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creator.me, terms: { amount_minor: 10000, currency: 'USD',
      payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(10), revision_allowance: 1, usage: 'organic_and_paid', paid_usage_days: 30,
      whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
      dispute_procedure: 'Resolve in writing within 10 business days.' } });
    ok(!ag.error, 'brand: proposes terms with 30 days of paid usage', ag.error);
    const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
    await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(!done.error, 'both sign', done.error);

    const href = '#/deal-room/live/' + briefId + '/' + creator.me;
    const open = async s => {
      await s.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, href);
      await s.p.waitForSelector('[data-live-ready="deal"] [data-usage-live]', { timeout: 30000 });
    };
    const fmt = iso => creator.p.evaluate(d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }), iso);

    // before approval: no renewals yet
    await open(brand);
    ok(!!(await brand.p.$('[data-usage-live] [data-usage-wait]')) && !(await brand.p.$('form[data-live-form="ren-request"]')), 'brand: before approval, renewals open after approval (no form)');
    const early = await rpc(brand, 'request_usage_renewal', { target_brief: briefId, target_creator: creator.me, extra_days: 10, fee_minor: 0, note: '' });
    ok(/starts when the delivery is approved/.test(early.error || ''), 'server: renewal refused before approval', early.error);

    // deliver and approve: the clock starts
    const sub = await rpc(creator, 'submit_delivery', { target_agreement: ag.data, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/renew', assets: [] });
    ok(!sub.error, 'creator: submits round one', sub.error);
    const rv = await rpc(brand, 'review_delivery', { target_submission: sub.data, approve: true, review_feedback: '' });
    ok(!rv.error, 'brand: approves the delivery', rv.error);
    const u0 = (await rpc(brand, 'deal_usage', { target_brief: briefId, target_creator: creator.me })).data || {};
    const end0 = u0.ends_on;
    // a 30-day licence is 'expiring' from the start (30 days or fewer left)
    ok(u0.state === 'expiring' && u0.days_left >= 29 && u0.days_left <= 30 && u0.can_answer === true, 'server: 30-day paid usage running (ending soon), brand can act', JSON.stringify([u0.state, u0.days_left, u0.can_answer]));

    // brand asks for 45 days with a fee
    await open(brand);
    const art = await brand.p.$eval('[data-usage-live] img', i => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt'), w: i.getAttribute('width'), h: i.getAttribute('height'), lazy: i.getAttribute('loading') }));
    ok(/usage-renewal\.svg$/.test(art.src) && art.alt === '' && art.w && art.h && art.lazy === 'lazy', 'brand: section has its decorative illustration (sized, lazy)', JSON.stringify(art));
    ok(!!(await brand.p.$('[data-usage-live] h2 .ch-ico.i-calendar[aria-hidden="true"]')), 'brand: heading has the calendar icon');
    ok((await brand.p.textContent('[data-usage-end]')).includes(await fmt(end0)), 'brand: end date shown');
    await brand.p.fill('form[data-live-form="ren-request"] input[name="days"]', '45');
    await brand.p.fill('form[data-live-form="ren-request"] input[name="fee"]', '120');
    await brand.p.fill('form[data-live-form="ren-request"] input[name="note"]', 'Running the ad through the spring sale.');
    await brand.p.click('form[data-live-form="ren-request"] button[type="submit"]');
    await brand.p.waitForSelector('[data-renewal-pending] [data-live="ren-withdraw"]', { timeout: 20000 });
    ok(/You asked for 45 more days/.test(await brand.p.textContent('[data-renewal-pending]')), 'brand: request shown as waiting, with Withdraw');
    const req = ((await rpc(brand, 'deal_usage', { target_brief: briefId, target_creator: creator.me })).data.renewals || []).find(r => r.status === 'pending');
    const own = await rpc(brand, 'answer_usage_renewal', { target_renewal: req.id, accept: true, note: '' });
    ok(/other side decides/.test(own.error || ''), 'server: the requester cannot accept their own request', own.error);
    const th = await rpc(third, 'answer_usage_renewal', { target_renewal: req.id, accept: true, note: '' });
    ok(/not found/i.test(th.error || ''), 'third: cannot answer the request', th.error);
    const tu = await rpc(third, 'deal_usage', { target_brief: briefId, target_creator: creator.me });
    ok(/not found/i.test(tu.error || ''), 'third: sees no usage details', tu.error);
    const trows = await third.p.evaluate(async b => (await window.CH_AUTH.client.from('usage_renewals').select('id').eq('brief_id', b)).data, briefId);
    ok(Array.isArray(trows) && trows.length === 0, 'third: RLS hides the renewal rows', JSON.stringify(trows));

    // creator accepts
    await open(creator);
    const ctext = await creator.p.textContent('[data-renewal-pending]');
    ok(/The brand asked for 45 more days/.test(ctext) && /USD\s?120(\.00)?|\$120(\.00)?/.test(ctext) && /paid directly by the business/.test(ctext) && /spring sale/.test(ctext), 'creator: sees days, fee (paid directly) and note', ctext);
    creator.p.once('dialog', d => d.accept());
    await creator.p.click('[data-live="ren-accept"]');
    await creator.p.waitForFunction(() => !document.querySelector('[data-renewal-pending]') && document.querySelector('[data-usage-renewed]'), null, { timeout: 20000 });
    const u1 = (await rpc(creator, 'deal_usage', { target_brief: briefId, target_creator: creator.me })).data || {};
    const end1 = new Date(Date.parse(end0 + 'T00:00:00Z') + 45 * 864e5).toISOString().slice(0, 10);
    ok(u1.ends_on === end1 && u1.renewed_days === 45, 'server: end date moved by 45 days', JSON.stringify([end0, u1.ends_on, u1.renewed_days]));
    ok((await creator.p.textContent('[data-usage-end]')).includes(await fmt(end1)) && /45 renewed days/.test(await creator.p.textContent('[data-usage-renewed]')), 'creator: new end date and renewed days shown');
    const mr = ((await rpc(brand, 'my_usage_rights')).data || []).find(r => r.brief_id === briefId);
    ok(mr && mr.ends_on === end1, 'brand: my_usage_rights uses the renewed end', JSON.stringify(mr && mr.ends_on));
    const bk = ((await rpc(brand, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId).map(n => n.kind);
    ok(bk.includes('renewal.accepted'), 'brand: notified of the acceptance', JSON.stringify(bk));
    const ck = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId).map(n => n.kind);
    ok(ck.includes('renewal.requested'), 'creator: was notified of the request', JSON.stringify(ck));

    // creator offers 10 more days, brand declines
    await creator.p.fill('form[data-live-form="ren-request"] input[name="days"]', '10');
    await creator.p.click('form[data-live-form="ren-request"] button[type="submit"]');
    await creator.p.waitForSelector('[data-renewal-pending]', { timeout: 20000 });
    ok(/You offered 10 more days/.test(await creator.p.textContent('[data-renewal-pending]')) && /No fee/.test(await creator.p.textContent('[data-renewal-pending]')), 'creator: offer shown, no fee');
    await open(brand);
    brand.p.once('dialog', d => d.accept('Our campaign ends earlier.'));
    await brand.p.click('[data-live="ren-decline"]');
    await brand.p.waitForFunction(() => !document.querySelector('[data-renewal-pending]') && document.querySelector('[data-renewal-history]'), null, { timeout: 20000 });
    const hist = await brand.p.textContent('[data-renewal-history]');
    ok(/Declined/.test(hist) && /Accepted/.test(hist) && /campaign ends earlier/.test(hist), 'brand: history lists accepted and declined', hist);
    ok((await brand.p.textContent('[data-usage-end]')).includes(await fmt(end1)), 'brand: declined, the renewed end date stands');

    // Notifications page usage table shows the renewed licence
    await brand.p.evaluate(() => { location.hash = '#/notifications'; });
    await brand.p.waitForSelector('[data-nl-usage]', { timeout: 30000 });
    const row = await brand.p.evaluate(t => { const r = [...document.querySelectorAll('[data-nl-usage] tr')].find(x => x.textContent.includes(t)); return r ? r.textContent : ''; }, title);
    ok(/\+ 45 renewed/.test(row), 'notifications: usage table shows the renewed days', row);
    await open(brand);
    await shot(brand.p, 'renewals-brand');
    await brand.p.setViewportSize({ width: 390, height: 844 });
    const over = await brand.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: Usage rights section fits without sideways scroll', over);
    await shot(brand.p, 'renewals-brand-390');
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
