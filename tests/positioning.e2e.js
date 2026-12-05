/* Positioning copy (competitor-study item 1).
   - Home (#/feed), Plans (#/plans), About (how it works), Help, the sign-in landing and the
     dashboard lead with "0% commission. You pay the creator directly.": the line sits before
     the page heading, is visible, uses the payments icon, and fits a phone.
   - No competitor is named anywhere in the site's pages, scripts or styles.
   Run: python3 -m http.server 8765 & node tests/positioning.e2e.js [shots-dir] */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const OUT = process.argv[2] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const LINE = '0% commission. You pay the creator directly.';
const TARGETS = [['/auth.html?view=signup', 'signup'], ['/index.html#/feed', 'home'], ['/index.html#/plans', 'plans'], ['/about.html', 'about'], ['/help.html', 'help'], ['/auth.html', 'landing'], ['/dashboard.html', 'dashboard']];
const COMPETITORS = /\b(billo|insense|collabstr|upwork|fiverr|trend\.io|joinbrands|backstage|aspire(iq)?|grin\.co|creator\.co|tagger|minisocial|statusphere|influee|brandbassador|hashtag paid|#paid|ugc\.io|vidovo)\b/i;

(async () => {
  const b = await chromium.launch();
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const ictx = await b.newContext({ viewport: vp });
    await ictx.route('**/fonts.g*/**', r => r.abort());
    await signedIn(ictx, { role: 'creator', name: 'Jules Rivera' });
    const sp = await ctx.newPage(); sp.on('pageerror', e => errs.push(e.message));
    const ip = await ictx.newPage(); ip.on('pageerror', e => errs.push(e.message));
    for (const [url, name] of TARGETS) {
      const p = /^\/index\.html/.test(url) ? ip : sp;
      await p.goto(ROOT + url); await p.waitForTimeout(700);
      const r = await p.evaluate(() => {
        const el = [...document.querySelectorAll('[data-positioning]')].find(x => x.getBoundingClientRect().height > 0);
        if (!el) return null;
        const box = el.closest('.view-head, .page-hero, header, section, main') || document.body; const h1 = [...box.querySelectorAll('h1')].find(x => x.getBoundingClientRect().height > 0);
        const ico = el.querySelector('.ch-pos-ico'); const cs = ico && getComputedStyle(ico);
        return { text: el.textContent.replace(/\s+/g, ' ').trim(), before: !h1 || !!(el.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING) ,
          ico: cs ? (cs.maskImage || cs.webkitMaskImage || '') : '', w: el.getBoundingClientRect().right, over: document.documentElement.scrollWidth - window.innerWidth };
      });
      const tag = name + ' ' + vp.width;
      ok(r && r.text === LINE, tag + ': leads with the positioning line', r && r.text);
      ok(r && r.before, tag + ': line comes before the page heading');
      ok(r && /payments\.svg/.test(r.ico), tag + ': payments icon', r && r.ico);
      ok(r && r.over <= 1 && r.w <= vp.width + 1, tag + ': fits the width', r && JSON.stringify({ over: r.over, w: r.w }));
      if (OUT) await p.screenshot({ path: path.join(OUT, 'positioning-' + name + '-' + vp.width + '.png') });
    }
    await ctx.close(); await ictx.close();
  }
  // no competitor named in any shipped page, script or style
  const root = path.join(__dirname, '..');
  const files = [];
  for (const d of ['.', 'js', 'css', 'command-center', 'ops', 'docs']) {
    const dir = path.join(root, d); if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (/\.(html|js|css|md)$/.test(f) && !/^design-skills\.md$/.test(f)) files.push(path.join(dir, f));
  }
  const hits = files.filter(f => COMPETITORS.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(root, f));
  ok(hits.length === 0, 'no competitor named in pages, scripts or styles (' + files.length + ' files)', hits.join(', '));
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
