const assert = require('node:assert/strict');
const {createService}=require('../command-center/cc-connected.js');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'), A=id(1), B=id(2), outsider=id(3), brief=id(4), inv=id(5), offer=id(6), hash='a'.repeat(64);
const rows=[], accepts=[], calls=[];
const invite={id:inv,brief_id:brief,creator_id:B,status:'accepted'};
function makeClient(who) {
 const authorized=()=>who===A||who===B;
 const ok=data=>({data,error:null}), denied=()=>({data:null,error:{code:'42501'}});
 return {auth:{getUser:async()=>who?ok({user:{id:who}}):denied()},
 from(table){
  let filters=[];
  return {select(){return this},order(){return this},eq(k,v){filters.push(r=>r[k]===v);return this},neq(k,v){filters.push(r=>r[k]!==v);return this},async limit(){
   const p=!authorized()?[]:table==='invitations'?[invite]:rows.map(r=>({...r,agreement_acceptances:accepts.slice()}));
   return ok(p.filter(r=>filters.every(f=>f(r))));
  }};
 },async rpc(name,args){
  calls.push({who,name,args});
  if(name==='propose_agreement'&&who===A){rows.unshift({id:offer,brief_id:brief,creator_id:B,version:1,terms_hash:hash,...args.terms});return ok(offer);}
  if(name==='accept_agreement'&&authorized()&&args.target_agreement===offer&&args.quoted_hash===hash){
   const party=who===A?'business':'creator';if(!accepts.some(a=>a.party===party))accepts.push({party,terms_hash:hash});
   return ok(accepts.length===2?'executed':'partially_accepted');
  }
  return denied();
 }};
}
const terms={amount:'150.25',payment_days:'7',deliverables:'One vertical demo',deadline:'2026-12-12',revisions:'1',usage:'paid',usage_days:'30',cancellation:'Notify both parties',dispute:'Review the written terms'};
(async()=>{
 const brand=createService(makeClient(A)),creator=createService(makeClient(B)),other=createService(makeClient(outsider)),anon=createService(makeClient(null));
 await assert.rejects(()=>anon.authenticate());await assert.rejects(()=>anon.agreementsInbox());
 await brand.authenticate();await creator.authenticate();await other.authenticate();
 assert.deepEqual(await creator.proposalTargets(),[]);
 assert.deepEqual(await creator.agreementsInbox(),[]);
 const [t]=await brand.proposalTargets();
 assert.throws(()=>brand.proposeFromInvitation(t,{...terms,amount:'150.251'}));
 assert.equal(await brand.proposeFromInvitation(t,terms),offer);
 assert.equal(calls[0].args.terms.amount_minor,15025);
 const [v]=await creator.agreementsInbox();
 assert.equal(v.party,'creator');assert.equal(v.identifier,undefined);assert.equal(v.terms_hash,hash);
 assert.deepEqual(await other.agreementsInbox(),[]);
 assert.throws(()=>creator.acceptExact(offer,'bad-hash'));
 await assert.rejects(()=>creator.acceptExact(offer,'b'.repeat(64)));
 assert.equal(await brand.acceptExact(offer,hash),'partially_accepted');
 assert.deepEqual((await creator.agreementsInbox())[0].accepted,['business']);
 assert.equal(await creator.acceptExact(offer,hash),'executed');
 assert.deepEqual((await brand.agreementsInbox())[0].accepted,['business','creator']);
 console.log('Agreement handoff passed with independent simulated sessions, exact terms, and mock authorization.');
})().catch(e=>{console.error(e);process.exitCode=1});
