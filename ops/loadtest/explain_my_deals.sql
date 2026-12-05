-- usage: psql -d load_m -v uid=<32-hex user id, e.g. md5('c5')> -f explain_my_deals.sql
-- 1) the pairs/mine CTEs exactly as written in my_deals(); 2) an experimental rewrite driven from the caller's own rows.
explain (analyze, buffers, costs off, timing off, summary on)
with pairs as (
    select a.brief_id, a.creator_id from public.applications a
    union select i.brief_id, i.creator_id from public.invitations i
    union select g.brief_id, g.creator_id from public.agreement_versions g
  ), mine as (
    select p.brief_id, p.creator_id, b.org_id, b.status, b.current_version, b.created_at
    from pairs p join public.briefs b on b.id = p.brief_id
    where p.creator_id = :'uid'::uuid
       or b.org_id in (select om.org_id from public.org_memberships om where om.user_id = :'uid'::uuid)
  )
select count(*) from mine;

-- experimental rewrite (scratch only): drive from the user's own rows instead of every row
explain (analyze, buffers, costs off, timing off, summary on)
with mine as (
    select a.brief_id, a.creator_id from public.applications a where a.creator_id = :'uid'::uuid
    union select i.brief_id, i.creator_id from public.invitations i where i.creator_id = :'uid'::uuid
    union select g.brief_id, g.creator_id from public.agreement_versions g where g.creator_id = :'uid'::uuid
    union
    select a.brief_id, a.creator_id from public.briefs b join public.applications a on a.brief_id = b.id
      where b.org_id in (select om.org_id from public.org_memberships om where om.user_id = :'uid'::uuid)
    union
    select i.brief_id, i.creator_id from public.briefs b join public.invitations i on i.brief_id = b.id
      where b.org_id in (select om.org_id from public.org_memberships om where om.user_id = :'uid'::uuid)
    union
    select g.brief_id, g.creator_id from public.briefs b join public.agreement_versions g on g.brief_id = b.id
      where b.org_id in (select om.org_id from public.org_memberships om where om.user_id = :'uid'::uuid)
)
select count(*) from mine;
