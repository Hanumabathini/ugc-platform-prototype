/* Deal Room workspace (ported Deal Room Studio): local-only, fictional data, no backend.
 * Serve the repo: python3 -m http.server 8765
 * Run: node tests/deal-studio.e2e.js [screenshot-dir]
 * Uses a fake local account id so the per-account store saves; auth-config is
 * substituted with the explicit demo configuration in the test browser only. */
const {chromium}=require('playwright');
const path=require('path');
const BASE=new URL(process.env.BASE_URL||'http://127.0.0.1:8765');
if(!['localhost','127.0.0.1','[::1]'].includes(BASE.hostname))throw new Error('This fixture must only run locally');
const FIX=path.join(__dirname,'fixtures');
const out=process.argv[2]||'qa-deal-studio';require('fs').mkdirSync(out,{recursive:true});
let pass=0,fail=0;const ok=(c,m)=>{if(c){pass++;}else{fail++;console.log('FAIL',m);}};
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1280,height:900}});
await ctx.route('**/*',r=>new URL(r.request().url()).origin===BASE.origin?r.continue():r.abort());
await ctx.route('**/js/auth-config.js',r=>r.fulfill({contentType:'application/javascript',body:"window.CH_AUTH_CONFIG={url:'',publishableKey:''};"}));const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|net::|Failed to load resource/.test(m.text()))errs.push(m.text())});
const base=new URL('/index.html?demo=1',BASE).href;
await p.goto(base+'#/deal-room');await p.waitForTimeout(600);
const SIGN=()=>{window.CH_AUTH=window.CH_AUTH||{};window.CH_AUTH.user={id:'u-test'};CCStore.setAccount('u-test');};
await p.evaluate(SIGN);
const id=await p.evaluate(()=>{const S=CCStore;const d=S.newDeal({title:'Morning routine reel',creatorName:'Maya Chen',creatorLocal:true,businessName:'Alder & Moss',businessLocal:true});
S.state.deals.push(d);const t=CCDeals.emptyTerms();t.deliverables='One 30-second vertical video';t.feeCents=45000;t.deadline=S.addDays?S.addDays(S.today(),7):'2026-12-20';t.usageMonths=3;S.propose(d,t,'business');S.save();return d.id;});
async function go(role,tab){await p.evaluate(r=>setRole(r,true),role);await p.evaluate(([r,id,t])=>{const h=CCDeals.dealHref(r==='brand'?'business':'creator',id)+(t?'/'+t:'');if(location.hash===h)CH_route(true);else location.hash=h;},[role,id,tab||'']);await p.waitForTimeout(350);}
async function click(text){const el=p.locator('.ds button, .ds a.ccx-btn').filter({hasText:text}).first();await el.click();await p.waitForTimeout(250);}
async function submitDialog(fill){const m=p.locator('.ccx-modal');await m.waitFor();if(fill)await fill(m);await m.locator('button[type=submit]').click();await p.waitForTimeout(350);}
// creator sees proposal
await go('creator');
ok(await p.locator('.ds-turn h2').innerText()==='Your turn','creator your turn');
ok((await p.locator('.dr-steps li.current span').innerText())==='Offered','pipeline at offered');
await p.screenshot({path:out+'/1-creator-overview.png',fullPage:true});
await click('Review and accept');await submitDialog();
ok((await p.locator('.dr-steps li.current span').innerText())==='In progress','pipeline in progress after accept');
// tabs all render
for(const t of ['overview','chat','agreement','timeline','delivery','studio','payments','history','results']){await go('creator',t);ok(await p.locator('.dr-tabs a[aria-current=page]').count()===1,'tab current '+t);ok(await p.locator('.ds-panel[data-tab="'+t+'"] > *').count()>0,'panel '+t);}
// old tab names still resolve
for(const [o,n] of [['review','delivery'],['finance','payments'],['messages','chat']]){await go('creator',o);ok((await p.locator('.ds-panel').getAttribute('data-tab'))===n,'legacy tab '+o);}
await go('creator','delivery');await p.screenshot({path:out+'/2-creator-review-empty.png',fullPage:true});
await click('Submit draft 1');await submitDialog(async m=>{await m.locator('input[name=ref]').fill('https://example.com/cut-1');await m.locator('textarea[name=note]').fill('Product shows at 2s');});
ok((await p.locator('.ds-latest').innerText()).includes('Waiting for review'),'draft pending');
await go('brand','delivery');ok((await p.locator('.ds-turn h2').innerText())==='Your turn','brand your turn review');
await click('Review draft 1');await submitDialog(async m=>{await m.locator('select[name=decision]').selectOption('changes');await m.locator('textarea[name=feedback]').fill('Show product sooner');});
ok((await p.locator('.ds-latest').innerText()).includes('Show product sooner'),'feedback shown');
await go('creator','delivery');await click('Submit draft 2');await submitDialog(async m=>{await m.locator('input[name=ref]').fill('cut-2.mp4');});
await go('brand','history');ok((await p.locator('.ds-panel').innerText()).includes('opens when the business approves'),'history locked before approval');
await go('brand','delivery');await click('Review draft 2');await submitDialog();
ok((await p.locator('.dr-steps li.current span').innerText())==='Approved','pipeline at approved');
await p.screenshot({path:out+'/3-brand-review-approved.png',fullPage:true});
// work history consent
await go('brand','history');ok((await p.locator('.ds-workcard').innerText()).includes('Private'),'card private');
await click('Give permission');ok((await p.locator('#ccxStatus').innerText()).includes('stays private until'),'one-sided consent msg');
ok(!(await p.locator('.ds-workcard').innerText()).includes('Both agreed'),'still private after one consent');
await go('creator','history');await click('Give permission');ok((await p.locator('.ds-workcard').innerText()).includes('Both agreed'),'both agreed');
await click('Withdraw permission');ok((await p.locator('.ds-workcard').innerText()).includes('Private'),'withdraw back to private');
await click('Give permission');ok((await p.locator('.ds-workcard').innerText()).includes('One 30-second vertical video'),'card names the approved text');
// changing the agreed deliverables changes the card text and clears consent
await p.evaluate(id=>{const S=CCStore,d=S.state.deals.find(x=>x.id===id),t=JSON.parse(JSON.stringify(S.agreed(d).terms));t.deliverables='Two 30-second vertical videos';S.propose(d,t,'business');S.accept(d,'creator');S.save();},id);
await go('creator','overview');
await go('creator','history');const wct=await p.locator('.ds-panel').innerText();ok(wct.includes('Two 30-second')&&!wct.includes('Given '),'text change clears both permissions');
await go('creator','timeline');ok((await p.locator('.ds-panel').innerText()).includes('permissions were cleared'),'clearing logged');
await p.screenshot({path:out+'/4-creator-history.png',fullPage:true});
// results
await go('creator','results');ok(await p.locator('[data-results-import]').count()===0,'creator cannot import');
await go('brand','results');await p.setInputFiles('[data-results-import]',path.join(FIX,'results-bad.csv'));await p.waitForTimeout(300);
ok((await p.locator('#dsResultsStatus').innerText()).includes('Row 2'),'bad csv rejected: '+await p.locator('#dsResultsStatus').innerText());
await p.setInputFiles('[data-results-import]',path.join(FIX,'results-sample.csv'));await p.waitForTimeout(400);
const txt=await p.locator('.ds-panel').innerText();ok(txt.includes('24,500'),'impressions total');ok(txt.includes('$137.50'),'spend total');
ok(txt.includes('Production cost')&&txt.includes('$450')&&txt.includes('Media spend'),'production cost beside media spend');
ok(txt.includes('not verified by CreatorsHire'),'brand-reported label');ok(txt.includes('Period')&&txt.includes('Nov 26, 2026'),'period shown');
ok(txt.includes('Paid and organic')&&txt.includes('Organic'),'paid vs organic split');
await p.selectOption('[data-results-channel]','TikTok');await p.waitForTimeout(300);ok((await p.locator('.ds-panel').innerText()).includes('6,200'),'channel filter');
await p.screenshot({path:out+'/5-brand-results.png',fullPage:true});
const [dl]=await Promise.all([p.waitForEvent('download'),click('Download summary')]);ok(/results-summary/.test(dl.suggestedFilename()),'export download');
await go('creator','results');ok((await p.locator('.ds-panel').innerText()).includes('Texture test')||(await p.locator('.ds-panel').innerText()).includes('First impression'),'creator sees results');
// finance: invoice + payment
await go('creator','payments');await click('Create invoice');await submitDialog();
await go('brand','payments');await click('Report payment');await submitDialog();
await go('creator','payments');await click('Confirm receipt');await submitDialog();
ok((await p.locator('.dr-steps li.current span').innerText())==='Paid','pipeline complete');
await go('creator','timeline');const tl=await p.locator('.ds-panel').innerText();ok(tl.includes('Shared a results report')&&tl.includes('Work History saved privately'),'timeline events');
// persistence across reload
await p.reload();await p.waitForTimeout(600);await p.evaluate(SIGN);await go('brand','results');ok((await p.locator('.ds-panel').innerText()).includes('Texture test'),'results survive reload');
// unknown tab -> overview; tracker link
await go('brand','nonsense');ok((await p.locator('.dr-tabs a[aria-current=page]').innerText())==='Overview','unknown tab falls back');
// responsive shots, no page h-scroll
for(const w of [390,768,1280])for(const r of ['creator','brand'])for(const t of ['','delivery','results']){await p.setViewportSize({width:w,height:900});await go(r,t);
 const sw=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);ok(sw<=0,`no h-scroll ${w} ${r} ${t} (${sw})`);
 if(t!=='delivery')await p.screenshot({path:`${out}/w${w}-${r}-${t||'overview'}.png`,fullPage:true});}
// sample deal for a signed-out demo visitor
await p.setViewportSize({width:1280,height:900});
await p.goto(base+'#/deal-room');await p.waitForTimeout(600);await p.evaluate(()=>setRole('brand',true));await p.evaluate(()=>{location.hash='#/feed';});await p.waitForTimeout(200);await p.evaluate(()=>{location.hash='#/deal-room';});await p.waitForTimeout(400);
await p.click('[data-dr=sample-on]');await p.waitForTimeout(300);await p.click('[data-act=dr-sample-open]');await p.waitForTimeout(400);
ok((await p.locator('.dr-deal-head').innerText()).includes('Sample'),'sample labelled');
ok((await p.locator('.ds-turn h2').innerText())==='Your turn','sample brand turn');
await p.screenshot({path:out+'/6-sample-brand.png',fullPage:true});
await click('Review draft');await submitDialog();
ok((await p.locator('.dr-steps li.current span').innerText())==='Approved','sample approve works');
await p.evaluate(()=>CCDeals.openSample('business'));await p.waitForTimeout(300);
ok(await p.evaluate(()=>CCStore.state.deals.filter(d=>d.sample).length)===1,'sample not duplicated');
ok(await p.evaluate(()=>DealData.all().every(d=>!d.sample)),'sample never counted as real');
await click('Remove sample');await submitDialog();ok(await p.evaluate(()=>CCStore.state.deals.filter(d=>d.sample).length)===0,'sample removed');
ok(/#\/deal-room$/.test(await p.evaluate(()=>location.hash)),'back to the Deal Room after remove');
// signed out: a deal URL after a refresh explains why and offers a new sample
await p.click('[data-act=dr-sample-open]');await p.waitForTimeout(400);
const sh=await p.evaluate(()=>location.hash);
await p.reload();await p.waitForTimeout(700);
ok((await p.locator('#view').innerText()).includes('not saved after a refresh'),'signed-out lost deal explained');
await p.click('#view [data-dr-sample]');await p.waitForTimeout(400);ok(await p.locator('.dr-deal-head').count()===1,'new sample opens from lost-deal page');
ok(errs.length===0,'console errors: '+errs.join(' | '));
console.log(`${pass} passed, ${fail} failed`);await b.close();process.exit(fail?1:0);})();
