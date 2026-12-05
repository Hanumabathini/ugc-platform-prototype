/* Chart filters on "Your numbers" (HC-14.10) end to end against the REAL Supabase project. Read-only: no records are created.
 *   for the brand and the creator: with each delivery state and each payment filter, the per-deal rows equal my_analytics() deals
 *   filtered the same way, the CSV has one line per shown row plus the header, and Clear filters restores every deal
 * LIVE_CREDS=... node tests/live-analytics-filters.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  const admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), admin, third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator, 'brand and creator test accounts present');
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
    const t0 = Date.now();
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    console.log('sign-in', who, (Date.now() - t0) + ' ms');
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  const ready = (p, kind) => p.waitForSelector('[data-live-ready' + (kind ? '="' + kind + '"' : '') + '], [data-live-unavailable], [data-live-denied]', { timeout: 30000 });
  async function desk(s) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(s.p, 'desk');
  }
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const D = 'details';
  const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error); return r.data; };
  const rowsN = s => s.p.locator('[data-an-deals] tbody tr').count();
  async function csvLines(s) {
    const [dl] = await Promise.all([s.p.waitForEvent('download', { timeout: 15000 }), s.p.click('[data-an-csv]')]);
    const text = await new Promise(async (res, rej) => { try { const st = await dl.createReadStream(); let t = ''; st.on('data', c => t += c); st.on('end', () => res(t)); } catch (e) { rej(e); } });
    return text.trim().split(/\r?\n/).length;
  }
  const want = (a, st) => (a.deals || []).filter(d => {
    if (st.delivery && d.delivery !== st.delivery) return false;
    if (st.pay === 'owing' && !(+d.outstanding > 0)) return false;
    if (st.pay === 'paid' && !(+d.outstanding === 0 && +d.agreed > 0 && !d.closed)) return false;
    if (st.pay === 'closed' && !d.closed) return false;
    return true;
  }).length;
  let brand, creator;
  try {
    [brand, creator] = await Promise.all([session('brand'), session('creator')]);
    for (const [who, s] of [['brand', brand], ['creator', creator]]) {
      const a = must(await rpc(s, 'my_analytics'), who + ' analytics');
      await desk(s);
      await s.p.waitForSelector('[data-an-ready]', { timeout: 60000 });
      ok(await s.p.locator('[data-an-filters]').count() === 1 || !(a.deals || []).length && !(a.money || []).length, who + ': the filter bar is shown');
      if (!(a.deals || []).length) { ok(true, who + ': no signed deals, nothing to filter'); continue; }
      ok(await rowsN(s) === a.deals.length, who + ': by default one row per deal');
      const all = ['', 'not_submitted', 'in_review', 'changes_requested', 'approved'];
      for (const dv of all) {
        await s.p.selectOption('[data-an-f=delivery]', dv);
        const n = want(a, { delivery: dv }); const shown = await rowsN(s);
        ok(shown === n, who + ': delivery "' + (dv || 'any') + '" shows ' + n + ' deals', shown);
      }
      await s.p.selectOption('[data-an-f=delivery]', '');
      for (const pay of ['owing', 'paid', 'closed']) {
        await s.p.selectOption('[data-an-f=pay]', pay);
        const n = want(a, { pay }); const shown = await rowsN(s);
        ok(shown === n, who + ': payment "' + pay + '" shows ' + n + ' deals', shown);
        if (n > 0) ok(await csvLines(s) === n + 1, who + ': the CSV for "' + pay + '" has ' + n + ' rows plus the header');
      }
      await s.p.click('[data-an-reset]');
      ok(await rowsN(s) === a.deals.length, who + ': Clear filters restores every deal');
    }
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
