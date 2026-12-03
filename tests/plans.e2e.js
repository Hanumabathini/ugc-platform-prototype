/* Plans page, Pro markers and upgrade gates. Run: python3 -m http.server 8765 & node tests/plans.e2e.js */
const { chromium } = require('playwright');
const OUT=process.env.SHOTS_DIR||require('os').tmpdir()+'/';
const BASE=(process.env.BASE_URL||'http://localhost:8765')+'/index.html';
let fails=0;const check=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};
(async()=>{
 const b=await chromium.launch();
 for(const w of [1280,768,390]){
  const ctx=await b.newContext({viewport:{width:w,height:900}});await ctx.route('**/js/auth-guard.js',r=>r.fulfill({contentType:'text/javascript',body:'/* sign-in lock stubbed: this test covers plan UI behind it */'}));
  const p=await ctx.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(BASE+'#/feed');await p.waitForTimeout(300);
  await p.evaluate(()=>{localStorage.removeItem('creatorhub.plan.v1')});
  for(const r of ['creator','brand']){
   await p.evaluate(r=>setRole(r,true),r);await p.evaluate(()=>location.hash='#/pricing');await p.waitForTimeout(250);
   const t=await p.textContent('#plansRoot');
   check(t.includes(r==='creator'?'Creator Plans':'Business Plans'),w+' '+r+' plans kicker');
   check(t.includes('Proposed price'),w+' '+r+' prices labelled proposed');
   check(!/Featured badge|Priority shortlist|First application free/.test(t),w+' '+r+' no paid ranking copy');
   const sw=await p.evaluate(()=>document.documentElement.scrollWidth);check(sw<=w,w+' '+r+' no horizontal scroll ('+sw+')');
   await p.screenshot({path:OUT+`plans-${r}-${w}.png`,fullPage:true});
  }
  check(await p.locator('.propill').count()===0,w+' no PRO pills on people');
  // creator free: CC deals locked, content open
  await p.evaluate(()=>setRole('creator',true));
  await p.evaluate(()=>location.hash='#/workspace/my-deals');await p.waitForTimeout(300);
  check(await p.locator('.plx-lock').count()===1,w+' creator free: Deals tab shows Pro panel');
  check(await p.locator('.ccx-tabs .plx-mark').count()===5,w+' creator: 5 Pro markers on tabs');
  if(w!==768)await p.screenshot({path:OUT+`cc-creator-locked-${w}.png`});
  await p.evaluate(()=>location.hash='#/workspace/content');await p.waitForTimeout(300);
  check(await p.locator('.plx-lock').count()===0,w+' creator free: Content tab open');
  await p.evaluate(()=>location.hash='#/workspace/my-deals/doesnotexist');await p.waitForTimeout(300);
  check(await p.locator('.plx-lock').count()===0&&await p.locator('.plx-dealnote').count()===1,w+' creator free: deal deep link not hidden, quiet note shown');
  // apply gate
  await p.evaluate(()=>location.hash='#/campaigns');await p.waitForTimeout(300);
  await p.evaluate(()=>applyToCamp(CAMPAIGNS[0].id));await p.waitForTimeout(200);
  check(await p.locator('#plxAsk[open]').count()===1,w+' apply on Free opens upgrade dialog');
  if(w!==768)await p.screenshot({path:OUT+`apply-dialog-${w}.png`});
  await p.click('#plxAsk [data-plan-preview]');await p.waitForTimeout(200);
  check(await p.evaluate(()=>Plans.get('creator'))==='pro',w+' preview Pro sets plan');
  check((await p.textContent('#workspaceSubtitle')).includes('Pro preview'),w+' sidebar shows Pro preview');
  await p.evaluate(()=>location.hash='#/workspace/my-deals');await p.waitForTimeout(300);
  check(await p.locator('.plx-lock').count()===0,w+' creator pro: Deals open');
  // own profile media kit link only on free
  await p.evaluate(()=>location.hash='#/profile');await p.waitForTimeout(300);
  check(await p.locator('#pfRoot .plx-mark').count()===0,w+' pro: no media kit pointer');
  await p.evaluate(()=>Plans.set('creator','free'));await p.evaluate(()=>{location.hash='#/feed'});await p.waitForTimeout(100);await p.evaluate(()=>{location.hash='#/profile'});await p.waitForTimeout(300);
  check(await p.locator('#pfRoot .plx-mark').count()===1,w+' free: media kit Pro pointer on own profile');
  // business locks
  await p.evaluate(()=>setRole('brand',true));await p.evaluate(()=>location.hash='#/workspace/roster');await p.waitForTimeout(300);
  check(await p.locator('.plx-lock').count()===1,w+' business free: Roster locked');
  if(w===1280)await p.screenshot({path:OUT+`cc-business-locked-${w}.png`});
  await p.evaluate(()=>location.hash='#/workspace/campaigns');await p.waitForTimeout(300);
  check(await p.locator('.plx-lock').count()===0,w+' business: Campaigns open');
  check(errs.length===0,w+' no console errors '+JSON.stringify(errs.slice(0,3)));
  await ctx.close();
 }
 // dark mode CC lock
 const ctx=await b.newContext({viewport:{width:1280,height:900},colorScheme:'dark'});await ctx.route('**/js/auth-guard.js',r=>r.fulfill({contentType:'text/javascript',body:''}));const p=await ctx.newPage();
 await p.goto(BASE+'#/feed');await p.evaluate(()=>setRole('creator',true));await p.evaluate(()=>location.hash='#/workspace/analytics');await p.waitForTimeout(300);
 await p.screenshot({path:OUT+'cc-creator-locked-dark-1280.png'});
 await b.close();console.log('fails',fails);process.exit(fails?1:0);
})();
