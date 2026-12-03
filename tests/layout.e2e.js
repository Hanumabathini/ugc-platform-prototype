/* Shell layout: no right rail on any route (HC-06.01, HC-17.06).
   Two columns (left nav + page) above 1024px, one below; the page reaches the
   right edge, never overflows, and clears the bottom tab bar on tablets/phones.
   Light and dark, 1920/1440/1280/1024/768/390. Local only, fictional data.
   Serve the repo: python3 -m http.server 8765
   Run: node tests/layout.e2e.js   (SHOTS=dir saves screenshots) */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = process.env.BASE_URL || 'http://localhost:8765';
const OUT = process.env.SHOTS || '';
if (OUT) require('fs').mkdirSync(OUT, { recursive: true });
const ROUTES = ['#/feed','#/campaigns','#/creators','#/network','#/notifications','#/plans','#/settings','#/profile','#/deal-room','#/deal-room/live','#/deal-room/briefs','#/deal-room/deals','#/deal-room/calendar','#/deal-room/payments'];
let pass=0, fail=0; const ck=(c,n)=>{ if(c) pass++; else { fail++; console.log('FAIL',n);} };
(async()=>{
  const b = await chromium.launch();
  for (const scheme of ['light','dark']) for (const w of [1920,1440,1280,1024,768,390]) {
    const ctx = await b.newContext({ viewport:{width:w,height:900}, colorScheme:scheme, reducedMotion:'reduce' });
    await signedIn(ctx,{role:'business',name:'Glow Lab',company:'Glow Lab'});
    const p = await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    for (const r of ROUTES) {
      await p.goto(BASE+'/index.html'+r,{waitUntil:'domcontentloaded'}); await p.waitForTimeout(400);
      const m = await p.evaluate(()=>{ const app=document.querySelector('.app').getBoundingClientRect(), main=document.querySelector('.main').getBoundingClientRect();
        const cols=getComputedStyle(document.querySelector('.app')).gridTemplateColumns.split(' ').length;
        const tab=document.querySelector('.tabbar'); const tabVisible = tab && getComputedStyle(tab).display!=='none';
        const padB = parseFloat(getComputedStyle(document.querySelector('.main')).paddingBottom);
        return { rail: !!document.querySelector('#rail, aside.rail'), cols, gap: Math.round(app.right-main.right), mainW: Math.round(main.width), overflow: document.documentElement.scrollWidth - innerWidth, tabVisible, padB,
          leftNav: [...document.querySelectorAll('.sidebar .nav a, .tabbar a')].map(a=>a.textContent.trim()).join('|') }; });
      const t=`${scheme} ${w} ${r}`;
      ck(!m.rail, t+' no rail element');
      ck(m.cols === (w<=1024?1:2), t+' grid columns '+m.cols);
      ck(m.gap <= 1, t+' main reaches the right edge (gap '+m.gap+')');
      ck(m.overflow <= 0, t+' no horizontal overflow '+m.overflow);
      if (m.tabVisible) ck(m.padB >= 80, t+' main clears tab bar ('+m.padB+')');
      if (w>1024) ck(/Notifications/.test(m.leftNav) && /Deal Room/i.test(m.leftNav), t+' left nav keeps Notifications + Deal Room');
      if (OUT && [1440,768,390].includes(w)) await p.screenshot({ path: `${OUT}/${r.replace(/[#\/]+/g,'_').replace(/^_/,'')}-${scheme}-${w}.png` });
    }
    ck(!errs.length, `${scheme} ${w} no page errors ${errs.join('|')}`);
    await ctx.close();
  }
  await b.close(); console.log(`RESULT pass=${pass} fail=${fail}`); process.exit(fail?1:0);
})();
