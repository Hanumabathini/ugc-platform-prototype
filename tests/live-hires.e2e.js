/* Founding Cohort free hires enforced by the server (HC-16.03 / HC-16.04), end to end,
 * against the REAL Supabase project:
 *   brand    Plans page shows the server's hire count; cannot read or edit the hire ledger
 *            or its own allowance
 *   admin    temporarily sets the brand organization's free hires to exactly what it has
 *            used, so the next new hire is refused by the database whichever side accepts
 *            last; then restores the test allowance and the waiting hire completes and is
 *            counted once
 *   creator  sees no business allowance
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-hires.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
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
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), admin };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.admin, 'brand, creator and admin test accounts present');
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

  let brand, creator, admin, org, lowered = false;
  try {
    [brand, creator, admin] = await Promise.all([session('brand'), session('creator'), session('admin')]);
    const mine = await rpc(brand, 'my_hire_allowances');
    ok(!mine.error && Array.isArray(mine.data) && mine.data.length >= 1, 'brand: server allowance readable', mine.error);
    org = mine.data[0];
    await brand.p.evaluate(() => { location.hash = '#/plans'; });
    await brand.p.waitForSelector('[data-hire-source="server"]', { timeout: 20000 });
    const shown = await brand.p.innerText('[data-hire-source="server"]');
    ok(shown === `${org.hires_used} of ${org.free_hires}`, 'brand: Plans page shows the server count', shown);
    if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'plans-server-count.png'), fullPage: true });
    const ledger = await brand.p.evaluate(async () => { const r = await window.CH_AUTH.client.from('org_hires').select('*'); return r.error ? r.error.message : 'ROWS ' + r.data.length; });
    ok(/permission denied/i.test(ledger), 'brand: hire ledger not readable', ledger);
    const self = await rpc(brand, 'admin_set_hire_allowance', { target_org: org.org_id, new_free_hires: 99999, allowance_note: 'self-service' });
    ok(/Only platform administrators/.test(self.error || ''), 'brand: cannot raise its own allowance', self.error);
    const cr = await rpc(creator, 'my_hire_allowances');
    ok(!cr.error && cr.data.length === 0, 'creator: no business allowance');

    // a new deal up to the last acceptance
    const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title: 'Automated hire-cap check', description: 'Test deal for the free-hire limit.',
      budget_minor: 10000, currency: 'usd', deadline: '2027-06-01', deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
    ok(!brief.error, 'brand: creates a deal', brief.error);
    ok(!(await rpc(brand, 'set_brief_status', { target_brief: brief.data, next_status: 'open' })).error, 'brand: opens it');
    const inv = await rpc(brand, 'invite_creator', { target_brief: brief.data, target_creator: creator.me });
    ok(!inv.error, 'brand: invites the creator', inv.error);
    ok(!(await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true })).error, 'creator: accepts the invitation');
    const ag = await rpc(brand, 'propose_agreement', { target_brief: brief.data, target_creator: creator.me, terms: { amount_minor: 10000, currency: 'USD', deposit_minor: 0,
      payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: '2027-06-01', revision_allowance: 1, extra_revision_fee_minor: 0, usage: 'organic',
      whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
      dispute_procedure: 'Resolve in writing within 10 business days.' } });
    ok(!ag.error, 'brand: proposes an agreement', ag.error);
    const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
    const b1 = await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(b1.data === 'partially_accepted', 'brand: accepts first', b1.error || b1.data);

    // allowance = used -> the creator's completing acceptance is refused by the server
    const low = await rpc(admin, 'admin_set_hire_allowance', { target_org: org.org_id, new_free_hires: org.hires_used, allowance_note: 'Automated hire-cap check (temporary)' });
    ok(!low.error, 'admin: sets free hires to the number used', low.error);
    lowered = true;
    const refused = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(new RegExp(`used all ${org.hires_used} free Founding Cohort hires`).test(refused.error || ''), 'server: refuses the hire beyond the allowance', refused.error || refused.data);
    const still = await rpc(brand, 'my_hire_allowances');
    ok(still.data[0].hires_used === org.hires_used && still.data[0].remaining === 0, 'count unchanged, none remaining');

    // restore the test allowance -> the same acceptance now completes and counts once
    ok(!(await rpc(admin, 'admin_set_hire_allowance', { target_org: org.org_id, new_free_hires: TEST_ALLOWANCE, allowance_note: 'Automated test organization: e2e runs create hires on every run' })).error, 'admin: restores the test allowance');
    lowered = false;
    const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(done.data === 'executed', 'creator: hire completes once allowed', done.error || done.data);
    const after = await rpc(brand, 'my_hire_allowances');
    ok(after.data[0].hires_used === org.hires_used + 1, 'hire counted exactly once', after.data[0].hires_used);
    const again = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    const after2 = await rpc(brand, 'my_hire_allowances');
    ok(after2.data[0].hires_used === org.hires_used + 1, 'repeat acceptance does not count again', JSON.stringify(again));
    const log = await rpc(admin, 'admin_audit_log', { page_offset: 0, page_size: 10, action_prefix: 'admin.hire' });
    ok(!log.error && log.data.length >= 2, 'audit: allowance changes recorded');
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    if (lowered && admin && org) await rpc(admin, 'admin_set_hire_allowance', { target_org: org.org_id, new_free_hires: TEST_ALLOWANCE, allowance_note: 'Automated test organization: e2e runs create hires on every run' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
