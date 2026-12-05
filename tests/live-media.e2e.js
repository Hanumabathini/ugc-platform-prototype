/* Private deal media (HC-10), end to end, against the REAL Supabase project (creator-hub-beta).
 *
 * Sets up a signed deal exactly like live-deal.e2e.js (brand, creator, unrelated third
 * account), then:
 *   - the creator uploads a PNG and an MP4 through the workroom; the deal-media Edge Function
 *     checks the actual bytes; a text file renamed .jpg is rejected server side; a GIF is
 *     refused in the browser before upload
 *   - drafts are private: the brand sees nothing before a file is submitted in a round
 *   - V1 (PNG) and V2 (MOV + WebP) link to their own files; V1 still shows its file after V2
 *   - the brand gets previews and downloads through signed URLs; the bytes match
 *   - the third account and anonymous visitors get no row, no signed URL, no download, no
 *     upload, no function access (HC-10.10)
 *   - no overwrite or in-place update of stored bytes, even by the uploader
 *   - delete works only for files not in any round, and removes the bytes
 * Credentials: LIVE_CREDS=/path/to/test-login.txt node tests/live-media.e2e.js [shots-dir]
 * Serve the repo first (python3 -m http.server 8765) or set BASE_URL. */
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
  const txt = fs.readFileSync(process.env.LIVE_CREDS, 'utf8');
  const blocks = txt.split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third), creator: blocks.find(b => b.role === 'creator'), third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'three test accounts in the credentials file');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Not the agreed fee.' : undefined));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 20000 });
    await p.evaluate(() => { location.hash = '#/deal-room/live'; });
    await ready(p);
    return { ctx, p };
  }
  async function ready(p, kind) {
    await p.waitForSelector('[data-live-ready' + (kind ? '="' + kind + '"' : '') + '], [data-live-unavailable], [data-live-denied]', { timeout: 20000 });
  }
  async function go(p, hash, kind) { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(150); await ready(p, kind); }
  async function reload(p, kind) { await p.reload(); await ready(p, kind); }
  async function act(p, fn, kind) {
    await fn();
    await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
    await p.waitForTimeout(200);
    await ready(p, kind);
    const e = await p.locator('[data-live-err]').first().innerText().catch(() => '');
    return e;
  }
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const view = p => p.locator('#drLive').innerText();

  const stampTitle = 'Serum media test ' + new Date().toISOString().slice(0, 16).replace('T', ' ');

  // 1. Brand: workspace and brief
  const brand = await session('brand');
  ok(await brand.p.locator('[data-live-banner]').count() === 1, 'brand: connected banner shown');
  if (await brand.p.locator('form[data-live-form="org"]').count()) {
    const e = await act(brand.p, async () => { await brand.p.fill('form[data-live-form="org"] input[name="name"]', 'Dewline Skincare (test)'); await brand.p.click('form[data-live-form="org"] button[type="submit"]'); });
    ok(!e, 'brand: brand workspace created', e);
  }
  const bf = 'form[data-live-form="brief"] ';
  await brand.p.fill(bf + 'input[name="title"]', stampTitle);
  await brand.p.fill(bf + 'input[name="budget"]', '450');
  await brand.p.selectOption(bf + 'select[name="usage"]', 'organic_and_paid');
  await brand.p.fill(bf + 'input[name="paidDays"]', '90');
  await brand.p.fill(bf + 'input[name="platforms"]', 'Instagram Reels, TikTok');
  await brand.p.fill(bf + 'textarea[name="description"]', 'One 30-second demo of the barrier serum: texture close-up, application, one honest result line. Fictional test brief.');
  let e = await act(brand.p, () => brand.p.click(bf + 'button[type="submit"]'));
  ok(!e, 'brand: skincare brief published', e);
  ok((await view(brand.p)).includes(stampTitle), 'brand: brief listed');
  await shot(brand.p, 'live-01-brand-desk');

  // 2. Creator: apply
  const creator = await session('creator');
  let li = creator.p.locator('#lvOpen ~ ul > li, section:has(#lvOpen) li').filter({ hasText: stampTitle }).first();
  ok(await li.count() === 1, 'creator: sees the open brief with its terms');
  ok(/America|UTC|\//.test(await li.innerText()), 'creator: deadline time zone shown');
  await li.locator('input[name="note"]').fill('Two serum demos in my portfolio; available next week.');
  e = await act(creator.p, () => li.locator('button[type="submit"]').click());
  ok(!e, 'creator: applied', e);
  await shot(creator.p, 'live-02-creator-applied');

  // 3. Third account: sees the open brief (marketplace) but no deal, no applicants
  const third = await session('third');
  ok(!(await view(third.p)).includes('Two serum demos in my portfolio'), 'third: cannot see the application note');

  // 4. Brand: invite the applicant
  await reload(brand.p);
  const bLi = brand.p.locator('section:has(#lvBriefs) > ul > li').filter({ hasText: stampTitle }).first();
  ok((await bLi.innerText()).includes('Test Creator'), 'brand: applicant listed with name');
  e = await act(brand.p, () => bLi.locator('button[data-live="invite"]').click(), 'deal');
  ok(!e, 'brand: invited creator, deal opened', e);
  const dealUrl = brand.p.url();
  const dealHash = '#' + dealUrl.split('#')[1];
  ok(/#\/deal-room\/live\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(dealUrl), 'brand: deal has its own URL', dealUrl);

  // 5. Creator: accept invitation (from the deal link)
  await go(creator.p, dealHash, 'deal');
  e = await act(creator.p, () => creator.p.click('button[data-live="invite-yes"]'), 'deal');
  ok(!e, 'creator: accepted invitation', e);

  // 6. Brand: send terms v1
  await reload(brand.p, 'deal');
  ok(await brand.p.locator('[data-contacts="locked"]').count() === 1, 'brand: contacts locked before Handshake');
  e = await act(brand.p, () => brand.p.click('form[data-live-form="propose"] button[type="submit"]'), 'deal');
  ok(!e, 'brand: offer v1 sent', e);

  // 7. Creator counters (v2 carries creator acceptance), brand accepts v2
  await reload(creator.p, 'deal');
  await creator.p.click('button[data-live="show-counter"]');
  await creator.p.fill('form[data-live-form="counter"] input[name="amount"]', '500');
  e = await act(creator.p, () => creator.p.click('form[data-live-form="counter"] button[type="submit"]'), 'deal');
  ok(!e, 'creator: counteroffer v2 sent', e);
  ok((await view(creator.p)).includes('Waiting on the brand'), 'creator: whose turn is shown (brand)');
  await reload(brand.p, 'deal');
  ok((await view(brand.p)).includes('Your turn'), 'brand: sees it is their turn');
  ok(await brand.p.locator('article[data-version="1"][data-status="superseded"]').count() === 1, 'v1 superseded by the counter');
  e = await act(brand.p, () => brand.p.click('article[data-version="2"] button[data-live="accept"]'), 'deal');
  ok(!e, 'brand: accepted v2', e);
  const brandSigned = await brand.p.locator('[data-signed-version]').innerText();
  const brandHash = await brand.p.locator('article[data-version="2"] [data-hash]').innerText();
  ok(/Signed version 2/.test(brandSigned), 'brand: signed version 2', brandSigned);
  await shot(brand.p, 'live-03-brand-signed');

  await reload(creator.p, 'deal');
  ok((await creator.p.locator('[data-signed-version]').innerText()) === brandSigned, 'creator: sees the same signed version');
  ok((await creator.p.locator('article[data-version="2"] [data-hash]').innerText()) === brandHash, 'creator: same terms fingerprint as brand', brandHash);
  ok((await creator.p.locator('article[data-version="2"]').innerText()).includes('$500.00'), 'signed fee is the countered fee');


  // ---- Media ----
  const dealIds = dealHash.split('/').slice(-2);
  const FXDIR = require('./fixtures/media-fixtures.js')();
  const fx = n => path.join(FXDIR, n);
  const upload = async (s, files) => {
    await s.p.setInputFiles('form[data-live-form="media"] input[type="file"]', files);
    return act(s.p, () => s.p.click('form[data-live-form="media"] button[type="submit"]'), 'deal');
  };
  const mediaRows = s => s.p.evaluate(async b => { const r = await window.CH_AUTH.client.from('deal_media').select('id, display_name, state, object_path, reject_reason, sha256').eq('brief_id', b).order('created_at'); return r.error ? 'error:' + r.error.message : r.data; }, dealIds[0]);

  // M1. Browser-side check: a GIF never leaves the browser
  await creator.p.setInputFiles('form[data-live-form="media"] input[type="file"]', { name: 'loop.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a' + 'x'.repeat(40)) });
  e = await act(creator.p, () => creator.p.click('form[data-live-form="media"] button[type="submit"]'), 'deal');
  ok(/not a JPEG, PNG or WebP/.test(e), 'creator: GIF refused in the browser', e);
  ok((await mediaRows(creator)).length === 0, 'creator: nothing reserved for the refused GIF');

  // M2. Upload a PNG and an MP4; server verifies the bytes
  e = await upload(creator, [fx('serum-still.png'), fx('serum-demo.mp4')]);
  ok(!e, 'creator: PNG and MP4 uploaded and verified', e);
  let rows = await mediaRows(creator);
  const png = rows.find(r => r.display_name === 'serum-still.png'), mp4 = rows.find(r => r.display_name === 'serum-demo.mp4');
  ok(png && png.state === 'verified' && /^[0-9a-f]{64}$/.test(png.sha256 || ''), 'PNG verified with a SHA-256', JSON.stringify(png));
  ok(mp4 && mp4.state === 'verified', 'MP4 verified', JSON.stringify(mp4));
  const pngSha = require('node:crypto').createHash('sha256').update(fs.readFileSync(fx('serum-still.png'))).digest('hex');
  ok(png && png.sha256 === pngSha, 'server hash equals the file hash');
  ok(png && png.object_path === dealIds[0] + '/' + dealIds[1] + '/' + png.id, 'object path is <brief>/<creator>/<media id>');

  // M3. A text file renamed .jpg: browser lets it through (type from the name), server rejects the bytes
  e = await upload(creator, [fx('not-a-photo.jpg')]);
  ok(/rejected/.test(e), 'creator: renamed text file rejected by the byte check', e);
  rows = await mediaRows(creator);
  const fake = rows.find(r => r.display_name === 'not-a-photo.jpg');
  ok(fake && fake.state === 'rejected' && /not a JPEG/.test(fake.reject_reason || ''), 'fake file recorded as rejected with the reason', JSON.stringify(fake));
  const fakeGone = await creator.p.evaluate(async p => (await window.CH_AUTH.client.storage.from('deal-media').createSignedUrl(p, 60)).error ? 'gone' : 'present', fake && fake.object_path);
  ok(fakeGone === 'gone', 'rejected bytes removed from storage', fakeGone);
  ok(await creator.p.locator('[data-media-state="rejected"]').count() === 1, 'creator: rejected file shown as Rejected');
  await shot(creator.p, 'media-01-creator-files');

  // M4. No overwrite, no in-place update, even by the uploader
  const imm = await creator.p.evaluate(async p => {
    const st = window.CH_AUTH.client.storage.from('deal-media'), blob = new Blob(['x'], { type: 'image/png' });
    const up = await st.upload(p, blob, { upsert: true, contentType: 'image/png' });
    const upd = await st.update(p, blob, { contentType: 'image/png' });
    const mv = await st.move(p, p + '-moved');
    const rm = await st.remove([p]);
    const still = await st.createSignedUrl(p, 60);
    const bytes = still.error ? -1 : (await (await fetch(still.data.signedUrl)).arrayBuffer()).byteLength;
    return { up: up.error ? 'refused' : 'ALLOWED', upd: upd.error ? 'refused' : 'ALLOWED', mv: mv.error ? 'refused' : 'ALLOWED', rm: rm.error ? 'refused' : (rm.data || []).length, bytes };
  }, png.object_path);
  ok(imm.up === 'refused' && imm.upd === 'refused' && imm.mv === 'refused' && (imm.rm === 'refused' || imm.rm === 0) && imm.bytes === fs.statSync(fx('serum-still.png')).size,
    'uploader cannot overwrite, update, move or directly delete stored bytes', JSON.stringify(imm));

  // M5. Drafts are private: the brand sees no row and gets no URL before submission
  const pre = await brand.p.evaluate(async ([b, p]) => {
    const c = window.CH_AUTH.client;
    const r = await c.from('deal_media').select('id').eq('brief_id', b);
    const u = await c.storage.from('deal-media').createSignedUrl(p, 60);
    return { rows: r.error ? 'error' : r.data.length, url: u.error ? 'refused' : 'ISSUED' };
  }, [dealIds[0], png.object_path]);
  ok(pre.rows === 0 && pre.url === 'refused', 'brand: unsubmitted drafts invisible (no row, no signed URL)', JSON.stringify(pre));

  // M6. V1 with the PNG only
  await reload(creator.p, 'deal');
  const agreementId = await creator.p.locator('form[data-live-form="submit"]').getAttribute('data-agreement');
  const pick = creator.p.locator('[data-media-pick] input[name="asset"]');
  ok(await pick.count() === 2, 'creator: two verified files offered for the round', await pick.count());
  await creator.p.locator('[data-media-pick] input[value="' + mp4.id + '"]').uncheck();
  await creator.p.fill('form[data-live-form="submit"] input[name="note"]', 'V1: product still.');
  e = await act(creator.p, () => creator.p.click('form[data-live-form="submit"] button[type="submit"]'), 'deal');
  ok(!e, 'creator: V1 submitted with the PNG and no link', e);
  ok(/In V1/i.test(await creator.p.locator('[data-media="' + png.id + '"]').innerText()), 'creator: PNG marked In V1');
  ok(await creator.p.locator('[data-media="' + png.id + '"] [data-live="media-delete"]').count() === 0, 'creator: no Delete on a submitted file');

  // M7. Brand: V1 preview through a signed URL, bytes match; requests changes
  await reload(brand.p, 'deal');
  await brand.p.waitForSelector('[data-round="1"] [data-file-ready]', { timeout: 15000 });
  const v1 = await brand.p.evaluate(async () => {
    const f = document.querySelector('[data-round="1"] [data-file-ready]'), img = f.querySelector('img');
    // the preview is loading="lazy": scroll to it as a user would, and never wait forever
    f.scrollIntoView({ block: 'center' });
    await new Promise(r => { if (img.complete && img.naturalWidth) return r(); img.onload = img.onerror = r; setTimeout(r, 15000); });
    const a = f.querySelector('[data-file-download]');
    const bytes = (await (await fetch(a.href)).arrayBuffer()).byteLength;
    return { w: img.naturalWidth, signed: /\/object\/sign\/deal-media\//.test(img.src) && /token=/.test(img.src), dl: /download=/.test(a.href), bytes };
  });
  ok(v1.w === 480 && v1.signed, 'brand: V1 image preview renders from a signed URL', JSON.stringify(v1));
  ok(v1.dl && v1.bytes === fs.statSync(fx('serum-still.png')).size, 'brand: download link returns the exact bytes', JSON.stringify(v1));
  ok(await brand.p.locator('[data-media-panel]').count() === 0 && await brand.p.locator('form[data-live-form="media"]').count() === 0, 'brand: no upload panel (creator-only uploads)');
  ok(await brand.p.locator('[data-round="1"] .lv-file').count() === 1 && !(await view(brand.p)).includes('serum-demo.mp4'), 'brand: only the submitted file is visible, not the draft MP4');
  await shot(brand.p, 'media-02-brand-v1-preview');
  await brand.p.fill('[data-round="1"] form[data-live-form="review"] textarea[name="feedback"]', 'Please add the application clip.');
  e = await act(brand.p, () => brand.p.click('[data-round="1"] form[data-live-form="review"] button[value="changes"]'), 'deal');
  ok(!e, 'brand: requested changes on V1', e);

  // M8. V2 with a MOV and a WebP plus the already-verified MP4; V1 keeps its PNG
  await reload(creator.p, 'deal');
  e = await upload(creator, [fx('serum-demo-v2.mov'), fx('serum-still-2.webp')]);
  ok(!e, 'creator: MOV and WebP uploaded and verified', e);
  rows = await mediaRows(creator);
  const mov = rows.find(r => r.display_name === 'serum-demo-v2.mov'), webp = rows.find(r => r.display_name === 'serum-still-2.webp');
  ok(mov && mov.state === 'verified' && webp && webp.state === 'verified', 'MOV and WebP verified', JSON.stringify([mov, webp]));
  // the MP4 stays a draft: it is not offered here so it can be deleted later
  await creator.p.locator('[data-media-pick] input[value="' + mp4.id + '"]').uncheck();
  e = await act(creator.p, () => creator.p.click('form[data-live-form="submit"] button[type="submit"]'), 'deal');
  ok(!e, 'creator: V2 submitted with MOV and WebP', e);
  // a forged submission naming another deal's or an unverified file is refused by the trigger
  await shot(creator.p, 'media-03-creator-v2');

  await reload(brand.p, 'deal');
  await brand.p.waitForSelector('[data-round="2"] [data-file-ready]', { timeout: 15000 });
  const v2 = await brand.p.evaluate(() => ({
    v1: [...document.querySelectorAll('[data-round="1"] [data-file-name]')].map(f => f.getAttribute('data-file-name')),
    v2: [...document.querySelectorAll('[data-round="2"] [data-file-name]')].map(f => f.getAttribute('data-file-name')),
    video: !!document.querySelector('[data-round="2"] video[src*="token="]'),
    editing: document.querySelectorAll('[data-round-files] [contenteditable], [data-round-files] input, [data-round-files] [data-edit], [data-round-files] canvas').length
  }));
  ok(JSON.stringify(v2.v1) === '["serum-still.png"]' && v2.v2.sort().join() === 'serum-demo-v2.mov,serum-still-2.webp', 'V1 and V2 each keep their own files (no overwrite)', JSON.stringify(v2));
  ok(v2.video, 'brand: V2 video player gets a signed URL');
  ok(v2.editing === 0, 'no video or image editing controls (playback and download only)');
  await brand.p.locator('[data-round="2"]').scrollIntoViewIfNeeded();
  await shot(brand.p, 'media-04-brand-v1-v2');

  // M9. Third account and anonymous: nothing (HC-10.10)
  const allPaths = [png, mov, webp, mp4].map(r => r.object_path);
  const probeMedia = async (pg, label) => pg.evaluate(async ([b, cr, paths, mediaId]) => {
    const c = window.CH_AUTH.client, st = c.storage.from('deal-media'), out = {};
    const r = await c.from('deal_media').select('id').eq('brief_id', b);
    out.rows = r.error ? 'refused' : r.data.length;
    const s = await st.createSignedUrls(paths, 60);
    out.signed = s.error ? 'refused' : (s.data || []).filter(x => x.signedUrl).length;
    const d = await st.download(paths[0]);
    out.download = d.error ? 'refused' : 'GOT ' + d.data.size;
    const l = await st.list(b + '/' + cr);
    out.list = l.error ? 'refused' : (l.data || []).length;
    const up = await st.upload(b + '/' + cr + '/' + crypto.randomUUID(), new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), { contentType: 'image/png' });
    out.upload = up.error ? 'refused' : 'ALLOWED';
    const rm = await st.remove(paths);
    out.remove = rm.error ? 'refused' : (rm.data || []).length;
    const pub = await fetch(String(c.storageUrl || (c.supabaseUrl + '/storage/v1')) + '/object/public/deal-media/' + paths[0]);
    out.public = pub.status;
    const res = await c.rpc('reserve_deal_media', { target_agreement: '00000000-0000-0000-0000-000000000000', file_name: 'x.png', file_type: 'image/png', file_bytes: 10 });
    out.reserve = res.error ? 'refused' : 'ALLOWED';
    const fnv = await c.functions.invoke('deal-media', { body: { action: 'verify', media: mediaId } });
    out.verify = fnv.error ? 'refused' : 'ALLOWED';
    const fnd = await c.functions.invoke('deal-media', { body: { action: 'delete', media: mediaId } });
    out.del = fnd.error ? 'refused' : 'ALLOWED';
    return out;
  }, [dealIds[0], dealIds[1], allPaths, mp4.id]);
  const tp = await probeMedia(third.p);
  ok(tp.signed === 0 || tp.signed === 'refused', 'third: no signed URL for any deal file (HC-10.10)', JSON.stringify(tp));
  ok(tp.rows === 0, 'third: zero deal_media rows', JSON.stringify(tp));
  ok(tp.download === 'refused' && (tp.list === 0 || tp.list === 'refused') && tp.upload === 'refused' && (tp.remove === 0 || tp.remove === 'refused') && tp.public >= 400,
    'third: no download, list, upload, delete or public URL (HC-10.10)', JSON.stringify(tp));
  ok(tp.reserve === 'refused' && tp.verify === 'refused' && tp.del === 'refused', 'third: cannot reserve, verify or delete through the RPC or the function', JSON.stringify(tp));
  await go(third.p, dealHash);
  ok(await third.p.locator('[data-live-denied]').count() === 1 && await third.p.locator('.lv-file').count() === 0, 'third: deal page denied, no previews');
  await shot(third.p, 'media-05-third-denied');

  const anonCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await anonCtx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
  await anonCtx.route('**/fonts.g*/**', r => r.abort());
  const anon = await anonCtx.newPage();
  anon.on('pageerror', er => errs.push('anon pageerror: ' + er.message));
  await anon.goto(BASE + '/index.html#/feed');
  await anon.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.client, null, { timeout: 15000 });
  const ap = await probeMedia(anon);
  ok((ap.rows === 0 || ap.rows === 'refused') && (ap.signed === 0 || ap.signed === 'refused') && ap.download === 'refused' && ap.upload === 'refused' && (ap.remove === 0 || ap.remove === 'refused') && ap.public >= 400 && ap.reserve === 'refused' && ap.verify === 'refused',
    'anonymous: no rows, URLs, download, upload, delete, public URL or function access', JSON.stringify(ap));
  await anonCtx.close();

  // the brand can read submitted files but cannot change or remove them
  const bw = await brand.p.evaluate(async ([paths, b, cr]) => {
    const st = window.CH_AUTH.client.storage.from('deal-media');
    const rm = await st.remove(paths);
    const up = await st.upload(b + '/' + cr + '/' + crypto.randomUUID(), new Blob(['x'], { type: 'image/png' }), { contentType: 'image/png' });
    const s = await st.createSignedUrls(paths, 60);
    return { rm: rm.error ? 'refused' : (rm.data || []).length, up: up.error ? 'refused' : 'ALLOWED', readable: (s.data || []).filter(x => x.signedUrl).length };
  }, [allPaths.slice(0, 3), dealIds[0], dealIds[1]]);
  ok((bw.rm === 0 || bw.rm === 'refused') && bw.up === 'refused' && bw.readable === 3, 'brand: reads the 3 submitted files, cannot upload or delete', JSON.stringify(bw));

  // M10. Deletion: refused for a submitted file, allowed for the draft MP4 (bytes removed)
  const delSubmitted = await creator.p.evaluate(async id => { const r = await window.CH_AUTH.client.functions.invoke('deal-media', { body: { action: 'delete', media: id } }); return r.error ? 'refused' : 'ALLOWED'; }, png.id);
  ok(delSubmitted === 'refused', 'creator: cannot delete a file that is part of a round');
  await reload(creator.p, 'deal');
  e = await act(creator.p, () => creator.p.click('[data-media="' + mp4.id + '"] [data-live="media-delete"]'), 'deal');
  ok(!e, 'creator: deleted the unsubmitted MP4', e);
  rows = await mediaRows(creator);
  ok(!rows.find(r => r.id === mp4.id && r.state !== 'deleted'), 'MP4 row marked deleted', JSON.stringify(rows.find(r => r.id === mp4.id)));
  const mp4Gone = await creator.p.evaluate(async p => (await window.CH_AUTH.client.storage.from('deal-media').download(p)).error ? 'gone' : 'present', mp4.object_path);
  ok(mp4Gone === 'gone', 'MP4 bytes removed from storage');
  ok(await creator.p.locator('[data-media="' + mp4.id + '"]').count() === 0, 'creator: deleted file no longer listed');
  const after = await brand.p.evaluate(async paths => ((await window.CH_AUTH.client.storage.from('deal-media').createSignedUrls(paths, 60)).data || []).filter(x => x.signedUrl).length, allPaths.slice(0, 3));
  ok(after === 3, 'brand: submitted files still available after the draft was deleted', after);

  // M11. Forged deliveries are refused by the database
  const forged = await creator.p.evaluate(async ([agreementId, fakeId]) => {
    const r1 = await window.CH_AUTH.client.rpc('submit_delivery', { target_agreement: agreementId, submission_note: 'x', url: null, assets: [fakeId] });
    return r1.error ? 'refused' : 'ALLOWED';
  }, [agreementId, fake.id]);
  ok(forged === 'refused', 'a delivery naming a rejected file is refused', forged);

  await creator.p.setViewportSize({ width: 390, height: 844 });
  await reload(creator.p, 'deal');
  ok(await creator.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'creator 390px: no horizontal overflow with files');
  await shot(creator.p, 'media-06-creator-mobile');

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
