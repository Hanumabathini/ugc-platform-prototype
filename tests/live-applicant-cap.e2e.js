/* Applicant cap per brief (competitor-study item 3) end to end against the REAL Supabase project.
 * - Brief A, no limit (default): the creator sees no places count and applies from the desk. The brand
 *   turns the limit on at 1 from the desk: "Closed to new applications: 1 of 1"; the creator sees
 *   "1 of 1 places". Brief B with a limit of 1 set first: creator sees "0 of 1 places", applies; the brand
 *   raises it to 2 (reopens: "1 of 2 places taken") and turns it off ("No limit").
 * - Refusals: a limit of 0 is refused with a message; the creator and the third account cannot set a
 *   limit. (Two different creators racing for the last place and the portfolio rule are covered by
 *   applicant-cap.dbtest; the live creator has one test portfolio piece.) Phone: fits 390 px.
 * - Cleanup: both briefs closed.
 * LIVE_CREDS=... node tests/live-applicant-cap.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'AC' + Date.now().toString(36);
  const made = [];
  let brand, creator, third, phone, orgId;
  const brief = async title => {
    const r = await rpc(brand, 'create_brief', { target_org: orgId, terms: { title, budget_minor: 40000, currency: 'USD', deadline: new Date(Date.now() + 864e6).toISOString().slice(0, 10), deadline_time_zone: 'UTC', usage: 'organic' } });
    if (r.error) throw new Error(r.error); made.push(r.data);
    await rpc(brand, 'set_brief_status', { target_brief: r.data, next_status: 'open' });
    return r.data;
  };
  const capForm = (s, id) => s.p.locator('form[data-live-form="cap"][data-brief="' + id + '"]');
  const openLi = (s, t) => s.p.locator('[data-live-open] > li').filter({ hasText: t }).first();
  async function search(s) {
    await desk(s);
    await s.p.fill('form[data-live-form="opp-filter"] input[name="q"]', tag);
    await act(s.p, () => s.p.click('form[data-live-form="opp-filter"] button[type="submit"]'));
  }
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    const A = await brief(tag + ' Brief A open'), B = await brief(tag + ' Brief B capped');
    let r = await rpc(brand, 'set_applicant_cap', { target_brief: B, new_cap: 1 });
    ok(!r.error && r.data === 1, 'brand: limit 1 set on brief B', r.error);

    await search(creator);
    let li = openLi(creator, tag + ' Brief A open');
    ok(await li.locator('[data-cap-places]').count() === 0 && await li.locator('form[data-live-form="apply"]').count() === 1, 'creator: no limit → no count, Apply shown');
    ok(/0 of 1 places/.test(await openLi(creator, tag + ' Brief B capped').innerText()), 'creator: B shows 0 of 1 places');
    ok(/always free/.test(await creator.p.textContent('section:has(#lvOpen) header')) && /portfolio piece/.test(await creator.p.textContent('section:has(#lvOpen) header')), 'creator: applying is always free; needs a portfolio piece');
    let e = await act(creator.p, () => li.locator('form[data-live-form="apply"] button[type="submit"]').click());
    ok(!e, 'creator: applied to A (has one test portfolio piece)', e);
    await search(creator);
    e = await act(creator.p, () => openLi(creator, tag + ' Brief B capped').locator('form[data-live-form="apply"] button[type="submit"]').click());
    ok(!e, 'creator: applied to B (took the last place)', e);
    await search(creator);
    ok(/1 of 1 places/.test(await openLi(creator, tag + ' Brief B capped').innerText()), 'creator: B now 1 of 1 places');
    await shot(creator.p, 'ac-01-creator');

    await desk(brand);
    let fa = capForm(brand, A);
    ok(await fa.count() === 1 && /No limit/.test(await fa.innerText()) && !(await fa.locator('input[name="on"]').isChecked()), 'brand: limit off by default');
    await fa.locator('input[name="on"]').check();
    await fa.locator('input[name="cap"]').fill('1');
    e = await act(brand.p, () => fa.locator('button[type="submit"]').click());
    ok(!e, 'brand: limit 1 saved on A', e);
    fa = capForm(brand, A);
    ok(/Closed to new applications: 1 of 1/.test(await fa.innerText()) && await fa.getAttribute('data-cap-full') !== null, 'brand: A closed to new applications at the limit');
    let fb = capForm(brand, B);
    ok(/Closed to new applications: 1 of 1/.test(await fb.innerText()), 'brand: B full');
    await fb.locator('input[name="cap"]').fill('2');
    e = await act(brand.p, () => fb.locator('button[type="submit"]').click());
    ok(!e, 'brand: B raised to 2', e);
    fb = capForm(brand, B);
    ok(/1 of 2 places taken/.test(await fb.innerText()), 'brand: raising reopens B');
    await shot(brand.p, 'ac-02-brand');
    await fb.locator('input[name="cap"]').fill('0');
    e = await act(brand.p, () => fb.locator('button[type="submit"]').click());
    ok(/1 to 10000/.test(e || ''), 'brand: a limit of 0 is refused with a message', e);
    await desk(brand);
    fb = capForm(brand, B);
    await fb.locator('input[name="on"]').uncheck();
    e = await act(brand.p, () => fb.locator('button[type="submit"]').click());
    ok(!e && /No limit/.test(await capForm(brand, B).innerText()), 'brand: limit turned off', e);
    const sv = ((await rpc(creator, 'search_open_briefs', { search_text: tag })).data || []);
    const vb = sv.find(x => x.brief_id === B), va = sv.find(x => x.brief_id === A);
    ok(vb && vb.applicant_cap === null && vb.accepting === true && vb.applicant_count === null, 'server: B open with no limit, no count exposed');
    ok(va && va.applicant_cap === 1 && va.accepting === false && Number(va.applicant_count) === 1, 'server: A not accepting (1 of 1)');

    const deny = x => !!x.error && /not found|42501|permission/i.test(x.error);
    ok(deny(await rpc(creator, 'set_applicant_cap', { target_brief: A, new_cap: 50 })), 'creator: cannot change a limit');
    ok(deny(await rpc(third, 'set_applicant_cap', { target_brief: A, new_cap: 50 })), 'third: cannot change a limit');
    const cnt = await rpc(creator, 'brief_applied_count', { target_brief: A });
    ok(!!cnt.error, 'internal count helper not callable', cnt.error);
    const upd = await brand.p.evaluate(async id => { const x = await window.CH_AUTH.client.from('briefs').update({ applicant_cap: 9999 }).eq('id', id).select(); return x.error ? x.error.message : 'rows:' + (x.data || []).length; }, A);
    ok(/permission denied/.test(upd), 'no direct update of applicant_cap', upd);

    phone = await session('brand', { width: 390, height: 844 });
    await desk(phone);
    const over = await phone.p.evaluate(() => document.documentElement.scrollWidth - 390);
    ok(over <= 0 && await capForm(phone, A).count() === 1, 'phone: limit form fits 390 px', over);
    await shot(phone.p, 'ac-03-phone');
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
