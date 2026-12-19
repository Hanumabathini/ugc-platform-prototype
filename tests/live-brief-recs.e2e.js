/* Recommended creators on a brief (platform upgrade 1) end to end against the REAL Supabase project.
 * The brand publishes an open brief naming the creator test account's niche; brief_recommendations answers for the brand only
 * (creator and an unrelated third account are refused); the desk card opens with reasons; inviting from it creates the invitation.
 * Cleanup: the brief is closed.
 * LIVE_CREDS=... node tests/live-brief-recs.e2e.js [shots-dir]   (BASE_URL optional) */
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

  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  let brand, creator, third; const made = [];
  try {
    brand = await session('brand'); creator = await session('creator'); third = await session('third');
    const ws = await rpc(brand, 'my_workspaces');
    const org = (ws.data || []).find(w => w.is_active) || (ws.data || [])[0];
    ok(org && org.org_id, 'brand: workspace found', ws.error);
    const prof = await rpc(creator, 'my_creator_profile');
    const niche = ((prof.data && prof.data.niches) || [])[0] || 'Skincare';
    const tag = 'REC ' + Date.now().toString(36);
    const deadline = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
    const cb = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title: tag + ' ' + niche + ' demo', description: niche + ' vertical video', budget_minor: 100000, currency: 'USD', deadline, usage: 'organic', deliverable_count: 1 } });
    ok(!cb.error && cb.data, 'brand: brief created', cb.error);
    made.push(cb.data);
    await rpc(brand, 'set_brief_status', { target_brief: cb.data, next_status: 'open' });
    const r = await rpc(brand, 'brief_recommendations', { target_brief: cb.data });
    ok(!r.error && Array.isArray(r.data), 'brand: recommendations answer', r.error);
    ok((r.data || []).every(x => Array.isArray(x.reasons) && x.reasons.length > 0 && !('email' in x)), 'every pick has reasons and no private fields');
    const rc = await rpc(creator, 'brief_recommendations', { target_brief: cb.data });
    const rt = await rpc(third, 'brief_recommendations', { target_brief: cb.data });
    ok(!!rc.error && !!rt.error, 'creator and unrelated account are refused', (rc.error || '') + ' / ' + (rt.error || ''));
    await desk(brand);
    const D = 'details[data-recs-b="' + cb.data + '"]';
    await brand.p.locator(D + ' > summary').click();
    await brand.p.waitForSelector(D + '[data-rec-done="1"], [data-rec-load-error]', { timeout: 30000 });
    ok(await brand.p.locator('[data-rec-load-error]').count() === 0, 'desk: the card loads');
    ok(await brand.p.locator(D + ' [data-rec]').count() === (r.data || []).length, 'desk: one card per pick');
    await shot(brand.p, 'brief-recs');
    const first = (r.data || [])[0];
    if (first) {
      await brand.p.click(D + ' [data-rec-invite="' + first.creator_id + '"]');
      await brand.p.waitForSelector(D + ' [data-rec="' + first.creator_id + '"] [data-rec-invited], ' + D + ' [data-rec-error]', { timeout: 30000 });
      ok(await brand.p.locator(D + ' [data-rec="' + first.creator_id + '"] [data-rec-invited]').count() === 1, 'desk: one click invites the first pick');
      const again = await rpc(brand, 'brief_recommendations', { target_brief: cb.data });
      ok(!(again.data || []).some(x => x.creator_id === first.creator_id), 'the invited creator is no longer recommended');
    } else ok(true, 'no listed creator matched; invite step skipped');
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
