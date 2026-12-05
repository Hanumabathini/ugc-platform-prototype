/* Resumable uploads (HC-10.04) end to end against the REAL Supabase project.
 * Sets up a fresh signed deal (brand + creator test accounts), then on the deal page:
 * - A 14 MB MP4 goes up in 6 MB resumable chunks with a progress bar. One chunk is cut off in
 *   flight: the upload asks the server how much arrived and continues from there (no chunk from
 *   0 again), and the server verifies the file.
 * - A 13 MB MP4 whose connection keeps failing stops with a "choose the same file again" message
 *   after its first chunk. After a reload, choosing the same file continues from 6 MB, reuses the
 *   same reserved slot (one row), and the file is verified.
 * - The third account cannot write to the creator's paused upload; nobody can start a resumable
 *   upload to an unreserved path; signed out cannot either. Files under 6 MB still use a single
 *   upload (covered by live-media). The two test files are deleted at the end.
 * LIVE_CREDS=... node tests/live-resumable.e2e.js [shots-dir]   (BASE_URL optional) */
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
    p.on('dialog', d => d.accept());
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

  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const os = require('node:os');
  const TUS = u => /\/upload\/resumable/.test(u.href || String(u));
  const MB = 1024 * 1024, CHUNK = 6 * MB;
  const base = fs.readFileSync(path.join(require('./fixtures/media-fixtures.js')(), 'serum-demo.mp4'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-tus-'));
  const stamp = Date.now().toString(36);
  const mk = (name, size) => { const f = path.join(tmp, name); fs.writeFileSync(f, Buffer.concat([base, Buffer.alloc(size - base.length, 7)])); return f; };
  const BIG1 = mk('resumable-a-' + stamp + '.mp4', 14 * MB), BIG2 = mk('resumable-b-' + stamp + '.mp4', 13 * MB);
  const TERMS = { amount_minor: 30000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video (resumable upload test).',
    revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted',
    cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' };
  const must = r => { if (r.error) throw new Error(r.error); return r.data; };
  let brand, creator, third, deal = null;
  const made = [];
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    // ---- a fresh signed deal
    const ws = must(await rpc(brand, 'my_workspaces'));
    const org = (ws.find(w => w.is_active) || ws[0]).org_id;
    const deadline = day(20);
    const brief = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: 'Resumable upload test ' + stamp, budget_minor: 30000, currency: 'USD', deadline, usage: 'organic', description: 'Fictional test brief for large-file uploads.' } }));
    must(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' }));
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: brief, target_creator: creator.me }));
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }));
    const ag = must(await rpc(brand, 'propose_agreement', { target_brief: brief, target_creator: creator.me, terms: Object.assign({}, TERMS, { production_deadline: deadline }) }));
    const hash = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }));
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }));
    deal = { brief, ag, hash: '#/deal-room/live/' + brief + '/' + creator.me };
    ok(true, 'setup: fresh signed deal');

    const openDeal = async s => {
      await s.p.evaluate(h => { location.hash = h; }, deal.hash);
      await s.p.waitForSelector('[data-live-ready="deal"] form[data-live-form="media"]', { timeout: 30000 });
    };
    const busyDone = s => s.p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 240000 });
    const rows = () => creator.p.evaluate(async b => (await window.CH_AUTH.client.from('deal_media').select('id, display_name, state, byte_size, object_path').eq('brief_id', b)).data || [], brief);

    // ---- 1. one chunk cut off in flight, resumes by itself
    await openDeal(creator);
    const log = [];
    let cut = 0;
    await creator.p.route(TUS, async route => {
      const r = route.request(), m = r.method();
      if (m === 'PATCH') {
        const off = parseInt(r.headers()['upload-offset'], 10);
        log.push({ m, off });
        if (off === CHUNK && !cut) { cut++; return route.abort('connectionreset'); }
      } else log.push({ m });
      return route.continue();
    });
    await creator.p.evaluate(() => { window.CH_RESUMABLE.PAUSES = [300, 600, 900, 1200, 1500]; });
    await creator.p.setInputFiles('form[data-live-form="media"] input[type="file"]', BIG1);
    await creator.p.click('form[data-live-form="media"] button[type="submit"]');
    await creator.p.waitForSelector('[data-upload-progress]:not([hidden])', { timeout: 30000 });
    ok(/Uploading .*resumable-a/.test(await creator.p.textContent('[data-upload-progress]')), 'progress shown while uploading');
    await shot(creator.p, 'resumable-progress');
    await busyDone(creator);
    await creator.p.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 });
    const err1 = await creator.p.locator('[data-live-err]').first().innerText().catch(() => '');
    ok(!err1, 'big file 1: no error', err1);
    const patches = log.filter(x => x.m === 'PATCH').map(x => x.off);
    ok(cut === 1, 'big file 1: one chunk was cut off in flight');
    ok(log.some(x => x.m === 'HEAD'), 'big file 1: asked the server how much arrived', JSON.stringify(log));
    ok(patches[0] === 0 && patches.filter(o => o === 0).length === 1, 'big file 1: never restarted from 0', patches.join(','));
    ok(patches.join(',') === [0, CHUNK, CHUNK, 2 * CHUNK].join(','), 'big file 1: 6 MB chunks, the cut chunk sent again from 6 MB', patches.join(','));
    let r1 = (await rows()).filter(x => /resumable-a-/.test(x.display_name));
    ok(r1.length === 1 && r1[0].state === 'verified' && Number(r1[0].byte_size) === 14 * MB, 'big file 1: verified by the server at full size', JSON.stringify(r1));
    if (r1[0]) made.push(r1[0].id);
    await creator.p.unroute(TUS);

    // ---- 2. keeps failing -> stops; reload; same file continues from 6 MB
    await openDeal(creator);
    let firstDone = false;
    await creator.p.route(TUS, async route => {
      const r = route.request();
      if (r.method() === 'PATCH') { if (!firstDone && parseInt(r.headers()['upload-offset'], 10) === 0) { firstDone = true; return route.continue(); } return route.abort('internetdisconnected'); }
      if (r.method() === 'HEAD' && firstDone) return route.abort('internetdisconnected');
      return route.continue();
    });
    await creator.p.evaluate(() => { window.CH_RESUMABLE.PAUSES = [200, 200, 200]; });
    await creator.p.setInputFiles('form[data-live-form="media"] input[type="file"]', BIG2);
    await creator.p.click('form[data-live-form="media"] button[type="submit"]');
    await busyDone(creator);
    await creator.p.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 });
    const err2 = await creator.p.locator('[data-live-err]').first().innerText().catch(() => '');
    ok(/stopped at 6 MB of 13 MB.*choose the same file again/i.test(err2), 'big file 2: stops with a clear "choose the same file again" message', err2);
    await shot(creator.p, 'resumable-stopped');
    const kept = await creator.p.evaluate(() => Object.keys(localStorage).filter(k => /\.upload\.deal-media\./.test(k)).map(k => JSON.parse(localStorage.getItem(k))));
    ok(kept.length === 1 && kept[0].url && kept[0].extra && kept[0].extra.media_id, 'big file 2: the upload address and slot are kept in this browser', kept.length);
    let r2 = (await rows()).filter(x => /resumable-b-/.test(x.display_name));
    ok(r2.length === 1 && r2[0].state === 'pending', 'big file 2: one pending slot reserved', JSON.stringify(r2));

    // third account cannot write to the creator's paused upload
    const hijack = await third.p.evaluate(async url => {
      const s = (await window.CH_AUTH.client.auth.getSession()).data.session; const c = window.CH_AUTH_CONFIG;
      const h = { 'Tus-Resumable': '1.0.0', authorization: 'Bearer ' + s.access_token, apikey: c.publishableKey };
      const head = await fetch(url, { method: 'HEAD', headers: h });
      const patch = await fetch(url, { method: 'PATCH', body: new Uint8Array(1024), headers: Object.assign({ 'Upload-Offset': '6291456', 'Content-Type': 'application/offset+octet-stream' }, h) });
      return { head: head.status, patch: patch.status };
    }, kept[0] && kept[0].url);
    ok(hijack.patch !== 204 && hijack.patch >= 400, 'third: cannot write to the creator\'s paused upload', JSON.stringify(hijack));
    // nobody can start an upload to an unreserved path; signed out cannot either
    const rogue = await creator.p.evaluate(async b => {
      const s = (await window.CH_AUTH.client.auth.getSession()).data.session; const c = window.CH_AUTH_CONFIG; const b64 = x => btoa(x);
      const meta = 'bucketName ' + b64('deal-media') + ',objectName ' + b64(b + '/' + crypto.randomUUID() + '.mp4') + ',contentType ' + b64('video/mp4');
      const mk = auth => fetch(c.url + '/storage/v1/upload/resumable', { method: 'POST', headers: { 'Tus-Resumable': '1.0.0', 'Upload-Length': '7000000', 'Upload-Metadata': meta, authorization: 'Bearer ' + auth, apikey: c.publishableKey } }).then(r => r.status);
      return { mine: await mk(s.access_token), anon: await mk(c.publishableKey) };
    }, brief);
    ok(rogue.mine >= 400 && rogue.anon >= 400, 'storage: resumable upload to an unreserved path refused (signed in and signed out)', JSON.stringify(rogue));

    await creator.p.unroute(TUS);
    await creator.p.reload();
    await creator.p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.client, null, { timeout: 20000 });
    await openDeal(creator);
    const log2 = [];
    await creator.p.route(TUS, route => { const r = route.request(); log2.push({ m: r.method(), off: r.headers()['upload-offset'] }); return route.continue(); });
    await creator.p.setInputFiles('form[data-live-form="media"] input[type="file"]', BIG2);
    await creator.p.click('form[data-live-form="media"] button[type="submit"]');
    await creator.p.waitForFunction(() => { const p = document.querySelector('[data-upload-progress]'); return p && !p.hidden && p.getAttribute('data-from') !== '0'; }, null, { timeout: 60000 }).catch(() => {});
    const contTxt = await creator.p.textContent('[data-upload-progress]').catch(() => '');
    ok(/continued from 6 MB/.test(contTxt), 'after reload: progress says it continued from 6 MB', contTxt);
    await shot(creator.p, 'resumable-continued');
    await busyDone(creator);
    await creator.p.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 });
    const err3 = await creator.p.locator('[data-live-err]').first().innerText().catch(() => '');
    ok(!err3, 'after reload: no error', err3);
    const p2 = log2.filter(x => x.m === 'PATCH').map(x => +x.off);
    ok(p2[0] === CHUNK && !p2.includes(0) && !log2.some(x => x.m === 'POST'), 'after reload: continued the same upload from 6 MB (no new upload, nothing re-sent)', JSON.stringify(log2));
    r2 = (await rows()).filter(x => /resumable-b-/.test(x.display_name));
    ok(r2.length === 1 && r2[0].state === 'verified' && Number(r2[0].byte_size) === 13 * MB, 'after reload: same slot verified at full size (one row)', JSON.stringify(r2));
    if (r2[0]) made.push(r2[0].id);
    const left = await creator.p.evaluate(() => Object.keys(localStorage).filter(k => /\.upload\.deal-media\./.test(k)).length);
    ok(left === 0, 'after reload: nothing left in this browser once finished', left);
    const listed = await creator.p.evaluate(() => document.querySelector('#drLive').innerText);
    ok(listed.includes('resumable-a-' + stamp) && listed.includes('resumable-b-' + stamp), 'deal page lists both files');
    await creator.p.unroute(TUS);

    // brand sees nothing until submitted (draft files), as before
    await openDealBrand();
    async function openDealBrand() {
      await brand.p.evaluate(h => { location.hash = h; }, deal.hash);
      await brand.p.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 });
    }
    ok(!(await brand.p.evaluate(() => document.querySelector('#drLive').innerText)).includes('resumable-a-' + stamp), 'brand: draft uploads not visible before submission');

    // phone
    await creator.p.setViewportSize({ width: 390, height: 844 });
    const over = await creator.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: deal page with the upload form fits without sideways scroll', over);
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    try { if (creator && deal) for (const r of (await creator.p.evaluate(async b => (await window.CH_AUTH.client.from('deal_media').select('id, state').eq('brief_id', b)).data || [], deal.brief))) if (r.state !== 'deleted' && !made.includes(r.id)) made.push(r.id); } catch (e) {}
    for (const id of made) { try { await creator.p.evaluate(async m => window.CH_AUTH.client.functions.invoke('deal-media', { body: { action: 'delete', media: m } }), id); } catch (e) {} }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
