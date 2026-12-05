/* Phase 1 pricing (case study): creators apply and handshake free;
   businesses get a Founding Cohort (first 5 hires free). Phase 2 plans
   are listed as coming later and are not for sale.
   Run: python3 -m http.server 8765 &  then  node tests/plans.e2e.js [shotsDir] */
const { chromium } = require('playwright');
const path = require('path');
const signedIn = require('./helpers/signed-in');
const BASE = (process.env.BASE_URL || 'http://localhost:8765') + '/index.html';
const OUT = process.argv[2] || '';
const vendor = path.join(__dirname, '../js/vendor/supabase-js-2.119.0.min.js');
let fails = 0;
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

async function stub(ctx) {
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ path: vendor, contentType: 'text/javascript' }));
  await ctx.route('https://fonts.**/**', r => r.abort());
}

(async () => {
  const b = await chromium.launch();
  for (const w of [1280, 768, 390]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
    await stub(ctx);
    await signedIn(ctx, { role: 'creator' });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#/plans');
    await p.waitForTimeout(800);
    let t = await p.textContent('body');
    check(/100% free in Phase 1/.test(t) && /Digital Handshake/.test(t), w + ' plans page: creators free in Phase 1');
    check(/Creator Premium/.test(t) && /Coming later \(month 4\+\)/.test(t), w + ' plans page lists Creator Premium as coming later');
    check(/Nothing is for sale in Phase 1/.test(t), w + ' nothing for sale copy');
    // Competitor-study item 5: Premium never sells application placement or pitches; applying is always free.
    check(!/priority application|application placement|pitch credit|priority pitch/i.test(t), w + ' no paid placement or pitch credits in Creator Premium');
    check(/Applying to briefs is always free/.test(t) && /Apply to every open brief, always free/.test(t), w + ' applying stated as always free');
    check(/never changes where your applications appear/.test(t), w + ' Premium never changes application order');
    check(!/waitlist/i.test(t), w + ' no waitlist copy');
    check(!/\$149|\$249|\$29/.test(t), w + ' no old price points');
    check(await p.locator('[data-pro-upgrade], [data-plan-upgrade], [data-pro-join]').count() === 0, w + ' no upgrade/buy buttons');
    check(await p.evaluate(() => document.documentElement.scrollWidth) <= w, w + ' no horizontal scroll');
    if (OUT) await p.screenshot({ path: OUT + '/phase1-plans-creator-' + w + '.png', fullPage: true });
    check(await p.evaluate(() => Plans.canApply()) === true, w + ' creator can apply');
    check(await p.evaluate(() => Plans.applyBlockReason()) == null, w + ' no apply block reason');
    await p.goto(BASE + '#/campaigns');
    await p.waitForTimeout(600);
    const id = await p.evaluate(() => (Market.briefs().find(x => x.status !== 'closed') || {}).id);
    check(!!id, w + ' an open brief exists');
    await p.goto(BASE + '#/campaigns/' + id);
    await p.waitForTimeout(600);
    t = await p.textContent('body');
    check(await p.locator('#fdApply').count() === 1, w + ' brief shows apply form');
    check(!/Applying is part of Creator Pro/.test(t) && !/Apply with Pro/.test(t), w + ' no Pro apply paywall');
    if (OUT && w !== 768) await p.screenshot({ path: OUT + '/phase1-brief-apply-' + w + '.png' });
    check(errs.length === 0, w + ' no page errors ' + JSON.stringify(errs.slice(0, 2)));
    await ctx.close();
  }

  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await stub(ctx);
    await signedIn(ctx, { role: 'business' });
    // Signed-in accounts read hires from the server (HC-16.03); the stub answers like it.
    let serverRow = { org_id: 'org-1', org_name: 'Test Co', hires_used: 2, free_hires: 5, remaining: 3 };
    await ctx.route('**/rest/v1/rpc/my_hire_allowances', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([serverRow]) }));
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#/plans');
    await p.waitForTimeout(800);
    let t = await p.textContent('body');
    check(/Founding Cohort/.test(t) && /first 5 hires are free/.test(t), 'business plans: Founding Cohort');
    check(/Business (&|and|&amp;) Agency workspace/.test(t) && /Coming later \(month 4\+\)/.test(t), 'business plans: workspace coming later');
    check(!/\$149|\$249|first brief is free/i.test(t), 'business plans: no old $149 copy');
    check(await p.locator('[data-plan-upgrade]').count() === 0, 'business plans: no upgrade buttons');
    if (OUT) await p.screenshot({ path: OUT + '/phase1-plans-business-1280.png', fullPage: true });
    const before = await p.evaluate(() => ({
      cap: Plans.FOUNDING_COHORT_HIRE_CAP,
      canHire: Plans.canHire(),
      canPost: Plans.canPostBrief(),
      hires: Plans.hiresCount(),
      rem: Plans.getPlan().foundingHiresRemaining
    }));
    check(before.cap === 5, 'hire cap constant is 5');
    check(before.canHire === true && before.canPost === true && before.hires < 5, 'business under cap can post and hire ' + JSON.stringify(before));
    const server = await p.evaluate(() => ({ hires: Plans.getPlan().hires, source: Plans.getPlan().hireSource, rem: Plans.getPlan().foundingHiresRemaining }));
    check(server.source === 'server' && server.hires === 2 && server.rem === 3, 'signed-in business: hires come from the server ' + JSON.stringify(server));
    check(/2 of 5/.test(await p.textContent('[data-hire-source]')), 'plans page shows the server count');
    // Browser-local deals never move the server count; the server reaching the cap blocks.
    serverRow = { org_id: 'org-1', org_name: 'Test Co', hires_used: 5, free_hires: 5, remaining: 0 };
    const after = await p.evaluate(async () => {
      const S = CCStore;
      for (let i = 0; i < 5; i++) {
        const d = S.newDeal({
          title: 'Cap test ' + i,
          origin: 'offer',
          businessName: 'Test Co',
          businessLocal: true,
          creatorName: 'Cap Creator ' + i
        });
        S.propose(d, { rate: 100, videos: 1 }, 'business', false);
        S.accept(d, 'creator');
        S.state.deals.unshift(d);
      }
      S.save();
      Plans.refreshServerAllowance();
      for (let i = 0; i < 40 && Plans.getPlan().hires !== 5; i++) await new Promise(r => setTimeout(r, 50));
      return {
        hires: Plans.getPlan().hires,
        canHire: Plans.canHire(),
        canPost: Plans.canPostBrief(),
        reason: Plans.hireBlockReason()
      };
    });
    check(after.hires >= 5 && after.canHire === false && after.canPost === false, 'at cap, post and hire blocked ' + JSON.stringify(after));
    check(/coming later/i.test(after.reason || '') && /not for sale/i.test(after.reason || ''), 'cap message is coming-later, not a buy path');
    await p.goto(BASE + '#/brief/write');
    await p.waitForTimeout(600);
    t = await p.textContent('body');
    check(/coming later \(month 4\+\)/i.test(t) && /not for sale/i.test(t), 'post-brief surface explains the cap');
    check(errs.length === 0, 'business no page errors ' + JSON.stringify(errs.slice(0, 2)));
    await ctx.close();
  }

  await b.close();
  console.log('fails', fails);
  process.exit(fails ? 1 : 0);
})();
