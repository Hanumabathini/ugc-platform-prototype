/* Company profile and setup checklist (js/company-profile-live.js, HC-05.02 / HC-05.01) against fixture answers on the stub project.
 *   brand owner: checklist with done and open steps, profile form, a bad country refused in the browser with nothing sent,
 *   a good save sent as typed and the card reloaded; the card collapses the checklist once all four steps are done
 *   brand viewer: reads the profile, no form
 *   creator: "About this brand" on an open brief, loaded when opened; website link is safe; an empty profile says so;
 *   a failed load shows the reason and can be retried
 * Rules against the real database: company-profiles.dbtest and tests/live-company-profile.e2e.js.
 * Run: python3 -m http.server 8765 & node tests/company-profile.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa', BRIEF = '00000000-0000-4000-8000-0000000000b1';

const openRow = { brief_id: BRIEF, version: 1, org_name: 'Fixture Brand', title: 'Spring serum', description: 'Show the serum.', budget_minor: 100000, currency: 'USD', deadline: '2027-02-01', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok', published_at: '2026-12-01T10:00:00Z', i_applied: false, i_am_staff: false, i_saved: false, total_count: 1, compensation: 'paid', product_details: null, applicant_cap: null, applicant_count: 0, accepting: true };
const FULL = { name: 'Fixture Brand', website: 'https://fixture.example', about: 'We make reusable bottles.\nShipped from Berlin.', industry: 'home', country: 'DE', size_band: '2-10', hires: 3 };
const steps = d => ['profile', 'website', 'brief', 'team'].map((k, i) => ({ key: k, done: i < d }));
const onboarding = d => ({ steps: steps(d), done: d, total: 4, complete: d === 4 });

async function open(b, role, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  const calls = []; let profile = Object.assign({}, o.profile || { about: '', industry: null, country: null, size_band: null }); let failFor = o.failFirst ? 1 : 0;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch (e) {}
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push({ fn, body });
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role, name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_company_profile') return j(Object.assign({ org_id: ORG, name: 'Fixture Brand', website: null, can_edit: role === 'owner' || role === 'admin' }, profile));
    if (fn === 'org_onboarding') return j(onboarding(o.done == null ? 1 : o.done));
    if (fn === 'set_org_profile') { profile = { about: body.new_about, industry: body.new_industry, country: body.new_country, size_band: body.new_size }; return j(null); }
    if (fn === 'company_profile_for_brief') { if (failFor-- > 0) return j({ message: 'Brief not found.' }, 400); return j(o.brief || FULL); }
    if (fn === 'search_open_briefs') return j([openRow]);
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn === 'my_deals') return j([]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role, org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/deal-room/live');
  await p.waitForSelector(role === 'creator' ? '[data-live-open]' : '[data-company-state]:not([data-company-state=loading])', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls };
}
const last = (s, fn) => (s.calls.filter(c => c.fn === fn).pop() || {}).body;
const F = '[data-company-form] ';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'owner', { done: 1 });
    ok(await s.p.locator('[data-company-card]').isVisible(), 'owner: the company profile card is on the desk');
    ok(/1 of 4 set up/.test(await s.p.locator('[data-company-progress]').innerText()), 'owner: progress is 1 of 4');
    ok(await s.p.locator('[data-company-steps] li[data-done="1"]').count() === 1 && await s.p.locator('[data-company-steps] li:not([data-done="1"])').count() === 3, 'owner: one step done, three open');
    ok(/Invite a teammate/.test(await s.p.locator('[data-step=team]').innerText()), 'owner: the team step is named');
    ok(await s.p.locator(F + 'select[name=industry] option').count() === 12, 'owner: industry list (11 + not set)');
    await s.p.fill(F + 'input[name=country]', 'U1'); await s.p.click(F + 'button[type=submit]'); await s.p.waitForTimeout(300);
    ok(!last(s, 'set_org_profile') && /two-letter/.test(await s.p.locator('[data-company-msg]').innerText()), 'owner: a country that is not two letters is refused, nothing sent');
    await s.p.fill(F + 'textarea[name=about]', 'We make reusable bottles.'); await s.p.selectOption(F + 'select[name=industry]', 'home');
    await s.p.fill(F + 'input[name=country]', 'de'); await s.p.selectOption(F + 'select[name=size]', '2-10');
    await s.p.click(F + 'button[type=submit]'); await s.p.waitForTimeout(600);
    const sent = last(s, 'set_org_profile');
    ok(sent && sent.target_org === ORG && sent.new_about === 'We make reusable bottles.' && sent.new_industry === 'home' && sent.new_country === 'de' && sent.new_size === '2-10', 'owner: save sends what was typed', JSON.stringify(sent));
    ok(/Saved/.test(await s.p.locator('[data-company-msg]').innerText()), 'owner: "Saved." after the reload');
    ok(await s.p.inputValue(F + 'input[name=country]') === 'de' && await s.p.inputValue(F + 'textarea[name=about]') === 'We make reusable bottles.', 'owner: the reloaded form shows the saved values');
    await s.p.fill(F + 'textarea[name=about]', ''); await s.p.selectOption(F + 'select[name=industry]', ''); await s.p.fill(F + 'input[name=country]', ''); await s.p.selectOption(F + 'select[name=size]', '');
    await s.p.click(F + 'button[type=submit]'); await s.p.waitForTimeout(500);
    const cleared = last(s, 'set_org_profile');
    ok(cleared && cleared.new_about === '' && cleared.new_industry === null && cleared.new_country === null && cleared.new_size === null, 'owner: empty fields send nulls (clears)', JSON.stringify(cleared));
    await s.ctx.close();

    s = await open(b, 'admin', { done: 4, profile: { about: 'Hello.', industry: 'tech', country: 'GB', size_band: 'solo' } });
    ok(await s.p.locator('[data-company-steps]').count() === 0, 'complete: the checklist is gone');
    ok(await s.p.locator('[data-company-card]').getAttribute('data-company-state') === 'complete', 'complete: card marked complete');
    ok(await s.p.locator(F).count() === 1, 'admin: can edit');
    await s.ctx.close();

    s = await open(b, 'viewer', { done: 2, profile: { about: 'Hello there.', industry: 'tech', country: 'GB', size_band: 'solo' } });
    ok(await s.p.locator(F).count() === 0, 'viewer: no form');
    ok(/Hello there\./.test(await s.p.locator('[data-company-card] [data-company-about]').innerText()) && /Ask an owner or admin/.test(await s.p.locator('[data-company-card]').innerText()), 'viewer: reads the profile and is told who can change it');
    await s.ctx.close();

    s = await open(b, 'creator', { brief: FULL });
    const det = s.p.locator('details[data-company-b="' + BRIEF + '"]');
    ok(await det.count() === 1, 'creator: "About this brand" is on the open brief');
    ok(!s.calls.some(c => c.fn === 'company_profile_for_brief'), 'creator: nothing is fetched until it is opened');
    await det.locator('summary').click(); await s.p.waitForSelector('[data-company-b][data-company-done="1"]', { timeout: 5000 }).catch(() => {});
    ok(last(s, 'company_profile_for_brief') && last(s, 'company_profile_for_brief').target_brief === BRIEF, 'creator: asked for the brief, not an organisation');
    const txt = await det.innerText();
    ok(/reusable bottles/.test(txt) && /Home/.test(txt) && /Germany/.test(txt) && /2 to 10 people/.test(txt) && /3 creators hired/.test(txt) && /does not verify/.test(txt), 'creator: about, industry, country, size, hires and the not-verified line', txt);
    const a = det.locator('[data-company-site]');
    ok(await a.getAttribute('href') === 'https://fixture.example' && /nofollow/.test(await a.getAttribute('rel')) && await a.getAttribute('target') === '_blank', 'creator: website link opens safely');
    await det.locator('summary').click(); await det.locator('summary').click(); await s.p.waitForTimeout(200);
    ok(s.calls.filter(c => c.fn === 'company_profile_for_brief').length === 1, 'creator: opening again does not fetch again');
    await s.ctx.close();

    s = await open(b, 'creator', { brief: { name: 'Fixture Brand', website: 'javascript:alert(1)', about: '<img src=x onerror=alert(1)>', industry: null, country: null, size_band: null, hires: 1 } });
    await s.p.locator('details[data-company-b] summary').click(); await s.p.waitForSelector('[data-company-b][data-company-done="1"]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-company-site]').count() === 0, 'creator: a javascript: website is not linked');
    ok(await s.p.locator('[data-company-b] img').count() === 0 && /<img/.test(await s.p.locator('[data-company-about]').innerText()), 'creator: about text is shown as text, not HTML');
    ok(/1 creator hired/.test(await s.p.locator('[data-company-hires]').innerText()), 'creator: singular hires');
    await s.ctx.close();

    s = await open(b, 'creator', { brief: { name: 'Fixture Brand', website: null, about: '', industry: null, country: null, size_band: null, hires: 0 } });
    await s.p.locator('details[data-company-b] summary').click(); await s.p.waitForSelector('[data-company-empty]', { timeout: 5000 }).catch(() => {});
    ok(/has not added a profile yet/.test(await s.p.locator('[data-company-empty]').innerText()), 'creator: empty profile says so');
    await s.ctx.close();

    s = await open(b, 'creator', { brief: FULL, failFirst: true });
    const d2 = s.p.locator('details[data-company-b]');
    await d2.locator('summary').click(); await s.p.waitForTimeout(500);
    ok(/not found/i.test(await d2.innerText()) && !(await d2.getAttribute('data-company-done')), 'creator: a failed load shows the reason');
    await d2.locator('summary').click(); await d2.locator('summary').click(); await s.p.waitForSelector('[data-company-b][data-company-done="1"]', { timeout: 5000 }).catch(() => {});
    ok(/reusable bottles/.test(await d2.innerText()), 'creator: opening again retries after a failure');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
