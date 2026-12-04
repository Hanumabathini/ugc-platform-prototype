/* Status page (HC-19.06) against the REAL project: all checks operational, light, no account data,
 * 390px without overflow; plus a simulated outage shows "Not responding".
 * node tests/status.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, n, i) => { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } };
(async () => {
  const b = await chromium.launch();
  for (const w of [1280, 390]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/status.html');
    await p.waitForSelector('[data-status-done]', { timeout: 30000 });
    ok(await p.getAttribute('body', 'data-status-done') === 'ok', w + ': all checks operational', await p.textContent('#status-summary'));
    ok(await p.locator('[data-ok="true"]').count() === 3, w + ': three checks pass');
    const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const lum = (bg.match(/\d+/g) || []).slice(0, 3).map(Number).reduce((a, c) => a + c, 0) / 3;
    ok(lum > 200, w + ': light background', bg);
    ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, w + ': no horizontal overflow');
    ok(errs.length === 0, w + ': no page errors', errs.join(' | '));
    if (OUT) await p.screenshot({ path: `${OUT}/status-${w}.png`, fullPage: true });
    await ctx.close();
  }
  const ctx = await b.newContext();
  await ctx.route('**/rest/v1/rpc/health_check', r => r.fulfill({ status: 503, body: 'down' }));
  const p = await ctx.newPage();
  await p.goto(BASE + '/status.html');
  await p.waitForSelector('[data-status-done]', { timeout: 30000 });
  ok(await p.getAttribute('body', 'data-status-done') === 'degraded' && /Not responding/.test(await p.textContent('#status-list')), 'simulated database outage is reported');
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
