/* Rate card and public media kit (platform upgrade 2) end to end against the REAL Supabase project.
 * The creator test account saves a rate card on its profile page, publishes a media kit with a unique link and opens it
 * signed out (kit.html, anonymous media_kit); the page shows public fields and no email; rates appear only after "Show my
 * rate card" is ticked. The brand reads the rates (creator_rate_card). A brand brief whose budget per deliverable meets the
 * lowest price shows "Fits your rate" on the creator desk.
 * Cleanup: the original rate card is restored, the kit is unpublished, the brief is closed.
 * LIVE_CREDS=... node tests/live-rate-card.e2e.js [shots-dir]   (BASE_URL optional) */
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

  const tag = 'RK' + Date.now().toString(36);
  const slug = ('rk-' + Date.now().toString(36)).toLowerCase();
  let creator, brand, original = null, brief = null;
  try {
    creator = await session('creator');
    brand = await session('brand');
    original = (await rpc(creator, 'my_rate_card')).data;
    ok(original && Array.isArray(original.items), 'creator: my_rate_card answers', JSON.stringify(original).slice(0, 160));
    ok(/Only creator/.test((await rpc(brand, 'my_rate_card')).error || ''), 'brand: has no rate card');

    await creator.p.evaluate(() => { location.hash = '#/profile'; });
    await creator.p.waitForSelector('[data-rate-card] [data-rk-form]', { timeout: 30000 });
    while (await creator.p.locator('[data-rk-remove]').count()) await creator.p.locator('[data-rk-remove]').first().click();
    await creator.p.click('[data-rk-add]');
    await creator.p.fill('[data-rk-row="0"] [name="price"]', '123');
    await creator.p.fill('[data-rk-row="0"] [name="note"]', tag);
    await creator.p.click('[data-rk-save]');
    await creator.p.waitForSelector('[data-rk-status]:has-text("Saved")', { timeout: 30000 }).catch(() => {});
    const saved = (await rpc(creator, 'my_rate_card')).data;
    ok(saved.items.length === 1 && saved.items[0].price_minor === 12300 && saved.items[0].note === tag, 'profile page saves the rate card', JSON.stringify(saved.items));
    const br = await rpc(brand, 'creator_rate_card', { target: (await rpc(creator, 'my_creator_profile')).data.id });
    ok(!br.error ? br.data.length === 1 && br.data[0].price_minor === 12300 : /Profile not found/.test(br.error), 'brand reads the rates when it may open the profile', JSON.stringify(br));

    await creator.p.fill('[data-kit-form] [name="slug"]', slug);
    await creator.p.check('[data-kit-form] [name="public"]');
    await creator.p.click('[data-kit-save]');
    await creator.p.waitForSelector('[data-kit-link]', { timeout: 30000 }).catch(() => {});
    ok((await rpc(creator, 'my_rate_card')).data.kit.public === true, 'media kit published');
    const anon = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await anon.route('**/fonts.g*/**', r => r.abort());
    const ap = await anon.newPage();
    await ap.goto(BASE + '/kit.html?c=' + slug);
    await ap.waitForSelector('#kit[data-kit-state="ready"], #kit[data-kit-state="missing"], #kit[data-kit-state="error"]', { timeout: 30000 });
    const text = await ap.locator('#kit').innerText();
    ok((await ap.getAttribute('#kit', 'data-kit-state')) === 'ready' && text.includes(C.creator.name.split(' ')[0]), 'signed out: the kit opens', text.slice(0, 120));
    ok(!text.includes(C.creator.email) && await ap.locator('[data-kit-rates]').count() === 0, 'no email; no rates until shown');
    ok(!(await ap.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px: no sideways scroll');
    if (OUT) await ap.screenshot({ path: path.join(OUT, 'kit.png'), fullPage: true });
    await creator.p.check('[data-kit-form] [name="rates"]');
    await creator.p.click('[data-kit-save]');
    await creator.p.waitForTimeout(1500);
    await ap.reload(); await ap.waitForSelector('#kit[data-kit-state="ready"]', { timeout: 30000 }).catch(() => {});
    ok(/\$123/.test(await ap.locator('[data-kit-rates]').innerText().catch(() => '')), 'rates show once ticked');
    await anon.close();

    const orgs = (await rpc(brand, 'my_workspaces')).data || [];
    const org = (orgs.find(o => o.is_active) || orgs[0] || {}).org_id;
    const day = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
    const cb = await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' fits', description: 'Rate card check', platforms: 'TikTok', budget_minor: 25000, currency: 'USD', deadline: day, usage: 'organic', deliverable_count: 2 } });
    brief = cb.data;
    ok(brief && !cb.error, 'brand: brief created', cb.error);
    ok(!(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' })).error, 'brand: brief opened');
    await desk(creator);
    const li = creator.p.locator('[data-live-open] li', { hasText: tag + ' fits' });
    await creator.p.waitForSelector('[data-rate-fits]', { timeout: 15000 }).catch(() => {});
    ok(await li.locator('[data-rate-fits]').count() === 1, 'creator desk: "Fits your rate" on a $125-per-deliverable brief against a $123 price');
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'fits.png') });
  } catch (e) { ok(false, 'run', e.stack); }
  finally {
    try { if (brief && brand) await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'closed' }); } catch (e) {}
    try {
      if (creator && original) {
        await rpc(creator, 'save_rate_card', { items: original.items });
        const k = original.kit;
        await rpc(creator, 'set_media_kit', k ? { make_public: k.public, show_rates: k.show_rates, kit_slug: k.slug } : { make_public: false, show_rates: false, kit_slug: slug });
      }
    } catch (e) {}
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
