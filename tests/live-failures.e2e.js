/* HC-18.14 database failures and network interruptions, against the REAL Supabase project.
 * The browser intercepts requests to simulate failures; the real server is never harmed.
 * - Desk load: a statement timeout (500, 57014) and a 503 gateway page each show a plain-language alert
 *   ("busy", never the raw database text) with Try again, which recovers once the server answers.
 * - Action: Save on an open brief with the request dropped (network failure) or timed out shows a plain
 *   error, re-enables the button, leaves the saved state unchanged on the server, and works on retry.
 * - Slow server: while Save is pending the button is disabled (no double submit); one request is sent.
 * - Realtime socket refused: the page still works and the unread badge still updates through the
 *   focus/poll fallback (HC-13.07).
 * LIVE_CREDS=... node tests/live-failures.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'NF' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = r => { if (r.error) throw new Error(r.error); return r.data; };
  const made = [];
  let brand, creator, cut;
  const RAW = /canceling statement|57014|Bad Gateway|<html|Failed to fetch|upstream/i;
  try {
    [brand, creator] = await Promise.all([session('brand'), session('creator')]);
    const me = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const ws = must(await rpc(brand, 'my_workspaces'));
    const org = (ws.find(w => w.is_active) || ws[0]).org_id;
    const brief = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' open', budget_minor: 15000, currency: 'USD', deadline: day(20), usage: 'organic' } }));
    made.push(brief);
    must(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' }));
    const p = creator.p;
    const toDesk = async () => { await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForTimeout(150); await p.evaluate(() => { location.hash = '#/deal-room/live'; }); };

    // 1. desk load fails with a statement timeout, then a 503 page
    for (const [label, res] of [['statement timeout', { status: 500, contentType: 'application/json', body: JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout', details: null, hint: null }) }],
                                ['503 gateway', { status: 503, contentType: 'text/html', body: '<html><body><h1>503 Service Unavailable</h1></body></html>' }]]) {
      await p.route('**/rest/v1/rpc/my_deals', r => r.fulfill(res));
      await toDesk();
      const alert = await p.waitForSelector('#drLive [data-live-unreachable]', { timeout: 20000 }).then(() => true, () => false);
      const t = alert ? await p.locator('#drLive [data-live-unreachable]').innerText() : '';
      ok(alert && /busy right now/.test(t) && !RAW.test(t), 'desk load, ' + label + ': plain "busy" alert, no raw text', t.slice(0, 160));
      ok(await p.locator('#drLive [data-live-unreachable][role="alert"] [data-live="retry"]').count() === 1, 'desk load, ' + label + ': alert role with Try again');
      if (OUT && label === '503 gateway') await p.locator('#drLive').screenshot({ path: path.join(OUT, 'nf-01-busy.png') });
      await p.unroute('**/rest/v1/rpc/my_deals');
      await p.click('#drLive [data-live="retry"]');
      ok(await ready(p, 'desk').then(() => true, () => false) && await p.locator('#drLive [data-live-unreachable]').count() === 0, 'desk load, ' + label + ': Try again recovers');
    }

    // 2. Save fails (dropped, then timed out), state unchanged, retry works
    await p.fill('form[data-live-form="opp-filter"] input[name="q"]', tag + ' open');
    await act(p, () => p.click('form[data-live-form="opp-filter"] button[type="submit"]'));
    const btn = p.locator(`[data-live="save-brief"][data-brief="${brief}"]`);
    ok(await btn.count() === 1 && await btn.getAttribute('aria-pressed') === 'false', 'open brief listed, not saved');
    const savedOnServer = async () => {
      const r = await rpc(creator, 'search_open_briefs', { search_text: tag + ' open', min_budget_minor: null, usage_filter: null, platform_text: null, due_within_days: null, saved_only: false, not_applied: false, sort_by: 'newest', page_size: 20, page_offset: 0 });
      const row = (r.data || []).find(x => x.brief_id === brief); return row ? !!row.i_saved : null;
    };
    for (const [label, how] of [['dropped', r => r.abort('failed')], ['timed out', r => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout' }) })]]) {
      await p.route('**/rest/v1/rpc/set_brief_saved', how);
      await btn.click();
      await p.waitForFunction(id => { const b = document.querySelector('[data-live="save-brief"][data-brief="' + id + '"]'); return b && !b.disabled; }, brief, { timeout: 15000 });
      const err = await p.locator('#drLive [data-live-err]').first().innerText().catch(() => '');
      ok(/can\u2019t be reached|busy right now/.test(err) && !RAW.test(err), 'save ' + label + ': plain error', err);
      ok(await btn.getAttribute('aria-pressed') === 'false', 'save ' + label + ': still shown as not saved');
      await p.unroute('**/rest/v1/rpc/set_brief_saved');
    }
    const s0 = await savedOnServer();
    ok(s0 === false || s0 === null, 'server: still not saved after the failures', s0);

    // 3. slow server: button disabled while pending, one request
    let calls = 0;
    await p.route('**/rest/v1/rpc/set_brief_saved', async r => { calls++; await new Promise(x => setTimeout(x, 2500)); await r.continue(); });
    await btn.click();
    ok(await btn.isDisabled(), 'save slow: button disabled while pending');
    await btn.click({ force: true }).catch(() => {}); await btn.click({ force: true }).catch(() => {});
    await p.waitForFunction(id => { const b = document.querySelector('[data-live="save-brief"][data-brief="' + id + '"]'); return b && !b.disabled; }, brief, { timeout: 15000 });
    ok(calls === 1, 'save slow: exactly one request sent', calls);
    ok(await btn.getAttribute('aria-pressed') === 'true', 'save slow: saved once the server answers');
    await p.unroute('**/rest/v1/rpc/set_brief_saved');
    ok(await savedOnServer() === true, 'server: saved after retry');
    await btn.click(); // unsave (cleanup)
    await p.waitForFunction(id => { const b = document.querySelector('[data-live="save-brief"][data-brief="' + id + '"]'); return b && !b.disabled && b.getAttribute('aria-pressed') === 'false'; }, brief, { timeout: 15000 }).catch(() => {});

    // 4. realtime socket refused: badge still updates through the fallback
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    await ctx.routeWebSocket(/realtime\/v1\/websocket/, ws => ws.close({ code: 1011, reason: 'test: realtime refused' }));
    const cp = await ctx.newPage();
    cp.on('pageerror', e => errs.push('cut pageerror: ' + e.message));
    await cp.goto(BASE + '/auth.html');
    await cp.fill('#loginEmail', C.creator.email); await cp.fill('#loginPassword', C.creator.password);
    await cp.click('#loginSubmit'); await cp.waitForURL(/index\.html/, { timeout: 30000 });
    await cp.waitForFunction(() => typeof window.CH_NOTIF_UNREAD === 'number', null, { timeout: 20000 });
    await cp.waitForTimeout(1500);
    const rt = await cp.evaluate(() => document.documentElement.getAttribute('data-realtime'));
    ok(rt !== 'subscribed', 'realtime refused: not subscribed', rt);
    const before = await cp.evaluate(() => window.CH_NOTIF_UNREAD);
    must(await rpc(brand, 'invite_creator', { target_brief: brief, target_creator: me }));
    await cp.waitForTimeout(1500);
    await cp.evaluate(() => window.dispatchEvent(new Event('focus')));
    const got = await cp.waitForFunction(b => window.CH_NOTIF_UNREAD > b, before, { timeout: 15000 }).then(() => true, () => false);
    ok(got, 'realtime refused: badge updated by the focus/poll fallback');
    await ctx.close();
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
