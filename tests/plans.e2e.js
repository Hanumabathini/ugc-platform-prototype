/* Creator plan split (founder decision 2026-12-03): Free = community, Pro = brand work.
   Run: python3 -m http.server 8765 &  then  node tests/plans.e2e.js [shotsDir] */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in');
const BASE = (process.env.BASE_URL || 'http://localhost:8765') + '/index.html';
const OUT = process.argv[2] || '';
let fails = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  for (const w of [1280, 768, 390]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
    /* The page loads supabase-js from a CDN; serve the repo's pinned copy so the test runs offline. */
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ path: require('path').join(__dirname, '../js/vendor/supabase-js-2.119.0.min.js'), contentType: 'text/javascript' }));
    await ctx.route('https://fonts.**/**', r => r.abort());
    await signedIn(ctx, { role: 'creator' });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#/plans'); await p.waitForTimeout(800);
    let t = await p.textContent('body');
    check(/Creator Pro is where you apply/.test(t), w + ' plans page explains the split');
    check(/Proposed price, not final/.test(t), w + ' Pro price labelled proposed');
    check(!/waitlist/i.test(t), w + ' no waitlist copy');
    check(await p.evaluate(() => document.documentElement.scrollWidth) <= w, w + ' no horizontal scroll');
    if (OUT) await p.screenshot({ path: OUT + '/v2-plans-creator-' + w + '.png', fullPage: true });
    check(await p.evaluate(() => Plans.canApply()) === false, w + ' Free cannot apply');
    await p.goto(BASE + '#/campaigns'); await p.waitForTimeout(600);
    const id = await p.evaluate(() => (Market.briefs().find(x => x.status !== 'closed') || {}).id);
    await p.goto(BASE + '#/campaigns/' + id); await p.waitForTimeout(600);
    t = await p.textContent('body');
    check(/Applying is part of Creator Pro/.test(t) && await p.locator('#fdApply').count() === 0, w + ' brief shows Pro path instead of apply form');
    if (OUT && w !== 768) await p.screenshot({ path: OUT + '/v2-brief-free-' + w + '.png' });
    await p.goto(BASE + '#/plans'); await p.waitForTimeout(600);
    await p.click('[data-pro-upgrade]'); await p.waitForTimeout(400);
    check(await p.evaluate(() => Plans.canApply()) === true, w + ' preview Pro allows applying');
    check(/Previewing Creator Pro/.test(await p.textContent('body')), w + ' preview copy shown');
    await p.goto(BASE + '#/campaigns/' + id); await p.waitForTimeout(600);
    check(await p.locator('#fdApply').count() === 1, w + ' Pro sees apply form');
    await p.goto(BASE + '#/plans'); await p.waitForTimeout(500);
    await p.click('[data-pro-cancel]'); await p.waitForTimeout(300);
    check(await p.evaluate(() => Plans.getPlan().tier) === 'free', w + ' switch back to Free');
    check(errs.length === 0, w + ' no page errors ' + JSON.stringify(errs.slice(0, 2)));
    await ctx.close();
  }
  await b.close(); console.log('fails', fails); process.exit(fails ? 1 : 0);
})();
