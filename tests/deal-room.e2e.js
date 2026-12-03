/* Deal Room v2: the full loop across both desks, on one device, with fictional data.
 * brief (structured) -> application -> counter-offer -> Handshake -> gated chat and contact
 * -> date extension -> reviewer/approver roles -> submit, revise, approve -> Work History
 * consent -> invoice, mark paid, confirm -> auto-approve, review-window extension,
 * renewals, exclusivity conflicts -> Studio share, comment, approve, outside link
 * -> charts and filters -> settings, notifications, mute -> deep links, Back, 390 px.
 * Serve the repo: python3 -m http.server 8765 ; run: node tests/deal-room.e2e.js [shots-dir] */
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const signedIn = require('./helpers/signed-in.js');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) pass++; else { fail++; console.log('FAIL', name, info === undefined ? '' : '::', info === undefined ? '' : info); } }

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
  await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
  await ctx.route('**/fonts.g*/**', r => r.abort());
  await signedIn(ctx, { role: 'business', name: 'Priya Shah', company: 'Glow Lab' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept());

  const shot = async name => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const settle = () => p.waitForTimeout(250);
  async function go(role, hash) {
    await p.evaluate(([r, h]) => { window.setRole(r, true); if (location.hash === h) window.CH_route(true); else location.hash = h; }, [role, hash]);
    await settle();
  }
  const text = sel => p.locator(sel).first().innerText();
  const view = () => p.locator('#view').innerText();
  async function click(label, scope) {
    const el = p.locator((scope || '#view') + ' button, ' + (scope || '#view') + ' a.ccx-btn').filter({ hasText: label }).first();
    await el.click(); await settle();
  }
  async function dialog(fill) {
    const m = p.locator('.ccx-modal'); await m.waitFor();
    if (fill) await fill(m);
    await m.locator('button[type=submit]').click(); await settle();
  }
  const dealHash = (id, tab) => '#/deal-room/deals/' + id + (tab ? '/' + tab : '');
  const stage = () => text('.dr-steps li.current span');

  await p.goto(BASE + '/index.html#/deal-room');
  await p.waitForFunction(() => window.CCStore && window.CCStore.accountId() && window.DealRoom && window.DealData);
  await settle();

  /* 1. Empty desk is honest; the company name from signup is used */
  ok((await text('#view h1')) === 'Campaign desk', 'business lands on the campaign desk');
  ok(await p.evaluate(() => DealData.all().length === 0 && !DealData.sampleMode()), 'no records and no sample numbers on a new account');
  ok(!/\$[\d,]+/.test(await text('.dr-title')), 'title card shows no money figure when there are no deals');
  ok(await p.evaluate(() => (DealData.syncIdentity(), Market.businessName())) === 'Glow Lab', 'company_name from signup is the business name');
  await go('business', '#/brief');
  ok(await p.evaluate(() => location.hash) === '#/deal-room/briefs', '#/brief redirects into the Deal Room');
  ok(await p.locator('#hdRoot').count() === 1, 'brief desk mounts under Deal Room briefs');

  /* 2. Structured brief */
  const briefRes = await p.evaluate(() => {
    const S = CCStore, today = S.today();
    const bad = Market.postBrief({ brand: 'Glow Lab', title: 'Bad dates', niche: 'Skincare', deliverables: 'x', count: 1, budgetMin: 300, budgetMax: 300, deadline: S.addDays(today, 10), firstCutBy: S.addDays(today, 12), usageMonths: 3, payTerms: 'Paid on approval' });
    const good = Market.postBrief({ brand: 'Glow Lab', title: 'Barrier cream, 14-day diary', niche: 'Skincare', deliverables: '30-second vertical video', count: 2, budgetMin: 300, budgetMax: 400,
      deadline: S.addDays(today, 20), firstCutBy: S.addDays(today, 14), shipBy: S.addDays(today, 4), finalApprovalBy: S.addDays(today, 24), usageMonths: 3, payTerms: 'Paid on approval',
      currency: 'EUR', timezone: 'Europe/Berlin', revisionsIncluded: 1, billingCountry: 'Germany', eligibleRegion: 'EU', audience: 'Women 25-40, sensitive skin', language: 'German' });
    return { bad: bad.ok, badMsg: bad.msg, id: good.ok && good.brief.id, b: good.brief };
  });
  ok(briefRes.bad === false && /first cut/i.test(briefRes.badMsg), 'brief rejects a first cut after delivery', briefRes.badMsg);
  ok(briefRes.id && briefRes.b.currency === 'EUR' && briefRes.b.timezone === 'Europe/Berlin' && briefRes.b.firstCutBy, 'structured brief fields are stored');

  /* 3. Creator applies: version 1 carries the brief's structure */
  await go('creator', '#/deal-room');
  ok((await text('#view h1')) === 'Production desk', 'creator lands on the production desk');
  const dealId = await p.evaluate(id => { const r = Market.apply(id, { ask: 350, note: 'Sensitive skin, I film a daily diary at the same window.' }); return r.ok ? r.deal.id : r.msg; }, briefRes.id);
  ok(/^deal_/.test(dealId), 'application creates a deal', dealId);
  const v1 = await p.evaluate(id => CCStore.current(DealData.deal(id)).terms, dealId);
  ok(v1.currency === 'EUR' && v1.timezone === 'Europe/Berlin' && v1.revisionsIncluded === 1 && v1.eligibleRegion === 'EU', 'version 1 terms carry the structured brief', JSON.stringify(v1).slice(0, 200));

  /* 4. Chat is deal-scoped and gated before the Handshake */
  await go('creator', dealHash(dealId, 'chat'));
  ok(await p.locator('.dr-tabs a[aria-current=page]').innerText() === 'Chat', 'chat tab deep link');
  await p.fill('#drChatText', 'Or email me at jules@example.com'); await p.locator('[data-dr-chat] button[type=submit]').click(); await settle();
  ok(/stay out of chat/i.test(await text('#drChatErr')), 'contact details blocked in chat before the Handshake');
  await p.fill('#drChatText', 'Happy to start once the cream ships.'); await p.locator('[data-dr-chat] button[type=submit]').click(); await settle();
  ok((await text('.dr-chat')).includes('Happy to start once the cream ships.'), 'message appears in the deal chat');
  ok(await p.evaluate(id => !DealData.contact(DealData.deal(id), 'business').shown, dealId), 'contact hidden before the Handshake');

  /* 5. Business counter-offers (version 2, diff), creator accepts in the UI */
  await go('business', dealHash(dealId));
  ok(await p.evaluate(id => DealData.unread(DealData.deal(id), 'business') > 0, dealId), 'business has unread chat');
  await p.evaluate(id => { const S = CCStore, d = DealData.deal(id); const t = JSON.parse(JSON.stringify(S.current(d).terms)); t.feeCents = 64000; S.propose(d, t, 'business'); S.save(); }, dealId);
  await go('business', dealHash(dealId, 'agreement'));
  const agr = await view();
  ok(/Version 2/.test(agr) && /€/.test(agr), 'agreement shows version 2 in the brief currency');
  await go('creator', dealHash(dealId));
  ok((await text('.ds-turn h2')) === 'Your turn', 'creator turn to accept');
  await click('Review and accept'); await dialog();
  ok(await p.locator('.dr-seal').count() === 1, 'Handshake seal shown on signing');
  ok((await stage()) === 'In progress', 'stage moves to in progress');
  await shot('dr-handshake-creator');

  /* 6. Contact unlock is each side's own choice */
  await go('creator', dealHash(dealId, 'chat'));
  await click('Share my contact details');
  ok(await p.evaluate(id => DealData.contact(DealData.deal(id), 'business').shown, dealId), 'business sees contact after the creator shares');
  ok(await p.evaluate(id => !DealData.contact(DealData.deal(id), 'creator').shown, dealId), 'creator does not see business contact until it shares');

  /* 7. Mutual date extension */
  await go('creator', dealHash(dealId, 'timeline'));
  const oldDeadline = await p.evaluate(id => CCStore.agreed(DealData.deal(id)).terms.deadline, dealId);
  await click('Ask to move a date');
  await dialog(async m => { await m.locator('textarea[name=reason]').fill('The product shipment is delayed by the courier.'); });
  ok(await p.evaluate(id => !!DealData.openExtension(DealData.deal(id)), dealId), 'extension request is pending');
  ok(await p.evaluate(id => CCStore.agreed(DealData.deal(id)).terms.deadline, dealId) === oldDeadline, 'date unchanged until the other side approves');
  await go('business', dealHash(dealId));
  ok(await p.locator('.dr-ext').count() === 1, 'business sees the extension banner');
  await click('Approve new date', '.dr-ext'); await dialog();
  const newDeadline = await p.evaluate(id => CCStore.agreed(DealData.deal(id)).terms.deadline, dealId);
  ok(newDeadline > oldDeadline, 'approved extension moves the agreed date', oldDeadline + ' -> ' + newDeadline);
  await go('business', dealHash(dealId, 'timeline'));
  ok(/Approved the new final delivery date/.test(await view()), 'date change stays in the timeline history');

  /* 8. Team roles: a Reviewer cannot approve */
  await go('business', '#/deal-room/team');
  await click('Add a team member');
  await dialog(async m => { await m.locator('input[name=name]').fill('Sam Ortiz'); await m.locator('input[name=email]').fill('sam@glowlab.example'); await m.locator('select[name=role]').selectOption('reviewer'); });
  ok(/Sam Ortiz/.test(await view()), 'team member added');
  await p.locator('[data-dr=act-as]').first().click(); await settle();
  ok(await p.evaluate(() => DealData.acting().role) === 'reviewer', 'acting as the reviewer seat');

  await go('creator', dealHash(dealId, 'delivery'));
  await click('Submit draft 1'); await dialog(async m => { await m.locator('input[name=ref]').fill('diary-cut-1.mp4'); });
  await go('business', dealHash(dealId, 'delivery'));
  ok(/left to review draft 1/.test(await view()), 'review clock shown');
  await click('Review draft 1');
  await dialog();
  ok(/Only a Final Approver or Hiring Owner can approve/.test(await p.locator('.ccx-modal').innerText()), 'reviewer is blocked from approving');
  await p.locator('.ccx-modal select[name=decision]').selectOption('changes');
  await p.locator('.ccx-modal textarea[name=feedback]').fill('short');
  await p.locator('.ccx-modal button[type=submit]').click(); await settle();
  ok(/at least a sentence/.test(await p.locator('.ccx-modal').innerText()), 'revision needs written feedback');
  await p.locator('.ccx-modal textarea[name=feedback]').fill('Show the texture close-up in the first three seconds.');
  await p.locator('.ccx-modal button[type=submit]').click(); await settle();
  ok((await stage()) === 'In revision', 'reviewer can request revisions');

  /* 9. Revise -> approve as the owner; Work History consent */
  await go('creator', dealHash(dealId, 'delivery'));
  ok(/texture close-up/.test(await view()), 'creator sees the written feedback');
  await click('Submit draft 2'); await dialog(async m => { await m.locator('input[name=ref]').fill('diary-cut-2.mp4'); });
  await go('business', '#/deal-room/team');
  await p.locator('[data-dr=act-as]').first().click(); await settle();
  ok(await p.evaluate(() => DealData.acting().role) === 'owner', 'back to the owner seat');
  await go('business', dealHash(dealId, 'delivery'));
  await click('Review draft 2'); await dialog();
  ok((await stage()) === 'Approved', 'owner approves draft 2');
  ok(await p.locator('.dr-seal').count() === 1, 'approval seal shown');
  await go('business', dealHash(dealId, 'history'));
  ok(/Private/.test(await text('.ds-workcard')), 'work card private after approval');
  await click('Give permission');
  ok(!/Both agreed/.test(await text('.ds-workcard')), 'one approval keeps the card private');
  await go('creator', dealHash(dealId, 'history'));
  await click('Give permission');
  ok(/Both agreed/.test(await text('.ds-workcard')), 'public card only after both approve');

  /* 10. Invoice in the room; brand pays creator directly; mark paid; confirm */
  await go('creator', dealHash(dealId, 'payments'));
  ok(/directly/i.test(await view()), 'payments tab says the brand pays the creator directly');
  await click('Create invoice'); await dialog();
  ok(await p.evaluate(id => DealData.deal(id).invoices.length === 1 && DealData.deal(id).invoices[0].currency === 'EUR', dealId), 'invoice created in the deal currency');
  await go('business', '#/deal-room/payments');
  ok(/€/.test(await view()), 'payments list shows euro amounts');
  await click('Mark paid'); await dialog(async m => { const ref = m.locator('input[name=ref]'); if (await ref.count()) await ref.fill('SEPA-2291'); });
  await go('creator', '#/deal-room/payments');
  await click('Confirm received'); await dialog();
  await go('creator', dealHash(dealId));
  ok((await stage()) === 'Paid', 'deal reaches Paid after the creator confirms');
  await go('creator', '#/deal-room/invoice/' + await p.evaluate(id => DealData.deal(id).invoices[0].id, dealId));
  ok(/Back to payments/.test(await view()) && await p.locator('button', { hasText: 'Download PDF' }).count() === 1, 'invoice page has PDF and back link');

  /* 11. Timers: auto-approve content only; one review extension; renewals; exclusivity */
  const timers = await p.evaluate(() => {
    const S = CCStore, C = CCDeals, D = DealData, today = S.today();
    const mk = (title, brand, extra, fee) => { const d = S.newDeal({ title, creatorName: 'Priya Shah', businessName: brand, creatorLocal: true, businessLocal: true });
      S.state.deals.push(d); S.propose(d, Object.assign(C.emptyTerms(), { deliverables: '1 video', feeCents: fee || 50000, deadline: S.addDays(today, 10), usageMonths: 6 }, extra || {}), 'business'); S.accept(d, 'creator'); return d; };
    const a = mk('Auto-approve check', 'Glow Lab');
    a.drafts.push({ n: 1, ref: 'a.mp4', note: '', submittedOn: S.addDays(today, -6), status: 'pending', decidedOn: '', feedback: '', outOfScope: false });
    const e = mk('Review extension check', 'Glow Lab');
    e.drafts.push({ n: 1, ref: 'e.mp4', note: '', submittedOn: today, status: 'pending', decidedOn: '', feedback: '', outOfScope: false });
    const r = mk('Renewal check', 'Lumen Co', { usageMonths: 3, deadline: S.addDays(today, -70), exclusivityMonths: 3, exclusivityCategory: 'Skincare' });
    r.drafts.push({ n: 1, ref: 'r.mp4', note: '', submittedOn: S.addDays(today, -72), status: 'approved', decidedOn: S.addDays(today, -65), feedback: '', outOfScope: false });
    r.invoices.push({ id: S.uid('inv'), number: 'CH-9001', kind: 'Final payment', amountCents: 50000, taxBp: 0, taxCents: 0, lines: [], billTo: '', poRef: '', deliveredOn: '', issuedOn: S.addDays(today, -64), dueOn: S.addDays(today, -34), reportedOn: S.addDays(today, -36), reportedRef: 'X', confirmedOn: S.addDays(today, -35), chase: [] });
    mk('Exclusivity clash', 'Rival Skin', { exclusivityMonths: 2, exclusivityCategory: 'skincare', deadline: S.addDays(today, 5) });
    S.save();
    D.sweep();
    const ext1 = D.extendReview(e, 'business'), ext2 = D.extendReview(e, 'business');
    return { auto: a.drafts[0].status === 'approved' && a.drafts[0].autoApproved, autoPaid: a.invoices.length, ext1: ext1.ok, ext2: ext2.ok, ext2msg: ext2.msg,
      renew: D.renewals().map(x => x.deal.title + ':' + x.window), conflicts: D.conflicts().map(c => c.a.title + ' / ' + c.b.title), autoId: a.id };
  });
  ok(timers.auto && timers.autoPaid === 0, 'lapsed review window auto-approves content, never money');
  ok(timers.ext1 && !timers.ext2 && /once/.test(timers.ext2msg), 'review window extends once only');
  ok(timers.renew.some(x => /Renewal check:60/.test(x)), 'renewal falls in the 60-day reminder window', timers.renew.join(','));
  ok(timers.conflicts.length >= 1, 'exclusivity conflict flagged across brands', timers.conflicts.join(','));
  await go('creator', '#/deal-room/usage-rights');
  const ur = await view();
  ok(/Renewal check/.test(ur) && /Rival Skin|Exclusivity clash/.test(ur), 'usage rights page lists renewals and conflicts');
  await go('business', dealHash(timers.autoId, 'timeline'));
  ok(/approved automatically/.test(await view()), 'auto-approval is logged on the timeline');

  /* 12. Creator Studio: private versions, share, comment, approve, outside link */
  await go('creator', dealHash(dealId, 'studio'));
  await p.fill('#st-hook-0', 'Day 1 vs day 14, same window, no filter.');
  await p.fill('#st-cta', 'Try the 14-day diary yourself.');
  await p.locator('[data-dr-studio] button[type=submit]').click(); await settle();
  ok(await p.evaluate(id => DealData.studio(DealData.deal(id)).versions.length === 1 && !DealData.studio(DealData.deal(id)).versions[0].shared, dealId), 'concept version saved privately');
  await go('business', dealHash(dealId, 'studio'));
  ok(/has not shared a concept yet/.test(await view()), 'business cannot see unshared versions');
  await go('creator', dealHash(dealId, 'studio'));
  await click('Share with Glow Lab');
  await click('Create outside link'); await dialog();
  const token = await p.evaluate(id => DealData.studio(DealData.deal(id)).links[0].token, dealId);
  await go('business', dealHash(dealId, 'studio'));
  ok(/Day 1 vs day 14/.test(await view()), 'business sees the shared version');
  await p.fill('#st-ct-1', 'Love the hook. Keep the window light.');
  await p.locator('[data-dr-studio-comment] button[type=submit]').click(); await settle();
  ok(/Keep the window light/.test(await view()), 'brand comment saved on the version');
  await click('Approve concept');
  ok(await p.evaluate(id => DealData.studio(DealData.deal(id)).versions[0].status === 'approved', dealId), 'concept approved');
  await shot('dr-studio-business');
  await go('business', '#/deal-room/share/' + token);
  ok(/Day 1 vs day 14/.test(await view()), 'outside link opens the read-only version');
  await p.evaluate(([id, t]) => DealData.revokeLink(DealData.deal(id), t), [dealId, token]);
  await go('business', '#/deal-room/share/' + token + '?r=1');
  ok(/revoked/.test(await view()), 'revoked link no longer opens');

  /* 13. Charts: real data, tooltips, filters, click-through */
  await go('business', '#/deal-room/analytics');
  await p.waitForSelector('#view svg [data-tip]');
  ok(await p.locator('#view svg [data-tip]').count() > 0, 'charts render focusable marks with tooltips');
  ok(await p.locator('#view details summary', { hasText: 'Show as a table' }).count() >= 3, 'each chart has a table fallback');
  const mark = p.locator('#view svg [data-href]').first();
  await mark.focus(); await settle();
  ok(await p.locator('.drc-tip.on').count() === 1, 'tooltip shows on focus');
  await p.locator('select[name=range]').selectOption('30'); await settle();
  ok(/range=30/.test(await p.evaluate(() => location.hash)), 'filter writes to the URL');
  const before = await p.evaluate(() => location.hash);
  await p.locator('#view svg [data-href]').first().press('Enter'); await settle();
  const after = await p.evaluate(() => location.hash);
  ok(after !== before && /#\/deal-room\/deals/.test(after), 'chart mark opens the deals behind it', after);
  await p.goBack(); await settle();
  ok(await p.evaluate(() => location.hash) === before, 'Back returns to the filtered analytics');
  await shot('dr-analytics-business');

  /* 14. Notifications, per-deal mute, settings, report, CSV */
  const nBefore = await p.evaluate(id => DealData.notifications().filter(n => n.dealId === id).length, timers.autoId);
  await go('business', dealHash(timers.autoId));
  await click('Mute');
  const nAfter = await p.evaluate(id => DealData.notifications().filter(n => n.dealId === id).length, timers.autoId);
  ok(nAfter === 0 && nBefore >= 0, 'muting a deal hides its notifications', nBefore + ' -> ' + nAfter);
  await go('business', '#/deal-room/notifications');
  ok((await text('#view h1')) === 'Notifications', 'notifications page');
  await go('business', '#/deal-room/settings');
  await p.locator('[data-dr-form=settings] select[name=currency]').selectOption('GBP');
  await p.locator('[data-dr-form=settings] button[type=submit]').click(); await settle();
  ok(await p.evaluate(() => DealData.settings().currency) === 'GBP', 'settings save the default currency');
  ok(await p.evaluate(() => DealData.report('brief', 'x', 'Impersonation or fake brand', 'Looks like a fake brief.').ok), 'one-click report records');
  ok(await p.evaluate(() => /^Creator,Brief,/.test(DealData.shortlistCsv())), 'shortlist CSV has a header row');

  /* 15. Every desk page renders at 390 px without sideways scroll */
  await p.setViewportSize({ width: 390, height: 844 });
  for (const [role, routes] of [['business', ['', '/briefs', '/applicants', '/deals', '/calendar', '/payments', '/usage-rights', '/analytics', '/team', '/settings', '/notifications']],
    ['creator', ['', '/briefs', '/deals', '/calendar', '/payments', '/usage-rights', '/analytics', '/library', '/settings']]]) {
    for (const r of routes) {
      await go(role, '#/deal-room' + r);
      const sw = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(sw <= 1, `no sideways scroll at 390: ${role} ${r || '/'}`, sw);
    }
    for (const t of ['', 'chat', 'agreement', 'timeline', 'delivery', 'studio', 'payments', 'history', 'results']) {
      await go(role, dealHash(dealId, t));
      const sw = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(sw <= 1, `no sideways scroll at 390: ${role} deal ${t || 'overview'}`, sw);
    }
  }
  await go('creator', dealHash(dealId, 'chat')); await shot('dr-chat-creator-390');

  ok(errs.length === 0, 'no page or console errors', errs.join(' | '));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
