-- EXPERIMENT, scratch databases only. Same body as my_deals() with the pairs/mine CTEs driven from the caller's own rows.
CREATE OR REPLACE FUNCTION public.my_deals_exp()
 RETURNS TABLE(brief_id uuid, creator_id uuid, org_id uuid, org_name text, creator_name text, title text, brief_status brief_status, brief_version integer, my_side agreement_party, my_org_role org_role, application_status application_status, applied_at timestamp with time zone, invitation_id uuid, invitation_status invitation_status, invitation_version integer, latest_agreement_id uuid, latest_version integer, latest_status text, latest_turn text, latest_hash text, executed_agreement_id uuid, executed_version integer, delivery_status text, last_activity timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with org_ids as (select om.org_id from public.org_memberships om where om.user_id = auth.uid()),
  pairs as (
    select a.brief_id, a.creator_id from public.applications a where a.creator_id = auth.uid()
    union select i.brief_id, i.creator_id from public.invitations i where i.creator_id = auth.uid()
    union select g.brief_id, g.creator_id from public.agreement_versions g where g.creator_id = auth.uid()
    union select a.brief_id, a.creator_id from public.briefs b join public.applications a on a.brief_id = b.id where b.org_id in (select org_id from org_ids)
    union select i.brief_id, i.creator_id from public.briefs b join public.invitations i on i.brief_id = b.id where b.org_id in (select org_id from org_ids)
    union select g.brief_id, g.creator_id from public.briefs b join public.agreement_versions g on g.brief_id = b.id where b.org_id in (select org_id from org_ids)
  ), mine as (
    select p.brief_id, p.creator_id, b.org_id, b.status, b.current_version, b.created_at
    from pairs p join public.briefs b on b.id = p.brief_id
  )
  select m.brief_id, m.creator_id, m.org_id, o.name, pr.display_name,
         v.title, m.status, m.current_version,
         case when m.creator_id = auth.uid() then 'creator'::public.agreement_party
              else 'business'::public.agreement_party end,
         (select om.role from public.org_memberships om where om.org_id = m.org_id and om.user_id = auth.uid()),
         ap.status, ap.created_at,
         inv.id, inv.status, inv.brief_version,
         la.id, la.version, st.s,
         case when la.id is null or st.s is null then null
              when st.s not in ('pending', 'partially_accepted') then null
              when not exists (select 1 from public.agreement_acceptances x where x.agreement_id = la.id and x.party = 'creator')
                then 'creator'
              else 'business' end,
         la.terms_hash,
         ex.id, ex.version,
         case when ex.id is null then null else (select ds.status from public.delivery_summary(ex.id) ds) end,
         greatest(m.created_at, ap.created_at, inv.created_at, inv.responded_at, la.created_at,
                  (select max(x.accepted_at) from public.agreement_acceptances x where x.agreement_id = la.id))
  from mine m
  join public.organizations o on o.id = m.org_id
  join public.profiles pr on pr.id = m.creator_id
  join public.brief_versions v on v.brief_id = m.brief_id and v.version = m.current_version
  left join public.applications ap on ap.brief_id = m.brief_id and ap.creator_id = m.creator_id
  left join lateral (select * from public.invitations i where i.brief_id = m.brief_id and i.creator_id = m.creator_id
                     order by i.created_at desc limit 1) inv on true
  left join lateral (select * from public.agreement_versions g where g.brief_id = m.brief_id and g.creator_id = m.creator_id
                     order by g.version desc limit 1) la on true
  left join lateral (select public.agreement_status(la.id) as s) st on true
  left join public.agreement_versions ex on ex.id = public.current_executed_agreement(m.brief_id, m.creator_id)
  order by 24 desc nulls last;
$function$

;
