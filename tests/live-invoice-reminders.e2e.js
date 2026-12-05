/* Invoices on the deal page + polite payment reminders (platform upgrade 8) against the REAL Supabase project. Read-only.
 * Needs migration 20261203124000_invoice_reminders.sql applied. Uses the creator test account's newest invoice (if any):
 * the creator and the brand read invoice_reminder_status, the third account is refused, the brand cannot send, and the
 * deal page shows the invoice and the reminder panel. No reminder is sent, so nothing needs cleaning up.
 * LIVE_CREDS=... node tests/live-invoice-reminders.e2e.js [shots-dir]   (BASE_URL optional) */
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

  let brand, creator, third;
  try {
    [brand, creator, third] = [await session('brand'), await session('creator'), await session('third')];
    const inv = await creator.p.evaluate(async () => {
      const r = await window.CH_AUTH.client.from('invoices').select('id,number,obligation_id,agreement_id').order('issued_at', { ascending: false }).limit(1);
      return r.data && r.data[0];
    });
    if (!inv) console.log('skip: the creator test account has no invoice yet (issue one from a signed deal to exercise this)');
    else {
      const s = await rpc(creator, 'invoice_reminder_status', { target_invoice: inv.id });
      ok(!s.error && s.data && s.data.number === inv.number && s.data.is_creator === true && Array.isArray(s.data.reminders), 'creator: status for ' + inv.number, s.error);
      ok(s.data && Number(s.data.outstanding_minor) >= 0 && (s.data.can_send || !!s.data.blocked_reason), 'creator: can send now, or a reason why not');
      const bs = await rpc(brand, 'invoice_reminder_status', { target_invoice: inv.id });
      ok(!bs.error && bs.data && bs.data.is_creator === false && bs.data.can_send === false, 'brand: reads the status, cannot send', bs.error);
      const bsend = await rpc(brand, 'send_invoice_reminder', { target_invoice: inv.id, note: '' });
      ok(!!bsend.error && /Only the creator/.test(bsend.error), 'brand: sending is refused', bsend.error);
      const t = await rpc(third, 'invoice_reminder_status', { target_invoice: inv.id });
      ok(!!t.error, 'third account: refused');
      const ag = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('brief_id,creator_id').eq('id', id)).data[0], inv.agreement_id);
      await creator.p.evaluate(([b, c2]) => { location.hash = '#/deal-room/live/' + b + '/' + c2; }, [ag.brief_id, ag.creator_id]);
      await ready(creator.p, 'deal');
      await creator.p.waitForSelector('[data-inv-box="' + inv.obligation_id + '"] [data-ir-panel], [data-ir-unavailable]', { timeout: 30000 }).catch(() => {});
      ok(await creator.p.locator('[data-inv-box="' + inv.obligation_id + '"] [data-ir-panel]').count() === 1, 'deal page: invoice and reminder panel shown');
      if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'invoice-reminders.png'), fullPage: true });
      await creator.p.evaluate(id => { location.hash = '#/deal-room/invoices/' + id; }, inv.id);
      await creator.p.waitForSelector('[data-ir-doc] [data-ir-panel]', { timeout: 30000 }).catch(() => {});
      ok(await creator.p.locator('[data-real-invoice-doc] + [data-ir-doc]').count() === 1, 'invoice page: reminder panel under the document');
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
