/* Creator profile on the shared database (HC-04.02-04.05), end to end, against the REAL Supabase project:
 *   creator  edits the profile in the #/join editor (basics, niches/skills, rate, turnaround, services,
 *            availability, listing, a portfolio piece with an uploaded image) and publishes it; the
 *            server stores, cleans and validates it; a fake image is refused by the byte check; the
 *            profile reloads from the account with the browser cache cleared
 *   brand    (in a deal with the creator) opens #/in/<creator> and sees the profile and image; the
 *            deal page links to it
 *   third    (unrelated account) gets "Profile not found" and no file link until the creator lists it
 *   anon     the RPC is refused; the signed-out demo still shows sample profiles
 * The creator's profile is restored at the end.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-profile.e2e.js [shots-dir]   (BASE_URL optional) */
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
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), third, admin };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third && C.admin, 'brand, creator, unrelated and admin test accounts present');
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

  let brand, creator, third, original = null;
  const stamp = 'p' + Date.now().toString(36);
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const inTen = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  async function next(p) { await p.locator('.ob-nav .pf-btn.primary').click(); await p.waitForTimeout(150); }
  async function chips(p, label, want) {
    const field = p.locator('.ob-field', { has: p.locator('label', { hasText: label }) }).first();
    const btns = field.locator('.ob-pick button');
    for (let i = 0; i < await btns.count(); i++) {
      const b = btns.nth(i), t = (await b.innerText()).trim(), on = /\bon\b/.test(await b.getAttribute('class') || '');
      if (on !== want.includes(t)) await b.click();
    }
  }
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const p = creator.p;
    original = (await rpc(creator, 'my_creator_profile')).data;
    ok(original && original.id === creator.me, 'creator: my_creator_profile returns the own profile', JSON.stringify(original).slice(0, 120));
    ok((await rpc(brand, 'my_creator_profile')).data === null, 'brand: business accounts have no creator profile');
    const name = original.name;

    // ---- creator edits the profile in the editor and publishes it ----
    await p.evaluate(() => { location.hash = '#/profile'; });
    await p.waitForFunction(() => window.ProfileLive && window.ProfileLive._state.loaded, null, { timeout: 20000 });
    ok(await p.evaluate(() => window.ProfileLive.enabled()), 'creator: profile is connected to the account');
    // ---- HC-04.01 onboarding: the steps come from the server ----
    const ob0 = original.onboarding;
    ok(ob0 && ob0.total === 4 && Array.isArray(ob0.steps) && ob0.steps.length === 4, 'server: my_creator_profile reports four onboarding steps', JSON.stringify(ob0));
    if (ob0 && !ob0.complete) {
      await p.waitForSelector('#pfRoot [data-pl-onboarding]', { timeout: 20000 });
      const card = await p.evaluate(() => { const c = document.querySelector('#pfRoot [data-pl-onboarding]'); return { v: c.getAttribute('data-pl-onboarding'), adds: c.querySelectorAll('[data-pl-step]').length, text: c.innerText }; });
      ok(card.v === ob0.done + '/4' && card.adds === 4 - ob0.done && /Finish your creator profile/.test(card.text), 'creator: onboarding card lists the missing steps with Add links', JSON.stringify(card));
      if (OUT) await p.screenshot({ path: path.join(OUT, 'creator-onboarding-card.png') });
      const firstMissing = ob0.steps.find(x => !x.done);
      await p.locator('#pfRoot [data-pl-step]').first().click();
      await p.waitForSelector('#joinRoot .ob-nav', { timeout: 10000 });
      const field = { 1: '[data-f="headline"]', 2: '[data-f="about"]', 3: '[data-f="rate"]', 4: '#ob-portfolio-0-title' }[firstMissing.step];
      ok(await p.evaluate(() => location.hash) === '#/join' && await p.locator(field).count() === 1, 'creator: Add opens the editor at the missing step ' + firstMissing.step);
      await p.evaluate(() => { location.hash = '#/profile'; });
    } else ok(true, 'creator: profile already complete before the run (card check skipped)');
    await p.evaluate(() => editProfile(1));
    await p.waitForSelector('[data-f="headline"]');
    await p.fill('[data-f="name"]', name);
    await p.fill('[data-f="headline"]', 'Skincare UGC creator ' + stamp);
    await p.fill('[data-f="loc"]', 'Austin, USA');
    await next(p);
    await chips(p, 'Niches', ['skincare', 'beauty']);
    await chips(p, 'Skills', ['Hook writing', 'Voiceover', 'Natural light']);
    await p.fill('[data-f="about"]', 'I film natural-light skincare routines that brands run as ads. ' + stamp);
    await next(p);
    await p.fill('[data-f="rate"]', '275');
    await p.fill('[data-f="turn"]', '4');
    await chips(p, 'Services you offer', ['UGC video', 'Hook variations']);
    await p.selectOption('[data-f="availability.status"]', 'limited');
    await p.fill('[data-f="availability.from"]', inTen);
    await p.fill('[data-f="availability.capacity"]', '99');
    await next(p);
    ok(/1 to 50/.test(await p.locator('.ob-field.bad').first().innerText().catch(() => '')), 'creator: capacity over 50 refused in the editor');
    await p.fill('[data-f="availability.capacity"]', '3');
    await p.fill('[data-f="availability.note"]', 'Two slots left ' + stamp);
    ok(await p.locator('[data-f="listed"]').count() === 1, 'creator: listing switch offered to the real account');
    await p.locator('[data-f="listed"]').setChecked(false);
    await next(p);
    // step 4: portfolio piece with a checked upload; a fake image is refused by the byte check.
    // Existing pieces (the account keeps one labelled test piece so it can apply to briefs) stay in the first slots.
    const K = (original.portfolio || []).length, F = K + 1;
    await p.fill('#ob-portfolio-' + K + '-title', 'Serum diary ' + stamp);
    await p.selectOption('#ob-portfolio-' + K + '-type', 'paid');
    await p.fill('#ob-portfolio-' + K + '-brand', 'Tidewell');
    ok(await p.locator('#ob-portfolio-' + K + '-deal').count() === 1 && await p.locator('#ob-portfolio-' + K + '-deal').inputValue() === '', 'HC-04.06 creator: paid piece asks where it was made (Off CreatorsHire by default)');
    await p.check('#ob-portfolio-' + K + '-attested');
    await p.fill('#ob-portfolio-' + K + '-link', 'www.tiktok.com/@creator/video/1');
    await p.setInputFiles('#ob-portfolio-' + K + '-file', { name: 'still-' + stamp + '.png', mimeType: 'image/png', buffer: PNG });
    await p.waitForSelector('[data-ob-media="' + K + '"] .ob-media-now', { timeout: 40000 });
    ok(/still-/.test(await p.innerText('[data-ob-media="' + K + '"] .ob-media-now')), 'creator: image uploaded, checked and attached');
    await p.setInputFiles('#ob-portfolio-' + F + '-file', { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('this is not a png ' + stamp) });
    await p.waitForSelector('#ob-portfolio-' + F + '-mstatus[data-bad]', { timeout: 40000 });
    ok(/rejected/i.test(await p.innerText('#ob-portfolio-' + F + '-mstatus')), 'creator: fake image rejected by the server byte check', await p.innerText('#ob-portfolio-' + F + '-mstatus'));
    await next(p);
    await next(p); // publish / save changes
    await p.waitForSelector('[data-pl-sync="saved"]', { timeout: 30000 });
    ok(true, 'creator: profile saved to the account');
    const s = (await rpc(creator, 'my_creator_profile')).data;
    ok(s.saved && s.headline === 'Skincare UGC creator ' + stamp, 'server: headline saved', s.headline);
    ok(s.rate === 275 && s.turn === 4, 'server: rate and turnaround saved', s.rate + '/' + s.turn);
    ok(JSON.stringify(s.niches) === '["skincare","beauty"]' && s.skills.length === 3, 'server: niches and skills saved', JSON.stringify(s.niches));
    ok(JSON.stringify(s.services) === '["UGC video","Hook variations"]', 'server: services saved', JSON.stringify(s.services));
    ok(s.availability.status === 'limited' && s.availability.capacity === 3 && s.availability.from === inTen && /Two slots/.test(s.availability.note), 'server: availability saved', JSON.stringify(s.availability));
    ok(s.listed === false, 'server: profile not listed');
    const mine = x => x.title === 'Serum diary ' + stamp;
    const piece = s.portfolio.find(mine) || {};
    ok(piece.title === 'Serum diary ' + stamp && piece.type === 'paid' && piece.brand === 'Tidewell', 'server: portfolio piece saved', JSON.stringify(piece).slice(0, 160));
    ok(piece.link === 'https://www.tiktok.com/@creator/video/1', 'server: link normalised to https', piece.link);
    ok(piece.media && piece.media.mime === 'image/png' && piece.media.path.indexOf(creator.me + '/') === 0, 'server: checked upload attached', JSON.stringify(piece.media));
    ok(s.portfolio.length === K + 1, 'server: piece with only a rejected file and no title not saved', s.portfolio.length);
    ok(piece.attested === true && piece.shown === true && !piece.deal, 'HC-04.06 server: off-platform paid piece shown because the creator confirmed the brand agreed', JSON.stringify({ a: piece.attested, s: piece.shown }));
    ok(s.onboarding && s.onboarding.complete === true && s.onboarding.done === 4 && !!s.onboarding.completed_at, 'HC-04.01 server: onboarding complete and stamped after the full profile', JSON.stringify(s.onboarding));
    await p.evaluate(() => { location.hash = '#/feed'; });
    await p.waitForTimeout(200);
    await p.evaluate(() => { location.hash = '#/profile'; });
    await p.waitForSelector('#pfRoot [data-pf-avail]', { timeout: 20000 });
    ok(await p.locator('[data-pl-onboarding]').count() === 0, 'creator: onboarding card gone once every step is done');

    // ---- the server, not the browser, is the source: clear the local cache and reload ----
    await p.evaluate(() => { localStorage.removeItem(pfStoreKey()); });
    await p.reload();
    await p.waitForFunction(() => window.ProfileLive && window.ProfileLive._state.loaded, null, { timeout: 20000 });
    await p.waitForSelector('[data-pf-avail="limited"]', { timeout: 20000 });
    const own = await p.evaluate(() => { const r = document.getElementById('pfRoot'); const img = r.querySelector('[data-pf-media="image/png"] img');
      return { text: r.innerText, src: img ? img.getAttribute('src') : '', loaded: img ? img.complete && img.naturalWidth > 0 : false }; });
    ok(own.text.indexOf('Skincare UGC creator ' + stamp) >= 0, 'creator: profile page reloads from the account');
    ok(/Limited availability from/.test(own.text) && /up to 3 videos a week/.test(own.text), 'creator: availability shown on the profile');
    ok(/Hook variations/.test(own.text) && /\$275/.test(own.text), 'creator: services and rate shown');
    ok(/\/storage\/v1\/object\/sign\/portfolio-media\//.test(own.src), 'creator: portfolio image served by a signed URL', own.src.slice(0, 80));
    await p.waitForFunction(() => { const i = document.querySelector('[data-pf-media="image/png"] img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 }).catch(() => {});
    ok(await p.evaluate(() => { const i = document.querySelector('[data-pf-media="image/png"] img'); return !!(i && i.naturalWidth > 0); }), 'creator: portfolio image loads');
    if (OUT) await p.locator('#pfRoot').screenshot({ path: path.join(OUT, 'creator-profile-1280.png') });

    // ---- server-side validation ----
    const bad = await rpc(creator, 'save_creator_profile', { profile: Object.assign({}, s, { availability: { status: 'limited', capacity: 99 } }) });
    ok(/between 1 and 50/.test(bad.error || ''), 'server: capacity over 50 refused', bad.error);
    const bad2 = await rpc(creator, 'save_creator_profile', { profile: Object.assign({}, s, { portfolio: [{ title: 'x', link: 'javascript:alert(1)' }] }) });
    ok(/web addresses/.test(bad2.error || ''), 'server: non-web link refused', bad2.error);
    const steal = await rpc(third, 'save_creator_profile', { profile: { name: 'Hijack' } });
    ok(/Only creator accounts/.test(steal.error || ''), 'server: business account cannot save a creator profile', steal.error);

    // ---- brand in a deal with the creator can open the profile; the unrelated account cannot ----
    await brand.p.evaluate(id => { location.hash = '#/in/' + id; }, creator.me);
    await brand.p.waitForSelector('[data-pl-public="ready"]', { timeout: 20000 });
    const bv = await brand.p.evaluate(() => document.getElementById('pfRoot').innerText);
    ok(bv.indexOf('Skincare UGC creator ' + stamp) >= 0 && /Limited availability/.test(bv), 'brand: sees the real profile with availability');
    ok(!/Invite to a deal|\+ Connect/.test(bv) && /Hiring desk/.test(bv), 'brand: no sample actions on a real profile');
    await brand.p.waitForFunction(() => { const i = document.querySelector('[data-pf-media="image/png"] img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 }).catch(() => {});
    ok(await brand.p.evaluate(() => { const i = document.querySelector('[data-pf-media="image/png"] img'); return !!(i && i.naturalWidth > 0); }), 'brand: portfolio image loads for the brand');
    ok((await brand.p.locator('[data-sample-note]').count()) === 0, 'brand: no sample note on a real profile');
    if (OUT) await brand.p.locator('#pfRoot').screenshot({ path: path.join(OUT, 'brand-view-1280.png') });
    // HC-04.06: without that confirmation the paid piece and its file are hidden from the brand; the creator sees it labelled
    const unconf = await rpc(creator, 'save_creator_profile', { profile: Object.assign({}, s, { portfolio: s.portfolio.map(x => Object.assign({}, x, { media: x.media ? x.media.id : '', attested: false })) }) });
    ok(!unconf.error && (unconf.data.portfolio.find(mine) || {}).shown === false, 'HC-04.06 server: unconfirmed paid piece hidden', unconf.error);
    const bh = (await rpc(brand, 'creator_profile', { target: creator.me })).data;
    const bf = await brand.p.evaluate(async path => { const r = await window.CH_AUTH.client.storage.from('portfolio-media').createSignedUrl(path, 60); return r.error ? 'error' : 'url'; }, piece.media.path);
    ok(bh && !bh.portfolio.some(mine) && bh.portfolio.length === K && bf === 'error', 'HC-04.06 brand: unconfirmed paid piece and its file are hidden', JSON.stringify({ n: bh && bh.portfolio.length, bf }));
    await p.evaluate(() => { localStorage.removeItem(pfStoreKey()); });
    await p.reload();
    await p.waitForFunction(() => window.ProfileLive && window.ProfileLive._state.loaded, null, { timeout: 20000 });
    await p.waitForSelector('#pfRoot [data-pf-hidden]', { timeout: 20000 });
    ok(/Only you can see this/.test(await p.innerText('#pfRoot [data-pf-hidden]')), 'HC-04.06 creator: hidden paid piece labelled on the own profile');
    const reconf = await rpc(creator, 'save_creator_profile', { profile: Object.assign({}, s, { portfolio: s.portfolio.map(x => Object.assign({}, x, { media: x.media ? x.media.id : '', attested: true })) }) });
    ok(!reconf.error && (reconf.data.portfolio.find(mine) || {}).shown === true, 'creator: confirmation restored', reconf.error);
    const deals = (await rpc(brand, 'my_deals')).data || [];
    const deal = deals.filter(d => d.creator_id === creator.me)[0];
    if (deal) {
      await brand.p.evaluate(() => { location.hash = '#/feed'; });
      await brand.p.waitForTimeout(200);
      await brand.p.evaluate(h => { location.hash = h; }, `#/deal-room/live/${deal.brief_id}/${deal.creator_id}`);
      await brand.p.waitForSelector('[data-live-creator-profile]', { timeout: 30000 });
      ok((await brand.p.getAttribute('[data-live-creator-profile]', 'href')) === '#/in/' + creator.me, 'brand: deal page links to the creator profile');
    } else ok(false, 'brand: has a deal with the creator');

    await third.p.evaluate(id => { location.hash = '#/in/' + id; }, creator.me);
    await third.p.waitForSelector('[data-pl-public="error"]', { timeout: 20000 });
    ok(/Profile not found/.test(await third.p.innerText('#pfRoot')), 'third: unlisted profile not found');
    const tr = await rpc(third, 'creator_profile', { target: creator.me });
    ok(tr.error && /Profile not found/.test(tr.error), 'third: server refuses the profile', tr.error);
    const ts = await third.p.evaluate(async path => { const r = await window.CH_AUTH.client.storage.from('portfolio-media').createSignedUrl(path, 60); return r.error ? 'error' : 'url'; }, piece.media.path);
    ok(ts === 'error', 'third: cannot get a link to the portfolio file', ts);
    // listing opens it to any signed-in account
    const listed = await rpc(creator, 'save_creator_profile', { profile: Object.assign({}, s, { listed: true, services: s.services, portfolio: s.portfolio.map(x => Object.assign({}, x, { media: x.media ? x.media.id : '' })) }) });
    ok(!listed.error && listed.data.listed === true, 'creator: listed the profile', listed.error);
    await third.p.evaluate(() => { location.hash = '#/feed'; });
    await third.p.waitForTimeout(200);
    await third.p.evaluate(id => { location.hash = '#/in/' + id; }, creator.me);
    await third.p.waitForSelector('[data-pl-public="ready"]', { timeout: 20000 });
    ok(true, 'third: listed profile opens');

    // ---- anonymous visitors get nothing ----
    const anon = await p.evaluate(async id => {
      const c = window.CH_AUTH_CONFIG;
      const r = await fetch(c.url + '/rest/v1/rpc/creator_profile', { method: 'POST', headers: { apikey: c.publishableKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ target: id }) });
      return r.status;
    }, creator.me);
    ok(anon === 401 || anon === 403 || anon === 404, 'anonymous: profile RPC refused', anon);

    // ---- signed-out demo unchanged ----
    const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await dctx.route('**/fonts.g*/**', r => r.abort());
    await dctx.route('https://*.supabase.co/**', r => r.abort());
    await dctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const dp = await dctx.newPage();
    dp.on('pageerror', e => errs.push('demo pageerror: ' + e.message));
    await dp.goto(BASE + '/index.html?demo=1#/in/jules');
    await dp.waitForSelector('#pfRoot .pf-creator', { timeout: 20000 });
    await dp.goto(BASE + '/index.html?demo=1#/join');
    await dp.waitForTimeout(400);
    await dp.evaluate(() => { obStart('creator', 4); renderJoin(); });
    ok(await dp.locator('input[type=file]').count() === 0 && /isn’t part of the prototype/.test(await dp.innerText('#joinRoot')), 'demo: editor has no uploads and keeps its browser-only note');
    await dp.goto(BASE + '/index.html?demo=1#/in/jules');
    await dp.waitForSelector('#pfRoot .pf-creator', { timeout: 20000 });
    ok(await dp.evaluate(() => !!window.ProfileLive && !window.ProfileLive.enabled()), 'demo: profile stays on sample data');
    ok(/Jules/.test(await dp.innerText('#pfRoot')), 'demo: sample creator profile still renders');
    await dctx.close();

    // ---- phone width ----
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => { location.hash = '#/feed'; });
    await p.waitForTimeout(200);
    await p.evaluate(() => { location.hash = '#/profile'; });
    await p.waitForSelector('[data-pf-avail]', { timeout: 20000 });
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 392, 'creator: profile has no horizontal scroll at 390 px', w);
    if (OUT) await p.screenshot({ path: path.join(OUT, 'creator-profile-390.png'), fullPage: true });
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    // restore the creator's profile as it was before the run
    try {
      if (creator && original) {
        const back = { name: original.name, headline: original.headline, about: original.about, loc: original.loc, listed: !!original.listed,
          pron: original.pron, niches: original.niches, skills: original.skills, formats: original.formats, services: original.services, langs: original.langs,
          rate: original.rate, turn: original.turn, usage: original.usage, openTo: original.openTo, availability: original.availability,
          portfolio: (original.portfolio || []).map(x => Object.assign({}, x, { media: x.media ? x.media.id : '' })), exp: original.exp, partners: original.partners };
        const r = await rpc(creator, 'save_creator_profile', { profile: back });
        ok(!r.error, 'cleanup: creator profile restored', r.error);
        await creator.p.evaluate(() => window.CH_AUTH.client.functions.invoke('portfolio-media', { body: { action: 'purge' } }));
      }
    } catch (e) { ok(false, 'cleanup', e.message); }
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
