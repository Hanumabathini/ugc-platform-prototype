/* Payments board (HC-11.03 / 11.08 / 11.09) end to end against the REAL Supabase project.
 * A signed deal with a deposit that is already past due. Then:
 *   - the brand opens the board on the desk: the deposit and balance rows show, the deposit as overdue
 *   - the brand reports part of the deposit: the row is awaiting receipt; the creator sees "Confirm receipt"
 *   - the creator confirms: the row is partly paid (still overdue); the board sums match my_analytics
 *   - a third account sees none of these rows
 * Cleanup: the brief is closed.
 * LIVE_CREDS=... node tests/live-payment-board.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const tag = 'PB' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error); return r.data; };
  const made = [];
  let brand, creator, third, orgId;
  const D = 'details[data-payment-board]';
  async function openBoard(s) {
    await desk(s);
    await s.p.waitForSelector(D, { timeout: 30000 });
    await s.p.locator(D + ' > summary').click();
    await s.p.waitForSelector(D + '[data-pb-done="1"], [data-pb-error]', { timeout: 60000 });
  }
  const rowOf = (s, title) => s.p.locator('[data-pb-row]').filter({ hasText: title });
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    const creatorId = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const title = tag + ' board';
    const briefId = must(await rpc(brand, 'create_brief', { target_org: orgId, terms: { title, description: 'board test', budget_minor: 100000, currency: 'USD', deadline: day(20), deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 1, revision_allowance: 1 } }), 'create brief');
    made.push(briefId);
    must(await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' }), 'open');
    must(await rpc(creator, 'apply_to_brief', { target_brief: briefId, read_version: 1, application_note: 'board test' }), 'apply');
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creatorId }), 'invite');
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }), 'respond');
    const ag = must(await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creatorId, terms: { amount_minor: 100000, currency: 'USD', deposit_minor: 30000, deposit_due_date: day(-5), payment_due_days: 15, deliverables: 'One vertical video.', production_deadline: day(10), revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' } }), 'propose');
    const hash = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id)).data[0].terms_hash, ag);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'creator signs');
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'brand signs');

    // server: sides and strangers
    const bb = must(await rpc(brand, 'my_payment_board'), 'brand board');
    const mine = bb.rows.filter(r => r.brief_id === briefId);
    ok(bb.side === 'business' && mine.length === 2, 'server: the brand board has the deal as two rows', JSON.stringify(mine.map(r => r.kind)));
    const dep = mine.find(r => r.kind === 'deposit');
    ok(dep && dep.overdue === true && dep.days_overdue >= 5 && +dep.outstanding === 30000, 'server: the past-due deposit is overdue with 30000 outstanding', JSON.stringify(dep));
    const tb = must(await rpc(third, 'my_payment_board'), 'third board');
    ok(!tb.rows.some(r => r.brief_id === briefId), 'server: a third account sees none of the rows');
    const cb = must(await rpc(creator, 'my_payment_board'), 'creator board');
    ok(cb.side === 'creator' && cb.rows.some(r => r.brief_id === briefId), 'server: the creator board has the deal');

    // the brand reads it on the desk
    await openBoard(brand);
    const dr = rowOf(brand, title).filter({ hasText: 'Deposit' });
    ok(/Overdue \d+ days?/.test(await dr.innerText()), 'brand desk: the deposit row says overdue');
    await shot(brand.p, 'board-brand');

    // part of the deposit reported, then confirmed
    const rep = must(await rpc(brand, 'report_payment', { target_obligation: dep.obligation_id, paid_amount_minor: 10000, paid_date: day(0), paid_method: 'Bank transfer', paid_reference: tag }), 'report');
    await openBoard(creator);
    ok(/Confirm receipt/.test(await rowOf(creator, title).filter({ hasText: 'Deposit' }).innerText()), 'creator desk: the reported deposit says Confirm receipt');
    must(await rpc(creator, 'respond_to_payment_report', { target_report: rep, received: true, response_note: '' }), 'confirm');
    await openBoard(brand);
    const after = await rowOf(brand, title).filter({ hasText: 'Deposit' }).innerText();
    ok(/Partly paid/.test(after) && /Overdue/.test(after) && /\$100\.00/.test(after), 'brand desk: partly paid, still overdue, $100.00 confirmed', after);
    await brand.p.click('[data-pb-filter="partial"]');
    ok(await rowOf(brand, title).count() === 1, 'brand desk: the Partly paid filter keeps the deposit and drops the balance');
    const a = must(await rpc(brand, 'my_analytics'), 'analytics');
    const nb = must(await rpc(brand, 'my_payment_board'), 'board again');
    const usd = (a.money || []).find(m => m.currency === 'USD') || {};
    ok(nb.rows.filter(r => r.currency === 'USD').reduce((n, r) => n + +r.outstanding, 0) === +usd.outstanding && nb.rows.filter(r => r.currency === 'USD').reduce((n, r) => n + +r.confirmed, 0) === +usd.confirmed, 'server: board sums equal my_analytics for USD');
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    if (brand) for (const id of made) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
