\set ON_ERROR_STOP on
-- Safety: refuse to run anywhere except a scratch database named load_*.
do $$ begin if current_database() not like 'load\_%' then raise exception 'scratch databases named load_* only (this is %)', current_database(); end if; end $$;
-- Scratch-only helper: lets a pgbench client keep going when an RPC raises (rate limit, duplicate) and records the outcome.
create unlogged table if not exists public.bench_outcome(name text, ok boolean, err text);
grant insert on public.bench_outcome to authenticated;
create or replace function public.bench_try(name text, stmt text) returns void language plpgsql as $$
begin
  execute stmt;
  insert into public.bench_outcome values (name, true, null);
exception when others then
  insert into public.bench_outcome values (name, false, left(sqlerrm, 80));
end $$;
grant execute on function public.bench_try(text, text) to authenticated;
