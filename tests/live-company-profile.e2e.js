/* Company profile and setup checklist (HC-05.02 / HC-05.01) end to end against the REAL Supabase project.
 *   - a third account and a creator cannot read or change the brand's profile (server)
 *   - the brand owner saves a profile from the desk card; the server holds it; bad values are refused
 *   - org_onboarding reports four steps
 *   - a creator opens "About this brand" on the open brief and sees the saved text; once the brief is closed the server refuses it
 * Cleanup: the original profile is restored and the brief is closed.
 * LIVE_CREDS=... node tests/live-company-profile.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const tag = 'CP' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error); return r.data; };
  let brand, creator, third, orgId, orig, briefId;
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    orig = must(await rpc(brand, 'my_company_profile', { target_org: orgId }), 'read original');
    ok(orig.can_edit === true, 'brand: the test account can edit the profile');

    let r = await rpc(third, 'my_company_profile', { target_org: orgId });
    ok(/Workspace not found/.test(r.error || ''), 'third account: cannot read', r.error);
    r = await rpc(third, 'set_org_profile', { target_org: orgId, new_about: 'x', new_industry: null, new_country: null, new_size: null });
    ok(/Workspace not found/.test(r.error || ''), 'third account: cannot change', r.error);
    r = await rpc(creator, 'set_org_profile', { target_org: orgId, new_about: 'x', new_industry: null, new_country: null, new_size: null });
    ok(/Workspace not found/.test(r.error || ''), 'creator: cannot change', r.error);
    r = await rpc(creator, 'org_onboarding', { target_org: orgId });
    ok(/Workspace not found/.test(r.error || ''), 'creator: cannot read the checklist', r.error);
    r = await rpc(brand, 'set_org_profile', { target_org: orgId, new_about: 'x', new_industry: 'pets', new_country: null, new_size: null });
    ok(/industry/.test(r.error || ''), 'server: an unknown industry is refused', r.error);
    r = await rpc(brand, 'set_org_profile', { target_org: orgId, new_about: 'x', new_industry: null, new_country: 'USA', new_size: null });
    ok(/two-letter/.test(r.error || ''), 'server: a three-letter country is refused', r.error);

    // the brand saves from the desk card
    await desk(brand);
    await brand.p.waitForSelector('[data-company-card][data-company-state="open"], [data-company-card][data-company-state="complete"]', { timeout: 45000 });
    const about = tag + ' We make things for creators.';
    await brand.p.fill('[data-company-form] textarea[name=about]', about);
    await brand.p.selectOption('[data-company-form] select[name=industry]', 'tech');
    await brand.p.fill('[data-company-form] input[name=country]', 'de');
    await brand.p.selectOption('[data-company-form] select[name=size]', '11-50');
    await brand.p.click('[data-company-form] button[type=submit]');
    await brand.p.waitForFunction(() => /Saved/.test((document.querySelector('[data-company-msg]') || {}).textContent || ''), null, { timeout: 45000 });
    await shot(brand.p, 'company-card');
    const mine = must(await rpc(brand, 'my_company_profile', { target_org: orgId }), 'read after save');
    ok(mine.about === about && mine.industry === 'tech' && mine.country === 'DE' && mine.size_band === '11-50', 'server: the saved profile (country upper-cased)', JSON.stringify(mine));
    const ob = must(await rpc(brand, 'org_onboarding', { target_org: orgId }), 'onboarding');
    ok(ob.total === 4 && ob.steps[0].key === 'profile' && ob.steps[0].done === true, 'server: the profile step is done', JSON.stringify(ob));

    // a creator reads it through an open brief
    briefId = must(await rpc(brand, 'create_brief', { target_org: orgId, terms: { title: tag + ' profile', description: 'profile test', budget_minor: 40000, currency: 'USD', deadline: day(20), deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 1, revision_allowance: 1 } }), 'create brief');
    r = await rpc(creator, 'company_profile_for_brief', { target_brief: briefId });
    ok(/Brief not found/.test(r.error || ''), 'server: a draft brief hides the profile from creators', r.error);
    must(await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' }), 'open');
    await desk(creator);
    const det = creator.p.locator('details[data-company-b="' + briefId + '"]');
    await det.waitFor({ timeout: 30000 });
    await det.locator('summary').click();
    await creator.p.waitForSelector('details[data-company-b="' + briefId + '"][data-company-done="1"]', { timeout: 45000 });
    const txt = await det.innerText();
    ok(txt.includes(about) && /Tech/.test(txt) && /Germany/.test(txt) && /11 to 50 people/.test(txt), 'creator: About this brand shows the saved profile', txt);
    await shot(creator.p, 'about-this-brand');
    must(await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'closed' }), 'close');
    r = await rpc(creator, 'company_profile_for_brief', { target_brief: briefId });
    ok(/Brief not found/.test(r.error || ''), 'server: a closed brief hides the profile again', r.error);
    const direct = await creator.p.evaluate(async () => { const x = await window.CH_AUTH.client.from('org_profiles').select('org_id'); return { n: (x.data || []).length }; });
    ok(direct.n === 0, 'creator: cannot read org_profiles directly', JSON.stringify(direct));
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    if (brand && orig) await rpc(brand, 'set_org_profile', { target_org: orgId, new_about: orig.about || '', new_industry: orig.industry || null, new_country: orig.country || null, new_size: orig.size_band || null }).catch(() => {});
    if (brand && briefId) await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'closed' }).catch(() => {});
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
