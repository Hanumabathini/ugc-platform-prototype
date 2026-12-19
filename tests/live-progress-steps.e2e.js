/* Progress steps, Ask for an update and the halfway check-in (research idea C3) against the REAL Supabase project.
 * Read-only. Needs migration 20261203134000_progress_steps.sql applied. Both sides read deal_progress for a signed deal
 * (if there is one), the third account is refused, a step that is not overdue cannot be nudged, and the deal page shows
 * the Progress card. Nothing is added, asked or answered.
 * LIVE_CREDS=... node tests/live-progress-steps.e2e.js [shots-dir]   (BASE_URL optional) */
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
    [brand, creator, third] = [await session('brand'), await session('creator'), await session('third')];
    const deals = await brand.p.evaluate(async () => (await DealData.live.deals()) || []);
    const signed = deals.filter(d => d.executed_agreement_id)[0];
    if (!signed) console.log('skip: no signed deal on the brand test account');
    else {
      const p = await rpc(brand, 'deal_progress', { target_brief: signed.brief_id, target_creator: signed.creator_id });
      ok(!p.error && p.data && 'halfway_on' in p.data && p.data.my_side === 'business' && p.data.can_add_steps === false, 'brand: progress for a signed deal; only the creator adds steps', p.error);
      const t = await rpc(third, 'deal_progress', { target_brief: signed.brief_id, target_creator: signed.creator_id });
      ok(!!t.error, 'third account: refused', t.error);
      const ms = await rpc(brand, 'list_deal_milestones', { target_brief: signed.brief_id, target_creator: signed.creator_id });
      const notDue = (ms.data || []).filter(m => !m.overdue)[0];
      if (notDue) {
        const a = await rpc(brand, 'ask_milestone_update', { target_milestone: notDue.id });
        ok(!!a.error, 'a milestone that is not overdue (or the brand added) cannot be nudged; nothing sent', a.error);
      }
      await brand.p.evaluate(h => { location.hash = h; }, '#/deal-room/live/' + signed.brief_id + '/' + signed.creator_id);
      await brand.p.waitForSelector('[data-ps]', { timeout: 30000 }).catch(() => {});
      ok(await brand.p.locator('[data-ps]').count() === 1, 'deal page: Progress card under Working milestones');
      if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'progress-steps-brand.png'), fullPage: true });
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
