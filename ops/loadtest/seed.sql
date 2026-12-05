-- HC-21.09 seed: synthetic data only, run as superuser on a SCRATCH database. Usage: psql -v n=20000 -f seed.sql
-- Deterministic ids: md5('c'||i)::uuid etc. Triggers are skipped (session_replication_role=replica) for bulk speed;
-- derived rows the triggers would create (notifications) are seeded explicitly instead.
\set ON_ERROR_STOP on
-- Safety: refuse to run anywhere except a scratch database named load_*.
do $$ begin if current_database() not like 'load\_%' then raise exception 'scratch databases named load_* only (this is %)', current_database(); end if; end $$;
select setseed(0.42);
set session_replication_role = replica;
\timing on
\set orgs   (:n / 5)
\set bizu   (:n * 3 / 10)
\set briefs (:n * 8 / 10)

-- creators
insert into auth.users (id,email) select md5('c'||i)::uuid, 'c'||i||'@example.test' from generate_series(0,:n-1) i;
insert into profiles (id,account_type,display_name,headline,bio,location,is_discoverable,created_at)
select md5('c'||i)::uuid,'creator','Creator '||i,'UGC creator '||i,'Synthetic bio '||i,
       (array['Austin','Denver','Miami','Chicago','Seattle','Remote'])[1+i%6], i%10<>0, now()-(i%400||' days')::interval
from generate_series(0,:n-1) i;
insert into creator_profiles (user_id,niches,skills,formats,languages,rate_usd,turnaround_days,availability,open_to_deals,onboarded_at,updated_at)
select md5('c'||i)::uuid,
  array[(array['beauty','home','tech','food','fitness','fashion','travel','gaming'])[1+i%8]],
  array['hooks','editing'], array[(array['ugc-video','photo','review','unboxing'])[1+i%4]],
  array[(array['English','Spanish','French'])[1+i%3]], 50+(i%40)*10, 2+i%12, (array['available','unavailable','limited'])[1+i%3],
  true, now(), now()-(i%200||' days')::interval
from generate_series(0,:n-1) i;
insert into portfolio_items (creator_id,position,title,kind,brand,format,created_at)
select md5('c'||(i%:n))::uuid, i/:n, 'Piece '||i, 'spec','Example Brand','ugc-video', now() from generate_series(0,:n*3-1) i;
insert into follows (follower_id,followee_id) select distinct md5('c'||i)::uuid, md5('c'||((i*31+k*7+1)%:n))::uuid
from generate_series(0,:n-1) i, generate_series(0,4) k where i<>((i*31+k*7+1)%:n);

-- businesses
insert into auth.users (id,email) select md5('u'||i)::uuid,'u'||i||'@example.test' from generate_series(0,:bizu-1) i;
insert into profiles (id,account_type,display_name,headline,created_at)
select md5('u'||i)::uuid,'business','Business user '||i,'Hiring', now() from generate_series(0,:bizu-1) i;
insert into organizations (id,kind,name,created_by) select md5('o'||i)::uuid,((array['brand','agency'])[1+i%2])::organization_kind,'Org '||i, md5('u'||i)::uuid from generate_series(0,:orgs-1) i;
insert into org_memberships (org_id,user_id,role)
select md5('o'||(i%:orgs))::uuid, md5('u'||i)::uuid, case when i<:orgs then 'owner' else 'member' end::org_role from generate_series(0,:bizu-1) i;

-- briefs: 70% open
insert into briefs (id,org_id,status,created_by,created_at,updated_at)
select md5('b'||i)::uuid, md5('o'||(i%:orgs))::uuid, (case when i%10<7 then 'open' when i%10<9 then 'closed' else 'draft' end)::brief_status,
       md5('u'||(i%:orgs))::uuid, now()-((i%120)||' days')::interval, now()-((i%120)||' days')::interval from generate_series(0,:briefs-1) i;
insert into brief_versions (brief_id,version,title,description,budget_minor,currency,deadline,deadline_time_zone,usage,paid_usage_days,deliverable_count,revision_allowance,platforms,created_by,created_at,compensation)
select md5('b'||i)::uuid,1,'Brief '||i||' '||(array['skincare','coffee','app launch','fitness gear','snack box','travel gadget'])[1+i%6],
  'Synthetic brief description '||i||' looking for authentic short video content',
  (30000+(i%50)*5000)::bigint,'USD',current_date+(5+i%60),'America/Chicago',
  (case when i%3=0 then 'organic' else 'paid' end)::usage_scope, case when i%3=0 then null else 30 end, 1+i%5, 2,
  (array['TikTok','Instagram','YouTube'])[1+i%3], md5('u'||(i%:orgs))::uuid, now()-((i%120)||' days')::interval,'paid'
from generate_series(0,:briefs-1) i;

-- applications: 10 per brief, unique (brief, creator)
insert into applications (brief_id,creator_id,brief_version,note,status,created_at)
select md5('b'||b)::uuid, md5('c'||((b*37+k*101)%:n))::uuid, 1, 'I would love to make this.', 'applied', now()-((b%120)||' days')::interval+(k||' hours')::interval
from generate_series(0,:briefs-1) b, generate_series(0,9) k;
insert into saved_briefs (creator_id,brief_id) select distinct md5('c'||((b*17+k*5)%:n))::uuid, md5('b'||b)::uuid
from generate_series(0,:briefs-1) b, generate_series(0,1) k;

-- deals: first applicant of every 8th brief gets an executed agreement (v1), accepted by both sides
create temp table deals as select b, md5('b'||b)::uuid bid, md5('o'||(b%:orgs))::uuid oid, md5('c'||((b*37)%:n))::uuid cid, md5('u'||(b%:orgs))::uuid uid
from generate_series(0,:briefs-1) b where b%8=0;
insert into agreement_versions (id,brief_id,org_id,creator_id,version,amount_minor,currency,payment_due_days,deliverables,production_deadline,revision_allowance,usage,paid_usage_days,whitelisting,ai_and_likeness,cancellation_terms,dispute_procedure,terms_hash,proposed_by,review_days,created_at)
select md5('a'||b)::uuid,bid,oid,cid,1,100000,'USD',30,'3 videos',current_date+30,2,'paid'::usage_scope,30,'not_permitted'::permission_choice,'not_permitted'::permission_choice,'Standard','Standard',md5('t'||b)||md5('u'||b),uid,7,now()-((b%90)||' days')::interval from deals;
insert into agreement_acceptances (agreement_id,party,accepted_by,terms_hash,accepted_at)
select md5('a'||b)::uuid,'business'::agreement_party,uid,md5('t'||b)||md5('u'||b),now() from deals
union all select md5('a'||b)::uuid,'creator'::agreement_party,cid,md5('t'||b)||md5('u'||b),now() from deals;
insert into org_hires (org_id,brief_id,creator_id,agreement_id) select oid,bid,cid,md5('a'||b)::uuid from deals;

-- messages on 8% of application threads (skewed), ~25 per thread => 2N total
insert into messages (brief_id,creator_id,sender_id,body,created_at)
select md5('b'||b)::uuid, md5('c'||((b*37)%:n))::uuid,
       case when m%2=0 then md5('c'||((b*37)%:n))::uuid else md5('u'||(b%:orgs))::uuid end,
       'Synthetic message '||m||' lorem ipsum dolor sit amet', now()-((b%120)||' days')::interval+(m||' minutes')::interval
from generate_series(0,:briefs-1) b, generate_series(0,24) m, (select 0 k) kk where b%10=0;

-- notifications: skewed toward a small set of heavy users
insert into notifications (user_id,category,kind,title,body,brief_id,created_at,read_at)
select md5('c'||floor(:n*random()^2)::int)::uuid, (array['applications','messages','agreements','deliveries'])[1+i%4],'synthetic','Notification '||i,'',null,
       now()-((i%90)||' days')::interval-(i||' seconds')::interval, case when i%3=0 then now() else null end
from generate_series(0,:n*15-1) i;

-- community
insert into posts (id,author_id,body,tags,created_at) select md5('p'||i)::uuid, md5('c'||(i%:n))::uuid,'Synthetic post '||i||' about making better hooks', array['tips'], now()-((i%200)||' days')::interval-(i||' seconds')::interval from generate_series(0,:n*3-1) i;
insert into post_reactions (post_id,user_id,kind) select distinct md5('p'||p)::uuid, md5('c'||((p*13+k*29)%:n))::uuid,'applause' from generate_series(0,:n*3-1) p, generate_series(0,3) k;
insert into post_comments (post_id,author_id,body,created_at) select md5('p'||(i%(:n*3)))::uuid, md5('c'||((i*7)%:n))::uuid,'Synthetic comment '||i, now()-((i%100)||' days')::interval from generate_series(0,:n*4-1) i;
set session_replication_role = origin;
analyze;
select 'rows' k, relname, n_live_tup from pg_stat_user_tables where schemaname='public' and n_live_tup>0 order by n_live_tup desc;
