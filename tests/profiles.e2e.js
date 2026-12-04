/*
 * End-to-end checks for profiles, company pages and onboarding.
 *
 * Run from the repo root:
 *
 *   python3 -m http.server 8765 &   # serve the prototype
 *   node tests/profiles.e2e.js       # needs the `playwright` package
 *
 * Set BASE_URL to test another host. Exits non-zero on the first failed check.
 */

const { chromium } = require('playwright');

const signedIn = require('./helpers/signed-in'); // the app is locked until sign-in

const BASE = (process.env.BASE_URL || 'http://localhost:8765') + '/index.html';

let failures = 0;

function check(cond, msg) { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++; }

(async () => {

  const browser = await chromium.launch();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  await signedIn(ctx);

  const page = await ctx.newPage();

  const errors = [];

  page.on('pageerror', e => { errors.push(e.message); });

  const go = async (hash) => { await page.goto(BASE + hash); await page.waitForTimeout(250); };

  const setMode = async (m) => { await page.evaluate(m => setRole(m, true), m); };

  // Public creator profile

  await go('#/in/jules');

  check(await page.isVisible('#pfRoot .pf-name') && /#\/in\/jules$/.test(page.url()), 'creator profile route shows the profile page');

  check((await page.textContent('#pfRoot .pf-name')).includes('Jules Ferreira'), 'creator name renders');

  check(await page.locator('#pfRoot :text("Services & rates")').count() === 1, 'services & rates section renders');

  check(await page.locator('#pfRoot .verified').count() === 0, 'no verified badge on a profile');

  check((await page.textContent('#pfRoot')).includes('Identity not verified'), 'trust card states verification is not live');

  check(!(await page.textContent('#pfRoot')).match(/\d+% on-time/), 'no invented on-time percentage');


  // Unknown ids fall back cleanly

  await go('#/in/nobody');

  check((await page.textContent('#pfRoot')).includes('Profile not found'), 'unknown creator shows not-found state');

  await go('#/company/glowlab');

  check((await page.textContent('#pfRoot .pf-name')).trim() === 'GlowLab', 'company page renders');

  check(await page.locator('#pfDeals .pf-deal').count() >= 1, 'company page lists its open deals from CAMPAIGNS');


  // Directory and feed link into profiles

  await setMode('brand'); await go('#/creators');

  // Signed in, Find Creators is the shared database search (HC-05.06): no sample cards; real cards link to #/in/<uuid>.
  check(await page.locator('#view [data-creators-live]').count() === 1 && await page.locator('#view a[href="#/in/jules"]').count() === 0, 'Find Creators is the live search, no sample creator links');

  check(await page.locator('#view :text("✓ Verified")').count() === 0, 'Find Creators shows no fake verified pill');

  await go('#/feed');

  // Signed in, Home is the shared database feed (HC-06): no sample posts, so no sample author links.
  check(await page.locator('#view [data-feed-shared]').count() === 1 && await page.locator('#view article.post:not([data-live-post])').count() === 0, 'signed-in feed is the shared feed (no sample posts)');
  // The signed-out demo keeps sample posts whose authors link to profiles.
  {
    const demo = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await demo.route('https://*.supabase.co/**', r => r.abort());
    await demo.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const dp = await demo.newPage();
    await dp.goto(page.url().split('#')[0].replace(/index\.html.*$/, 'index.html') + '?demo=1#/feed'); await dp.waitForTimeout(600);
    check(await dp.locator('#view article.post a.pname[href^="#/in/"]').count() >= 1, 'demo feed post authors link to profiles');
    await demo.close();
  }


  // Onboarding: validation, publish, persistence

  await page.evaluate(() => localStorage.clear());

  await setMode('creator'); await go('#/join');

  await page.click('.ob-role >> nth=0');

  // The name is prefilled from the signed-in account; clear it to test empty basics.
  await page.fill('[data-f="name"]', '');

  await page.click('.ob-nav .pf-btn.primary');

  check(await page.locator('.ob-field.bad').count() === 2, 'empty basics are rejected with two field errors');

  await page.fill('[data-f="name"]', 'Robin Vale');

  await page.fill('[data-f="loc"]', 'Porto, Portugal');

  await page.click('.ob-pick button:text("skincare")').catch(() => {});

  await page.click('.ob-suggest');

  check((await page.inputValue('[data-f="headline"]')).length > 10, 'headline suggestion fills the field');

  check((await page.textContent('#obPreview')).includes('Robin Vale'), 'live preview updates while typing');

  await page.click('.ob-nav .pf-btn.primary');

  await page.click('.ob-pick button:text("skincare")');

  for (const s of ['Hook writing', 'Voiceover', 'Captioning']) await page.click('.ob-pick button:text("' + s + '")');

  await page.fill('[data-f="about"]', 'I film calm, natural-light skincare routines with one product and one honest result per video.');

  await page.click('.ob-nav .pf-btn.primary');

  await page.fill('[data-f="rate"]', '-5');

  await page.click('.ob-nav .pf-btn.primary');

  check(await page.locator('.ob-field.bad [data-f="rate"]').count() === 1, 'negative rate is rejected');

  await page.fill('[data-f="rate"]', '220');

  await page.fill('[data-f="turn"]', '5');

  await page.click('.ob-nav .pf-btn.primary');

  await page.fill('#ob-portfolio-0-title', 'Thirty days with one serum');

  await page.fill('#ob-portfolio-0-link', 'javascript:alert(1)');

  await page.click('.ob-nav .pf-btn.primary'); // to Experience & partners

  await page.click('.ob-nav .pf-btn.primary'); // publish

  await page.waitForTimeout(250);

  check(page.url().endsWith('#/profile'), 'publish lands on your profile');

  const own = await page.textContent('#pfRoot');

  check(own.includes('Robin Vale') && own.includes('$220'), 'published name and rate render on profile');

  check(await page.locator('#pfRoot a.pf-wk-link').count() === 0, 'non-http portfolio link is not rendered as a link');

  await page.reload(); await page.waitForTimeout(300);

  await setMode('creator'); await go('#/profile');

  check((await page.textContent('#pfRoot')).includes('Robin Vale'), 'profile persists after reload');

  await go('#/feed');

  // Home is a single column (HC-06.01): no side profile card; the profile lives on #/profile.
  check(await page.locator('#homeProfile, .feed-side').count() === 0, 'Home has no side profile column');

  // Edit keeps data

  await go('#/profile');

  await page.click('#pfRoot .pf-actions .pf-btn.primary');

  await page.waitForTimeout(200);

  check((await page.inputValue('[data-f="name"]')) === 'Robin Vale', 'edit profile pre-fills saved data');


  // Business onboarding creates a company page

  await setMode('brand'); await go('#/join');

  await page.evaluate(() => { ob = null; renderJoin(); });

  await page.click('.ob-role >> nth=1');

  await page.fill('[data-f="name"]', 'Sam Ortiz');

  await page.fill('[data-f="headline"]', 'Partnerships at Kiln & Clay');

  await page.click('.ob-nav .pf-btn.primary');

  await page.click('.ob-nav .pf-btn.primary');

  check(await page.locator('.ob-field.bad [data-f="company.name"]').count() === 1, 'company name is required');

  await page.fill('[data-f="company.name"]', 'Kiln & Clay');

  await page.click('.ob-nav .pf-btn.primary');

  await page.click('.ob-nav .pf-btn.primary');

  await page.click('.ob-nav .pf-btn.primary');

  await page.waitForTimeout(250);

  await go('#/company/kiln-and-clay');

  check((await page.textContent('#pfRoot .pf-name')).includes('Kiln & Clay'), 'business onboarding creates a company page');


  // XSS: profile text is escaped

  await page.evaluate(() => { const k = window.pfStoreKey ? window.pfStoreKey() : 'creatorhub.profile.v1'; const a = JSON.parse(localStorage.getItem(k)); a.creator.name = '<img src=x onerror=window.__x=1>'; 
localStorage.setItem(k, JSON.stringify(a)); });

  await setMode('creator'); await go('#/profile');

  check(await page.evaluate(() => !window.__x) && await page.locator('#pfRoot img[src="x"]').count() === 0, 'user text is escaped, not rendered as HTML');


  check(errors.length === 0, 'no new page errors (' + errors.join('; ') + ')');

  await browser.close();

  console.log(failures ? failures + ' check(s) failed' : 'All checks passed');

  process.exit(failures ? 1 : 0);

})();
