/* Restricted support access (HC-15.07) on the shared database, end to end, against the REAL
 * Supabase project. Accounts:
 *   creator  grants support access from Settings with a reason; sees each view counted; ends it
 *   admin    "Test Admin": cannot view an account without a grant; views the read-only summary
 *            (audited); after the grant ends the view is refused; opens access to the third account
 *            with a justification, then ends it
 *   third    is notified with the justification and sees the admin-opened access in Settings
 *   brand    ordinary account: support functions refused
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-support.e2e.js [shots-dir]   (BASE_URL optional) */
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

  let admin, brand, creator, third;
  const cleanup = [];
  try {
    [admin, brand, creator, third] = await Promise.all([session('admin'), session('brand'), session('creator'), session('third')]);
    // end anything left over from an earlier run
    for (const s of [creator, third]) {
      const old = await rpc(s, 'my_support_access');
      for (const g of (old.data || []).filter(g => g.active)) await rpc(g.source === 'user' ? s : admin, 'revoke_support_access', { grant_id: g.id });
    }
    const noGrant = await rpc(admin, 'support_account_view', { target_user: creator.me });
    ok(/No active support access/.test(noGrant.error || ''), 'admin: no view without a grant', JSON.stringify(noGrant));
    const brandTry = await rpc(brand, 'support_account_view', { target_user: creator.me });
    ok(/Only platform administrators/.test(brandTry.error || ''), 'brand: support view refused', JSON.stringify(brandTry));
    const brandList = await rpc(brand, 'admin_support_grants');
    ok(/Only platform administrators/.test(brandList.error || ''), 'brand: grant list refused', JSON.stringify(brandList));

    // creator grants from Settings
    const openSettings = async s => {
      await s.p.evaluate(() => { location.hash = '#/feed'; });
      await s.p.waitForFunction(() => !document.querySelector('[data-support-live]'), null, { timeout: 20000 });
      await s.p.evaluate(() => { location.hash = '#/settings'; });
      await s.p.waitForSelector('[data-support-live][data-support-ready]', { timeout: 20000 });
    };
    await openSettings(creator);
    ok(await creator.p.locator('[data-support-live] [data-sup-none]').count() === 1, 'creator: Settings says support cannot see the account');
    await creator.p.fill('#supReason', 'x');
    await creator.p.click('[data-sup-form] button[type=submit]');
    ok(/at least 10 characters/.test(await creator.p.innerText('[data-sup-msg]')), 'creator: short reason refused with plain wording');
    await creator.p.fill('#supReason', 'Automated support check: my invoices page looks wrong');
    await creator.p.selectOption('#supHours', '1');
    await creator.p.evaluate(() => document.querySelector('[data-support-live]').removeAttribute('data-support-ready'));
    await creator.p.click('[data-sup-form] button[type=submit]');
    await creator.p.waitForSelector('[data-support-live][data-support-ready] [data-sup-active]', { timeout: 20000 });
    const gid = await creator.p.getAttribute('[data-sup-active]', 'data-sup-active');
    cleanup.push([creator, gid]);
    ok(gid && /Support can now see/.test(await creator.p.innerText('[data-sup-msg]')), 'creator: grants read-only access for 1 hour');
    await shot(creator.p, 'support-01-creator-granted');

    // admin views it in the console
    await openAdmin(admin);
    const row = admin.p.locator(`[data-live-grant="${gid}"]`);
    await row.waitFor({ timeout: 20000 });
    ok(/Granted by the account holder/.test(await row.innerText()), 'admin: grant listed with its source');
    await row.locator('[data-live-support-view]').click();
    await admin.p.waitForSelector(`[data-live-support-snapshot="${creator.me}"]`, { timeout: 20000 });
    const snap = await admin.p.innerText('[data-live-support-snapshot]');
    ok(/Read-only/.test(snap) && /Organizations/.test(snap) && /recorded in the audit log/.test(snap), 'admin: read-only summary shown', snap.slice(0, 200));
    ok(await admin.p.locator('[data-live-support-snapshot] input, [data-live-support-snapshot] textarea').count() === 0, 'admin: summary has no editable fields');
    await shot(admin.p, 'support-02-admin-view');
    const audit = await rpc(admin, 'admin_audit_log', { page_offset: 0, page_size: 20, action_prefix: 'support.' });
    ok((audit.data || []).some(e => e.action === 'support.account_viewed' && e.details && e.details.grant_id === gid), 'audit: support.account_viewed recorded', JSON.stringify((audit.data || []).slice(0, 2)));
    ok((audit.data || []).some(e => e.action === 'support.access_granted'), 'audit: support.access_granted recorded');

    // creator sees the view counted and ends access
    await openSettings(creator);
    ok(/viewed 1 time/.test(await creator.p.innerText(`[data-sup-active="${gid}"]`)), 'creator: sees the view counted');
    await creator.p.evaluate(() => document.querySelector('[data-support-live]').removeAttribute('data-support-ready'));
    await creator.p.click(`[data-sup-end="${gid}"]`);
    await creator.p.waitForSelector('[data-support-live][data-support-ready] [data-sup-none]', { timeout: 20000 });
    ok(true, 'creator: ends access early');
    cleanup.pop();
    const after = await rpc(admin, 'support_account_view', { target_user: creator.me });
    ok(/No active support access/.test(after.error || ''), 'admin: view refused after the grant ends', JSON.stringify(after));

    // admin opens access to the third account with a justification
    await admin.p.reload(); await admin.p.waitForSelector('[data-live-ready]', { timeout: 30000 });
    await admin.p.fill('#live-support-target', third.me);
    await admin.p.fill('#live-support-why', 'short');
    await admin.p.click('#live-support-form button[type=submit]');
    ok(/at least 20 characters/.test(await admin.p.innerText('#live-support-msg')), 'admin: short justification refused');
    const why = 'Automated support check: verifying a reported billing display issue';
    await admin.p.fill('#live-support-why', why);
    await admin.p.evaluate(() => { const m = document.getElementById('live-support-msg'); m.textContent = ''; m.classList.remove('admin-live-error'); });
    await admin.p.selectOption('#live-support-hours', '1');
    await admin.p.click('#live-support-form button[type=submit]');
    await admin.p.waitForFunction(() => /access opened/.test(document.getElementById('live-support-msg').textContent) || document.getElementById('live-support-msg').classList.contains('admin-live-error'), null, { timeout: 20000 });
    ok(/access opened/.test(await admin.p.innerText('#live-support-msg')), 'admin: opens read-only access with a justification', await admin.p.innerText('#live-support-msg'));
    const mine = await rpc(third, 'my_support_access');
    const ag = (mine.data || []).find(g => g.active && g.source === 'admin');
    ok(ag && ag.reason === why, 'third: sees the admin-opened access and its reason', JSON.stringify(mine));
    if (ag) cleanup.push([admin, ag.id]);
    const n = await rpc(third, 'my_notifications', { page_size: 10 });
    ok((n.data || []).some(x => x.kind === 'support.access_opened' && x.body.includes(why)), 'third: notified with the justification');
    await openSettings(third);
    const tx = await third.p.innerText('[data-support-live]');
    ok(/CreatorsHire support opened read-only access/.test(tx) && tx.includes(why) && await third.p.locator('[data-sup-end]').count() === 0, 'third: Settings shows it, without an end button for admin-opened access');
    await shot(third.p, 'support-03-third-settings');
    const thirdEnd = ag ? await rpc(third, 'revoke_support_access', { grant_id: ag.id }) : { error: 'none' };
    ok(/not yours/.test(thirdEnd.error || ''), 'third: cannot end admin-opened access', JSON.stringify(thirdEnd));
    const brandView = await rpc(brand, 'support_account_view', { target_user: third.me });
    ok(/Only platform administrators/.test(brandView.error || ''), 'brand: cannot use the open access');
    await admin.p.reload(); await admin.p.waitForSelector('[data-live-ready]', { timeout: 30000 });
    if (ag) {
      await admin.p.click(`[data-live-support-end="${ag.id}"]`);
      await admin.p.waitForFunction(() => /Support access ended/.test(document.getElementById('live-support-msg').textContent), null, { timeout: 20000 });
      cleanup.pop();
      ok(true, 'admin: ends the access');
    }
    // 390 px Settings
    await creator.p.setViewportSize({ width: 390, height: 844 });
    await openSettings(creator);
    const over = await creator.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'creator: Settings support section fits 390px', over);
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    for (const [s, id] of cleanup) await rpc(s, 'revoke_support_access', { grant_id: id }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
