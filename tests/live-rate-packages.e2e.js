/* Packages on the rate card (research idea E2) end to end against the REAL Supabase project (needs migration
 * 20261203137000_rate_packages). The creator test account sets a two-price rate card, adds a package on its profile
 * page (3 videos, 10% off, 90 days paid usage); the server prices it; the brand reads it and gets an offer draft.
 * Cleanup: the original rate card and packages are restored.
 * LIVE_CREDS=... node tests/live-rate-packages.e2e.js [shots-dir]   (BASE_URL optional) */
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

  const tag = 'PK' + Date.now().toString(36);
  let creator, brand, origCard = null, origPacks = null;
  try {
    creator = await session('creator');
    brand = await session('brand');
    origCard = (await rpc(creator, 'my_rate_card')).data;
    origPacks = (await rpc(creator, 'my_rate_packages')).data;
    ok(Array.isArray(origPacks), 'creator: my_rate_packages answers', JSON.stringify(origPacks).slice(0, 160));
    ok(/Only creator/.test((await rpc(brand, 'my_rate_packages')).error || ''), 'brand: has no packages');
    const card = await rpc(creator, 'save_rate_card', { items: [{ deliverable: 'ugc_video', price_minor: 20000, currency: 'USD', unit: 'per_item' },
      { deliverable: 'usage_window', price_minor: 15000, currency: 'USD', unit: 'per_window' }] });
    ok(!card.error, 'creator: rate card with a video and a usage window price', card.error);

    await creator.p.evaluate(() => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(() => { location.hash = '#/profile'; });
    await creator.p.waitForSelector('[data-pk-host] [data-pk-form]', { timeout: 30000 });
    while (await creator.p.locator('[data-pk-remove]').count()) await creator.p.locator('[data-pk-remove]').first().click();
    await creator.p.click('[data-pk-add]');
    const row = creator.p.locator('[data-pk-row="0"]');
    await row.locator('[name="name"]').fill(tag);
    await row.locator('[data-pk-line] [name="quantity"]').first().fill('3');
    await row.locator('[name="discount"]').fill('10');
    await row.locator('[name="usage"]').fill('90');
    await creator.p.click('[data-pk-saveb]');
    await creator.p.waitForSelector('[data-pk-status]:has-text("Saved")', { timeout: 30000 }).catch(() => {});
    const mine = (await rpc(creator, 'my_rate_packages')).data || [];
    const pk = mine.find(p => p.name === tag);
    // 3 x 200 = 600, minus 10% = 540, plus 150 usage = 690
    ok(pk && pk.quote && pk.quote.priced && pk.quote.total_minor === 69000, 'profile page saves the package; the server prices it', JSON.stringify(mine).slice(0, 300));
    const cid = (await rpc(creator, 'my_creator_profile')).data.id;
    const seen = await rpc(brand, 'creator_rate_packages', { target: cid });
    ok(seen.error ? /Profile not found/.test(seen.error) : seen.data.some(p => p.name === tag), 'brand reads the packages when it may open the profile', JSON.stringify(seen).slice(0, 200));
    if (pk) {
      const d = await rpc(brand, 'package_offer_draft', { target_package: pk.id });
      ok(d.error ? /not found/i.test(d.error) : d.data.amount_minor === 69000 && d.data.usage === 'organic_and_paid' && d.data.paid_usage_days === 90, 'brand: offer draft from the package', JSON.stringify(d).slice(0, 200));
    }
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'packages.png'), fullPage: true });
  } catch (e) { ok(false, 'run', e.stack); }
  finally {
    try { if (creator && origCard) await rpc(creator, 'save_rate_card', { items: origCard.items }); } catch (e) {}
    try { if (creator && origPacks) await rpc(creator, 'save_rate_packages', { packages: origPacks.map(p => ({ name: p.name, lines: p.lines, discount_pct: p.discount_pct, usage_days: p.usage_days, revisions: p.revisions, note: p.note })) }); } catch (e) {}
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
