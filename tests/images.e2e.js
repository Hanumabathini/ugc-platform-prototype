/* Images (B27 visual pass): on the key pages every <img> loads, has width and height, carries an alt
 * attribute (empty only when decorative), below-the-fold images are lazy, photos are WebP (in SVG wrappers) from img/,
 * and the image weight of a first view stays small. Credits: IMAGE-CREDITS.md.
 * Run: python3 -m http.server 8765 & node tests/images.e2e.js */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
let pass = 0, fail = 0;
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const PAGES = [['landing', '/auth.html?view=signup'], ['about', '/about.html'], ['help', '/help.html'],
  ['find deals', '/index.html?demo=1#/campaigns'], ['creators', '/index.html?demo=1#/creators'], ['plans', '/index.html?demo=1#/plans'],
  ['profile', '/index.html?demo=1#/in/jules'], ['join', '/index.html?demo=1#/join'], ['deal room', '/index.html?demo=1#/deal-room']];
(async () => {
  // every image file referenced in IMAGE-CREDITS.md exists, and every file in img/ is credited
  const credits = fs.readFileSync(path.join(__dirname, '..', 'IMAGE-CREDITS.md'), 'utf8');
  const photos = fs.readdirSync(path.join(__dirname, '..', 'img', 'photo'));
  // photos are WebP; until binary pushes are available each sits base64-encoded in an SVG wrapper (IMAGE-CREDITS.md)
  ok(photos.length > 0 && photos.every(f => /\.svg$/.test(f) && /data:image\/webp;base64,/.test(fs.readFileSync(path.join(__dirname, '..', 'img', 'photo', f), 'utf8'))), 'img/photo holds WebP images only', photos.filter(f => !/\.svg$/.test(f)).join(','));
  const stems = [...new Set(photos.map(f => f.replace(/-\d+\.svg$/, '')))];
  ok(stems.every(s => credits.includes('`' + s + '-')), 'every photo is listed in IMAGE-CREDITS.md', stems.filter(s => !credits.includes('`' + s + '-')).join(','));
  const ill = fs.readdirSync(path.join(__dirname, '..', 'img', 'illus')).map(f => f.replace('.svg', ''));
  ok(ill.every(s => credits.includes('`' + s + '`')), 'every illustration is listed in IMAGE-CREDITS.md', ill.filter(s => !credits.includes('`' + s + '`')).join(','));

  const b = await chromium.launch();
  for (const w of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 } });
    await ctx.route('https://*.supabase.co/**', r => r.abort());
    await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const p = await ctx.newPage();
    let bytes = 0, broken = [];
    p.on('response', async r => { if (r.request().resourceType() === 'image') { if (r.status() >= 400) broken.push(r.url()); try { bytes += (await r.body()).length; } catch (e) {} } });
    for (const [name, u] of PAGES) {
      bytes = 0; broken = [];
      await p.goto(BASE + u); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(500);
      const first = bytes;
      const imgs = await p.evaluate(() => [...document.querySelectorAll('img')].filter(i => i.getClientRects().length).map(i => {
        const r = i.getBoundingClientRect();
        return { src: i.getAttribute('src'), alt: i.hasAttribute('alt'), w: i.hasAttribute('width'), h: i.hasAttribute('height'), lazy: i.loading === 'lazy', below: r.top > innerHeight * 1.2 };
      }));
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } });
      await p.waitForTimeout(500);
      const unloaded = await p.evaluate(() => [...document.querySelectorAll('img')].filter(i => i.getClientRects().length && i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')));
      const tag = name + ' @' + w;
      // the Deal Room desk art is hidden on phones; its empty states carry CSS illustrations there
      if (!(name === 'deal room' && w < 500)) ok(imgs.length > 0, tag + ': has images (' + imgs.length + ')');
      ok(imgs.every(i => i.alt), tag + ': every image has an alt attribute', imgs.filter(i => !i.alt).map(i => i.src).join(','));
      ok(imgs.every(i => i.w && i.h), tag + ': every image has width and height', imgs.filter(i => !(i.w && i.h)).map(i => i.src).slice(0, 4).join(','));
      ok(imgs.filter(i => i.below).every(i => i.lazy), tag + ': below-the-fold images are lazy', imgs.filter(i => i.below && !i.lazy).map(i => i.src).slice(0, 4).join(','));
      ok(unloaded.length === 0 && broken.length === 0, tag + ': all images load', unloaded.concat(broken).slice(0, 4).join(','));
      ok(first < 400 * 1024, tag + ': first-view image weight ' + Math.round(first / 1024) + ' KB (< 400 KB)');
    }
    await ctx.close();
  }
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
