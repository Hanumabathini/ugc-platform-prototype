/* Social stats on creator profiles (js/social-stats-live.js, research idea R4, on top of upgrade 6) against fixture answers.
 *   another creator's profile: a stats strip under the header (reach, accounts, verified, best engagement, biggest platform),
 *     labelled with where the numbers come from; no strip when the creator has no accounts
 *   own profile: the strip, refreshed after the creator changes an account
 *   Find Creators: a reach line on each card from ONE batched call per page; "No social accounts linked" otherwise;
 *     "Search by reach" sends the minimum, platform and verified-only to creator_reach_search, lists results, pages, shows errors
 *   390px: no sideways scroll; switch off (social_stats): nothing added, nothing read
 * Visibility and the totals are enforced by the database (social-stats.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/social-stats.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', C1 = '00000000-0000-4000-8000-0000000000c1', C2 = '00000000-0000-4000-8000-0000000000c2';
const id = n => '00000000-0000-4000-8000-0000000000' + String(10 + n);
const PROFILE = (pid, own) => ({ id: pid, own, name: own ? 'Fixture Me' : 'Fixture Ana', headline: 'Skincare UGC', about: '', loc: '', listed: true, saved: true, niches: ['Skincare'],
  skills: [], formats: [], services: [], langs: [], rate: 250, turn: 5, usage: [], openTo: true, availability: { status: 'available' }, exp: [], partners: [], portfolio: [],
  onboarding: { complete: true, done: 4, total: 4, steps: [] } });
const STATS = { total_followers: 1259800, accounts: 2, with_numbers: 2, verified: 1, verified_followers: 1250000, best_engagement: 3.1, top_platform: 'instagram', as_of: '2026-11-20', source: 'mixed', platforms: ['instagram', 'tiktok'] };
const card = n => ({ creator_id: id(n), name: 'Fixture ' + n, headline: 'Head ' + n, location: 'Austin', niches: ['Beauty'], formats: [], languages: [], skills: [], rate_usd: 100, turnaround_days: 3, availability: 'available', open_to_deals: true, portfolio_count: 1, updated_at: '2026-12-01', total_count: 25 });

async function open(b, url, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: o.business ? 'business' : 'creator', name: 'Fixture Me' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], st = { mineFollowers: 12400 };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_creator_profile') return j(PROFILE(ME, true));
    if (fn === 'creator_profile') return j(PROFILE(o.who || C1, false));
    if (fn === 'my_socials') return j({ socials: [{ id: 'e1', platform: 'tiktok', handle: 'fixture.me', verified: false, followers: st.mineFollowers, stats_as_of: '2026-12-01', stats_source: 'self_reported', status: 'unverified', bio_code: 'CH-1A2B3C' }], methods: [] });
    if (fn === 'save_social') { st.mineFollowers = body.follower_count; return j({ id: 'e1', platform: 'tiktok', handle: 'fixture.me', followers: body.follower_count, status: 'unverified', stats_source: 'self_reported' }); }
    if (fn === 'creator_socials_of') return j([]);
    if (fn === 'creator_social_stats') return j(body.target_creators.filter(x => x !== C2 && x !== id(2)).map(x => ({ creator_id: x,
      stats: x === ME ? { total_followers: st.mineFollowers, accounts: 1, with_numbers: 1, verified: 0, top_platform: 'tiktok', as_of: '2026-12-01', source: 'self_reported', platforms: ['tiktok'] } : STATS })));
    if (fn === 'creator_reach_search') {
      if (o.refuseReach) return j({ message: 'Choose a platform.' }, 400);
      const off = body.page_offset || 0;
      return j(Array.from({ length: off ? 2 : 10 }, (_, i) => ({ creator_id: id(off + i + 1), name: 'Reach ' + (off + i + 1), headline: 'Food', stats: STATS, total_count: 12 })));
    }
    if (fn === 'creator_search_facets') return j({ niches: [], formats: [], languages: [] });
    if (fn === 'search_creators') return j(Array.from({ length: 20 }, (_, i) => card((body.page_offset || 0) + i + 1)));
    if (fn === 'my_workspaces') return j(o.business ? [{ org_id: '00000000-0000-4000-8000-00000000aaaa', role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }] : []);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'profiles') return j([{ id: ME, account_type: o.business ? 'business' : 'creator', display_name: 'Fixture Me' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(url + ': ' + e.message));
  p.on('dialog', d => d.accept());
  await p.goto(ROOT + '/' + url);
  return { ctx, p, calls, bodies, st };
}
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const n = (s, fn) => s.calls.filter(c => c === fn).length;
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'index.html#/in/' + C1, { business: true });
    await s.p.waitForSelector('[data-ss-strip="' + C1 + '"]', { timeout: 15000 }).catch(() => {});
    let t = await txt(s, '[data-ss-strip]');
    ok(/Reach\s*1\.3M/.test(t) && /Accounts\s*2/.test(t) && /Verified\s*1 · 1\.3M reach/.test(t) && /Best engagement\s*3\.1%/.test(t) && /Biggest on\s*Instagram/.test(t), 'profile: the stats strip', t);
    ok(/partly checked by Creator Hub, as of Nov 20, 2026/.test(t), 'profile: says where the numbers come from and how old they are');
    ok(await s.p.evaluate(() => { const r = document.querySelector('[data-pl-public="ready"]'); return !!(r && r.nextElementSibling && r.nextElementSibling.matches('[data-ss-strip]')); }), 'it sits under the profile header');
    ok(await s.p.locator('[data-ss-strip] img').count() === 0, 'no platform logos');
    await s.ctx.close();

    s = await open(b, 'index.html#/in/' + C2, { business: true, who: C2 });
    await s.p.waitForSelector('[data-pl-public="ready"]', { timeout: 15000 }).catch(() => {});
    await s.p.waitForTimeout(800);
    ok(n(s, 'creator_social_stats') === 1 && await s.p.locator('[data-ss-strip]').count() === 0, 'profile with no accounts: no strip');
    await s.ctx.close();

    s = await open(b, 'index.html#/profile');
    await s.p.waitForSelector('[data-ss-strip="' + ME + '"]', { timeout: 15000 }).catch(() => {});
    ok(/Reach\s*12\.4K/.test(await txt(s, '[data-ss-strip]')) && /self-reported/.test(await txt(s, '[data-ss-strip]')), 'own profile: the strip');
    await s.p.click('[data-sv-edit="e1"]').catch(() => {});
    await s.p.fill('[data-sv-form] [name=followers]', '20000').catch(() => {});
    await s.p.click('[data-sv-form] button[type=submit]').catch(() => {});
    await s.p.waitForFunction(() => /20K/.test((document.querySelector('[data-ss-strip]') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
    ok(/Reach\s*20K/.test(await txt(s, '[data-ss-strip]')), 'own profile: refreshed after changing an account', await txt(s, '[data-ss-strip]'));
    await s.ctx.close();

    s = await open(b, 'index.html#/creators', { business: true });
    await s.p.waitForSelector('[data-ss-c]', { timeout: 15000 }).catch(() => {});
    await s.p.waitForTimeout(400);
    ok(n(s, 'creator_social_stats') === 1 && last(s, 'creator_social_stats').target_creators.length === 20, 'Find Creators: one batched call for the page', JSON.stringify(s.calls.filter(c => /social/.test(c))));
    ok(/1\.3M reach/.test(await txt(s, '[data-ss-c="' + id(1) + '"]')) && /1 verified/.test(await txt(s, '[data-ss-c="' + id(1) + '"]')), 'card: reach line');
    ok(/No social accounts linked/.test(await txt(s, '[data-ss-c="' + id(2) + '"]')), 'card: no accounts');
    ok(await s.p.locator('[data-ss-c]').count() === 20, 'every card has a line');
    // reach search
    ok(await s.p.locator('[data-ss-reach-panel]').count() === 1, 'Search by reach panel');
    await s.p.selectOption('[data-ss-form] [name=min]', '100000');
    await s.p.selectOption('[data-ss-form] [name=platform]', 'instagram');
    await s.p.check('[data-ss-form] [name=verified]');
    const before = n(s, 'search_creators');
    await s.p.click('[data-ss-form] button[type=submit]');
    await s.p.waitForSelector('[data-ss-results]', { timeout: 5000 }).catch(() => {});
    const rb = last(s, 'creator_reach_search');
    ok(rb && rb.min_followers === 100000 && rb.platform_filter === 'instagram' && rb.verified_only === true && rb.page_size === 10 && rb.page_offset === 0, 'reach search: filters go to the server', JSON.stringify(rb));
    ok(await s.p.locator('[data-ss-row]').count() === 10 && /12 creators/.test(await txt(s, '[data-ss-count]')) && n(s, 'search_creators') === before, 'results listed; the main search is untouched', [await s.p.locator('[data-ss-row]').count(), await txt(s, '[data-ss-count]'), n(s, 'search_creators'), before].join());
    ok((await s.p.getAttribute('[data-ss-row="' + id(1) + '"] a', 'href')) === '#/in/' + id(1), 'results link to the profile');
    await s.p.click('[data-ss-next]');
    await s.p.waitForTimeout(400);
    ok(last(s, 'creator_reach_search').page_offset === 10 && await s.p.locator('[data-ss-row]').count() === 2 && await s.p.isDisabled('[data-ss-next]'), 'reach search: next page');
    await s.ctx.close();

    s = await open(b, 'index.html#/creators', { business: true, refuseReach: true });
    await s.p.waitForSelector('[data-ss-c]', { timeout: 15000 }).catch(() => {});
    await s.p.click('[data-ss-form] button[type=submit]');
    await s.p.waitForSelector('[data-ss-error]', { timeout: 5000 }).catch(() => {});
    ok(/Choose a platform/.test(await txt(s, '[data-ss-error]')) && await s.p.isEnabled('[data-ss-form] button[type=submit]'), 'reach search: an error is shown and it can be retried', await txt(s, '[data-ss-reach-panel]'));
    await s.ctx.close();

    for (const url of ['index.html#/in/' + C1, 'index.html#/creators']) {
      s = await open(b, url, { business: true, w: 390 });
      await s.p.waitForSelector('[data-ss-strip], [data-ss-c]', { timeout: 15000 }).catch(() => {});
      ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px ' + url + ': no sideways scroll');
      await s.ctx.close();
    }
    for (const url of ['index.html#/in/' + C1, 'index.html#/creators', 'index.html#/profile']) {
      s = await open(b, url, { business: !/profile$/.test(url), off: 'social_stats' });
      await s.p.waitForTimeout(1500);
      ok(await s.p.locator('[data-ss-strip], [data-ss-c], [data-ss-reach-panel]').count() === 0 && !s.calls.some(c => /social_stats|reach_search/.test(c)), 'switch off ' + url + ': nothing added, nothing read');
      await s.ctx.close();
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
