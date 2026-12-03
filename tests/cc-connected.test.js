/* Unit contract tests for the authenticated workroom adapter. No hosted connection. */
"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const {createService,enabled}=require("../command-center/cc-connected.js");
const user="11111111-1111-4111-8111-111111111111";
const agreement="22222222-2222-4222-8222-222222222222";
const milestone="33333333-3333-4333-8333-333333333333";
function fake({authenticated=true,error=false}={}){
 const calls=[],listeners=[];
 const client={
  auth:{getUser:async()=>({data:{user:authenticated?{id:user}:null},error:null})},
  rpc:async(name,args)=>{calls.push([name,args]);return {data:name==="workroom_list_agreements"?[{agreement_id:agreement,party:"creator",can_write:true}]:[],error:error?{message:"backend denied"}:null};},
  from(table){const q={select(x){calls.push(["select",table,x]);return q;},eq(k,v){calls.push(["eq",k,v]);return q;},order(k,o){calls.push(["order",k,o]);return q;},limit(v){calls.push(["limit",v]);return Promise.resolve({data:[],error:error?{}:null});}};return q;},
  channel(name){calls.push(["channel",name]);return {on(event,filter,cb){calls.push(["listen",event,filter]);listeners.push(cb);return this;},subscribe(cb){cb("SUBSCRIBED");return this;}};},
  removeChannel(ch){calls.push(["removeChannel",!!ch]);}
 };
 return {client,calls,listeners};
}
test("feature flag is opt-in and never enabled by truthy strings",()=>{
 delete global.CH_AUTH_CONFIG;assert.equal(enabled(),false);
 global.CH_AUTH_CONFIG={workroomEnabled:"true"};assert.equal(enabled(),false);
 global.CH_AUTH_CONFIG={workroomEnabled:true};assert.equal(enabled(),true);
 delete global.CH_AUTH_CONFIG;
});
test("no workroom data or RPC calls without verified session",async()=>{
 const f=fake({authenticated:false}),s=createService(f.client);
 await assert.rejects(s.list(),/Sign in required/);
 await assert.rejects(s.authenticate(),/Sign in required/);
 await assert.rejects(s.notifications(),/Sign in required/);
 assert.equal(f.calls.length,0);
});
test("agreement IDs and action values are checked, server derives actor",async()=>{
 const f=fake(),s=createService(f.client);await s.authenticate();
 assert.equal((await s.agreement(agreement)).party,"creator");
 await assert.rejects(s.agreement("demo-local-id"),/Invalid record ID/);
 await s.add(agreement,{title:"Film",owner:"business",due:"2099-01-01"});
 await s.update(agreement,milestone,"block","Waiting");
 assert.throws(()=>s.update(agreement,milestone,"delete",""),/Invalid action/);
 assert.deepEqual(f.calls[0],["workroom_list_agreements",{target_agreement:agreement,page_size:1,page_offset:0}]);
 assert.deepEqual(f.calls[1],["workroom_add_milestone",{target_agreement:agreement,task_title:"Film",task_owner:"business",task_due:"2099-01-01",task_prerequisite:null,task_details:""}]);
 assert.deepEqual(f.calls[2],["workroom_update_milestone",{target_agreement:agreement,target_milestone:milestone,next_action:"block",reason:"Waiting"}]);
});
test("all table reads are scoped; database denial never returns demo content",async()=>{
 const f=fake(),s=createService(f.client);await s.authenticate();
 await s.milestones(agreement);await s.events(agreement);
 assert.equal(f.calls.filter(c=>c[0]==="eq"&&c[1]==="agreement_id"&&c[2]===agreement).length,2);
 const denied=fake({error:true}),bad=createService(denied.client);await bad.authenticate();
 await assert.rejects(bad.list(),/Workroom request failed/);
 await assert.rejects(bad.milestones(agreement),/Workroom request failed/);
});
test("activity subscriptions listen to insert only and can be removed",async()=>{
 const f=fake(),s=createService(f.client);await s.authenticate();
 let changes=0,status="";
 const stop=s.subscribe(()=>changes++,v=>status=v);
 assert.equal(status,"SUBSCRIBED");
 assert.deepEqual(f.calls[1],["listen","postgres_changes",{event:"INSERT",schema:"public",table:"workroom_milestone_events"}]);
 f.listeners[0]({new:{secret:"not displayed"}});assert.equal(changes,1);
 stop();assert.deepEqual(f.calls.at(-1),["removeChannel",true]);
});

test("media uploads reserve immutable paths, restrict types and never use public URLs",async()=>{
 const f=fake(),uploads=[];
 f.client.rpc=async(name,args)=>{f.calls.push([name,args]);return {data:name==="workroom_reserve_media"?milestone:null,error:null};};
 f.client.storage={from(bucket){assert.equal(bucket,"creator-hub-workroom");return {upload:async(key,file,opts)=>{uploads.push([key,file,opts]);return {data:{path:key},error:null};},download:async(key)=>{uploads.push(["download",key]);return {data:new Blob(["sample"]),error:null};}};}};
 const s=createService(f.client);
 const file={name:"video.mp4",type:"video/mp4",size:10};
 await assert.rejects(s.reserveAndUpload(agreement,file),/Sign in required/);
 await s.authenticate();
 await assert.rejects(s.reserveAndUpload(agreement,{...file,type:"text/html"}),/Unsupported file/);
 await assert.rejects(s.reserveAndUpload(agreement,{...file,size:52428801}),/Unsupported file/);
 assert.equal(await s.reserveAndUpload(agreement,file),milestone);
 assert.deepEqual(f.calls[0],["workroom_reserve_media",{target_agreement:agreement,file_name:"video.mp4",file_type:"video/mp4",file_bytes:10}]);
 assert.deepEqual(uploads[0],[agreement+"/"+milestone,file,{upsert:false,contentType:"video/mp4"}]);
 await s.shareMedia(milestone);
 assert.deepEqual(f.calls[1],["workroom_share_media",{target_asset:milestone}]);
 const b=await s.downloadMedia(agreement,milestone);assert.equal(await b.text(),"sample");
 assert.deepEqual(uploads[1],["download",agreement+"/"+milestone]);
});
