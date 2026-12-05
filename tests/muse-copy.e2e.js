/* Muse fixes: copy and polish found walking through the live app (stub project, no network).
 *   - Handshake copy: no blank party names ("proposed by ." / "Private to Wayfarer Rail and ."), no
 *     doubled deliverables ("2 videos, 2 videos, 30s").
 *   - Business profile: the empty-headline hint is a business example, not "Skincare UGC creator".
 *   - Own creator profile: every "not verified" / zero item has a next-step link.
 *   - Find Creators while previewing the business layout from a creator account: the gate explains the
 *     preview's limits and why sample creators are not shown; Settings says the same.
 *   - Brief images: neutral light placeholder (not the aqua tint), lazy, with width and height.
 *   - Apply flow (copy only): the form and the deal say version 1 is made from the application.
 * Run: python3 -m http.server 8765 & node tests/muse-copy.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
const ME = '00000000-0000-4000-8000-000000000001';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }

async function open(b, role, name, hash) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role, name });
  await ctx.route(STUB + '/**', r => {
    const u = new URL(r.request().url());
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if ((fn === 'creator_search_facets' || fn === 'search_creators') && role === 'creator') return j({ message: 'Creator search is for business accounts.', code: '42501' }, 403);
    if (/\/rest\/v1\/profiles/.test(u.pathname)) return j([{ id: ME, account_type: role, display_name: name, headline: '' }]);
    if (fn) return j(fn === 'unread_notification_count' ? 0 : []);
    return j({});
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + (hash || '#/feed'));
  await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && !document.documentElement.classList.contains('ch-locked'), null, { timeout: 15000 });
  return { ctx, p };
}
const go = (p, hash) => p.evaluate(h => { if (location.hash === h) window.CH_route(true); else location.hash = h; }, hash).then(() => p.waitForTimeout(400));

(async () => {
  const b = await chromium.launch();
  try {
    // ---- deliverables wording ----
    let s = await open(b, 'business', 'Rowan Hale');
    const dl = await s.p.evaluate(() => { const f = window.Market.deliverablesText; return [f(2, '2 videos, 30s'), f(3, '3 talking-head videos, 60s'), f(2, 'tabletop 4K'), f(3, '2 videos'), f(2, ''), f(1, '1 video, 15s')]; });
    ok(dl[0] === '2 videos, 30s' && dl[1] === '3 talking-head videos, 60s' && dl[5] === '1 video, 15s', 'deliverables: a text that already starts with the count is not doubled', JSON.stringify(dl));
    ok(dl[2] === '2 videos, tabletop 4K' && dl[3] === '3 videos, 2 videos' && dl[4] === '2 videos', 'deliverables: the count is added when the text lacks it (or disagrees)', JSON.stringify(dl));
    const blank = await s.p.evaluate(() => { const d = window.CCStore.newDeal({ title: 't', creatorName: '', businessName: '  ', creatorLocal: false, businessLocal: false }); return [d.creator.name, d.business.name]; });
    ok(blank[0] === 'Creator' && blank[1] === 'Business', 'a deal party is never nameless', JSON.stringify(blank));

    // ---- apply as a business account previewing the creator layout (how Muse got the blank name) ----
    await s.p.evaluate(() => window.setRole('creator'));
    await go(s.p, '#/campaigns/c10');
    await s.p.waitForSelector('#fdApply', { timeout: 10000 });
    const fine = await s.p.locator('#fdApply .fd-fine').innerText();
    ok(/version 1 of the Digital Handshake, proposed by you/.test(fine) && /accept it, send changes or decline/.test(fine), 'apply form: says the rate and terms become version 1, a proposal', fine);
    await s.p.fill('#fdAsk', '900'); await s.p.fill('#fdNote', 'Co-op launch nights are my whole channel.');
    await s.p.locator('#fdApply button[type=submit]').click();
    await s.p.waitForSelector('#fdApply.done', { timeout: 10000 });
    const done = await s.p.locator('#fdApply').innerText();
    ok(/now version 1 of the Digital Handshake/.test(done) && /Nothing is agreed until Nightfall Studios accepts it or sends changes/.test(done), 'after applying: honest status line', done.slice(0, 300));
    const href = await s.p.locator('#fdApply a.btn').first().getAttribute('href');
    await go(s.p, href + '/agreement');
    await s.p.waitForSelector('.ccx-pending', { timeout: 10000 });
    const hs = await s.p.locator('#view').innerText();
    ok(/proposed by Rowan Hale/.test(hs) && !/proposed by\s*(\.|on\b)/.test(hs), 'handshake: the proposer is named', (hs.match(/proposed by[^.]*\./) || [''])[0]);
    ok(!/2 videos, 2 videos/.test(hs) && /2 videos, 30–60s, gameplay \+ face cam/.test(hs), 'handshake: deliverables not doubled');
    ok(await s.p.locator('[data-from-application]').count() === 1 && /made from the application/.test(await s.p.locator('[data-from-application]').innerText()), 'handshake: version 1 explained as made from the application');
    ok(/Private to Nightfall Studios and Rowan Hale/.test(hs) && !/ and \./.test(hs), 'deal: "Private to <brand> and <name>."', (hs.match(/Private to[^.]*\./) || [''])[0]);
    const vh = await s.p.evaluate(() => window.CCStore.state.deals[0].versions[0].terms.deliverables);
    ok(vh === '2 videos, 30–60s, gameplay + face cam', 'stored terms deliverables not doubled', vh);
    // ---- business profile: empty-headline hint ----
    await s.p.evaluate(() => window.setRole('brand'));
    await go(s.p, '#/profile');
    await s.p.waitForSelector('.pf-headline', { timeout: 10000 });
    const hl = await s.p.locator('.pf-headline').first().innerText();
    ok(!/Skincare UGC creator/.test(hl), 'business profile: headline hint is not a creator example', hl);
    ok(/Hiring UGC creators/.test(hl) || hl.trim() === '' || /Brand partnerships/.test(hl), 'business profile: business example or real headline', hl);
    // ---- brief images ----
    await go(s.p, '#/campaigns');
    await s.p.waitForSelector('.fd-thumb-img', { timeout: 10000 });
    const im = await s.p.evaluate(() => { const i = document.querySelector('.fd-thumb-img'); const probe = document.createElement('div'); probe.style.background = 'var(--tint-1)'; document.body.appendChild(probe);
      const r = { bg: getComputedStyle(i).backgroundColor, tint: getComputedStyle(probe).backgroundColor, lazy: i.getAttribute('loading'), w: i.getAttribute('width'), h: i.getAttribute('height'), decoding: i.getAttribute('decoding') }; probe.remove(); return r; });
    ok(im.bg !== im.tint, 'brief image placeholder is not the aqua tint (no blue box)', JSON.stringify(im));
    ok(im.lazy === 'lazy' && im.decoding === 'async' && im.w && im.h, 'brief images are lazy, async-decoded and sized', JSON.stringify(im));
    await s.ctx.close();

    // ---- own creator profile next steps ----
    s = await open(b, 'creator', 'Jo Rivera');
    await go(s.p, '#/profile');
    await s.p.waitForSelector('.pf-trust', { timeout: 10000 });
    ok(await s.p.locator('[data-pf-next="verify"]').count() >= 1, 'own profile: "not verified" has a next step', await s.p.locator('.pf-rail').innerText().catch(() => ''));
    ok(await s.p.locator('[data-pf-next="deal"][href="#/campaigns"]').count() >= 1, 'own profile: "0 completed" links to paid briefs');
    ok(await s.p.locator('[data-pf-next="first-deal"]').count() === 1, 'own profile: zero deals at a glance links to the first deal');

    // ---- Find Creators while previewing business from a creator account ----
    await s.p.evaluate(() => window.setRole('brand'));
    await go(s.p, '#/creators');
    await s.p.waitForSelector('[data-cl-creator]', { timeout: 10000 });
    const gate = await s.p.locator('[data-cl-creator]').innerText();
    ok(/previewing the business layout from a creator account/.test(gate), 'gate: names the preview', gate.slice(0, 200));
    ok(await s.p.locator('[data-cl-gate-limits] li').count() === 3 && /Sample creators are not shown to signed-in accounts/.test(gate), 'gate: lists the limits, including why samples are hidden');
    ok(await s.p.locator('[data-cl-creator] a[href="#/campaigns"]').count() === 1, 'gate: points at Find Deals');
    await s.p.locator('[data-cl-back-creator]').click(); await s.p.waitForTimeout(300);
    ok(await s.p.evaluate(() => window.role) === 'creator', 'gate: "Back to the creator layout" switches back');
    await go(s.p, '#/settings');
    ok(/shows its layout only/.test(await s.p.locator('[data-role-limits]').innerText()), 'settings: preview limits spelled out');
    await s.ctx.close();
  } finally { await b.close(); }
  ok(errs.length === 0, 'no page errors', errs.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
