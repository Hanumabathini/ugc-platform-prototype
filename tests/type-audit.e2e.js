/* HC-17.02 typography and spacing consistency. Local only, fictional demo data, no backend.
 * Serve the repo: python3 -m http.server 8765      Run: node tests/type-audit.e2e.js [report.json]
 * For every app route (both roles) and every static page, at 390 and 1280 px wide:
 *  1. Every visible text element uses a size from the documented type scale (css/tokens.css), always a whole
 *     pixel number, never under 12px.
 *  2. Exactly one h1 per page, and heading levels never skip downwards (h1 > h3 is a skip).
 *  3. Body text keeps a line-height of at least 1.3 and heading text no more than 1.5.
 *  4. Card padding comes from the spacing scale (multiples of 4px, at most 32px).
 *  Finally the number of distinct text sizes in use is capped. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:8765');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'This audit must only run locally');
const REPORT = process.argv[2] || '';
const SCALE = [12, 13, 14, 15, 16, 17, 18, 20, 22, 23, 26, 28, 30, 34, 40, 46, 54, 72];
const MAX_SIZES = SCALE.length;
const PAGES = ['about.html', 'help.html', 'privacy.html', 'status.html', 'auth.html', 'concept.html', 'kit.html'];
const ROUTES = ['feed', 'campaigns', 'profile', 'in/jules', 'company/glowlab', 'join', 'network', 'messaging', 'notifications', 'creators', 'plans', 'settings',
  'deal-room', 'deal-room/live', 'deal-room/deals', 'deal-room/briefs', 'deal-room/briefs/new', 'deal-room/team', 'deal-room/payments',
  'deal-room/notifications', 'deal-room/job-posts', 'deal-room/calendar', 'deal-room/applicants', 'deal-room/shortlist', 'deal-room/library', 'deal-room/history'];
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) pass++; else { fail++; console.log('FAIL ' + name + (info ? ' :: ' + info : '')); } };
const seen = {};
const START = new URL('/index.html?demo=1#/feed', base).href;

// Runs in the page: returns text sizes, heading outline and card paddings for what is visible now.
const inspect = (root) => {
  const rootEl = document.querySelector(root) || document.body;
  const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden],[aria-hidden="true"],.sr-only,script,style,svg,noscript');
  const label = e => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : '');
  const sizes = {}, lh = [], pads = {}, heads = [];
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    if (!n.nodeValue.trim()) continue;
    const e = n.parentElement;
    if (!e || !vis(e)) continue;
    const cs = getComputedStyle(e);
    const px = parseFloat(cs.fontSize);
    const k = String(px);
    (sizes[k] = sizes[k] || []).length < 3 && sizes[k].push(label(e) + ' "' + n.nodeValue.trim().slice(0, 24) + '"');
    const l = cs.lineHeight === 'normal' ? 1.2 : parseFloat(cs.lineHeight) / px;
    const isHead = /^H[1-6]$/.test(e.tagName) || !!e.closest('h1,h2,h3,h4,h5,h6');
    lh.push({ w: label(e) + ' "' + n.nodeValue.trim().slice(0, 24) + '"', l: Math.round(l * 100) / 100, head: isHead, px, long: n.nodeValue.trim().length > 60 });
  }
  for (const h of rootEl.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')) if (vis(h)) heads.push({ lvl: h.getAttribute('aria-level') ? +h.getAttribute('aria-level') : +h.tagName[1] || 2, t: h.innerText.trim().slice(0, 28) });
  for (const e of rootEl.querySelectorAll('[class*="card"]')) {
    if (!vis(e)) continue;
    const cs = getComputedStyle(e);
    const p = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat);
    if (p.some(v => v % 4 !== 0 || v > 32)) pads[label(e) + ' ' + p.join('/')] = 1;
  }
  return { sizes, lh, pads: Object.keys(pads), heads };
};

const judge = (where, d, root) => {
  for (const [k, who] of Object.entries(d.sizes)) {
    const px = parseFloat(k);
    seen[k] = seen[k] || where + ' ' + who[0];
    ok(Number.isInteger(px) && SCALE.includes(px), 'text size ' + k + 'px is not on the type scale', where + ' e.g. ' + who.join(', '));
  }
  for (const x of d.lh) {
    if (x.head) ok(x.l <= 1.5, 'heading line-height ' + x.l, where + ' ' + x.w);
    else if (x.long) ok(x.l >= 1.3, 'paragraph line-height ' + x.l, where + ' ' + x.w);
  }
  for (const p of d.pads) ok(false, 'card padding off the spacing scale', where + ' ' + p);
  const h1 = d.heads.filter(h => h.lvl === 1).length;
  ok(h1 === 1, 'expected exactly one h1, found ' + h1, where + ' ' + JSON.stringify(d.heads.slice(0, 6)));
  for (let i = 1; i < d.heads.length; i++) ok(d.heads[i].lvl <= d.heads[i - 1].lvl + 1, 'heading level skips h' + d.heads[i - 1].lvl + ' > h' + d.heads[i].lvl, where + ' "' + d.heads[i].t + '"');
  ok(d.heads.length > 0, 'page has no headings', where);
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const w of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'application/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const f of PAGES) {
      await page.goto(new URL('/' + f, base).href, { waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(400);
      judge(w + ' ' + f, await page.evaluate(inspect, 'main, body'));
    }
    await page.goto('about:blank');
    await page.goto(START);
    await page.waitForFunction(() => typeof window.CH_setRole === 'function');
    for (const role of ['creator', 'brand']) for (const r of ROUTES) {
      await page.evaluate(({ role, r }) => { window.CH_setRole(role, true); const h = '#/' + r; if (location.hash === h) window.CH_route(true); else location.hash = h; }, { role, r });
      await page.waitForTimeout(350);
      judge(w + ' ' + role + ' ' + r, await page.evaluate(inspect, '#view'));
    }
    ok(errors.length === 0, 'page errors at ' + w, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
  const used = Object.keys(seen).map(Number).sort((a, b) => a - b);
  ok(used.filter(u => SCALE.includes(u)).length <= MAX_SIZES, 'too many distinct text sizes', used.join(','));
  console.log('sizes in use: ' + used.join(', '));
  if (REPORT) fs.writeFileSync(REPORT, JSON.stringify({ used, seen }, null, 1));
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
