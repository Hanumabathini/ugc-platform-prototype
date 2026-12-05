/* HC-16.01 free applying, end to end against the REAL Supabase project.
 * - Server: free_applying_audit() passes all checks (no plan tables, no plan/ranking column on
 *   applications, no plan words in functions touching applications, applied time fixed by a trigger,
 *   applicants first come, first seen); creators and brands cannot run it.
 * - A creator with no plan applies; the brand sees applicants oldest first; nobody can edit an
 *   application row directly (applied time or anything else).
 * - admin.html: "Free applying check" lists every check as Pass. Phone: fits 390 px.
 * LIVE_CREDS=... node tests/live-free-applying.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'FA' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = r => { if (r.error) throw new Error(r.error); return r.data; };
  const made = [];
  let brand, creator, admin, phone;
  try {
    [brand, creator] = await Promise.all([session('brand'), session('creator')]);
    const me = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const ws = must(await rpc(brand, 'my_workspaces'));
    const org = (ws.find(w => w.is_active) || ws[0]).org_id;
    ok(/Only platform/.test((await rpc(creator, 'free_applying_audit')).error || ''), 'creator: cannot run the audit');
    ok(/Only platform/.test((await rpc(brand, 'free_applying_audit')).error || ''), 'brand: cannot run the audit');

    const brief = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' open', budget_minor: 20000, currency: 'USD', deadline: day(20), usage: 'organic' } }));
    made.push(brief);
    must(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' }));
    const app = await rpc(creator, 'apply_to_brief', { target_brief: brief, read_version: 1, application_note: 'Free applying test' });
    ok(!app.error && app.data, 'creator with no plan applies', app.error);
    const list = must(await rpc(brand, 'brief_applicants', { target_brief: brief })) || [];
    ok(list.length === 1 && list[0].creator_id === me, 'brand: sees the applicant');
    const times = list.map(x => Date.parse(x.applied_at));
    ok(times.every((t, i) => i === 0 || t >= times[i - 1]), 'brand: applicants oldest first');
    ok(Math.abs(Date.now() - times[0]) < 5 * 60e3, 'applied time is the server time', list[0].applied_at);
    const upd = await creator.p.evaluate(async id => { const r = await window.CH_AUTH.client.from('applications').update({ created_at: '2020-01-01T00:00:00Z' }).eq('id', id).select('id'); return r.error ? r.error.message : JSON.stringify(r.data); }, app.data);
    ok(/permission denied/.test(upd) || upd === '[]', 'creator: cannot backdate an application directly', upd);
    const upd2 = await brand.p.evaluate(async id => { const r = await window.CH_AUTH.client.from('applications').update({ created_at: '2030-01-01T00:00:00Z' }).eq('id', id).select('id'); return r.error ? r.error.message : JSON.stringify(r.data); }, app.data);
    ok(/permission denied/.test(upd2) || upd2 === '[]', 'brand: cannot push an application down directly', upd2);
    const after = must(await rpc(brand, 'brief_applicants', { target_brief: brief }))[0];
    ok(after.applied_at === list[0].applied_at, 'applied time unchanged');

    if (C.admin) {
      admin = await session('admin');
      const audit = must(await rpc(admin, 'free_applying_audit')) || [];
      ok(audit.length === 5 && audit.every(c => c.ok), 'server: every free-applying check passes', JSON.stringify(audit.filter(c => !c.ok)));
      await admin.p.goto(BASE + '/admin.html');
      await admin.p.waitForSelector('[data-live-ready]', { timeout: 30000 });
      await admin.p.waitForSelector('#live-free-apply[data-free-ready]', { timeout: 20000 });
      ok(await admin.p.getAttribute('#live-free-apply', 'data-free-ready') === 'ok' && await admin.p.locator('#live-free-apply [data-free-check="ok"]').count() === 5, 'admin: Free applying check shows 5 passes');
      if (OUT) await admin.p.locator('#live-free-apply').screenshot({ path: path.join(OUT, 'fa-01-admin.png') });
      phone = await session('admin', { width: 390, height: 844 });
      await phone.p.goto(BASE + '/admin.html');
      await phone.p.waitForSelector('#live-free-apply[data-free-ready]', { timeout: 30000 });
      const over = await phone.p.evaluate(() => document.querySelector('#live-free-apply').scrollWidth - document.querySelector('#live-free-apply').clientWidth);
      ok(over <= 0, 'phone: check section fits 390 px', over);
    } else ok(false, 'admin account present');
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
