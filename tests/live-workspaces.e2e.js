/* Workspaces: authorized workspace switching (HC-03.06) end to end against the REAL Supabase project.
 * - ADMIN test account (a business account) owns two test workspaces, "Switch test A (test)" and
 *   "Switch test B (test)" (created on the first run, reused after). Settings lists both with the
 *   role and the active one; switching to B persists on the server (a second browser sees B
 *   active and the Deal Room desk shows B); switching back from the desk switcher works.
 * - The server refuses a workspace the account is not a member of (admin -> the brand's
 *   workspace, brand -> admin's), and refused switches change nothing.
 * - Brand (one workspace): Settings shows it active, no switch button, no desk switcher; its
 *   active workspace is unchanged. Creator: no Workspaces section. Signed out: refused.
 *   workspace_preferences cannot be read directly. Settings fits a phone.
 * - Leaves admin on workspace A.
 * LIVE_CREDS=... node tests/live-workspaces.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
const TEST_ALLOWANCE = 10000;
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
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);

  const A_NAME = 'Switch test A (test)', B_NAME = 'Switch test B (test)';
  const settings = async s => {
    await s.p.evaluate(() => { location.hash = '#/settings'; });
    await s.p.waitForSelector('#settingsSignOut, [data-account-data-live][data-account-ready]', { timeout: 30000 });
  };
  const wsReady = s => s.p.waitForSelector('[data-workspace-live][data-workspace-ready]:not([hidden])', { timeout: 30000 });
  const desk = async s => {
    await s.p.evaluate(() => { location.hash = '#/settings'; });
    await s.p.waitForTimeout(150);
    await s.p.evaluate(() => { location.hash = '#/deal-room/live'; });
    await s.p.waitForSelector('[data-live-ready="desk"]', { timeout: 30000 });
  };
  const deskTitle = s => s.p.evaluate(() => { const h = document.querySelector('[data-live-ready="desk"] .dr-card .dr-sec h2'); return h ? h.textContent.trim() : ''; });
  const activeOf = list => ((list || []).find(x => x.is_active) || {});
  let admin, admin2, brand, creator, anon;
  let A = null;
  try {
    [admin, brand, creator] = await Promise.all([session('admin'), session('brand'), session('creator')]);

    // ---- fixtures: two workspaces for the admin test account (idempotent)
    let mine = (await rpc(admin, 'my_workspaces')).data || [];
    for (const n of [A_NAME, B_NAME]) if (!mine.some(w => w.name === n)) { const c = await rpc(admin, 'create_organization', { org_name: n, org_kind: 'brand' }); if (c.error) throw new Error('create ' + n + ': ' + c.error); }
    mine = (await rpc(admin, 'my_workspaces')).data || [];
    A = (mine.find(w => w.name === A_NAME) || {}).org_id; const B = (mine.find(w => w.name === B_NAME) || {}).org_id;
    ok(A && B, 'admin: two test workspaces present', mine.map(w => w.name).join(', '));
    const startA = await rpc(admin, 'switch_workspace', { target_org: A });
    ok(!startA.error && activeOf(startA.data).org_id === A, 'admin: start on workspace A', startA.error);

    // ---- Settings: list, roles, active, images
    await settings(admin); await wsReady(admin);
    const items = await admin.p.evaluate(() => [...document.querySelectorAll('[data-ws-item]')].map(li => ({ id: li.getAttribute('data-ws-item'), active: li.hasAttribute('data-ws-active'), text: li.innerText, btn: !!li.querySelector('[data-ws-to]') })));
    ok(items.length === mine.length && items.length >= 2, 'admin Settings: every workspace listed', items.length + ' of ' + mine.length);
    ok(items.filter(i => i.active).length === 1 && (items.find(i => i.active) || {}).id === A, 'admin Settings: A marked active (only one)');
    ok(items.every(i => i.active !== i.btn), 'admin Settings: a switch button on every other workspace, none on the active one');
    ok(items.every(i => /Owner/.test(i.text)), 'admin Settings: role shown', items.map(i => i.text.replace(/\s+/g, ' ')).join(' | ').slice(0, 200));
    const art = await admin.p.evaluate(async () => { const i = document.querySelector('[data-workspace-live] .ch-sec-art img'); i.loading = 'eager'; i.scrollIntoView(); if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 8000); }); return { src: i.currentSrc || i.src, w: i.naturalWidth }; });
    ok(/workspaces\.svg$/.test(art.src) && art.w > 0, 'admin Settings: Workspaces shows its illustration', JSON.stringify(art));
    const ico = await admin.p.evaluate(() => [...document.querySelectorAll('[data-workspace-live] .ch-ico')].map(i => getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage).join(' '));
    ok(/switch\.svg/.test(ico) && /check\.svg/.test(ico), 'admin Settings: switch and check icons', ico.slice(0, 200));
    await shot(admin.p, 'workspaces-settings-A');

    // ---- switch to B in Settings
    await admin.p.click('[data-ws-to="' + B + '"]');
    await admin.p.waitForFunction(b => { const a = document.querySelector('[data-ws-active]'); return a && a.getAttribute('data-ws-item') === b; }, B, { timeout: 20000 });
    ok(/Now working in Switch test B/.test(await admin.p.textContent('[data-ws-msg]')), 'admin Settings: confirms the switch to B');
    ok(activeOf((await rpc(admin, 'my_workspaces')).data).org_id === B, 'server: B is now active');
    await shot(admin.p, 'workspaces-settings-B');

    // ---- another browser: B active, desk acts for B, switcher present
    admin2 = await session('admin');
    await desk(admin2);
    ok((await deskTitle(admin2)) === B_NAME, 'second browser: desk opens on B', await deskTitle(admin2));
    const sel = await admin2.p.evaluate(() => { const s = document.querySelector('[data-ws-switch] select'); return s ? { n: s.options.length, v: s.value } : null; });
    ok(sel && sel.n >= 2 && sel.v === B, 'second browser: desk switcher lists the workspaces with B selected', JSON.stringify(sel));
    const briefOrg = await admin2.p.evaluate(() => { const f = document.querySelector('form[data-live-form="brief"]'); return f ? f.getAttribute('data-org') : null; });
    ok(briefOrg === B, 'second browser: Post a brief is for B', briefOrg);
    await shot(admin2.p, 'workspaces-desk-B');

    // ---- switch back to A from the desk
    await admin2.p.selectOption('[data-ws-switch] select', A);
    await admin2.p.click('[data-ws-switch] button[type="submit"]');
    await admin2.p.waitForFunction(n => { const h = document.querySelector('[data-live-ready="desk"] .dr-card .dr-sec h2'); return h && h.textContent.trim() === n; }, A_NAME, { timeout: 30000 });
    ok(true, 'desk: switching to A re-renders the desk for A');
    ok(activeOf((await rpc(admin2, 'my_workspaces')).data).org_id === A, 'server: A active again');
    const briefOrgA = await admin2.p.evaluate(() => { const f = document.querySelector('form[data-live-form="brief"]'); return f ? f.getAttribute('data-org') : null; });
    ok(briefOrgA === A, 'desk: Post a brief is for A after the switch', briefOrgA);

    // ---- authorization
    const bw = (await rpc(brand, 'my_workspaces')).data || [];
    ok(bw.length === 1 && bw[0].is_active, 'brand: one workspace, active', bw.length);
    const dew = bw[0] && bw[0].org_id;
    const intr = await rpc(admin, 'switch_workspace', { target_org: dew });
    ok(/not a member/.test(intr.error || ''), 'server: admin cannot switch into the brand workspace', intr.error);
    const intr2 = await rpc(brand, 'switch_workspace', { target_org: A });
    ok(/not a member/.test(intr2.error || ''), 'server: brand cannot switch into the admin workspace', intr2.error);
    const fake = await rpc(admin, 'switch_workspace', { target_org: '00000000-0000-0000-0000-000000000000' });
    ok(/not a member/.test(fake.error || ''), 'server: unknown workspace refused', fake.error);
    ok(activeOf((await rpc(admin, 'my_workspaces')).data).org_id === A, 'refused switches changed nothing (admin still on A)');
    const bw2 = (await rpc(brand, 'my_workspaces')).data || [];
    ok(bw2.length === 1 && bw2[0].org_id === dew && bw2[0].is_active, 'brand: still on its own workspace');
    ok(!((await rpc(admin, 'my_workspaces')).data || []).some(w => w.org_id === dew), 'admin: never sees the brand workspace');
    const direct = await admin.p.evaluate(async () => { const r = await window.CH_AUTH.client.from('workspace_preferences').select('*'); return { n: (r.data || []).length, err: r.error ? r.error.message : null }; });
    ok(direct.n === 0 && !!direct.err, 'workspace_preferences cannot be read directly', JSON.stringify(direct));

    // ---- brand (one workspace): no switch controls
    await settings(brand); await wsReady(brand);
    const bItems = await brand.p.evaluate(() => [...document.querySelectorAll('[data-ws-item]')].map(li => ({ active: li.hasAttribute('data-ws-active'), btn: !!li.querySelector('[data-ws-to]') })));
    ok(bItems.length === 1 && bItems[0].active && !bItems[0].btn, 'brand Settings: its workspace active, nothing to switch to');
    await desk(brand);
    ok((await brand.p.locator('[data-ws-switch]').count()) === 0, 'brand desk: no switcher with one workspace');

    // ---- creator: no Workspaces section
    await settings(creator); await creator.p.waitForTimeout(1500);
    ok(await creator.p.evaluate(() => { const s = document.querySelector('[data-workspace-live]'); return !s || s.hidden; }), 'creator Settings: no Workspaces section');
    const cr = await rpc(creator, 'my_workspaces');
    ok(!cr.error && (cr.data || []).length === 0, 'creator: no workspaces on the server');

    // ---- signed out
    const actx = await browser.newContext(); await actx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' })); await actx.route('**/fonts.g*/**', r => r.abort());
    anon = await actx.newPage(); await anon.goto(BASE + '/auth.html');
    await anon.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.client, null, { timeout: 20000 });
    const so = await anon.evaluate(async a => { const c = window.CH_AUTH.client; const x = await c.rpc('my_workspaces'); const y = await c.rpc('switch_workspace', { target_org: a }); return [x.error ? x.error.message : 'ok', y.error ? y.error.message : 'ok']; }, A);
    ok(so.every(m => m !== 'ok'), 'signed out: list and switch refused', so.join(' | '));
    await actx.close();

    // ---- phone
    await settings(admin); await wsReady(admin);
    await admin.p.setViewportSize({ width: 390, height: 844 });
    const over = await admin.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: Settings with Workspaces fits without sideways scroll', over);
    await shot(admin.p, 'workspaces-settings-390');
    await desk(admin);
    const over2 = await admin.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over2 <= 1, 'phone: desk with the switcher fits without sideways scroll', over2);
    await shot(admin.p, 'workspaces-desk-390');
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    if (admin && A) { try { await rpc(admin, 'switch_workspace', { target_org: A }); } catch (e) {} }
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
