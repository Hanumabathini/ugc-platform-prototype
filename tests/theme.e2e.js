/* Sitewide theme: light only. With the device in light or dark mode, every page
   stays on Cloud White with dark text (meghana, 2026-12-03: no dark backgrounds). Local only, fictional data.
   Serve the repo: python3 -m http.server 8765
   Run: node tests/theme.e2e.js
   SHOTS=dir saves a 1440 screenshot per route and scheme. */
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const signedIn = require('./helpers/signed-in.js');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0, fail = 0;
function check(ok, name) {
  if (ok) pass++;
  else { fail++; console.log('FAIL', name); }
}

const ROUTES = [
  ['feed', '#/feed', '.feed-layout, .view-head, #composerText'],
  ['campaigns', '#/campaigns', '#fdRoot, .fd-card, .view-head'],
  ['creators', '#/creators', '#view h1, .view-head'],
  ['notifications', '#/notifications', '#view h1, .view-head'],
  ['deal-room', '#/deal-room', '.dr-title, .ccx.dr'],
  ['deal-room/live', '#/deal-room/live', '.ccx.dr, [data-live-root], .dr-title'],
  ['deal-room/briefs', '#/deal-room/briefs', '.ccx.dr, #hdRoot, .dr-title'],
  ['deal-room/deals', '#/deal-room/deals', '.ccx.dr, .dr-title'],
  ['deal-room/settings', '#/deal-room/settings', '.ccx.dr, .dr-title'],
  ['plans', '#/plans', '#view h1, .view-head, .plan-grid'],
  ['settings', '#/settings', '#view h1, .settings-layout, .view-head'],
  ['profile', '#/profile', '#pfRoot, .pf'],
];

const measure = () => {
  const parse = c => {
    if (!c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)') return null;
    const m = String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    // color-mix() resolves to color(srgb r g b [/ a]) with 0-1 channels.
    const s = String(c).match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/);
    if (!s || (s[4] !== undefined && Number(s[4]) === 0)) return null;
    return [s[1], s[2], s[3]].map(v => Math.round(Number(v) * 255));
  };
  const lum = rgb => {
    if (!rgb) return null;
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const contrast = (a, b) => {
    const L1 = lum(a), L2 = lum(b);
    if (L1 == null || L2 == null) return null;
    const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
    return (hi + 0.05) / (lo + 0.05);
  };
  const hex = rgb => rgb ? '#' + rgb.map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase() : '';
  const tone = rgb => {
    const L = lum(rgb);
    if (L == null) return 'n/a';
    if (L >= 0.7) return 'light';
    if (L <= 0.25) return 'dark';
    return 'mid';
  };
  const effectiveBg = el => {
    let n = el;
    while (n && n !== document.documentElement) {
      const bg = parse(getComputedStyle(n).backgroundColor);
      if (bg) return bg;
      n = n.parentElement;
    }
    return parse(getComputedStyle(document.body).backgroundColor);
  };
  const q = s => document.querySelector(s);
  const body = document.body;
  const bodyBg = parse(getComputedStyle(body).backgroundColor);
  const bodyFg = parse(getComputedStyle(body).color);
  const sidebar = q('.sidebar, .admin-sidebar');
  const panel = q('#view .ccx.dr, #view .ccx, #hdRoot, #fdRoot, #pfRoot, #view');
  const hd = q('#hdRoot');
  const heading = q('#view h1, .dr-title h1, .view-head h1, .au-hero h1, h1');
  const samples = [];
  const add = (el, label) => {
    if (!el) return;
    const fg = parse(getComputedStyle(el).color);
    const bg = effectiveBg(el);
    const r = contrast(fg, bg);
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return;
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) return;
    samples.push({ label, fg: hex(fg), bg: hex(bg), ratio: r, bgTone: tone(bg), fgTone: tone(fg) });
  };
  add(body, 'body');
  add(heading, 'heading');
  // First VISIBLE paragraph: a hidden one (the global banner is hidden for signed-in accounts) would drop the check.
  const p = [...document.querySelectorAll('#view p, .dr-title p, .lede, .au-hero p, main p')].find(e => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width && r.height; });
  // Pages without a visible <p> (the profile) sample their first visible block of running text.
  const vis = e => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width && r.height; };
  add(p || [...document.querySelectorAll('#view *')].find(e => !e.children.length && e.textContent.trim().length > 20 && vis(e)), 'body-copy');
  return {
    href: location.href,
    heading: ((heading && heading.textContent) || '').trim().slice(0, 80),
    mediaDark: matchMedia('(prefers-color-scheme: dark)').matches,
    rootScheme: getComputedStyle(document.documentElement).colorScheme,
    bodyBg: hex(bodyBg),
    bodyTone: tone(bodyBg),
    bodyFg: hex(bodyFg),
    bodyContrast: contrast(bodyFg, bodyBg),
    sidebarBg: sidebar ? hex(parse(getComputedStyle(sidebar).backgroundColor)) : '',
    sidebarTone: sidebar ? tone(parse(getComputedStyle(sidebar).backgroundColor)) : 'n/a',
    panelBg: panel ? hex(parse(getComputedStyle(panel).backgroundColor) || bodyBg) : '',
    panelTone: panel ? tone(parse(getComputedStyle(panel).backgroundColor) || bodyBg) : 'n/a',
    hdBg: hd ? hex(parse(getComputedStyle(hd).backgroundColor) || bodyBg) : '',
    hdTone: hd ? tone(parse(getComputedStyle(hd).backgroundColor) || bodyBg) : 'n/a',
    samples
  };
};

(async () => {
  const browser = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: scheme,
      reducedMotion: 'reduce'
    });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    // Light only: even with the device in dark mode, every page stays on Cloud White.
    const expectTone = 'light';

    // auth.html in a signed-out context so a stub session cannot bounce us into the app.
    const authCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: scheme,
      reducedMotion: 'reduce'
    });
    const authPage = await authCtx.newPage();
    const authErrors = [];
    authPage.on('pageerror', e => authErrors.push(e.message));
    await authPage.goto(BASE + '/auth.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await authPage.waitForSelector('#loginEmail', { timeout: 15000 });
    const auth = await authPage.evaluate(measure);
    if (SHOTS) await authPage.screenshot({ path: path.join(SHOTS, `auth-${scheme}-1440.png`), fullPage: false });
    const tag = `${scheme} auth.html`;
    check(auth.mediaDark === (scheme === 'dark'), `${tag}: prefers-color-scheme matches (${auth.mediaDark})`);
    check(auth.bodyTone === expectTone, `${tag}: body is ${expectTone} (${auth.bodyBg}, ${auth.bodyTone})`);
    check(auth.bodyContrast >= 4.5, `${tag}: body contrast ${auth.bodyContrast && auth.bodyContrast.toFixed(2)}`);
    check(/auth\.html/.test(auth.href) && !auth.href.includes('#/'), `${tag}: stayed on auth.html (${auth.href})`);
    check(!authErrors.length, `${tag}: no page errors ${authErrors.join(' | ')}`);
    await authCtx.close();

    await signedIn(ctx, { role: 'business', name: 'Glow Lab', company: 'Glow Lab' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));

    for (const [name, hash, wait] of ROUTES) {
      await page.goto(BASE + '/index.html' + hash, { waitUntil: 'domcontentloaded', timeout: 30000 });
      try { await page.waitForSelector(wait, { timeout: 10000 }); } catch (e) {}
      await page.waitForTimeout(250);
      const r = await page.evaluate(measure);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name.replace(/\//g, '-')}-${scheme}-1440.png`), fullPage: false });
      const t = `${scheme} ${name}`;
      check(r.mediaDark === (scheme === 'dark'), `${t}: prefers-color-scheme matches`);
      check(r.bodyTone === expectTone, `${t}: body is ${expectTone} (${r.bodyBg})`);
      if (r.sidebarTone !== 'n/a') {
        check(r.sidebarTone === expectTone, `${t}: sidebar is ${expectTone} (${r.sidebarBg})`);
      }
      if (r.panelTone !== 'n/a' && r.panelBg) {
        check(r.panelTone === 'light' || r.panelTone === 'n/a', `${t}: panel is light (${r.panelBg})`);
      }
      if (name === 'deal-room/briefs' && r.hdTone !== 'n/a') {
        check(r.hdTone === 'light', `${t}: hiring desk is light (${r.hdBg})`);
      }
      check(r.bodyContrast >= 4.5, `${t}: body contrast ${(r.bodyContrast || 0).toFixed(2)}`);
      for (const s of r.samples) {
        const min = s.label === 'heading' ? 3 : 4.5;
        check(s.ratio != null && s.ratio >= min, `${t}: ${s.label} contrast ${(s.ratio || 0).toFixed(2)} (${s.fg} on ${s.bg})`);
      }
      check(!errors.length, `${t}: no page errors ${errors.join(' | ')}`);
      errors.length = 0;
    }

    await page.goto(BASE + '/admin.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(800);
    const admin = await page.evaluate(measure);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `admin-${scheme}-1440.png`), fullPage: false });
    const at = `${scheme} admin.html`;
    check(admin.bodyTone === expectTone, `${at}: body is ${expectTone} (${admin.bodyBg})`);
    check(admin.bodyContrast >= 4.5, `${at}: body contrast ${(admin.bodyContrast || 0).toFixed(2)}`);
    check(!errors.length, `${at}: no page errors ${errors.join(' | ')}`);

    await ctx.close();
  }
  await browser.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
