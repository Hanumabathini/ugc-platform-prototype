/* Brief compensation, soft hints and the admin brief flag (competitor-study item 2) end to end
 * against the REAL Supabase project. No hard gating: everything publishes at once.
 * - Brand: the brief form has Compensation (paid / product only / unpaid). A paid budget under the
 *   admin threshold per video shows "Briefs at this budget get fewer applicants" and still
 *   publishes; product-only and unpaid briefs publish with a label note; the budget field is off
 *   for them. Missing company website → a prompt with a Save form (owner/admin); saving hides it.
 * - Creator: the product-only and unpaid briefs carry "Product only" / "Free / unpaid" pills and
 *   say "No cash fee"; the low-budget paid brief shows its amount.
 * - Admin console → Briefs: search, flag with a reason (brief stays open for creators), clear;
 *   change the hint threshold (brand sees it), then restore it.
 * - Refusals: third account cannot read brief_hints for the brand, set its website, list or flag
 *   briefs; brand cannot flag. Phone: the brief form fits 390 px.
 * - Cleanup: test briefs closed, brand website and threshold restored.
 * LIVE_CREDS=... node tests/live-brief-hints.e2e.js [shots-dir]   (BASE_URL optional) */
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
  ok(C.brand && C.creator && C.third && C.admin, 'brand, creator, admin and third test accounts present');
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
  const tag = 'BH' + Date.now().toString(36);
  const made = [];
  let brand, creator, admin, third, phone, orgId = null, origSite, origFloor = null;
  try {
    [brand, creator, third, admin] = await Promise.all([session('brand'), session('creator'), session('third'), session('admin')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    const h0 = (await rpc(brand, 'brief_hints', { target_org: orgId })).data[0];
    origSite = h0.website; origFloor = Number(h0.low_budget_per_deliverable_minor);
    ok(origFloor >= 0, 'brand: brief_hints returns the threshold (' + origFloor + ')');
    if (origSite) await rpc(brand, 'set_org_website', { target_org: orgId, new_website: null });

    // ---- brand: form, hints, website prompt
    await desk(brand);
    const bf = 'form[data-live-form="brief"] ';
    await brand.p.waitForSelector(bf + '[name="compensation"]', { timeout: 20000 });
    await brand.p.waitForSelector('form[data-live-form="brief"][data-hints-ready]', { timeout: 20000 });
    ok(/Post a brief/.test(await brand.p.textContent('#lvPost')), 'brand: heading is "Post a brief"');
    const hint = brand.p.locator(bf + '[data-brief-hint]');
    await brand.p.fill(bf + 'input[name="count"]', '3');
    await brand.p.fill(bf + 'input[name="budget"]', String((origFloor / 100) * 3 - 30));
    ok(await hint.isVisible() && /Briefs at this budget get fewer applicants/.test(await hint.innerText()), 'brand: low-budget hint under the threshold per video');
    ok(/still publish/.test(await hint.innerText()), 'brand: hint says it never blocks');
    await brand.p.fill(bf + 'input[name="budget"]', String((origFloor / 100) * 3 + 30));
    ok(!(await hint.isVisible()), 'brand: no hint above the threshold');
    await brand.p.selectOption(bf + 'select[name="compensation"]', 'product');
    ok(await brand.p.locator(bf + 'input[name="budget"]').isDisabled(), 'brand: budget off for product only');
    ok(/labelled Product only/.test(await hint.innerText()), 'brand: product-only label note');
    const wp = brand.p.locator('[data-website-prompt]');
    ok(await wp.isVisible() && /Add your company website/.test(await wp.innerText()), 'brand: website prompt when missing');
    ok(await wp.locator('form[data-live-form="website"]').count() === 1, 'brand (owner): can save the website here');
    await shot(brand.p, 'bh-01-brand-form');

    // publish product-only via the form
    await brand.p.fill(bf + 'input[name="title"]', tag + ' Product serum demo');
    await brand.p.fill(bf + 'input[name="product"]', 'Full-size barrier serum (test)');
    await brand.p.fill(bf + 'textarea[name="description"]', 'Fictional test brief for labels.');
    let e = await act(brand.p, () => brand.p.click(bf + 'button[type="submit"]'));
    ok(!e, 'brand: product-only brief published at once', e);
    // low-budget paid brief also publishes
    await brand.p.waitForSelector(bf + '[name="compensation"]');
    await brand.p.fill(bf + 'input[name="title"]', tag + ' Tiny budget reel');
    await brand.p.fill(bf + 'input[name="budget"]', '5');
    await brand.p.fill(bf + 'input[name="count"]', '1');
    e = await act(brand.p, () => brand.p.click(bf + 'button[type="submit"]'));
    ok(!e, 'brand: $5 paid brief published (hint only)', e);
    // unpaid via the RPC
    const unp = await rpc(brand, 'create_brief', { target_org: orgId, terms: { title: tag + ' Unpaid collab', compensation: 'unpaid', currency: 'USD', deadline: new Date(Date.now() + 864e6).toISOString().slice(0, 10), deadline_time_zone: 'UTC', usage: 'organic' } });
    ok(!unp.error, 'brand: unpaid brief created', unp.error);
    if (unp.data) { made.push(unp.data); await rpc(brand, 'set_brief_status', { target_brief: unp.data, next_status: 'open' }); }
    const mine = ((await rpc(creator, 'search_open_briefs', { search_text: tag })).data || []);
    mine.forEach(b => { if (!made.includes(b.brief_id)) made.push(b.brief_id); });
    ok(mine.length === 3, 'all three briefs open right away', mine.length);
    await desk(brand);
    const bl = brand.p.locator('[data-live-briefs] > li').filter({ hasText: tag + ' Product serum demo' }).first();
    ok(await bl.locator('[data-comp="product"]').count() === 1, 'brand: own list labels the product-only brief');

    // website save
    await brand.p.fill('form[data-live-form="website"] input[name="website"]', 'brand-test.example');
    e = await act(brand.p, () => brand.p.click('form[data-live-form="website"] button[type="submit"]'));
    ok(!e, 'brand: website saved', e);
    await brand.p.waitForSelector('form[data-live-form="brief"][data-hints-ready]', { timeout: 20000 });
    ok(!(await brand.p.locator('[data-website-prompt]').isVisible()), 'brand: prompt gone once the website is set');
    ok(((await rpc(brand, 'brief_hints', { target_org: orgId })).data[0] || {}).website === 'https://brand-test.example', 'website normalised to https');

    // ---- creator labels
    await desk(creator);
    await creator.p.fill('form[data-live-form="opp-filter"] input[name="q"]', tag);
    await act(creator.p, () => creator.p.click('form[data-live-form="opp-filter"] button[type="submit"]'));
    const cl = t => creator.p.locator('[data-live-open] > li').filter({ hasText: t }).first();
    ok(await cl(tag + ' Product serum demo').locator('[data-comp="product"]').count() === 1, 'creator: "Product only" pill');
    ok(/No cash fee, product: Full-size barrier serum/.test(await cl(tag + ' Product serum demo').innerText()), 'creator: says no cash fee and the product');
    ok((await cl(tag + ' Unpaid collab').getAttribute('data-free-brief')) === 'unpaid' && /Free \/ unpaid/.test(await cl(tag + ' Unpaid collab').innerText()), 'creator: "Free / unpaid" label');
    ok(/\$5\.00/.test(await cl(tag + ' Tiny budget reel').innerText()) && await cl(tag + ' Tiny budget reel').locator('[data-comp]').count() === 0, 'creator: paid brief shows its amount, no free label');
    await shot(creator.p, 'bh-02-creator-labels');

    // ---- refusals
    const deny = r => !!r.error && /42501|Not a member|Only owners|platform administrators|permission/i.test(r.error);
    ok(deny(await rpc(third, 'brief_hints', { target_org: orgId })), 'third: cannot read the brand hints');
    ok(deny(await rpc(third, 'set_org_website', { target_org: orgId, new_website: 'https://evil.example' })), 'third: cannot set the brand website');
    ok(deny(await rpc(third, 'admin_briefs', {})), 'third: cannot list briefs for moderation');
    ok(deny(await rpc(brand, 'admin_flag_brief', { target_brief: made[0], flag_reason: 'self flag test' })), 'brand: cannot flag');
    ok(deny(await rpc(creator, 'admin_set_low_budget_hint', { new_minor: 1, change_note: 'nope test' })), 'creator: cannot change the threshold');
    const direct = await third.p.evaluate(async () => { const r = await window.CH_AUTH.client.from('brief_flags').select('*'); return r.error ? r.error.message : 'rows:' + (r.data || []).length; });
    ok(/permission denied/.test(direct), 'brief_flags not readable directly', direct);

    // ---- admin console
    await admin.p.goto(BASE + '/admin.html');
    await admin.p.waitForSelector('#live-briefs[data-briefs-ready]', { timeout: 30000 });
    await admin.p.fill('#live-briefs-q', tag);
    await admin.p.click('#live-briefs-form button[type="submit"]');
    await admin.p.waitForSelector('#live-briefs[data-briefs-ready]', { timeout: 20000 });
    await admin.p.waitForFunction(t => [...document.querySelectorAll('#live-briefs-tbody tr[data-brief-row]')].length === 3, tag, { timeout: 20000 }).catch(() => {});
    ok(await admin.p.locator('#live-briefs-tbody tr[data-brief-row]').count() === 3, 'admin: three test briefs listed');
    const prow = admin.p.locator('#live-briefs-tbody tr').filter({ hasText: tag + ' Product serum demo' }).first();
    ok(/Product only: Full-size barrier serum/.test(await prow.innerText()) && /brand-test\.example/.test(await prow.innerText()), 'admin: pay type and website shown');
    await prow.locator('input[name="reason"]').fill('Test flag: product value unclear');
    await prow.locator('form[data-brief-flag] button').click();
    await admin.p.waitForFunction(() => /Brief flagged/.test(document.querySelector('#live-briefs-msg').textContent), null, { timeout: 20000 });
    await admin.p.waitForSelector('#live-briefs[data-briefs-ready]');
    ok(await admin.p.locator('#live-briefs-tbody tr').first().locator('[data-brief-flagged]').count() === 1, 'admin: flagged brief on top with its reason');
    await shot(admin.p, 'bh-03-admin-flag');
    ok(((await rpc(creator, 'search_open_briefs', { search_text: tag + ' Product' })).data || []).length === 1, 'flagged brief stays open for creators');
    await admin.p.locator('#live-briefs-tbody [data-brief-clear]').first().click();
    await admin.p.waitForFunction(() => /Flag cleared/.test(document.querySelector('#live-briefs-msg').textContent), null, { timeout: 20000 });
    ok(((await rpc(admin, 'admin_briefs', { only_flagged: true, search: tag })).data || []).length === 0, 'admin: flag cleared');

    // threshold
    ok(Number(await admin.p.inputValue('#live-briefs-floor')) === origFloor / 100, 'admin: current threshold shown');
    await admin.p.fill('#live-briefs-floor', String(origFloor / 100 + 50));
    await admin.p.fill('#live-briefs-floor-note', 'e2e test change ' + tag);
    await admin.p.click('#live-briefs-hint button[type="submit"]');
    await admin.p.waitForFunction(() => /Threshold saved/.test(document.querySelector('#live-briefs-msg').textContent), null, { timeout: 20000 });
    ok(Number(((await rpc(brand, 'brief_hints', { target_org: orgId })).data[0] || {}).low_budget_per_deliverable_minor) === origFloor + 5000, 'brand: sees the new threshold');
    const rs = await rpc(admin, 'admin_set_low_budget_hint', { new_minor: origFloor, change_note: 'e2e restore ' + tag });
    ok(!rs.error, 'admin: threshold restored', rs.error);

    // phone
    phone = await session('brand', { width: 390, height: 844 });
    await desk(phone);
    const over = await phone.p.evaluate(() => { const f = document.querySelector('form[data-live-form="brief"]'); return f ? f.scrollWidth - f.clientWidth : -1; });
    ok(over === 0 && await phone.p.evaluate(() => document.documentElement.scrollWidth <= 390), 'phone: brief form fits 390 px', over);
    await shot(phone.p, 'bh-04-phone');
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    if (brand) {
      for (const id of made) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
      if (orgId) await rpc(brand, 'set_org_website', { target_org: orgId, new_website: origSite || null }).catch(() => {});
    }
    if (admin && origFloor != null) {
      const cur = await rpc(admin, 'admin_brief_settings').catch(() => ({}));
      if (cur.data && cur.data[0] && Number(cur.data[0].low_budget_per_deliverable_minor) !== origFloor) await rpc(admin, 'admin_set_low_budget_hint', { new_minor: origFloor, change_note: 'e2e cleanup ' + tag }).catch(() => {});
    }
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
