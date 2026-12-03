/* Responsive design QA: local-only, fictional demo data, no live backend.
 * Serve the repo: python3 -m http.server 8765
 * Run: node tests/responsive-design.e2e.js
 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:8765');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'This fixture must only run locally');
const output = process.env.QA_OUTPUT || 'qa-responsive';
const sizes = [[320,568],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080]];
const routes = [
  ['feed','.feed-layout'], ['campaigns','#fdRoot'], ['profile','#pfRoot'],
  ['in/jules','#pfRoot'], ['company/glowlab','#pfRoot'], ['join','#joinRoot'],
  ['deal-room','#view'], ['network','.network-layout'], ['messaging','.msg-layout'],
  ['notifications','.notif-layout'], ['creators','.creator-grid'], ['plans','#view'],
  ['settings','.settings-layout']
];
const inspect = ['.app','.main','#view','.feed-layout','.feed-main','.pf','.pf-head','.pf-feat','.ob-wiz','.fd-filters','.fd-grid','.fd-list','.hd-layout','.hd-main','.ccx','.ccx-page','.ccx-grid','.msg-layout','.network-layout','.notif-layout','.settings-layout','.plan-grid','.creator-grid','.tabbar','.topbar'];
(async () => {
  fs.mkdirSync(output,{recursive:true});
  const browser = await chromium.launch({headless:true});
  const failures = [];
  const results = [];
  try {
    for (const [width,height] of sizes) {
      const context = await browser.newContext({viewport:{width,height}, deviceScaleFactor:1, reducedMotion:'reduce'});
      try {
        // Only the test browser substitutes the existing explicit demo configuration.
        // No server requests, account access or production auth changes.
        await context.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
        await context.route('**/js/auth-config.js', r => r.fulfill({contentType:'application/javascript',body:"window.CH_AUTH_CONFIG={url:'',publishableKey:''};"}));
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const url = new URL('/index.html?demo=1#/feed',base).href;
        await page.goto(url,{waitUntil:'domcontentloaded'});
        await page.waitForFunction(() => !document.documentElement.classList.contains('ch-locked') && typeof window.CH_setRole === 'function');
        assert.equal(await page.locator('#demoBanner').count(),1,'One explicit prototype disclosure');
        assert.equal(await page.getByText('Demo access', {exact:false}).count(),1,'Demo disclosure must not be duplicated');
        assert.match(await page.locator('#demoBanner').innerText(),/Not signed in.*Fictional samples/);
        async function run(route,marker,role) {
          const name = width+'x'+height+' '+role+' '+route;
          const startErrors = errors.length;
          try {
            await page.evaluate(({route,role}) => {
              window.CH_setRole(role,true);
              const hash = '#/'+route;
              if (location.hash === hash) window.CH_route(true);
              else location.hash = hash;
            },{route,role});
            await page.waitForFunction(r => window.currentPage === r.split('/')[0],route);
            await page.locator(marker).first().waitFor({state:'visible',timeout:5000});
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const geometry = await page.evaluate(selectors => {
              const viewport = document.documentElement.clientWidth;
              const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
              const out = [];
              for (const selector of selectors) for (const e of document.querySelectorAll(selector)) {
                if (!visible(e)) continue;
                const b=e.getBoundingClientRect();
                if (b.width>viewport+2 || b.left < -2 || b.right>viewport+2) out.push({selector,left:b.left,right:b.right,width:b.width});
              }
              const link=document.getElementById('topDealLink');
              const nav=document.querySelector('.tabbar');
              return {overflow:out,documentWidth:document.documentElement.scrollWidth,viewport,
                navVisible:nav&&visible(nav),navHeight:nav&&nav.getBoundingClientRect().height,
                dealVisible:link&&visible(link),dealText:link&&link.textContent.trim(),dealHref:link&&link.getAttribute('href'),
                bodyText:document.querySelector('#view').innerText};
            },inspect);
            assert.ok(geometry.bodyText.trim().length>10,'View rendered no meaningful content');
            assert.ok(!geometry.bodyText.includes('Something went wrong loading this page'),'Router fallback rendered');
            assert.deepEqual(geometry.overflow,[],'Component overflow');
            assert.ok(geometry.documentWidth<=geometry.viewport+2,'Document overflow');
            assert.equal(geometry.dealText,role==='brand'?'Post a Brief':'Find Deals');
            assert.equal(geometry.dealHref,role==='brand'?'#/deal-room/briefs/new':'#/campaigns');
            if(width<=1024) {
              assert.ok(geometry.navVisible && geometry.navHeight>=56,'Mobile navigation missing');
              assert.ok(geometry.dealVisible,'Primary discovery link not visible');
            } else assert.ok(!geometry.dealVisible,'Mobile-only discovery link visible on desktop');
            assert.deepEqual(errors.slice(startErrors),[],'Page exceptions');
            results.push({name,status:'pass'});
            if(['feed','profile','deal-room','deal-room/briefs/new','campaigns'].includes(route)) await page.screenshot({path:path.join(output,name.replace(/[^a-z0-9-]+/gi,'-')+'.png'),animations:'disabled'});
            console.log('PASS',name);
          } catch(e) {
            failures.push(name+': '+e.message);
            results.push({name,status:'fail',message:e.message});
            await page.screenshot({path:path.join(output,'FAIL-'+name.replace(/[^a-z0-9-]+/gi,'-')+'.png')}).catch(()=>{});
            console.error('FAIL',name,e.message);
          }
        }
        for(const [route,marker] of routes) await run(route,marker,'creator');
        for(const [route,marker] of [['feed','.feed-layout'],['deal-room/briefs/new','#hdRoot'],['profile','#pfRoot'],['deal-room','#view'],['plans','#view'],['settings','.settings-layout']]) await run(route,marker,'brand');
        if(errors.length) failures.push(width+'x'+height+' page errors: '+errors.join('; '));
      } catch(e) { failures.push(width+'x'+height+' setup: '+e.message); }
      finally { await context.close(); }
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({results,failures},null,2));
  console.log(results.filter(x=>x.status==='pass').length+'/'+results.length+' route/viewport cases passed');
  if(failures.length){ console.error(failures.join('\n'));process.exitCode=1; }
})().catch(e=>{console.error(e);process.exitCode=1;});
