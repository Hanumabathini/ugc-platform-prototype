/* Licence territories and the licence record (HC-12.01, HC-02.12) end to end against the REAL Supabase project.
 *   - the brand sends an offer from the deal page with Only the regions ticked (US, GB and an "other" code DE)
 *   - the server stored sorted codes in agreement_versions.territories; the creator reads them on the deal page
 *   - a stale hash cannot sign a changed-territories version; the right hash signs
 *   - after both sign, my_usage_licences shows the territories, for both sides, and a third account sees nothing
 *   - the creator cannot write usage_licences directly
 * Cleanup: the brief is closed.
 * LIVE_CREDS=... node tests/live-territories.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'TR' + Date.now().toString(36);
  const made = [];
  let brand, creator, third, orgId;
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error); return r.data; };
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    const creatorId = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const briefId = must(await rpc(brand, 'create_brief', { target_org: orgId, terms: { title: tag + ' territories', description: 'territories test', budget_minor: 40000, currency: 'USD', deadline: day(20), deadline_time_zone: 'UTC', usage: 'organic_and_paid', paid_usage_days: 45, deliverable_count: 1, revision_allowance: 2, platforms: 'TikTok' } }), 'create_brief');
    made.push(briefId);
    must(await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' }), 'open');
    must(await rpc(creator, 'apply_to_brief', { target_brief: briefId, read_version: 1, application_note: 'territories test' }), 'apply');
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creatorId }), 'invite');
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }), 'respond');

    // the offer, from the page
    await brand.p.evaluate(h => { location.hash = h; }, '#/deal-room/live/' + briefId + '/' + creatorId);
    const F = 'form[data-live-form="propose"] ';
    await brand.p.waitForSelector(F + 'select[name=territoryMode]', { timeout: 30000 });
    await brand.p.fill(F + 'textarea[name=deliverables]', 'One vertical video for TikTok.');
    await brand.p.selectOption(F + 'select[name=territoryMode]', 'regions');
    await brand.p.check(F + 'input[name=region][value=US]'); await brand.p.check(F + 'input[name=region][value=GB]');
    await brand.p.fill(F + 'input[name=regionOther]', 'de');
    await shot(brand.p, 'territories-form');
    const e1 = await act(brand.p, () => brand.p.click(F + 'button[type=submit]'), 'deal');
    ok(!e1, 'brand: offer with regions sent from the page', e1);
    const vers = await brand.p.evaluate(async b => (await window.CH_AUTH.client.from('agreement_versions').select('id, version, territories, terms_hash').eq('brief_id', b).order('version')).data, briefId);
    ok(vers.length === 1 && JSON.stringify(vers[0].territories) === '["DE","GB","US"]', 'server: sorted codes stored', JSON.stringify(vers));
    const ag1 = vers[0].id;

    // the creator reads them
    await creator.p.evaluate(h => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(h => { location.hash = h; }, '#/deal-room/live/' + briefId + '/' + creatorId);
    await creator.p.waitForSelector('table.ccx-table', { timeout: 30000 });
    ok(/Territories\s*Germany, United Kingdom, United States/.test(await creator.p.locator('table.ccx-table').first().innerText()), 'creator page: territories in words');
    await shot(creator.p, 'territories-creator-terms');

    // a changed-territories version has a different hash; a stale quote cannot sign it
    const terms2 = { amount_minor: 40000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video for TikTok.', production_deadline: day(10), revision_allowance: 2, usage: 'organic_and_paid', paid_usage_days: 45, whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.', territories: ['worldwide'] };
    const ag2 = must(await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creatorId, terms: terms2 }), 'propose v2');
    const h2 = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id)).data[0].terms_hash, ag2);
    ok(h2 !== vers[0].terms_hash, 'territories change the terms hash');
    let r = await rpc(creator, 'accept_agreement', { target_agreement: ag2, quoted_hash: vers[0].terms_hash });
    ok(!!r.error, 'a stale hash cannot sign the changed version', r.error);
    r = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creatorId, terms: Object.assign({}, terms2, { territories: ['worldwide', 'US'], revision_allowance: 3 }) });
    ok(/worldwide on its own/.test(r.error || ''), 'worldwide cannot be mixed with codes', r.error);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag2, quoted_hash: h2 }), 'creator signs');
    const none = await rpc(third, 'my_usage_licences');
    ok(!none.error && none.data.length === 0, 'third account: no licences');
    const before = (await rpc(creator, 'my_usage_licences')).data || [];
    ok(!before.some(x => x.brief_id === briefId), 'not signed by both: no licence yet');
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag2, quoted_hash: h2 }), 'brand signs');
    for (const [who, s] of [['creator', creator], ['brand', brand]]) {
      const l = ((await rpc(s, 'my_usage_licences')).data || []).filter(x => x.brief_id === briefId);
      ok(l.length === 1 && JSON.stringify(l[0].territories) === '["worldwide"]' && l[0].agreement_id === ag2 && l[0].paid_usage_days === 45 && l[0].state === 'not_started', who + ': licence is the signed version (worldwide, 45 days, not started)', JSON.stringify(l));
    }
    const w = await creator.p.evaluate(async b => { const x = await window.CH_AUTH.client.from('usage_licences').update({ territories: ['FR'] }).eq('brief_id', b).select(); return { n: (x.data || []).length, e: x.error && x.error.message }; }, briefId);
    ok(w.n === 0, 'creator: cannot change a licence', JSON.stringify(w));
    await creator.p.evaluate(h => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(h => { location.hash = h; }, '#/deal-room/live/' + briefId + '/' + creatorId);
    await creator.p.waitForSelector('[data-usage-live]', { timeout: 30000 });
    ok(/Territories: Worldwide/.test(await creator.p.locator('[data-usage-territories]').innerText()), 'creator page: Usage rights card says Worldwide');
    await shot(creator.p, 'territories-usage-card');
    ok(ag1 !== ag2, 'two versions kept');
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
