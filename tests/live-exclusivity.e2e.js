/* Category exclusivity conflicts (HC-12.07) end to end against the REAL Supabase project.
 * - The brand sends terms from the Deal Room with Product category = Beauty and 60 days of
 *   category exclusivity; the form refuses exclusivity days without a category (client) and the
 *   server refuses 900 days or days without a category.
 * - Both sign; the terms table shows the category and exclusivity; the Category exclusivity
 *   section shows the signed window, the Beauty category photo and the alert icon, and no conflict.
 * - A second Beauty deal from the SAME business is not a conflict (the rule needs two businesses).
 * - The third account cannot read deal_exclusivity for the deal.
 * - Conflict callout rendering for both sides uses a STUBBED deal_exclusivity response (labelled
 *   "fixture" below): the test accounts have only one business, so a real two-brand conflict is
 *   covered by exclusivity-conflicts.dbtest.cjs instead (detection, notifications, redaction).
 * - The section fits a phone. Test briefs are closed afterwards.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-exclusivity.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const t0 = Date.now();
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    console.log('sign-in', who, (Date.now() - t0) + ' ms');
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);

  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  let brand, creator, third; const briefs = [];
  const T = { amount_minor: 10000, currency: 'USD', payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(10), revision_allowance: 1,
    usage: 'organic', whitelisting: 'not_permitted', exclusivity: '', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
    dispute_procedure: 'Resolve in writing within 10 business days.' };
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
    ok(org && org.org_id, 'brand: organization found');
    const stamp = new Date().toISOString().slice(0, 16);
    async function invited(tag) {
      const title = 'E2E exclusivity ' + tag + ' ' + stamp;
      const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for exclusivity conflicts.',
        budget_minor: 10000, currency: 'usd', deadline: day(10), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
      briefs.push(brief.data);
      await rpc(brand, 'set_brief_status', { target_brief: brief.data, next_status: 'open' });
      const inv = await rpc(brand, 'invite_creator', { target_brief: brief.data, target_creator: creator.me });
      const r = await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
      ok(!brief.error && !r.error, 'deal ' + tag + ': brief created and invitation accepted', brief.error || r.error);
      return brief.data;
    }
    const open = async (s, id, sel) => {
      const h = '#/deal-room/live/' + id + '/' + creator.me;
      await s.p.evaluate(x => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = x; }, 50); }, h);
      await s.p.waitForSelector('[data-live-ready="deal"]' + (sel ? ' ' + sel : ''), { timeout: 30000 });
    };
    const settle = async p => {
      await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
      await p.waitForTimeout(300);
    };

    // ---- Deal A: Beauty, 60 days exclusive, sent from the Deal Room form
    const A = await invited('A');
    await open(brand, A, 'form[data-live-form="propose"]');
    const form = 'form[data-live-form="propose"]';
    ok(!!(await brand.p.$(form + ' select[name="category"]')) && !!(await brand.p.$(form + ' input[name="exclDays"]')), 'A brand: terms form has Product category and Category exclusivity');
    await brand.p.fill(form + ' input[name="exclDays"]', '60');
    await brand.p.click(form + ' button[type="submit"]');
    await settle(brand.p);
    const err1 = await brand.p.locator('[data-live-err]').first().innerText().catch(() => '');
    ok(/Pick the product category/.test(err1), 'A brand: exclusivity days without a category are refused in the form', err1);
    await brand.p.selectOption(form + ' select[name="category"]', 'beauty');
    await brand.p.click(form + ' button[type="submit"]');
    await brand.p.waitForSelector('[data-offer-until]', { timeout: 20000 });
    const row = ((await rpc(brand, 'my_deals')).data || []).find(d => d.brief_id === A);
    const agA = row && row.latest_agreement_id;
    const v = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('category, exclusivity_days, terms_hash').eq('id', id).single()).data, agA);
    ok(v && v.category === 'beauty' && v.exclusivity_days === 60, 'A server: version stores category beauty and 60 exclusivity days', JSON.stringify(v));
    const bad1 = await rpc(brand, 'propose_agreement', { target_brief: A, target_creator: creator.me, terms: Object.assign({}, T, { category: 'beauty', exclusivity_days: 900 }) });
    ok(/1 to 730 days/.test(bad1.error || ''), 'server: 900 exclusivity days refused', bad1.error);
    const bad2 = await rpc(brand, 'propose_agreement', { target_brief: A, target_creator: creator.me, terms: Object.assign({}, T, { exclusivity_days: 30 }) });
    ok(/product category/.test(bad2.error || ''), 'server: exclusivity days without a category refused', bad2.error);
    const bad3 = await rpc(brand, 'propose_agreement', { target_brief: A, target_creator: creator.me, terms: Object.assign({}, T, { category: 'cars' }) });
    ok(/category from the list/.test(bad3.error || ''), 'server: unknown category refused', bad3.error);
    const s1 = await rpc(brand, 'accept_agreement', { target_agreement: agA, quoted_hash: v.terms_hash });
    const s2 = await rpc(creator, 'accept_agreement', { target_agreement: agA, quoted_hash: v.terms_hash });
    ok(!s1.error && !s2.error, 'A: both sign the quoted hash (category is part of the signed terms)', s1.error || s2.error);

    await open(creator, A, '[data-exclusivity-live]');
    const tbl = await creator.p.evaluate(() => [...document.querySelectorAll('.ccx-table tr')].map(r => r.textContent).join(' | '));
    ok(/Product category\s*Beauty/.test(tbl) && /Category exclusivity\s*60 days from signing/.test(tbl), 'A creator: terms table shows category and exclusivity', tbl.slice(0, 300));
    const ex = await creator.p.textContent('[data-excl-terms]');
    ok(/\(signed\)/.test(ex) && /Beauty/.test(ex) && /exclusive for 60 days/.test(ex), 'A creator: section shows the signed 60-day Beauty window', ex);
    ok(!!(await creator.p.$('[data-excl-clear]')) && !(await creator.p.$('[data-excl-conflicts]')), 'A creator: no conflict');
    const img = await creator.p.evaluate(() => { const i = document.querySelector('[data-exclusivity-live] img.ch-sec-cover'); return i ? i.getAttribute('src') : ''; });
    ok(/cat-beauty-320\.svg$/.test(img), 'A creator: Beauty category photo in the section', img);
    const ico = await creator.p.evaluate(() => { const i = document.querySelector('#lvExcl .ch-ico.i-alert'); return i ? getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage : ''; });
    ok(/alert\.svg/.test(ico), 'A creator: heading has the alert icon', ico);
    const imgOk = await creator.p.evaluate(async () => { const i = document.querySelector('[data-exclusivity-live] img.ch-sec-cover'); i.loading = 'eager'; if (!i.complete) await new Promise(r => { i.onload = r; i.onerror = r; setTimeout(r, 8000); }); return i.naturalWidth > 0; });
    ok(imgOk, 'A creator: category photo loads');

    // ---- Deal B: Beauty from the SAME business: not a conflict
    const B = await invited('B');
    const agB = await rpc(brand, 'propose_agreement', { target_brief: B, target_creator: creator.me, terms: Object.assign({}, T, { category: 'beauty', exclusivity_days: 30 }) });
    ok(!agB.error, 'B brand: Beauty offer with exclusivity sent', agB.error);
    const eb = await rpc(creator, 'deal_exclusivity', { target_brief: B, target_creator: creator.me });
    ok(eb.data && eb.data.category === 'beauty' && eb.data.signed === false && (eb.data.conflicts || []).length === 0, 'B server: same business is not a conflict', JSON.stringify(eb.data));
    const eba = await rpc(brand, 'deal_exclusivity', { target_brief: A, target_creator: creator.me });
    ok(eba.data && eba.data.my_side === 'business' && eba.data.exclusivity_days === 60 && eba.data.until === day(60), 'A server: business reads the signed window', JSON.stringify(eba.data));
    const tx = await rpc(third, 'deal_exclusivity', { target_brief: A, target_creator: creator.me });
    ok(/not found/i.test(tx.error || '') && !tx.data, 'third: cannot read the deal\'s exclusivity', tx.error);
    const notes = await rpc(creator, 'my_notifications', { page_size: 100 }).catch(() => ({ data: [] }));
    const n = (notes.data || []).filter(x => x.kind === 'exclusivity.conflict' && (x.brief_id === A || x.brief_id === B)).length;
    ok(n === 0, 'creator: no conflict notification for one business\'s own deals', n);

    // ---- fixture: conflict callout rendering (stubbed deal_exclusivity response, see header)
    const stub = async (s, side) => {
      await s.p.route('**/rest/v1/rpc/deal_exclusivity', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({
        version: 1, agreement_id: agB.data, my_side: side, signed: false, category: 'beauty', exclusivity_days: 30, from: day(0), until: day(30),
        conflicts: [Object.assign({ category: 'beauty', this_exclusive: true, other_exclusive: true, other_from: day(-5), other_until: day(55) },
          side === 'creator' ? { other_brief: A, other_title: 'Glow serum launch', other_org: 'Other Brand Co' } : {})] }) }));
    };
    await stub(creator, 'creator');
    await open(creator, B, '[data-excl-conflicts]');
    const cc = await creator.p.textContent('[data-excl-conflicts]');
    const lt = await creator.p.evaluate(() => { const d = new Date(); return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); });
    const tt = await creator.p.textContent('[data-excl-terms]');
    ok(tt.includes('(' + lt + ' to ') && /if signed today/.test(tt), 'creator: an unsigned window starts on the local date', tt + ' / ' + lt);
    ok(/Possible conflict with 1 signed deal/.test(cc) && /Glow serum launch/.test(cc) && /Other Brand Co/.test(cc) && /both deals are exclusive/.test(cc), 'fixture creator: callout names their other deal and brand', cc);
    ok(!!(await creator.p.$('[data-excl-conflicts] a[href*="' + A + '"]')), 'fixture creator: links to the other deal');
    ok(!!(await creator.p.$('[data-excl-conflicts] .ch-ico.i-alert')), 'fixture creator: callout has the alert icon');
    await shot(creator.p, 'exclusivity-creator');
    await creator.p.setViewportSize({ width: 390, height: 844 });
    const over = await creator.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: Category exclusivity section fits without sideways scroll', over);
    await shot(creator.p, 'exclusivity-creator-390');
    await creator.p.unroute('**/rest/v1/rpc/deal_exclusivity');
    await stub(brand, 'business');
    await open(brand, B, '[data-excl-conflicts]');
    const bc = await brand.p.textContent('[data-excl-conflicts]');
    ok(/Another brand's signed Beauty deal/.test(bc) && !/Glow serum|Other Brand/.test(bc) && /you see only the category and dates/.test(bc), 'fixture business: callout shows category and dates only', bc);
    await shot(brand.p, 'exclusivity-brand');
    await brand.p.unroute('**/rest/v1/rpc/deal_exclusivity');
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    for (const id of briefs) if (id && brand) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
