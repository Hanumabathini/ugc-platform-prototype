/* Kill fee and payment-term presets (research idea B2) against the REAL Supabase project. Read-only.
 * Needs migration 20261203132000_payment_presets.sql applied. Both sides read the kill fee for a signed deal (if
 * there is one) and for a terms version; the third account is refused; the brand's offer builder shows the presets.
 * Nothing is proposed, signed or cancelled.
 * LIVE_CREDS=... node tests/live-payment-presets.e2e.js [shots-dir]   (BASE_URL optional) */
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
    const signed = deals.filter(d => d.executed_agreement_id)[0], any = deals.filter(d => d.latest_agreement_id)[0];
    if (any) {
      const k = await rpc(brand, 'agreement_kill_fee', { target_agreement: any.latest_agreement_id });
      ok(!k.error && k.data && typeof k.data.set === 'boolean' && 'deposit_minor' in k.data, 'brand: kill fee and deposit for a terms version', k.error);
      const x = await rpc(third, 'agreement_kill_fee', { target_agreement: any.latest_agreement_id });
      ok(!!x.error, 'third account: cannot read another deal\'s terms', x.error);
    } else console.log('skip: the brand test account has no terms yet');
    if (signed) {
      const b = await rpc(brand, 'deal_kill_fee', { target_brief: signed.brief_id, target_creator: signed.creator_id });
      ok(!b.error && b.data && 'max_owed_minor' in b.data && 'cancellable' in b.data, 'brand: what a cancellation would owe today', b.error);
      const cid = await creator.p.evaluate(() => window.CH_AUTH.user.id);
      if (cid === signed.creator_id) {
        const c = await rpc(creator, 'deal_kill_fee', { target_brief: signed.brief_id, target_creator: signed.creator_id });
        ok(!c.error && c.data && c.data.agreement_id === b.data.agreement_id, 'creator: the same figures', c.error);
      } else console.log('skip: the signed deal is with another creator');
      const t = await rpc(third, 'deal_kill_fee', { target_brief: signed.brief_id, target_creator: signed.creator_id });
      ok(!!t.error, 'third account: refused', t.error);
    } else console.log('skip: no signed deal on the brand test account');
    const p = deals.filter(d => d.invitation_status === 'accepted')[0] || any;
    if (p) {
      await brand.p.evaluate(h => { location.hash = h; }, '#/deal-room/live/' + p.brief_id + '/' + p.creator_id);
      await brand.p.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 }).catch(() => {});
      await brand.p.evaluate(() => document.querySelectorAll('form[data-live-form="propose"]').forEach(f => { const d = f.closest('details'); if (d) d.open = true; }));
      await brand.p.waitForTimeout(1500);
      const forms = await brand.p.locator('form[data-live-form="propose"]').count();
      ok(forms === 0 || await brand.p.locator('form[data-live-form="propose"] [data-pp]').count() === forms, 'deal page: every offer form has the presets', forms);
      if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'payment-presets-brand.png'), fullPage: true });
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
