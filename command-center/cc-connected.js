/* Staging-only authenticated workroom adapter. Never falls back to demo records.
 * Requires the private backend workroom proposal to be deployed and explicitly
 * enabled with CH_AUTH_CONFIG.workroomEnabled=true. No service key in browser.
 */
(function(root) {
  "use strict";
  var UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function id(v){if(typeof v!=="string"||!UUID.test(v))throw new Error("Invalid record ID.");return v;}
  function data(res){if(!res||res.error)throw new Error("Workroom request failed.");return res.data;}
  function createService(client){
    if(!client||!client.auth)throw new Error("Authentication unavailable.");
    var identity=null;
    async function authenticate(){
      var res=await client.auth.getUser(), u=data(res);
      if(!u||!u.user||!u.user.id)throw new Error("Sign in required.");
      identity=id(u.user.id);return identity;
    }

    const AGREEMENT_FIELDS="id,brief_id,creator_id,version,amount_minor,currency,deposit_minor,deposit_due_date,payment_due_days,deliverables,production_deadline,revision_allowance,extra_revision_fee_minor,usage,paid_usage_days,whitelisting,exclusivity,ai_and_likeness,cancellation_terms,dispute_procedure,terms_hash,agreement_acceptances(party,terms_hash)";
    const HASH=/^[0-9a-f]{64}$/;
    function whole(value,min,max){if(!/^\d+$/.test(String(value)))throw new Error("Enter a whole number.");const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error("Number is outside the supported range.");return n;}
    function required(value,max){const s=String(value||"").trim();if(!s||s.length>max)throw new Error("Complete all required terms.");return s;}
    function parseTerms(v){
      const m=String(v.amount||"").trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
      if(!m)throw new Error("Enter USD dollars with at most two decimals.");
      const amount=Number(m[1])*100+Number((m[2]||"").padEnd(2,"0"));if(amount<1||amount>10000000000)throw new Error("Invalid amount.");
      const deadline=String(v.deadline||"");
      if(!/^\d{4}-\d{2}-\d{2}$/.test(deadline)||!Number.isFinite(Date.parse(deadline))||new Date(deadline).toISOString().slice(0,10)!==deadline)throw new Error("Invalid production deadline.");
      if(!["organic","paid","organic_and_paid"].includes(v.usage))throw new Error("Choose usage scope.");
      return {amount_minor:amount,currency:"USD",payment_due_days:whole(v.payment_days,0,180),deliverables:required(v.deliverables,2000),production_deadline:deadline,revision_allowance:whole(v.revisions,0,20),usage:v.usage,paid_usage_days:v.usage==="organic"?null:whole(v.usage_days,1,3650),whitelisting:"not_permitted",ai_and_likeness:"not_permitted",cancellation_terms:required(v.cancellation,2000),dispute_procedure:required(v.dispute,2000)};
    }
    async function agreementsInbox(){
      ready();
      const rows=data(await client.from("agreement_versions").select(AGREEMENT_FIELDS).order("created_at",{ascending:false}).order("version",{ascending:false}).limit(50));
      if(!Array.isArray(rows))throw new Error("Agreement access unavailable.");
      const seen=new Set();
      return rows.filter(row=>{
        const pair=id(row.brief_id)+":"+id(row.creator_id);if(seen.has(pair))return false;seen.add(pair);return true;
      }).map(row=>({...row,party:row.creator_id===identity?"creator":"business",accepted:Array.isArray(row.agreement_acceptances)?row.agreement_acceptances.filter(x=>x.terms_hash===row.terms_hash).map(x=>x.party):[]}));
    }
    async function proposalTargets(){
      ready();
      const rows=data(await client.from("invitations").select("id,brief_id,creator_id").eq("status","accepted").neq("creator_id",identity).order("created_at",{ascending:false}).limit(50));
      if(!Array.isArray(rows))throw new Error("Accepted invitations are unavailable.");
      return rows;
    }
    function proposeFromInvitation(invitation,raw){
      if(!invitation)throw new Error("Pick an accepted invitation.");
      return rpc("propose_agreement",{target_brief:id(invitation.brief_id),target_creator:id(invitation.creator_id),terms:parseTerms(raw)});
    }
    function acceptExact(agreement,hash){
      if(typeof hash!=="string"||!HASH.test(hash))throw new Error("Reload the exact agreement before accepting.");
      return rpc("accept_agreement",{target_agreement:id(agreement),quoted_hash:hash});
    }
    function ready(){if(!identity)throw new Error("Sign in required.");}
    async function rpc(name,args){ready();return data(await client.rpc(name,args));}
    async function rows(table,agreement){
      ready();
      var q=client.from(table).select("*").eq("agreement_id",id(agreement));
      return data(await q.order(table==="workroom_milestones"?"due_date":"occurred_at",{ascending:table==="workroom_milestones"}).order("id",{ascending:true}).limit(table==="workroom_milestones"?500:100));
    }
    return {
      authenticate:authenticate, agreementsInbox:agreementsInbox, proposalTargets:proposalTargets, proposeFromInvitation:proposeFromInvitation, acceptExact:acceptExact,
      list:function(offset){return rpc("workroom_list_agreements",{page_size:50,page_offset:offset||0});},
      agreement:async function(agreement){var a=await rpc("workroom_list_agreements",{target_agreement:id(agreement),page_size:1,page_offset:0});return a&&a[0]||null;},
      milestones:function(agreement){return rows("workroom_milestones",agreement);},
      events:function(agreement){return rows("workroom_milestone_events",agreement);},
      notifications:function(offset){return rpc("workroom_notifications",{page_size:50,page_offset:offset||0});},
      markRead:function(event){return rpc("workroom_mark_event_read",{target_event:id(event)});},
      add:function(agreement,v){return rpc("workroom_add_milestone",{target_agreement:id(agreement),task_title:v.title,task_owner:v.owner,task_due:v.due,task_prerequisite:v.dep?id(v.dep):null,task_details:v.details||""});},
      update:function(agreement,milestone,action,reason){
        if(["start","block","complete"].indexOf(action)<0)throw new Error("Invalid action.");
        return rpc("workroom_update_milestone",{target_agreement:id(agreement),target_milestone:id(milestone),next_action:action,reason:reason||""});
      },
      media:async function(agreement){
        ready();return data(await client.from("workroom_media_assets").select("id,agreement_id,object_path,display_name,mime_type,byte_size,scan_state,shared_at").eq("agreement_id",id(agreement)).order("created_at",{ascending:false}).limit(100));
      },
      reserveAndUpload:async function(agreement,file){
        ready();var aid=id(agreement);
        if(!file||typeof file.name!=="string"||!file.name.trim()||file.name.length>160||!Number.isInteger(file.size)||file.size<1||file.size>52428800||["video/mp4","video/quicktime","image/jpeg","image/png","image/webp"].indexOf(file.type)<0)throw new Error("Unsupported file.");
        var asset=id(await rpc("workroom_reserve_media",{target_agreement:aid,file_name:file.name,file_type:file.type,file_bytes:file.size}));
        data(await client.storage.from("creator-hub-workroom").upload(aid+"/"+asset,file,{upsert:false,contentType:file.type}));
        return asset;
      },
      shareMedia:function(asset){return rpc("workroom_share_media",{target_asset:id(asset)});},
      downloadMedia:async function(agreement,asset){
        ready();return data(await client.storage.from("creator-hub-workroom").download(id(agreement)+"/"+id(asset)));
      },
      subscribe:function(callback,status){
        ready();
        // Only INSERT notifications from RLS-protected event rows. Re-fetch authorized
        // data; never trust or display the realtime payload as a database snapshot.
        var channel=client.channel("cc-workroom-"+identity+"-"+Math.random().toString(36).slice(2))
          .on("postgres_changes",{event:"INSERT",schema:"public",table:"workroom_milestone_events"},function(){callback();})
          .subscribe(status);
        return function(){client.removeChannel(channel);};
      }
    };
  }
  function enabled(){return !!(root.CH_AUTH_CONFIG&&root.CH_AUTH_CONFIG.workroomEnabled===true);}
  function offersEnabled(){return !!(root.CH_AUTH_CONFIG&&root.CH_AUTH_CONFIG.connectedAgreementsEnabled===true);}
  function mediaEnabled(){return !!(root.CH_AUTH_CONFIG&&root.CH_AUTH_CONFIG.workroomMediaEnabled===true);}
  var active=null;
  function stop(){
    if(!active)return;
    var a=active;active=null;a.closed=true;
    clearInterval(a.poll);clearTimeout(a.timer);
    if(a.unsubscribe)a.unsubscribe();
    if(a.authSub)a.authSub.unsubscribe();
    if(a.mount&&a.mount.querySelector("[data-connected-root]"))a.mount.innerHTML="";
  }
  function mount(el,role,key,sub){
    if(!enabled()||["my-deals","manage-deals"].indexOf(key)<0){stop();return false;}
    if(active&&active.mount===el&&active.role===role&&active.key===key&&active.sub===sub&&!active.closed)return true;
    stop();
    var U=root.CCUI,esc=U.esc,route="#/workspace/"+key,auth=root.CH_AUTH;
    var a={mount:el,role:role,key:key,sub:sub,closed:false,seq:0,offset:0,nOffset:0,busy:false,live:false};
    active=a;
    function current(){return active===a&&!a.closed&&el.isConnected;}
    function body(html){
      if(current())el.innerHTML='<div class="ccx '+esc(role)+'" data-connected-root><div class="ccx-page"><header class="ccx-head"><div><h1>Connected workroom</h1><p>Authenticated milestone and activity beta. Other deal functions remain in integration review.</p></div></header>'+html+'</div></div>';
    }
    function fail(){body('<section class="ccx-card"><h2>Workroom unavailable</h2><p>Sign-in, permissions or database access could not be verified. No local records are substituted.</p><button type="button" class="ccx-btn" data-cc-remote="retry">Retry</button></section>');}
    function notifyList(rows){
      return '<section class="ccx-card"><h2>Activity inbox</h2>'+(!rows.length?'<p class="ccx-empty">No counterpart updates on this page.</p>':rows.map(function(n){return '<div class="ccx-review"><p><a href="'+route+'/'+esc(n.agreement_id)+'">'+esc(n.milestone_title)+'</a> · '+esc(n.action)+' · '+esc(new Date(n.occurred_at).toLocaleString())+'</p>'+(n.is_read?'<span class="ccx-muted">Read</span>':'<button type="button" class="ccx-btn small ghost" data-cc-remote="read" data-id="'+esc(n.event_id)+'">Mark read</button>')+'</div>';}).join(""))+paging("notification",a.nOffset,rows.length)+'</section>';
    }
    function paging(type,offset,count){return '<div class="ccx-actions">'+(offset>0?'<button type="button" class="ccx-btn small ghost" data-cc-remote="'+type+'-prev">Previous</button>':"")+(count===50?'<button type="button" class="ccx-btn small ghost" data-cc-remote="'+type+'-next">Next</button>':"")+'</div>';}

    function proposalPanel(list,targets){
      const p='<section class="ccx-card"><h2>Agreement handoff</h2><p class="ccx-muted">Latest agreement per collaboration in the most recent 50 authorized versions. Both parties must accept the same version. This inbox does not handle amendments or creator counteroffers yet.</p>';
      const fmt=(minor,currency)=>{try{const f=new Intl.NumberFormat("en-US",{style:"currency",currency});return f.format(Number(minor)/10**f.resolvedOptions().maximumFractionDigits)+" "+currency;}catch{return String(minor)+" minor units";}};
      const rows=list.length?list.map(v=>{
        const complete=v.accepted.includes("business")&&v.accepted.includes("creator");
        const mine=v.accepted.includes(v.party);
        const details=[["Compensation",fmt(v.amount_minor,v.currency)],["Deposit",fmt(v.deposit_minor,v.currency)+(v.deposit_due_date?" by "+v.deposit_due_date:"")],["Delivery",v.production_deadline],["Payment due days",v.payment_due_days],["Revisions included",v.revision_allowance],["Extra revision fee",fmt(v.extra_revision_fee_minor,v.currency)],["Usage",v.usage+(v.paid_usage_days?" · "+v.paid_usage_days+" days":"")],["Whitelisting",v.whitelisting],["AI and likeness",v.ai_and_likeness],["Exclusivity",v.exclusivity||"None"],["Cancellation",v.cancellation_terms],["Dispute process",v.dispute_procedure]];
        return '<article class="ccx-review"><h3>Version '+esc(v.version)+' · '+(complete?"Both accepted":mine?"Waiting on the other party":"Your acceptance is pending")+'</h3><p>'+esc(v.deliverables)+'</p><dl>'+details.map(x=>'<div><dt>'+esc(x[0])+'</dt><dd>'+esc(x[1])+'</dd></div>').join("")+'</dl>'+(!complete&&!mine?'<form data-cc-remote-form="accept-offer" data-id="'+esc(v.id)+'" data-hash="'+esc(v.terms_hash)+'"><label><input type="checkbox" required> I accept the exact terms shown for this version.</label><button class="ccx-btn" type="submit">Accept this version</button></form>':"")+'</article>';
      }).join(""):'<p class="ccx-empty">No authorized agreements yet.</p>';
      const composer=targets.length?'<form data-cc-remote-form="propose"><h3>Send proposal to a creator</h3><div class="ccx-form-grid"><label>Accepted invitation <select name="invitation" required><option value="">Choose one</option>'+targets.map(t=>'<option value="'+esc(t.id)+'">Brief '+esc(t.brief_id.slice(0,8))+' · creator '+esc(t.creator_id.slice(0,8))+'</option>').join("")+'</select></label><label>Fee (USD) <input name="amount" type="number" min=".01" step=".01" required></label><label>Due date <input name="deadline" type="date" required></label><label>Payment due days <input name="payment_days" type="number" min="0" max="180" value="7" required></label><label>Revisions included <input name="revisions" type="number" min="0" max="20" value="1" required></label><label>Usage <select name="usage"><option value="organic">Organic</option><option value="paid">Paid ads</option><option value="organic_and_paid">Organic and paid</option></select></label><label>Paid usage days (if applicable) <input name="usage_days" type="number" min="1" max="3650"></label><label>Deliverables <textarea name="deliverables" maxlength="2000" required></textarea></label><label>Cancellation terms <textarea name="cancellation" maxlength="2000" required></textarea></label><label>Dispute procedure <textarea name="dispute" maxlength="2000" required></textarea></label></div><p>Creator is paid directly. This pilot does not grant whitelisting or AI/likeness use.</p><button class="ccx-btn" type="submit">Send proposal</button></form>':"";
      return p+rows+composer+'</section>';
    }
    function displayList(list,notifications,offers,targets){
      var h='<section class="ccx-card"><h2>Executed agreements</h2><p class="ccx-muted">Only records authorized for your signed-in account are shown. The desk switch does not change permissions.</p>';
      h+=list.length?list.map(function(v){return '<div class="ccx-review"><b><a href="'+route+'/'+esc(v.agreement_id)+'">'+esc(v.title)+'</a></b><p>'+esc(v.party)+' · '+esc(v.due_date)+' · '+(v.can_write?"Can update work":"Read only")+'</p></div>';}).join(""):'<p class="ccx-empty">No executed agreements on this page.</p>';
      h+=paging("agreement",a.offset,list.length)+'</section>';
      body(statusLine()+(offersEnabled()?proposalPanel(offers,targets):"")+h+notifyList(notifications));
    }
    function statusLine(){return '<p class="ccx-muted" role="status">'+(a.live?"Realtime connected":"Refreshing every 20 seconds; realtime connection not confirmed.")+'</p>';}
    function mediaPanel(v,assets){
      if(!mediaEnabled())return "";
      var h='<section class="ccx-card"><h2>Private media</h2><p class="ccx-muted">Files are quarantined until a trusted scan passes. Sharing an asset is not a draft submission or approval.</p>';
      if(v.party==="creator"&&v.can_write)h+='<form data-cc-remote-form="media"><label>Upload media (50 MiB maximum) <input type="file" name="file" accept="video/mp4,video/quicktime,image/jpeg,image/png,image/webp" required></label><button class="ccx-btn" type="submit">Upload privately</button></form>';
      h+=assets.length?assets.map(function(m){
        var clean=m.scan_state==="clean",share=m.shared_at?"Shared":"Not shared";
        return '<div class="ccx-review"><b>'+esc(m.display_name)+'</b><p>'+esc(m.scan_state)+' · '+share+'</p>'+
          (clean?'<button type="button" class="ccx-btn small ghost" data-cc-remote="download-media" data-id="'+esc(m.id)+'" data-name="'+esc(m.display_name)+'">Download</button>':"")+
          (clean&&!m.shared_at&&v.party==="creator"&&v.can_write?'<button type="button" class="ccx-btn small ghost" data-cc-remote="share-media" data-id="'+esc(m.id)+'">Share with business</button>':"")+'</div>';
      }).join(""):'<p class="ccx-empty">No authorized media yet.</p>';
      return h+'</section>';
    }
    function displayDeal(v,ms,ev,notifications,assets){
      var h='<a href="'+route+'">All agreements</a><section class="ccx-card"><h2>'+esc(v.title)+'</h2><p>'+esc(v.party)+' · agreed delivery '+esc(v.due_date)+(v.can_write?"":" · read only")+'</p></section>';
      h+='<section class="ccx-card"><h2>Shared production timeline</h2><p>'+ms.filter(function(m){return m.state==="completed";}).length+' of '+ms.length+' milestones completed'+(ms.length===500?' (first 500 shown)':'')+'</p>';
      h+=ms.map(function(m){
        var prior=m.prerequisite_id&&ms.find(function(p){return p.id===m.prerequisite_id;});
        var can=v.can_write&&v.party===m.owner_party&&m.state!=="completed";
        var advance=can&&(!m.prerequisite_id||(prior&&prior.state==="completed"));
        return '<div class="ccx-review"><b>'+esc(m.title)+'</b><p>'+esc(m.owner_party)+' · '+esc(m.due_date)+' · '+esc(m.state.replace("_"," "))+'</p>'+
          (prior?'<p>After '+esc(prior.title)+'</p>':"")+(m.details?'<p>'+esc(m.details)+'</p>':"")+(m.delay_reason?'<p>Delay: '+esc(m.delay_reason)+'</p>':"")+
          (advance&&m.state!=="in_progress"?actionButton(m.id,"start",m.state==="blocked"?"Resume":"Start"):"")+
          (advance?actionButton(m.id,"complete","Complete"):"")+
          (can?'<form data-cc-remote-form="block" data-id="'+esc(m.id)+'"><label>Delay reason <input name="reason" maxlength="500" required></label><button type="submit" class="ccx-btn small ghost">Report delay</button></form>':"")+'</div>';
      }).join("");
      if(!ms.length)h+='<p class="ccx-empty">No milestones yet.</p>';
      if(v.can_write)h+='<form data-cc-remote-form="add"><h3>Add milestone</h3><div class="ccx-form-grid"><label>Title <input name="title" maxlength="120" required></label><label>Owner <select name="owner"><option value="creator">Creator</option><option value="business">Business</option></select></label><label>Due date <input type="date" name="due" max="'+esc(v.due_date)+'" required></label><label>Prerequisite <select name="dep"><option value="">None</option>'+ms.map(function(m){return '<option value="'+esc(m.id)+'">'+esc(m.title)+'</option>';}).join("")+'</select></label><label>Details <textarea name="details" maxlength="1000"></textarea></label></div><button type="submit" class="ccx-btn">Add milestone</button></form>';
      h+='</section><section class="ccx-card"><h2>Activity history</h2><p class="ccx-muted">Latest 100 recorded events.</p>'+ev.map(function(e){return '<p>'+esc(new Date(e.occurred_at).toLocaleString())+' · '+esc(e.actor_party)+' · '+esc(e.action)+(e.details?' · '+esc(e.details):'')+'</p>';}).join("")+'</section>';
      body(statusLine()+h+mediaPanel(v,assets||[])+notifyList(notifications));
    }
    function actionButton(id,action,label){return '<button type="button" class="ccx-btn small ghost" data-cc-remote="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';}
    async function refresh(){
      if(!current()||a.busy)return;
      // Preserve draft form input while users type; next refresh occurs after blur.
      if(el.contains(root.document.activeElement)&&root.document.activeElement.closest("form"))return;
      var seq=++a.seq;
      try{
        var notes=await a.service.notifications(a.nOffset);
        if(!current()||seq!==a.seq)return;
        if(sub){
          var v=await a.service.agreement(sub);
          if(!current()||seq!==a.seq)return;
          if(!v){body('<p>Agreement not found or not authorized.</p><a href="'+route+'">All agreements</a>');return;}
          var result=await Promise.all([a.service.milestones(sub),a.service.events(sub),mediaEnabled()?a.service.media(sub):Promise.resolve([])]);
          if(current()&&seq===a.seq)displayDeal(v,result[0],result[1],notes,result[2]);
        }else{
          var result=await Promise.all([a.service.list(a.offset),offersEnabled()?a.service.agreementsInbox():Promise.resolve([]),offersEnabled()?a.service.proposalTargets():Promise.resolve([])]);
          if(current()&&seq===a.seq){a.offerTargets=result[2];displayList(result[0],notes,result[1],result[2]);}
        }
      }catch(e){if(current()&&seq===a.seq)fail();}
    }
    function requestRefresh(){clearTimeout(a.timer);a.timer=setTimeout(refresh,150);}
    async function mutate(fn){
      if(!current()||a.busy)return;
      a.busy=true;++a.seq;
      try{await fn();if(current())U.toast("Workroom updated.");}
      catch(e){if(current())U.toast("Update was not saved. Check permissions and try again.");}
      finally{a.busy=false;if(current()){if(root.document.activeElement&&el.contains(root.document.activeElement))root.document.activeElement.blur();await refresh();}}
    }
    function click(e){
      if(!current())return;
      var b=e.target.closest("[data-cc-remote]");if(!b||!el.contains(b))return;
      var action=b.dataset.ccRemote;
      if(action==="retry"){stop();mount(el,role,key,sub);return;}
      if(action==="agreement-next"||action==="agreement-prev"){a.offset=Math.max(0,a.offset+(action.endsWith("next")?50:-50));refresh();return;}
      if(action==="notification-next"||action==="notification-prev"){a.nOffset=Math.max(0,a.nOffset+(action.endsWith("next")?50:-50));refresh();return;}
      if(action==="share-media"&&mediaEnabled())return mutate(function(){return a.service.shareMedia(b.dataset.id);});
      if(action==="download-media"&&mediaEnabled())return mutate(async function(){
        var blob=await a.service.downloadMedia(sub,b.dataset.id);if(!current())return;
        var url=URL.createObjectURL(blob),link=root.document.createElement("a");link.href=url;link.download=String(b.dataset.name||"media").replace(/[\\/]/g,"_");root.document.body.appendChild(link);link.click();link.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);
      });
      if(action==="read")return mutate(function(){return a.service.markRead(b.dataset.id);});
      if(action==="start"||action==="complete")return mutate(function(){return a.service.update(sub,b.dataset.id,action,"");});
    }
    function submit(e){
      if(!current())return;
      var f=e.target.closest("[data-cc-remote-form]");if(!f||!el.contains(f))return;
      e.preventDefault();if(!f.reportValidity())return;
      var v=Object.fromEntries(new FormData(f)),action=f.dataset.ccRemoteForm;
      if(action==="media"&&mediaEnabled())return mutate(function(){return a.service.reserveAndUpload(sub,v.file);});
      if(action==="accept-offer"&&offersEnabled())return mutate(function(){return a.service.acceptExact(f.dataset.id,f.dataset.hash);});
      if(action==="propose"&&offersEnabled())return mutate(function(){var invitation=(a.offerTargets||[]).find(function(row){return row.id===v.invitation;});return a.service.proposeFromInvitation(invitation,v);});
      if(action==="add")return mutate(function(){return a.service.add(sub,v);});
      if(action==="block")return mutate(function(){return a.service.update(sub,f.dataset.id,"block",v.reason);});
    }
    // Install one delegated handler per mount. Remove it when changing routes.
    el.addEventListener("click",click);el.addEventListener("submit",submit);
    a.unsubscribe=function(){el.removeEventListener("click",click);el.removeEventListener("submit",submit);};
    body('<p role="status">Checking authenticated workroom access…</p>');
    (async function(){
      try{
        if(!auth||!auth.configured||!auth.client)throw new Error("Auth unavailable.");
        a.service=createService(auth.client);
        var user=await a.service.authenticate();if(!current())return;
        var authListener=auth.client.auth.onAuthStateChange(function(event,session){
          if(event==="SIGNED_OUT"||(!session&&event!=="INITIAL_SESSION")||(session&&session.user&&session.user.id!==user)){if(current())stop();}
        });
        a.authSub=authListener.data.subscription;
        var cleanup=a.unsubscribe;
        try{
          var disconnect=a.service.subscribe(requestRefresh,function(s){if(current()){a.live=s==="SUBSCRIBED";requestRefresh();}});
          a.unsubscribe=function(){cleanup();disconnect();};
        }catch(e){a.live=false;}
        a.poll=setInterval(refresh,20000);
        await refresh();
      }catch(e){if(current())fail();}
    })();
    return true;
  }
  if(root.addEventListener)root.addEventListener("hashchange",function(){
    if(active&&!/^#\/workspace\/(?:my-deals|manage-deals)(?:\/[0-9a-f-]+)?$/i.test(root.location.hash))stop();
  });
  var api={enabled:enabled,mount:mount,stop:stop,createService:createService};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.CCConnected=api;
})(typeof window!=="undefined"?window:globalThis);
