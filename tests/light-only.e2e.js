/* Light only (no dark backgrounds) and honest badges.
   - Every page and the main app routes: no sizeable element (>= 4000 px², wider than 120 px)
     paints a dark background (relative luminance < 0.35). Buttons, badges, chips,
     tooltips, toasts, avatars, images, chart marks and own chat bubbles are allowed small
     dark accents and are skipped.
   - Signed-in accounts: the Messages and Notifications badges ignore the fictional
     walkthrough threads and notifications. The signed-out demo still counts them.
   Run: python3 -m http.server 8765 & node tests/light-only.e2e.js [shots-dir] */
const { chromium } = require('playwright');
const fs = require('node:fs');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const OUT = process.argv[2] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ROUTES = ['#/feed', '#/creators', '#/messaging', '#/notifications', '#/network', '#/campaigns', '#/in/jules', '#/company/fern-and-field', '#/profile', '#/settings', '#/plans', '#/deal-room', '#/deal-room/deals', '#/deal-room/payments'];
const PAGES = ['/about.html', '/help.html', '/privacy.html', '/auth.html', '/dashboard.html', '/admin.html', '/status.html', '/concept.html', '/kit.html'];

function scan() {
  const SKIP = 'button,.admin-btn,.ccx-btn,.pf-btn,.btn,a.btn,[class*="badge"],[class*="count"],[class*="pill"],[class*="chip"],[class*="avatar"],[class*="-ava"],img,svg,canvas,video,.drc-tip,.dr-toast,.msg.me,.skip-link,[class*="logo"],[class*="tip"],[class*="toast"],.fd-applied,[role="tooltip"]';
  const lum = s => { let m = (s.match(/[\d.]+/g) || []).map(Number); if (/^color\(srgb/.test(s)) m = m.map((v, i) => i < 3 ? v * 255 : v); if (m.length < 3 || (m.length > 3 && m[3] < 0.5)) return null; const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const bad = [];
  for (const el of document.querySelectorAll('body, body *')) {
    if (el.closest(SKIP)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 120 || r.width * r.height < 4000) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const L = lum(cs.backgroundColor);
    if (L !== null && L < 0.35) bad.push((el.id ? '#' + el.id : el.tagName.toLowerCase()) + '.' + String(el.className || '').split(' ').slice(0, 2).join('.') + ' ' + cs.backgroundColor);
  }
  return bad;
}

(async () => {
  const b = await chromium.launch();
  // Static pages (signed out)
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push('pages: ' + e.message));
    for (const pg of PAGES) {
      await p.goto(ROOT + pg); await p.waitForTimeout(500);
      const bad = await p.evaluate(scan);
      ok(bad.length === 0, 'signed out ' + pg + ': no dark surfaces', bad.slice(0, 4).join(' | '));
      if (OUT) await p.screenshot({ path: `${OUT}/page${pg.replace(/[/.]+/g, '-')}-1440.png`, fullPage: true });
    }
    await ctx.close();
  }
  // Signed-in business and creator (stub session; no backend needed)
  for (const role of ['business', 'creator']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await signedIn(ctx, { role, name: role === 'business' ? 'Glow Lab' : 'Jules Rivera', company: 'Glow Lab' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
    await p.goto(ROOT + '/index.html#/feed'); await p.waitForFunction(() => !document.documentElement.classList.contains('ch-locked'));
    for (const h of ROUTES) {
      if (role === 'creator' && h === '#/company/fern-and-field') continue;
      await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(400);
      const bad = await p.evaluate(scan);
      ok(bad.length === 0, role + ' ' + h + ': no dark surfaces', bad.slice(0, 4).join(' | '));
    }
    // Pages that lock for signed-out visitors are scanned signed in.
    for (const pg of ['/dashboard.html', '/admin.html']) {
      const q = await ctx.newPage(); q.on('pageerror', e => errs.push(role + pg + ': ' + e.message));
      await q.goto(ROOT + pg); await q.waitForTimeout(900);
      const info = await q.evaluate(() => ({ locked: document.documentElement.classList.contains('ch-locked'), url: location.pathname }));
      const bad = await q.evaluate(scan);
      ok(!info.locked && bad.length === 0, role + ' ' + pg + ': no dark surfaces', (info.locked ? 'locked ' : '') + info.url + ' ' + bad.slice(0, 4).join(' | '));
      if (OUT && role === 'business') await q.screenshot({ path: `${OUT}/business${pg.replace(/[/.]+/g, '-')}-1440.png`, fullPage: true });
      await q.close();
    }
    await p.evaluate(() => { location.hash = '#/feed'; }); await p.waitForTimeout(400);
    const badge = await p.evaluate(() => { const g = id => { const n = document.getElementById(id); return n ? (n.hidden ? 0 : Number(n.textContent)) : null; }; return { top: g('topMsgCount'), side: g('msgCount'), notif: g('notifCount') }; });
    ok(!badge.top && !badge.side, role + ': Messages badge ignores the fictional threads', JSON.stringify(badge));
    ok(!badge.notif, role + ': Notifications badge ignores the fictional notifications', JSON.stringify(badge));
    // A thread of the account's own (a real conversation it started) is counted.
    const own = await p.evaluate(() => { window.CH_upsertThread ? window.CH_upsertThread({ id: 'conv:test-own', name: 'Own thread', preview: 'hi', time: 'now', unread: 2, messages: [] }) : (window.THREADS || []).unshift({ id: 'conv:test-own', name: 'Own thread', unread: 2, messages: [] }); location.hash = '#/creators'; return true; });
    await p.waitForTimeout(400);
    const after = await p.evaluate(() => { const n = document.getElementById('topMsgCount'); return n && !n.hidden ? Number(n.textContent) : 0; });
    ok(own && after === 2, role + ': own unread threads are counted', after);
    if (OUT && role === 'business') await p.screenshot({ path: `${OUT}/business-feed-badges-1440.png` });
    await ctx.close();
  }
  // Signed-out demo keeps counting the walkthrough
  {
    const d = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await d.route('https://*.supabase.co/**', r => r.abort());
    await d.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const p = await d.newPage(); p.on('pageerror', e => errs.push('demo: ' + e.message));
    await p.goto(ROOT + '/index.html?demo=1#/feed'); await p.waitForTimeout(700);
    const top = await p.evaluate(() => { const n = document.getElementById('topMsgCount'); return n && !n.hidden ? Number(n.textContent) : 0; });
    ok(top === 3, 'signed-out demo: Messages badge counts the walkthrough threads', top);
    for (const h of ['#/feed', '#/deal-room', '#/in/jules']) { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(400); const bad = await p.evaluate(scan); ok(bad.length === 0, 'demo ' + h + ': no dark surfaces', bad.slice(0, 4).join(' | ')); }
    await d.close();
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
