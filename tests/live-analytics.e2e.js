/* Basic analytics from the shared database (HC-14), end to end, against the REAL Supabase project.
 *   brand / creator  my_analytics() is reported for the signed-in side only; totals equal the per-deal
 *                    rows; a deal both accounts share has the same figures on both sides; signed deals
 *                    match my_deals(); the Deal Room desk shows "Your numbers" with the same values; the
 *                    per-deal CSV downloads with one row per deal
 *   third            (unrelated account) sees none of the brand's or creator's deals
 *   anon             the RPC is refused; the signed-out demo Deal Room has no live analytics
 * Read-only: the run creates no records.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-analytics.e2e.js [shots-dir]   (BASE_URL optional) */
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
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), third };
}
const sum = (a, k) => a.reduce((t, x) => t + Number(x[k] || 0), 0);

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'brand, creator and unrelated test accounts present');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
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
  const fmt = (s, minor, cur) => s.p.evaluate(([m, c]) => {
    const n = Number(m || 0) / 100;
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: String(c).toUpperCase(), maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  }, [minor, cur]);

  try {
    const [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const A = {};
    for (const [who, s, side] of [['brand', brand, 'business'], ['creator', creator, 'creator']]) {
      const r = await rpc(s, 'my_analytics');
      ok(!r.error && r.data && r.data.side === side, who + ': my_analytics reports the ' + side + ' side', r.error || JSON.stringify(r.data).slice(0, 120));
      const a = A[who] = r.data;
      const deals = (await rpc(s, 'my_deals')).data.filter(d => d.my_side === side);
      const signed = deals.filter(d => d.executed_agreement_id);
      ok(a.deals.length === signed.length && a.funnel.signed === signed.length && a.completion.signed === signed.length, who + ': signed deals match my_deals (' + signed.length + ')', a.deals.length + ' vs ' + signed.length);
      ok(a.funnel.applications === deals.filter(d => d.applied_at).length && a.funnel.invitations === deals.filter(d => d.invitation_id).length, who + ': applications and invitations match my_deals');
      const curs = [...new Set(a.deals.map(d => d.currency))].sort();
      ok(JSON.stringify(curs) === JSON.stringify(a.money.map(m => m.currency)), who + ': one money row per currency', curs.join(','));
      let tot = true;
      for (const m of a.money) {
        const ds = a.deals.filter(d => d.currency === m.currency);
        if (+m.agreed !== sum(ds, 'agreed') || +m.confirmed !== sum(ds, 'confirmed') || +m.outstanding !== sum(ds, 'outstanding')) tot = false;
        if (+m.overdue > +m.outstanding) tot = false;
      }
      ok(tot, who + ': money totals equal the per-deal rows; overdue is part of outstanding');
      // HC-08.14: a cancellation waives part of the fee, reported separately.
      ok(a.deals.every(d => +d.confirmed + +d.outstanding + +(d.waived || 0) >= +d.agreed && +d.outstanding >= 0 && +(d.waived || 0) >= 0), who + ': for each deal, confirmed plus outstanding plus waived covers the agreed fee');
      ok(a.money.every(m => +m.waived === sum(a.deals.filter(d => d.currency === m.currency), 'waived')), who + ': waived totals equal the per-deal rows');
      const c = a.completion;
      ok(c.approved + c.in_review + c.changes_requested + c.not_submitted === c.signed, who + ': delivery states add up to signed deals');
      ok(c.paid_in_full === a.deals.filter(d => +d.outstanding === 0).length, who + ': paid in full = deals with nothing outstanding', c.paid_in_full);
      const mon = a.months.reduce((t, x) => t + Number(x.confirmed), 0);
      ok(mon <= sum(a.money, 'confirmed'), who + ': monthly confirmed payments never exceed the total confirmed');
      ok(a.upcoming.every(u => ['deadline', 'payment', 'licence'].includes(u.kind) && u.on_date <= new Date(Date.now() + 31 * 864e5).toISOString().slice(0, 10)), who + ': upcoming items are deadlines, payments or licences within 30 days');
    }
    ok(A.brand.funnel.open_briefs !== null && A.creator.funnel.open_briefs == null, 'open briefs are counted for businesses only');

    // the same deal, seen from both sides
    const shared = A.brand.deals.filter(b => A.creator.deals.some(c => c.brief_id === b.brief_id && c.creator_id === b.creator_id));
    ok(shared.length > 0, 'brand and creator share at least one signed deal', shared.length);
    ok(shared.every(b => { const c = A.creator.deals.find(x => x.brief_id === b.brief_id && x.creator_id === b.creator_id);
      return c.agreed === b.agreed && c.confirmed === b.confirmed && c.outstanding === b.outstanding && c.delivery === b.delivery && c.currency === b.currency; }),
      'shared deals show identical agreed, confirmed, outstanding and delivery figures on both sides');

    // third account sees nothing of theirs
    const t = await rpc(third, 'my_analytics');
    const mine = new Set(A.brand.deals.concat(A.creator.deals).map(d => d.brief_id + ':' + d.creator_id));
    ok(!t.error && t.data && !t.data.deals.some(d => mine.has(d.brief_id + ':' + d.creator_id)), 'third: none of the brand or creator deals appear', t.error);

    // ---- the Deal Room desk shows the same numbers ----
    for (const [who, s] of [['brand', brand], ['creator', creator]]) {
      const a = A[who], p = s.p;
      await p.evaluate(() => { location.hash = '#/deal-room/live'; });
      await p.waitForSelector('[data-analytics-live][data-an-ready]', { timeout: 30000 });
      const side = await p.getAttribute('[data-analytics-live]', 'data-an-ready');
      ok(side === a.side, who + ': "Your numbers" rendered for the right side', side);
      ok(await p.locator('[data-live-deals]').count() >= 0 && await p.evaluate(() => {
        const d = document.querySelector('[data-analytics-live]'), l = document.querySelector('[data-live-deals]');
        return !l || !!(l.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING);
      }), who + ': analytics sit below the deal lists');
      await p.click('[data-an-jump]');
      await p.waitForTimeout(300);
      ok(await p.evaluate(() => { const r = document.querySelector('[data-analytics-live]').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && document.activeElement && document.activeElement.id === 'anTitle'; }), who + ': "Jump to your numbers" scrolls to and focuses the analytics');
      let tiles = true, info = '';
      for (const m of a.money) {
        for (const k of ['agreed', 'confirmed', 'awaiting', 'disputed', 'outstanding']) {
          const shown = (await p.innerText(`[data-an-money="${m.currency}"] [data-an="${k}"] .v`)).trim(), want = await fmt(s, m[k], m.currency);
          if (shown !== want) { tiles = false; info += k + ' ' + shown + '≠' + want + ' '; }
        }
        if (+m.overdue > 0) tiles = tiles && /overdue/.test(await p.innerText(`[data-an-money="${m.currency}"] [data-an="outstanding"]`));
      }
      ok(tiles, who + ': money tiles show the database figures', info);
      ok(await p.locator('[data-an-deals] tbody tr').count() === a.deals.length, who + ': one per-deal row per signed deal');
      const fun = await p.innerText('[data-an-funnel]');
      ok(fun.includes(String(a.funnel.signed)) && fun.includes(String(a.funnel.applications)), who + ': funnel shows the counts');
      ok(await p.locator('[data-an-months] tbody tr').count() === 6, who + ': six months of confirmed payments');
      ok((await p.locator('[data-an-upcoming] li').count()) === a.upcoming.length || (a.upcoming.length === 0 && await p.locator('[data-an-empty="upcoming"]').count() === 1), who + ': upcoming list matches');
      ok(!/sample|demo/i.test(await p.innerText('[data-analytics-live]')) || /No sample data/.test(await p.innerText('[data-analytics-live]')), who + ': no sample data in the analytics');
      if (a.deals.length) {
        const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('[data-an-csv]')]);
        const file = await dl.path(), text = fs.readFileSync(file, 'utf8').trim().split('\n');
        ok(/^creatorshire-deals-\d{4}-\d\d-\d\d\.csv$/.test(dl.suggestedFilename()) && text.length === a.deals.length + 1 && /^Deal,/.test(text[0]), who + ': per-deal CSV has a header and one row per deal', text.length);
      }
      if (OUT) await p.screenshot({ path: path.join(OUT, who + '-analytics.png'), fullPage: true });
    }
    // third: desk renders analytics without the others' deal titles
    await third.p.evaluate(() => { location.hash = '#/deal-room/live'; });
    await third.p.waitForSelector('[data-analytics-live][data-an-ready]', { timeout: 30000 });
    const tt = await third.p.innerText('[data-analytics-live]');
    const titles = [...new Set(A.brand.deals.concat(A.creator.deals).map(d => d.title))].filter(x => !(t.data.deals || []).some(d => d.title === x));
    ok(!titles.some(x => tt.includes(x)), 'third: desk analytics show none of the other accounts\' deal titles');

    // phone width
    await creator.p.setViewportSize({ width: 390, height: 844 });
    await creator.p.waitForTimeout(300);
    const w = await creator.p.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 392, 'creator: no horizontal page scroll at 390 px', w);
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'creator-analytics-390.png'), fullPage: true });

    // anonymous
    const anon = await brand.p.evaluate(async () => {
      const c = window.CH_AUTH_CONFIG;
      const r = await fetch(c.url + '/rest/v1/rpc/my_analytics', { method: 'POST', headers: { apikey: c.publishableKey, 'Content-Type': 'application/json' }, body: '{}' });
      return r.status;
    });
    ok(anon === 401 || anon === 403 || anon === 404, 'anonymous: analytics RPC refused', anon);

    // signed-out demo
    const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await dctx.route('**/fonts.g*/**', r => r.abort());
    await dctx.route('https://*.supabase.co/**', r => r.abort());
    await dctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const dp = await dctx.newPage();
    dp.on('pageerror', e => errs.push('demo pageerror: ' + e.message));
    await dp.goto(BASE + '/index.html?demo=1#/deal-room');
    await dp.waitForTimeout(1200);
    const demo = await dp.evaluate(() => ({ hash: location.hash, al: !!window.AnalyticsLive, ready: document.querySelectorAll('[data-an-ready]').length, room: !!document.querySelector('#view-deal-room, [data-route="deal-room"]') }));
    ok(demo.al && demo.ready === 0 && /deal-room/.test(demo.hash), 'demo: Deal Room has no live analytics', JSON.stringify(demo));
    await dp.evaluate(() => { location.hash = '#/deal-room/live'; });
    await dp.waitForTimeout(1500);
    ok(await dp.locator('[data-an-ready]').count() === 0, 'demo: connected-deals page shows no analytics when signed out');
    await dctx.close();
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
