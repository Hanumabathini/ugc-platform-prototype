/* Brand kit on briefs (research idea R3) against the REAL Supabase project. Read-only.
 * Needs migration 20261203141000_brand_kits.sql applied. The brand reads its workspace kit and sees the card on its
 * desk; the third account can neither read nor edit it; the creator reads kits for open briefs. Nothing is saved or uploaded.
 * LIVE_CREDS=... node tests/live-brand-kit.e2e.js [shots-dir]   (BASE_URL optional) */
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
  async function desk(s) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(s.p, 'desk');
  }
  try {
    const [brand, creator, third] = [await session('brand'), await session('creator'), await session('third')];
    const ws = await rpc(brand, 'my_workspaces');
    const org = ((ws.data || []).find(w => w.is_active) || (ws.data || [])[0] || {}).org_id;
    ok(!!org, 'brand: has a workspace', ws.error);
    if (org) {
      const k = await rpc(brand, 'my_brand_kit', { target_org: org });
      ok(!k.error && (k.data === null || (k.data.org_id === org && Array.isArray(k.data.colours))), 'brand: reads its brand kit (or none yet)', k.error);
      const x = await rpc(third, 'my_brand_kit', { target_org: org });
      ok(!!x.error, 'third account: cannot read another workspace\'s kit', x.error);
      const m = await rpc(third, 'save_brand_kit', { target_org: org, kit: { tone: 'x' } });
      ok(!!m.error, 'third account: cannot edit it', m.error);
      await desk(brand);
      await brand.p.waitForSelector('[data-bk-own][data-bk-ready]', { timeout: 15000 }).catch(() => {});
      ok(await brand.p.locator('[data-bk-own]').count() === 1, 'business desk: the Brand kit card is there');
      if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'brand-kit-desk.png'), fullPage: true });
    }
    const open = await rpc(creator, 'search_open_briefs', { page_size: 20 });
    const ids = (open.data || []).map(b => b.brief_id);
    if (ids.length) {
      const r = await rpc(creator, 'brief_brand_kits', { target_briefs: ids });
      ok(!r.error && Array.isArray(r.data) && r.data.every(x => ids.includes(x.brief_id) && x.kit && Array.isArray(x.kit.colours)), 'creator: kits for open briefs', r.error);
      await desk(creator);
      await creator.p.waitForTimeout(2500);
      const shown = await creator.p.locator('[data-bk-b]').count();
      ok(shown <= (r.data || []).length, 'creator desk: a panel only where there is a kit', shown);
      if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'brand-kit-creator.png'), fullPage: true });
    } else console.log('skip: no open briefs');
    const big = await rpc(creator, 'brief_brand_kits', { target_briefs: [] });
    ok(!!big.error, 'an empty list is refused', big.error);
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
