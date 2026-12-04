/* Opportunity filters and saved briefs (HC-04.08) end to end against the REAL Supabase project:
 * the brand publishes two briefs; search_open_briefs filters them on the server (text, budget, usage,
 * platform, due within, sort) and refuses bad input; the creator desk filter form, Save toggle,
 * "Saved only", kept filters and Clear work; a business account cannot save; the unrelated third
 * account sees none of the creator's saved briefs; the form fits a phone. Test briefs are closed after.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-opportunities.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
const TEST_ALLOWANCE = 10000;
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
function creds() {
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  const admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), admin, third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'brand, creator and third test accounts present');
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

  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  let brand, creator, third;
  const made = [];
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
    ok(org && org.org_id, 'brand: organization found');
    const tag = 'OPPE2E' + Date.now().toString(36);
    const mk = async (t) => {
      const b = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: Object.assign({ description: 'Filter test brief.', currency: 'usd', deadline_time_zone: 'America/Chicago', deliverable_count: 1, revision_allowance: 1 }, t) });
      if (b.data) { made.push(b.data); await rpc(brand, 'set_brief_status', { target_brief: b.data, next_status: 'open' }); }
      return b;
    };
    const a = await mk({ title: tag + ' Organic reel', budget_minor: 40000, deadline: day(5), usage: 'organic', platforms: 'Instagram Reels' });
    const b = await mk({ title: tag + ' Paid TikTok', budget_minor: 150000, deadline: day(40), usage: 'paid', paid_usage_days: 30, platforms: 'TikTok' });
    ok(!a.error && !b.error, 'brand: publishes two test briefs', a.error || b.error);

    // server-side filters
    const s = async args => (await rpc(creator, 'search_open_briefs', Object.assign({ search_text: tag }, args))).data || [];
    ok((await s({})).map(r => r.brief_id).join() === [b.data, a.data].join(), 'server: text search, newest first');
    ok((await s({ min_budget_minor: 100000 })).map(r => r.brief_id).join() === b.data, 'server: minimum budget');
    ok((await s({ usage_filter: 'organic' })).map(r => r.brief_id).join() === a.data, 'server: organic only');
    ok((await s({ platform_text: 'tiktok' })).map(r => r.brief_id).join() === b.data, 'server: platform');
    ok((await s({ due_within_days: 7 })).map(r => r.brief_id).join() === a.data, 'server: due within 7 days');
    ok((await s({ sort_by: 'deadline' })).map(r => r.brief_id).join() === [a.data, b.data].join(), 'server: soonest deadline first');
    const bad = await rpc(creator, 'search_open_briefs', { sort_by: 'random' });
    ok(/Unknown sort/.test(bad.error || ''), 'server: refuses an unknown sort', bad.error);
    const brandSave = await rpc(brand, 'set_brief_saved', { target_brief: a.data, keep: true });
    ok(/Only creator accounts/.test(brandSave.error || ''), 'server: a business account cannot save briefs', brandSave.error);

    // the creator desk: filter form, save toggle, saved only
    const p = creator.p;
    await p.evaluate(() => { sessionStorage.removeItem('creatorhub.liveOpp.filters'); location.hash = '#/deal-room/live'; });
    await p.waitForSelector('[data-live-ready="desk"] [data-opp-filters]', { timeout: 30000 });
    await p.fill('[data-opp-filters] input[name="q"]', tag);
    await p.click('[data-opp-filters] button[type="submit"]');
    await p.waitForFunction(t => { const l = document.querySelectorAll('[data-live-open] > li'); return l.length === 2 && [...l].every(x => x.textContent.includes(t)); }, tag, { timeout: 20000 });
    ok(/^2 open briefs match these filters/.test((await p.textContent('[data-opp-count]')).trim()), 'desk: count reflects the filter', await p.textContent('[data-opp-count]'));
    await p.selectOption('[data-opp-filters] select[name="usage"]', 'paid');
    await p.click('[data-opp-filters] button[type="submit"]');
    await p.waitForFunction(() => document.querySelectorAll('[data-live-open] > li').length === 1, null, { timeout: 20000 });
    ok((await p.textContent('[data-live-open] > li')).includes(tag + ' Paid TikTok'), 'desk: usage filter shows only the paid brief');
    const btn = p.locator('[data-live-open] > li [data-live="save-brief"]').first();
    ok(await btn.getAttribute('aria-pressed') === 'false', 'desk: brief starts unsaved');
    await btn.click();
    await p.waitForFunction(() => { const x = document.querySelector('[data-live-open] [data-live="save-brief"]'); return x && x.getAttribute('aria-pressed') === 'true' && !x.disabled; }, null, { timeout: 20000 });
    ok((await btn.textContent()).trim() === 'Saved', 'desk: Save toggles to Saved');
    // reload: filters kept for the tab, saved state from the server
    await p.reload();
    await p.waitForSelector('[data-live-ready="desk"] [data-opp-filters]', { timeout: 30000 });
    ok(await p.inputValue('[data-opp-filters] input[name="q"]') === tag && await p.inputValue('[data-opp-filters] select[name="usage"]') === 'paid', 'desk: filters kept after reload');
    ok(await p.getAttribute('[data-live-open] [data-live="save-brief"]', 'aria-pressed') === 'true', 'desk: saved state comes back from the server');
    await p.selectOption('[data-opp-filters] select[name="usage"]', '');
    await p.check('[data-opp-filters] input[name="saved"]');
    await p.click('[data-opp-filters] button[type="submit"]');
    await p.waitForFunction(() => document.querySelectorAll('[data-live-open] > li').length === 1, null, { timeout: 20000 });
    ok((await p.textContent('[data-live-open] > li')).includes('Paid TikTok'), 'desk: Saved only lists the saved brief');
    await shot(p, 'opportunities-creator');
    ok(((await rpc(third, 'search_open_briefs', { search_text: tag, saved_only: true })).data || []).length === 0, 'third: sees none of the creator\u2019s saved briefs');
    // clear filters
    await p.click('[data-live="opp-clear"]');
    await p.waitForFunction(() => { const q = document.querySelector('[data-live-ready="desk"] [data-opp-filters] input[name="q"]'); return q && q.value === '' && !document.querySelector('[data-live="opp-clear"]'); }, null, { timeout: 20000 });
    ok(true, 'desk: Clear filters resets the form');
    // unsave via server and closed briefs drop out
    const un = await rpc(creator, 'set_brief_saved', { target_brief: b.data, keep: false });
    ok(un.data === false && !un.error, 'creator: un-saves', un.error);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.reload();
    await p.waitForSelector('[data-live-ready="desk"] [data-opp-filters]', { timeout: 30000 });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: filter form fits without sideways scroll', over);
    await shot(p, 'opportunities-phone');
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    for (const id of made) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
    if (creator) await creator.p.evaluate(() => sessionStorage.removeItem('creatorhub.liveOpp.filters')).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
