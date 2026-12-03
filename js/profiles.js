/* ============================================================
   PROFILES — one profile model for creators, businesses and you.
   Routes: #/profile (you) · #/in/<creator> · #/company/<brand> · #/join (create / edit your profile)
   Trust rule: nothing here claims verification. "On Creator Hub" collaboration records come only
   from completed Digital Handshakes in this session (DONE). Everything else is labelled self-reported.
   ============================================================ */
const PF_IC={
 edit:'<svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>',
 plus:'<svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>',
 play:'<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',
 shield:'<svg viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z"/></svg>',
 hand:'<svg viewBox="0 0 24 24"><path d="M12.5 3.5l-2.6 2.6 4.6 4.6 1.4-1.4-1.6-1.6 1.2-1.2 3.3 3.3a2 2 0 0 1 0 2.8l-5.7 5.7a2 2 0 0 1-2.8 0l-5.7-5.7a2 2 0 0 1 0-2.8L8.9 5.1a2.8 2.8 0 0 1 3.6-1.6z"/></svg>',
 star:'<svg viewBox="0 0 24 24"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>',
 bank:'<svg viewBox="0 0 24 24"><path d="M4 10v7h3v-7H4zm6 0v7h3v-7h-3zM2 22h19v-3H2v3zm14-12v7h3v-7h-3zM11.5 1L2 6v2h19V6l-9.5-5z"/></svg>',
 lock:'<svg viewBox="0 0 24 24"><path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm3.1-9H8.9V6a3.1 3.1 0 1 1 6.2 0v2z"/></svg>',
 gem:'<svg viewBox="0 0 24 24"><path d="M12 2L2 9l10 13L22 9 12 2zm0 3.1L18.5 9h-13L12 5.1z"/></svg>',
 brief:'<svg viewBox="0 0 24 24"><path d="M17 6V5a3 3 0 0 0-3-3h-4a3 3 0 0 0-3 3v1H2v4a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3V6h-5zM9 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1H9V5zm13 9v4a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-4h7v1a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-1h7z"/></svg>',
 cam:'<svg viewBox="0 0 24 24"><path d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z"/></svg>'
};
const pfSlug=s=>String(s||'').toLowerCase().replace(/&/g,'and').replace(/\(.*?\)/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
function pfInitials(n){return String(n||'').replace(/\(.*?\)/g,'').split(/[\s·]+/).filter(w=>/[A-Za-z]/.test(w)).slice(0,2).map(w=>w.replace(/[^A-Za-z]/g,'')[0]||'').join('').toUpperCase()||'?'}
function pfStore(){try{return JSON.parse(localStorage.getItem('creatorhub.profile.v1')||'{}')||{}}catch(e){return {}}}
function pfSave(all){try{localStorage.setItem('creatorhub.profile.v1',JSON.stringify(all))}catch(e){}}

/* ---------- Demo profile detail (fictional, matches the CREATORS list) ---------- */
const CREATOR_EXTRA={
 jules:{loc:'Lisbon, Portugal',pron:'she/her',headline:'Skincare & beauty UGC creator · Natural-light routines brands reuse as ads',
  about:'I make skincare videos that feel like a friend showing you their shelf — natural light, one product, one honest result.\n\nMost of my work is structured as day 1 / day 7 / day 30 diaries, cut into 3-second hooks your media team can test. I script with you, film in my bathroom studio and deliver captions burned in.',
  skills:['Skincare routines','Hook writing','Voiceover','Captioning','Testing diaries'],langs:['English','Portuguese'],formats:['Vertical 9:16','Voiceover','Captions burned in'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Short-form skincare and beauty content for DTC brands. Scripts, filming, edit and hook variants.'},{role:'Skincare advisor',org:'Clínica Lumi',dates:'2018 – 2022',detail:'Consultations and routine building for sensitive-skin clients — the reason my videos explain the why, not just the how.'}],
  },
 tara:{loc:'Leeds, United Kingdom',pron:'she/her',headline:'Home & lifestyle creator · Calm shelf resets, desk setups and small-space storage',
  about:'Quiet, tidy, satisfying home videos — no shouting, no jump cuts every half second.\n\nI film resets in real rooms with real clutter, so the before/after lands. Warm voiceover, natural light, and a pace that keeps people watching to the end.',
  skills:['Home organisation','Before / after','Voiceover','Product styling','Natural light'],langs:['English'],formats:['Vertical 9:16','Voiceover','Before / after'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2021 – present',detail:'Home, storage and lifestyle content for furniture and homeware brands.'},{role:'Visual merchandiser',org:'Hearth & Co stores',dates:'2016 – 2021',detail:'Window and shelf styling across six stores.'}],
  },
 dev:{loc:'Austin, Texas',pron:'he/him',headline:'Tech & gadget reviewer · Honest unboxings and week-later follow-ups in tabletop 4K',
  about:'Straight-talking gadget reviews. I unbox on camera, then live with the product for a week and tell people what actually held up.\n\nBrands use my follow-ups because they answer the objections real buyers have.',
  skills:['Product reviews','Tabletop 4K','Unboxing','Scripting','Long-term testing'],langs:['English','Hindi'],formats:['Vertical 9:16','Horizontal 16:9','Tabletop'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2020 – present',detail:'Unboxings, reviews and explainer content for consumer electronics.'},{role:'Support engineer',org:'Lumen Devices',dates:'2016 – 2020',detail:'Hardware troubleshooting — now the reason my reviews catch what spec sheets miss.'}],
  },
 maya:{loc:'San Diego, California',pron:'she/her',headline:'Fitness & recovery creator · Real home workouts filmed at 6am light',
  about:'Home-workout and recovery gear, tested in real sessions — no studio, no perfect lighting rig.\n\nI show the sweat, the setup and the after, so viewers can picture the product in their own routine.',
  skills:['Home workouts','Recovery gear','Real-time sessions','Voiceover'],langs:['English','Spanish'],formats:['Vertical 9:16','Raw + edited'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Fitness equipment and wellness content.'},{role:'Personal trainer',org:'Coastline Fitness',dates:'2017 – 2022',detail:'One-to-one and small-group training.'}],
  },
 luis:{loc:'Mexico City, Mexico',pron:'he/him',headline:'Food creator · 90-second weeknight meals, overhead + face-cam',
  about:'Fast weeknight cooking for people who are tired at 7pm. Ingredients on screen, overhead shots, and a face-cam reaction at the end that sells the bite.',
  skills:['Recipe development','Overhead filming','Food styling','Scripting'],langs:['Spanish','English'],formats:['Vertical 9:16','Overhead'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Recipe and kitchen-product content.'},{role:'Line cook',org:'Casa Verde',dates:'2015 – 2021',detail:'Seven years on the line before moving the kitchen to camera.'}],
  },
 priya:{loc:'Toronto, Canada',pron:'she/her',headline:'Sensitive-skin testing diaries · Day 1 / 7 / 30 structure brands reuse for ads',
  about:'I test skincare on sensitive skin and document it properly: day 1, day 7, day 30. Brands reuse the structure for ads because the proof is built in.',
  skills:['Testing diaries','Sensitive skin','Hook writing','Captioning'],langs:['English','Hindi','Punjabi'],formats:['Vertical 9:16','Diary series'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2021 – present',detail:'Skincare testing content for beauty brands.'},{role:'Lab technician',org:'Northline Cosmetics',dates:'2017 – 2021',detail:'Stability and patch testing.'}],
  },
 sam:{loc:'Manchester, United Kingdom',pron:'he/him',headline:'App & SaaS explainer creator · Screen + face walkthroughs with tight scripts',
  about:'I turn product onboarding into 30-second videos people finish. Screen recording plus face-cam, tight scripts and fast, clean cuts.',
  skills:['App walkthroughs','Screen recording','Scripting','Motion captions'],langs:['English'],formats:['Vertical 9:16','Screen + face'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'App and SaaS explainer content.'},{role:'Product marketing associate',org:'Brightdesk',dates:'2019 – 2022',detail:'Launch videos and onboarding guides.'}],
  },
 nora:{loc:'Stockholm, Sweden',pron:'she/her',headline:'Small-apartment systems · Storage, routines and calm before/afters',
  about:'Small spaces, big systems. I film storage and routine content in a 12m² studio, so every product has to earn its place.',
  skills:['Small-space storage','Routines','Before / after','Natural light'],langs:['Swedish','English'],formats:['Vertical 9:16','Before / after'],
  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Home systems and fitness-at-home content.'},{role:'Interior design assistant',org:'Studio Ljus',dates:'2018 – 2022',detail:'Residential projects under 40m².'}],
  }
};
const BRAND_EXTRA={
 'fern-and-field':{bg:'var(--deep-ocean)',tagline:'Calm, practical furniture for small homes',industry:'Home & furniture',loc:'Memphis, Tennessee',size:'51–200 employees',site:'fernandfield.test',about:'Fern & Field makes practical storage and entryway furniture for small homes. We work with creators who film real rooms, and we price usage windows up front so every creator knows exactly what their work is licensed for.',hires:['home','lifestyle']},
 'glowlab':{bg:'var(--deep-ocean)',tagline:'Clinical skincare, explained honestly',industry:'Skincare & beauty',loc:'Los Angeles, California',size:'11–50 employees',site:'glowlab.test',about:'GlowLab makes vitamin C and barrier-repair skincare. Our creator program runs on 30-day diaries: real skin, real timelines, no filters.',hires:['skincare','beauty']},
 'northpeak':{bg:'var(--deep-ocean)',tagline:'Travel gear that survives the trip',industry:'Consumer electronics',loc:'Denver, Colorado',size:'11–50 employees',site:'northpeak.test',about:'NorthPeak designs compact travel electronics. We look for reviewers who test for a week, not a minute.',hires:['tech','gadgets']},
 'formfit':{bg:'var(--deep-ocean)',tagline:'Home workout gear that lasts',industry:'Fitness & wellness',loc:'Phoenix, Arizona',size:'2–10 employees',site:'formfit.test',about:'FormFit makes resistance bands and recovery tools. New on Creator Hub — our first campaigns are live.',hires:['fitness','lifestyle']},
 'saffron-and-co':{bg:'var(--deep-ocean)',tagline:'Spices for fast weeknight cooking',industry:'Food & drink',loc:'Chicago, Illinois',size:'11–50 employees',site:'saffronandco.test',about:'Saffron & Co blends spices for 15-minute meals. We hire food creators who cook fast and film overhead.',hires:['food']},
 'habitual':{bg:'var(--deep-ocean)',tagline:'The habit app that keeps it simple',industry:'Software',loc:'Remote',size:'11–50 employees',site:'habitual.test',about:'Habitual is a habit-tracking app. We hire creators who can explain onboarding in 30 seconds.',hires:['tech','gadgets']}
};
function pfBrands(){const out={};CAMPAIGNS.forEach(c=>{const id=pfSlug(c.brand);if(!out[id])out[id]=Object.assign({id:id,name:c.brand},BRAND_EXTRA[id]||{bg:'var(--deep-ocean)',tagline:'',industry:c.niche,loc:'',size:'',site:'',about:'',hires:[]})});
 const mine=(pfStore().business||{}).company;if(mine&&mine.name){const id=pfSlug(mine.name);out[id]=Object.assign({},out[id]||{},{id:id,name:mine.name,bg:'var(--deep-ocean)',tagline:mine.tagline||'',industry:mine.industry||'',loc:mine.loc||'',size:mine.size||'',site:mine.site||'',about:mine.about||'',hires:mine.hires||[],mine:true})}
 return out}
/* Creator avatar color comes from the shared CREATORS data (palette colors only). */
function pfBg(c){return (c&&c.grad)||'var(--muted-teal)'}
function brandHref(name){return '#/company/'+pfSlug(name)}
function creatorByName(n){return CREATORS.find(c=>c.name===n)}
/* Completed collaborations come only from finished Digital Handshakes (DONE). */
function pfCompleted(name){return DONE.filter(d=>d.c===name).map(d=>{const parts=d.t.split(' — ');return {title:parts[0],brand:parts[1]||'',when:(d.f.split('·')[1]||'').trim()}})}
function pfBrandCompleted(brand){return DONE.filter(d=>(d.t.split(' — ')[1]||'')===brand).map(d=>({title:d.t.split(' — ')[0],creator:d.c,when:(d.f.split('·')[1]||'').trim()}))}
function creatorServices(c){return [
 {name:'UGC video',detail:'Vertical 15–45s · one hook · captions · 1 revision',price:c.rate,unit:'per video'},
 {name:'Extra hook variations',detail:'Alternate first 3 seconds for ad testing',price:Math.round(c.rate*0.2/5)*5,unit:'per hook'},
 {name:'Raw footage',detail:'All usable takes, ungraded',price:75,unit:'flat'},
 {name:'Paid usage window',detail:'Licensed per window — 30, 90, 180 or 365 days. Priced per window in each offer.',price:null,unit:'per window'}]}

/* ---------- The profile shape everything renders from ---------- */
function profileFromCreator(c){const x=CREATOR_EXTRA[c.id]||{};return {kind:'creator',id:c.id,name:c.full||c.name,short:c.name,initials:pfInitials(c.name),bg:pfBg(c),cover:CF_IMGS[c.id]||null,coverAlt:CF_ALTS[c.id]||'',
 pron:x.pron||'',headline:x.headline||c.bio,loc:x.loc||'',about:x.about||c.bio,niches:c.niches,skills:x.skills||[],langs:x.langs||[],formats:x.formats||[],
 services:creatorServices(c),turn:c.turn,usage:['30 days','90 days','6 months','12 months'],openTo:true,views:c.views,
 portfolio:c.clips.map((t,i)=>({title:t,detail:i===0?'Most recent':'Vertical video',img:i===0?CF_IMGS[c.id]:null})),
 exp:x.exp||[],completed:pfCompleted(c.name)}}
function defaultOwn(kind){
 if(kind==='business')return {kind:'business',own:true,name:'You (Demo Brand Manager)',initials:'YO',bg:'var(--muted-teal)',cover:CF_IMGS.dev,coverAlt:CF_ALTS.dev,
  headline:'Brand Partnerships at Fern & Field · I hire UGC creators and close deals with a Digital Handshake',loc:'Memphis, Tennessee',
  about:'I run creator partnerships for Fern & Field, a home & lifestyle brand. Every deal goes through a structured offer with clear usage windows, so creators always know what their work is licensed for and when a renewal is due.',
  company:{name:'Fern & Field',role:'Brand Partnerships Manager',industry:'Home & furniture',size:'51–200 employees',site:'fernandfield.test',loc:'Memphis, Tennessee',about:BRAND_EXTRA['fern-and-field'].about,hires:['home','lifestyle'],budget:'$150–$300 per video',usage:['90 days','6 months']},
  skills:['UGC campaign management','Usage-rights licensing','Creator negotiation'],
  exp:[{role:'Brand Partnerships Manager',org:'Fern & Field',dates:'Jan 2025 – present',detail:'Own the creator roster end to end: briefs, negotiation, Digital Handshake sign-off and usage-rights renewals.'},{role:'Creator Marketing Lead',org:'GlowLab',dates:'Jun 2023 – Dec 2024',detail:'Built the serum-diary creator program: day 1 / 7 / 30 testing structure.'}],demo:true};
 return {kind:'creator',own:true,name:'You · Demo Creator',initials:'YO',bg:'var(--muted-teal)',headline:'',loc:'',about:'',niches:[],skills:[],formats:[],services:[],usage:[],portfolio:[],exp:[],openTo:true,demo:true}}
function ownProfile(){const kind=role==='brand'?'business':'creator';const s=pfStore()[kind];if(!s)return defaultOwn(kind);
 const p=Object.assign({},s,{kind:kind,own:true,initials:pfInitials(s.name),bg:'var(--muted-teal)'});
 if(kind==='creator'){p.services=s.rate?[{name:'UGC video',detail:'Vertical 15–45s · one hook · captions · 1 revision',price:+s.rate,unit:'per video'},{name:'Paid usage window',detail:'Licensed per window — '+((s.usage||[]).join(', ')||'ask me'),price:null,unit:'per window'}]:[];
  p.portfolio=(s.portfolio||[]).filter(x=>x&&x.title);p.completed=pfCompleted('You');p.exp=s.exp||[{role:'Independent UGC creator',org:'Self-employed',dates:'Now',detail:''}]}
 else{p.exp=s.exp||(s.company&&s.company.name?[{role:s.company.role||'Brand partnerships',org:s.company.name,dates:'Now',detail:''}]:[])}
 return p}
function pfStrength(p){const c=p.kind==='creator'?[
  ['Add a headline',!!p.headline,1],['Add your location',!!p.loc,1],['Write an About (2+ sentences)',(p.about||'').length>=80,2],
  ['Pick your niches',(p.niches||[]).length>0,1],['Add skills (3+)',(p.skills||[]).length>=3,2],['Set a starting rate',(p.services||[]).length>0,3],['Feature your work',(p.portfolio||[]).length>0,3]]
 :[['Add a headline',!!p.headline,1],['Add your location',!!p.loc,1],['Write an About',(p.about||'').length>=60,2],['Name your company',!!(p.company&&p.company.name),1],
  ['Describe your company',!!(p.company&&(p.company.about||'').length>=60),2],['Say what you hire for',!!(p.company&&(p.company.hires||[]).length),3],['Share a typical budget',!!(p.company&&p.company.budget),3]];
 const total=c.reduce((s,x)=>s+x[2],0),got=c.reduce((s,x)=>s+(x[1]?x[2]:0),0);const pct=Math.round(got/total*100);
 return {pct:pct,items:c,label:pct>=100?'Complete':pct>=60?'Strong':pct>=30?'Getting there':'Just started',next:(c.find(x=>!x[1])||[])[0]}}

/* ---------- Small renderers ---------- */
const pfAv=(p,sz,fs)=>'<span class="avatar" style="width:'+sz+'px;height:'+sz+'px;background:'+p.bg+';font-size:'+fs+'px">'+esc(p.initials)+'</span>';
const pfLogo=(b,cls)=>'<span class="pf-logo '+(cls||'')+'" style="background:'+b.bg+'">'+esc(b.name.charAt(0))+'</span>';
function pfSec(title,body,opts){opts=opts||{};return '<section class="pf-card pf-sec"'+(opts.id?' id="'+opts.id+'"':'')+'><div class="pf-sec-h">'+title+(opts.sub?'<span class="pf-sec-sub">'+opts.sub+'</span>':'')+(opts.edit?'<button class="pf-edit" title="Edit" aria-label="Edit '+title+'" onclick="editProfile('+opts.edit+')">'+(opts.add?PF_IC.plus:PF_IC.edit)+'</button>':'')+'</div>'+body+'</section>'}
function pfAbout(text){if(!text)return '';const long=text.length>320;return '<div class="pf-about'+(long?' clamp':'')+'" id="pfAbout">'+esc(text)+'</div>'+(long?'<button class="pf-more" onclick="this.previousElementSibling.classList.remove(\'clamp\');this.remove()">…see more</button>':'')}
function pfTrustCard(p,isBrand){const done=isBrand?pfBrandCompleted(p.name).length:(p.completed||[]).length;
 return '<section class="pf-card pf-sec"><h3>Trust &amp; verification</h3>'
 +'<div class="pf-trust"><span class="ti">'+PF_IC.shield+'</span><div><b>'+(isBrand?'Business':'Identity')+' not verified</b><span>Verification isn’t live in this prototype, so no profile shows a verified badge.</span></div></div>'
 +'<div class="pf-trust'+(done?' ok':'')+'"><span class="ti">'+PF_IC.hand+'</span><div><b>'+done+' completed Digital Handshake'+(done===1?'':'s')+'</b><span>Counted only from agreements both sides signed and finished on Creator Hub.</span></div></div>'
 +'<div class="pf-trust"><span class="ti">'+PF_IC.lock+'</span><div><b>Contact details protected</b><span>Email and phone unlock for both sides once a Handshake is signed.</span></div></div>'
 +(isBrand?'<div class="pf-trust"><span class="ti">'+PF_IC.bank+'</span><div><b>Pays creators directly</b><span>Creator Hub tracks payment status. It doesn’t hold funds.</span></div></div>':'')
 +'</section>'}
function pfPeople(excludeId,title){const list=CREATORS.filter(c=>c.id!==excludeId).slice(0,4);
 return '<section class="pf-card pf-sec"><h3>'+(title||'More creators')+'</h3>'+list.map(c=>{const x=CREATOR_EXTRA[c.id]||{};return '<div class="pf-person"><span class="avatar" style="width:44px;height:44px;background:'+pfBg(c)+';font-size:15px">'+pfInitials(c.name)+'</span><div style="min-width:0"><a class="n" href="#/in/'+c.id+'">'+esc(c.full||c.name)+'</a><div class="h">'+esc(x.headline||c.bio)+'</div><button class="pf-btn quiet sm" onclick="pfFollow(\''+c.id+'\',this)">'+(PF_FOLLOW[c.id]?'✓ Following':'+ Follow')+'</button></div></div>'}).join('')+'</section>'}
function pfNet(){try{return JSON.parse(localStorage.getItem('creatorhub.network.v1')||'{}')||{}}catch(e){return {}}}
const PF_NET=Object.assign({conn:{},follow:{}},pfNet());const PF_CONN=PF_NET.conn,PF_FOLLOW=PF_NET.follow;
function pfNetSave(){try{localStorage.setItem('creatorhub.network.v1',JSON.stringify(PF_NET))}catch(e){toast('Couldn’t save: this browser is blocking local storage')}}
function pfConnect(id,btn){if(PF_CONN[id])delete PF_CONN[id];else PF_CONN[id]=1;pfNetSave();if(btn)btn.textContent=PF_CONN[id]?'Pending':'+ Connect';toast(PF_CONN[id]?'Request saved as pending. It is delivered once accounts are live.':'Request withdrawn')}
function pfFollow(id,btn){if(PF_FOLLOW[id])delete PF_FOLLOW[id];else PF_FOLLOW[id]=1;pfNetSave();if(btn)btn.textContent=PF_FOLLOW[id]?'✓ Following':'+ Follow';toast(PF_FOLLOW[id]?'Following':'Unfollowed')}

/* ---------- Person profile (creator or business member) ---------- */
function profileHTML(p){
 const own=!!p.own,creator=p.kind==='creator';const st=own?pfStrength(p):null;
 const cover=p.cover?'<div class="pf-cover"><img src="'+p.cover+'" alt="'+esc(p.coverAlt||'Profile cover')+'"></div>':'<div class="pf-cover short" style="background:var(--deep-ocean)"></div>';
 const orgs=[];if(creator){(p.completed||[]).slice(0,2).forEach(c=>{if(c.brand)orgs.push(c.brand)})}else if(p.company&&p.company.name)orgs.push(p.company.name);
 const B=pfBrands();
 let actions='';
 if(own)actions='<a class="pf-btn primary" href="#/join" onclick="editProfile(1)">'+PF_IC.edit+' Edit profile</a><button class="pf-btn" onclick="editProfile('+(creator?3:2)+')">'+PF_IC.plus+' Add section</button>'+(creator?'<a class="pf-btn quiet" href="#/campaigns">Find deals</a>':'<a class="pf-btn quiet" href="#/brief">Post a deal</a>');
 else if(role==='brand')actions='<button class="pf-btn primary" onclick="messageCreator(\''+p.id+'\')">Message</button><button class="pf-btn" onclick="offerCreator(\''+p.id+'\')">Invite to a deal</button><button class="pf-btn quiet" onclick="pfFollow(\''+p.id+'\',this)">'+(PF_FOLLOW[p.id]?'✓ Following':'+ Follow')+'</button>';
 else actions='<button class="pf-btn primary" onclick="pfConnect(\''+p.id+'\',this)">'+(PF_CONN[p.id]?'Pending':'+ Connect')+'</button><button class="pf-btn quiet" onclick="pfFollow(\''+p.id+'\',this)">'+(PF_FOLLOW[p.id]?'✓ Following':'+ Follow')+'</button>';
 let h='<div class="pf"><div class="pf-main">';
 if(own&&p.demo)h+='<div class="pf-banner"><div><b>This is a placeholder profile</b><p>'+(creator?'Brands search profiles, not inboxes. Add your niches, rates and best work — it takes about 3 minutes.':'Creators choose who to work with by your page. Tell them what you make and what you hire for.')+'</p></div><a class="pf-btn" href="#/join" onclick="editProfile(1)">Build my profile</a></div>';
 h+='<section class="pf-card">'+cover+'<div class="pf-ava" style="background:'+p.bg+'">'+esc(p.initials)+'</div><div class="pf-head"><div style="min-width:0">'
  +'<div class="pf-name">'+esc(p.name)+(p.pron?' <span class="pf-pron">('+esc(p.pron)+')</span>':'')+'</div>'
  +'<div class="pf-headline">'+(p.headline?esc(p.headline):own?'<span class="muted">Add a headline — e.g. “Skincare UGC creator · Natural-light routines”</span>':'')+'</div>'
  +'<div class="pf-meta">'+(p.loc?esc(p.loc)+' · ':'')+'<span>Contact details unlock after a signed Digital Handshake</span></div>'
  +(creator&&(p.niches||[]).length?'<div class="pf-chips">'+p.niches.map(n=>'<span class="pf-chip">'+esc(n)+'</span>').join('')+(p.formats||[]).map(f=>'<span class="pf-chip plain">'+esc(f)+'</span>').join('')+'</div>':'')
  +'<div class="pf-actions">'+actions+'</div></div>'
  +(orgs.length?'<div class="pf-orgs">'+orgs.map(n=>{const b=B[pfSlug(n)]||{name:n,bg:'var(--deep-ocean)'};return '<a class="pf-org" href="'+brandHref(n)+'">'+pfLogo(b)+esc(n)+'</a>'}).join('')+'</div>':'<div></div>')
  +'</div>'
  +(creator&&p.openTo&&(p.services||[]).length?'<div class="pf-open"><span class="dot"></span><div><b>Open to brand deals</b><p>From <b style="display:inline">$'+p.services[0].price+'</b> per video'+(p.turn?' · '+p.turn+'-day turnaround':'')+(p.usage&&p.usage.length?' · Usage windows: '+p.usage.join(', '):'')+'</p>'+(p.views?'<p class="small muted">Median views '+esc(p.views)+' · self-reported, not checked by Creator Hub</p>':'')+'</div></div>':'')
  +(!creator&&p.company&&(p.company.hires||[]).length?'<div class="pf-open"><span class="dot"></span><div><b>Hiring creators</b><p>'+esc(p.company.hires.join(', '))+(p.company.budget?' · '+esc(p.company.budget):'')+'</p></div></div>':'')
  +'</section>';
 // About
 h+=pfSec('About',p.about?pfAbout(p.about)+((p.skills||[]).length?'<div class="pf-toplist">'+PF_IC.gem+'<div><b>Top skills</b><br><span class="muted">'+p.skills.slice(0,5).map(esc).join(' · ')+'</span></div></div>':''):'<div class="pf-empty"><b>Tell people what you do.</b> Two or three sentences on your style, who you work with and what results you deliver.</div>',{edit:own?2:0});
 if(creator){
  // Featured
  const port=p.portfolio||[];
  h+=pfSec('Featured',port.length?'<div class="pf-feat">'+port.slice(0,6).map((it,i)=>{const url=/^https?:\/\/[^\s"'<>]+$/i.test(it.link||'')?it.link:'';return (url?'<a class="pf-tile" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">':'<div class="pf-tile">')+'<div class="m'+(it.img?'':' noimg')+'" style="background:'+(p.bg||'var(--deep-ocean)')+'">'+(it.img?'<img src="'+it.img+'" alt="">':'')+''+(url?'<span class="play">'+PF_IC.play+'</span>':'')+'<span>'+esc(it.title)+'</span></div><div class="c"><b>'+esc(it.title)+'</b>'+esc(it.detail||it.link||'Vertical video')+'</div>'+(url?'</a>':'</div>')}).join('')+'</div>':'<div class="pf-empty"><b>Show your best three videos.</b> Brands decide in seconds — featured work is the first thing they look at.</div>',{edit:own?4:0,add:own});
  // Services
  h+=pfSec('Services &amp; rates',(p.services||[]).length?'<div class="pf-svc">'+p.services.map(s=>'<div class="pf-svc-row"><div><b>'+esc(s.name)+'</b><p>'+esc(s.detail)+'</p></div><div class="pf-price">'+(s.price!=null?'<small>from</small><strong>$'+s.price+'</strong><small>'+esc(s.unit)+'</small>':'<small>'+esc(s.unit)+'</small>')+'</div></div>').join('')+'</div>'
   +'<div class="pf-terms">'+(p.turn?'<span>Turnaround <b>'+p.turn+' days</b></span>':'')+'<span>Payment <b>direct from brand</b></span><span>Revisions <b>1 included</b></span><span>Agreement <b>Digital Handshake</b></span></div>'
   :'<div class="pf-empty"><b>Set a starting rate.</b> Profiles with clear pricing get fewer “what do you charge?” messages and faster offers.</div>',{sub:'Rates set by the creator',edit:own?3:0});
  // Collaborations
  const comp=p.completed||[];
  if(comp.length||!own)h+=pfSec('Collaborations',(comp.length?comp.map(c=>{const b=c.brand?(B[pfSlug(c.brand)]||{name:c.brand,bg:'var(--deep-ocean)'}):null;return '<div class="pf-exp">'+(b?pfLogo(b,'lg'):'<span class="pf-logo lg" style="background:var(--tint-2)"><svg viewBox="0 0 24 24" style="width:22px;height:22px;fill:var(--muted-ink)"><path d="M12.5 3.5l-2.6 2.6 4.6 4.6 1.4-1.4-1.6-1.6 1.2-1.2 3.3 3.3a2 2 0 0 1 0 2.8l-5.7 5.7a2 2 0 0 1-2.8 0l-5.7-5.7a2 2 0 0 1 0-2.8L8.9 5.1a2.8 2.8 0 0 1 3.6-1.6z"/></svg></span>')+'<div><div class="t">'+esc(c.title)+'<span class="pf-flag ok">✓ Completed on Creator Hub</span></div><div class="o">'+(b&&B[pfSlug(c.brand)]?'<a href="'+brandHref(c.brand)+'">'+esc(c.brand)+'</a>':esc(c.brand||'Brand not recorded on this agreement'))+'</div><div class="d">'+esc(c.when||'')+' · Digital Handshake signed by both sides</div></div></div>'}).join(''):'<div class="pf-empty">No completed collaborations on Creator Hub yet. They appear here automatically when both sides finish a Digital Handshake.</div>'),{sub:'From signed Digital Handshakes only'});
 }else if(p.company){
  const b=B[pfSlug(p.company.name)]||{name:p.company.name,bg:'var(--deep-ocean)'};
  h+=pfSec('Company','<div class="pf-exp">'+pfLogo(b,'lg')+'<div style="flex:1"><div class="t"><a href="'+brandHref(p.company.name)+'">'+esc(p.company.name)+'</a></div><div class="o">'+esc([p.company.industry,p.company.size].filter(Boolean).join(' · '))+'</div><div class="d">'+esc(p.company.loc||'')+'</div>'+(p.company.about?'<p>'+esc(p.company.about)+'</p>':'')+'<div style="margin-top:10px"><a class="pf-btn sm" href="'+brandHref(p.company.name)+'">View company page</a></div></div></div>',{edit:own?2:0});
 }
 // Experience
 if((p.exp||[]).length||!own)h+=pfSec('Experience',(p.exp||[]).length?p.exp.map(e=>{const b=B[pfSlug(e.org)];const logo=b?pfLogo(b,'lg'):'<span class="pf-logo lg" style="background:var(--tint-2);color:var(--muted-ink)">'+esc((e.org||'?').charAt(0))+'</span>';return '<div class="pf-exp">'+logo+'<div><div class="t">'+esc(e.role)+'</div><div class="o">'+(b?'<a href="'+brandHref(e.org)+'">'+esc(e.org)+'</a>':esc(e.org))+'</div><div class="d">'+esc(e.dates||'')+'</div>'+(e.detail?'<p>'+esc(e.detail)+'</p>':'')+'</div></div>'}).join(''):'<div class="pf-empty">Add your work history — brands and creators like to see where you’ve been.</div>',{sub:'Self-reported',edit:own?1:0});
 // Skills & languages
 if((p.skills||[]).length)h+=pfSec('Skills','<div class="pf-chips" style="margin-top:0">'+p.skills.map(s=>'<span class="pf-chip plain">'+esc(s)+'</span>').join('')+'</div>'+((p.langs||[]).length?'<p class="small muted" style="margin:14px 0 0"><b style="color:var(--graphite)">Languages</b> · '+p.langs.map(esc).join(' · ')+'</p>':''),{edit:own?2:0});
 // Recommendations
 h+='</div><aside class="pf-rail">';
 if(own){h+='<section class="pf-card pf-sec"><h3>Profile strength <span class="muted" style="margin-left:auto;font-size:13px;font-weight:700">'+st.pct+'%</span></h3><div class="pf-meter"><i style="width:'+st.pct+'%"></i></div><div class="small muted" style="margin-bottom:8px">'+st.label+(st.next?' · Next: '+st.next.toLowerCase():'')+'</div>'
  +st.items.map(it=>'<div class="pf-next'+(it[1]?' done':'')+'"><span class="ck">'+(it[1]?PF_IC.check:'')+'</span><span>'+it[0]+'</span>'+(it[1]?'':'<a href="#/join" onclick="editProfile(1)">Add</a>')+'</div>').join('')+'</section>'}
 h+=pfTrustCard(p,false);
 h+=pfPeople(p.id,own?'Creators to follow':'More creators');
 h+='</aside></div>';
 return h}

/* ---------- Company page ---------- */
function companyHTML(b){
 const deals=CAMPAIGNS.filter(c=>c.brand===b.name);const done=pfBrandCompleted(b.name);
 const own=!!b.mine||(role==='brand'&&b.name==='Fern & Field'&&!pfStore().business);
 let h='<div class="pf"><div class="pf-main"><section class="pf-card"><div class="pf-cover" style="background:var(--deep-ocean)"></div><div class="pf-ava sq" style="background:'+b.bg+'">'+esc(b.name.charAt(0))+'</div><div class="pf-head"><div style="min-width:0">'
  +'<div class="pf-name">'+esc(b.name)+'</div><div class="pf-headline">'+esc(b.tagline||'')+'</div>'
  +'<div class="pf-meta">'+esc([b.industry,b.loc,b.size].filter(Boolean).join(' · '))+'</div>'
  +(b.site?'<div class="pf-meta">'+esc(b.site)+'</div>':'')
  +'<div class="pf-actions">'+(own?'<a class="pf-btn primary" href="#/brief">Post a deal</a><button class="pf-btn" onclick="editProfile(2)">'+PF_IC.edit+' Edit page</button>':'<button class="pf-btn primary" onclick="pfFollow(\'b-'+b.id+'\',this)">'+(PF_FOLLOW['b-'+b.id]?'✓ Following':'+ Follow')+'</button>'+(deals.length?'<a class="pf-btn" href="#/company/'+b.id+'" onclick="document.getElementById(\'pfDeals\').scrollIntoView({behavior:\'smooth\'});return false">View '+deals.length+' open deal'+(deals.length===1?'':'s')+'</a>':''))+'</div>'
  +'</div><div></div></div>'
  +(deals.length?'<div class="pf-open"><span class="dot"></span><div><b>Hiring creators now</b><p>'+deals.length+' open deal'+(deals.length===1?'':'s')+' · '+esc((b.hires||[]).join(', ')||b.industry)+'</p></div></div>':'')
  +'</section>';
 h+=pfSec('About',b.about?pfAbout(b.about)+'<div class="pf-stats" style="margin-top:16px"><div class="pf-stat"><strong>'+deals.length+'</strong><span>open deals</span></div><div class="pf-stat"><strong>'+done.length+'</strong><span>completed on Creator Hub</span></div><div class="pf-stat"><strong>'+deals.reduce((s,c)=>s+(c.apps||0),0)+'</strong><span>applications</span></div></div>':'<div class="pf-empty">Tell creators what you make and how you like to work.</div>',{edit:own?2:0});
 h+=pfSec('Open deals',deals.length?deals.map(c=>'<div class="pf-deal"><div><b>'+esc(c.title)+'</b><div class="d">'+esc(c.deliverables)+' · '+esc(c.budget)+' · Usage '+esc(c.usage)+' · '+c.apps+' applicants</div></div><div class="acts"><button class="pf-btn sm quiet" onclick="boardOpen(\''+c.id+'\')">View deal</button><button class="pf-btn sm primary" onclick="applyToCamp(\''+c.id+'\')">Apply</button></div></div>').join(''):'<div class="pf-empty">No open deals right now. Follow to hear when they post.</div>',{id:'pfDeals'});
 h+=pfSec('Creators they’ve worked with',done.length?done.map(d=>{const c=creatorByName(d.creator);return '<div class="pf-exp"><span class="avatar" style="width:52px;height:52px;background:'+pfBg(c)+';font-size:18px">'+pfInitials(d.creator)+'</span><div><div class="t">'+(c?'<a href="#/in/'+c.id+'">'+esc(c.full)+'</a>':esc(d.creator))+'<span class="pf-flag ok">✓ Completed on Creator Hub</span></div><div class="o">'+esc(d.title)+'</div><div class="d">'+esc(d.when)+'</div></div></div>'}).join(''):'<div class="pf-empty">No completed collaborations on Creator Hub yet. They appear here when both sides finish a Digital Handshake.</div>',{sub:'From signed Digital Handshakes only'});
 const fit=CREATORS.filter(c=>c.niches.some(n=>(b.hires||[]).includes(n)));
 h+='</div><aside class="pf-rail">'+pfTrustCard(b,true);
 if(fit.length)h+='<section class="pf-card pf-sec"><h3>Creators in their niches</h3>'+fit.slice(0,3).map(c=>'<div class="pf-person"><span class="avatar" style="width:44px;height:44px;background:'+pfBg(c)+';font-size:15px">'+pfInitials(c.name)+'</span><div style="min-width:0"><a class="n" href="#/in/'+c.id+'">'+esc(c.full)+'</a><div class="h">'+esc((CREATOR_EXTRA[c.id]||{}).headline||c.bio)+'</div></div></div>').join('')+'</section>';
 h+='</aside></div>';
 return h}

/* ---------- Routing hook ---------- */
function renderCurrentProfile(){const root=document.getElementById('pfRoot');if(!root)return;
 const raw=(location.hash||'').replace(/^#\/?/,'');
 if(raw.indexOf('in/')===0){const c=CREATORS.find(x=>x.id===raw.slice(3));root.innerHTML=c?profileHTML(profileFromCreator(c)):'<div class="pf-card pf-sec"><h2>Profile not found</h2><p><a href="#/creators">Browse creators</a></p></div>';document.title=(c?c.full+' · ':'')+'Creator Hub';return}
 if(raw.indexOf('company/')===0){const b=pfBrands()[raw.slice(8)];root.innerHTML=b?companyHTML(b):'<div class="pf-card pf-sec"><h2>Page not found</h2><p><a href="#/network">Browse brands</a></p></div>';document.title=(b?b.name+' · ':'')+'Creator Hub';return}
 root.innerHTML=profileHTML(ownProfile());document.title='Your profile · Creator Hub'}
function pfSyncAccount(){const s=pfStore()[role==='brand'?'business':'creator'];const has=!!(s&&s.name);const nm=document.getElementById('workspaceName');if(nm&&has)nm.textContent=s.name;const av=document.querySelector('.account-menu .side-user .avatar');if(av)av.textContent=has?pfInitials(s.name):'YO'}
function pfOnRoute(target){pfSyncAccount();if(target==='profile')renderCurrentProfile();if(target==='join')renderJoin();if(target==='feed')renderHomeProfile();if(target!=='profile'&&target!=='join')document.title='Creator Hub'}

/* ---------- Home: profile card ---------- */
function renderHomeProfile(){setTimeout(pfSyncAccount,0);const el=document.getElementById('homeProfile');if(!el)return;
 const kind=role==='brand'?'business':'creator';const s=pfStore()[kind];
 if(!s){el.innerHTML='<div class="card hp-card"><div class="hp-hero"><div><div class="hp-kicker">'+(kind==='creator'?'For creators':'For businesses')+'</div><h2>'+(kind==='creator'?'Show people who you are and what you make':'Introduce the people behind your brand')+'</h2><p>'+(kind==='creator'?'Your story, the things you love making and your favourite work, in one place the community can get to know. About 3 minutes.':'Who you are, what you care about and the creators you have made things with, so the community knows the people behind the name.')+'</p></div><a class="pf-btn primary" href="#/join" onclick="obStart(\''+kind+'\',1)">Create your profile</a></div></div>';return}
 const p=ownProfile(),st=pfStrength(p);
 el.innerHTML='<div class="card hp-card"><div class="hp-me">'+pfAv(p,56,20)+'<div class="who"><a href="#/profile">'+esc(p.name)+'</a><div class="h">'+esc(p.headline||'Add a headline')+'</div><div class="pf-meter"><i style="width:'+st.pct+'%"></i></div><div class="small muted">Profile <b>'+st.pct+'%</b> · '+st.label+(st.next?' · Next: '+st.next.toLowerCase():'')+'</div></div><a class="pf-btn sm" href="#/profile">View profile</a></div></div>'}

/* ============================================================
   ONBOARDING — #/join (also used to edit your profile)
   ============================================================ */
const OB_NICHES=['skincare','beauty','home','lifestyle','tech','gadgets','fitness','food','travel','fashion','parenting','pets'];
const OB_SKILLS=['Hook writing','Voiceover','Scripting','Captioning','Product styling','Before / after','Unboxing','Testing diaries','Natural light','Screen recording','Overhead filming','Editing'];
const OB_FORMATS=['Vertical 9:16','Horizontal 16:9','Voiceover','Face-cam','Captions burned in','Raw + edited'];
const OB_USAGE=['30 days','90 days','6 months','12 months'];
const OB_SIZES=['Just me','2–10 employees','11–50 employees','51–200 employees','200+ employees'];
const OB_STEPS={creator:['Basics','Your work','Services & rates','Portfolio'],business:['Basics','Company','What you hire for','Review']};
let ob=null;
function obStart(kind,step){const s=pfStore()[kind];const base=s?JSON.parse(JSON.stringify(s)):(kind==='business'?{name:'',headline:'',loc:'',about:'',skills:[],company:{name:'',role:'',industry:'',size:'',site:'',loc:'',about:'',hires:[],budget:'',usage:[]}}:{name:'',pron:'',headline:'',loc:'',about:'',niches:[],skills:[],formats:[],rate:'',turn:'',usage:['90 days'],openTo:true,portfolio:[{title:'',link:''},{title:'',link:''},{title:'',link:''}]});
 if(kind==='business'&&!base.company)base.company={hires:[],usage:[]};
 if(kind==='creator'){base.portfolio=base.portfolio||[];while(base.portfolio.length<3)base.portfolio.push({title:'',link:''})}
 ob={kind:kind,step:step||1,d:base,editing:!!s,errors:{}}}
function editProfile(step){obStart(role==='brand'?'business':'creator',step||1);if(location.hash!=='#/join')location.hash='#/join';else renderJoin();return false}
function obGet(path){return path.split('.').reduce((o,k)=>o==null?o:o[k],ob.d)}
function obSetPath(path,v){const ks=path.split('.');let o=ob.d;ks.slice(0,-1).forEach(k=>{if(o[k]==null)o[k]={};o=o[k]});o[ks[ks.length-1]]=v}
function obIn(el){obSetPath(el.dataset.f,el.type==='checkbox'?el.checked:el.value);if(ob.errors[el.dataset.f]){delete ob.errors[el.dataset.f];const w=el.closest('.ob-field');if(w){w.classList.remove('bad');const e=w.querySelector('.err');if(e)e.remove()}}obPreview()}
function obPick(path,v,btn,max){let a=obGet(path)||[];if(a.includes(v))a=a.filter(x=>x!==v);else{if(max&&a.length>=max){toast('Pick up to '+max);return}a=a.concat([v])}obSetPath(path,a);btn.classList.toggle('on',a.includes(v));obPreview()}
function obPort(i,k,el){ob.d.portfolio[i][k]=el.value;obPreview()}
function obSuggestHeadline(){const d=ob.d;let h;if(ob.kind==='creator'){const n=(d.niches||[]).slice(0,2).map(x=>x[0].toUpperCase()+x.slice(1));h=(n.length?n.join(' & '):'Lifestyle')+' UGC creator'+((d.skills||[]).length?' · '+d.skills.slice(0,2).join(', '):' · Short-form video brands can run as ads')}
 else{const c=d.company||{};h=(c.role||'Brand partnerships')+(c.name?' at '+c.name:'')+' · Hiring '+(((c.hires||[]).slice(0,2).join(' & '))||'UGC')+' creators'}
 d.headline=h;const el=document.querySelector('[data-f="headline"]');if(el)el.value=h;obPreview()}
const obF=(label,path,opts)=>{opts=opts||{};const v=obGet(path);const err=ob.errors[path];return '<div class="ob-field'+(err?' bad':'')+'"><label for="ob-'+path+'">'+label+(opts.opt?' <small>(optional)</small>':'')+'</label>'
 +(opts.area?'<textarea id="ob-'+path+'" data-f="'+path+'" oninput="obIn(this)" placeholder="'+esc(opts.ph||'')+'" maxlength="'+(opts.max||1200)+'">'+esc(v||'')+'</textarea>'
 :opts.sel?'<select id="ob-'+path+'" data-f="'+path+'" onchange="obIn(this)"><option value="">Choose…</option>'+opts.sel.map(o=>'<option'+(o===v?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select>'
 :'<input id="ob-'+path+'" data-f="'+path+'" oninput="obIn(this)" value="'+esc(v||'').replace(/"/g,'&quot;')+'" placeholder="'+esc(opts.ph||'').replace(/"/g,'&quot;')+'"'+(opts.type?' type="'+opts.type+'" min="0"':'')+' maxlength="'+(opts.max||120)+'" autocomplete="off">')
 +(opts.extra||'')+(err?'<span class="err">'+err+'</span>':opts.hint?'<span class="hint">'+opts.hint+'</span>':'')+'</div>'};
const obChips=(path,list,max)=>'<div class="ob-pick">'+list.map(x=>'<button type="button" class="'+((obGet(path)||[]).includes(x)?'on':'')+'" onclick="obPick(\''+path+'\',\''+x.replace(/'/g,"\\'")+'\',this,'+(max||0)+')">'+esc(x)+'</button>').join('')+'</div>';
function obStepHTML(){const k=ob.kind,s=ob.step,d=ob.d;
 if(k==='creator'){
  if(s===1)return '<h2>Let’s start with the basics</h2><p class="sub">This is the top of your profile — what brands see first in search.</p>'
   +'<div class="ob-row">'+obF('Full name','name',{ph:'e.g. Jules Ferreira'})+obF('Pronouns','pron',{opt:1,ph:'e.g. she/her',max:20})+'</div>'
   +obF('Headline','headline',{ph:'e.g. Skincare UGC creator · Natural-light routines brands reuse as ads',max:140,hint:'One line: what you make and why brands hire you.',extra:'<button type="button" class="ob-suggest" onclick="obSuggestHeadline()">✦ Suggest one from my niches</button>'})
   +obF('Location','loc',{ph:'City, Country'});
  if(s===2)return '<h2>What do you create?</h2><p class="sub">Niches and skills decide which deals and searches you show up in.</p>'
   +'<div class="ob-field"><label>Niches <small>(up to 4)</small></label>'+obChips('niches',OB_NICHES,4)+'</div>'
   +'<div class="ob-field"><label>Skills <small>(pick 3–5)</small></label>'+obChips('skills',OB_SKILLS,6)+'</div>'
   +'<div class="ob-field"><label>Formats you deliver</label>'+obChips('formats',OB_FORMATS)+'</div>'
   +obF('About','about',{area:1,ph:'Your style, who you work with, and the results brands get. Two or three sentences is plenty.',hint:'Write it like you’d introduce yourself on a call.'});
  if(s===3)return '<h2>Services &amp; rates</h2><p class="sub">You set your own prices. Brands pay you directly — Creator Hub takes no commission.</p>'
   +'<div class="ob-row">'+obF('Starting rate per video (USD)','rate',{type:'number',ph:'e.g. 200',hint:'Your base price for one vertical video.'})+obF('Typical turnaround (days)','turn',{type:'number',ph:'e.g. 5'})+'</div>'
   +'<div class="ob-field"><label>Paid usage windows you offer</label>'+obChips('usage',OB_USAGE)+'<span class="hint">Usage is licensed per window, never “perpetual”. You price each window when you agree an offer.</span></div>'
   +'<label class="ob-toggle"><input type="checkbox" data-f="openTo" onchange="obIn(this)"'+(d.openTo?' checked':'')+'> Show “Open to brand deals” on my profile</label>';
  if(s===4)return '<h2>Feature your best work</h2><p class="sub">Up to three pieces. Brands decide in seconds — lead with the one that performed best.</p>'
   +d.portfolio.slice(0,3).map((p,i)=>'<div class="ob-port"><span class="n">'+(i+1)+'</span><input placeholder="Title — e.g. 30 days with one serum" value="'+esc(p.title||'').replace(/"/g,'&quot;')+'" oninput="obPort('+i+',\'title\',this)" maxlength="80" aria-label="Portfolio '+(i+1)+' title"><input placeholder="Link or short note (optional)" value="'+esc(p.link||'').replace(/"/g,'&quot;')+'" oninput="obPort('+i+',\'link\',this)" maxlength="140" aria-label="Portfolio '+(i+1)+' link"></div>').join('')
   +'<p class="pf-note">Uploading video files isn’t part of the prototype — titles and links show as featured cards on your profile.</p>';
 }else{
  if(s===1)return '<h2>Let’s start with you</h2><p class="sub">Creators see who they’ll actually be working with.</p>'
   +obF('Full name','name',{ph:'e.g. Rafi Daniels'})+'<div class="ob-row">'+obF('Your title','company.role',{ph:'e.g. Brand Partnerships Manager'})+obF('Location','loc',{ph:'City, Country'})+'</div>'
   +obF('Headline','headline',{ph:'e.g. Brand partnerships at Fern & Field · Hiring home & lifestyle creators',max:140,extra:'<button type="button" class="ob-suggest" onclick="obSuggestHeadline()">✦ Suggest one for me</button>'})
   +obF('About you','about',{area:1,opt:1,ph:'How you like to work with creators: briefs, feedback, timelines.'});
  if(s===2)return '<h2>Your company page</h2><p class="sub">This becomes your brand’s page — the place creators check before they apply.</p>'
   +'<div class="ob-row">'+obF('Company name','company.name',{ph:'e.g. Fern & Field'})+obF('Website','company.site',{opt:1,ph:'yourbrand.com'})+'</div>'
   +'<div class="ob-row">'+obF('Industry','company.industry',{ph:'e.g. Home & furniture'})+obF('Company size','company.size',{sel:OB_SIZES})+'</div>'
   +obF('One-line tagline','company.tagline',{opt:1,ph:'e.g. Calm, practical furniture for small homes'})
   +obF('About the company','company.about',{area:1,ph:'What you make, who it’s for, and how you like to work with creators.'});
  if(s===3)return '<h2>What do you hire for?</h2><p class="sub">We use this to show your deals to the right creators.</p>'
   +'<div class="ob-field"><label>Creator niches</label>'+obChips('company.hires',OB_NICHES,5)+'</div>'
   +obF('Typical budget','company.budget',{ph:'e.g. $150–$300 per video',hint:'A range is fine. Creators apply faster when they can see it.'})
   +'<div class="ob-field"><label>Usage windows you usually license</label>'+obChips('company.usage',OB_USAGE)+'</div>'
   +'<div class="pf-toplist">'+PF_IC.bank+'<div><b>Payments go directly to creators.</b><br><span class="muted">Creator Hub tracks what’s owed and when — it doesn’t hold funds.</span></div></div>';
  if(s===4){const p=Object.assign({},d,{kind:'business',own:true});const st=pfStrength(p);return '<h2>Looking good</h2><p class="sub">Here’s what creators will see. You can edit any of this later from your profile.</p>'
   +'<div class="pf-svc">'+[['You',d.name+(d.company&&d.company.role?' · '+d.company.role:'')],['Headline',d.headline],['Company',(d.company||{}).name],['Hiring for',((d.company||{}).hires||[]).join(', ')],['Budget',(d.company||{}).budget]].map(r=>'<div class="pf-svc-row"><div><b>'+r[0]+'</b><p>'+esc(r[1]||'—')+'</p></div></div>').join('')+'</div>'
   +'<p class="small muted" style="margin-top:14px">Profile strength <b>'+st.pct+'%</b></p>'}
 }return ''}
function obPreview(){const el=document.getElementById('obPreview');if(!el||!ob)return;const d=ob.d,k=ob.kind;
 const p=Object.assign({},d,{kind:k,own:true});if(k==='creator'){p.services=d.rate?[{price:+d.rate}]:[];p.portfolio=(d.portfolio||[]).filter(x=>x.title)}
 const st=pfStrength(p);const name=d.name||'Your name';
 el.innerHTML='<div class="lbl">Live preview</div><div class="pf-card"><div class="cv" style="background:var(--deep-ocean)"></div><div class="av'+(k==='business'&&false?' sq':'')+'">'+esc(pfInitials(name))+'</div><div class="bd"><div class="nm">'+esc(name)+(d.pron?' <span class="pf-pron">('+esc(d.pron)+')</span>':'')+'</div>'
  +'<div class="hl">'+(d.headline?esc(d.headline):'<span class="ph">Your headline appears here</span>')+'</div><div class="lc">'+esc(d.loc||'Location')+'</div>'
  +(k==='creator'&&(d.niches||[]).length?'<div class="pf-chips">'+d.niches.map(n=>'<span class="pf-chip">'+esc(n)+'</span>').join('')+'</div>':'')
  +(k==='business'&&d.company&&d.company.name?'<div class="pf-org" style="margin-top:12px"><span class="pf-logo" style="background:var(--deep-ocean)">'+esc(d.company.name.charAt(0))+'</span>'+esc(d.company.name)+'</div>':'')
  +(k==='creator'?'<div class="rate"><span>Starting rate</span><span><b>'+(d.rate?'$'+esc(d.rate):'—')+'</b> / video</span></div>':(d.company&&d.company.budget?'<div class="rate"><span>Typical budget</span><span><b style="font-size:15px">'+esc(d.company.budget)+'</b></span></div>':''))
  +'</div></div><div class="pf-card ob-strength"><b>Profile strength · '+st.pct+'%</b><div class="pf-meter"><i style="width:'+st.pct+'%"></i></div><div class="small muted">'+(st.next?'Next: '+st.next.toLowerCase():'Everything brands look for is filled in.')+'</div></div>'}
function obValidate(){const d=ob.d,e={};if(ob.step===1){if(!(d.name||'').trim())e.name='Add your name so people know who they’re working with.';if(!(d.headline||'').trim())e.headline='A headline is the first line people read — add one, or use the suggestion.'}
 if(ob.kind==='creator'&&ob.step===3&&d.rate!==''&&d.rate!=null&&(+d.rate<0||isNaN(+d.rate)))e.rate='Enter a number, e.g. 200.';
 if(ob.kind==='business'&&ob.step===2&&!((d.company||{}).name||'').trim())e['company.name']='Add your company name — it becomes your company page.';
 ob.errors=e;return !Object.keys(e).length}
function obGo(delta){if(delta>0&&!obValidate()){renderJoin();const f=document.querySelector('.ob-field.bad input,.ob-field.bad textarea');if(f)f.focus();return}
 const n=ob.step+delta;if(n<1){ob=null;renderJoin();return}if(n>4){obPublish();return}ob.step=n;renderJoin();window.scrollTo({top:0,behavior:'smooth'})}
function obPublish(){const all=pfStore();const d=JSON.parse(JSON.stringify(ob.d));
 if(ob.kind==='creator'){d.portfolio=(d.portfolio||[]).filter(p=>p.title).map(p=>({title:String(p.title).trim().slice(0,80),link:String(p.link||'').trim().slice(0,140),detail:p.link?'':'Vertical video'}));d.rate=d.rate?Math.max(0,Math.round(+d.rate)):'';d.turn=d.turn?Math.max(1,Math.round(+d.turn)):''}
 all[ob.kind]=d;pfSave(all);const kind=ob.kind,was=ob.editing;ob=null;
 if((kind==='business')!==(role==='brand'))setRole(kind==='business'?'brand':'creator',true);
 const nm=document.getElementById('workspaceName');if(nm)nm.textContent=d.name;
 location.hash='#/profile';toast(was?'Profile updated':'Your profile is live — welcome to Creator Hub')}
function obReset(){const all=pfStore();delete all[role==='brand'?'business':'creator'];pfSave(all);renderCurrentProfile();renderHomeProfile();toast('Profile reset to the demo placeholder')}
function renderJoin(){const root=document.getElementById('joinRoot');if(!root)return;document.title='Join Creator Hub';
 if(!ob){const show=['jules','tara','dev'].map(id=>{const c=CREATORS.find(x=>x.id===id),x=CREATOR_EXTRA[id];return '<a class="ob-mini" href="#/in/'+id+'"><div class="cv">'+(CF_IMGS[id]?'<img src="'+CF_IMGS[id]+'" alt="">':'')+'</div><div class="av" style="background:'+pfBg(c)+'">'+pfInitials(c.name)+'</div><div class="bd"><div class="nm">'+esc(c.full)+'</div><div class="hl">'+esc(x.headline)+'</div><div class="rt">From <b>$'+c.rate+'</b> / video · '+esc(x.loc)+'</div></div></a>'}).join('');
  root.innerHTML='<div class="ob"><div class="ob-hero"><div class="ob-kicker">Creator Hub</div><h1>Find work. Build relationships. <em>Run your business.</em></h1><p class="lead">The professional network for UGC creators and the brands that hire them. One profile, real collaborations, clear agreements.</p><div class="ob-pillars"><span>Professional profiles</span><span>Brand deals</span><span>Digital Handshake agreements</span><span>No creator commission</span></div></div>'
  +'<div class="ob-roles"><button class="ob-role" onclick="obStart(\'creator\',1);renderJoin()"><span class="ic">'+PF_IC.cam+'</span><h3>I’m a creator</h3><p>Build a profile that does the pitching for you.</p><ul><li>Headline, niches and rates in one place</li><li>Feature your best videos</li><li>Get found by brands hiring in your niche</li></ul><span class="go">Create creator profile →</span></button>'
  +'<button class="ob-role" onclick="obStart(\'business\',1);renderJoin()"><span class="ic">'+PF_IC.brief+'</span><h3>I hire creators</h3><p>Set up your company page and start posting deals.</p><ul><li>A company page creators trust</li><li>Post deals with clear usage windows</li><li>Pay creators directly — no middleman</li></ul><span class="go">Create business profile →</span></button></div>'
  +'<div class="ob-show"><h2>Profiles on Creator Hub</h2><div class="ob-showgrid">'+show+'</div><p class="ob-fine">Prototype — every person, brand and rate shown is fictional demo data. Your profile is saved only in this browser.</p></div></div>';return}
 const steps=OB_STEPS[ob.kind];
 root.innerHTML='<div class="ob"><div class="ob-steps">'+steps.map((t,i)=>'<div class="ob-step'+(i+1===ob.step?' on':i+1<ob.step?' done':'')+'"><i></i>'+(i+1)+'. '+t+'</div>').join('')+'</div>'
  +'<div class="ob-wiz"><div class="pf-card ob-form">'+obStepHTML()
  +'<div class="ob-nav"><button class="pf-btn quiet" onclick="obGo(-1)">'+(ob.step===1?(ob.editing?'Cancel':'Back'):'Back')+'</button><span class="sp"></span>'+(ob.step<4&&ob.step>1?'<button class="pf-more" style="margin:0 8px 0 0" onclick="ob.step=4;renderJoin()">Skip for now</button>':'')+'<button class="pf-btn primary" onclick="obGo(1)">'+(ob.step===4?(ob.editing?'Save changes':'Publish profile'):'Continue')+'</button></div>'
  +'</div><aside class="ob-prev" id="obPreview"></aside></div></div>';
  obPreview()}

/* Link a post author to their profile or company page; unknown authors stay plain text. */
function authorHref(a){if(!a)return '';if(a.name==='You')return '#/profile';const c=creatorByName(a.name);if(c)return '#/in/'+c.id;if(CAMPAIGNS.some(x=>x.brand===a.name))return brandHref(a.name);return ''}
function authorLink(a,cls,inner){const h=authorHref(a);return h?'<a class="'+cls+'" href="'+h+'">'+inner+'</a>':'<span class="'+cls+'">'+inner+'</span>'}
