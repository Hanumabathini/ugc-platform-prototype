/* Brief editing (HC-05.05) end to end against the REAL Supabase project.
 * - Brand publishes a brief; the creator applies on version 1. The brand opens Edit on the desk, changes the budget
 *   and saves: the list shows v2, the applicant is tagged "Applied on v1; terms changed", the history lists the budget.
 * - Saving again without a change shows "Nothing changed". The creator gets a "brief.revised" notification that names
 *   the changed term (not the value). A creator who applies on the old version is refused ("The brief changed").
 * - brief_changes: the brand and the applicant see the change; the third account sees none. A creator cannot revise.
 * - After closing, the Edit form is gone and revise_brief refuses. Cleanup: the brief is closed.
 * LIVE_CREDS=... node tests/live-brief-edit.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'BE' + Date.now().toString(36);
  const made = [];
  let brand, creator, third, orgId;
  const terms = title => ({ title, description: 'Original text', budget_minor: 40000, currency: 'USD', deadline: new Date(Date.now() + 864e6).toISOString().slice(0, 10), deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' });
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    let r = await rpc(brand, 'create_brief', { target_org: orgId, terms: terms(tag + ' editable') });
    if (r.error) throw new Error(r.error);
    const id = r.data; made.push(id);
    await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'open' });
    r = await rpc(creator, 'apply_to_brief', { target_brief: id, read_version: 1, application_note: 'edit test' });
    ok(!r.error, 'creator applies on version 1', r.error);

    await desk(brand);
    const li = brand.p.locator('[data-live-briefs] > li').filter({ hasText: tag + ' editable' }).first();
    ok(await li.locator('[data-brief-edit]').count() === 1, 'brand: the open brief has an Edit form');
    await li.locator('[data-brief-edit] > summary').click();
    const f = li.locator('[data-brief-edit] form');
    ok(await f.locator('[name=budget]').inputValue() === '400.00' && await f.locator('[name=description]').inputValue() === 'Original text', 'brand: the form is prefilled from the saved version');
    ok(/Up to 1 creator who applied/.test(await f.locator('[data-edit-note]').innerText()), 'brand: the note says one applicant will be told');
    await f.locator('[name=budget]').fill('550');
    const err1 = await act(brand.p, () => f.locator('button[type=submit]').click());
    ok(err1 === '', 'brand: saving the new budget works', err1);
    const li2 = brand.p.locator('[data-live-briefs] > li').filter({ hasText: tag + ' editable' }).first();
    ok(/v2/.test(await li2.innerText()) && /\$550\.00/.test(await li2.innerText()), 'brand: the list shows v2 and the new budget');
    ok(await li2.locator('[data-stale-app]').count() === 1, 'brand: the applicant on v1 is tagged');
    await li2.locator('[data-brief-history] > summary').click();
    await li2.locator('.lv-history').waitFor({ timeout: 15000 });
    ok(/Version 2/.test(await li2.locator('.lv-history').innerText()) && /Budget: \$400\.00 → \$550\.00/.test(await li2.locator('.lv-history').innerText()), 'brand: the history lists the budget change');
    await shot(brand.p, 'brief-edit-desk');

    await li2.locator('[data-brief-edit] > summary').click();
    const err2 = await act(brand.p, () => li2.locator('[data-brief-edit] form button[type=submit]').click());
    ok(/Nothing changed/.test(err2), 'brand: saving again without a change says so', err2);

    const notes = (await rpc(creator, 'my_notifications', { page_size: 100 })).data || [];
    const n = notes.find(x => x.kind === 'brief.revised' && x.brief_id === id);
    ok(!!n && /changed budget/.test(n.body) && !/55000/.test(n.body + n.title), 'creator: told which term changed, without the value', JSON.stringify(n));

    r = await rpc(third, 'apply_to_brief', { target_brief: id, read_version: 1, application_note: 'old terms' });
    ok(/brief changed/i.test(r.error || ''), 'a creator applying on version 1 is refused', r.error);

    r = await rpc(brand, 'brief_changes', { target_brief: id });
    ok(!r.error && r.data.length === 1 && r.data[0].version === 2 && r.data[0].changes.budget_minor.to === 55000, 'brand: brief_changes shows version 2 with the budget', JSON.stringify(r));
    r = await rpc(creator, 'brief_changes', { target_brief: id });
    ok(!r.error && r.data.length === 1, 'applicant: sees the change too');
    r = await rpc(third, 'brief_changes', { target_brief: id });
    ok(!r.error && r.data.length === 0, 'unrelated account: sees nothing');
    r = await rpc(creator, 'revise_brief', { target_brief: id, terms: terms('creator edit') });
    ok(/not found/i.test(r.error || ''), 'a creator cannot revise a brief', r.error);

    await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' });
    r = await rpc(brand, 'revise_brief', { target_brief: id, terms: Object.assign(terms(tag + ' editable'), { budget_minor: 60000 }) });
    ok(/closed brief cannot be revised/.test(r.error || ''), 'a closed brief cannot be revised', r.error);
    await desk(brand);
    const li3 = brand.p.locator('[data-live-briefs] > li').filter({ hasText: tag + ' editable' }).first();
    ok(await li3.count() === 1 && await li3.locator('[data-brief-edit]').count() === 0, 'brand: no Edit form on the closed brief');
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
