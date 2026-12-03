/* Two-context browser contract fixture for the connected workroom.
 * The HTTP service is intentionally fictional. Actual database access is
 * covered separately by the private repository's PostgreSQL/RLS tests.
 */
"use strict";
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const http=require("node:http"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const ids={creator:"11111111-1111-4111-8111-111111111111",business:"22222222-2222-4222-8222-222222222222",outsider:"33333333-3333-4333-8333-333333333333",agreement:"44444444-4444-4444-8444-444444444444",milestone:"55555555-5555-4555-8555-555555555555",event:"66666666-6666-4666-8666-666666666666"};
let ms=[],events=[],read=new Set();
const server=http.createServer(async(req,res)=>{
 if(req.url!=="/api"){res.setHeader("Content-Type","text/html");return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="workroom"></main></body></html>');}
 const parts=[];for await(const x of req)parts.push(x);const {name,args,seat}=JSON.parse(Buffer.concat(parts).toString());
 const own=seat==="creator"||seat==="business";
 const a={agreement_id:ids.agreement,title:"Fixture workroom",party:seat,can_write:true,due_date:"2099-01-01"};
 let data=null,error=null;
 if(name==="workroom_list_agreements")data=own&&(!args.target_agreement||args.target_agreement===ids.agreement)?[a]:[];
 else if(name==="workroom_notifications")data=own?events.filter(e=>e.actor_party!==seat).map(e=>({event_id:e.id,agreement_id:e.agreement_id,milestone_title:ms[0].title,action:e.action,occurred_at:e.occurred_at,is_read:read.has(seat)})):[];
 else if(name==="workroom_mark_event_read"&&own){read.add(seat);}
 else if(name==="workroom_milestones"||name==="workroom_milestone_events")data=own&&args.agreement_id===ids.agreement?(name==="workroom_milestones"?ms:events):[];
 else if(name==="workroom_add_milestone"&&own&&args.target_agreement===ids.agreement){
   ms=[{id:ids.milestone,agreement_id:ids.agreement,title:args.task_title,owner_party:args.task_owner,due_date:args.task_due,details:"",prerequisite_id:null,state:"open",delay_reason:""}];
   events=[{id:ids.event,agreement_id:ids.agreement,milestone_id:ids.milestone,actor_party:seat,action:"created",occurred_at:new Date().toISOString()}];
   data=ids.milestone;
 }else error={message:"denied"};
 res.setHeader("Content-Type","application/json");res.end(JSON.stringify({data,error}));
});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const url="http://127.0.0.1:"+server.address().port;
  browser=await chromium.launch();
  const open=async seat=>{
   const context=await browser.newContext({viewport:{width:390,height:844}});
   const p=await context.newPage();await p.goto(url);
   await p.evaluate(({seat,uid})=>{
    const call=(name,args={})=>fetch("/api",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,args,seat})}).then(r=>r.json());
    const auth={getUser:async()=>({data:{user:{id:uid}},error:null}),onAuthStateChange(fn){window.fixtureSignOut=()=>fn("SIGNED_OUT",null);return {data:{subscription:{unsubscribe(){}}}};}};
    window.CH_AUTH_CONFIG={workroomEnabled:true};
    window.CH_AUTH={configured:true,client:{auth,rpc:call,from(name){let args={};const q={select(){return q;},eq(k,v){args[k]=v;return q;},order(){return q;},limit(){return call(name,args);}};return q;},channel(){return {on(){return this;},subscribe(cb){cb("CHANNEL_ERROR");return this;}};},removeChannel(){}}};
   },{seat,uid:ids[seat]});
   await p.addStyleTag({path:path.join(root,"command-center","cc.css")});
   for(const f of ["cc-store.js","cc-ui.js","cc-connected.js"])await p.addScriptTag({path:path.join(root,"command-center",f)});
   await p.evaluate(({seat,id})=>{window.fixtureMount=(role,sub)=>window.CCConnected.mount(document.querySelector("#workroom"),role,role==="creator"?"my-deals":"manage-deals",sub);window.fixtureMount(seat==="business"?"business":"creator",id);},{seat,id:ids.agreement});
   return p;
  };
  const c=await open("creator"),b=await open("business"),o=await open("outsider");
  await c.getByText("Shared production timeline").waitFor();
  await b.getByText("Shared production timeline").waitFor();
  await o.getByText("Agreement not found or not authorized.").waitFor();
  assert.equal(await o.getByRole("heading",{name:"Shared production timeline"}).count(),0);
  const form=c.locator('[data-cc-remote-form="add"]');
  await form.locator('[name="title"]').fill("Shoot opening hook");
  await form.locator('[name="due"]').fill("2098-12-20");
  await form.getByRole("button",{name:"Add milestone"}).click();
  await c.getByText("Shoot opening hook",{exact:true}).first().waitFor();
  // Second independent browser context polls the authoritative fixture service.
  await b.getByText("Shoot opening hook",{exact:true}).first().waitFor({timeout:30000});
  assert.equal(await b.getByRole("button",{name:"Start",exact:true}).count(),0);
  await b.getByRole("button",{name:"Mark read"}).click();
  await b.getByText("Read",{exact:true}).waitFor();
  await b.evaluate(id=>window.fixtureMount("creator",id),ids.agreement);
  await b.getByText("Shoot opening hook",{exact:true}).first().waitFor();
  assert.equal(await b.getByRole("button",{name:"Start",exact:true}).count(),0,"layout switch cannot grant fixture server role");
  await b.evaluate(()=>window.fixtureSignOut());
  assert.equal(await b.locator("[data-connected-root]").count(),0);
  console.log("PASS: independent browser contexts, connected polling, notification reads, no fallback, role and sign-out fixture checks");
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
