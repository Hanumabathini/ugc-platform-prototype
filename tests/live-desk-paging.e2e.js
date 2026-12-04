/* Brand desk paging on the REAL project (B14): the connected-deals desk must stay fast with 60+ briefs and deals.
 *   brand    desk loads with at most 20 REST/RPC requests and applicants for only the 10 newest briefs;
 *            "Show 10 more briefs" fetches the next 10 (10 requests), keeps order and moves focus to the first new
 *            brief; long deal lists show 20 rows and "Show all N" reveals the rest in place (no requests)
 *   creator  long open-brief and deal lists show 20 rows with "Show all N"
 * Read-only. LIVE_CREDS=/path/to/test-login.txt node tests/live-desk-paging.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
function creds() {
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const other = b => /Unrelated|Test Admin/.test(b.name || '');
  return { brand: blocks.find(b => b.role === 'business' && !other(b)), creator: blocks.find(b => b.role === 'creator') };
}

(async () => {
  const C = creds();
  const browser = await chromium.launch();
  const errs = [];
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email); await p.fill('#loginPassword', C[who].password); await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    const s = { ctx, p, reqs: [] };
    p.on('request', r => { if (/supabase\.co\/(rest|functions)\//.test(r.url())) s.reqs.push(r.url()); });
    return s;
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => { const r = await window.CH_AUTH.client.rpc(n, a || {}); return r.error ? null : r.data; }, [name, args]);
  try {
    const [brand, creator] = await Promise.all([session('brand'), session('creator')]);
    const p = brand.p;
    const briefs = await p.evaluate(async () => { const o = await DealData.live.orgs(); return o[0] ? (await DealData.live.orgBriefs(o[0].id)).map(b => b.title) : []; });
    const deals = (await rpc(brand, 'my_deals')).filter(d => d.my_side === 'business');
    ok(briefs.length > 20 && deals.length > 20, 'brand has more than 20 briefs and deals (paging applies)', briefs.length + ' briefs, ' + deals.length + ' deals');

    brand.reqs.length = 0;
    const t0 = Date.now();
    await p.evaluate(() => { location.hash = '#/deal-room/live'; });
    await p.waitForSelector('[data-live-ready="desk"]', { timeout: 30000 });
    const ms = Date.now() - t0;
    await p.waitForSelector('[data-an-ready]', { timeout: 30000 });
    const apps1 = brand.reqs.filter(u => /brief_applicants/.test(u)).length;
    ok(brand.reqs.length <= 20, 'brand desk loads with at most 20 requests', brand.reqs.length + ' requests');
    ok(apps1 === 10, 'applicants fetched for the 10 newest briefs only', apps1);
    ok(ms < 10000, 'brand desk ready in under 10 s', ms + ' ms');
    console.log('     (desk ready in ' + ms + ' ms, ' + brand.reqs.length + ' requests)');
    const titles = () => p.$$eval('[data-live-briefs] > li > div > b', bs => bs.map(b => b.textContent));
    let t = await titles();
    ok(t.length === 10 && t.every((x, i) => x === briefs[i]), 'first 10 briefs, newest first', t.length);
    ok(new RegExp('Showing 10 of ' + briefs.length).test(await p.innerText('[data-briefs-count]')), 'says "Showing 10 of ' + briefs.length + '"');

    brand.reqs.length = 0;
    await p.click('[data-live="more-briefs"]');
    await p.waitForFunction(() => document.querySelectorAll('[data-live-briefs] > li').length === 20, null, { timeout: 20000 });
    t = await titles();
    ok(t.every((x, i) => x === briefs[i]), 'next 10 briefs appended in order');
    ok(brand.reqs.filter(u => /brief_applicants/.test(u)).length === 10 && brand.reqs.length === 10, '"Show more" makes exactly 10 applicant requests', brand.reqs.length);
    ok(await p.evaluate(() => document.activeElement === document.querySelectorAll('[data-live-briefs] > li')[10]), 'focus moves to the first newly shown brief');
    ok(await p.locator('[data-live-briefs] > li').nth(15).locator('p.ccx-muted, ul').count() > 0, 'new briefs show applicants or "No applicants yet"');

    // deals list
    const vis = () => p.$$eval('[data-live-deals] > li', ls => ls.filter(l => !l.hidden).length);
    ok(await vis() === 20, 'deal list shows 20 rows first', await vis());
    brand.reqs.length = 0;
    await p.click('section:has([data-live-deals]) [data-live="more-rows"]');
    ok(await vis() === deals.length && brand.reqs.length === 0, '"Show all" reveals every deal in place, no requests', (await vis()) + '/' + deals.length);
    ok(await p.locator('section:has([data-live-deals]) [data-rows-more]').count() === 0, 'the "Show all" row goes away');
    if (OUT) await p.screenshot({ path: path.join(OUT, 'brand-desk-paged.png'), fullPage: false });

    // creator lists
    const c = creator.p;
    await c.evaluate(() => { location.hash = '#/deal-room/live'; });
    await c.waitForSelector('[data-live-ready="desk"]', { timeout: 30000 });
    const open = await c.$$eval('[data-live-open] > li', ls => [ls.length, ls.filter(l => !l.hidden).length]);
    if (open[0] > 20) {
      ok(open[1] === 20, 'creator: open briefs show 20 rows first', open.join('/'));
      await c.click('section:has([data-live-open]) [data-live="more-rows"]');
      ok(await c.$$eval('[data-live-open] > li', ls => ls.every(l => !l.hidden)), 'creator: "Show all" reveals every open brief');
    } else ok(open[0] === open[1], 'creator: short open-brief list fully shown', open.join('/'));
    const cd = await c.$$eval('[data-live-deals] > li', ls => [ls.length, ls.filter(l => !l.hidden).length]);
    ok(cd[0] <= 20 ? cd[1] === cd[0] : cd[1] === 20, 'creator: deal list paged at 20', cd.join('/'));
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
