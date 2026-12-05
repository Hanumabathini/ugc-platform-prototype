/* Packages on the rate card (js/rate-packages-live.js, research idea E2), fixture answers on the stub project.
 *   own profile: Packages section under the rate card; add a package with two lines, a discount and paid usage;
 *     save_rate_packages gets exactly that; the server's price is shown; an unpriced package says what is missing;
 *     a refusal shows the reason
 *   someone else's profile (business): packages with price and saving; Hire this package opens the deal with the
 *     creator when there is one open deal, or says to invite them first
 *   deal page offer form: "Start from a package" fills fee, currency, deliverables, revisions, usage and paid days;
 *     a package chosen with Hire this package is filled in on arrival
 *   switch off (packages or rate_card): nothing added, nothing read
 * Run: python3 -m http.server 8765 & node tests/rate-packages.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', C1 = '00000000-0000-4000-8000-0000000000c1';
const BR = '00000000-0000-4000-8000-0000000000b1', P1 = '00000000-0000-4000-8000-0000000000f1', P2 = '00000000-0000-4000-8000-0000000000f2';
const old = '2026-12-01T10:00:00Z';
const CARD = { items: [{ deliverable: 'ugc_video', label: '', price_minor: 20000, currency: 'USD', unit: 'per_item', note: '' },
  { deliverable: 'hook_variations', label: '', price_minor: 3000, currency: 'USD', unit: 'per_item', note: '' },
  { deliverable: 'usage_window', label: '', price_minor: 15000, currency: 'USD', unit: 'per_window', note: '' }], kit: null };
const PROFILE = (id, own) => ({ id, own, name: own ? 'Fixture Me' : 'Fixture Ana', headline: 'Skincare UGC', about: '', loc: '', listed: true, saved: true, niches: ['Skincare'],
  skills: [], formats: [], services: [], langs: [], rate: 200, turn: 5, usage: [], openTo: true, availability: { status: 'available' }, exp: [], partners: [], portfolio: [],
  onboarding: { complete: true, done: 4, total: 4, steps: [] } });
const PK = (id, name, lines, disc, usage, total, sub, discM) => ({ id, creator_id: C1, name, lines, discount_pct: disc, usage_days: usage, revisions: 2, note: '', updated_at: old,
  quote: { priced: true, currency: 'USD', lines: [], subtotal_minor: sub, discount_minor: discM, usage_minor: usage ? 15000 : null, total_minor: total } });
const PACKS = [PK(P1, 'One video', [{ deliverable: 'ugc_video', quantity: 1 }], 0, null, 20000, 20000, 0),
  PK(P2, 'Three-video pack', [{ deliverable: 'ugc_video', quantity: 3 }, { deliverable: 'hook_variations', quantity: 2 }], 10, 90, 74400, 66000, 6600)];
const DRAFT = { package_id: P2, package_name: 'Three-video pack', creator_id: C1, amount_minor: 74400, currency: 'USD', deliverables: 'Package "Three-video pack": 3 x UGC video; 2 x extra hook.',
  revision_allowance: 2, usage: 'organic_and_paid', paid_usage_days: 90 };

async function open(b, hash, o = {}) {
  const side = o.side || 'creator';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side, name: 'Fixture Me' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], st = { mine: o.mine || [] };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_creator_profile') return j(side === 'creator' ? PROFILE(ME, true) : null);
    if (fn === 'creator_profile') return j(PROFILE(C1, false));
    if (fn === 'my_rate_card') return j(CARD);
    if (fn === 'creator_rate_card') return j(CARD.items);
    if (fn === 'my_rate_packages') return j(st.mine);
    if (fn === 'save_rate_packages') {
      if (o.refuse) return j({ message: 'Add a "Paid usage window" price to your rate card before offering paid usage in a package.' }, 400);
      st.mine = body.packages.map((p, i) => Object.assign({ id: 'p' + i, creator_id: ME, updated_at: old }, p, { quote: i === 0 ? { priced: true, currency: 'USD', subtotal_minor: 66000, discount_minor: 6600, usage_minor: 15000, total_minor: 74400 } : { priced: false, missing: 'photo_set' } }));
      return j(st.mine);
    }
    if (fn === 'creator_rate_packages') return j(o.noPacks ? [] : PACKS);
    if (fn === 'package_offer_draft') return j(body.target_package === P2 ? DRAFT : Object.assign({}, DRAFT, { package_id: P1, package_name: 'One video', amount_minor: 20000, usage: 'organic', paid_usage_days: null, revision_allowance: 1, deliverables: 'Package "One video": 1 x UGC video.' }));
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(o.noDeal ? [] : [{ brief_id: BR, creator_id: C1, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Ana', title: 'Serum demo', brief_status: 'open', my_side: 'business', my_org_role: 'owner',
      executed_agreement_id: null, latest_agreement_id: null, latest_version: null, latest_status: null, delivery_status: 'not_submitted', payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }]);
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn === 'my_concept_studio') return j({ side: 'business', rounds_used: 0, round_cap: 2, versions: [], can_review: true });
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, created_at: old, applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'invitations') return j([{ id: 'i1', brief_id: BR, creator_id: C1, status: 'accepted', brief_version: 1, created_at: old }]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture Me' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(hash + ': ' + e.message));
  await p.goto(ROOT + '/index.html' + hash);
  await p.waitForTimeout(900);
  return { ctx, p, calls, bodies, st };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const val = (s, sel) => s.p.locator(sel).first().inputValue();

(async () => {
  const b = await chromium.launch();
  try {
    // own profile
    let s = await open(b, '#/profile');
    await s.p.waitForSelector('[data-pk-own] [data-pk-form]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('[data-rk-host] + [data-pk-host] [data-pk-own]').count() === 1 && /No packages yet/.test(await txt(s, '[data-pk-own]')), 'own profile: Packages under the rate card', await txt(s, '#pfRoot'));
    await s.p.click('[data-pk-add]');
    const row = s.p.locator('[data-pk-row="0"]');
    await row.locator('input[name=name]').fill('Three-video pack');
    await row.locator('[data-pk-line="0"] input[name=quantity]').fill('3');
    await row.locator('[data-pk-addline]').click();
    await s.p.locator('[data-pk-row="0"] [data-pk-line="1"] input[name=quantity]').fill('2');
    await s.p.locator('[data-pk-row="0"] > label input[name=discount]').fill('10');
    await s.p.locator('[data-pk-row="0"] > label input[name=usage]').fill('90');
    await s.p.locator('[data-pk-row="0"] > label input[name=revisions]').fill('2');
    await s.p.click('[data-pk-add]');
    await s.p.locator('[data-pk-row="1"] input[name=name]').fill('Photos');
    await s.p.locator('[data-pk-row="1"] [data-pk-line="0"] select[name=deliverable]').selectOption('photo_set');
    await s.p.click('[data-pk-saveb]');
    await s.p.waitForSelector('[data-pk-status]:has-text("Saved")', { timeout: 5000 }).catch(() => {});
    const sent = last(s, 'save_rate_packages');
    ok(sent && JSON.stringify(sent.packages[0]) === JSON.stringify({ name: 'Three-video pack', discount_pct: 10, usage_days: 90, revisions: 2, note: '', lines: [{ deliverable: 'ugc_video', quantity: 3 }, { deliverable: 'hook_variations', quantity: 2 }] }), 'saves exactly the package', JSON.stringify(sent && sent.packages[0]));
    ok(sent && sent.packages[1].usage_days === null && sent.packages[1].discount_pct === 0, 'empty discount and usage go as none');
    ok(/Package 1 · \$744/.test(await txt(s, '[data-pk-row="0"] legend')) && /Saved · 2 packages/.test(await txt(s, '[data-pk-status]')), 'the server price is shown', await txt(s, '[data-pk-row="0"] legend'));
    ok(/no price/.test(await txt(s, '[data-pk-row="1"] legend')), 'an unpriced package says so');
    let n = s.calls.length; await s.p.waitForTimeout(800);
    ok(s.calls.length === n, 'settles: no repeated reads', s.calls.slice(n).join(','));
    await s.ctx.close();
    s = await open(b, '#/profile', { refuse: true });
    await s.p.waitForSelector('[data-pk-own] [data-pk-form]', { timeout: 8000 }).catch(() => {});
    await s.p.click('[data-pk-add]'); await s.p.locator('[data-pk-row="0"] input[name=name]').fill('Pack');
    await s.p.click('[data-pk-saveb]');
    await s.p.waitForSelector('[data-pk-error]:has-text("Paid usage window")', { timeout: 5000 }).catch(() => {});
    ok(/Paid usage window/.test(await txt(s, '[data-pk-error]')) && await s.p.locator('[data-pk-row="0"] input[name=name]').inputValue() === 'Pack', 'a refusal shows the reason and keeps the draft');
    await s.ctx.close();

    // someone else's profile, as a business
    s = await open(b, '#/in/' + C1, { side: 'business' });
    await s.p.waitForSelector('[data-pk-view]:not([hidden])', { timeout: 8000 }).catch(() => {});
    let t = await txt(s, '[data-pk-view]');
    ok(/One video\s+\$200/.test(t) && /Three-video pack\s+\$744\s+saves \$66 \(10%\)/.test(t) && /3 × UGC video, 2 × Extra hooks · 2 revisions · paid usage 90 days/.test(t), 'packages with price, saving and contents', t);
    ok(await s.p.locator('[data-rate-view] + [data-pk-view]').count() === 1 && await s.p.locator('[data-pk-hire]').count() === 2, 'under Rates, each with Hire this package');
    await s.p.click(`[data-pk-hire="${P2}"]`);
    await s.p.waitForFunction(br => location.hash.indexOf(br) > -1, BR, { timeout: 6000 }).catch(() => {});
    ok(s.p.url().endsWith('#/deal-room/live/' + BR + '/' + C1), 'one open deal: Hire opens it', s.p.url());
    await s.p.waitForSelector('form[data-live-form="propose"] [data-pk-pick]', { timeout: 10000 }).catch(() => {});
    await s.p.waitForFunction(() => /Filled from/.test((document.querySelector('[data-pk-applied]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
    const f = 'form[data-live-form="propose"]';
    ok(/Filled from "Three-video pack" \(\$744\)/.test(await txt(s, '[data-pk-applied]')) && await val(s, f + ' [name=amount]') === '744', 'arrives with the package filled in', await txt(s, f));
    ok(await val(s, f + ' [name=deliverables]') === DRAFT.deliverables && await val(s, f + ' [name=revisions]') === '2' && await val(s, f + ' [name=usage]') === 'organic_and_paid' && await val(s, f + ' [name=paidDays]') === '90', 'deliverables, revisions, usage and paid days filled');
    await s.p.selectOption(f + ' [data-pk-select]', P1);
    await s.p.waitForFunction(() => /One video/.test((document.querySelector('[data-pk-applied]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
    ok(await val(s, f + ' [name=amount]') === '200' && await val(s, f + ' [name=usage]') === 'organic', 'choosing another package refills the form');
    await s.p.fill(f + ' [name=amount]', '650');
    ok(await val(s, f + ' [name=amount]') === '650', 'the business can still edit the terms');
    ok(!s.calls.includes('propose_agreement'), 'nothing is sent until the offer is sent');
    await s.ctx.close();
    s = await open(b, '#/in/' + C1, { side: 'business', noDeal: true, w: 390 });
    await s.p.waitForSelector('[data-pk-hire]', { timeout: 8000 }).catch(() => {});
    await s.p.click(`[data-pk-hire="${P1}"]`); await s.p.waitForTimeout(400);
    ok(/Invite this creator to one of your open briefs first/.test(await txt(s, '[data-pk-msg]')) && /#\/in\//.test(s.p.url()), 'no open deal: says to invite first');
    ok(await s.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'phone: no sideways scroll');
    await s.ctx.close();
    s = await open(b, '#/in/' + C1, { side: 'business', noPacks: true });
    await s.p.waitForTimeout(500);
    ok(await s.p.locator('[data-pk-view]:not([hidden])').count() === 0, 'no packages: nothing shown');
    await s.ctx.close();

    // switch off
    for (const off of ['packages', 'rate_card']) for (const [hash, side] of [['#/profile', 'creator'], ['#/in/' + C1, 'business'], ['#/deal-room/live/' + BR + '/' + C1, 'business']]) {
      s = await open(b, hash, { side, off });
      await s.p.waitForTimeout(600);
      ok(await s.p.locator('[data-pk-host], [data-pk-view], [data-pk-pick]').count() === 0 && !s.calls.some(c => /package/.test(c)), 'switch ' + off + ' off: nothing on ' + hash.slice(0, 20));
      await s.ctx.close();
    }
  } catch (e) { fail++; console.log('FAIL crashed', e.stack); }
  ok(!errs.length, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
