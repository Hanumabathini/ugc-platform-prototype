/* "At a glance" dashboard (top of the Deal Room): both layouts at 390/768/1280,
 * empty account and an account with deal records. Local only, fictional data.
 * Serve the repo: python3 -m http.server 8765 ; run: node tests/dashboard.e2e.js
 * SHOTS=dir saves screenshots. */
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const signedIn = require('./helpers/signed-in.js');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0;
function check(ok, name) { if (ok) pass++; else { fail++; console.log('FAIL', name); } }

/* Deal records at different stages, created through the store's own rules. */
function seed() {
  const S = window.CCStore, today = S.today();
  const terms = (fee, deadline, extra) => Object.assign(window.CCDeals.emptyTerms(), { deliverables: '2 videos', feeCents: fee, deadline, usageMonths: 6 }, extra || {});
  const mk = (title, o) => { const d = S.newDeal(Object.assign({ title, creatorName: 'Jules Rivera', businessName: 'Glow Lab', creatorLocal: true, businessLocal: true }, o)); S.state.deals.push(d); return d; };
  let d = mk('Fragrance-free routine, day 1 and day 14');
  S.propose(d, terms(90000, S.addDays(today, 5)), 'business'); S.accept(d, 'creator');
  d = mk('Small-space morning routine');
  S.propose(d, terms(60000, S.addDays(today, 12), { }), 'business'); S.accept(d, 'creator');
  d.drafts.push({ n: 1, ref: 'cut-1', note: '', submittedOn: today, status: 'pending', decidedOn: '', feedback: '', outOfScope: false });
  S.log(d, 'creator', 'Submitted draft 1');
  d = mk('Travel charger, one week on the road');
  S.propose(d, terms(120000, S.addDays(today, -10)), 'business'); S.accept(d, 'creator');
  d.drafts.push({ n: 1, ref: 'final', note: '', submittedOn: S.addDays(today, -12), status: 'approved', decidedOn: S.addDays(today, -8), feedback: '', outOfScope: false });
  d.invoices.push({ id: S.uid('inv'), number: 'CH-0001', kind: 'final', amountCents: 120000, taxBp: 0, taxCents: 0, lines: [], billTo: '', poRef: '', deliveredOn: S.addDays(today, -8), issuedOn: S.addDays(today, -8), dueOn: S.addDays(today, -1), reportedOn: '', reportedRef: '', confirmedOn: '', chase: [] });
  d = mk('Vitamin C diary, day 1 / 7 / 30', { origin: 'application' });
  S.propose(d, terms(45000, S.addDays(today, 20)), 'creator');
  S.save();
}

(async () => {
  const browser = await chromium.launch();
  for (const seeded of [false, true]) {
    for (const role of ['business', 'creator']) {
      for (const width of [390, 768, 1280]) {
        const tag = `${seeded ? 'seeded' : 'empty'} ${role} ${width}`;
        const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
        await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
        await signedIn(ctx, { role, name: role === 'business' ? 'Glow Lab' : 'Jules Rivera' });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
        await page.goto(BASE + '/index.html#/deal-room');
        await page.waitForFunction(() => window.CCStore && window.CCStore.accountId() && window.CH_route);
        if (seeded) { await page.evaluate(seed); await page.evaluate(() => window.CH_route(true)); }
        const go = async (hash) => { await page.evaluate(h => { if (location.hash === h) window.CH_route(true); else location.hash = h; }, hash); await page.waitForFunction(h => location.hash === h, hash); await page.waitForTimeout(120); };
        const common = async (pg) => page.evaluate((pg) => {
          const qa = s => Array.from(document.querySelectorAll(s));
          const overflow = qa('.dr-page, .dr-page *').filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > document.documentElement.clientWidth + 1 && !e.closest('.dash-table-wrap, .dr-tabs ul'); }).map(e => e.className).slice(0, 3);
          return { tabs: qa('.dr-tabs a').length, current: (document.querySelector('.dr-tabs a[aria-current="page"]') || {}).textContent || '',
            page: (document.querySelector('.dr-page') || {}).getAttribute ? document.querySelector('.dr-page').getAttribute('data-dr-page') : '',
            overflow, docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
        }, pg);
        const pageCheck = async (pg, label) => {
          const c = await common(pg);
          check(c.tabs === 6, `${tag} ${pg}: six Deal Room tabs`);
          check(c.page === pg && c.current.startsWith(label), `${tag} ${pg}: tab marked current (${c.current})`);
          check(!c.docOverflow && !c.overflow.length, `${tag} ${pg}: no horizontal overflow ${c.overflow}`);
        };

        // Overview
        await page.locator('#dashRoot').waitFor({ state: 'visible' });
        await pageCheck('overview', 'Overview');
        const r = await page.evaluate(() => {
          const q = s => document.querySelector(s), qa = s => Array.from(document.querySelectorAll(s));
          const dash = q('#dashRoot');
          return { stages: qa('.dash-step-n').map(e => +e.textContent), figs: qa('.dash-fig-n').map(e => e.textContent),
            fonts: { head: getComputedStyle(q('.dash-head')).fontFamily, body: getComputedStyle(q('.dash-note') || dash).fontFamily },
            tiles: qa('.dash-tile').map(a => a.getAttribute('href')), first: dash.getBoundingClientRect().top,
            tlItems: qa('.dash-tl li').length, dots: qa('.dash-dot').length, late: qa('.dash-date.late').length,
            ledger: qa('.dash-ledger-row b').map(e => e.textContent), head: q('.dash-head').textContent, cls: dash.className,
            act: qa('.dash-act li').length, radius: getComputedStyle(q('.dash-card')).borderRadius,
            links: qa('.dash-more-link').map(a => a.getAttribute('href')) };
        });
        check(r.cls.includes(role), `${tag}: ${role} layout class`);
        check(/Newsreader/.test(r.fonts.head) && /Inter/.test(r.fonts.body), `${tag}: fonts`);
        check(r.radius === '16px', `${tag}: 16px cards`);
        check(r.tiles.length === 8 && r.tiles.every(h => /^#\//.test(h)), `${tag}: 8 feature tiles with in-app links`);
        check(['#/deal-room/deals', '#/deal-room/timeline', '#/deal-room/money', '#/deal-room/activity'].every(h => r.links.includes(h)), `${tag}: overview cards link to their pages ${r.links}`);
        check(r.first < 900, `${tag}: dashboard starts on the first screen (${Math.round(r.first)}px)`);
        if (seeded) {
          check(r.tlItems >= 3 && r.dots >= 3, `${tag}: timeline preview shows deal dates (${r.tlItems})`);
          check(r.late >= 1, `${tag}: overdue invoice flagged`);
          check(/passed/.test(r.head), `${tag}: headline leads with overdue (${r.head})`);
          check(r.ledger[0] === '$2,700', `${tag}: agreed total from deal records (${r.ledger[0]})`);
          check(r.act >= 3, `${tag}: activity from deal events`);
        } else {
          check(r.ledger.every(v => v === '$0'), `${tag}: empty money ledger is zero, not invented`);
          check(role === 'creator' ? r.tlItems > 0 : true, `${tag}: creator sees briefs closing soon when nothing is dated`);
        }

        // Deals: counts on the overview match the pipeline and approvals here.
        await page.locator('.dr-tabs a[href="#/deal-room/deals"]').click();
        await page.waitForFunction(() => location.hash === '#/deal-room/deals'); await page.waitForTimeout(120);
        await pageCheck('deals', 'Deals');
        const d = await page.evaluate(() => ({
          pipeline: Array.from(document.querySelectorAll('.pipeline .stage h3')).map(h => +(h.textContent.match(/\((\d+)\)/) || [0, -1])[1]),
          waiting: (document.querySelector('#drApprovals').parentElement.querySelector('p').textContent.match(/\d+/) || ['-1'])[0],
          badge: (document.querySelector('.dr-tab-count') || {}).textContent || '0' }));
        check(JSON.stringify(r.stages) === JSON.stringify(d.pipeline), `${tag}: overview stages match the Deals pipeline ${r.stages} vs ${d.pipeline}`);
        check(r.figs[1] === d.waiting, `${tag}: waiting figure matches approvals (${r.figs[1]} vs ${d.waiting})`);
        check(d.badge.startsWith(d.waiting), `${tag}: Deals tab badge matches waiting (${d.badge})`);

        // Timeline
        await go('#/deal-room/timeline');
        await pageCheck('timeline', 'Timeline');
        const t = await page.evaluate(() => ({ rows: document.querySelectorAll('.dash-g-row').length, items: document.querySelectorAll('.dash-tl li[data-kind]').length,
          chips: Array.from(document.querySelectorAll('[data-dash-kind]')).map(c => c.getAttribute('data-dash-kind')) }));
        if (seeded) {
          check(t.rows === 2, `${tag}: schedule has one bar per deal in production (${t.rows})`);
          check(t.chips.includes('Invoice due'), `${tag}: filter offers each kind of date`);
          await page.locator('[data-dash-kind="Invoice due"]').click();
          const vis = await page.evaluate(() => Array.from(document.querySelectorAll('.dash-tl li[data-kind]')).filter(li => !li.hidden).map(li => li.getAttribute('data-kind')));
          check(vis.length >= 1 && vis.every(k => k === 'Invoice due'), `${tag}: filter shows only invoice dates`);
        } else {
          check(t.rows === 0, `${tag}: empty schedule shows no invented bars`);
        }

        // Money
        await go('#/deal-room/money');
        await pageCheck('money', 'Money');
        const m = await page.evaluate(() => ({ rows: document.querySelectorAll('.dash-table tbody tr').length, rights: /Usage-rights ledger/.test(document.querySelector('.dr-page').textContent) }));
        check(m.rows === (seeded ? 3 : 0), `${tag}: one money row per agreed deal (${m.rows})`);
        check(m.rights, `${tag}: usage-rights ledger kept on Money`);

        // Activity
        await go('#/deal-room/activity');
        await pageCheck('activity', 'Activity');
        const a = await page.evaluate(() => document.querySelectorAll('.dash-act li').length);
        check(seeded ? a >= 8 : a >= 1, `${tag}: activity history lists entries (${a})`);

        // Tools
        await go('#/deal-room/tools');
        await pageCheck('tools', 'Tools');
        check(await page.locator('#calcBase').count() === 1, `${tag}: rate calculator kept on Tools`);

        // Older links land on the right page.
        await go('#/deal-room/earnings');
        check((await common('money')).page === 'money', `${tag}: old earnings link opens Money`);

        // Tile navigation works.
        await go('#/deal-room');
        await page.locator('.dash-tile').first().click();
        await page.waitForFunction(() => location.hash !== '#/deal-room');
        check(true, `${tag}: tile navigates`);
        if (SHOTS) {
          fs.mkdirSync(SHOTS, { recursive: true });
          for (const pg of ['', '/timeline', '/money', '/activity']) {
            await go('#/deal-room' + pg); await page.waitForTimeout(150);
            await page.screenshot({ path: path.join(SHOTS, `${seeded ? 'seeded' : 'empty'}-${role}-${width}-${pg.slice(1) || 'overview'}.png`), fullPage: true });
          }
        }
        check(errors.length === 0, `${tag}: no console errors ${errors.join(' | ')}`);
        await ctx.close();
      }
    }
  }
  await browser.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
