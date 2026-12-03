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
        await page.locator('#dashRoot').waitFor({ state: 'visible' });
        const r = await page.evaluate(() => {
          const q = s => document.querySelector(s), qa = s => Array.from(document.querySelectorAll(s));
          const dash = q('#dashRoot');
          const pipeline = qa('.pipeline .stage h3').map(h => +(h.textContent.match(/\((\d+)\)/) || [0, -1])[1]);
          const stages = qa('.dash-step-n').map(e => +e.textContent);
          const waitingSection = (q('#drApprovals') && q('#drApprovals').parentElement.querySelector('p').textContent.match(/\d+/) || ['-1'])[0];
          const figs = qa('.dash-fig-n').map(e => e.textContent);
          const overflow = qa('#dashRoot, #dashRoot *').filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > document.documentElement.clientWidth + 1; }).map(e => e.className).slice(0, 3);
          const fonts = { head: getComputedStyle(q('.dash-head')).fontFamily, body: getComputedStyle(q('.dash-note') || dash).fontFamily };
          const tiles = qa('.dash-tile').map(a => a.getAttribute('href'));
          const first = dash.getBoundingClientRect().top;
          return { pipeline, stages, waitingSection, figs, overflow, fonts, tiles, first,
            docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            tlItems: qa('.dash-tl li').length, dots: qa('.dash-dot').length, late: qa('.dash-date.late').length,
            ledger: qa('.dash-ledger-row b').map(e => e.textContent), head: q('.dash-head').textContent,
            cls: dash.className, needs: qa('.dash-needs-list li').length, act: qa('.dash-act li').length,
            radius: getComputedStyle(q('.dash-card')).borderRadius };
        });
        check(r.cls.includes(role), `${tag}: ${role} layout class`);
        check(JSON.stringify(r.stages) === JSON.stringify(r.pipeline), `${tag}: stage counts match pipeline ${r.stages} vs ${r.pipeline}`);
        check(r.figs[1] === r.waitingSection, `${tag}: waiting figure matches approvals section (${r.figs[1]} vs ${r.waitingSection})`);
        check(!r.docOverflow && !r.overflow.length, `${tag}: no horizontal overflow ${r.overflow}`);
        check(/Newsreader/.test(r.fonts.head) && /Inter/.test(r.fonts.body), `${tag}: fonts`);
        check(r.radius === '16px', `${tag}: 16px cards`);
        check(r.tiles.length === 8 && r.tiles.every(h => /^#\//.test(h)), `${tag}: 8 feature tiles with in-app links`);
        check(r.first < 900, `${tag}: dashboard starts on the first screen (${Math.round(r.first)}px)`);
        if (seeded) {
          check(r.tlItems >= 3 && r.dots >= 3, `${tag}: timeline shows deal dates (${r.tlItems})`);
          check(r.late >= 1, `${tag}: overdue invoice flagged`);
          check(/passed/.test(r.head), `${tag}: headline leads with overdue (${r.head})`);
          check(r.ledger[0] === '$2,700', `${tag}: agreed total from deal records (${r.ledger[0]})`);
          check(r.act >= 3, `${tag}: activity from deal events`);
        } else {
          check(r.ledger.every(v => v === '$0'), `${tag}: empty money ledger is zero, not invented`);
          check(role === 'creator' ? r.tlItems > 0 : true, `${tag}: creator sees briefs closing soon when nothing is dated`);
        }
        // Tile navigation works.
        await page.locator('.dash-tile').first().click();
        await page.waitForFunction(() => location.hash !== '#/deal-room');
        check(true, `${tag}: tile navigates`);
        if (SHOTS) {
          fs.mkdirSync(SHOTS, { recursive: true });
          await page.goto(BASE + '/index.html#/deal-room'); await page.locator('#dashRoot').waitFor();
          await page.locator('#dashRoot').screenshot({ path: path.join(SHOTS, `${seeded ? 'seeded' : 'empty'}-${role}-${width}.png`) });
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
