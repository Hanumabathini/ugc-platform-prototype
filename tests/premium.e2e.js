/* Premium plans (js/premium-live.js, HUB-14) against fixture answers on the stub project. Switch CH_FEATURES.premium is
 * OFF unless set to true; every case here turns it on except the switch-off checks.
 *   #/plans: Free, Brand Pro, Brand Team, Creator Pro with example (placeholder) prices; "Your plan" from my_plan();
 *     paid sign-up is a disabled "coming soon" button; no card field, no sales wording, no request anywhere but the stub
 *   Find Creators: free business gets a friendly Brand Pro prompt; Brand Pro gets Advanced search (filters sent to
 *     creator_advanced_search, results, paging, errors); R4's reach panel (if present) is gated; Pro labels on cards
 *   Business desk: performance report prompt (free) / tables (Brand Pro); R3's brand kit edit button (if present) is gated
 *   Own profile (creator): Creator Pro prompt (free) / profile stats and portfolio link (Pro)
 *   Someone's profile: one record_profile_view per visit; Pro label says "paid plan" and is not a verification mark
 *   #/p/<link>: opens the creator's profile, or says the link isn't active
 *   390px: no sideways scroll; axe on the pricing section; switch off or absent: nothing added, nothing read
 * Plans, gating and counts are enforced by the database (premium-plans.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/premium.e2e.js */
const { chromium } = require('playwright');
const fs = require('fs');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const STUB = 'https://stub-project.supabase.test';
const AXE = fs.readFileSync(process.env.AXE_PATH || require.resolve('axe-core/axe.min.js'), 'utf8');
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', C1 = '00000000-0000-4000-8000-0000000000c1';
const B1 = '00000000-0000-4000-8000-0000000000b1';
const id = n => '00000000-0000-4000-8000-0000000000' + String(10 + n);
const PROFILE = (pid, own) => ({ id: pid, own, name: own ? 'Fixture Me' : 'Fixture Ana', headline: 'Skincare UGC', about: '', loc: '', listed: true, saved: true, niches: ['Skincare'],
  skills: [], formats: [], services: [], langs: [], rate: 250, turn: 5, usage: [], openTo: true, availability: { status: 'available' }, exp: [], partners: [], portfolio: [],
  onboarding: { complete: true, done: 4, total: 4, steps: [] } });
const card = n => ({ creator_id: id(n), name: 'Fixture ' + n, headline: 'Head ' + n, location: 'Austin', niches: ['Beauty'], formats: [], languages: [], skills: [], rate_usd: 100, turnaround_days: 3, availability: 'available', open_to_deals: true, portfolio_count: 1, updated_at: '2026-12-01', total_count: 20 });
const FEAT = { brand_pro: ['advanced_search', 'brand_kit', 'performance_reports'], creator_pro: ['portfolio_link', 'profile_stats', 'pro_badge'] };
const bv = t => [{ version: 1, title: t, description: '', budget_minor: 60000, currency: 'USD', deadline: '2026-12-30', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }];
const REPORT = { months: 12, totals: { deals: 2, delivered: 1, on_time: 1, creators: 1, spend: [{ currency: 'USD', amount_minor: 110000 }] },
  creators: [{ creator_id: C1, name: 'Fixture Ana', deals: 2, delivered: 1, approved: 1, on_time_pct: 100, avg_rounds: 1.5, avg_rating: 5, spend: [{ currency: 'USD', amount_minor: 110000 }] }],
  deals: [{ brief_id: B1, creator_id: C1, title: 'Serum demo', creator_name: 'Fixture Ana', amount_minor: 60000, currency: 'USD', agreed_deadline: '2026-12-10', first_submitted: '2026-12-08', delivered: true, on_time: true, rounds: 2, approved_at: '2026-12-09T10:00:00Z', rating: 5 },
    { brief_id: '00000000-0000-4000-8000-0000000000b2', creator_id: C1, title: 'Mask demo', creator_name: 'Fixture Ana', amount_minor: 50000, currency: 'USD', agreed_deadline: '2026-12-20', delivered: false, rounds: 1 }] };

async function open(b, url, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  const role = o.creator ? 'creator' : 'business';
  await signedIn(ctx, { role, name: 'Fixture Me' });
  const feat = o.off === 'absent' ? '' : o.off ? 'premium:false' : 'premium:true';
  await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${feat}};` }));
  const calls = [], bodies = [], hosts = new Set(), st = { slug: o.slug || null };
  ctx.on('request', r => { try { const u = new URL(r.url()); if (/^https?:/.test(u.protocol)) hosts.add(u.host); } catch (e) {} });
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    const plan = o.plan || 'free';
    if (fn === 'my_plan') return j({ account_type: role, paid_sign_up: 'coming_soon',
      creator: o.creator ? (plan === 'creator_pro' ? { plan, name: 'Creator Pro', features: FEAT.creator_pro } : { plan: 'free', name: 'Free', features: [] }) : null,
      workspaces: o.creator ? [] : [{ org_id: ORG, name: 'Fixture Brand', role: 'owner', plan: plan === 'brand_pro' ? 'brand_pro' : 'free', name2: '', features: plan === 'brand_pro' ? FEAT.brand_pro : [] }] });
    if (fn === 'creator_advanced_search') {
      if (o.refuseAdv) return j({ message: 'Choose a platform.' }, 400);
      const off = body.page_offset || 0;
      return j(Array.from({ length: off ? 2 : 10 }, (_, i) => ({ creator_id: id(off + i + 1), name: 'Adv ' + (off + i + 1), headline: 'Food', niches: ['Food'], reach: 120000, verified_accounts: 1, completed_deals: 3, on_time_pct: 100, total_count: 12 })));
    }
    if (fn === 'org_performance_report') return j(REPORT);
    if (fn === 'plan_badges') return j(body.target_creators.filter(x => x === C1 || x === id(1)).map(x => ({ creator_id: x, badge: 'creator_pro' })));
    if (fn === 'record_profile_view') return j(true);
    if (fn === 'my_profile_stats') return j(plan === 'creator_pro' ? { pro: true, days: body.days, views: body.days === 7 ? 4 : 37, viewers: 21, business_viewers: 9, brand_saves: 3, saves_in_period: 1, by_day: [] } : { pro: false, days: body.days });
    if (fn === 'my_portfolio_link') return j({ pro: plan === 'creator_pro', slug: st.slug });
    if (fn === 'set_portfolio_link') { if (body.new_slug === 'taken-one') return j({ message: 'That link is taken. Try another.' }, 400); st.slug = body.new_slug || null; return j(st.slug); }
    if (fn === 'resolve_portfolio_link') return j(body.link_slug === 'ana-cooks' ? C1 : null);
    if (fn === 'my_creator_profile') return j(PROFILE(ME, true));
    if (fn === 'creator_profile') return j(PROFILE(C1, false));
    if (fn === 'creator_socials_of') return j([]);
    if (fn === 'my_socials') return j({ socials: [], methods: [] });
    if (fn === 'creator_search_facets') return j({ niches: [], formats: [], languages: [] });
    if (fn === 'search_creators') return j(Array.from({ length: 20 }, (_, i) => card(i + 1)));
    if (fn === 'my_workspaces') return j(o.creator ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j(o.creator ? [] : [{ id: B1, org_id: ORG, status: 'open', current_version: 1, created_at: '2026-12-01T10:00:00Z', applicant_cap: null, brief_versions: bv('Serum demo') }]);
    if (t === 'org_memberships') return j(o.creator ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role, display_name: 'Fixture Me' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: { role } });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(url + ': ' + e.message));
  await p.goto(ROOT + '/' + url);
  return { ctx, p, calls, bodies, hosts, st };
}
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const n = (s, fn) => s.calls.filter(c => c === fn).length;
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const noScroll = s => s.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

(async () => {
  const cfg = fs.readFileSync(require('path').join(__dirname, '..', 'js', 'auth-config.js'), 'utf8');
  ok(!/premium\s*:\s*true/.test(cfg), 'deployed auth-config.js does not switch premium on');
  const b = await chromium.launch();
  try {
    // ---- pricing ----
    let s = await open(b, 'index.html#/plans');
    await s.p.waitForSelector('[data-premium-pricing] [data-pm-current]', { timeout: 15000 }).catch(() => {});
    const tiers = await s.p.locator('[data-pm-tier]').evaluateAll(a => a.map(x => x.getAttribute('data-pm-tier')));
    ok(JSON.stringify(tiers) === '["free","brand_pro","brand_team","creator_pro"]', 'pricing: Free, Brand Pro, Brand Team, Creator Pro', tiers);
    const prices = await s.p.locator('[data-pm-price]').allInnerTexts();
    ok(JSON.stringify(prices) === '["$0","$49","$149","$9"]', 'pricing: placeholder prices from js/plans.js', prices);
    ok(await s.p.locator('[data-pm-placeholder]').count() === 3 && /Example price/.test(await txt(s, '[data-pm-tier="brand_pro"] [data-pm-placeholder]')), 'paid prices are marked as examples');
    ok(/0% commission/.test(await txt(s, '[data-premium-pricing]')) && /free on every plan/.test(await txt(s, '[data-premium-pricing]')), 'says 0% commission and that the core loop is free');
    ok(await s.p.locator('[data-pm-tier="free"] [data-pm-current]').count() === 1, 'free business: "Your plan" on Free');
    const soon = s.p.locator('[data-pm-soon]');
    ok(await soon.count() === 3 && (await soon.evaluateAll(a => a.every(x => x.disabled))) && /coming soon/.test(await soon.first().innerText()), 'paid sign-up: disabled "coming soon" buttons');
    ok(/No card is taken and nothing is charged/.test(await txt(s, '[data-pm-tier="brand_pro"]')), 'no card, no charge copy');
    const html = await s.p.locator('[data-premium-pricing]').innerHTML();
    ok(!/<(button|a)\b[^>]*>[^<]{0,40}\b(upgrade|subscribe|buy|checkout|check out|pay now|purchase|start (your )?(free )?trial)\b/i.test(html) && !/type="(?:tel|number)"[^>]*card|cc-|cvc/i.test(html), 'no sales wording on controls and no card fields');
    ok(/not a quality or verification mark/.test(await txt(s, '[data-pm-tier="creator_pro"]')), 'Creator Pro says the label is a paid plan, not a quality mark');
    ok([...s.hosts].every(h => /^(127\.0\.0\.1|localhost)(:\d+)?$|^stub-project\.supabase\.test$|^fonts\.(googleapis|gstatic)\.com$/.test(h)), 'no request to any other host', [...s.hosts].join());
    await s.p.addScriptTag({ content: AXE });
    const ax = await s.p.evaluate(async () => (await window.axe.run(document.querySelector('[data-premium-pricing]'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] }, resultTypes: ['violations'] })).violations.map(v => v.id + 'x' + v.nodes.length));
    ok(ax.length === 0, 'axe: pricing section', ax.join(' '));
    await s.ctx.close();
    s = await open(b, 'index.html#/plans', { plan: 'brand_pro' });
    await s.p.waitForSelector('[data-pm-tier="brand_pro"] [data-pm-current]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('[data-pm-tier="brand_pro"] [data-pm-current]').count() === 1 && await s.p.locator('[data-pm-soon="brand_pro"]').count() === 0 && /Fixture Brand Brand Pro/.test(await txt(s, '[data-pm-ws]')), 'Brand Pro workspace: "Your plan" on Brand Pro');
    await s.ctx.close();
    for (const w of [390, 768]) {
      s = await open(b, 'index.html#/plans', { w });
      await s.p.waitForSelector('[data-premium-pricing]', { timeout: 15000 }).catch(() => {});
      ok(await noScroll(s), w + 'px pricing: no sideways scroll');
      await s.ctx.close();
    }

    // ---- Find Creators ----
    s = await open(b, 'index.html#/creators');
    await s.p.waitForSelector('[data-pm-adv]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('[data-pm-adv="free"] [data-pm-prompt="advanced_search"]').count() === 1 && n(s, 'creator_advanced_search') === 0, 'free business: Brand Pro prompt, no advanced query');
    ok(/reach, niche, verified socials and past results/.test(await txt(s, '[data-pm-adv]')) && /stays free/.test(await txt(s, '[data-pm-adv]')), 'prompt says what Brand Pro adds and that the search stays free');
    ok(await s.p.locator('[data-cl-card]').count() === 20, 'the free search is untouched');
    await s.p.waitForSelector('[data-pm-badge]', { timeout: 5000 }).catch(() => {});
    ok(n(s, 'plan_badges') === 1 && await s.p.locator('[data-pm-badge]').count() === 1 && /paid plan/.test(await txt(s, '[data-cl-card="' + id(1) + '"] [data-pm-badge]')), 'Pro label on the Pro creator card only (one batched call)');
    // R4's reach panel, when present, is gated for free workspaces
    // (a stand-in panel when R4 isn't merged; the real one when it is)
    await s.p.waitForTimeout(500);
    await s.p.evaluate(() => { if (document.querySelector('[data-ss-reach-panel]')) return; const sl = document.querySelector('[data-cl-resslot]'); sl.insertAdjacentHTML('beforebegin', '<section data-ss-reach-panel><form data-ss-form><button type="submit">Search by reach</button></form></section>'); });
    await s.p.waitForSelector('[data-ss-reach-panel] [data-pm-prompt="reach"]', { timeout: 3000 }).catch(() => {});
    ok(await s.p.locator('[data-ss-reach-panel] [data-pm-prompt="reach"]').count() === 1 && await s.p.locator('[data-ss-reach-panel] [data-ss-form]').isHidden(), 'R4 reach panel: gated with a prompt');
    await s.p.click('[data-pm-adv] [data-pm-focus]');
    await s.p.waitForSelector('[data-premium-pricing]', { timeout: 10000 }).catch(() => {});
    ok(/#\/plans$/.test(s.p.url()) && await s.p.locator('#pm-brand_pro').count() === 1, 'prompt link opens the plans page');
    await s.ctx.close();

    s = await open(b, 'index.html#/creators', { plan: 'brand_pro' });
    await s.p.waitForSelector('[data-pm-adv="pro"] [data-pm-adv-form]', { timeout: 15000 }).catch(() => {});
    await s.p.fill('[data-pm-adv-form] [name=q]', 'serum');
    await s.p.fill('[data-pm-adv-form] [name=niche]', 'Skincare');
    await s.p.selectOption('[data-pm-adv-form] [name=min]', '100000');
    await s.p.selectOption('[data-pm-adv-form] [name=platform]', 'tiktok');
    await s.p.selectOption('[data-pm-adv-form] [name=deals]', '3');
    await s.p.selectOption('[data-pm-adv-form] [name=pct]', '90');
    await s.p.check('[data-pm-adv-form] [name=verified]');
    await s.p.click('[data-pm-adv-form] button[type=submit]');
    await s.p.waitForSelector('[data-pm-adv-results]', { timeout: 5000 }).catch(() => {});
    const ab = last(s, 'creator_advanced_search');
    ok(ab && ab.search_text === 'serum' && ab.niche_filter === 'Skincare' && ab.min_followers === 100000 && ab.platform_filter === 'tiktok' && ab.verified_only === true &&
      ab.min_completed_deals === 3 && ab.min_on_time_pct === 90 && ab.page_size === 10 && ab.page_offset === 0, 'Brand Pro: filters go to the server', JSON.stringify(ab));
    ok(await s.p.locator('[data-pm-adv-row]').count() === 10 && /12 creators/.test(await txt(s, '[data-pm-adv-count]')) && /120K reach · 1 verified · 3 completed deals · 100% on time/.test(await txt(s, '[data-pm-adv-row]')), 'results with reach and past results');
    await s.p.click('[data-pm-adv-next]'); await s.p.waitForTimeout(400);
    ok(last(s, 'creator_advanced_search').page_offset === 10 && await s.p.locator('[data-pm-adv-row]').count() === 2, 'next page');
    await s.p.evaluate(() => { if (document.querySelector('[data-ss-reach-panel]')) return; const sl = document.querySelector('[data-cl-resslot]'); sl.insertAdjacentHTML('beforebegin', '<section data-ss-reach-panel><form data-ss-form></form></section>'); });
    await s.p.waitForTimeout(300);
    ok(await s.p.locator('[data-ss-reach-panel] [data-pm-prompt]').count() === 0, 'Brand Pro: R4 reach panel left alone');
    await s.ctx.close();
    s = await open(b, 'index.html#/creators', { plan: 'brand_pro', refuseAdv: true, w: 390 });
    await s.p.waitForSelector('[data-pm-adv-form]', { timeout: 15000 }).catch(() => {});
    await s.p.waitForSelector('[data-cl-card]', { timeout: 15000 }).catch(() => {});
    await s.p.click('[data-pm-adv-form] button[type=submit]');
    await s.p.waitForSelector('[data-pm-adv-error]', { timeout: 5000 }).catch(() => {});
    ok(/Choose a platform/.test(await txt(s, '[data-pm-adv-error]')) && await s.p.isEnabled('[data-pm-adv-form] button[type=submit]'), 'an error is shown and search can be retried');
    ok(await noScroll(s), '390px Find Creators with Advanced search: no sideways scroll');
    await s.ctx.close();

    // ---- business desk ----
    s = await open(b, 'index.html#/deal-room/live');
    await s.p.waitForSelector('[data-pm-report]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('[data-pm-report="free"] [data-pm-prompt="performance_reports"]').count() === 1 && n(s, 'org_performance_report') === 0, 'free desk: performance report prompt, nothing read');
    ok(await s.p.evaluate(() => { const a = document.querySelector('[data-pm-report]'), l = document.getElementById('lvBriefs'); return !!(a && l && (a.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'it sits above Your briefs');
    // R3's brand kit, when present, cannot be edited on a free workspace
    await s.p.waitForTimeout(500);
    await s.p.evaluate(() => { if (document.querySelector('[data-bk-own]')) return; const l = document.getElementById('lvBriefs').closest('section'); l.insertAdjacentHTML('beforebegin', '<section data-bk-own><button type="button" data-bk-edit>Edit brand kit</button></section>'); });
    await s.p.waitForSelector('[data-bk-own] [data-pm-prompt="brand_kit"]', { timeout: 3000 }).catch(() => {});
    ok(await s.p.locator('[data-bk-own] [data-bk-edit]').evaluateAll(a => a.length > 0 && a.every(x => x.hidden)) && await s.p.locator('[data-bk-own] [data-pm-prompt="brand_kit"]').count() === 1, 'R3 brand kit: edit hidden, Brand Pro prompt shown');
    await s.ctx.close();
    s = await open(b, 'index.html#/deal-room/live', { plan: 'brand_pro' });
    await s.p.waitForSelector('[data-pm-rep-deals]', { timeout: 15000 }).catch(() => {});
    ok(last(s, 'org_performance_report') && last(s, 'org_performance_report').target_org === ORG && last(s, 'org_performance_report').months === 12, 'Brand Pro: report read for the workspace');
    const rc = await txt(s, '[data-pm-rep-c="' + C1 + '"]'), rd = await txt(s, '[data-pm-rep-d="' + B1 + '"]');
    ok(/Fixture Ana/.test(rc) && /100%/.test(rc) && /1\.5/.test(rc) && /5 \/ 5/.test(rc) && /\$1,100\.00/.test(rc), 'per-creator row', rc);
    ok(/Serum demo/.test(rd) && /\$600\.00/.test(rd) && /on time/.test(rd) && /5 \/ 5/.test(rd), 'per-deal row', rd);
    ok(/2 deals with 1 creator · 1 delivered · 1 on time/.test(await txt(s, '[data-pm-rep-totals]')), 'totals');
    await s.p.selectOption('[data-pm-rep-form] [name=months]', '6'); await s.p.click('[data-pm-rep-form] button[type=submit]');
    await s.p.waitForTimeout(400);
    ok(last(s, 'org_performance_report').months === 6, 'period change');
    await s.p.waitForTimeout(500);
    await s.p.evaluate(() => { if (document.querySelector('[data-bk-own]')) return; const l = document.getElementById('lvBriefs').closest('section'); l.insertAdjacentHTML('beforebegin', '<section data-bk-own><button type="button" data-bk-edit>Edit brand kit</button></section>'); });
    await s.p.waitForTimeout(300);
    ok(await s.p.locator('[data-bk-own] [data-bk-edit]').evaluateAll(a => a.length > 0 && a.every(x => !x.hidden)) && await s.p.locator('[data-pm-prompt="brand_kit"]').count() === 0, 'Brand Pro: brand kit editing left alone');
    await s.ctx.close();
    s = await open(b, 'index.html#/deal-room/live', { plan: 'brand_pro', w: 390 });
    await s.p.waitForSelector('[data-pm-rep-deals]', { timeout: 15000 }).catch(() => {});
    ok(await noScroll(s), '390px report: no sideways scroll (tables scroll inside their box)');
    await s.ctx.close();

    // ---- creators ----
    s = await open(b, 'index.html#/profile', { creator: true });
    await s.p.waitForSelector('[data-pm-creator]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('[data-pm-creator="free"] [data-pm-prompt="creator_pro"]').count() === 1 && n(s, 'my_profile_stats') === 0 && /Applying stays free/.test(await txt(s, '[data-pm-creator]')), 'free creator: Creator Pro prompt, applying stays free');
    await s.ctx.close();
    s = await open(b, 'index.html#/profile', { creator: true, plan: 'creator_pro' });
    await s.p.waitForSelector('[data-pm-stats]', { timeout: 15000 }).catch(() => {});
    ok(await txt(s, '[data-pm-stat="views"]') === '37' && await txt(s, '[data-pm-stat="brand_saves"]') === '3' && await txt(s, '[data-pm-stat="business_viewers"]') === '9', 'Creator Pro: profile views and brand saves');
    ok(/Viewers are never named/.test(await txt(s, '[data-pm-creator]')) && /not a quality or verification mark/.test(await txt(s, '[data-pm-creator]')), 'privacy and badge wording');
    await s.p.selectOption('[data-pm-stats-form] [name=days]', '7');
    await s.p.waitForFunction(() => (document.querySelector('[data-pm-stat="views"]') || {}).textContent === '4', null, { timeout: 5000 }).catch(() => {});
    ok(last(s, 'my_profile_stats').days === 7 && await txt(s, '[data-pm-stat="views"]') === '4', 'period change');
    await s.p.fill('#pmSlug', 'bad--link'); await s.p.click('[data-pm-link-form] button[type=submit]');
    ok(/3 to 30/.test(await txt(s, '[data-pm-link-error]')) && n(s, 'set_portfolio_link') === 0, 'portfolio link: checked before sending');
    await s.p.fill('#pmSlug', 'taken-one'); await s.p.click('[data-pm-link-form] button[type=submit]');
    await s.p.waitForSelector('[data-pm-link-error]:has-text("taken")', { timeout: 5000 }).catch(() => {});
    ok(/taken/.test(await txt(s, '[data-pm-link-error]')), 'portfolio link: server refusal shown');
    await s.p.fill('#pmSlug', 'Fixture-Me'); await s.p.click('[data-pm-link-form] button[type=submit]');
    await s.p.waitForSelector('[data-pm-link-current]', { timeout: 5000 }).catch(() => {});
    ok(last(s, 'set_portfolio_link').new_slug === 'fixture-me' && /#\/p\/fixture-me/.test(await txt(s, '[data-pm-link-current]')), 'portfolio link saved and shown');
    await s.ctx.close();
    s = await open(b, 'index.html#/profile', { creator: true, plan: 'creator_pro', w: 390 });
    await s.p.waitForSelector('[data-pm-stats]', { timeout: 15000 }).catch(() => {});
    ok(await noScroll(s), '390px Creator Pro card: no sideways scroll');
    await s.ctx.close();

    // ---- someone's profile, badge, portfolio links ----
    s = await open(b, 'index.html#/in/' + C1);
    await s.p.waitForSelector('[data-pl-public="ready"] [data-pm-badge]', { timeout: 15000 }).catch(() => {});
    ok(n(s, 'record_profile_view') === 1 && last(s, 'record_profile_view').target === C1, 'profile view recorded once');
    const bt = await s.p.getAttribute('[data-pm-badge]', 'title').catch(() => '');
    ok(/paid plan/.test(await txt(s, '[data-pm-badge]')) && /not a quality or verification mark/.test(bt), 'Pro label: paid plan, not a quality or verification mark');
    await s.ctx.close();
    s = await open(b, 'index.html#/p/ana-cooks');
    await s.p.waitForFunction(() => /#\/in\//.test(location.hash), null, { timeout: 10000 }).catch(() => {});
    ok(/#\/in\/00000000-0000-4000-8000-0000000000c1$/.test(s.p.url()) && last(s, 'resolve_portfolio_link').link_slug === 'ana-cooks', 'portfolio link opens the profile');
    await s.ctx.close();
    s = await open(b, 'index.html#/p/nobody-here');
    await s.p.waitForSelector('[data-pm-nolink]', { timeout: 10000 }).catch(() => {});
    ok(/isn’t active/.test(await txt(s, '[data-pm-nolink]')), 'unknown portfolio link: says so');
    await s.ctx.close();

    // ---- switch ----
    for (const off of ['absent', true]) for (const url of ['index.html#/plans', 'index.html#/creators', 'index.html#/deal-room/live', 'index.html#/in/' + C1]) {
      s = await open(b, url, { off, plan: 'brand_pro' });
      await s.p.waitForTimeout(1500);
      ok(await s.p.locator('[data-premium-pricing], [data-pm-adv], [data-pm-report], [data-pm-badge], [data-pm-creator]').count() === 0 &&
        !s.calls.some(c => /my_plan|plan_badges|record_profile_view|creator_advanced_search|org_performance_report/.test(c)), 'switch ' + (off === true ? 'false' : 'absent') + ' ' + url + ': nothing added, nothing read');
      await s.ctx.close();
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
