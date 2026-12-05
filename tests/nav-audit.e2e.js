/* HC-17.03 audit creator and business navigation. Local only, fictional demo data, no backend.
 * Serve the repo: python3 -m http.server 8765      Run: node tests/nav-audit.e2e.js
 * For both roles at 390, 768 and 1280 px:
 *  - every visible navigation has a unique name, and at most one current item;
 *  - the current item matches the route (sidebar on desktop, bottom bar on phones and tablets, Deal Room menu);
 *  - creators never see "Post a Brief" and businesses never see "Find Deals";
 *  - the staff-only Admin link follows html.ch-staff (hidden for everyone else);
 *  - every destination of the sidebar can be reached on a phone within two taps and lands on its route;
 *  - the Deal Room menu reaches every section and marks it current;
 *  - the back button restores the previous page and its current item;
 *  - nav links work from the keyboard, bottom-bar targets are at least 44px tall, no page-wide sideways scroll;
 *  - a deep link marks the right item, and an unknown route still renders with the navigation in place. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:8765');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'This audit must only run locally');
const START = new URL('/index.html?demo=1#/feed', base).href;
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) pass++; else { fail++; console.log('FAIL ' + name + (info ? ' :: ' + info : '')); } };
const SIDEBAR_ROUTES = { feed: 'Home', creators: 'Find Creators', notifications: 'Notifications', plans: 'Plans', settings: 'Settings', 'deal-room': 'Deal Room', 'deal-room/team': 'Deal Room', 'deal-room/briefs': 'Deal Room' };
const TAB_ROUTES = { feed: 'Home', 'deal-room': 'Deal Room', 'deal-room/payments': 'Deal Room', network: 'Network', messaging: 'Messages', profile: 'Profile' };

const navState = () => {
  const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  return [...document.querySelectorAll('nav')].filter(vis).map(n => ({
    name: n.getAttribute('aria-label') || '',
    current: [...n.querySelectorAll('a')].filter(a => vis(a) && a.getAttribute('aria-current') === 'page').map(a => a.innerText.replace(/\s+/g, ' ').trim().replace(/ \d+$/, '')),
    links: [...n.querySelectorAll('a')].filter(vis).map(a => ({ text: a.innerText.replace(/\s+/g, ' ').trim().replace(/ \d+$/, ''), href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height) })),
  }));
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const w of [390, 768, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'application/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const desktop = w > 1024;
    const boot = async () => { await page.goto('about:blank'); await page.goto(START); await page.waitForFunction(() => typeof window.CH_setRole === 'function'); };
    const go = async (role, route) => {
      await page.evaluate(({ role, route }) => { window.CH_setRole(role, true); const h = '#/' + route; if (location.hash === h) window.CH_route(true); else location.hash = h; }, { role, route });
      await page.waitForTimeout(250);
    };
    await boot();
    for (const role of ['creator', 'brand']) {
      const W = w + ' ' + role;
      // current item matches the route, names are unique, one current per nav
      for (const [route, label] of Object.entries(desktop ? SIDEBAR_ROUTES : TAB_ROUTES)) {
        await go(role, route);
        const navs = await page.evaluate(navState);
        const names = navs.map(n => n.name);
        ok(navs.every(n => n.name), 'every visible nav is named', W + ' ' + route + ' ' + JSON.stringify(names));
        ok(new Set(names).size === names.length, 'nav names are unique', W + ' ' + route + ' ' + JSON.stringify(names));
        ok(navs.every(n => n.current.length <= 1), 'at most one current item per nav', W + ' ' + route + ' ' + JSON.stringify(navs.map(n => n.current)));
        const main = navs.find(n => n.name === (desktop ? 'Sections' : 'Primary'));
        ok(main && main.current.length === 1 && main.current[0] === label, 'current item is "' + label + '"', W + ' ' + route + ' got ' + JSON.stringify(main && main.current));
      }
      // role-specific labels
      await go(role, 'feed');
      const texts = await page.evaluate(() => [...document.querySelectorAll('nav a, header.topbar a, .mobile-menu-nav a')].filter(a => a.getClientRects().length).map(a => a.innerText.replace(/\s+/g, ' ').trim()));
      if (role === 'creator') ok(!texts.includes('Post a Brief') && !texts.includes('Post a Deal'), 'creator sees no "Post a Brief"', W + ' ' + JSON.stringify(texts));
      else ok(!texts.includes('Find Deals'), 'business sees no "Find Deals"', W + ' ' + JSON.stringify(texts));
      // staff link
      if (desktop) {
        const vis = () => page.evaluate(() => { const a = document.querySelector('.nav a[href="admin.html"]'); return !!a && a.getClientRects().length > 0; });
        ok(await vis(), 'Admin link shows in the demo (staff class set)', W);
        await page.evaluate(() => document.documentElement.classList.remove('ch-staff'));
        ok(!(await vis()), 'Admin link is hidden without the staff class', W);
        await page.evaluate(() => document.documentElement.classList.add('ch-staff'));
      }
      // staff link for signed-in accounts: shown only when platform_role() returns a role
      if (desktop && role === 'creator') {
        for (const [answer, expected] of [[null, false], ['moderator', true], ['admin', true]]) {
          const shown = await page.evaluate(async ({ answer }) => {
            const src = await (await fetch('js/nav-staff.js')).text();
            document.documentElement.classList.remove('ch-staff');
            const keep = window.CH_AUTH;
            window.CH_AUTH = { user: { id: 'u' }, client: { rpc: name => Promise.resolve(name === 'platform_role' ? { data: answer, error: null } : { data: null, error: null }) } };
            (0, eval)(src);
            await new Promise(r => setTimeout(r, 100));
            const on = document.documentElement.classList.contains('ch-staff');
            window.CH_AUTH = keep; document.documentElement.classList.add('ch-staff');
            return on;
          }, { answer });
          ok(shown === expected, 'staff link for platform_role ' + JSON.stringify(answer) + ' is ' + (expected ? 'shown' : 'hidden'), W + ' got ' + shown);
        }
      }
      // keyboard + back button + target size
      await go(role, 'feed');
      const sel = desktop ? '.nav a[href="#/creators"]' : '.tabbar a[href="#/network"]';
      const target = desktop ? '#/creators' : '#/network';
      await page.focus(sel);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
      ok(await page.evaluate(t => location.hash === t, target), 'Enter on a nav link navigates', W + ' ' + target);
      const second = desktop ? '.nav a[href="#/settings"]' : '.tabbar a[href="#/messaging"]';
      await page.click(second); await page.waitForTimeout(250);
      await page.goBack(); await page.waitForTimeout(300);
      ok(await page.evaluate(t => location.hash === t, target), 'back returns to the previous route', W + ' ' + target);
      const nv = (await page.evaluate(navState)).find(n => n.name === (desktop ? 'Sections' : 'Primary'));
      ok(nv && nv.current.length === 1, 'back restores a current item', W + ' ' + JSON.stringify(nv && nv.current));
      if (!desktop) {
        for (const l of (await page.evaluate(navState)).find(n => n.name === 'Primary').links) ok(l.h >= 44, 'bottom bar target is at least 44px tall', W + ' ' + l.text + ' ' + l.h + 'px');
      }
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no page-wide sideways scroll', W);
      // phone: every sidebar destination within two taps
      if (!desktop) {
        const dests = role === 'brand'
          ? ['#/deal-room/briefs/new', '#/creators', '#/notifications', '#/plans', '#/settings']
          : ['#/campaigns', '#/creators', '#/notifications', '#/plans', '#/settings'];
        for (const href of dests) {
          await go(role, 'feed');
          let direct = await page.$('header.topbar a[href="' + href + '"], .tabbar a[href="' + href + '"]');
          if (direct && !(await direct.isVisible())) direct = null;
          let taps = 1;
          if (!direct) { await page.click('.tabbar a[href="#/profile"]'); await page.waitForTimeout(350); direct = await page.$('.mobile-menu-nav a[href="' + href + '"]'); taps = 2; }
          ok(!!direct && await direct.isVisible(), 'reachable on a phone: ' + href, W);
          if (direct) { await direct.click(); await page.waitForTimeout(350); ok(await page.evaluate(h => location.hash === h || location.hash.startsWith(h.replace('briefs/new', 'briefs')), href), 'lands on ' + href + ' in ' + taps + ' taps', W + ' at ' + (await page.evaluate(() => location.hash))); }
        }
      }
      // Deal Room menu (businesses): every section reachable and current
      if (role === 'brand') {
        await go(role, 'deal-room');
        const links = (await page.evaluate(navState)).find(n => n.name === 'Deal Room').links;
        ok(links.length >= 8, 'Deal Room menu lists its sections', W + ' ' + links.length);
        for (const l of links) {
          await page.evaluate(() => { location.hash = '#/deal-room'; }); await page.waitForTimeout(150);
          await page.click('nav[aria-label="Deal Room"] a[href="' + l.href + '"]'); await page.waitForTimeout(300);
          const dn = (await page.evaluate(navState)).find(n => n.name === 'Deal Room');
          ok(await page.evaluate(h => location.hash === h, l.href), 'Deal Room menu goes to ' + l.href, W);
          ok(dn && dn.current.length === 1 && dn.current[0] === l.text, 'Deal Room menu marks "' + l.text + '" current', W + ' got ' + JSON.stringify(dn && dn.current));
        }
      }
      // deep link and unknown route
      await page.goto('about:blank'); await page.goto(new URL('/index.html?demo=1#/deal-room/team', base).href);
      await page.waitForFunction(() => typeof window.CH_setRole === 'function');
      await go(role, 'deal-room/team');
      const deep = (await page.evaluate(navState)).find(n => n.name === (desktop ? 'Sections' : 'Primary'));
      ok(deep && deep.current.length === 1 && deep.current[0] === 'Deal Room', 'a deep link marks Deal Room current', W + ' ' + JSON.stringify(deep && deep.current));
      await go(role, 'no-such-page');
      const unknown = await page.evaluate(() => ({ text: document.querySelector('#view').innerText.trim().length, navs: [...document.querySelectorAll('nav')].filter(n => n.getClientRects().length).length }));
      ok(unknown.text > 20 && unknown.navs >= 1, 'an unknown route still renders with navigation', W + ' ' + JSON.stringify(unknown));
      await boot();
    }
    ok(errors.length === 0, 'no page errors at ' + w, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
