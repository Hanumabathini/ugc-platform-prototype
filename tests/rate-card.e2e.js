/* Rate card, "Fits your rate" and the public media kit (js/rate-card-live.js, js/media-kit.js, platform upgrade 2)
 * against fixture answers on the stub project.
 *   own profile: Rate card + Media kit sections; add/remove/save prices (save_rate_card with minor units); a refusal shows the reason;
 *     publishing the kit calls set_media_kit and shows the link; a taken link shows the reason
 *   someone else's profile: a read-only Rates card from creator_rate_card
 *   creator desk: "Fits your rate" only where the budget per deliverable meets the lowest per-item price in that currency
 *   kit.html: one anonymous no-store call; public fields only; rates only when sent; unpublished, bad link and failed load states
 * Validation and privacy are enforced by the database (rate-cards-media-kit.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/rate-card.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const BASE = ROOT + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const C1 = '00000000-0000-4000-8000-0000000000c1';
const CARD = { items: [{ deliverable: 'ugc_video', label: '', price_minor: 25000, currency: 'USD', unit: 'per_item', note: '15-45s, one revision' },
  { deliverable: 'hook_variations', label: '', price_minor: 4000, currency: 'USD', unit: 'per_set', note: '' }], kit: null };
const PROFILE = (id, own) => ({ id, own, name: own ? 'Fixture Me' : 'Fixture Ana', headline: 'Skincare UGC', about: '', loc: '', listed: true, saved: true, niches: ['Skincare'],
  skills: [], formats: [], services: [], langs: [], rate: 250, turn: 5, usage: [], openTo: true, availability: { status: 'available' }, exp: [], partners: [], portfolio: [],
  onboarding: { complete: true, done: 4, total: 4, steps: [] } });
const ob = (id, title, budget, count, cur, comp) => ({ brief_id: id, org_id: '00000000-0000-4000-8000-00000000aaaa', org_name: 'Fixture Brand', title, description: '', compensation: comp || 'paid',
  product_details: '', budget_minor: budget, currency: cur, deliverable_count: count, deadline: '2026-12-30', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null,
  revision_allowance: 1, platforms: 'TikTok', total_count: 4, applicant_cap: null, applicant_count: 0, i_applied: false, i_saved: false });
const OPEN = [ob('00000000-0000-4000-8000-0000000000b1', 'Fits brief', 60000, 2, 'USD'), ob('00000000-0000-4000-8000-0000000000b2', 'Low brief', 40000, 2, 'USD'),
  ob('00000000-0000-4000-8000-0000000000b3', 'Euro brief', 90000, 1, 'EUR'), ob('00000000-0000-4000-8000-0000000000b4', 'Product brief', 0, 1, 'USD', 'product')];

async function open(b, hash, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: 'creator', name: 'Fixture Me' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = r.request().postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_creator_profile') return j(PROFILE(ME, true));
    if (fn === 'creator_profile') return j(PROFILE(C1, false));
    if (fn === 'my_rate_card') return j(o.card || CARD);
    if (fn === 'creator_rate_card') return j(CARD.items.slice(0, 1));
    if (fn === 'save_rate_card') {
      const items = JSON.parse(body).items;
      if (o.refuseSave) return j({ message: 'Choose what each price is for.' }, 400);
      return j({ items, kit: null });
    }
    if (fn === 'set_media_kit') {
      const a = JSON.parse(body);
      if (o.taken) return j({ message: 'That link is taken. Choose another.' }, 409);
      return j({ items: CARD.items, kit: { slug: a.kit_slug, public: a.make_public, show_rates: a.show_rates } });
    }
    if (fn === 'search_open_briefs') return j(OPEN);
    if (fn === 'my_workspaces') return j([]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'profiles') return j([{ id: ME, account_type: 'creator', display_name: 'Fixture Me' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(hash + ': ' + e.message));
  await p.goto(BASE + hash);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };

async function kit(b, slug, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};` + (o.off ? `window.CH_FEATURES={${o.off}:false};` : '') }));
  const reqs = []; let n = 0;
  await ctx.route(STUB + '/**', async r => {
    const req = r.request(); reqs.push({ url: req.url(), headers: req.headers(), body: req.postData() });
    if (o.failFirst && n++ === 0) return r.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o.kit === undefined ? null : o.kit) });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('kit: ' + e.message));
  await p.goto(ROOT + '/kit.html' + (slug == null ? '' : '?c=' + slug));
  await p.waitForSelector('#kit:not([data-kit-state="loading"])', { timeout: 8000 }).catch(() => {});
  return { ctx, p, reqs };
}
const KIT = { slug: 'fixture-bo', name: 'Fixture Bo', headline: 'Kitchen UGC', about: 'I film recipes.', niches: ['Food'], formats: ['Vertical video'], skills: ['Voiceover'],
  langs: ['English'], turn: 5, usage: ['30 days'], availability: 'limited', open_to_deals: true,
  portfolio: [{ title: 'Spec pasta reel', type: 'spec', format: 'Vertical video', brand: '', link: 'https://example.test/reel', result: '' }],
  record: { counted: 4, delivered: 4, on_time_pct: 100 }, reviews: { count: 2, average: 4.5 },
  rates: [{ deliverable: 'ugc_video', label: '', price_minor: 30000, currency: 'USD', unit: 'per_item', note: '' }], updated_at: '2026-12-05T10:00:00Z' };

(async () => {
  const b = await chromium.launch();
  try {
    // own profile: editor
    let s = await open(b, '#/profile');
    await s.p.waitForSelector('[data-rate-card] [data-rk-row]', { timeout: 10000 }).catch(() => {});
    ok(await s.p.locator('[data-rate-card] [data-rk-row]').count() === 2, 'own profile: Rate card lists the two saved prices');
    ok(await s.p.locator('[data-media-kit]').count() === 1 && /never shows your email, location, deal fees or contracts/.test(await s.p.locator('[data-media-kit]').innerText()), 'own profile: Media kit section says what is and is not public');
    ok(await s.p.locator('[data-rate-card]').evaluate(e => !!e.closest('#pfRoot')) && await s.p.locator('.pf-hero + [data-rk-host]').count() === 1, 'sits right under the profile header');
    ok((await s.p.locator('[data-rk-row="0"] [name="price"]').inputValue()) === '250', 'prices are shown in major units');
    await s.p.click('[data-rk-add]');
    ok(await s.p.locator('[data-rk-row]').count() === 3, 'Add a price adds a row');
    await s.p.selectOption('[data-rk-row="2"] [name="deliverable"]', 'other');
    await s.p.fill('[data-rk-row="2"] [name="label"]', 'Product photos');
    await s.p.click('[data-rk-save]');
    ok(/Enter a price for every row/.test(await s.p.locator('[data-rk-error]').innerText()) && !s.calls.includes('save_rate_card'), 'a row without a price is caught before saving');
    await s.p.fill('[data-rk-row="2"] [name="price"]', '90.5');
    await s.p.click('[data-rk-remove="1"]');
    ok(await s.p.locator('[data-rk-row]').count() === 2 && (await s.p.locator('[data-rk-row="1"] [name="label"]').inputValue()) === 'Product photos', 'Remove drops that row and keeps the others typed in');
    await s.p.click('[data-rk-save]');
    await s.p.waitForSelector('[data-rk-status]:has-text("Saved")', { timeout: 5000 }).catch(() => {});
    const sv = last(s, 'save_rate_card');
    ok(sv && sv.items.length === 2 && sv.items[0].price_minor === 25000 && sv.items[1].price_minor === 9050 && sv.items[1].deliverable === 'other' && sv.items[1].label === 'Product photos' && sv.items[1].currency === 'USD',
      'save sends the whole card in minor units', JSON.stringify(sv));
    ok(/Saved · 2 prices/.test(await s.p.locator('[data-rk-status]').innerText()), 'saved status');
    await s.p.fill('[data-kit-form] [name="slug"]', 'Fixture-Me');
    await s.p.check('[data-kit-form] [name="public"]');
    await s.p.click('[data-kit-save]');
    await s.p.waitForSelector('[data-kit-link]', { timeout: 5000 }).catch(() => {});
    const mk = last(s, 'set_media_kit');
    ok(mk && mk.make_public === true && mk.show_rates === false && mk.kit_slug === 'fixture-me', 'publishing calls set_media_kit; rates stay off unless ticked', JSON.stringify(mk));
    ok(/kit\.html\?c=fixture-me$/.test(await s.p.locator('[data-kit-link]').getAttribute('href')) && /Published/.test(await s.p.locator('[data-kit-status]').innerText()), 'shows the public link');
    ok(await s.p.locator('[data-rk-row]').count() === 2, 'saving the kit keeps the rate card rows');
    await s.ctx.close();

    s = await open(b, '#/profile', { refuseSave: true, taken: true });
    await s.p.waitForSelector('[data-rate-card] [data-rk-row]', { timeout: 10000 }).catch(() => {});
    await s.p.click('[data-rk-save]');
    await s.p.waitForSelector('[data-rk-error]:has-text("Choose")', { timeout: 5000 }).catch(() => {});
    ok(/Choose what each price is for/.test(await s.p.locator('[data-rk-error]').innerText()) && await s.p.locator('[data-rk-row]').count() === 2, 'a refused save shows the reason and keeps the rows');
    await s.p.fill('[data-kit-form] [name="slug"]', 'taken-link');
    await s.p.click('[data-kit-save]');
    await s.p.waitForSelector('[data-kit-error]:has-text("taken")', { timeout: 5000 }).catch(() => {});
    ok(/That link is taken/.test(await s.p.locator('[data-kit-error]').innerText()) && await s.p.locator('[data-kit-save]').isEnabled(), 'a taken link shows the reason and can be retried');
    await s.ctx.close();

    s = await open(b, '#/profile', { w: 390 });
    await s.p.waitForSelector('[data-rate-card] [data-rk-row]', { timeout: 10000 }).catch(() => {});
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px: no sideways scroll on the rate card');
    await s.ctx.close();

    // someone else's profile
    s = await open(b, '#/in/' + C1);
    await s.p.waitForSelector('[data-rate-view] .rk-list, [data-rate-view] [data-rk-error]', { timeout: 10000 }).catch(() => {});
    const rv = await s.p.locator('[data-rate-view]').innerText().catch(() => '');
    ok(/Rates/.test(rv) && /UGC video/.test(rv) && /\$250/.test(rv) && /each/.test(rv) && /agreed in the deal terms/.test(rv), 'another creator\'s profile: read-only rates', rv);
    ok(JSON.parse(s.bodies.find(x => x[0] === 'creator_rate_card')[1]).target === C1 && await s.p.locator('[data-rate-view] input').count() === 0, 'reads creator_rate_card for that creator; nothing editable');
    await s.ctx.close();

    // creator desk
    s = await open(b, '#/deal-room/live');
    await s.p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
    await s.p.waitForSelector('[data-rate-fits]', { timeout: 5000 }).catch(() => {});
    const fits = await s.p.locator('[data-live-open] li').evaluateAll(ls => ls.map(l => [l.querySelector('b').textContent, !!l.querySelector('[data-rate-fits]')]));
    ok(JSON.stringify(fits) === JSON.stringify([['Fits brief', true], ['Low brief', false], ['Euro brief', false], ['Product brief', false]]), 'Fits your rate: $300 per deliverable fits a $250 rate; $200 does not; other currency and product-only are not compared', JSON.stringify(fits));
    ok(s.calls.filter(f => f === 'my_rate_card').length === 1, 'the rate card is read once for the whole list');
    await s.ctx.close();

    // kit.html
    let k = await kit(b, 'Fixture-Bo', { kit: KIT });
    const kt = await k.p.locator('#kit').innerText();
    ok((await k.p.getAttribute('#kit', 'data-kit-state')) === 'ready' && /Fixture Bo/.test(kt) && /Kitchen UGC/.test(kt) && /I film recipes/.test(kt) && /Food/.test(kt) && /Voiceover/.test(kt), 'kit: public fields render', kt.slice(0, 200));
    ok(/100% on time/.test(kt) && /4\.5 of 5/.test(kt) && /\$300/.test(kt) && /Spec pasta reel/.test(kt) && /30 days/.test(kt), 'kit: record, reviews, rates, work and usage windows');
    ok(k.reqs.length === 1 && /\/rest\/v1\/rpc\/media_kit$/.test(k.reqs[0].url) && JSON.parse(k.reqs[0].body).kit_slug === 'fixture-bo', 'kit: one call to media_kit with the lower-cased link');
    ok(!k.reqs[0].headers.authorization || /sb_publishable_test/.test(k.reqs[0].headers.authorization), 'kit: anonymous (no user token)');
    ok((await k.p.locator('a[href="https://example.test/reel"]').getAttribute('rel')) === 'noopener nofollow ugc', 'kit: work links open safely');
    ok(await k.p.locator('#kit .ch-avatar').count() === 1 && await k.p.locator('img[src^="http"]').count() === 0, 'kit: image-system avatar, no remote images');
    ok(/Fixture Bo · Media kit/.test(await k.p.title()) && (await k.p.getAttribute('meta[name="robots"]', 'content')) === 'noindex', 'kit: title and noindex');
    ok(!(await k.p.evaluate(() => getComputedStyle(document.body).colorScheme || '')).includes('dark'), 'kit: light only');
    await k.ctx.close();

    k = await kit(b, 'fixture-bo', { kit: Object.assign({}, KIT, { rates: null, record: null, reviews: null, portfolio: [] }) });
    const k2 = await k.p.locator('#kit').innerText();
    ok(await k.p.locator('[data-kit-rates]').count() === 0 && /New on Creator Hub/.test(k2) && await k.p.locator('[data-kit-portfolio]').count() === 0, 'kit: no rates section when hidden; new-creator record note');
    await k.ctx.close();
    k = await kit(b, 'fixture-bo', { kit: null });
    ok((await k.p.getAttribute('#kit', 'data-kit-state')) === 'missing' && /not published/.test(await k.p.locator('#kit').innerText()), 'kit: unpublished or unknown link');
    await k.ctx.close();
    k = await kit(b, 'x');
    ok((await k.p.getAttribute('#kit', 'data-kit-state')) === 'missing' && k.reqs.length === 0, 'kit: a malformed link is not sent');
    await k.ctx.close();
    k = await kit(b, 'fixture-bo', { kit: KIT, failFirst: true, w: 390 });
    ok((await k.p.getAttribute('#kit', 'data-kit-state')) === 'error', 'kit: a failed load says so');
    await k.p.click('[data-kit-retry]');
    await k.p.waitForSelector('#kit[data-kit-state="ready"]', { timeout: 5000 }).catch(() => {});
    ok((await k.p.getAttribute('#kit', 'data-kit-state')) === 'ready' && !(await k.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'kit: Try again loads it; 390px has no sideways scroll');
    await k.ctx.close();
    s = await open(b, '#/profile', { off: 'rate_card' });
    await s.p.waitForSelector('#pfRoot .pf-hero', { timeout: 10000 }).catch(() => {});
    await s.p.waitForTimeout(500);
    ok(await s.p.locator('[data-rate-card], [data-media-kit]').count() === 0 && !s.calls.includes('my_rate_card'), 'feature switch off: no rate card or media kit sections');
    await s.ctx.close();
    s = await open(b, '#/deal-room/live', { off: 'rate_card' });
    await s.p.waitForSelector('[data-live-ready="desk"]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('[data-rate-fits]').count() === 0 && !(await s.p.locator('.rk-slot').first().isVisible().catch(() => false)), 'feature switch off: no Fits your rate tags');
    await s.ctx.close();
    k = await kit(b, 'fixture-bo', { kit: KIT, off: 'rate_card' });
    ok((await k.p.getAttribute('#kit', 'data-kit-state')) === 'missing' && k.reqs.length === 0, 'feature switch off: kit.html serves nothing and asks nothing');
    await k.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
