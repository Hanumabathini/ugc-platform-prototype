/* Creator profile press kit: email never shown as a name, Add work opens the portfolio step,
   Paid/Spec labels, earlier partnerships and experience round-trip through the wizard,
   no horizontal scroll. Run: python3 -m http.server 8765 & node tests/creator-profile.e2e.js [width] */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in');
const W=+process.argv[2]||1280,BASE=process.env.BASE_URL||'http://localhost:8765';const D=process.env.SHOTS||'';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:W,height:900}});
await signedIn(ctx,{role:'creator',name:'hanumabathini9@gmail.com'});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
let fails=0;const ck=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};
await p.goto(BASE+'/index.html#/profile');await p.waitForTimeout(800);
const t0=await p.textContent('#pfRoot');ck(!t0.includes('@gmail.com'),'email never shown as the profile name');
ck(t0.includes('Add your name'),'own empty profile asks for a name');
if(D)await p.screenshot({path:D+'own-empty-'+W+'.png',fullPage:true});
// open wizard at portfolio via Add work
await p.click('button:has-text("Add work")');await p.waitForTimeout(300);
ck((await p.textContent('#joinRoot')).includes('Show your best work'),'Add work opens the portfolio step');
await p.evaluate(()=>{ob.step=1;renderJoin()});
await p.fill('#ob-name','Hanuma Bathini');await p.fill('#ob-headline','Skincare UGC creator, natural-light routines');await p.fill('#ob-loc','Hyderabad, India');
await p.click('button:has-text("Continue")');await p.waitForTimeout(200);
for(const n of ['skincare','beauty'])await p.click('.ob-pick button:has-text("'+n+'")');
for(const n of ['Hook writing','Voiceover','Captioning'])await p.click('.ob-pick button:has-text("'+n+'")');
await p.fill('#ob-about','I film skincare in natural light, one product at a time. Brands reuse my hooks as ads because the result is visible.');
await p.click('button:has-text("Continue")');await p.waitForTimeout(200);
await p.fill('#ob-rate','200');await p.fill('#ob-turn','4');
await p.click('button:has-text("Continue")');await p.waitForTimeout(200);
await p.fill('#ob-portfolio-0-title','30 days with one serum');await p.selectOption('#ob-portfolio-0-type','paid');await p.waitForTimeout(150);
await p.fill('#ob-portfolio-0-brand','Tidewell Skin');await p.fill('#ob-portfolio-0-format','Vertical 9:16');await p.fill('#ob-portfolio-0-result','Brand ran the hook as a paid ad');await p.fill('#ob-portfolio-0-link','https://example.com/v1');
await p.fill('#ob-portfolio-1-title','Shelf reset in 30 seconds');await p.selectOption('#ob-portfolio-1-type','spec');
await p.fill('#ob-portfolio-2-title','Night routine, voiceover');await p.selectOption('#ob-portfolio-2-type','spec');
await p.click('button:has-text("Add another piece")');ck(await p.locator('.ob-item[data-list="portfolio"]').count()===4,'add another piece adds a row');
await p.click('.ob-item[data-list="portfolio"] >> nth=3 >> button:has-text("Remove")');ck(await p.locator('.ob-item[data-list="portfolio"]').count()===3,'remove drops the row');
if(W===1280)if(D)await p.screenshot({path:D+'wiz-work-'+W+'.png',fullPage:true});
await p.click('button:has-text("Continue")');await p.waitForTimeout(200);
await p.click('button:has-text("Add a partnership")');await p.fill('#ob-partners-0-brand','Basin & Bloom');await p.fill('#ob-partners-0-what','Cleanser routine, voiceover');await p.fill('#ob-partners-0-year','2024');
await p.click('button:has-text("Add a role")');await p.fill('#ob-exp-0-role','Skincare advisor');await p.fill('#ob-exp-0-org','Clinic');await p.fill('#ob-exp-0-dates','2019 – 2022');
if(W===1280)if(D)await p.screenshot({path:D+'wiz-exp-'+W+'.png',fullPage:true});
await p.click('button:has-text("Publish profile"), button:has-text("Save changes")');await p.waitForTimeout(600);
const t1=await p.textContent('#pfRoot');
ck(t1.includes('Hanuma Bathini'),'name saved');ck(await p.locator('.pf-badge.paid').count()>=1&&await p.locator('.pf-badge.spec').count()>=2,'Paid and Spec badges render');
ck(t1.includes('Made for Tidewell Skin'),'paid piece names the brand');ck(t1.includes('Basin & Bloom'),'partnership renders');ck(t1.includes('Skincare advisor'),'experience renders');
ck(t1.includes('$200'),'rate in glance');ck((await p.textContent('.pf-glance')).includes('4 days'),'turnaround in glance');
if(D)await p.screenshot({path:D+'own-filled-'+W+'.png',fullPage:true});
await p.reload();await p.waitForTimeout(800);ck((await p.textContent('#pfRoot')).includes('Basin & Bloom'),'survives reload');
const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);ck(!ov,'no horizontal scroll');
ck(errs.length===0,'no console errors '+errs.join(' | '));await b.close();process.exit(fails?1:0)})();
