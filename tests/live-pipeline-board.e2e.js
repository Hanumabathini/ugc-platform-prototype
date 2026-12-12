/* Deals pipeline board (research idea R2) against the REAL Supabase project (needs migration 20261203140000_deal_pipeline).
 * Read only: the creator and the brand read deal_pipeline and see the board on the desk. Nothing is written.
 * LIVE_CREDS=... node tests/live-pipeline-board.e2e.js [shots-dir]   (BASE_URL optional) */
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
  try {
    for (const who of ['creator', 'brand']) {
      const s = await session(who);
      const d = await rpc(s, 'deal_pipeline');
      ok(!d.error && d.data && Array.isArray(d.data.rows) && d.data.side === (who === 'creator' ? 'creator' : 'business'), who + ': deal_pipeline answers', d.error);
      const c = d.data ? d.data.counts : {};
      ok(d.data && d.data.rows.length === c.lead + c.in_talks + c.signed + c.paid, who + ': counts add up to the rows');
      ok(d.data && d.data.rows.every(r => ['lead', 'in_talks', 'signed', 'paid'].includes(r.stage) && Array.isArray(r.invoices)), who + ': every row has a stage and an invoice list');
      await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
      await s.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(s.p, 'desk');
      await s.p.waitForSelector('[data-pb][data-pb-ready]', { timeout: 30000 }).catch(() => {});
      ok(await s.p.locator('[data-pb-col]').count() === (d.data && d.data.rows.length ? 4 : 0), who + ': desk shows the board');
      if (OUT) await s.p.screenshot({ path: path.join(OUT, 'pipeline-' + who + '.png'), fullPage: true });
      await s.ctx.close();
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
