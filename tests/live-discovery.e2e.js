/* Find creators on the shared database (HC-05.06/05.07 search and filters, HC-05.09 comparison,
 * HC-05.10 shortlists), end to end against the REAL Supabase project:
 *   creator  is listed for the run (only that flag changes; the full profile is restored at the end);
 *            creator search is refused for a creator account and the screen points to Find Deals
 *   brand    finds the creator on #/creators by name, filters narrow and widen the results, the card
 *            links to #/in/<id>; creates a team shortlist, saves the creator with a note, deletes it;
 *            compare_creators() returns only creators (a business id is left out) with the real deal
 *            count; after the creator is unlisted again, search no longer returns them
 *   third    (unrelated business) also finds the listed creator, but cannot read or change the brand's
 *            shortlists
 * The test project has a single creator, so two-to-four creator tables and paging are covered by
 * tests/creators-live.e2e.js (fixtures) and creator-shortlists.dbtest.cjs.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-discovery.e2e.js [shots-dir]   (BASE_URL optional) */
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
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'brand, creator and unrelated test accounts present');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    p.on('dialog', d => d.accept());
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
  const ready = p => p.waitForSelector('[data-creators-live][data-cl-ready="1"], [data-cl-creator]', { timeout: 30000 });
  async function go(p, h) { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(300); await ready(p); }
  // Every filter step waits for its own search_creators answer, then for the redraw.
  let lastBody = '';
  async function searched(p, action) {
    const resp = p.waitForResponse(r => /\/rpc\/search_creators/.test(r.url()), { timeout: 30000 });
    await action();
    const r = await resp; lastBody = r.request().postData() || '';
    await p.waitForFunction(() => { const b = document.querySelector('[data-creators-live]'); return b && b.getAttribute('data-cl-ready') === '1'; }, null, { timeout: 30000 });
  }
  async function searchFor(p, q) { await searched(p, async () => { await p.fill('#clQ', q); await p.locator('[data-cl-form] button[type=submit]').click(); }); }
  const pick = (p, sel, v) => searched(p, () => p.selectOption(sel, v));
  const card = (p, id) => p.locator(`[data-cl-card="${id}"]`).count();

  let brand, creator, third, original = null, back = null, listId = null;
  const stamp = 'E2E SL ' + Date.now().toString(36);
  try {
    creator = await session('creator');
    original = (await rpc(creator, 'my_creator_profile')).data;
    ok(original && original.id === creator.me, 'creator: own profile read before the run');
    back = { name: original.name, headline: original.headline, about: original.about, loc: original.loc, listed: !!original.listed,
      pron: original.pron, niches: original.niches, skills: original.skills, formats: original.formats, services: original.services, langs: original.langs,
      rate: original.rate, turn: original.turn, usage: original.usage, openTo: original.openTo, availability: original.availability,
      portfolio: (original.portfolio || []).map(x => Object.assign({}, x, { media: x.media ? x.media.id : '' })), exp: original.exp, partners: original.partners };
    let r = await rpc(creator, 'save_creator_profile', { profile: Object.assign({}, back, { listed: true }) });
    ok(!r.error && (await rpc(creator, 'my_creator_profile')).data.listed === true, 'creator: listed for the run', r.error);
    r = await rpc(creator, 'search_creators', {});
    ok(/business accounts/.test(r.error || ''), 'creator: search refused for a creator account', r.error);
    await go(creator.p, '#/creators');
    ok(await creator.p.locator('[data-cl-creator] a[href="#/campaigns"]').count() === 1, 'creator: #/creators points to Find Deals');
    r = await creator.p.evaluate(async () => { const x = await window.CH_AUTH.client.from('org_shortlist_entries').select('*'); return { n: (x.data || []).length, e: x.error && x.error.message }; });
    ok(r.n === 0 && !r.e, 'creator: cannot see who shortlisted them', JSON.stringify(r));

    brand = await session('brand');
    await go(brand.p, '#/creators');
    ok(await brand.p.locator('#view h1').innerText() === 'Find creators' && await brand.p.locator('[data-sample-note]').count() === 0, 'brand: live Find creators, no sample note');
    await searched(brand.p, () => brand.p.locator('#clOpen').uncheck());
    await searchFor(brand.p, original.name);
    ok(await card(brand.p, creator.me) === 1, 'brand: finds the listed creator by name');
    ok(await brand.p.locator(`[data-cl-card="${creator.me}"] a[href="#/in/${creator.me}"]`).count() === 1, 'brand: card links to the profile');
    if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'find-creators-1280.png'), fullPage: true });
    if ((original.niches || []).length) {
      await pick(brand.p, '#clNiche', original.niches[0]);
      ok(await card(brand.p, creator.me) === 1, 'brand: niche filter keeps the creator (' + original.niches[0] + ')');
      await pick(brand.p, '#clNiche', '');
    }
    await searchFor(brand.p, original.name + ' zz-no-such-creator');
    ok(await card(brand.p, creator.me) === 0 && await brand.p.locator('[data-cl-empty]').count() === 1, 'brand: a non-matching search shows the empty state');
    await searchFor(brand.p, original.name);
    if (Number(original.rate) > 1) {
      await brand.p.fill('#clRate', String(Number(original.rate) - 1)); await searchFor(brand.p, original.name);
      ok(await card(brand.p, creator.me) === 0, 'brand: rate cap below the creator\'s rate leaves them out');
      await brand.p.fill('#clRate', String(original.rate)); await searchFor(brand.p, original.name);
      ok(await card(brand.p, creator.me) === 1, 'brand: rate cap at the creator\'s rate keeps them');
      await brand.p.fill('#clRate', '');
    }
    const st = (original.availability && original.availability.status) || 'available';
    const other = st === 'unavailable' ? 'available' : 'unavailable';
    await pick(brand.p, '#clAvail', other);
    ok(await card(brand.p, creator.me) === 0, 'brand: availability ' + other + ' leaves the creator out', lastBody);
    await pick(brand.p, '#clAvail', st);
    ok(await card(brand.p, creator.me) === 1, 'brand: availability ' + st + ' keeps the creator', lastBody);
    await pick(brand.p, '#clAvail', '');

    // compare
    await brand.p.locator(`[data-cl-card="${creator.me}"] [data-cl-cmp]`).check();
    ok(await brand.p.locator('[data-cl-docompare]').isDisabled(), 'brand: one picked, compare waits for a second creator');
    r = await rpc(brand, 'compare_creators', { target_creators: [creator.me, brand.me] });
    ok(!r.error && r.data.length === 1 && r.data[0].creator_id === creator.me, 'brand: compare leaves non-creators out', r.error || JSON.stringify(r.data).slice(0, 120));
    ok(r.data && r.data[0] && r.data[0].deals_with_us >= 1 && r.data[0].rate === (original.rate == null ? null : Number(original.rate)), 'brand: compare shows the rate and the real signed deals with the brand', JSON.stringify(r.data && r.data[0] && { d: r.data[0].deals_with_us, rate: r.data[0].rate }));
    r = await rpc(brand, 'compare_creators', { target_creators: [creator.me] });
    ok(/two to four/.test(r.error || ''), 'brand: compare needs two to four', r.error);

    // shortlists
    const org = await brand.p.evaluate(() => window.CreatorsLive.state().org);
    ok(!!org, 'brand: an organization is selected for shortlists');
    if (await brand.p.locator('#clNewList').count()) {
      await brand.p.fill('#clNewList', stamp); await brand.p.locator('[data-cl-newlist] button').click();
      await brand.p.waitForFunction(() => /created/.test(document.querySelector('[data-cl-msg]').textContent), null, { timeout: 30000 });
      listId = await brand.p.evaluate(() => window.CreatorsLive.state().list);
      ok(!!listId, 'brand: shortlist created');
      await brand.p.locator(`[data-cl-add="${creator.me}"]`).click();
      await brand.p.waitForSelector(`[data-cl-entry="${creator.me}"]`, { timeout: 30000 });
      await brand.p.fill(`[data-cl-note="${creator.me}"]`, 'Strong hooks');
      await brand.p.locator(`[data-cl-savenote="${creator.me}"]`).click();
      await brand.p.waitForFunction(() => /Note saved/.test(document.querySelector('[data-cl-msg]').textContent), null, { timeout: 30000 });
      r = await rpc(brand, 'org_shortlists', { target_org: org });
      const l = (r.data || []).find(x => x.id === listId);
      ok(l && l.entries.length === 1 && l.entries[0].note === 'Strong hooks' && l.entries[0].visible, 'brand: saved with a note on the server', r.error);
    } else ok(false, 'brand: can edit shortlists', 'no create form');

    third = await session('third');
    r = await rpc(third, 'search_creators', { search_text: original.name, open_only: false });
    ok(!r.error && (r.data || []).some(x => x.creator_id === creator.me), 'third: an unrelated business also finds a listed creator', r.error);
    r = await rpc(third, 'org_shortlists', { target_org: org });
    ok(/Organization not found/.test(r.error || ''), 'third: cannot read the brand\'s shortlists', r.error);
    if (listId) {
      r = await rpc(third, 'shortlist_creator', { target_list: listId, target_creator: creator.me, entry_note: 'x' });
      ok(/Shortlist not found/.test(r.error || ''), 'third: cannot change the brand\'s shortlist', r.error);
      r = await rpc(third, 'delete_shortlist', { target_list: listId });
      ok(/Shortlist not found/.test(r.error || ''), 'third: cannot delete it', r.error);
    }
    r = await rpc(creator, 'create_shortlist', { target_org: org, list_name: 'nope' });
    ok(/Organization not found/.test(r.error || ''), 'creator: cannot create a shortlist for the brand', r.error);

    if (listId) {
      await brand.p.locator('[data-cl-dellist]').click();
      await brand.p.waitForFunction(() => /deleted/.test(document.querySelector('[data-cl-msg]').textContent), null, { timeout: 30000 });
      r = await rpc(brand, 'org_shortlists', { target_org: org });
      ok(!(r.data || []).some(x => x.id === listId), 'brand: shortlist deleted');
      if (!(r.data || []).some(x => x.id === listId)) listId = null;
    }
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    try {
      if (brand && listId) await rpc(brand, 'delete_shortlist', { target_list: listId });
      if (creator && back) {
        const r = await rpc(creator, 'save_creator_profile', { profile: back });
        const now = (await rpc(creator, 'my_creator_profile')).data;
        ok(!r.error && now && !!now.listed === !!original.listed && now.name === original.name && JSON.stringify(now.niches) === JSON.stringify(original.niches) && now.rate === original.rate, 'cleanup: creator profile restored', r.error);
        if (brand && !original.listed) {
          const s = await rpc(brand, 'search_creators', { search_text: original.name, open_only: false });
          ok(!s.error && !(s.data || []).some(x => x.creator_id === creator.me), 'brand: unlisted again, the creator is no longer in search', s.error);
        }
      }
    } catch (e) { ok(false, 'cleanup', e.message); }
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
