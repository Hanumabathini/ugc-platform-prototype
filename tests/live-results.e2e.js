/* Brand-reported results with paid and organic apart (HC-14.06/07/08) end to end against the REAL Supabase project.
 * A signed deal. Then:
 *   - the brand imports a CSV from the deal page: totals show Paid, Organic and Not stated apart; the page says
 *     "Brand-reported, not verified"; the server holds the rows with minor-unit spend
 *   - the creator reads the same totals and has no import form; the creator and a third account cannot import (server)
 *   - a CSV whose funnel grows is refused in the browser; a row the server refuses (a repeat) leaves the earlier rows untouched
 *   - Replace swaps the rows; my_results_split adds paid and organic over the caller's deals
 * Cleanup: the brief is closed.
 * LIVE_CREDS=... node tests/live-results.e2e.js [shots-dir]   (BASE_URL optional) */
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
  async function session(who, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 }, reducedMotion: 'reduce' });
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
  async function act(p, fn) {
    await fn();
    await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
    await p.waitForTimeout(250);
    await ready(p);
    return await p.locator('[data-live-err]').first().innerText().catch(() => '');
  }
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const tag = 'RS' + Date.now().toString(36);
  const made = [];
  let brand, creator, third, orgId;
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error); return r.data; };
  const HEAD = 'date,asset,channel,spend_usd,impressions,clicks,landing_views,conversions,placement\n';
  async function openDeal(s, briefId, creatorId) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(h => { location.hash = h; }, '#/deal-room/live/' + briefId + '/' + creatorId);
    await s.p.waitForSelector('[data-rs-ready]', { timeout: 45000 });
  }
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    const creatorId = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const briefId = must(await rpc(brand, 'create_brief', { target_org: orgId, terms: { title: tag + ' results', description: 'results test', budget_minor: 40000, currency: 'USD', deadline: day(20), deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 1, revision_allowance: 2, platforms: 'TikTok' } }), 'create_brief');
    made.push(briefId);
    must(await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' }), 'open');
    must(await rpc(creator, 'apply_to_brief', { target_brief: briefId, read_version: 1, application_note: 'results test' }), 'apply');
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creatorId }), 'invite');
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }), 'respond');
    const ag = must(await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creatorId, terms: { amount_minor: 40000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video.', production_deadline: day(10), revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' } }), 'propose');
    const hash = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id)).data[0].terms_hash, ag);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'creator signs');
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'brand signs');

    // not signed deals and strangers
    let r = await rpc(third, 'import_deal_results', { target_brief: briefId, target_creator: creatorId, result_rows: [{ date: '2026-11-01', asset: 'x', channel: 'y', placement: 'paid', spend_minor: 1, impressions: 1, clicks: 1, landing_views: 1, conversions: 1 }], replace_existing: false });
    ok(/Deal not found/.test(r.error || ''), 'third account: cannot import', r.error);
    r = await rpc(creator, 'import_deal_results', { target_brief: briefId, target_creator: creatorId, result_rows: [{ date: '2026-11-01', asset: 'x', channel: 'y', placement: 'paid', spend_minor: 1, impressions: 1, clicks: 1, landing_views: 1, conversions: 1 }], replace_existing: false });
    ok(/Deal not found/.test(r.error || ''), 'creator: cannot import', r.error);
    r = await rpc(third, 'deal_results', { target_brief: briefId, target_creator: creatorId });
    ok(/Deal not found/.test(r.error || ''), 'third account: cannot read', r.error);

    // the brand imports from the page
    await openDeal(brand, briefId, creatorId);
    ok(/No results yet/.test(await brand.p.locator('[data-results-live]').innerText()), 'brand page: empty state');
    await brand.p.locator('[data-rs-new] summary').click();
    await brand.p.fill('[data-rs-form] textarea[name=csv]', HEAD + '2026-11-01,Hook A,TikTok,10.00,100,10,5,10,paid\n');
    await brand.p.click('[data-rs-form] button[type=submit]'); await brand.p.waitForTimeout(500);
    ok(/Row 2/.test(await brand.p.locator('[data-rs-err]').innerText()), 'brand page: a growing funnel is refused with the row number');
    const csv = HEAD + '2026-11-01,Hook A,TikTok,125.00,10000,400,300,20,paid\n2026-11-02,Hook A,TikTok,0,5000,250,200,10,organic\n2026-11-03,Hook B,Instagram,5.50,100,10,5,1,\n';
    await brand.p.fill('[data-rs-form] textarea[name=csv]', csv);
    await brand.p.click('[data-rs-form] button[type=submit]'); await brand.p.waitForSelector('[data-rs-ready="3"]', { timeout: 45000 });
    const tt = await brand.p.locator('[data-rs-totals]').innerText();
    ok(/Paid/.test(tt) && /Organic/.test(tt) && /Not stated/.test(tt), 'brand page: Paid, Organic and Not stated apart');
    ok(/\$125/.test(await brand.p.locator('[data-rs-placement="paid"]').innerText()) && /\$0/.test(await brand.p.locator('[data-rs-placement="organic"]').innerText()), 'brand page: paid spend $125, organic $0');
    ok(/Brand-reported, not verified/.test(await brand.p.locator('[data-rs-source]').innerText()), 'brand page: labelled brand-reported, not verified');
    await shot(brand.p, 'results-brand');
    const rows = await brand.p.evaluate(async b => (await window.CH_AUTH.client.from('deal_results').select('placement, spend_minor, conversions').eq('brief_id', b).order('row_date')).data, briefId);
    ok(rows.length === 3 && rows[0].spend_minor === 12500 && rows[0].placement === 'paid' && rows[1].placement === 'organic' && rows[2].placement === 'unknown', 'server: three rows with minor-unit spend and placements', JSON.stringify(rows));

    // the creator
    await openDeal(creator, briefId, creatorId);
    const ct = await creator.p.locator('[data-results-live]').innerText();
    ok(/Paid/.test(ct) && /Organic/.test(ct) && /not verified/i.test(ct) && await creator.p.locator('[data-rs-form]').count() === 0, 'creator page: reads the totals, no import form');
    await shot(creator.p, 'results-creator');
    const direct = await creator.p.evaluate(async b => { const x = await window.CH_AUTH.client.from('deal_results').delete().eq('brief_id', b).select(); return { n: (x.data || []).length }; }, briefId);
    ok(direct.n === 0, 'creator: cannot delete rows', JSON.stringify(direct));

    // a refused repeat leaves the rows alone; replace swaps them
    r = await rpc(brand, 'import_deal_results', { target_brief: briefId, target_creator: creatorId, result_rows: [{ date: '2026-11-04', asset: 'New', channel: 'TikTok', placement: 'paid', spend_minor: 100, impressions: 10, clicks: 1, landing_views: 1, conversions: 0 }, { date: '2026-11-01', asset: 'Hook A', channel: 'TikTok', placement: 'paid', spend_minor: 1, impressions: 1, clicks: 1, landing_views: 1, conversions: 1 }], replace_existing: false });
    ok(/Row 2: this date, creative, channel and placement already appear/.test(r.error || ''), 'server: a repeated row refuses the whole call', r.error);
    ok((must(await rpc(brand, 'deal_results', { target_brief: briefId, target_creator: creatorId }), 'read')).count === 3, 'server: earlier rows untouched');
    await brand.p.locator('[data-rs-new] summary').click();
    await brand.p.fill('[data-rs-form] textarea[name=csv]', HEAD + '2026-12-01,Hook C,TikTok,2.00,200,20,10,2,paid\n');
    await brand.p.check('[data-rs-form] input[name=replace]');
    await brand.p.click('[data-rs-form] button[type=submit]'); await brand.p.waitForSelector('[data-rs-ready="1"]', { timeout: 45000 });
    const after = must(await rpc(creator, 'deal_results', { target_brief: briefId, target_creator: creatorId }), 'read 2');
    ok(after.count === 1 && after.totals.paid.spend_minor === 200 && after.totals.organic.rows === 0, 'replace: one row, paid $2.00, no organic');
    const split = must(await rpc(brand, 'my_results_split'), 'split');
    ok(Array.isArray(split) && split.some(x => x.placement === 'paid' && Number(x.spend_minor) >= 200), 'my_results_split lists paid spend');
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
