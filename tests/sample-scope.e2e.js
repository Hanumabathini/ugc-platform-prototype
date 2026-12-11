/* Sample scope and page titles (HC-19.12, HC-14.09, WCAG 2.4.2).
   - Signed-in accounts: no global "Prototype … fictional" banner. Routes that still show
     fictional examples carry a scoped "Sample content" note; real routes (Deal Room desk,
     settings, own profile) carry none.
   - Signed-out demo (no backend configured, ?demo=1): the global banner stays.
   - Every route sets its own document title.
   Run: python3 -m http.server 8765 & node tests/sample-scope.e2e.js [shots-dir] */
const { chromium } = require('playwright');
const fs = require('node:fs');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const OUT = process.argv[2] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const SAMPLE = ['#/messaging', '#/network', '#/in/jules', '#/company/fern-and-field', '#/campaigns'];
// #/feed is the shared database feed for signed-in accounts (HC-06): no sample posts, no note.
// #/notifications is the shared database for signed-in accounts (HC-13); #/creators too (HC-05.06).
const REAL = ['#/feed', '#/creators', '#/notifications', '#/deal-room', '#/deal-room/deals', '#/settings', '#/profile', '#/plans'];
const TITLES = { '#/feed': 'Home', '#/creators': 'Find Creators', '#/notifications': 'Notifications', '#/messaging': 'Messages', '#/deal-room': 'Deal Room', '#/settings': 'Settings', '#/plans': 'Plans', '#/campaigns': 'Find Deals' };
(async () => {
  const b = await chromium.launch();
  for (const role of ['business', 'creator']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await signedIn(ctx, { role, name: role === 'business' ? 'Glow Lab' : 'Jules Rivera', company: 'Glow Lab' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
    await p.goto(BASE + '#/feed'); await p.waitForFunction(() => !document.documentElement.classList.contains('ch-locked'));
    for (const h of SAMPLE.concat(REAL)) {
      if (role === 'creator' && h === '#/company/fern-and-field') continue;
      await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(250);
      const s = await p.evaluate(() => ({ banner: !!document.querySelector('#demoBanner:not([hidden])') && getComputedStyle(document.getElementById('demoBanner')).display !== 'none',
        notes: [...document.querySelectorAll('#view [data-sample-note]')].map(n => n.innerText), title: document.title, hash: location.hash }));
      ok(!s.banner, role + ' ' + h + ': no global prototype banner');
      if (SAMPLE.includes(h) && s.hash.split('?')[0] === h) ok(s.notes.length === 1 && /^Sample content/.test(s.notes[0]), role + ' ' + h + ': one scoped sample note', JSON.stringify(s.notes));
      if (REAL.includes(h)) ok(s.notes.length === 0, role + ' ' + h + ': no sample note on a real page', JSON.stringify(s.notes));
      if (TITLES[h] && s.hash === h) ok(s.title === TITLES[h] + ', CreatorsHire', role + ' ' + h + ': page title', s.title);
      if (OUT && (h === '#/feed' || h === '#/deal-room' || h === '#/creators')) await p.screenshot({ path: `${OUT}/${role}-${h.replace(/[#/]+/g, '-')}-1440.png` });
    }
    await ctx.close();
  }
  // Signed-out demo keeps the banner
  const d = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await d.route('https://*.supabase.co/**', r => r.abort());
  await d.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
  const p = await d.newPage(); p.on('pageerror', e => errs.push('demo: ' + e.message));
  await p.goto(BASE.replace('index.html', 'index.html?demo=1') + '#/feed'); await p.waitForTimeout(600);
  const demo = await p.evaluate(() => { const e = document.getElementById('demoBanner'); return e && !e.hidden ? e.innerText : ''; });
  ok(/Not signed in/.test(demo) && /Fictional samples/.test(demo), 'signed-out demo: global banner kept', demo);
  ok(await p.locator('[data-sample-note]').count() === 0, 'signed-out demo: no duplicate scoped notes');
  if (OUT) await p.screenshot({ path: `${OUT}/signed-out-demo-feed-1440.png` });
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
