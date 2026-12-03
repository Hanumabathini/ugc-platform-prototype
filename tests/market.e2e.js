/* Launch-blocker checks for the shared marketplace store.
   Run: node tests/market.e2e.js <outdir> [repo path]
   Uses the built-in Chromium; opens index.html from disk. Exit code 1 on any failure. */
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || '.';
const repo = process.argv[3] || path.resolve(__dirname, '..');
const URL = 'file://' + repo + '/index.html';
let pass = 0, fail = 0; const errs = [];
function check(name, ok, info) { if (ok) pass++; else fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' :: ' + info : '')); }

async function open(ctx, hash, w, role) {
  const p = await ctx.newPage({ viewport: { width: w || 1280, height: w && w < 500 ? 844 : 900 } });
  p.on('pageerror', e => errs.push(hash + ' ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(hash + ' ' + m.text()); });
  await p.setViewportSize({ width: w || 1280, height: w && w < 500 ? 844 : 900 });
  await p.goto(URL + (hash || ''));
  await p.waitForTimeout(350);
  if (role) { await p.evaluate(r => { setRole(r, true); route(); }, role); await p.waitForTimeout(150); }
  return p;
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();

  /* 1. Applications survive refresh, and only one per brief */
  let p = await open(ctx, '#/campaigns/c25', 1280, 'creator');
  await p.fill('#fdAsk', '240'); await p.fill('#fdNote', 'Tiny kitchen, calm mornings, I film at 7am in window light.');
  await p.click('#fdApply button[type=submit]'); await p.waitForTimeout(200);
  check('apply shows applied state', await p.locator('.fd-apply.done').count() === 1);
  const appliedAs = await p.evaluate(() => Market.myApplication('c25').creatorName);
  check('application uses the signed-in creator, not a sample person', appliedAs === 'Demo Creator', appliedAs);
  await p.reload(); await p.waitForTimeout(350); await p.evaluate(() => { setRole('creator', true); route(); });
  check('application survives refresh', await p.evaluate(() => !!Market.myApplication('c25')));
  check('card shows Applied after refresh', await p.locator('.fd-card[data-brief="c25"] .fd-applied').count() === 1);
  const again = await p.evaluate(() => { const r = Market.apply('c25', { ask: 240, note: 'trying a second time here' }); return [r.existing, Market.state().applications.filter(a => a.briefId === 'c25' && a.creatorLocal).length, CCStore.state.deals.filter(d => d.feedId === 'c25').length]; });
  check('applying twice keeps one application and one deal', again[0] === true && again[1] === 1 && again[2] === 1, JSON.stringify(again));
  await p.screenshot({ path: out + '/m1-applied-1280.png' });

  /* 2. The business that owns the brief receives it, once */
  await p.evaluate(() => { setRole('brand', true); location.hash = '#/workspace'; });
  await p.waitForTimeout(250);
  const inbox = await p.evaluate(() => APPLICATIONS.filter(a => a.campId === 'c25' && a.demoOwner).length);
  check('owning business sees the application exactly once', inbox === 1, String(inbox));

  /* 3. A brief posted in one tab reaches another tab (same browser only, until the backend exists) */
  await p.evaluate(() => Market.postBrief({ brand: 'Demo Brand', title: 'Test brief from tab one', niche: 'Travel', deliverables: '2 videos', count: 2, budgetMin: 400, budgetMax: 500, deadline: CCStore.addDays(CCStore.today(), 10), usageMonths: 3, payTerms: 'Paid on approval' }));
  const p2 = await open(ctx, '#/campaigns', 1280, 'creator');
  check('posted brief appears in a second tab', await p2.evaluate(() => Market.briefs().some(b => b.title === 'Test brief from tab one')));
  await p2.close();

  /* 4. Message opens the right creator's thread */
  await p.evaluate(() => { setRole('brand', true); location.hash = '#/creators'; }); await p.waitForTimeout(200);
  await p.evaluate(() => messageCreator('nora')); await p.waitForTimeout(300);
  const th = await p.textContent('#thName');
  check('Message on Nora opens Nora, not someone else', /Nora/.test(th) && !/Tara/.test(th), th);
  await p.evaluate(() => messageCreator('tara')); await p.waitForTimeout(300);
  check('Message on Tara opens Tara', /Tara/.test(await p.textContent('#thName')));
  await p.evaluate(() => messageCreator('nora')); await p.waitForTimeout(300);
  await p.fill('#msgInput', 'Hi Nora, loved your small-studio reset.'); await p.evaluate(() => { msgSendState(); sendThreadMsg(); });
  await p.reload(); await p.waitForTimeout(350); await p.evaluate(() => { setRole('brand', true); messageCreator('nora'); }); await p.waitForTimeout(300);
  check('direct message to Nora survives refresh', /loved your small-studio reset/.test(await p.textContent('#threadMsgs')));

  /* 5. Signed terms stay intact; contact needs each person's own choice; re-accepting is idempotent */
  const r = await p.evaluate(() => {
    const d = CCStore.state.deals.find(x => x.feedId === 'c25' && x.creator.local);
    const out = {};
    out.acc = CCStore.accept(d, 'business').ok; CCStore.save();
    out.agreed1 = CCStore.agreed(d) && CCStore.agreed(d).n;
    const ev = d.events.length, msgs = (d.messages || []).length;
    out.again = CCStore.accept(d, 'business').ok; out.again2 = CCStore.accept(d, 'creator').ok;
    out.sameEvents = d.events.length === ev && (d.messages || []).length === msgs;
    out.hiddenBefore = !Market.contactFor(d, 'business').shown;
    Market.shareContact(d, 'creator', true);
    out.bizSeesCreator = Market.contactFor(d, 'business').shown;
    out.creatorSeesBiz = Market.contactFor(d, 'creator').shown;
    const t2 = Object.assign({}, CCStore.agreed(d).terms, { feeCents: CCStore.agreed(d).terms.feeCents + 5000 });
    CCStore.propose(d, t2, 'business'); CCStore.save();
    out.stillV1 = CCStore.agreed(d).n === 1 && !!CCStore.pending(d);
    return out;
  });
  check('business acceptance makes version 1 agreed', r.acc && r.agreed1 === 1, JSON.stringify(r));
  check('accepting again changes nothing (no duplicate rows or messages)', !r.again && !r.again2 && r.sameEvents);
  check('contact hidden until a person chooses to share', r.hiddenBefore);
  check('creator sharing shows only the creator\'s details', r.bizSeesCreator && !r.creatorSeesBiz);
  check('a new proposal keeps version 1 as the agreement', r.stillV1);
  await p.reload(); await p.waitForTimeout(350);
  const after = await p.evaluate(() => { const d = CCStore.state.deals.find(x => x.feedId === 'c25' && x.creator.local); return [CCStore.agreed(d) && CCStore.agreed(d).n, !!CCStore.pending(d), Market.contactFor(d, 'business').shown]; });
  check('after refresh: still agreed on version 1, change pending, consent kept', after[0] === 1 && after[1] && after[2], JSON.stringify(after));
  await p.evaluate(() => { setRole('brand', true); const d = CCStore.state.deals.find(x => x.feedId === 'c25' && x.creator.local); CCBridge.openDealThread(d.id); }); await p.waitForTimeout(400);
  check('deal thread shows the agreed version and the consent controls', /Agreed: version 1/.test(await p.textContent('#threadMsgs')) && await p.locator('[data-ccb-share]').count() === 1);
  await p.screenshot({ path: out + '/m5-thread-consent-1280.png' });

  /* 6. Role switch keeps the page and the title follows */
  await p.evaluate(() => { location.hash = '#/feed'; }); await p.waitForTimeout(150);
  await p.evaluate(() => switchWorkspace('creator')); await p.waitForTimeout(200);
  check('Home title reads Home after a role switch', (await p.title()).startsWith('Home'), await p.title());
  await p.evaluate(() => { location.hash = '#/messaging'; }); await p.waitForTimeout(150);
  await p.evaluate(() => switchWorkspace('brand')); await p.waitForTimeout(200);
  check('role switch keeps the current page', await p.evaluate(() => currentPage === 'messaging'));
  await p.close();

  /* 7. Find Deals: card order, filters, mobile brief with Apply */
  p = await open(ctx, '#/campaigns', 1280, 'creator');
  const order = await p.$$eval('.fd-card:first-child .fd-terms dt', d => d.map(x => x.textContent));
  check('card terms in order Budget, Deliverables, Deadline, Paid usage', JSON.stringify(order) === JSON.stringify(['Budget per video', 'Deliverables', 'Deadline', 'Paid usage']), order.join(','));
  const niches = await p.evaluate(() => new Set(Market.briefs().map(b => b.niche)).size);
  const n = await p.evaluate(() => Market.briefs().length);
  check('20–30 briefs across all 10 niches', n >= 20 && n <= 31 && niches === 10, n + ' briefs, ' + niches + ' niches');
  const first = await p.evaluate(() => Market.filter({}).slice(0, 3).map(b => b.budgetMaxCents));
  check('highest budgets (professional) first', first[0] >= 100000, first.join(','));
  await p.selectOption('#fdBand', '600');
  const band = await p.evaluate(() => Market.filter({ band: '600' }).every(b => b.budgetMaxCents >= 60000));
  check('budget band filter', band && await p.locator('.fd-card').count() > 0);
  check('no sample stat cards on Find Deals', await p.locator('#campaigns .stats').count() === 0);
  await p.evaluate(() => { const s = sessionStorage.removeItem('creatorhub.findDeals.filters'); });
  await p.close();

  for (const w of [390, 768]) {
    p = await open(ctx, '#/campaigns', w, 'creator');
    await p.evaluate(() => sessionStorage.removeItem('creatorhub.findDeals.filters'));
    await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(100);
    const target = await p.evaluate(() => { const cards = [...document.querySelectorAll('.fd-card')]; const c = cards.find(x => x.getBoundingClientRect().top > 0); return c.dataset.brief; });
    await p.click('.fd-card[data-brief="' + target + '"] .fd-title a'); await p.waitForTimeout(300);
    const titleTop = await p.evaluate(() => document.getElementById('fdBriefTitle').getBoundingClientRect().top);
    if (w === 390) {
      const bar = await p.evaluate(() => { const e = document.querySelector('.fd-applybar'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; });
      check('390: tapped brief opens at the top of the screen', titleTop < 844 && titleTop >= 0, String(titleTop));
      check('390: Apply visible without scrolling', bar && bar[1] <= bar[2] && bar[0] > 0, JSON.stringify(bar));
      check('390: opened the brief that was tapped', await p.evaluate(t => location.hash === '#/campaigns/' + t, target));
      await p.screenshot({ path: out + '/m7-brief-390.png' });
      await p.click('.fd-back'); await p.waitForTimeout(300);
      const y = await p.evaluate(() => scrollY);
      check('390: Back returns to the same place in the list', Math.abs(y - 900) < 60, String(y));
    } else {
      check(w + ': brief opens beside or above the list', titleTop < 900, String(titleTop));
      await p.screenshot({ path: out + '/m7-brief-' + w + '.png' });
    }
    await p.close();
  }

  /* 8. Hiring desk: review, compare 2–3, send an offer without losing your place */
  for (const w of [1280, 390]) {
    const c2 = await b.newContext();
    p = await open(c2, '#/brief', w, 'brand');
    await p.evaluate(() => sessionStorage.clear()); await p.reload(); await p.waitForTimeout(300); await p.evaluate(() => { setRole('brand', true); route(); }); await p.waitForTimeout(200);
    const boxes = p.locator('[data-compare]');
    check(w + ': applicants listed for your brief', await boxes.count() >= 3, String(await boxes.count()));
    for (let i = 0; i < 3; i++) { await p.locator('[data-compare]').nth(i).check(); await p.waitForTimeout(80); }
    check(w + ': fourth applicant cannot be added to the comparison', await p.locator('[data-compare]').nth(3).isDisabled());
    const cols = await p.$$eval('.hd-table thead th', t => t.length - 1);
    const rows = await p.$$eval('.hd-table tbody th', t => t.map(x => x.textContent));
    check(w + ': compare shows 3 creators on portfolio, total cost, turnaround, usage', cols === 3 && ['Portfolio', 'Total cost', 'Turnaround', 'Usage rights'].every(r => rows.includes(r)), cols + ' / ' + rows.join(','));
    await p.screenshot({ path: out + '/m8-compare-' + w + '.png', fullPage: w === 1280 });
    await p.locator('.hd-table [data-offer]').first().click(); await p.waitForTimeout(150);
    check(w + ': offer form opens in place', await p.locator('#hdOffer').count() === 1);
    await p.click('#hdOffer button[type=submit]'); await p.waitForTimeout(250);
    const after = await p.evaluate(() => ({ page: currentPage, compare: HD.ui.compare.length, deals: CCStore.state.deals.filter(d => d.feedId === 'c25').length, line: document.querySelector('.hd-app .hd-status').textContent }));
    check(w + ': after sending, still on the same brief with the comparison kept', after.page === 'brief' && after.compare === 3 && after.deals === 1, JSON.stringify(after));
    check(w + ': payment wording never says Creator Hub moved money', !/Creator Hub (paid|sent|moved)/i.test(await p.textContent('#hdRoot')));
    /* write a brief: errors are tied to fields and clear when fixed */
    await p.click('[data-tab="write"]'); await p.waitForTimeout(100);
    await p.fill('#hd-title', ''); await p.click('#hdForm button[type=submit]'); await p.waitForTimeout(100);
    const errsN = await p.locator('#hdForm [aria-invalid="true"]').count();
    const described = await p.$$eval('#hdForm [aria-invalid="true"]', els => els.every(e => (e.getAttribute('aria-describedby') || '').split(' ').some(id => document.getElementById(id) && document.getElementById(id).textContent.trim())));
    check(w + ': empty brief shows errors linked to their fields', errsN >= 3 && described, String(errsN));
    await p.fill('#hd-title', 'A real title'); await p.waitForTimeout(50);
    check(w + ': an error clears as soon as the field is valid', (await p.textContent('#hd-title-err')).trim() === '');
    await p.fill('#hd-niche', '').catch(() => {});
    await p.selectOption('#hd-niche', 'Travel'); await p.fill('#hd-deliverables', '2 videos, 45s'); await p.fill('#hd-budgetMin', '500'); await p.fill('#hd-budgetMax', '700'); await p.fill('#hd-email', 'team@demo-brand.test');
    await p.click('[data-preview]'); await p.waitForTimeout(100);
    check(w + ': preview as a creator shows the card', await p.locator('.hd-preview .fd-card').count() === 1);
    await p.click('#hdForm button[type=submit]'); await p.waitForTimeout(200);
    check(w + ': published brief opens in Your briefs', await p.evaluate(() => HD.ui.tab === 'briefs' && Market.brief(HD.ui.brief).title === 'A real title'));
    await p.close(); await c2.close();
  }

  /* 9. Invoices: unique numbers, real PDF download */
  {
    const c3 = await b.newContext({ acceptDownloads: true });
    p = await open(c3, '#/campaigns', 1280, 'creator');
    const nums = await p.evaluate(() => {
      Market.apply('c12', { ask: 700, note: 'Rented flat, one weekend, no drilling: my whole channel.' });
      const d = CCStore.state.deals.find(x => x.feedId === 'c12'); CCStore.accept(d, 'business');
      const n1 = Market.nextInvoiceNumber(d.creator.name);
      d.invoices.push({ id: 'inv_t1', number: n1, kind: 'Final payment', amountCents: 210000, issuedOn: CCStore.today(), dueOn: CCStore.addDays(CCStore.today(), 7), reportedOn: '', reportedRef: '', confirmedOn: '', lines: [{ label: '3 videos', amountCents: 210000 }] });
      CCStore.save();
      const n2 = Market.nextInvoiceNumber(d.creator.name);
      const other = Market.nextInvoiceNumber('Another Creator');
      return [n1, n2, other];
    });
    check('invoice numbers are unique and never reused', nums[0] !== nums[1] && /^INV-\d{4}-DEM-\d{4}$/.test(nums[0]), nums.join(' / '));
    await p.evaluate(() => { location.hash = '#/workspace/earnings/inv_t1'; }); await p.waitForTimeout(400);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('[data-act="inv-pdf"]').catch(() => null)]);
    let head = '';
    if (dl) { const fp = await dl.path(); head = require('fs').readFileSync(fp).slice(0, 5).toString(); }
    check('invoice downloads as a real PDF named by its number', dl && /\.pdf$/.test(dl.suggestedFilename()) && head === '%PDF-' && dl.suggestedFilename().includes(nums[0]), dl ? dl.suggestedFilename() + ' ' + head : 'no download');
    await p.screenshot({ path: out + '/m9-invoice-1280.png' });

    /* 10. Import summary: counts, the 15-account limit, skipped items with reasons */
    await p.evaluate(() => { setRole('creator', true); location.hash = '#/workspace'; }); await p.waitForTimeout(250);
    await p.click('#hubToggleDash'); await p.waitForTimeout(250);
    const accounts = Array.from({ length: 18 }, (_, i) => ({ id: 'a' + i, name: 'Account ' + i }));
    const data = { accounts, activeAccountId: 'a0', deals: [{ id: 'd1', accountId: 'a1', brand: 'X', fee: 100 }, { id: 'd2', accountId: 'a17', brand: 'Y', fee: 100 }],
      content: [{ id: 'k1', accountId: 'a0', title: 'Post' }, { id: 'k2', title: 'No account' }], contentItems: [{ id: 'z' }] };
    await p.setInputFiles('#hub-importFile', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await p.waitForTimeout(400);
    const sum = await p.evaluate(() => (document.getElementById('hub-importSummary') || {}).textContent || '');
    check('import summary shows accounts, deals and content counts', /15 accounts/.test(sum) && /1 of 2 deals/.test(sum) && /1 of 2 content items/.test(sum), sum.slice(0, 160));
    check('import summary lists skipped items and why', /over the 15-account limit/.test(sum) && /no account id/.test(sum) && /contentItems/.test(sum));
    await p.screenshot({ path: out + '/m10-import-1280.png' });
    await p.close(); await c3.close();
  }

  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
