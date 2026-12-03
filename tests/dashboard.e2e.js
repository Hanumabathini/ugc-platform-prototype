/* The two Deal Room desks (business Campaign desk, creator Production desk) at
 * 390/768/1280, on an empty account and on one with deal records. Checks the title
 * card, the Waiting on you list, the shared pipeline, honest empty states and layout.
 * Local only, fictional data.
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
        await page.waitForFunction(() => window.CCStore && window.CCStore.accountId() && window.CH_route && window.DealRoom);
        if (seeded) { await page.evaluate(seed); await page.evaluate(() => window.CH_route(true)); }
        await page.locator('.dr-title h1').waitFor({ state: 'visible' });
        const r = await page.evaluate(viewer => {
          const q = s => document.querySelector(s), qa = s => Array.from(document.querySelectorAll(s));
          const D = window.DealData;
          const real = D.all();
          const expectWaiting = real.filter(d => D.waitingOn(d, viewer) === 'you').length;
          const cols = qa('.dr-board .dr-col h3 span').map(e => +e.textContent);
          const board = q('.dr-board');
          const boardScrolls = board ? board.scrollWidth - board.clientWidth : 0;
          const overflow = qa('.dr-deal, .dr-title, .dr-card, .dr-card *').filter(e => !e.closest('.dr-board') || e === board).filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > document.documentElement.clientWidth + 1; }).map(e => e.className).slice(0, 3);
          return {
            title: q('.dr-title h1').textContent,
            fig: +(q('.dr-title .dr-tick') || { textContent: '-1' }).textContent,
            expectWaiting, real: real.length,
            todoCount: qa('.dr-todo > li').length,
            todoLabel: (q('#drTodoH') && q('#drTodoH').parentElement.querySelector('p').textContent) || '',
            cols, colSum: cols.reduce((a, b) => a + b, 0), nCols: cols.length,
            empty: (q('.dr-card .ccx-empty') || {}).textContent || '',
            subnav: qa('.dr-nav a').map(a => a.textContent.trim()),
            docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            overflow, boardScrolls,
            fonts: { head: getComputedStyle(q('.dr-title h1')).fontFamily, body: getComputedStyle(q('.dr-title p')).fontFamily },
            sampleOn: D.sampleMode(),
            gradients: qa('#view *').filter(e => /gradient/.test(getComputedStyle(e).backgroundImage)).length
          };
        }, role);
        check(r.title === (role === 'business' ? 'Campaign desk' : 'Production desk'), `${tag}: desk title (${r.title})`);
        check(r.fig === r.expectWaiting, `${tag}: title figure matches the deals waiting on you (${r.fig} vs ${r.expectWaiting})`);
        check(r.todoCount === r.expectWaiting && r.todoLabel.startsWith(String(r.expectWaiting)), `${tag}: Waiting on you list matches (${r.todoCount}, "${r.todoLabel}")`);
        check(r.nCols === 7 && r.colSum === r.real, `${tag}: pipeline has 7 stages and counts every real deal once (${r.colSum}/${r.real})`);
        check(!r.sampleOn, `${tag}: sample walkthrough is off by default`);
        if (!seeded) check(/No deals yet/.test(r.empty), `${tag}: honest empty state (${r.empty.slice(0, 60)})`);
        check(r.subnav.includes('Overview') && r.subnav.includes('Deals') && r.subnav.includes(role === 'business' ? 'Applicants' : 'Applications'), `${tag}: role sub-navigation (${r.subnav.join('|')})`);
        check(r.docOverflow <= 1 && r.overflow.length === 0, `${tag}: no horizontal overflow (${r.docOverflow} ${r.overflow.join(',')})`);
        check(/Cormorant|serif/i.test(r.fonts.head) && /Inter|sans/i.test(r.fonts.body), `${tag}: type tokens (${r.fonts.head} / ${r.fonts.body})`);
        if (width >= 1280) check(r.boardScrolls <= 1, `${tag}: pipeline fits without scrolling on desktop (${r.boardScrolls})`);
        check(r.gradients === 0, `${tag}: no gradients`);
        if (seeded && width === 1280) {
          const link = page.locator('.dr-todo a.ccx-btn').first();
          if (await link.count()) { await link.click(); await page.waitForTimeout(250); check(/#\/deal-room\/deals\/deal_/.test(await page.evaluate(() => location.hash)), `${tag}: Open goes to the deal`); await page.goBack(); await page.waitForTimeout(250); check(await page.evaluate(() => location.hash) === '#/deal-room', `${tag}: Back returns to the desk`); }
        }
        check(errors.length === 0, `${tag}: no page errors (${errors.join(' | ')})`);
        if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `desk-${seeded ? 'seeded' : 'empty'}-${role}-${width}.png`), fullPage: true }); }
        await ctx.close();
      }
    }
  }
  await browser.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
