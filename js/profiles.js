/* ============================================================

   PROFILES — one profile model for creators, businesses and you.

   Routes: #/profile (you), #/in/<creator>, #/company/<brand>, #/join (create / edit your profile)

   Trust rule: nothing here claims verification. "On CreatorsHire" collaboration records come only
   from completed Digital Handshakes in this session (DONE). Everything else is labelled self-reported.

   Identity rule (P0-8): the signed-in user's real name, brand/company and location come from
   the signed-in session (Supabase user_metadata, via the app state the app shell passes in —
   see pfAuthUser / pfIdentity). Nothing in this file hardcodes "Demo Brand", "Demo Creator" or
   "You (Demo Brand Manager)" as the signed-in user. Fern & Field appears ONLY as a separate
   sample brand in BRAND_EXTRA seed data, never as the user. Avatar initials are derived from
   the signed-in name (first + last name, so Hanumantha Rao Bathini is HB), never "YO".

   ============================================================ */

/* HTML-escape helper. This file renders its own markup (profile pages, company
   pages, onboarding) and must not depend on the shell's scoped esc(): without
   this, every profile render throws ReferenceError and the shell silently
   falls back to its plain card. Same implementation as js/app.js / cc-ui.js. */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* Cover images per creator id, and their alt text. The rebuild ships no cover
   image assets, so both maps are empty: profileFromCreator / ownProfile fall
   back to the Deep Ocean cover block (profileHTML), and the join-page creator
   previews render the avatar only. These MUST exist as globals: profileFromCreator
   reads them bare, and without a definition every #/in/<creator> page (and the
   own business profile and #/join previews) threw ReferenceError and fell back
   to the plain card. */
var CF_IMGS = {};
var CF_ALTS = {};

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

/* Initials are first + LAST name, so "Hanumantha Rao Bathini" is HB (not HR).
   Single names give one letter; no name gives "?". Never a hardcoded "YO". */
function pfInitials(n){const w=String(n||'').replace(/\(.*?\)/g,'').split(/[\s·]+/).filter(x=>/[A-Za-z]/.test(x)).map(x=>x.replace(/[^A-Za-z]/g,'')[0]||'').filter(Boolean);if(!w.length)return '?';return (w[0]+(w.length>1?w[w.length-1]:'')).toUpperCase()}

/* ---------- Signed-in identity (P0-8) ----------
   The app shell passes the signed-in user into app state; Supabase also keeps a
   cached session in localStorage (sb-<ref>-auth-token). Read synchronously from
   both, in that order. user_metadata fields collected at signup: name, brand/company,
   role, location. Returns the raw user object or null when nobody is signed in. */
function pfAuthUser(){
 var cands=[
  window.AppState&&(window.AppState.user||(window.AppState.session&&window.AppState.session.user)),
  window.CH_USER,window.__CH_USER,window.currentUser,
  window.CH&&window.CH.user
 ];
 for(var i=0;i<cands.length;i++){if(cands[i])return cands[i]}
 try{
  var keys=[];for(var k=0;k<localStorage.length;k++)keys.push(localStorage.key(k));
  keys.sort();
  for(var j=0;j<keys.length;j++){
   if(/^sb-.*-auth-token$/.test(keys[j])){
    try{var s=JSON.parse(localStorage.getItem(keys[j])||'null');var u=s&&(s.user||(s.currentSession&&s.currentSession.user));if(u)return u}catch(e){}
   }
  }
  /* No fallback to the old 'creatorhub.auth.user' cache: it is unscoped and
     goes stale on sign-out, so it could resurrect the previous account's
     identity. A signed-in user always has a live sb-*-auth-token (Supabase
     persistSession) or an AppState user, both checked above. */
 }catch(e){}
 return null;
}

/* Normalised signed-in identity: {name, company, location, role, title, email} or null.
   role is 'business' | 'creator' | '' — never a demo label. */
function pfIdentity(){
 var u=pfAuthUser();if(!u)return null;
 var m=u.user_metadata||u.metadata||{};
 function pick(){for(var i=0;i<arguments.length;i++){var v=arguments[i];if(v!=null&&String(v).trim())return String(v).trim()}return ''}
 var loc=pick(m.location)||[pick(m.city),pick(m.country)].filter(Boolean).join(', ');
 var rawRole=pick(m.role,m.user_role,m.account_type,u.role).toLowerCase();
 var role=rawRole==='brand'||rawRole==='business'?'business':rawRole==='creator'?'creator':'';
 var title=pick(m.job_title,m.title);
 if(title&&(title.toLowerCase()==='brand'||title.toLowerCase()==='creator'||title.toLowerCase()==='business'))title='';
 return {
  name:pick(m.full_name,m.name,m.display_name,u.name,u.display_name),
  company:pick(m.company_name,m.company,m.brand_name,m.brand,m.business_name,m.organization),
  location:loc,
  role:role,
  title:title,
  email:pick(u.email,m.email)
 };
}

function pfSignedInName(){var id=pfIdentity();return id?id.name:''}
function pfCreatorName(){return pfSignedInName()}

/* The signed-in business's real brand/company name. Never "Demo Brand": when nothing
   is known it returns '' and callers fall back to the person's name or hide the slot.
   (market.js's businessName() is a separate worker's fix; this is the profiles-side source.) */
function pfBusinessName(){
 var id=pfIdentity();
 if(id&&id.company)return id.company;
 var b=(pfStore().business||{}).company;
 if(b&&b.name)return b.name;
 return '';
}

/* Applicant avatar backgrounds (P0-5): Leo M. and unknown applicants --aqua-600,
   Ruth A. --aqua-800. Tokens live in css/tokens.css; this only references them. */
function pfApplicantBg(name){
 var n=String(name||'').trim().toLowerCase();
 if(n==='ruth a.'||n==='ruth a'||n.indexOf('ruth')===0)return 'var(--aqua-800)';
 return 'var(--aqua-600)';
}

window.pfIdentity=pfIdentity;
window.pfSignedInName=pfSignedInName;
window.pfCreatorName=pfCreatorName;
window.pfBusinessName=pfBusinessName;
window.pfApplicantBg=pfApplicantBg;

/* Per-account storage keys (Dec 3): the profile store and the network store
   are namespaced by the signed-in user's Supabase id, so two accounts on the
   same device never read or overwrite each other's profiles, follows or
   connections. Signed out, the 'anon' namespace is used — never the old
   device-wide shared keys ('creatorhub.profile.v1' /
   'creatorhub.network.v1'), which are left unread and orphaned. Same scheme
   as the shell's creatorhub.u.<uid>.<suffix> keys. */
function pfUid(){var u=pfAuthUser();return (u&&u.id)?String(u.id):'anon'}
function pfStoreKey(){return 'creatorhub.u.'+pfUid()+'.profile.v1'}
function pfNetKey(){return 'creatorhub.u.'+pfUid()+'.network.v1'}
window.pfStoreKey=pfStoreKey;window.pfNetKey=pfNetKey;

function pfStore(){try{return JSON.parse(localStorage.getItem(pfStoreKey())||'{}')||{}}catch(e){return {}}}

function pfSave(all){try{localStorage.setItem(pfStoreKey(),JSON.stringify(all))}catch(e){}}

/* ---------- Demo profile detail (fictional, matches the CREATORS list) ---------- */

const CREATOR_EXTRA={

 jules:{loc:'Lisbon, Portugal',pron:'she/her',headline:'Skincare & beauty UGC creator, Natural-light routines brands reuse as ads',

  about:'I make skincare videos that feel like a friend showing you their shelf — natural light, one product, one honest result.\n\nMost of my work is structured as day 1 / day 7 / day 30 diaries, cut into 3-second hooks your media team can test. I script with you, film in my bathroom studio and deliver captions burned in.',

  skills:['Skincare routines','Hook writing','Voiceover','Captioning','Testing diaries'],langs:['English','Portuguese'],formats:['Vertical 9:16','Voiceover','Captions burned in'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Short-form skincare and beauty content for DTC brands. Scripts, filming, edit and hook variants.'},{role:'Skincare advisor',org:'Clínica Lumi',dates:'2018 – 2022',detail:'Consultations and routine building for sensitive-skin clients — the reason my videos explain the why, not just the how.'}],

  },

 tara:{loc:'Leeds, United Kingdom',pron:'she/her',headline:'Home & lifestyle creator, Calm shelf resets, desk setups and small-space storage',

  about:'Quiet, tidy, satisfying home videos — no shouting, no jump cuts every half second.\n\nI film resets in real rooms with real clutter, so the before/after lands. Warm voiceover, natural light, and a pace that keeps people watching to the end.',

  skills:['Home organisation','Before / after','Voiceover','Product styling','Natural light'],langs:['English'],formats:['Vertical 9:16','Voiceover','Before / after'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2021 – present',detail:'Home, storage and lifestyle content for furniture and homeware brands.'},{role:'Visual merchandiser',org:'Hearth & Co stores',dates:'2016 – 2021',detail:'Window and shelf styling across six stores.'}],

  },

 dev:{loc:'Austin, Texas',pron:'he/him',headline:'Tech & gadget reviewer, Honest unboxings and week-later follow-ups in tabletop 4K',

  about:'Straight-talking gadget reviews. I unbox on camera, then live with the product for a week and tell people what actually held up.\n\nBrands use my follow-ups because they answer the objections real buyers have.',

  skills:['Product reviews','Tabletop 4K','Unboxing','Scripting','Long-term testing'],langs:['English','Hindi'],formats:['Vertical 9:16','Horizontal 16:9','Tabletop'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2020 – present',detail:'Unboxings, reviews and explainer content for consumer electronics.'},{role:'Support engineer',org:'Lumen Devices',dates:'2016 – 2020',detail:'Hardware troubleshooting — now the reason my reviews catch what spec sheets miss.'}],

  },

 maya:{loc:'San Diego, California',pron:'she/her',headline:'Fitness & recovery creator, Real home workouts filmed at 6am light',

  about:'Home-workout and recovery gear, tested in real sessions — no studio, no perfect lighting rig.\n\nI show the sweat, the setup and the after, so viewers can picture the product in their own routine.',

  skills:['Home workouts','Recovery gear','Real-time sessions','Voiceover'],langs:['English','Spanish'],formats:['Vertical 9:16','Raw + edited'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Fitness equipment and wellness content.'},{role:'Personal trainer',org:'Coastline Fitness',dates:'2017 – 2022',detail:'One-to-one and small-group training.'}],

  },

 luis:{loc:'Mexico City, Mexico',pron:'he/him',headline:'Food creator, 90-second weeknight meals, overhead + face-cam',

  about:'Fast weeknight cooking for people who are tired at 7pm. Ingredients on screen, overhead shots, and a face-cam reaction at the end that sells the bite.',

  skills:['Recipe development','Overhead filming','Food styling','Scripting'],langs:['Spanish','English'],formats:['Vertical 9:16','Overhead'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Recipe and kitchen-product content.'},{role:'Line cook',org:'Casa Verde',dates:'2015 – 2021',detail:'Seven years on the line before moving the kitchen to camera.'}],

  },

 priya:{loc:'Toronto, Canada',pron:'she/her',headline:'Sensitive-skin testing diaries, Day 1 / 7 / 30 structure brands reuse for ads',

  about:'I test skincare on sensitive skin and document it properly: day 1, day 7, day 30. Brands reuse the structure for ads because the proof is built in.',

  skills:['Testing diaries','Sensitive skin','Hook writing','Captioning'],langs:['English','Hindi','Punjabi'],formats:['Vertical 9:16','Diary series'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2021 – present',detail:'Skincare testing content for beauty brands.'},{role:'Lab technician',org:'Northline Cosmetics',dates:'2017 – 2021',detail:'Stability and patch testing.'}],

  },

 sam:{loc:'Manchester, United Kingdom',pron:'he/him',headline:'App & SaaS explainer creator, Screen + face walkthroughs with tight scripts',

  about:'I turn product onboarding into 30-second videos people finish. Screen recording plus face-cam, tight scripts and fast, clean cuts.',

  skills:['App walkthroughs','Screen recording','Scripting','Motion captions'],langs:['English'],formats:['Vertical 9:16','Screen + face'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'App and SaaS explainer content.'},{role:'Product marketing associate',org:'Brightdesk',dates:'2019 – 2022',detail:'Launch videos and onboarding guides.'}],

  },

 nora:{loc:'Stockholm, Sweden',pron:'she/her',headline:'Small-apartment systems, Storage, routines and calm before/afters',

  about:'Small spaces, big systems. I film storage and routine content in a 12m² studio, so every product has to earn its place.',

  skills:['Small-space storage','Routines','Before / after','Natural light'],langs:['Swedish','English'],formats:['Vertical 9:16','Before / after'],

  exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'2022 – present',detail:'Home systems and fitness-at-home content.'},{role:'Interior design assistant',org:'Studio Ljus',dates:'2018 – 2022',detail:'Residential projects under 40m².'}],

  }

};

/* Sample work and earlier partnerships for the fictional demo creators. Paid = made for a
   brand; Spec = made on the creator's own time to show a style. Results are the creator's
   own words, never numbers CreatorsHire measured. Brands here are fictional and are not
   CreatorsHire accounts, so they never count as completed collaborations. */
const CREATOR_WORK={
 jules:{work:[{type:'paid',brand:'Tidewell Skin',format:'Vertical 9:16',result:'Brand ran the day-7 hook as a paid ad'},{type:'spec',format:'Vertical 9:16',result:'Made to show the 30-second shelf format'}],
  partners:[{brand:'Tidewell Skin',what:'Day 1 / 7 / 30 serum diary, 3 hook variants',year:'2025',result:'Rebooked for a second product'},{brand:'Basin & Bloom',what:'Cleanser routine, voiceover and captions',year:'2024',result:'Used on the product page'}]},
 tara:{work:[{type:'paid',brand:'Oakline Home',format:'Before / after',result:'Used in the brand’s spring storage campaign'},{type:'spec',format:'Vertical 9:16',result:'Filmed in a real rented flat, no set'}],
  partners:[{brand:'Oakline Home',what:'Desk and shelf reset series, 4 videos',year:'2025',result:'Rebooked for the autumn range'},{brand:'Linen Lane',what:'Bedroom refresh, voiceover',year:'2024',result:''}]},
 dev:{work:[{type:'paid',brand:'Pulse Supply',format:'Tabletop 4K',result:'Brand reused the week-later verdict in retargeting'},{type:'spec',format:'Vertical 9:16',result:'Shows the 7-day test structure'}],
  partners:[{brand:'Pulse Supply',what:'Charger unboxing and 7-day follow-up',year:'2025',result:'Rebooked for two more products'},{brand:'Arc Audio',what:'Earbuds review, horizontal cut for YouTube',year:'2024',result:''}]},
 maya:{work:[{type:'paid',brand:'Stride Bands',format:'Raw + edited',result:'Raw takes licensed for 90 days'},{type:'spec',format:'Vertical 9:16',result:''}],
  partners:[{brand:'Stride Bands',what:'Mobility flow with resistance bands',year:'2025',result:'Licensed for 90 days of paid usage'}]},
 luis:{work:[{type:'spec',format:'Overhead',result:'Shows the overhead + face-cam format'},{type:'paid',brand:'Verde Pantry',format:'Vertical 9:16',result:'Posted on the brand’s own channel'}],
  partners:[{brand:'Verde Pantry',what:'Three 90-second weeknight recipes',year:'2025',result:''}]},
 priya:{work:[{type:'paid',brand:'Calm Derm',format:'Diary series',result:'Structure reused for the brand’s ad tests'},{type:'spec',format:'Vertical 9:16',result:''}],
  partners:[{brand:'Calm Derm',what:'30-day sensitive-skin diary',year:'2025',result:'Rebooked for a moisturiser launch'}]},
 sam:{work:[{type:'paid',brand:'Loop Notes',format:'Screen + face',result:'Used in the app’s onboarding emails'},{type:'spec',format:'Vertical 9:16',result:''}],
  partners:[{brand:'Loop Notes',what:'30-second onboarding walkthrough',year:'2025',result:''}]},
 nora:{work:[{type:'spec',format:'Before / after',result:'Filmed in a 12m² studio'},{type:'paid',brand:'Fjell Storage',format:'Vertical 9:16',result:''}],
  partners:[{brand:'Fjell Storage',what:'Small-apartment storage reset',year:'2024',result:''}]}
};

/* A signup can store the email as the display name. An email is contact detail, which
   stays private until a Handshake is signed, so it is never shown as a profile name. */
function pfCleanName(n){n=String(n||'').trim();return /@/.test(n)?'':n}

/* "3 days", "3" or 3 → "3-day turnaround" text. */
function pfTurn(t){const n=parseInt(t,10);return n>0?n+'-day':''}

const PF_TYPE={paid:'Paid',spec:'Spec'};

/* Sample brands (fictional seed data). Fern & Field is one sample brand among six here —
   it is never the signed-in user; the user's own company comes from pfIdentity()/pfStore(). */
const BRAND_EXTRA={

 'fern-and-field':{bg:'var(--strong)',tagline:'Calm, practical furniture for small homes',industry:'Home & furniture',loc:'Memphis, Tennessee',size:'51–200 employees',site:'fernandfield.test',about:'Fern & Field makes practical storage and entryway furniture for small homes. We work with creators who film real rooms, and we price usage windows up front so every creator knows exactly what their work is licensed for.',hires:['home','lifestyle']},

 'glowlab':{bg:'var(--strong)',tagline:'Clinical skincare, explained honestly',industry:'Skincare & beauty',loc:'Los Angeles, California',size:'11–50 employees',site:'glowlab.test',about:'GlowLab makes vitamin C and barrier-repair skincare. Our creator program runs on 30-day diaries: real skin, real timelines, no filters.',hires:['skincare','beauty']},

 'northpeak':{bg:'var(--strong)',tagline:'Travel gear that survives the trip',industry:'Consumer electronics',loc:'Denver, Colorado',size:'11–50 employees',site:'northpeak.test',about:'NorthPeak designs compact travel electronics. We look for reviewers who test for a week, not a minute.',hires:['tech','gadgets']},

 'formfit':{bg:'var(--strong)',tagline:'Home workout gear that lasts',industry:'Fitness & wellness',loc:'Phoenix, Arizona',size:'2–10 employees',site:'formfit.test',about:'FormFit makes resistance bands and recovery tools. New on CreatorsHire — our first campaigns are live.',hires:['fitness','lifestyle']},

 'saffron-and-co':{bg:'var(--strong)',tagline:'Spices for fast weeknight cooking',industry:'Food & drink',loc:'Chicago, Illinois',size:'11–50 employees',site:'saffronandco.test',about:'Saffron & Co blends spices for 15-minute meals. We hire food creators who cook fast and film overhead.',hires:['food']},

 'habitual':{bg:'var(--strong)',tagline:'The habit app that keeps it simple',industry:'Software',loc:'Remote',size:'11–50 employees',site:'habitual.test',about:'Habitual is a habit-tracking app. We hire creators who can explain onboarding in 30 seconds.',hires:['tech','gadgets']}

};

function pfBrands(){const out={};CAMPAIGNS.forEach(c=>{const id=pfSlug(c.brand);if(!out[id])out[id]=Object.assign({id:id,name:c.brand},BRAND_EXTRA[id]||{bg:'var(--strong)',tagline:'',industry:c.niche,loc:'',size:'',site:'',about:'',hires:[]})});

 const mine=(pfStore().business||{}).company;if(mine&&mine.name){const id=pfSlug(mine.name);out[id]=Object.assign({},out[id]||{},{id:id,name:mine.name,bg:'var(--strong)',tagline:mine.tagline||'',industry:mine.industry||'',loc:mine.loc||'',size:mine.size||'',site:mine.site||'',about:mine.about||'',hires:mine.hires||[],mine:true})}

 /* A signed-in business's company from signup metadata is their page too, even
    before they finish the #/join wizard. */
 const idc=pfIdentity();if(idc&&idc.company){const cid=pfSlug(idc.company);if(!out[cid])out[cid]={id:cid,name:idc.company,bg:'var(--strong)',tagline:'',industry:'',loc:idc.location||'',size:'',site:'',about:'',hires:[],mine:true};else out[cid].mine=true}

 return out}

/* Creator avatar color comes from the shared CREATORS data (palette colors only). */
function pfBg(c){return (c&&c.grad)||'var(--muted-teal)'}

function brandHref(name){return '#/company/'+pfSlug(name)}

function creatorByName(n){return CREATORS.find(c=>c.name===n)}

/* Completed collaborations come only from finished Digital Handshakes (DONE). */
function pfCompleted(name){return DONE.filter(d=>d.c===name).map(d=>{const parts=d.t.split(' — ');return {title:parts[0],brand:parts[1]||'',when:(d.f.split(',')[1]||'').trim()}})}

function pfBrandCompleted(brand){return DONE.filter(d=>(d.t.split(' — ')[1]||'')===brand).map(d=>({title:d.t.split(' — ')[0],creator:d.c,when:(d.f.split(',')[1]||'').trim()}))}

function creatorServices(c){return [
 {name:'UGC video',detail:'Vertical 15–45s, one hook, captions, 1 revision',price:c.rate,unit:'per video'},
 {name:'Extra hook variations',detail:'Alternate first 3 seconds for ad testing',price:Math.round(c.rate*0.2/5)*5,unit:'per hook'},
 {name:'Raw footage',detail:'All usable takes, ungraded',price:75,unit:'flat'},
 {name:'Paid usage window',detail:'Licensed per window — 30, 90, 180 or 365 days. Priced per window in each offer.',price:null,unit:'per window'}]}

/* ---------- The profile shape everything renders from ---------- */

function profileFromCreator(c){const x=CREATOR_EXTRA[c.id]||{};return {kind:'creator',id:c.id,name:c.full||c.name,short:c.name,initials:pfInitials(c.name),bg:pfBg(c),cover:CF_IMGS[c.id]||null,coverAlt:CF_ALTS[c.id]||'',

 pron:x.pron||'',headline:x.headline||c.bio,loc:x.loc||'',about:x.about||c.bio,niches:c.niches,skills:x.skills||[],langs:x.langs||[],formats:x.formats||[],

 services:creatorServices(c),turn:c.turn,usage:['30 days','90 days','6 months','12 months'],openTo:true,views:c.views,

 portfolio:c.clips.map((t,i)=>Object.assign({title:t,img:i===0?CF_IMGS[c.id]:null},((CREATOR_WORK[c.id]||{}).work||[])[i]||{})),

 partners:(CREATOR_WORK[c.id]||{}).partners||[],exp:x.exp||[],completed:pfCompleted(c.name)}}

/* Your own profile, prefilled from the signed-in session (P0-8). A signed-in user who
   gave name / brand / location at signup never sees a blank 0% profile: those fields
   are already filled. No fabricated history, no demo identity, no "YO" initials.
   anonymous=true only when nobody is signed in and nothing is stored. */
function defaultOwn(kind){
 const id=pfIdentity();
 if(kind==='business'){
  const co=id&&id.company?id.company:'';
  return {kind:'business',own:true,name:(id&&id.name)||'',initials:pfInitials(id&&id.name),bg:'var(--muted-teal)',cover:CF_IMGS.dev,coverAlt:CF_ALTS.dev,
   headline:co?('Brand partnerships at '+co+', Hiring UGC creators'):'',
   loc:(id&&id.location)||'',
   about:'',
   company:{name:co,role:(id&&id.title)||'',industry:'',size:'',site:'',loc:(id&&id.location)||'',about:'',hires:[],budget:'',usage:[]},
   skills:[],exp:[],anonymous:!id};
 }
 return {kind:'creator',own:true,name:(id&&id.name)||'',initials:pfInitials(id&&id.name),bg:'var(--muted-teal)',headline:'',loc:(id&&id.location)||'',about:'',niches:[],skills:[],formats:[],services:[],usage:[],portfolio:[],exp:[],openTo:true,anonymous:!id}
}

function ownProfile(){const kind=role==='brand'?'business':'creator';const s=pfStore()[kind];if(!s)return defaultOwn(kind);

 const p=Object.assign({},s,{kind:kind,own:true,initials:pfInitials(s.name),bg:'var(--muted-teal)'});

 /* Prefill blanks from signup metadata; never overwrite what the user already saved. */
 const id=pfIdentity();
 if(id){
  if(!p.name&&id.name)p.name=id.name;
  p.name=pfCleanName(p.name);
  if(!p.loc&&id.location)p.loc=id.location;
  if(kind==='business'){
   p.company=p.company||{};
   if(!p.company.name&&id.company)p.company.name=id.company;
   if(!p.company.loc&&id.location)p.company.loc=id.location;
   if(!p.company.role&&id.title)p.company.role=id.title;
  }
  p.initials=pfInitials(p.name);
 }

 if(kind==='creator'){p.services=s.rate?[{name:'UGC video',detail:'Vertical 15–45s, one hook, captions, 1 revision',price:+s.rate,unit:'per video'},{name:'Paid usage window',detail:'Licensed per window — '+((s.usage||[]).join(', ')||'ask me'),price:null,unit:'per window'}]:[];

  p.portfolio=(s.portfolio||[]).filter(x=>x&&x.title);p.partners=(s.partners||[]).filter(x=>x&&x.brand);p.completed=pfCompleted(p.name||'');p.expOwn=!!(s.exp&&s.exp.length);p.exp=p.expOwn?s.exp:[{role:'Independent UGC creator',org:'Self-employed',dates:'Now',detail:''}]}

 else{p.exp=s.exp||(s.company&&s.company.name?[{role:s.company.role||'Brand partnerships',org:s.company.name,dates:'Now',detail:''}]:[])}

 return p}

function pfStrength(p){const port=p.portfolio||[];const c=p.kind==='creator'?[
 ['Add your name',!!pfCleanName(p.name),1,1],['Add a headline',!!p.headline,1,1],['Add your location',!!p.loc,1,1],['Pick your niches',(p.niches||[]).length>0,1,2],
 ['Add skills (3+)',(p.skills||[]).length>=3,2,2],['Write an About (2+ sentences)',(p.about||'').length>=80,2,2],['Set a starting rate',(p.services||[]).length>0,2,3],
 ['Feature 3 pieces of work',port.length>=3,3,4],['Label work Paid or Spec',port.length>0&&port.every(x=>x.type),1,4],
 ['Add a past brand partnership',(p.partners||[]).length>0||(p.completed||[]).length>0,2,5],['Add your experience',p.expOwn!==false&&(p.exp||[]).length>0,1,5]]

 :[['Add a headline',!!p.headline,1,1],['Add your location',!!p.loc,1,1],['Write an About',(p.about||'').length>=60,2,1],['Name your company',!!(p.company&&p.company.name),1,2],
  ['Describe your company',!!(p.company&&(p.company.about||'').length>=60),2,2],['Say what you hire for',!!(p.company&&(p.company.hires||[]).length),3,3],['Share a typical budget',!!(p.company&&p.company.budget),3,3]];

 const total=c.reduce((s,x)=>s+x[2],0),got=c.reduce((s,x)=>s+(x[1]?x[2]:0),0);const pct=Math.round(got/total*100);

 return {pct:pct,items:c,label:pct>=100?'Complete':pct>=60?'Strong':pct>=30?'Getting there':'Just started',next:(c.find(x=>!x[1])||[])[0]}}

/* ---------- Small renderers ---------- */

const pfAv=(p,sz,fs)=>'<span class="avatar" style="width:'+sz+'px;height:'+sz+'px;background:'+p.bg+';font-size:'+fs+'px">'+esc(p.initials)+'</span>';

const pfLogo=(b,cls)=>'<span class="pf-logo '+(cls||'')+'" style="background:'+b.bg+'">'+esc(b.name.charAt(0))+'</span>';

function pfSec(title,body,opts){opts=opts||{};return '<section class="pf-card pf-sec"'+(opts.id?' id="'+opts.id+'"':'')+'><div class="pf-sec-h">'+title+(opts.sub?'<span class="pf-sec-sub">'+opts.sub+'</span>':'')+(opts.edit?'<button class="pf-edit" title="Edit" aria-label="Edit '+title+'" onclick="editProfile('+opts.edit+')">'+(opts.add?PF_IC.plus:PF_IC.edit)+'</button>':'')+'</div>'+body+'</section>'}

function pfAbout(text){if(!text)return '';const long=text.length>320;return '<div class="pf-about'+(long?' clamp':'')+'" id="pfAbout">'+esc(text)+'</div>'+(long?'<button class="pf-more" onclick="this.previousElementSibling.classList.remove(\'clamp\');this.remove()">…see more</button>':'')}

/* Trust card: honest copy. Verification is not live, so no profile shows a verified
   badge — and no "Verified" pill is rendered anywhere in this file (P0-6). */
/* Muse fixes: on your own profile every "not verified" or zero item says what to do next, with a link.
   kind: 'creator' | 'business' (own business member page) | undefined for someone else's profile. */
function pfTrustCard(p,isBrand,own,kind){const done=isBrand?pfBrandCompleted(p.name).length:(p.completed||[]).length;
 const biz=isBrand||kind==='business';
 const nextVerify=own?' <a class="pf-next-step" data-pf-next="verify" href="#/join" onclick="return editProfile('+(biz?2:1)+')">'+(biz?'Add your company details':'Complete your profile')+'</a><span class="pf-next-note">Until verification is live, a complete profile and finished deals are what '+(biz?'creators':'businesses')+' check.</span>':'';
 const nextDeal=own&&!done?' <a class="pf-next-step" data-pf-next="deal" href="'+(biz?'#/brief':'#/campaigns')+'">'+(biz?'Post a deal':'Find a paid brief')+'</a><span class="pf-next-note">Your first one is counted when a deal you sign here is finished.</span>':'';

 return '<section class="pf-card pf-sec"><h2>Trust &amp; verification</h2>'

 +'<div class="pf-trust"><span class="ti">'+PF_IC.shield+'</span><div><b>'+(isBrand?'Business':'Identity')+' not verified</b><span>Verification isn’t live in this prototype, so no profile shows a verified badge.'+nextVerify+'</span></div></div>'

 +'<div class="pf-trust'+(done?' ok':'')+'"><span class="ti">'+PF_IC.hand+'</span><div><b>'+done+' completed Digital Handshake'+(done===1?'':'s')+'</b><span>Counted only from agreements both sides signed and finished on CreatorsHire.'+nextDeal+'</span></div></div>'

 +'<div class="pf-trust"><span class="ti">'+PF_IC.lock+'</span><div><b>Contact details protected</b><span>Email and phone unlock for both sides once a Handshake is signed.</span></div></div>'

 +(isBrand?'<div class="pf-trust"><span class="ti">'+PF_IC.bank+'</span><div><b>Pays creators directly</b><span>CreatorsHire tracks payment status. It doesn’t hold funds.</span></div></div>':'')

 +'</section>'}

function pfPeople(excludeId,title){const list=CREATORS.filter(c=>c.id!==excludeId).slice(0,4);

 return '<section class="pf-card pf-sec"><h2>'+(title||'More creators')+'</h2>'+list.map(c=>{const x=CREATOR_EXTRA[c.id]||{};return '<div class="pf-person"><span class="avatar" style="width:44px;height:44px;background:'+pfBg(c)+';font-size:15px">'+pfInitials(c.name)+'</span><div style="min-width:0"><a class="n" href="#/in/'+c.id+'">'+esc(c.full||c.name)+'</a><div class="h">'+esc(x.headline||c.bio)+'</div><button class="pf-btn quiet sm" onclick="pfFollow(\''+c.id+'\',this)">'+(PF_FOLLOW[c.id]?'✓ Following':'+ Follow')+'</button></div></div>'}).join('')+'</section>'}

function pfNet(){try{return JSON.parse(localStorage.getItem(pfNetKey())||'{}')||{}}catch(e){return {}}}

const PF_NET=Object.assign({conn:{},follow:{}},pfNet());const PF_CONN=PF_NET.conn,PF_FOLLOW=PF_NET.follow;
var PF_NET_UID=pfUid();

/* The network store is cached in memory at load; reload it (in place, so the
   PF_CONN / PF_FOLLOW aliases keep working) when the account changes. */
function pfReloadNet(){var d=pfNet();Object.keys(PF_CONN).forEach(function(k){delete PF_CONN[k]});Object.keys(PF_FOLLOW).forEach(function(k){delete PF_FOLLOW[k]});Object.assign(PF_CONN,d.conn||{});Object.assign(PF_FOLLOW,d.follow||{});PF_NET.conn=PF_CONN;PF_NET.follow=PF_FOLLOW}

function pfNetSave(){try{localStorage.setItem(pfNetKey(),JSON.stringify(PF_NET));return true}catch(e){return false}}

/* Inline feedback next to the clicked control (no toast popups): one
   .inline-status span per button, created on first use, text replaced after. */
function pfInline(btn,msg){if(!btn||!btn.parentNode)return;var s=btn.nextElementSibling;if(!s||!s.classList||!s.classList.contains('inline-status')){s=document.createElement('span');s.className='inline-status';s.setAttribute('role','status');btn.parentNode.insertBefore(s,btn.nextSibling)}s.textContent=msg}

function pfConnect(id,btn){if(PF_CONN[id])delete PF_CONN[id];else PF_CONN[id]=1;var ok=pfNetSave();if(btn)btn.textContent=PF_CONN[id]?'Pending':'+ Connect';if(btn)pfInline(btn,ok?(PF_CONN[id]?'Request saved as pending. It is delivered once accounts are live.':'Request withdrawn'):'Couldn’t save: this browser is blocking local storage')}

function pfFollow(id,btn){if(PF_FOLLOW[id])delete PF_FOLLOW[id];else PF_FOLLOW[id]=1;var ok=pfNetSave();if(btn)btn.textContent=PF_FOLLOW[id]?'✓ Following':'+ Follow';if(btn)pfInline(btn,ok?(PF_FOLLOW[id]?'Following':'Unfollowed'):'Couldn’t save: this browser is blocking local storage')}

function pfInsightsCard(p){var h='';var gp=null,canIns=false;try{gp=window.Plans&&typeof window.Plans.getPlan==='function'?window.Plans.getPlan():null;canIns=window.Plans&&typeof window.Plans.canInsights==='function'?window.Plans.canInsights():!!(gp&&gp.tier==='pro')}catch(e){}var appsN=0,shortN=0,doneN=0;try{var my=window.Market&&typeof window.Market.myApplications==='function'?window.Market.myApplications():[];appsN=my.length;shortN=my.filter(function(a){return a.shortlisted}).length}catch(e){}try{doneN=pfCompleted(p.name).length}catch(e){}if(canIns){h+='<section class="pf-card pf-sec"><h2>Profile insights</h2><div class="pf-stats"><div class="pf-stat"><strong>'+appsN+'</strong><span>applications sent</span></div><div class="pf-stat"><strong>'+shortN+'</strong><span>shortlisted</span></div><div class="pf-stat"><strong>'+doneN+'</strong><span>completed handshakes</span></div></div><p class="small muted" style="margin:12px 0 0">Counted only from your own applications and signed Digital Handshakes.</p></section>'}else{h+='<section class="pf-card pf-sec"><h2>Profile insights</h2><p>Applications, shortlists and completed handshakes, counted from your own work.</p><p><a class="pf-btn" href="#/plans">See Plans</a></p><p class="small muted">Profile analytics are part of Creator Premium, coming later (month 4+). Nothing is for sale in Phase 1.</p></section>'}return h}

/* ---------- Creator profile: a press kit a brand can scan in ten seconds ----------
   Order follows what a brand decides on: who + price at a glance, the work, who they
   have made it for, what they can do, where they have been, then the rate card. */

const PF_AVAIL={available:'Available for new work',limited:'Limited availability',unavailable:'Not taking new work'};
function pfAvailText(p){const a=p.availability;if(!a||!a.status)return '';let t=PF_AVAIL[a.status]||'';
 if(a.from&&a.status!=='unavailable'){const d=new Date(a.from+'T12:00:00');if(!isNaN(d)&&d>new Date())t+=' from '+d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric'})}
 else if(a.from&&a.status==='unavailable'){const d=new Date(a.from+'T12:00:00');if(!isNaN(d)&&d>new Date())t+=' until '+d.toLocaleDateString(undefined,{month:'short',day:'numeric'})}
 if(a.capacity&&a.status!=='unavailable')t+=', up to '+a.capacity+' video'+(+a.capacity===1?'':'s')+' a week';return t}
function pfGlance(p,own){
 const svc=(p.services||[])[0],turn=pfTurn(p.turn),done=(p.completed||[]).length,usage=p.usage||[];
 const cell=(k,v,step)=>'<div class="pf-gl'+(k==='Usage windows'?' usage':'')+'"><span class="k">'+k+'</span>'+(v?'<span class="v">'+v+'</span>':own?'<a class="v add" href="#/join" onclick="return editProfile('+step+')">Add</a>':'<span class="v none">Not listed</span>')+'</div>';
 return '<div class="pf-glance" aria-label="At a glance">'
  +cell('Starting rate',svc&&svc.price!=null?'$'+esc(svc.price)+'<small> / video</small>':'',3)
  +cell('Turnaround',turn?esc(turn.replace('-day',''))+'<small> '+(parseInt(turn,10)===1?'day':'days')+'</small>':'',3)
  +cell('Usage windows',usage.length?esc(usage.map(u=>u.replace(/ days?$/,'d').replace(/ months?$/,'mo')).join(' · '))+'<small> paid usage</small>':'',3)
  +(own&&!done?'<div class="pf-gl"><span class="k">On CreatorsHire</span><a class="v add" data-pf-next="first-deal" href="#/campaigns">Find your first deal</a></div>':cell('On CreatorsHire',done+'<small> completed '+(done===1?'deal':'deals')+'</small>',0))
  +'</div>'}

/* Placeholder for a portfolio piece with no uploaded media (B27, IMAGE-CREDITS.md). Fictional sample
   profiles in the signed-out demo get a category still life; real accounts get a neutral illustration,
   never a stock photo that could pass for their own work. Decorative: the title is written over it. */
function pfWorkPh(it,p){
 const demo=!(window.ProfileLive&&ProfileLive.enabled())&&!(p&&p.own);
 const k=demo&&window.CH_IMG?CH_IMG.coverKey((it.format||'')+' '+((p&&p.niches)||[]).join(' ')):'';
 return k?'<img class="pf-wk-ph" src="img/photo/cat-'+k+'-320.svg" srcset="img/photo/cat-'+k+'-320.svg 320w, img/photo/cat-'+k+'-640.svg 640w" sizes="(min-width: 760px) 240px, 50vw" width="640" height="480" loading="lazy" alt="">'
  :'<img class="pf-wk-ph illus" src="img/illus/onboard-work.svg" width="240" height="160" loading="lazy" alt="">';
}
function pfWorkTile(it,p){
 const mu=it.mediaPath&&window.ProfileLive?ProfileLive.url(it.mediaPath):'';
 if(mu&&/^image\//.test(it.mediaMime||''))it=Object.assign({},it,{img:mu});
 if(!it.img&&it.image_url&&/^(https:|img\/|assets\/|blob:|data:image\/)/.test(String(it.image_url)))it=Object.assign({},it,{img:it.image_url});
 const wide=!!(it.img&&/day-in-life/i.test(String(it.img)));
 const vid=mu&&/^video\//.test(it.mediaMime||'')?mu:'';
 const url=/^https?:\/\/[^\s"'<>]+$/i.test(it.link||'')?it.link:'';
 const t=PF_TYPE[it.type]||'';
 const who=it.type==='paid'?(it.brand?'Made for '+esc(it.brand):'Paid brand work'):it.type==='spec'?'Spec sample':'';
 return '<article class="pf-wk">'
  +'<div class="pf-wk-m'+(it.img||vid?(wide?' wide':''):' noimg')+'"'+(it.mediaPath?' data-pf-media="'+esc(it.mediaMime||'')+'"':'')+'>'+(vid?'<video src="'+esc(vid)+'" controls preload="metadata" playsinline muted aria-label="'+esc(it.title)+'"></video>':it.img?'<img src="'+esc(it.img)+'" alt="'+esc(it.title)+'" loading="lazy">':pfWorkPh(it,p)+'<span class="pf-wk-t">'+esc(it.title)+'</span>')
  +(t?'<span class="pf-badge '+esc(it.type)+'">'+t+'</span>':'')+'</div>'
  +'<div class="pf-wk-c">'+(it.img||vid?'<b>'+esc(it.title)+'</b>':'')
  +(who||it.format?'<div class="pf-wk-meta">'+[who,esc(it.format||'')].filter(Boolean).join(' · ')+'</div>':'')
  +(it.result?'<p class="pf-wk-r">'+esc(it.result)+'</p>':'')
  +(url?'<a class="pf-wk-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+PF_IC.play+' Watch</a>':'')
  +(it.shown===false?'<p class="pf-wk-hidden" data-pf-hidden="'+esc(it.consent||'unconfirmed')+'">'+(it.consent==='pending'?'Only you can see this: waiting for the brand to approve.':it.consent==='declined'?'Only you can see this: the brand declined.':it.consent==='revoked'?'Only you can see this: the brand withdrew permission.':'Only you can see this: confirm the brand agreed, or link the deal, in Edit profile.')+'</p>':'')
  +'</div></article>'}

function pfPartnerRow(x,B){
 const b=B[pfSlug(x.brand)];
 return '<div class="pf-exp">'+(b?pfLogo(b,'lg'):'<span class="pf-logo lg pf-logo-ext">'+esc((x.brand||'?').charAt(0))+'</span>')
  +'<div><div class="t">'+(b?'<a href="'+brandHref(x.brand)+'">'+esc(x.brand)+'</a>':esc(x.brand))+'</div>'
  +(x.what?'<div class="o">'+esc(x.what)+'</div>':'')
  +(x.year?'<div class="d">'+esc(x.year)+'</div>':'')
  +(x.result?'<p>'+esc(x.result)+'</p>':'')+'</div></div>'}

function creatorProfileHTML(p){
 const own=!!p.own,B=pfBrands(),st=own?pfStrength(p):null;
 const name=pfCleanName(p.name);

 let actions='';
 if(p.real&&!own)actions='<span class="pf-note">'+(role==='brand'?'Invite this creator from one of your deals in the Hiring desk.':'Creator profile on CreatorsHire.')+'</span>';
 else if(own)actions='<a class="pf-btn primary" href="#/join" onclick="return editProfile(1)">'+PF_IC.edit+' Edit profile</a><button class="pf-btn" onclick="editProfile(4)">'+PF_IC.plus+' Add work</button><a class="pf-btn quiet" href="#/campaigns">Find deals</a>';
 else if(role==='brand')actions='<button class="pf-btn primary" onclick="messageCreator(\''+p.id+'\')">Message</button><button class="pf-btn" onclick="offerCreator(\''+p.id+'\',this)">Invite to a deal</button><button class="pf-btn quiet" onclick="pfFollow(\''+p.id+'\',this)">'+(PF_FOLLOW[p.id]?'✓ Following':'+ Follow')+'</button>';
 else actions='<button class="pf-btn primary" onclick="pfConnect(\''+p.id+'\',this)">'+(PF_CONN[p.id]?'Pending':'+ Connect')+'</button><button class="pf-btn quiet" onclick="pfFollow(\''+p.id+'\',this)">'+(PF_FOLLOW[p.id]?'✓ Following':'+ Follow')+'</button>';

 let h='<div class="pf pf-creator"><div class="pf-main">';
 if(own&&PF_NOTICE){h='<p class="inline-status" role="status">'+esc(PF_NOTICE)+'</p>'+h;PF_NOTICE=''}
 if(own&&window.ProfileLive&&ProfileLive.enabled())h=ProfileLive.statusHtml()+ProfileLive.onboardingHtml('profile')+h;
 if(own&&p.anonymous)h+='<div class="pf-banner"><div><b>This is a placeholder profile</b><p>Brands search profiles, not inboxes. Add your niches, rates and best work. It takes about 3 minutes.</p></div><a class="pf-btn" href="#/join" onclick="return editProfile(1)">Build my profile</a></div>';

 // Header: who, what, and the four facts a brand checks first
 h+='<section class="pf-card pf-hero">'+(p.cover?'<div class="pf-cover"><img src="'+p.cover+'" alt="'+esc(p.coverAlt||'Profile cover')+'"></div>':'<div class="pf-cover short"></div>')
  +'<div class="pf-ava" style="background:'+p.bg+'">'+(p.avatar_url&&/^(https:|img\/|assets\/|blob:|data:image\/)/.test(String(p.avatar_url))?'<img src="'+esc(p.avatar_url)+'" alt="'+esc(name||'Creator portrait')+'" width="128" height="128" loading="eager">':(name?esc(pfInitials(name)):''))+'</div><div class="pf-hero-b">'
  +(p.openTo&&(p.services||[]).length?'<div class="pf-kicker">Open to brand deals</div>':'')
  +'<h1 class="pf-name">'+(name?esc(name):own?'<span class="muted">Add your name</span>':'Creator')+(p.pron?' <span class="pf-pron">('+esc(p.pron)+')</span>':'')+'</h1>'
  +'<p class="pf-headline">'+(p.headline?esc(p.headline):own?'<a href="#/join" onclick="return editProfile(1)">Add a headline</a> <span class="muted">e.g. “Skincare UGC creator, natural-light routines”</span>':'')+'</p>'
  +'<div class="pf-meta">'+(p.loc?'<span>'+esc(p.loc)+'</span>':'')+(pfAvailText(p)?'<span class="pf-avail '+esc(p.availability.status)+'" data-pf-avail="'+esc(p.availability.status)+'">'+esc(pfAvailText(p))+'</span>':'')+'<span>Contact details unlock after a signed Digital Handshake</span></div>'
  +((p.niches||[]).length?'<div class="pf-chips">'+p.niches.map(n=>'<span class="pf-chip">'+esc(n)+'</span>').join('')+'</div>':'')
  +'<div class="pf-actions">'+actions+'</div></div>'
  +pfGlance(p,own)
  +(p.views&&!own?'<p class="pf-fine">Median views '+esc(p.views)+', self-reported, not checked by CreatorsHire.</p>':'')
  +'</section>';

 // Selected work
 const port=p.portfolio||[];
 h+=pfSec('Selected work',port.length?'<div class="pf-work">'+port.slice(0,6).map(it=>pfWorkTile(it,p)).join('')+'</div><p class="pf-fine pf-legend"><span><span class="pf-badge paid">Paid</span> made for a brand</span><span><span class="pf-badge spec">Spec</span> made on the creator’s own time to show a style</span><span>Results are self-reported.</span></p>'
  :'<div class="pf-empty"><b>Show your best three pieces.</b> Brands decide in seconds and look at the work first. Label each one Paid (made for a brand) or Spec (made on your own).'+(own?' <a href="#/join" onclick="return editProfile(4)">Add work</a>':'')+'</div>',{edit:own?4:0,add:own});

 // Brand partnerships: platform record first, then the creator's own history
 const comp=p.completed||[],ext=p.partners||[];
 h+=pfSec('Brand partnerships',
  '<div class="pf-subh">Completed on CreatorsHire <span class="pf-flag ok">✓ From signed Digital Handshakes</span></div>'
  +(comp.length?comp.map(c=>{const b=c.brand?(B[pfSlug(c.brand)]||{name:c.brand,bg:'var(--deep-ocean)'}):null;return '<div class="pf-exp">'+(b?pfLogo(b,'lg'):'<span class="pf-logo lg pf-logo-ext">'+PF_IC.hand+'</span>')+'<div><div class="t">'+esc(c.title)+'</div><div class="o">'+(b&&B[pfSlug(c.brand)]?'<a href="'+brandHref(c.brand)+'">'+esc(c.brand)+'</a>':esc(c.brand||'Brand not recorded on this agreement'))+'</div><div class="d">'+esc(c.when||'')+', signed by both sides</div></div></div>'}).join('')
   :'<p class="pf-none">None yet. They appear here automatically when both sides finish a Digital Handshake.</p>')
  +'<div class="pf-subh">Earlier partnerships <span class="pf-flag">Self-reported</span></div>'
  +(ext.length?ext.map(x=>pfPartnerRow(x,B)).join(''):'<p class="pf-none">'+(own?'Worked with brands before CreatorsHire? <a href="#/join" onclick="return editProfile(5)">Add them</a> with what you made and how it went.':'None listed.')+'</p>'),
  {edit:own?5:0});

 // About
 h+=pfSec('About',p.about?pfAbout(p.about):'<div class="pf-empty"><b>Tell brands how you work.</b> Two or three sentences on your style, who you make content for and what they get.</div>',{edit:own?2:0});

 // Skills & formats
 const rows=[['Skills',p.skills],['Formats',p.formats],['Languages',p.langs]].filter(r=>(r[1]||[]).length);
 h+=pfSec('Skills &amp; formats',rows.length?'<dl class="pf-skillrows">'+rows.map(r=>'<div><dt>'+r[0]+'</dt><dd class="pf-chips">'+r[1].map(s=>'<span class="pf-chip plain">'+esc(s)+'</span>').join('')+'</dd></div>').join('')+'</dl>':'<div class="pf-empty"><b>Add 3 to 5 skills.</b> Hook writing, voiceover, editing: skills decide which searches you show up in.</div>',{edit:own?2:0});

 // Experience
 h+=pfSec('Experience',(p.exp||[]).length?p.exp.map(e=>{const b=B[pfSlug(e.org)];return '<div class="pf-exp">'+(b?pfLogo(b,'lg'):'<span class="pf-logo lg pf-logo-ext">'+esc((e.org||'?').charAt(0))+'</span>')+'<div><div class="t">'+esc(e.role)+'</div><div class="o">'+(b?'<a href="'+brandHref(e.org)+'">'+esc(e.org)+'</a>':esc(e.org))+'</div><div class="d">'+esc(e.dates||'')+'</div>'+(e.detail?'<p>'+esc(e.detail)+'</p>':'')+'</div></div>'}).join(''):'<div class="pf-empty">Add where you have worked. A past job often explains why your content works.</div>',{sub:'Self-reported',edit:own?5:0});

 // Services & rates
 h+=pfSec('Services &amp; rates',(p.services||[]).length?'<div class="pf-svc">'+p.services.map(s=>'<div class="pf-svc-row"><div><b>'+esc(s.name)+'</b><p>'+esc(s.detail)+'</p></div><div class="pf-price">'+(s.price!=null?'<small>from</small><strong>$'+s.price+'</strong><small>'+esc(s.unit)+'</small>':'<small>'+esc(s.unit)+'</small>')+'</div></div>').join('')+'</div>'
  +((p.offers||[]).length?'<div class="pf-subh">Services offered</div><div class="pf-chips" data-pf-offers>'+p.offers.map(o=>'<span class="pf-chip plain">'+esc(o)+'</span>').join('')+'</div>':'')
  +'<div class="pf-terms">'+(pfTurn(p.turn)?'<span>Turnaround <b>'+pfTurn(p.turn).replace('-day',' days')+'</b></span>':'')+(pfAvailText(p)?'<span>Availability <b>'+esc(pfAvailText(p))+'</b></span>':'')+(p.availability&&p.availability.note?'<span>Note <b>'+esc(p.availability.note)+'</b></span>':'')+'<span>Payment <b>direct from brand</b></span><span>Revisions <b>1 included</b></span><span>Agreement <b>Digital Handshake</b></span></div>'
  :'<div class="pf-empty"><b>Set a starting rate.</b> Profiles with clear pricing get fewer “what do you charge?” messages and faster offers.</div>',{sub:'Rates set by the creator',edit:own?3:0});

 if(own){h+='<section class="pf-card pf-sec mobile-menu"><h2>Menu</h2><nav class="mobile-menu-nav" aria-label="More destinations"><a href="#/brief">Post a Deal</a><a href="#/creators">Find Creators</a><a href="#/notifications">Notifications</a><a href="#/plans">Plans</a><a href="#/settings">Settings</a><a href="admin.html" class="staff-only">Admin</a></nav></section>'}

 h+='</div><aside class="pf-rail">';
 if(own){h+='<section class="pf-card pf-sec"><h2>Profile strength <span class="muted" style="margin-left:auto;font-size:13px;font-weight:600">'+st.pct+'%</span></h2><div class="pf-meter"><i style="width:'+st.pct+'%"></i></div><div class="small muted" style="margin-bottom:8px">'+st.label+(st.next?', next: '+st.next.toLowerCase():'')+'</div>'
  +st.items.map(it=>'<div class="pf-next'+(it[1]?' done':'')+'"><span class="ck">'+(it[1]?PF_IC.check:'')+'</span><span>'+it[0]+'</span>'+(it[1]?'':'<a href="#/join" onclick="return editProfile('+(it[3]||1)+')">Add</a>')+'</div>').join('')+'</section>';
  h+=pfInsightsCard(p)}
 h+=pfTrustCard(p,false,own,'creator');
 if(!p.real&&!(own&&window.ProfileLive&&ProfileLive.enabled()))h+=pfPeople(p.id,own?'Creators to follow':'More creators');
 h+='</aside></div>';
 return h}

/* ---------- Person profile (creator or business member) ---------- */

function profileHTML(p){if(p.kind==='creator')return creatorProfileHTML(p);

 const own=!!p.own,creator=p.kind==='creator';const st=own?pfStrength(p):null;

 const cover=p.cover?'<div class="pf-cover"><img src="'+p.cover+'" alt="'+esc(p.coverAlt||'Profile cover')+'"></div>':'<div class="pf-cover short" style="background:var(--deep-ocean)"></div>';

 const orgs=[];if(creator){(p.completed||[]).slice(0,2).forEach(c=>{if(c.brand)orgs.push(c.brand)})}else if(p.company&&p.company.name)orgs.push(p.company.name);

 const B=pfBrands();

 let actions='';

 if(own)actions='<a class="pf-btn primary" href="#/join" onclick="editProfile(1)">'+PF_IC.edit+' Edit profile</a><button class="pf-btn" onclick="editProfile('+(creator?3:2)+')">'+PF_IC.plus+' Add section</button>'+(creator?'<a class="pf-btn quiet" href="#/campaigns">Find deals</a>':'<a class="pf-btn quiet" href="#/brief">Post a deal</a>');

 else if(role==='brand')actions='<button class="pf-btn primary" onclick="messageCreator(\''+p.id+'\')">Message</button><button class="pf-btn" onclick="offerCreator(\''+p.id+'\',this)">Invite to a deal</button><button class="pf-btn quiet" onclick="pfFollow(\''+p.id+'\',this)">'+(PF_FOLLOW[p.id]?'✓ Following':'+ Follow')+'</button>';

 else actions='<button class="pf-btn primary" onclick="pfConnect(\''+p.id+'\',this)">'+(PF_CONN[p.id]?'Pending':'+ Connect')+'</button><button class="pf-btn quiet" onclick="pfFollow(\''+p.id+'\',this)">'+(PF_FOLLOW[p.id]?'✓ Following':'+ Follow')+'</button>';

 let h='<div class="pf"><div class="pf-main">';

 /* One-shot inline confirmation after publishing / clearing your own
    profile (set by obPublish / obReset, no toast popups). */
 if(own&&PF_NOTICE){h='<p class="inline-status" role="status">'+esc(PF_NOTICE)+'</p>'+h;PF_NOTICE=''}

 /* Placeholder banner only when nobody is signed in and nothing is stored.
    A signed-in user always sees their prefilled profile, never a demo placeholder. */
 if(own&&p.anonymous)h+='<div class="pf-banner"><div><b>This is a placeholder profile</b><p>'+(creator?'Brands search profiles, not inboxes. Add your niches, rates and best work — it takes about 3 minutes.':'Creators choose who to work with by your page. Tell them what you make and what you hire for.')+'</p></div><a class="pf-btn" href="#/join" onclick="editProfile(1)">Build my profile</a></div>';

 h+='<section class="pf-card">'+cover+'<div class="pf-ava" style="background:'+p.bg+'">'+esc(p.initials)+'</div><div class="pf-head"><div style="min-width:0">'

  +'<h1 class="pf-name">'+esc(p.name||'Your name')+(p.pron?' <span class="pf-pron">('+esc(p.pron)+')</span>':'')+'</h1>'

  +'<div class="pf-headline">'+(p.headline?esc(p.headline):own?'<span class="muted">Add a headline — e.g. '+(creator?'“Skincare UGC creator, Natural-light routines”':'“Brand partnerships at your company, Hiring UGC creators”')+'</span>':'')+'</div>'

  +'<div class="pf-meta">'+(p.loc?esc(p.loc)+', ':'')+'<span>Contact details unlock after a signed Digital Handshake</span></div>'

  +(creator&&(p.niches||[]).length?'<div class="pf-chips">'+p.niches.map(n=>'<span class="pf-chip">'+esc(n)+'</span>').join('')+(p.formats||[]).map(f=>'<span class="pf-chip plain">'+esc(f)+'</span>').join('')+'</div>':'')

  +'<div class="pf-actions">'+actions+'</div></div>'

  +(orgs.length?'<div class="pf-orgs">'+orgs.map(n=>{const b=B[pfSlug(n)]||{name:n,bg:'var(--strong)'};return '<a class="pf-org" href="'+brandHref(n)+'">'+pfLogo(b)+esc(n)+'</a>'}).join('')+'</div>':'<div></div>')

 +'</div>'

  +(creator&&p.openTo&&(p.services||[]).length?'<div class="pf-open"><div><b>Open to brand deals</b><p>From <b style="display:inline">$'+p.services[0].price+'</b> per video'+(p.turn?', '+p.turn+'-day turnaround':'')+(p.usage&&p.usage.length?', Usage windows: '+p.usage.join(', '):'')+'</p>'+(p.views?'<p class="small muted">Median views '+esc(p.views)+', self-reported, not checked by CreatorsHire</p>':'')+'</div></div>':'')

  +(!creator&&p.company&&(p.company.hires||[]).length?'<div class="pf-open"><div><b>Hiring creators</b><p>'+esc(p.company.hires.join(', '))+(p.company.budget?', '+esc(p.company.budget):'')+'</p></div></div>':'')

  +'</section>';

 // About

 h+=pfSec('About',p.about?pfAbout(p.about)+((p.skills||[]).length?'<div class="pf-toplist">'+PF_IC.gem+'<div><b>Top skills</b><br><span class="muted">'+p.skills.slice(0,5).map(esc).join(', ')+'</span></div></div>':''):'<div class="pf-empty"><b>Tell people what you do.</b> Two or three sentences on your style, who you work with and what results you deliver.</div>',{edit:own?2:0});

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

  if(comp.length||!own)h+=pfSec('Collaborations',(comp.length?comp.map(c=>{const b=c.brand?(B[pfSlug(c.brand)]||{name:c.brand,bg:'var(--strong)'}):null;return '<div class="pf-exp">'+(b?pfLogo(b,'lg'):'<span class="pf-logo lg" style="background:var(--tint-2)"><svg viewBox="0 0 24 24" style="width:22px;height:22px;fill:var(--muted-ink)"><path d="M12.5 3.5l-2.6 2.6 4.6 4.6 1.4-1.4-1.6-1.6 1.2-1.2 3.3 3.3a2 2 0 0 1 0 2.8l-5.7 5.7a2 2 0 0 1-2.8 0l-5.7-5.7a2 2 0 0 1 0-2.8L8.9 5.1a2.8 2.8 0 0 1 3.6-1.6z"/></svg></span>')+'<div><div class="t">'+esc(c.title)+'<span class="pf-flag ok">✓ Completed on CreatorsHire</span></div><div class="o">'+(b&&B[pfSlug(c.brand)]?'<a href="'+brandHref(c.brand)+'">'+esc(c.brand)+'</a>':esc(c.brand||'Brand not recorded on this agreement'))+'</div><div class="d">'+esc(c.when||'')+', Digital Handshake signed by both sides</div></div></div>'}).join(''):'<div class="pf-empty">No completed collaborations on CreatorsHire yet. They appear here automatically when both sides finish a Digital Handshake.</div>'),{sub:'From signed Digital Handshakes only'});

 }else if(p.company){

  const b=B[pfSlug(p.company.name)]||{name:p.company.name,bg:'var(--strong)'};

  h+=pfSec('Company','<div class="pf-exp">'+pfLogo(b,'lg')+'<div style="flex:1"><div class="t">'+(p.company.name?'<a href="'+brandHref(p.company.name)+'">'+esc(p.company.name)+'</a>':'<span class="o">Company name not set yet</span>')+'</div><div class="o">'+esc([p.company.industry,p.company.size].filter(Boolean).join(', '))+'</div><div class="d">'+esc(p.company.loc||'')+'</div>'+(p.company.about?'<p>'+esc(p.company.about)+'</p>':'')+'<div style="margin-top:10px"><a class="pf-btn sm" href="'+brandHref(p.company.name)+'">View company page</a></div></div></div>',{edit:own?2:0});

 }

 // Experience

 if((p.exp||[]).length||!own)h+=pfSec('Experience',(p.exp||[]).length?p.exp.map(e=>{const b=B[pfSlug(e.org)];const logo=b?pfLogo(b,'lg'):'<span class="pf-logo lg" style="background:var(--tint-2);color:var(--muted-ink)">'+esc((e.org||'?').charAt(0))+'</span>';return '<div class="pf-exp">'+logo+'<div><div class="t">'+esc(e.role)+'</div><div class="o">'+(b?'<a href="'+brandHref(e.org)+'">'+esc(e.org)+'</a>':esc(e.org))+'</div><div class="d">'+esc(e.dates||'')+'</div>'+(e.detail?'<p>'+esc(e.detail)+'</p>':'')+'</div></div>'}).join(''):'<div class="pf-empty">Add your work history — brands and creators like to see where you’ve been.</div>',{sub:'Self-reported',edit:own?1:0});

 // Skills & languages

 if((p.skills||[]).length)h+=pfSec('Skills','<div class="pf-chips" style="margin-top:0">'+p.skills.map(s=>'<span class="pf-chip plain">'+esc(s)+'</span>').join('')+'</div>'+((p.langs||[]).length?'<p class="small muted" style="margin:14px 0 0"><b style="color:var(--graphite)">Languages</b>, '+p.langs.map(esc).join(', ')+'</p>':''),{edit:own?2:0});

 // Recommendations

 if(own){h+='<section class="pf-card pf-sec mobile-menu"><h2>Menu</h2><nav class="mobile-menu-nav" aria-label="More destinations"><a href="#/brief">Post a Deal</a><a href="#/creators">Find Creators</a><a href="#/notifications">Notifications</a><a href="#/plans">Plans</a><a href="#/settings">Settings</a><a href="admin.html" class="staff-only">Admin</a></nav></section>'}

 h+='</div><aside class="pf-rail">';

 if(own){h+='<section class="pf-card pf-sec"><h2>Profile strength <span class="muted" style="margin-left:auto;font-size:13px;font-weight:600">'+st.pct+'%</span></h2><div class="pf-meter"><i style="width:'+st.pct+'%"></i></div><div class="small muted" style="margin-bottom:8px">'+st.label+(st.next?', Next: '+st.next.toLowerCase():'')+'</div>'

  +st.items.map(it=>'<div class="pf-next'+(it[1]?' done':'')+'"><span class="ck">'+(it[1]?PF_IC.check:'')+'</span><span>'+it[0]+'</span>'+(it[1]?'':'<a href="#/join" onclick="return editProfile('+(it[3]||1)+')">Add</a>')+'</div>').join('')+'</section>'}

 /* Profile insights are a Phase 2 Creator Premium feature: real counts only,
    never invented numbers. Phase 1 shows the locked card as coming later. */
 if(own&&creator)h+=pfInsightsCard(p);

 h+=pfTrustCard(p,false,own,creator?'creator':'business');

 if(!(window.CH_AUTH&&CH_AUTH.user&&!CH_AUTH.demo))h+=pfPeople(p.id,own?'Creators to follow':'More creators');

 h+='</aside></div>';

 return h}

/* ---------- Company page ---------- */

function companyHTML(b){

 const deals=CAMPAIGNS.filter(c=>c.brand===b.name);const done=pfBrandCompleted(b.name);

 /* Own page only when this brand is the signed-in user's own company (mine flag or
    pfBusinessName match). Fern & Field is a sample brand: it is "own" only if the
    signed-in user genuinely is Fern & Field — never by default. */
 const own=!!b.mine||(role==='brand'&&!!pfBusinessName()&&b.name===pfBusinessName());

 let h='<div class="pf"><div class="pf-main"><section class="pf-card"><div class="pf-cover" style="background:var(--deep-ocean)"></div><div class="pf-ava sq" style="background:'+b.bg+'">'+esc(b.name.charAt(0))+'</div><div class="pf-head"><div style="min-width:0">'

  +'<h1 class="pf-name">'+esc(b.name)+'</h1><div class="pf-headline">'+esc(b.tagline||'')+'</div>'

  +'<div class="pf-meta">'+esc([b.industry,b.loc,b.size].filter(Boolean).join(', '))+'</div>'

  +(b.site?'<div class="pf-meta">'+esc(b.site)+'</div>':'')

  +'<div class="pf-actions">'+(own?'<a class="pf-btn primary" href="#/brief">Post a deal</a><button class="pf-btn" onclick="editProfile(2)">'+PF_IC.edit+' Edit page</button>':'<button class="pf-btn primary" onclick="pfFollow(\'b-'+b.id+'\',this)">'+(PF_FOLLOW['b-'+b.id]?'✓ Following':'+ Follow')+'</button>'+(deals.length?'<a class="pf-btn" href="#/company/'+b.id+'" onclick="document.getElementById(\'pfDeals\').scrollIntoView({behavior:\'smooth\'});return false">View '+deals.length+' open deal'+(deals.length===1?'':'s')+'</a>':''))+'</div>'

  +'</div><div></div></div>'

  +(deals.length?'<div class="pf-open"><div><b>Hiring creators now</b><p>'+deals.length+' open deal'+(deals.length===1?'':'s')+', '+esc((b.hires||[]).join(', ')||b.industry)+'</p></div></div>':'')

  +'</section>';

 h+=pfSec('About',b.about?pfAbout(b.about)+'<div class="pf-stats" style="margin-top:16px"><div class="pf-stat"><strong>'+deals.length+'</strong><span>open deals</span></div><div class="pf-stat"><strong>'+done.length+'</strong><span>completed on CreatorsHire</span></div><div class="pf-stat"><strong>'+deals.reduce((s,c)=>s+(c.apps||0),0)+'</strong><span>applications</span></div></div>':'<div class="pf-empty">Tell creators what you make and how you like to work.</div>',{edit:own?2:0});

 h+=pfSec('Open deals',deals.length?deals.map(c=>'<div class="pf-deal"><div><b>'+esc(c.title)+'</b><div class="d">'+esc(c.deliverables)+', '+esc(c.budget)+', Usage '+esc(c.usage)+', '+c.apps+' applicants</div></div><div class="acts"><a class="pf-btn sm quiet" href="#/campaigns/'+encodeURIComponent(c.id)+'">View deal</a><a class="pf-btn sm primary" href="#/campaigns/'+encodeURIComponent(c.id)+'">Apply</a></div></div>').join(''):'<div class="pf-empty">No open deals right now. Follow to hear when they post.</div>',{id:'pfDeals'});

 h+=pfSec('Creators they’ve worked with',done.length?done.map(d=>{const c=creatorByName(d.creator);return '<div class="pf-exp"><span class="avatar" style="width:52px;height:52px;background:'+(c?pfBg(c):pfApplicantBg(d.creator))+';font-size:18px">'+pfInitials(d.creator)+'</span><div><div class="t">'+(c?'<a href="#/in/'+c.id+'">'+esc(c.full)+'</a>':esc(d.creator))+'<span class="pf-flag ok">✓ Completed on CreatorsHire</span></div><div class="o">'+esc(d.title)+'</div><div class="d">'+esc(d.when)+'</div></div></div>'}).join(''):'<div class="pf-empty">No completed collaborations on CreatorsHire yet. They appear here when both sides finish a Digital Handshake.</div>',{sub:'From signed Digital Handshakes only'});

 const fit=CREATORS.filter(c=>c.niches.some(n=>(b.hires||[]).includes(n)));

 if(own){h+='<section class="pf-card pf-sec mobile-menu"><h2>Menu</h2><nav class="mobile-menu-nav" aria-label="More destinations"><a href="#/brief">Post a Deal</a><a href="#/creators">Find Creators</a><a href="#/notifications">Notifications</a><a href="#/plans">Plans</a><a href="#/settings">Settings</a><a href="admin.html" class="staff-only">Admin</a></nav></section>'}

 h+='</div><aside class="pf-rail">'+pfTrustCard(b,true,own,'business');

 if(fit.length)h+='<section class="pf-card pf-sec"><h2>Creators in their niches</h2>'+fit.slice(0,3).map(c=>'<div class="pf-person"><span class="avatar" style="width:44px;height:44px;background:'+pfBg(c)+';font-size:15px">'+pfInitials(c.name)+'</span><div style="min-width:0"><a class="n" href="#/in/'+c.id+'">'+esc(c.full)+'</a><div class="h">'+esc((CREATOR_EXTRA[c.id]||{}).headline||c.bio)+'</div></div></div>').join('')+'</section>';

 h+='</aside></div>';

 return h}

/* ---------- Routing hook ---------- */

function renderCurrentProfile(){const root=document.getElementById('pfRoot');if(!root)return;

 const raw=(location.hash||'').replace(/^#\/?/,'');

 if(raw.indexOf('in/')===0&&window.ProfileLive&&ProfileLive.isRealId(raw.slice(3))){ProfileLive.renderPublic(root,raw.slice(3));return}
 if(raw.indexOf('in/')===0){const signed=!!(window.CH_AUTH&&CH_AUTH.user&&!CH_AUTH.demo);const c=signed?null:CREATORS.find(x=>x.id===raw.slice(3));/* signed-in accounts: no fictional sample profiles */root.innerHTML=c?profileHTML(profileFromCreator(c)):'<div class="pf-card pf-sec"><h2>Profile not found</h2><p><a href="#/creators">Browse creators</a></p></div>';document.title=(c?c.full+', ':'')+'CreatorsHire';return}

 if(raw.indexOf('company/')===0){const b=(window.CH_AUTH&&CH_AUTH.user&&!CH_AUTH.demo)?null:pfBrands()[raw.slice(8)];root.innerHTML=b?companyHTML(b):'<div class="pf-card pf-sec"><h2>Page not found</h2><p><a href="#/network">Browse brands</a></p></div>';document.title=(b?b.name+', ':'')+'CreatorsHire';return}

 root.innerHTML=profileHTML(ownProfile());document.title='Your profile, CreatorsHire'}

/* Sidebar footer, workspace headers and composer author (P0-8). The signed-in user's
   real name / brand and derived initials go in every slot; when nobody is signed in
   the existing DOM is left untouched — a demo identity is never written in.
   The app shell owns the sidebar/composer DOM; it should call pfSyncAccount() after
   sign-in (and on route change) so these slots update. */
function pfSyncAccount(){
 var uid=pfUid();if(uid!==PF_NET_UID){PF_NET_UID=uid;pfReloadNet();}
 const id=pfIdentity();
 const s=pfStore()[role==='brand'?'business':'creator'];
 const displayName=role==='brand'?(pfBusinessName()||(id&&id.name)||(s&&s.name)||'') :((id&&id.name)||(s&&s.name)||'');
 const nm=document.getElementById('workspaceName');if(nm&&displayName)nm.textContent=displayName;
 document.querySelectorAll('[data-workspace-name]').forEach(function(el){if(displayName)el.textContent=displayName});
 if(!id)return;
 const initials=pfInitials(id.name);
 document.querySelectorAll('.account-menu .side-user .avatar, .side-user .avatar, .side-footer .avatar, [data-user-initials]').forEach(function(el){el.textContent=initials});
 document.querySelectorAll('[data-user-name], .side-user .name, .side-footer .name').forEach(function(el){el.textContent=id.name});
 document.querySelectorAll('[data-composer-author]').forEach(function(el){el.textContent=id.name});
}

function pfOnRoute(target){pfSyncAccount();if(target==='profile')renderCurrentProfile();if(target==='join')renderJoin();if(target==='feed')renderHomeProfile()}/* other routes: js/app.js sets the title (WCAG 2.4.2) */

/* ---------- Home: profile card ---------- */

function renderHomeProfile(){setTimeout(pfSyncAccount,0);const el=document.getElementById('homeProfile');if(!el)return;

 const kind=role==='brand'?'business':'creator';const s=pfStore()[kind];
 const id=pfIdentity();

 /* Empty state only when there is no stored profile AND nobody signed in.
    A signed-in user sees their prefilled card (name / location from signup). */
 if(!s&&!id){el.innerHTML='<div class="card hp-card"><div class="hp-hero"><div><h2>'+(kind==='creator'?'Build the profile brands hire from':'Set up the page creators say yes to')+'</h2><p>'+(kind==='creator'?'Headline, niches, rates and your best three videos — one page that does the pitching for you. About 3 minutes.':'Your company, what you hire for and how you pay — so the right creators apply and the wrong ones don’t.')+'</p></div><a class="pf-btn primary" href="#/join" onclick="obStart(\''+kind+'\',1)">Create your profile</a></div></div>';return}

 const p=ownProfile(),st=pfStrength(p);

 el.innerHTML='<div class="card hp-card"><div class="hp-me">'+pfAv(p,56,20)+'<div class="who"><a href="#/profile">'+esc(p.name||'Your name')+'</a><div class="h">'+esc(p.headline||'Add a headline')+'</div><div class="pf-meter"><i style="width:'+st.pct+'%"></i></div><div class="small muted">Profile <b>'+st.pct+'%</b>, '+st.label+(st.next?', Next: '+st.next.toLowerCase():'')+'</div></div><a class="pf-btn sm" href="#/profile">View profile</a></div></div>'+(kind==='creator'&&window.ProfileLive&&ProfileLive.enabled()?ProfileLive.onboardingHtml('home'):'')}

/* ============================================================

   ONBOARDING — #/join (also used to edit your profile)

   ============================================================ */

const OB_NICHES=['skincare','beauty','home','lifestyle','tech','gadgets','fitness','food','travel','fashion','parenting','pets'];

const OB_SKILLS=['Hook writing','Voiceover','Scripting','Captioning','Product styling','Before / after','Unboxing','Testing diaries','Natural light','Screen recording','Overhead filming','Editing'];

const OB_FORMATS=['Vertical 9:16','Horizontal 16:9','Voiceover','Face-cam','Captions burned in','Raw + edited'];

const OB_USAGE=['30 days','90 days','6 months','12 months'];

const OB_SERVICES=['UGC video','Hook variations','Raw footage','Voiceover','Photo set','Scriptwriting','Editing only','Whitelisting / Spark Ads'];

const OB_SIZES=['Just me','2–10 employees','11–50 employees','51–200 employees','200+ employees'];

const OB_STEPS={creator:['Basics','Skills & about','Services & rates','Your work','Experience & partners'],business:['Basics','Company','What you hire for','Review']};

let ob=null;

/* Wizard state starts from the saved profile when one exists, otherwise from the
   signed-in session: name, location, company and title prefilled from user_metadata,
   so a signed-in user never starts from blank fields they already gave at signup. */
function obStart(kind,step){const s=pfStore()[kind];const id=pfIdentity();
 const base=s?JSON.parse(JSON.stringify(s)):(kind==='business'?{name:(id&&id.name)||'',headline:(id&&id.company)?('Brand partnerships at '+id.company+', Hiring UGC creators'):'',loc:(id&&id.location)||'',about:'',skills:[],company:{name:(id&&id.company)||'',role:(id&&id.title)||'',industry:'',size:'',site:'',loc:(id&&id.location)||'',about:'',hires:[],budget:'',usage:[]}}:{name:(id&&id.name)||'',pron:'',headline:'',loc:(id&&id.location)||'',about:'',niches:[],skills:[],formats:[],rate:'',turn:'',usage:['90 days'],openTo:true,portfolio:[],exp:[],partners:[],offers:[],listed:false,availability:{status:'available',from:'',capacity:'',note:''}});

 if(base.name)base.name=pfCleanName(base.name);

 if(kind==='business'&&!base.company)base.company={hires:[],usage:[]};

 if(kind==='creator'){base.availability=Object.assign({status:'available',from:'',capacity:'',note:''},base.availability||{});base.offers=base.offers||[];base.portfolio=(base.portfolio||[]).map(x=>Object.assign({},OB_BLANK.portfolio,x));while(base.portfolio.length<3)base.portfolio.push(Object.assign({},OB_BLANK.portfolio));base.exp=base.exp||[];base.partners=base.partners||[]}

 ob={kind:kind,step:step||1,d:base,editing:!!s,errors:{}}}

function obActive(){return !!ob}
function obKind(){return ob?ob.kind:''}

function editProfile(step){obStart(role==='brand'?'business':'creator',step||1);if(location.hash!=='#/join')location.hash='#/join';else renderJoin();return false}

function obGet(path){return path.split('.').reduce((o,k)=>o==null?o:o[k],ob.d)}

function obSetPath(path,v){const ks=path.split('.');let o=ob.d;ks.slice(0,-1).forEach(k=>{if(o[k]==null)o[k]={};o=o[k]});o[ks[ks.length-1]]=v}

function obIn(el){obSetPath(el.dataset.f,el.type==='checkbox'?el.checked:el.value);if(ob.errors[el.dataset.f]){delete ob.errors[el.dataset.f];const w=el.closest('.ob-field');if(w){w.classList.remove('bad');const e=w.querySelector('.err');if(e)e.remove()}}obPreview()}

function obPick(path,v,btn,max){let a=obGet(path)||[];if(a.includes(v))a=a.filter(x=>x!==v);else{if(max&&a.length>=max){var f=btn.closest('.ob-field');if(f){var s=f.querySelector('.inline-status');if(!s){s=document.createElement('span');s.className='inline-status';s.setAttribute('role','status');f.appendChild(s)}s.textContent='Pick up to '+max}return}a=a.concat([v])}obSetPath(path,a);btn.classList.toggle('on',a.includes(v));obPreview()}

function obPort(i,k,el){ob.d.portfolio[i][k]=el.value;obPreview()}

function obSuggestHeadline(){const d=ob.d;let h;if(ob.kind==='creator'){const n=(d.niches||[]).slice(0,2).map(x=>x[0].toUpperCase()+x.slice(1));h=(n.length?n.join(' & '):'Lifestyle')+' UGC creator'+((d.skills||[]).length?', '+d.skills.slice(0,2).join(', '):', Short-form video brands can run as ads')}

 else{const c=d.company||{};h=(c.role||'Brand partnerships')+(c.name?' at '+c.name:'')+', Hiring '+(((c.hires||[]).slice(0,2).join(' & '))||'UGC')+' creators'}

 d.headline=h;const el=document.querySelector('[data-f="headline"]');if(el)el.value=h;obPreview()}

const obF=(label,path,opts)=>{opts=opts||{};const v=obGet(path);const err=ob.errors[path];return '<div class="ob-field'+(err?' bad':'')+'"><label for="ob-'+path+'">'+label+(opts.opt?' <small>(optional)</small>':'')+'</label>'

 +(opts.area?'<textarea id="ob-'+path+'" data-f="'+path+'" oninput="obIn(this)" placeholder="'+esc(opts.ph||'')+'" maxlength="'+(opts.max||1200)+'">'+esc(v||'')+'</textarea>'

 :opts.sel?'<select id="ob-'+path+'" data-f="'+path+'" onchange="obIn(this)"><option value="">Choose…</option>'+opts.sel.map(o=>'<option'+(o===v?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select>'

 :'<input id="ob-'+path+'" data-f="'+path+'" oninput="obIn(this)" value="'+esc(v||'').replace(/"/g,'&quot;')+'" placeholder="'+esc(opts.ph||'').replace(/"/g,'&quot;')+'"'+(opts.type?' type="'+opts.type+'" min="0"':'')+' maxlength="'+(opts.max||120)+'" autocomplete="off">')

 +(opts.extra||'')+(err?'<span class="err">'+err+'</span>':opts.hint?'<span class="hint">'+opts.hint+'</span>':'')+'</div>'};

const obChips=(path,list,max)=>'<div class="ob-pick">'+list.map(x=>'<button type="button" class="'+((obGet(path)||[]).includes(x)?'on':'')+'" onclick="obPick(\''+path+'\',\''+x.replace(/'/g,"\\'")+'\',this,'+(max||0)+')">'+esc(x)+'</button>').join('')+'</div>';

/* Repeatable rows in the wizard (portfolio, experience, partnerships). */
const OB_LIST_MAX={portfolio:6,exp:5,partners:8};
const OB_BLANK={portfolio:{title:'',type:'',brand:'',format:'',link:'',result:'',media:'',mediaPath:'',mediaMime:'',mediaName:''},exp:{role:'',org:'',dates:'',detail:''},partners:{brand:'',what:'',year:'',result:''}};
function obList(list,i,k,el){(ob.d[list]=ob.d[list]||[])[i][k]=el.value;if(list==='portfolio'&&(k==='type'||k==='deal')){renderJoin();return}obPreview()}
function obAttest(i,el){const x=(ob.d.portfolio||[])[i];if(x){x.attested=!!el.checked;obPreview()}}
function obPaidHTML(x,i){if(!(window.ProfileLive&&ProfileLive.enabled())||x.type!=='paid')return '';const deals=ProfileLive.deals(),id='ob-portfolio-'+i+'-deal';
 const cur=deals.find(d=>d.id===x.deal);const st=x.consent==='granted'?'Shown: the brand approved.':x.consent==='declined'?'Hidden: the brand declined. You can ask again on the deal page.':x.consent==='revoked'?'Hidden: the brand withdrew permission.':x.consent==='pending'?'Hidden until the brand approves on the deal page.':'';
 return '<div class="ob-field" data-ob-paid="'+i+'"><label for="'+id+'">Where was it made?</label><select id="'+id+'" onchange="obList(\'portfolio\','+i+',\'deal\',this)"><option value="">Off CreatorsHire</option>'
  +deals.map(d=>'<option value="'+esc(d.id)+'"'+(d.id===x.deal?' selected':'')+'>'+esc(d.title)+(d.org?' · '+esc(d.org):'')+'</option>').join('')
  +(x.deal&&!cur?'<option value="'+esc(x.deal)+'" selected>'+esc(x.dealTitle||'Linked deal')+'</option>':'')+'</select>'
  +(x.deal?'<p class="pf-note" data-ob-consent="'+esc(x.consent||'new')+'">'+esc(cur&&cur.org?cur.org:'The brand')+' is asked before this piece shows to anyone but you. '+esc(st||'They are asked when you save.')+'</p>'
   :'<label class="ob-toggle"><input type="checkbox" id="ob-portfolio-'+i+'-attested" onchange="obAttest('+i+',this)"'+(x.attested?' checked':'')+'> The brand agreed I can show this work publicly</label><p class="pf-note">Without this, paid work is shown only to you. Made on CreatorsHire? Choose the deal so the brand can approve it there.</p>')+'</div>'}
function obAdd(list){const a=ob.d[list]=ob.d[list]||[];if(a.length>=OB_LIST_MAX[list])return;a.push(Object.assign({},OB_BLANK[list]));renderJoin();const f=document.querySelectorAll('.ob-item[data-list="'+list+'"]');const last=f[f.length-1];if(last){const inp=last.querySelector('input,select');if(inp)inp.focus()}}
function obDel(list,i){(ob.d[list]||[]).splice(i,1);renderJoin()}
const obQ=v=>esc(v||'').replace(/"/g,'&quot;');
function obIn2(list,i,k,label,ph,max,opt){const id='ob-'+list+'-'+i+'-'+k;return '<div class="ob-field"><label for="'+id+'">'+label+(opt?' <small>(optional)</small>':'')+'</label><input id="'+id+'" value="'+obQ(((ob.d[list]||[])[i]||{})[k])+'" placeholder="'+obQ(ph)+'" maxlength="'+max+'" oninput="obList(\''+list+'\','+i+',\''+k+'\',this)"></div>'}
function obItems(list,title,rowHTML,addLabel){const a=ob.d[list]||[];
 return a.map((x,i)=>'<fieldset class="ob-item" data-list="'+list+'"><legend>'+title+' '+(i+1)+'</legend>'+rowHTML(x,i)+'<button type="button" class="pf-btn quiet sm ob-del" onclick="obDel(\''+list+'\','+i+')" aria-label="Remove '+title.toLowerCase()+' '+(i+1)+'">Remove</button></fieldset>').join('')
  +(a.length<OB_LIST_MAX[list]?'<button type="button" class="pf-btn ob-add" onclick="obAdd(\''+list+'\')">'+PF_IC.plus+' '+addLabel+'</button>':'<p class="pf-note">That’s the most this section holds.</p>')}
function obPortRow(x,i){const L='portfolio';
 return '<div class="ob-row">'+obIn2(L,i,'title','Title','e.g. 30 days with one serum',80)
  +'<div class="ob-field"><label for="ob-portfolio-'+i+'-type">Paid or Spec</label><select id="ob-portfolio-'+i+'-type" onchange="obList(\'portfolio\','+i+',\'type\',this)"><option value="">Choose one</option><option value="paid"'+(x.type==='paid'?' selected':'')+'>Paid: made for a brand</option><option value="spec"'+(x.type==='spec'?' selected':'')+'>Spec: made on my own</option></select></div></div>'
  +'<div class="ob-row">'+(x.type==='paid'?obIn2(L,i,'brand','Brand','Who it was made for',60,1):'')+obIn2(L,i,'format','Format','e.g. Vertical 9:16, voiceover',40,1)+'</div>'
  +obPaidHTML(x,i)
  +obIn2(L,i,'link','Link','https://…',140,1)
  +obIn2(L,i,'result','What happened','e.g. Brand ran the hook as a paid ad',120,1)
  +(window.ProfileLive&&ProfileLive.enabled()?'<div class="ob-field ob-media" data-ob-media="'+i+'"><label for="ob-portfolio-'+i+'-file">Image or clip <small>(optional)</small></label>'
   +(x.media?'<p class="ob-media-now">Attached: <b>'+esc(x.mediaName||'file')+'</b> <button type="button" class="pf-btn quiet sm" onclick="obClearMedia('+i+')">Remove file</button></p>':'')
   +'<input type="file" id="ob-portfolio-'+i+'-file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onchange="obUpload('+i+',this)">'
   +'<span class="hint" id="ob-portfolio-'+i+'-mstatus" role="status">JPEG, PNG or WebP up to 5 MB, or MP4 / MOV up to 50 MB. Checked before it can be shown.</span></div>':'')}
function obUpload(i,el){const f=el.files&&el.files[0];if(!f||!window.ProfileLive)return;const st=document.getElementById('ob-portfolio-'+i+'-mstatus');if(st){st.textContent='Uploading and checking “'+f.name+'”…';st.removeAttribute('data-bad')}
 ProfileLive.upload(f).then(m=>{if(!ob||!ob.d.portfolio[i])return;Object.assign(ob.d.portfolio[i],{media:m.id,mediaPath:m.path,mediaMime:m.mime,mediaName:m.name});renderJoin()},e=>{const s2=document.getElementById('ob-portfolio-'+i+'-mstatus');if(s2){s2.textContent=e.message;s2.setAttribute('data-bad','1')}el.value=''})}
function obClearMedia(i){if(!ob||!ob.d.portfolio[i])return;Object.assign(ob.d.portfolio[i],{media:'',mediaPath:'',mediaMime:'',mediaName:''});renderJoin()}

function obStepHTML(){const k=ob.kind,s=ob.step,d=ob.d;

 if(k==='creator'){

  if(s===1)return '<h2>Let’s start with the basics</h2><p class="sub">This is the top of your profile — what brands see first in search.</p>'

   +'<div class="ob-row">'+obF('Full name','name',{ph:'e.g. Jules Ferreira'})+obF('Pronouns','pron',{opt:1,ph:'e.g. she/her',max:20})+'</div>'

   +obF('Headline','headline',{ph:'e.g. Skincare UGC creator, Natural-light routines brands reuse as ads',max:140,hint:'One line: what you make and why brands hire you.',extra:'<button type="button" class="ob-suggest" onclick="obSuggestHeadline()">✦ Suggest one from my niches</button>'})

   +obF('Location','loc',{ph:'City, Country'});

  if(s===2)return '<h2>What do you create?</h2><p class="sub">Niches and skills decide which deals and searches you show up in.</p>'

   +'<div class="ob-field"><label>Niches <small>(up to 4)</small></label>'+obChips('niches',OB_NICHES,4)+'</div>'

   +'<div class="ob-field"><label>Skills <small>(pick 3–5)</small></label>'+obChips('skills',OB_SKILLS,6)+'</div>'

   +'<div class="ob-field"><label>Formats you deliver</label>'+obChips('formats',OB_FORMATS)+'</div>'

   +obF('About','about',{area:1,ph:'Your style, who you work with, and the results brands get. Two or three sentences is plenty.',hint:'Write it like you’d introduce yourself on a call.'});

  if(s===3)return '<h2>Services &amp; rates</h2><p class="sub">You set your own prices. Brands pay you directly — CreatorsHire takes no commission.</p>'

   +'<div class="ob-row">'+obF('Starting rate per video (USD)','rate',{type:'number',ph:'e.g. 200',hint:'Your base price for one vertical video.'})+obF('Typical turnaround (days)','turn',{type:'number',ph:'e.g. 5'})+'</div>'

   +'<div class="ob-field"><label>Paid usage windows you offer</label>'+obChips('usage',OB_USAGE)+'<span class="hint">Usage is licensed per window, never “perpetual”. You price each window when you agree an offer.</span></div>'

   +'<div class="ob-field"><label>Services you offer</label>'+obChips('offers',OB_SERVICES,8)+'</div>'
   +'<h2 class="ob-h3">Availability</h2><div class="ob-row"><div class="ob-field"><label for="ob-availability.status">Taking new work?</label><select id="ob-availability.status" data-f="availability.status" onchange="obIn(this)">'+[['available','Available for new work'],['limited','Limited availability'],['unavailable','Not taking new work']].map(o=>'<option value="'+o[0]+'"'+(((d.availability||{}).status||'available')===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></div>'
   +'<div class="ob-field"><label for="ob-availability.from">From <small>(optional)</small></label><input id="ob-availability.from" type="date" data-f="availability.from" oninput="obIn(this)" value="'+obQ((d.availability||{}).from)+'"></div></div>'
   +'<div class="ob-row">'+obF('Videos a week, at most','availability.capacity',{type:'number',opt:1,ph:'e.g. 3'})+obF('Availability note','availability.note',{opt:1,ph:'e.g. Two slots left in January',max:200})+'</div>'
   +'<label class="ob-toggle"><input type="checkbox" data-f="openTo" onchange="obIn(this)"'+(d.openTo?' checked':'')+'> Show “Open to brand deals” on my profile</label>'
   +(window.ProfileLive&&ProfileLive.enabled()?'<label class="ob-toggle"><input type="checkbox" data-f="listed" onchange="obIn(this)"'+(d.listed?' checked':'')+'> List my profile: any signed-in brand or creator can open it. Off: only businesses in a deal with me can.</label>':'');

  if(s===4)return '<h2>Show your best work</h2><p class="sub">Up to six pieces. Lead with the one that did best. Label each one honestly: <b>Paid</b> if a brand commissioned it, <b>Spec</b> if you made it on your own to show a style.</p>'

   +obItems('portfolio','Piece',obPortRow,'Add another piece')

   +(window.ProfileLive&&ProfileLive.enabled()?'<p class="pf-note">Files are saved to your account when you publish. Titles, links and files show as work cards on your profile.</p>':'<p class="pf-note">Uploading video files isn’t part of the prototype. Titles and links show as work cards on your profile.</p>');

  if(s===5)return '<h2>Experience &amp; partnerships</h2><p class="sub">Where you have worked and which brands you have made content for before CreatorsHire. Both show as self-reported. Deals you finish here are added for you.</p>'

   +'<h2 class="ob-h3">Brand partnerships</h2>'+obItems('partners','Partnership',(x,i)=>'<div class="ob-row">'+obIn2('partners',i,'brand','Brand','e.g. Tidewell Skin',60)+obIn2('partners',i,'year','Year','e.g. 2025',12,1)+'</div>'+obIn2('partners',i,'what','What you made','e.g. 30-day serum diary, 3 hook variants',120,1)+obIn2('partners',i,'result','How it went','e.g. Rebooked for a second product',120,1),'Add a partnership')

   +'<h2 class="ob-h3">Experience</h2>'+obItems('exp','Role',(x,i)=>'<div class="ob-row">'+obIn2('exp',i,'role','Role','e.g. Independent UGC creator',80)+obIn2('exp',i,'org','Where','e.g. Self-employed',80)+'</div>'+obIn2('exp',i,'dates','Dates','e.g. 2022 – present',40,1)+obIn2('exp',i,'detail','What you did','One line on the work',200,1),'Add a role');

 }else{

  if(s===1)return '<h2>Let’s start with you</h2><p class="sub">Creators see who they’ll actually be working with.</p>'

   +obF('Full name','name',{ph:'e.g. Rafi Daniels'})+'<div class="ob-row">'+obF('Your title','company.role',{ph:'e.g. Brand Partnerships Manager'})+obF('Location','loc',{ph:'City, Country'})+'</div>'

   +obF('Headline','headline',{ph:'e.g. Brand partnerships at your brand, Hiring home & lifestyle creators',max:140,extra:'<button type="button" class="ob-suggest" onclick="obSuggestHeadline()">✦ Suggest one for me</button>'})

   +obF('About you','about',{area:1,opt:1,ph:'How you like to work with creators: briefs, feedback, timelines.'});

  if(s===2)return '<h2>Your company page</h2><p class="sub">This becomes your brand’s page — the place creators check before they apply.</p>'

   +'<div class="ob-row">'+obF('Company name','company.name',{ph:'e.g. Maple & Main'})+obF('Website','company.site',{opt:1,ph:'yourbrand.com'})+'</div>'

   +'<div class="ob-row">'+obF('Industry','company.industry',{ph:'e.g. Home & furniture'})+obF('Company size','company.size',{sel:OB_SIZES})+'</div>'

   +obF('One-line tagline','company.tagline',{opt:1,ph:'e.g. Practical furniture for small homes'})

   +obF('About the company','company.about',{area:1,ph:'What you make, who it’s for, and how you like to work with creators.'});

  if(s===3)return '<h2>What do you hire for?</h2><p class="sub">We use this to show your deals to the right creators.</p>'

   +'<div class="ob-field"><label>Creator niches</label>'+obChips('company.hires',OB_NICHES,5)+'</div>'

   +obF('Typical budget','company.budget',{ph:'e.g. $150–$300 per video',hint:'A range is fine. Creators apply faster when they can see it.'})

   +'<div class="ob-field"><label>Usage windows you usually license</label>'+obChips('company.usage',OB_USAGE)+'</div>'

   +'<div class="pf-toplist">'+PF_IC.bank+'<div><b>Payments go directly to creators.</b><br><span class="muted">CreatorsHire tracks what’s owed and when — it doesn’t hold funds.</span></div></div>';

  if(s===4){const p=Object.assign({},d,{kind:'business',own:true});const st=pfStrength(p);return '<h2>Looking good</h2><p class="sub">Here’s what creators will see. You can edit any of this later from your profile.</p>'

   +'<div class="pf-svc">'+[['You',d.name+(d.company&&d.company.role?', '+d.company.role:'')],['Headline',d.headline],['Company',(d.company||{}).name],['Hiring for',((d.company||{}).hires||[]).join(', ')],['Budget',(d.company||{}).budget]].map(r=>'<div class="pf-svc-row"><div><b>'+r[0]+'</b><p>'+esc(r[1]||'—')+'</p></div></div>').join('')+'</div>'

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

  +'</div></div><div class="pf-card ob-strength"><b>Profile strength, '+st.pct+'%</b><div class="pf-meter"><i style="width:'+st.pct+'%"></i></div><div class="small muted">'+(st.next?'Next: '+st.next.toLowerCase():'Everything brands look for is filled in.')+'</div></div>'}

function obValidate(){const d=ob.d,e={};if(ob.step===1){if(!(d.name||'').trim())e.name='Add your name so people know who they’re working with.';if(!(d.headline||'').trim())e.headline='A headline is the first line people read — add one, or use the suggestion.'}

 if(ob.kind==='creator'&&ob.step===3&&d.rate!==''&&d.rate!=null&&(+d.rate<0||isNaN(+d.rate)))e.rate='Enter a number, e.g. 200.';
 if(ob.kind==='creator'&&ob.step===3&&d.availability&&d.availability.capacity!==''&&d.availability.capacity!=null&&(isNaN(+d.availability.capacity)||+d.availability.capacity<1||+d.availability.capacity>50))e['availability.capacity']='Enter 1 to 50 videos a week.';

 if(ob.kind==='business'&&ob.step===2&&!((d.company||{}).name||'').trim())e['company.name']='Add your company name — it becomes your company page.';

 ob.errors=e;return !Object.keys(e).length}

function obGo(delta){if(delta>0&&!obValidate()){renderJoin();const f=document.querySelector('.ob-field.bad input,.ob-field.bad textarea');if(f)f.focus();return}

 const n=ob.step+delta,last=OB_STEPS[ob.kind].length;if(n<1){ob=null;renderJoin();return}if(n>last){obPublish();return}ob.step=n;renderJoin();window.scrollTo({top:0,behavior:'smooth'})}

function obPublish(){const all=pfStore();const d=JSON.parse(JSON.stringify(ob.d));

 if(ob.kind==='creator'){const T=(v,n)=>String(v||'').trim().slice(0,n);d.portfolio=(d.portfolio||[]).filter(p=>T(p.title,80)).map(p=>({title:T(p.title,80),type:p.type==='paid'||p.type==='spec'?p.type:'',brand:p.type==='paid'?T(p.brand,60):'',format:T(p.format,40),link:T(p.link,140),result:T(p.result,120),media:p.media||'',mediaPath:p.mediaPath||'',mediaMime:p.mediaMime||'',mediaName:p.mediaName||'',deal:p.type==='paid'?(p.deal||''):'',dealTitle:p.dealTitle||'',attested:p.type==='paid'&&!p.deal&&!!p.attested,consent:p.consent||'',shown:p.shown!==false}));d.availability=Object.assign({status:'available',from:'',capacity:'',note:''},d.availability||{});d.availability.note=T(d.availability.note,200);d.availability.capacity=d.availability.capacity?Math.max(1,Math.round(+d.availability.capacity)):'';d.exp=(d.exp||[]).filter(e=>T(e.role,80)||T(e.org,80)).map(e=>({role:T(e.role,80),org:T(e.org,80),dates:T(e.dates,40),detail:T(e.detail,200)}));d.partners=(d.partners||[]).filter(x=>T(x.brand,60)).map(x=>({brand:T(x.brand,60),what:T(x.what,120),year:T(x.year,12),result:T(x.result,120)}));d.rate=d.rate?Math.max(0,Math.round(+d.rate)):'';d.turn=d.turn?Math.max(1,Math.round(+d.turn)):''}

 all[ob.kind]=d;pfSave(all);const kind=ob.kind,was=ob.editing;ob=null;

 const nm=document.getElementById('workspaceName');if(nm)nm.textContent=d.name;

 /* No role flip here: role switching lives in Settings only. If the new
    profile is for the other side, say so and point at Settings. */
 var mismatch=(kind==='business')!==(role==='brand');
 PF_NOTICE=(was?'Profile updated':'Your profile is live — welcome to CreatorsHire')+(mismatch?(kind==='business'?'. You are viewing as a creator — switch roles in Settings to see your business profile.':'. You are viewing as a business — switch roles in Settings to see your creator profile.') : '');
 location.hash='#/profile'}

var PF_NOTICE='';

function obReset(){const all=pfStore();delete all[role==='brand'?'business':'creator'];pfSave(all);PF_NOTICE='Profile cleared. Your signed-in details will prefill it again.';renderCurrentProfile();renderHomeProfile()}

/* Step illustration for the profile wizard (B27, img/illus, decorative). */
function obArt(){const m={creator:['onboard-profile','step-apply','onboard-rates','onboard-work','step-handshake'],business:['onboard-profile','step-brief','step-apply','onboard-publish']};
 const f=(m[ob.kind]||[])[ob.step-1];return f?'<img class="ob-art" src="img/illus/'+f+'.svg" width="240" height="160" alt="">':''}
function renderJoin(){const root=document.getElementById('joinRoot');if(!root)return;document.title='Join CreatorsHire';

 if(!ob){const show=['jules','tara','dev'].map(id=>{const c=CREATORS.find(x=>x.id===id),x=CREATOR_EXTRA[id];return '<a class="ob-mini" href="#/in/'+id+'"><div class="cv">'+(CF_IMGS[id]?'<img src="'+CF_IMGS[id]+'" alt="">':(window.CH_IMG?CH_IMG.cover((c.niches||[])[0],{cls:'',sizes:'240px'}):''))+'</div><div class="av" style="background:'+pfBg(c)+'">'+pfInitials(c.name)+'</div><div class="bd"><div class="nm">'+esc(c.full)+'</div><div class="hl">'+esc(x.headline)+'</div><div class="rt">From <b>$'+c.rate+'</b> / video, '+esc(x.loc)+'</div></div></a>'}).join('');

  root.innerHTML='<div class="ob"><div class="ob-hero"><img class="ob-hero-img" src="img/photo/hero-studio-1024.svg" srcset="img/photo/hero-studio-640.svg 640w, img/photo/hero-studio-1024.svg 1024w" sizes="(min-width: 900px) 760px, 100vw" width="1024" height="576" alt="A phone on a small tripod filming a skincare bottle on linen, a creator\u2019s tabletop setup"><h1>Put your best work where brands are already looking.</h1><p class="lead">CreatorsHire is where UGC creators show the work that sells — and where brands find the people behind it. One profile, terms both sides can see, and every deal closed with a Digital Handshake.</p><div class="ob-pillars"><span>Profiles that pitch for you</span><span>Deals with clear usage</span><span>Digital Handshake sign-off</span><span>Direct pay — no commission</span></div></div>'

  +'<div class="ob-roles"><button class="ob-role" onclick="obStart(\'creator\',1);renderJoin()"><span class="ic">'+PF_IC.cam+'</span><h2>I’m a creator</h2><p>Build a profile that does the pitching for you.</p><ul><li>Headline, niches and rates in one place</li><li>Feature your best videos</li><li>Get found by brands hiring in your niche</li></ul><span class="go">Create creator profile</span></button>'

  +'<button class="ob-role" onclick="obStart(\'business\',1);renderJoin()"><span class="ic">'+PF_IC.brief+'</span><h2>I hire creators</h2><p>Set up your company page and start posting deals.</p><ul><li>A company page creators trust</li><li>Post deals with clear usage windows</li><li>Pay creators directly — no middleman</li></ul><span class="go">Create business profile</span></button></div>'

  +'<div class="ob-show"><h2>Profiles on CreatorsHire</h2><div class="ob-showgrid">'+show+'</div><p class="ob-fine">The three profiles below are samples — every person, brand and rate shown is fictional demo data. Your profile is saved only in this browser.</p></div></div>';return}

 const steps=OB_STEPS[ob.kind];

 root.innerHTML='<div class="ob"><div class="ob-steps">'+steps.map((t,i)=>'<div class="ob-step'+(i+1===ob.step?' on':i+1<ob.step?' done':'')+'"><i></i>'+(i+1)+'. '+t+'</div>').join('')+'</div>'

  +'<div class="ob-wiz"><div class="pf-card ob-form">'+obArt()+obStepHTML()

  +'<div class="ob-nav"><button class="pf-btn quiet" onclick="obGo(-1)">'+(ob.step===1?(ob.editing?'Cancel':'Back'):'Back')+'</button><span class="sp"></span>'+(ob.step<steps.length&&ob.step>1?'<button class="pf-more" style="margin:0 8px 0 0" onclick="ob.step='+steps.length+';renderJoin()">Skip for now</button>':'')+'<button class="pf-btn primary" onclick="obGo(1)">'+(ob.step===steps.length?(ob.editing?'Save changes':'Publish profile'):'Continue')+'</button></div>'

  +'</div><aside class="ob-prev" id="obPreview"></aside></div></div>';

  obPreview()}

/* Link a post author to their profile or company page; unknown authors stay plain text. */
function authorHref(a){if(!a)return '';if(a.name==='You')return '#/profile';const c=creatorByName(a.name);if(c)return '#/in/'+c.id;if(CAMPAIGNS.some(x=>x.brand===a.name))return brandHref(a.name);return ''}

function authorLink(a,cls,inner){const h=authorHref(a);return h?'<a class="'+cls+'" href="'+h+'">'+inner+'</a>':'<span class="'+cls+'">'+inner+'</span>'}
