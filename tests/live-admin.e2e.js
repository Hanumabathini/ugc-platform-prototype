/* Platform admin and moderation on the shared database (HC-15, HC-03.09), end to end,
 * against the REAL Supabase project with four real accounts in separate browser sessions:
 *   admin    "Test Admin" (platform role granted on the server): overview, accounts,
 *            organizations, moderation queue, audit log; suspends and reinstates the
 *            third account; removes a reported post
 *   brand    ordinary account: the console says it is not an administrator, shows no sample
 *            data, and every admin_* call is refused by the server
 *   creator  writes the post that gets reported; still sees it (marked) after removal
 *   third    reports the post; once suspended, its open session is refused by the API,
 *            the app shows why, and a fresh sign-in is refused; after reinstatement it works
 *   anon     admin functions refused
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-admin.e2e.js [shots-dir]   (BASE_URL optional) */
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

  let admin, brand, creator, third, postId, thirdSuspended = false;
  try {
    [admin, brand, creator, third] = await Promise.all([session('admin'), session('brand'), session('creator'), session('third')]);

    // ---- authorization (HC-03.09) ----
    const brandRole = await rpc(brand, 'platform_role');
    ok(brandRole.data === null && !brandRole.error, 'brand: platform role is none', JSON.stringify(brandRole));
    for (const [fn, args] of [['admin_overview'], ['admin_accounts', {}], ['admin_audit_log', {}], ['admin_moderation_queue', {}],
                              ['admin_suspend_account', { target: creator.me, suspend_reason: 'not allowed' }]]) {
      const r = await rpc(brand, fn, args);
      ok(/Only platform administrators/.test(r.error || ''), 'brand: server refuses ' + fn, r.error);
    }
    const anon = await brand.p.evaluate(async () => {
      const c = window.supabase.createClient(window.CH_AUTH_CONFIG.url,
        window.CH_AUTH_CONFIG.publishableKey, { auth: { persistSession: false } });
      const r = await c.rpc('admin_overview');
      return r.error ? r.error.message : 'ALLOWED';
    });
    ok(/permission denied/i.test(anon), 'anon: admin_overview refused', anon);
    await openAdmin(brand);
    ok(await brand.p.isVisible('#admin-live-denied'), 'brand: console says not a platform administrator');
    ok(!(await brand.p.isVisible('#admin-sections-wrap')) && !(await brand.p.locator('text=Sample').first().isVisible().catch(() => false)), 'brand: no sample console or sample data');
    await shot(brand.p, 'brand-denied');

    // ---- admin console ----
    await openAdmin(admin);
    ok((await admin.p.getAttribute('[data-live-ready]', 'data-live-ready')) === 'admin', 'admin: console ready with role admin');
    const stats = await admin.p.locator('#live-stats .admin-live-stat').count();
    ok(stats === 8, 'admin: overview shows 8 live counts', stats);
    await admin.p.fill('#live-accounts-q', 'Test Creator');
    await admin.p.click('#live-accounts-form button[type=submit]');
    await admin.p.waitForFunction(() => /matching/.test(document.getElementById('live-accounts-msg').textContent), null, { timeout: 20000 });
    ok(await admin.p.locator(`tr[data-live-account="${creator.me}"]`).count() === 1, 'admin: finds the creator account');
    ok(await admin.p.locator('#live-orgs-tbody tr').count() >= 1, 'admin: organizations listed');
    await admin.p.locator('#live-orgs-tbody [data-live-org]').first().click();
    await admin.p.waitForSelector('#live-org-members-title', { timeout: 20000 });
    ok(await admin.p.locator('#live-org-members li').count() >= 1, 'admin: organization members listed');
    ok(await admin.p.locator('#live-audit-tbody tr').count() >= 1, 'admin: audit log has events');
    ok(!(await admin.p.isVisible('#admin-sections-wrap')), 'admin: browser-local sample console hidden');
    const bg = await admin.p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const lum = (bg.match(/\d+/g) || []).slice(0, 3).map(Number).reduce((a, b) => a + b, 0) / 3;
    ok(lum > 200, 'admin: light background', bg);
    await shot(admin.p, 'admin-console');

    // ---- moderation queue (HC-15.04/15.05) ----
    const body = 'Automated moderation check ' + Date.now();
    const made = await rpc(creator, 'create_post', { post_body: body });
    postId = made.data;
    ok(postId && !made.error, 'creator: posts', made.error);
    const rep = await rpc(third, 'report_post', { target_post: postId, report_reason: 'Spam (automated test)' });
    ok(!rep.error, 'third: reports the post', rep.error);
    await admin.p.selectOption('#live-queue-status', 'resolved');
    await admin.p.selectOption('#live-queue-status', 'open');
    const item = admin.p.locator(`[data-live-moderate="remove"][data-post="${postId}"]`);
    await item.waitFor({ timeout: 20000 });
    ok(await admin.p.locator('#live-queue').getByText(body).count() === 1, 'admin: reported post in the queue with its text');
    await shot(admin.p, 'admin-queue');
    await item.click();
    await admin.p.waitForFunction(() => /^Removed\./.test(document.getElementById('live-queue-msg').textContent), null, { timeout: 20000 });
    ok(await admin.p.locator(`[data-post="${postId}"]`).count() === 0, 'admin: removed item leaves the open queue');
    const brandSees = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('posts').select('id').eq('id', id)).data, postId);
    ok(Array.isArray(brandSees) && brandSees.length === 0, 'brand: removed post hidden', JSON.stringify(brandSees));
    const authorSees = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('posts').select('id,hidden_at').eq('id', id)).data, postId);
    ok(authorSees && authorSees.length === 1 && authorSees[0].hidden_at, 'creator: still sees own removed post, marked hidden');
    await admin.p.selectOption('#live-queue-status', 'resolved');
    await admin.p.waitForFunction(id => !!document.querySelector('[data-live-item^="' + id + '"]'), postId, { timeout: 20000 });
    ok(/Removed/.test(await admin.p.locator(`[data-live-item^="${postId}"]`).innerText()), 'admin: resolved list says Removed');

    // ---- abuse escalation (HC-15.09): a severe report hides the post at once and alerts the admins ----
    const body2 = 'Automated escalation check ' + Date.now();
    const made2 = await rpc(creator, 'create_post', { post_body: body2 });
    const post2 = made2.data;
    ok(post2 && !made2.error, 'creator: posts again', made2.error);
    const badCat = await rpc(third, 'report_post', { target_post: post2, report_reason: 'x', report_category: 'nonsense' });
    ok(badCat.error && /what kind of problem/.test(String(badCat.error.message || badCat.error)), 'third: unknown report category refused', JSON.stringify(badCat.error));
    const sev = await rpc(third, 'report_post', { target_post: post2, report_reason: 'Threat (automated test)', report_category: 'violence' });
    ok(!sev.error, 'third: reports the post as violence', sev.error);
    const brandSees2 = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('posts').select('id').eq('id', id)).data, post2);
    ok(Array.isArray(brandSees2) && brandSees2.length === 0, 'brand: severe report hides the post pending review (one reporter)', JSON.stringify(brandSees2));
    const alert = await admin.p.evaluate(async () => ((await window.CH_AUTH.client.rpc('my_notifications', { page_size: 20 })).data || []).filter(n => n.kind === 'moderation.escalated'));
    ok(alert.length >= 1 && /Urgent report: violence/.test(alert[0].title), 'admin: notified of the escalation', JSON.stringify(alert[0]));
    await admin.p.selectOption('#live-queue-status', 'resolved');
    await admin.p.selectOption('#live-queue-status', 'open');
    const item2 = admin.p.locator(`[data-live-item^="${post2}"]`);
    await item2.waitFor({ timeout: 20000 });
    const txt2 = await item2.innerText();
    ok(await item2.locator('[data-live-escalation="severe"]').count() === 1 && /Hidden pending review/.test(txt2) && /Categories: violence/.test(txt2), 'admin: queue marks it escalated, hidden pending review, with its category', txt2);
    ok((await admin.p.locator('#live-queue [data-live-item]').first().getAttribute('data-live-item')).startsWith(post2), 'admin: severe escalation listed first');
    await shot(admin.p, 'admin-queue-escalated');
    await item2.locator('[data-live-moderate="remove"]').click();
    await admin.p.waitForFunction(() => /^Removed\./.test(document.getElementById('live-queue-msg').textContent), null, { timeout: 20000 });
    ok(await admin.p.locator(`[data-live-item^="${post2}"]`).count() === 0, 'admin: escalated item resolved');
    await rpc(creator, 'delete_post', { target_post: post2 }).catch(() => {});

    // ---- suspend / reinstate (HC-15.03) ----
    await admin.p.fill('#live-accounts-q', third.me);
    await admin.p.click('#live-accounts-form button[type=submit]');
    const form = admin.p.locator(`form[data-live-suspend="${third.me}"]`);
    await form.waitFor({ timeout: 20000 });
    await form.locator('input[name=reason]').fill('Automated suspension check');
    await form.locator('button').click();
    await admin.p.waitForFunction(() => /Account suspended/.test(document.getElementById('live-accounts-msg').textContent), null, { timeout: 20000 });
    thirdSuspended = true;
    ok(/Suspended/.test(await admin.p.locator(`tr[data-live-account="${third.me}"]`).innerText()), 'admin: account shows Suspended with reason');
    await shot(admin.p, 'admin-suspended');
    const refused = await rpc(third, 'my_deals');
    ok(/This account is suspended/.test(refused.error || ''), 'third: open session refused by the API', refused.error);
    const status = await rpc(third, 'my_account_status');
    ok(status.data && status.data[0] && status.data[0].suspended === true, 'third: can still read its own status');
    await third.p.reload();
    await third.p.waitForSelector('#ch-suspended', { timeout: 20000 });
    ok(/Automated suspension check/.test(await third.p.innerText('#ch-suspended')), 'third: app explains the suspension');
    await shot(third.p, 'third-suspended');
    const fresh = await (await context()).newPage();
    await login(fresh, 'third');
    await fresh.waitForFunction(() => /suspended/i.test((document.getElementById('loginMsg') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    ok(/suspended/i.test(await fresh.innerText('#loginMsg').catch(() => '')), 'third: fresh sign-in refused as suspended', await fresh.innerText('#loginMsg').catch(() => ''));
    await fresh.context().close();
    const brandOk = await rpc(brand, 'my_deals');
    ok(!brandOk.error, 'brand: unaffected by the suspension', brandOk.error);
    await admin.p.click(`[data-live-reinstate="${third.me}"]`);
    await admin.p.waitForFunction(() => /Account reinstated/.test(document.getElementById('live-accounts-msg').textContent), null, { timeout: 20000 });
    thirdSuspended = false;
    const again = await rpc(third, 'my_deals');
    ok(!again.error, 'third: works again after reinstatement', again.error);
    const back = await (await context()).newPage();
    await login(back, 'third');
    ok(await back.waitForURL(/index\.html/, { timeout: 30000 }).then(() => true, () => false), 'third: can sign in again');
    await back.context().close();

    // ---- audit (HC-15.06) ----
    await admin.p.selectOption('#live-audit-prefix', 'admin.');
    await admin.p.waitForFunction(() => /Showing/.test(document.getElementById('live-audit-msg').textContent), null, { timeout: 20000 });
    const auditText = await admin.p.innerText('#live-audit-tbody');
    for (const a of ['admin.account_reinstated', 'admin.account_suspended', 'admin.content_removed']) ok(auditText.includes(a), 'audit: ' + a + ' recorded');
    await shot(admin.p, 'admin-audit');

    // ---- 390 px ----
    const narrow = await admin.ctx.newPage();
    await narrow.setViewportSize({ width: 390, height: 844 });
    await openAdmin({ p: narrow });
    const over = await narrow.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'admin: no page-level horizontal overflow at 390px', over);
    await shot(narrow, 'admin-390');
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    if (thirdSuspended && admin && third) await rpc(admin, 'admin_reinstate_account', { target: third.me, reinstate_note: 'test cleanup' }).catch(() => {});
    if (postId && creator) await rpc(creator, 'delete_post', { target_post: postId }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
