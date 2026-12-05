/* Creator work history (HC-04.12 / HC-12.10) end to end against the REAL Supabase project.
 * A signed deal with territories whose delivery the brand approves. Then:
 *   - my_work_history(): the creator lists it with brand, territories and a licence; the brand and a third account get nothing
 *   - the creator opens "Your work history" on the desk and sees the card; the CSV downloads with the row
 * Cleanup: the brief is closed.
 * LIVE_CREDS=... node tests/live-work-history.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'WH' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error); return r.data; };
  const made = [];
  let brand, creator, third, orgId;
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    orgId = ((await rpc(brand, 'my_workspaces')).data || []).find(w => w.is_active).org_id;
    const creatorId = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const title = tag + ' history';
    const briefId = must(await rpc(brand, 'create_brief', { target_org: orgId, terms: { title, description: 'history test', budget_minor: 40000, currency: 'USD', deadline: day(20), deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 1, revision_allowance: 1 } }), 'create brief');
    made.push(briefId);
    must(await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' }), 'open');
    must(await rpc(creator, 'apply_to_brief', { target_brief: briefId, read_version: 1, application_note: 'history test' }), 'apply');
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creatorId }), 'invite');
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }), 'respond');
    const ag = must(await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creatorId, terms: { amount_minor: 40000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video.', production_deadline: day(10), revision_allowance: 1, usage: 'organic', territories: ['de', 'US'], whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' } }), 'propose');
    const hash = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id)).data[0].terms_hash, ag);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'creator signs');
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }), 'brand signs');

    let list = must(await rpc(creator, 'my_work_history'), 'history before approval');
    ok(!list.some(r => r.brief_id === briefId), 'server: an unapproved deal is not in the work history');
    const sub = must(await rpc(creator, 'submit_delivery', { target_agreement: ag, submission_note: 'Round one', url: 'https://example.com/v1', assets: [] }), 'submit');
    must(await rpc(brand, 'review_delivery', { target_submission: sub, approve: true, review_feedback: null }), 'approve');

    list = must(await rpc(creator, 'my_work_history'), 'history after approval');
    const mine = list.find(r => r.brief_id === briefId);
    ok(mine && mine.title === title && mine.usage === 'organic' && JSON.stringify(mine.territories) === '["DE","US"]' && +mine.amount_minor === 40000, 'server: the approved deal is listed with territories and amount', JSON.stringify(mine));
    ok(mine && mine.licence_state === 'perpetual' && mine.paid_in_full === false, 'server: organic means no expiry; payment not settled');
    ok(!(must(await rpc(third, 'my_work_history'), 'third')).some(r => r.brief_id === briefId), 'server: a third account sees none of it');
    ok(!(must(await rpc(brand, 'my_work_history'), 'brand')).some(r => r.brief_id === briefId), 'server: the brand has no work history of its own');

    await desk(creator);
    await creator.p.waitForSelector('details[data-work-history]', { timeout: 30000 });
    await creator.p.locator('details[data-work-history] > summary').click();
    await creator.p.waitForSelector('details[data-work-history][data-wh-done="1"], [data-wh-error]', { timeout: 60000 });
    const card = creator.p.locator('[data-wh-row]').filter({ hasText: title });
    const txt = await card.innerText();
    ok(/Germany, United States/.test(txt) && /\$400/.test(txt) && /No expiry/.test(txt) && /Payment not settled/.test(txt), 'creator desk: the card shows territories, amount, licence and payment state', txt);
    await shot(creator.p, 'work-history');
    const [dl] = await Promise.all([creator.p.waitForEvent('download', { timeout: 15000 }), creator.p.click('[data-wh-csv]')]);
    const csvText = await new Promise(async (res, rej) => { try { const st = await dl.createReadStream(); let t = ''; st.on('data', c => t += c); st.on('end', () => res(t)); } catch (e) { rej(e); } });
    ok(csvText.includes(title) && /^Deal,Brand,Approved/.test(csvText), 'creator desk: the CSV downloads with the deal in it');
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
