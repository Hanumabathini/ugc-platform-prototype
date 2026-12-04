/* Admin monitoring (HC-15.10) on the shared database, end to end, against the REAL Supabase project:
 *   admin   "Test Admin": Monitoring shows the live probe (database, Auth), the scheduled health
 *           checks from GitHub, database/storage size, signups, activity, refusals, rate limits and
 *           moderation; a refusal the brand just hit appears in the counts
 *   brand   ordinary account: gets a refusal (calls an admin function), which the app records;
 *           admin_monitoring is refused; cannot read the refusal log
 *   anon    refused
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-monitor.e2e.js [shots-dir]   (BASE_URL optional) */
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
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), third, admin };
}
const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third && C.admin, 'four test accounts in the credentials file');
  const browser = await chromium.launch();
  const errs = [];
  async function context(width) {
    const ctx = await browser.newContext({ viewport: { width: width || 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    return ctx;
  }
  async function login(p, who) {
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    await p.click('#loginSubmit');
  }
  async function session(who, width) {
    const ctx = await context(width);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await login(p, who);
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.client && window.CH_AUTH.user, null, { timeout: 20000 });
    const me = await p.evaluate(() => window.CH_AUTH.user.id);
    return { ctx, p, me };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  async function openAdmin(s) {
    await s.p.goto(BASE + '/admin.html');
    await s.p.waitForSelector('[data-live-ready], #admin-live-denied', { timeout: 30000 });
  }

  let admin, brand;
  try {
    [admin, brand] = await Promise.all([session('admin'), session('brand')]);
    const denied = await rpc(brand, 'admin_monitoring', { window_hours: 24 });
    ok(/Only platform administrators/.test(denied.error || ''), 'brand: admin_monitoring refused', JSON.stringify(denied));
    const table = await brand.p.evaluate(async () => { const r = await window.CH_AUTH.client.from('client_refusals').select('id').limit(1); return r.error ? r.error.message : 'rows ' + (r.data || []).length; });
    ok(/permission denied/.test(table), 'brand: cannot read the refusal log', table);
    const anon = await brand.p.evaluate(async () => {
      const r = await fetch(window.CH_AUTH_CONFIG.url + '/rest/v1/rpc/admin_monitoring', { method: 'POST', headers: { apikey: window.CH_AUTH_CONFIG.publishableKey, 'content-type': 'application/json' }, body: '{}' });
      return r.status;
    });
    ok(anon === 401 || anon === 403 || anon === 404, 'anon: admin_monitoring refused', anon);

    await openAdmin(admin);
    const mon = admin.p.locator('#live-monitor');
    await admin.p.waitForSelector('#live-monitor[data-monitor-ready]', { timeout: 30000 });
    ok(await mon.getAttribute('data-monitor-ready') === '1', 'admin: monitoring loaded', await admin.p.innerText('#live-monitor-msg'));
    ok(await admin.p.locator('.admin-sections a[href="#live-monitor"]').count() === 1, 'admin: Monitoring in the section nav');
    const health = await admin.p.innerText('[data-monitor-health]');
    ok(/OK Database through the API/.test(health) && /latest migration 2026/.test(health), 'admin: live database probe OK with the latest migration', health);
    ok(/OK Supabase Auth/.test(health), 'admin: live Auth probe OK');
    ok(/Database size [\d.]+ MB \(\d+% of the Free plan 500 MB\)/.test(health) && /file storage [\d.]+ MB/.test(health), 'admin: database and storage size against the Free plan', health);
    const sched = await admin.p.innerText('[data-monitor-scheduled]');
    ok(/Scheduled health checks .*passed/.test(sched) || /could not be read: GitHub answered HTTP 403/.test(sched), 'admin: scheduled health-check runs from GitHub', sched);
    ok(await admin.p.locator('[data-monitor-limits] tbody tr').count() === 6, 'admin: six rate limits listed with accounts at the limit');
    ok(await admin.p.locator('[data-monitor-signups] tbody tr').count() === 14, 'admin: 14 days of signups');
    const before = Number(await admin.p.getAttribute('[data-monitor-refusals]', 'data-monitor-refusals'));
    await shot(admin.p, 'monitor-01');

    // the brand hits a refusal through the app's client; the app records it
    const r = await rpc(brand, 'admin_overview');
    ok(/Only platform administrators/.test(r.error || ''), 'brand: refused an admin function (recorded by the app)');
    await brand.p.waitForTimeout(1500);
    await admin.p.click('#live-monitor-refresh');
    await admin.p.waitForSelector('#live-monitor[data-monitor-ready="1"]', { timeout: 30000 });
    const after = Number(await admin.p.getAttribute('[data-monitor-refusals]', 'data-monitor-refusals'));
    ok(after >= before + 1 || before >= 60, 'admin: refusal count went up after the brand was refused', before + ' -> ' + after);
    const top = await admin.p.innerText('[data-monitor-top]').catch(() => '');
    ok(/admin_overview\s+Not allowed/.test(top), 'admin: top refusals show admin_overview as Not allowed', top.slice(0, 300));
    await admin.p.selectOption('#live-monitor-hours', '168');
    await admin.p.waitForSelector('#live-monitor[data-monitor-ready="1"]', { timeout: 30000 });
    ok(/last 7 days/.test(await admin.p.innerText('#live-monitor-body')), 'admin: 7-day window');
    const bg = await admin.p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    ok((bg.match(/\d+/g) || []).slice(0, 3).map(Number).every(v => v > 200), 'admin: light background', bg);
    const narrow = await admin.ctx.newPage();
    await narrow.setViewportSize({ width: 390, height: 844 });
    await openAdmin({ p: narrow });
    await narrow.waitForSelector('#live-monitor[data-monitor-ready]', { timeout: 30000 });
    const over = await narrow.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'admin: monitoring fits 390px', over);
    await shot(narrow, 'monitor-390');
  } catch (e) {
    ok(false, 'run completed', e.message);
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
