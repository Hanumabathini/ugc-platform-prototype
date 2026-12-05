/* HC-17.13 verify every button, link and route. Local only, fictional demo data, no backend.
 * Serve the repo: python3 -m http.server 8765      Run: node tests/links-audit.e2e.js [report.json]
 * A. Every static page: each link goes somewhere real (file exists, #target exists, no "#" or
 *    javascript: links, new-tab links are noopener).
 * B. Every app route, both roles: each in-app link lands on a route that renders (no page error, content shown).
 * C. Every visible, enabled button on every route, both roles: clicking it does something visible
 *    (page change, dialog, focus move, download, or a DOM change). A button with no reaction is a dead button.
 * Buttons that are known to react only through the clipboard or network are listed in QUIET below. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:8765');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'This audit must only run locally');
const REPORT = process.argv[2] || '';
const PAGES = ['index.html', 'about.html', 'help.html', 'privacy.html', 'status.html', 'auth.html', 'concept.html', 'dashboard.html', 'admin.html', 'kit.html'];
const ROUTES = ['feed', 'campaigns', 'profile', 'in/jules', 'company/glowlab', 'join', 'network', 'messaging', 'notifications', 'creators', 'plans', 'settings',
  'brief', 'deal-room', 'deal-room/live', 'deal-room/deals', 'deal-room/briefs', 'deal-room/briefs/new', 'deal-room/team', 'deal-room/payments',
  'deal-room/notifications', 'deal-room/job-posts', 'deal-room/calendar', 'deal-room/applicants', 'deal-room/shortlist', 'deal-room/library', 'deal-room/history'];
const QUIET = ['deal-room/shortlist|Print']; // "route|button text" pairs that legitimately show nothing (the print dialog does not exist in headless Chromium)
let pass = 0, fail = 0;
const out = { links: [], buttons: [], routes: [] };
const ok = (c, name, info) => { if (c) pass++; else { fail++; console.log('FAIL ' + name + (info ? ' :: ' + info : '')); } };
const START = new URL('/index.html?demo=1#/feed', base).href;

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
  await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'application/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const exists = async u => { const r = await ctx.request.get(u).catch(() => null); return !!r && r.ok(); };

  // A. static pages
  for (const f of PAGES) {
    const url = new URL('/' + f, base).href;
    await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(400);
    const here = new URL(page.url()).pathname;
    const links = await page.evaluate(() => [...document.querySelectorAll('a')].map(a => ({ href: a.getAttribute('href'), abs: a.href, target: a.target, rel: a.rel, text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 40) })));
    for (const l of links) {
      const where = f + ' "' + l.text + '" ' + l.href;
      if (l.href === null) continue;
      if (l.href === '' || l.href === '#' || /^javascript:/i.test(l.href)) { ok(false, 'dead link', where); out.links.push(where); continue; }
      if (l.target === '_blank') ok(/noopener/.test(l.rel), 'new-tab link without noopener', where);
      if (/^(mailto:|tel:)/.test(l.href)) continue;
      const u = new URL(l.abs);
      if (u.origin !== base.origin) continue;
      if (u.hash.startsWith('#/')) ok(await exists(u.origin + u.pathname), 'link page missing', where);
      else if (u.hash.length > 1 && u.pathname === here) ok(await page.evaluate(h => { const id = decodeURIComponent(h.slice(1)); return !!document.getElementById(id) || !!document.getElementsByName(id).length; }, u.hash), 'anchor target missing', where);
      else ok(await exists(u.origin + u.pathname + u.search), 'link target missing', where);
    }
    out.links.push(f + ': ' + links.length + ' links');
  }

  // A2. every inline onclick="name(...)" in the app calls a function that exists
  {
    const names = new Set();
    for (const f of [...fs.readdirSync(path.join(__dirname, '..', 'js')).filter(x => x.endsWith('.js')).map(x => 'js/' + x), 'index.html']) {
      const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
      for (const m of t.matchAll(/onclick=\\?["']([A-Za-z_$][\w$]*)\(/g)) names.add(m[1]);
    }
    await page.goto(new URL('/index.html?demo=1#/feed', base).href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.CH_setRole === 'function');
    const missing = await page.evaluate(ns => ns.filter(n => typeof window[n] !== 'function'), [...names]);
    ok(names.size > 5, 'inline handlers found', names.size);
    ok(missing.length === 0, 'inline onclick calls an undefined function', missing.join(', '));
  }

  // B. app routes, both roles
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.documentElement.classList.contains('ch-locked') && typeof window.CH_setRole === 'function');
  let popups = 0, dialogs = 0, downloads = 0;
  ctx.on('page', p => { if (p !== page) { popups++; p.close().catch(() => {}); } });
  page.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  page.on('download', () => { downloads++; });
  const boot = async () => { await page.goto('about:blank'); await page.evaluate(() => 0); await page.goto(START, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !document.documentElement.classList.contains('ch-locked') && typeof window.CH_setRole === 'function'); };
  const go = async (role, route) => {
    await page.evaluate(({ route, role }) => { window.CH_setRole(role, true); const h = '#/' + route; if (location.hash === h) window.CH_route(true); else location.hash = h; }, { route, role });
    // A redirect (for example #/brief -> #/deal-room/briefs) is a valid route: accept the new hash.
    await page.waitForFunction(r => window.currentPage === r.split('/')[0] || (location.hash !== '#/' + r && !!window.currentPage), route, { timeout: 8000 });
    await page.waitForTimeout(250);
  };
  const seenHashes = new Set();
  for (const role of ['creator', 'brand']) {
    for (const route of ROUTES) {
      const tag = role + ' #/' + route;
      const e0 = errors.length;
      try { await go(role, route); } catch (e) { ok(false, 'route did not open', tag + ' ' + e.message.split('\n')[0]); continue; }
      const len = await page.evaluate(() => { const v = document.querySelector('#view'); return v ? v.innerText.trim().length : 0; });
      ok(len > 20, 'route renders content', tag + ' len ' + len);
      ok(errors.length === e0, 'route raises no page error', tag + ' ' + errors.slice(e0).join(' | '));
      out.routes.push(tag + ' ' + len);
      for (const h of await page.evaluate(() => [...document.querySelectorAll('a[href^="#/"]')].map(a => a.getAttribute('href')))) seenHashes.add(role + '|' + h);
    }
  }
  for (const key of seenHashes) {
    const [role, h] = key.split('|'); const route = h.slice(2).split('?')[0];
    const e0 = errors.length;
    try { await go(role, route); const len = await page.evaluate(() => document.querySelector('#view').innerText.trim().length); ok(len > 20 && errors.length === e0, 'in-app link lands on a rendered route', key + ' len ' + len + ' ' + errors.slice(e0).join('|')); }
    catch (e) { ok(false, 'in-app link did not open', key + ' ' + e.message.split('\n')[0]); }
  }

  // C. buttons
  const BTN = '#view button:visible, header button:visible, nav button:visible, [role="button"]:visible';
  let clicked = 0;
  // Clicks button i on a route and reports whether anything visibly happened.
  const press = async (i) => {
    const b = page.locator(BTN).nth(i);
    await b.evaluate(el => { window.__btn = el; });
    await page.evaluate(() => { window.__m = 0; if (window.__mo) window.__mo.disconnect(); window.__mo = new MutationObserver(r => { window.__m += r.length; }); window.__mo.observe(document, { childList: true, subtree: true, attributes: true, characterData: true }); });
    const before = await page.evaluate(() => location.href);
    const d0 = dialogs, p0 = popups, w0 = downloads, e0 = errors.length;
    await b.click({ timeout: 3000, noWaitAfter: true }).catch(() => {});
    await page.waitForTimeout(300);
    // A button always takes focus when clicked, so focus on the button itself is not a reaction.
    const after = await page.evaluate(() => ({ url: location.href, m: window.__m, moved: document.activeElement !== window.__btn && document.activeElement !== document.body })).catch(() => ({ url: 'navigated', m: 1, moved: false }));
    return { reacted: after.m > 0 || after.url !== before || after.moved || dialogs > d0 || popups > p0 || downloads > w0, error: errors.slice(e0).join(' | ') };
  };
  for (const role of ['creator', 'brand']) {
    for (const route of ROUTES) {
      await boot(); await go(role, route).catch(() => {});
      const n = await page.locator(BTN).count();
      for (let i = 0; i < Math.min(n, 80); i++) {
        const meta = await page.locator(BTN).nth(i).evaluate(el => ({ text: (el.innerText || el.getAttribute('aria-label') || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 40), disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true', submit: el.type === 'submit' && !!el.form, name: el.getAttribute('aria-label') || el.innerText || el.title || '' })).catch(() => null);
        if (!meta) { await boot(); await go(role, route).catch(() => {}); if (await page.locator(BTN).count() <= i) break; continue; }
        const tag = role + ' #/' + route + ' button[' + i + '] "' + meta.text + '"';
        ok(meta.name.trim().length > 0, 'button has no accessible name', tag);
        if (meta.disabled) continue;
        clicked++;
        let r = await press(i);
        if ((!r.reacted || r.error) && !meta.submit) { // retry on a fresh page so one broken click cannot hide the rest
          await boot(); await go(role, route).catch(() => {});
          if (await page.locator(BTN).count() > i) r = await press(i);
        }
        if (r.error) { ok(false, 'button raises a page error', tag + ' :: ' + r.error); out.buttons.push(tag + ' ERROR ' + r.error); }
        else if (!r.reacted && !meta.submit && !QUIET.includes(route + '|' + meta.text)) { ok(false, 'dead button (no reaction)', tag); out.buttons.push(tag); }
        else pass++;
        // back to the route's clean render (a full reload when the click left the app page)
        if (!/index\.html/.test(page.url())) await boot();
        await go(role, route).catch(() => {});
        if (await page.locator(BTN).count() < n - 3) break;
      }
    }
  }
  console.log('buttons clicked: ' + clicked + ', routes: ' + out.routes.length + ', in-app link targets: ' + seenHashes.size);
  if (REPORT) fs.writeFileSync(REPORT, JSON.stringify(out, null, 1));
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
