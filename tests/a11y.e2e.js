/* Accessibility audit (HC-17.10 / 17.11 / 17.07 / 17.12) with axe-core (WCAG 2.0/2.1/2.2 A + AA rules)
 * across the main pages and routes.
 *   signed-out  static pages and the browser-only demo (?demo=1, no backend)
 *   signed-in   (only when LIVE_CREDS is set) creator and brand on the real project
 * Also checks: every focusable control shows a visible focus indicator, a skip link reaches #view,
 * and reduced motion turns off transitions and animations.
 * node tests/a11y.e2e.js [out-dir]     (BASE_URL, LIVE_CREDS optional; AXE_PATH to override axe-core) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const AXE = fs.readFileSync(process.env.AXE_PATH || require.resolve('axe-core/axe.min.js'), 'utf8');
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const STATIC = ['about.html', 'help.html', 'privacy.html', 'status.html', 'auth.html', 'concept.html', 'dashboard.html', 'admin.html', 'kit.html'];
const DEMO = ['feed', 'brief', 'creators', 'notifications', 'deal-room', 'deal-room/deals', 'deal-room/briefs', 'deal-room/agreements', 'deal-room/invoice',
  'plans', 'settings', 'profile', 'join', 'campaigns', 'messaging', 'network', 'in/jules', 'company', 'workhub'];
const LIVE = ['feed', 'deal-room/live', 'deal-room', 'profile', 'notifications', 'settings', 'campaigns', 'creators', 'messaging', 'plans'];
const report = [];

async function audit(p, label) {
  await p.waitForTimeout(700);
  await p.addScriptTag({ content: AXE });
  const r = await p.evaluate(async tags => {
    const res = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
    return res.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length,
      nodes: v.nodes.slice(0, 6).map(x => ({ t: x.target.join(' '), s: (x.failureSummary || '').split('\n').slice(1, 2).join(' ').slice(0, 180), h: x.html.slice(0, 160) })) }));
  }, TAGS);
  report.push({ label, violations: r });
  ok(r.length === 0, 'axe ' + label, r.map(v => v.id + '×' + v.n + ' [' + v.nodes.map(n => n.t).slice(0, 3).join(' | ') + ']').join('; '));
}
async function focusCheck(p, label) {
  // Tab through up to 60 stops; each focused element must change outline/box-shadow vs. unfocused.
  const bad = await p.evaluate(async () => {
    const els = [...document.querySelectorAll('a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden'; }).slice(0, 80);
    const out = [];
    for (const e of els) {
      e.focus({ preventScroll: true });
      if (document.activeElement !== e) continue;
      const cs = getComputedStyle(e);
      const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1) || (cs.boxShadow && cs.boxShadow !== 'none');
      if (!visible) out.push((e.tagName + (e.id ? '#' + e.id : '') + '.' + String(e.className).split(' ')[0] + ' "' + (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 30) + '"'));
      e.blur();
    }
    return out;
  });
  ok(bad.length === 0, 'focus visible ' + label, bad.slice(0, 8).join(' | ') + (bad.length > 8 ? ' …+' + (bad.length - 8) : ''));
}
// keyboard-driven focus (focus-visible) needs real keyboard events: press Tab once first
async function kb(p) { await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab'); }

function creds() {
  if (!process.env.LIVE_CREDS) return null;
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || '')), admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator') };
}

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  try {
    // ---- signed out: static pages + demo ----
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.route('**/fonts.g*/**', r => r.abort());
    await ctx.route('https://*.supabase.co/**', r => r.abort());
    await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('demo: ' + e.message));
    for (const f of STATIC) { await p.goto(BASE + '/' + f); await audit(p, 'signed-out ' + f); }
    await p.goto(BASE + '/index.html?demo=1#/feed');
    for (const r of DEMO) {
      await p.evaluate(h => { location.hash = h; }, '#/' + r);
      await audit(p, 'demo #/' + r);
    }
    // keyboard
    await p.evaluate(() => { location.hash = '#/feed'; }); await p.waitForTimeout(400);
    await kb(p);
    await focusCheck(p, 'demo #/feed');
    await p.evaluate(() => { location.hash = '#/deal-room'; }); await p.waitForTimeout(600);
    await focusCheck(p, 'demo #/deal-room');
    const sp = await ctx.newPage();
    await sp.goto(BASE + '/index.html?demo=1#/feed'); await sp.waitForTimeout(500);
    await sp.keyboard.press('Tab');
    const skip = await sp.evaluate(() => { const a = document.activeElement; return { text: (a.innerText || '').trim(), href: a.getAttribute('href') }; });
    ok(/skip/i.test(skip.text), 'first Tab stop is a skip link', JSON.stringify(skip));
    await sp.keyboard.press('Enter'); await sp.waitForTimeout(200);
    const after = await sp.evaluate(() => { const a = document.activeElement; return a && (a.id || a.tagName) + ' in view:' + !!(a.closest && a.closest('#view, main')) + ' hash:' + location.hash; });
    await sp.close();
    ok(/in view:true hash:#\/feed$/.test(after), 'skip link moves focus to the main content and keeps the route', after);
    await p.goto(BASE + '/auth.html'); await kb(p); await focusCheck(p, 'auth.html');
    // phone width
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(BASE + '/index.html?demo=1#/feed'); await p.waitForTimeout(300);
    for (const r of ['feed', 'deal-room', 'profile', 'messaging']) { await p.evaluate(h => { location.hash = h; }, '#/' + r); await audit(p, 'demo 390px #/' + r); }
    await p.setViewportSize({ width: 1280, height: 900 });
    // reduced motion
    const rm = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await rm.route('**/fonts.g*/**', r => r.abort());
    await rm.route('https://*.supabase.co/**', r => r.abort());
    await rm.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const q = await rm.newPage();
    await q.goto(BASE + '/index.html?demo=1#/feed'); await q.waitForTimeout(500);
    const moving = await q.evaluate(() => [...document.querySelectorAll('*')].filter(e => {
      const cs = getComputedStyle(e);
      const t = cs.transitionDuration.split(',').some(d => parseFloat(d) > 0.01), a = cs.animationName !== 'none' && cs.animationDuration.split(',').some(d => parseFloat(d) > 0.01);
      return t || a;
    }).slice(0, 8).map(e => e.tagName + '.' + String(e.className).split(' ')[0]));
    ok(moving.length === 0, 'reduced motion: no transitions or animations', moving.join(' | '));
    await rm.close();
    await ctx.close();

    // ---- signed in (real project) ----
    const C = creds();
    if (C) for (const who of ['creator', 'brand']) {
      const sc = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await sc.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
      await sc.route('**/fonts.g*/**', r => r.abort());
      const s = await sc.newPage();
      s.on('pageerror', e => errs.push(who + ': ' + e.message));
      await s.goto(BASE + '/auth.html');
      await s.fill('#loginEmail', C[who].email); await s.fill('#loginPassword', C[who].password); await s.click('#loginSubmit');
      await s.waitForURL(/index\.html/, { timeout: 30000 });
      await s.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user, null, { timeout: 20000 });
      for (const r of LIVE) {
        await s.evaluate(h => { location.hash = h; }, '#/' + r);
        if (r === 'deal-room/live') await s.waitForSelector('[data-an-ready], [data-live-unavailable]', { timeout: 30000 }).catch(() => {});
        await s.waitForTimeout(800);
        await audit(s, who + ' #/' + r);
      }
      const deal = await s.evaluate(() => { const a = document.querySelector('a[href^="#/deal-room/live/"]'); return a && a.getAttribute('href'); });
      if (deal) { await s.evaluate(h => { location.hash = h; }, deal); await s.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 }).catch(() => {}); await audit(s, who + ' one deal'); await kb(s); await focusCheck(s, who + ' one deal'); }
      await sc.close();
    }
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    if (OUT) fs.writeFileSync(path.join(OUT, 'axe-report.json'), JSON.stringify(report, null, 1));
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
