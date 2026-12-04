/* Creator Studio on the shared database (HC-09), end to end, against the REAL Supabase project:
 *   creator  writes a draft in the deal page Studio, saves a labelled version (private), saves a
 *            hook to the library, shares the version, creates a comment-only outside link
 *   brand    cannot see the private version; sees it once shared; comments; requests changes
 *   outside  (no account) opens the link, reads the concept, comments by name; the link stops
 *            working once the creator revokes it
 *   third    (unrelated account) cannot open the deal's Studio
 *   both     the creator shares a revision and the brand approves it
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-studio.e2e.js [shots-dir]   (BASE_URL optional) */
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

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third && C.admin, 'brand, creator, unrelated and admin test accounts present');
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
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);

  let brand, creator, third, deal;
  const stamp = 's' + Date.now().toString(36);
  const studio = async s => (await rpc(s, 'my_concept_studio', { target_brief: deal.brief_id, target_creator: deal.creator_id }));
  const mine = v => v.label === 'E2E ' + stamp;
  async function openDeal(s, side) {
    await s.p.evaluate(() => { location.hash = '#/feed'; });
    await s.p.waitForTimeout(200);
    await s.p.evaluate(h => { location.hash = h; }, `#/deal-room/live/${deal.brief_id}/${deal.creator_id}`);
    await s.p.waitForSelector(`[data-st-ready="${side}"]`, { timeout: 30000 });
  }
  async function waitOk(s, re) { await s.p.waitForFunction(r => new RegExp(r).test((document.querySelector('[data-st-ok]') || {}).textContent || ''), re, { timeout: 20000 }); }
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const deals = (await rpc(brand, 'my_deals')).data || [];
    deal = deals.filter(d => d.creator_id === creator.me).sort((a, b) => String(b.last_activity).localeCompare(String(a.last_activity)))[0];
    ok(!!deal, 'brand has a real deal with the test creator');
    // a previous failed run may have left a version waiting: clear it so sharing is allowed
    for (const v of ((await studio(brand)).data || { versions: [] }).versions.filter(v => v.status === 'review')) {
      await rpc(brand, 'decide_concept', { target_version: v.id, approve: true, decision_feedback: 'Cleared by the e2e run' });
    }

    // creator: draft -> labelled version through the page
    await openDeal(creator, 'creator');
    await creator.p.fill('#st-hook-0', 'Hook A ' + stamp);
    await creator.p.fill('#st-hook-1', 'Hook B: three things nobody tells you');
    await creator.p.click('[data-st="hook-add"]');
    ok(await creator.p.locator('#st-hook-2').count() === 1, 'creator: Add a variation adds a hook box');
    await creator.p.fill('#st-hook-2', 'Hook C ' + stamp);
    const cnt = await creator.p.locator('#st-hook-0 + .dr-counter').innerText();
    ok(/characters, about \d+ seconds spoken/.test(cnt), 'creator: hook counter', cnt);
    await creator.p.fill('#st-beats', 'Open on the problem\nShow the product\nResult');
    await creator.p.fill('#st-shots', 'Close-up of texture\nWide shot');
    await creator.p.fill('#st-cta', 'Shop now ' + stamp);
    await creator.p.fill('[data-st-form="draft"] [name="label"]', 'E2E ' + stamp);
    await creator.p.click('[data-st-submit="version"]');
    await waitOk(creator, 'Saved as a new version');
    let s = (await studio(creator)).data;
    const v = s.versions.find(mine);
    ok(v && v.status === 'private' && v.body.hooks.length === 3 && v.body.beats.length === 3, 'creator: version saved on the server, private', JSON.stringify(v && v.body));
    ok(s.draft && s.draft.body.cta === 'Shop now ' + stamp, 'creator: draft saved on the server');
    ok(await creator.p.locator(`[data-st-version="${v.version}"][data-st-status="private"]`).count() === 1, 'creator: version listed as private');
    if (OUT) await creator.p.locator('[data-studio-live]').screenshot({ path: path.join(OUT, 'creator-studio-1280.png') });

    // privacy: brand and third
    let b = (await studio(brand)).data;
    ok(b.side === 'business' && !b.versions.some(mine) && b.draft === null && b.library === null, 'brand: private version, draft and library not visible');
    const t = await studio(third);
    ok(/Deal not found/.test(t.error || ''), 'third: cannot open the Studio of a deal it is not part of', t.error);
    const raw = await third.p.evaluate(async () => { const r = await window.CH_AUTH.client.from('concept_versions').select('id'); return r.error ? r.error.message : 'ROWS ' + r.data.length; });
    ok(/permission denied/i.test(raw), 'third: concept tables not readable directly', raw);

    // library
    await creator.p.click('[data-st="hook-save"][data-i="1"]');
    await creator.p.waitForFunction(() => /saved to your library|already in your library/.test(document.body.innerText), null, { timeout: 15000 });
    s = (await studio(creator)).data;
    const libHook = s.library.find(x => x.kind === 'hook' && /three things nobody tells you/i.test(x.body.text));
    ok(!!libHook, 'creator: hook saved to the private library');

    // share -> brand sees it, gets notified, comments
    await creator.p.click(`[data-st-version="${v.version}"] [data-st="share"]`);
    await waitOk(creator, 'Shared');
    const n = ((await rpc(brand, 'my_notifications', { page_size: 30 })).data || []).find(x => x.kind === 'concept.shared' && x.brief_id === deal.brief_id);
    ok(!!n, 'brand: notified that a concept was shared');
    await openDeal(brand, 'business');
    const art = brand.p.locator(`[data-st-version="${v.version}"][data-st-status="review"]`);
    ok(await art.count() === 1 && (await art.innerText()).includes('Hook A ' + stamp), 'brand: shared version visible with its hooks');
    await art.locator('[name="field"]').selectOption('hooks');
    await art.locator('[name="body"]').fill('Hook A is strong ' + stamp);
    await art.locator('[data-st-form="comment"] button').click();
    await waitOk(brand, 'Comment added');
    ok((await studio(creator)).data.versions.find(mine).comments.some(c => c.body === 'Hook A is strong ' + stamp), 'creator: sees the brand comment');

    // outside link (comment-only), anonymous visitor
    await openDeal(creator, 'creator');
    const lf = creator.p.locator(`[data-st-form="link"][data-version="${v.id}"]`);
    await lf.locator('[name="mode"]').selectOption('comment');
    await lf.locator('[name="days"]').fill('2');
    await lf.locator('button').click();
    await creator.p.waitForSelector('[data-st-url]', { timeout: 20000 });
    const url = await creator.p.inputValue('[data-st-url]');
    ok(/\/concept\.html#t=[0-9a-f]{64}$/.test(url), 'creator: one-time link shown', url.replace(/[0-9a-f]{64}/, '<token>'));
    const anonCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await anonCtx.route('**/fonts.g*/**', r => r.abort());
    const ap = await anonCtx.newPage();
    ap.on('pageerror', e => errs.push('anon pageerror: ' + e.message));
    await ap.goto(url.replace(/^https?:\/\/[^/]+(\/ugc-platform-prototype)?/, BASE));
    await ap.waitForSelector('[data-concept-mode="comment"]', { timeout: 20000 });
    ok((await ap.innerText('#concept')).includes('Hook A ' + stamp), 'outside: concept readable without an account');
    await ap.fill('#cc-name', 'Agency Client');
    await ap.selectOption('#cc-field', 'cta');
    await ap.fill('#cc-body', 'Love the CTA ' + stamp);
    await ap.click('#concept-comment button[type="submit"]');
    await ap.waitForFunction(st => document.body.innerText.includes('Love the CTA ' + st), stamp, { timeout: 15000 });
    ok(true, 'outside: comment added through the link');
    const wide = await ap.evaluate(() => document.documentElement.scrollWidth);
    ok(wide <= 392, 'outside: no horizontal scroll at 390 px', wide);
    if (OUT) await ap.screenshot({ path: path.join(OUT, 'concept-link-390.png'), fullPage: true });
    ok((await studio(creator)).data.versions.find(mine).comments.some(c => c.author === 'Agency Client (via link)'), 'creator: sees the outside comment, labelled');
    // revoke through the page
    await openDeal(creator, 'creator');
    await creator.p.locator(`[data-st-version="${v.version}"] [data-st-link="active"] [data-st="revoke"]`).first().click();
    await waitOk(creator, 'Link revoked');
    await ap.reload();
    await ap.waitForSelector('[data-concept-error]', { timeout: 20000 });
    ok(/revoked/i.test(await ap.innerText('[data-concept-error]')), 'outside: revoked link refused by the server');
    await anonCtx.close();

    // brand requests changes through the page; once the agreed rounds are used up the server must refuse
    const st0 = (await studio(brand)).data;
    const capped = st0.rounds_used >= st0.round_cap;
    await openDeal(brand, 'business');
    const dec = brand.p.locator(`[data-st-form="decide"][data-version="${v.id}"]`);
    await dec.locator('[name="feedback"]').fill('Lead with the texture close-up, then the hook.');
    await dec.locator('[data-st-submit="changes"]').click();
    let target;
    if (capped) {
      await brand.p.waitForFunction(() => /review rounds/.test((document.querySelector('[data-st-err]') || {}).textContent || ''), null, { timeout: 20000 });
      ok((await studio(creator)).data.versions.find(mine).status === 'review', 'server: change round refused once ' + st0.round_cap + ' rounds are used (cap enforced)');
      await brand.p.locator(`[data-st-form="decide"][data-version="${v.id}"] [data-st-submit="approve"]`).click();
      await waitOk(brand, 'Concept approved');
      ok((await studio(creator)).data.versions.find(mine).status === 'approved', 'server: version approved after the cap');
      target = v.version;
    } else {
      await waitOk(brand, 'Changes requested');
      ok((await studio(creator)).data.versions.find(mine).status === 'changes', 'server: version marked changes requested');
      const cn = ((await rpc(creator, 'my_notifications', { page_size: 30 })).data || []).find(x => x.kind === 'concept.changes' && x.brief_id === deal.brief_id);
      ok(!!cn, 'creator: notified of the requested changes');
      if (OUT) await brand.p.locator('[data-studio-live]').screenshot({ path: path.join(OUT, 'brand-studio-1280.png') });
      // revision -> approve (via RPC for the creator, page for the brand)
      await rpc(creator, 'save_concept_draft', { target_brief: deal.brief_id, draft: Object.assign({}, v.body, { cta: 'Try it today ' + stamp }) });
      const n2 = (await rpc(creator, 'save_concept_version', { target_brief: deal.brief_id, version_label: 'E2E ' + stamp + ' r2' })).data;
      const v2 = (await studio(creator)).data.versions.find(x => x.version === n2);
      const sh = await rpc(creator, 'share_concept_version', { target_version: v2.id });
      ok(!sh.error, 'creator: revision shared', sh.error);
      await openDeal(brand, 'business');
      await brand.p.locator(`[data-st-form="decide"][data-version="${v2.id}"] [data-st-submit="approve"]`).click();
      await waitOk(brand, 'Concept approved');
      ok((await studio(creator)).data.versions.find(x => x.id === v2.id).status === 'approved', 'server: revision approved');
      target = n2;
    }
    await openDeal(creator, 'creator');
    ok(/Approved by/.test(await creator.p.locator(`[data-st-version="${target}"]`).innerText()), 'creator: page shows the approval');
    await creator.p.setViewportSize({ width: 390, height: 844 });
    await creator.p.waitForTimeout(300);
    const w2 = await creator.p.evaluate(() => document.documentElement.scrollWidth);
    ok(w2 <= 392, 'creator: deal page with Studio has no horizontal scroll at 390 px', w2);
    if (OUT) await creator.p.locator('[data-studio-live]').screenshot({ path: path.join(OUT, 'creator-studio-390.png') });
    // cleanup the library hook this run added
    if (libHook) await rpc(creator, 'delete_library_item', { target_item: libHook.id });
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
