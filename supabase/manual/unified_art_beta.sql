-- Install manually in an isolated preproduction database. Empty budget by default.
begin;
create table if not exists public.pm_art_wallet (
  singleton boolean primary key default true check(singleton),
  approved_micro bigint not null default 0 check(approved_micro between 0 and 10000000),
  held_micro bigint not null default 0 check(held_micro>=0)
);
insert into public.pm_art_wallet(singleton) values(true) on conflict do nothing;
create table if not exists public.pm_art_attempt (
  id text primary key, run_id uuid not null, guest text not null,
  created_at timestamptz not null default now(), ceiling bigint not null check(ceiling>0),
  charged bigint check(charged>=0), provider_route text not null
);
create index if not exists pm_art_run on public.pm_art_attempt(run_id);
create index if not exists pm_art_guest_day on public.pm_art_attempt(guest,created_at);
create table if not exists public.pm_art_catalog (
  id text primary key, payload jsonb not null, created_at timestamptz not null default now()
);
alter table public.pm_art_wallet enable row level security;
alter table public.pm_art_attempt enable row level security;
alter table public.pm_art_catalog enable row level security;
revoke all on public.pm_art_wallet,public.pm_art_attempt,public.pm_art_catalog from public,anon,authenticated;
grant select,insert,update on public.pm_art_wallet,public.pm_art_attempt,public.pm_art_catalog to service_role;
alter table public.pm_art_wallet add column if not exists gemini_uncapped boolean not null default false;
create or replace function public.pm_art_hold(k text, run uuid, visitor text, amount bigint, route text, run_limit bigint, day_limit bigint)
returns boolean language plpgsql set search_path = '' as $$
declare wallet public.pm_art_wallet%rowtype;
begin
  select * into strict wallet from public.pm_art_wallet where singleton for update;
  if amount is null or amount<=0 or exists(select from public.pm_art_attempt where id=k) then return false; end if;
  if wallet.gemini_uncapped then
    -- Only Gemini may create new paid work in this preview. Historic rows retain their provider.
    if route is null or route !~ '^gemini(:[a-z_-]+)?([+]gemini(:[a-z_-]+)?)*$' then return false; end if;
  else
    if run_limit is null or day_limit is null or amount>run_limit or wallet.held_micro+amount>wallet.approved_micro then return false; end if;
    if amount+(select coalesce(sum(coalesce(charged,ceiling)),0) from public.pm_art_attempt where run_id=run)>run_limit then return false; end if;
    if amount+(select coalesce(sum(coalesce(charged,ceiling)),0) from public.pm_art_attempt where guest=visitor and created_at>=now()-interval '24 hours')>day_limit then return false; end if;
  end if;
  insert into public.pm_art_attempt(id,run_id,guest,ceiling,provider_route) values(k,run,visitor,amount,route);
  update public.pm_art_wallet set held_micro=held_micro+amount where singleton;
  return true;
end $$;
create or replace function public.pm_art_settle(k text, actual bigint)
returns boolean language plpgsql set search_path = '' as $$
declare ceiling_micro bigint;
begin
  perform 1 from public.pm_art_wallet where singleton for update;
  select ceiling into ceiling_micro from public.pm_art_attempt where id=k and charged is null for update;
  if not found or actual is null or actual<0 or actual>ceiling_micro then return false; end if;
  update public.pm_art_attempt set charged=actual where id=k;
  update public.pm_art_wallet set held_micro=held_micro-(ceiling_micro-actual) where singleton;
  return true;
end $$;
revoke all on function public.pm_art_hold(text,uuid,text,bigint,text,bigint,bigint),public.pm_art_settle(text,bigint) from public,anon,authenticated;
grant execute on function public.pm_art_hold(text,uuid,text,bigint,text,bigint,bigint),public.pm_art_settle(text,bigint) to service_role;
create table if not exists public.pm_art_lease (
  id text primary key, owner uuid not null, expires timestamptz not null
);
alter table public.pm_art_lease enable row level security;
revoke all on public.pm_art_lease from public,anon,authenticated;
grant select,insert,update,delete on public.pm_art_lease to service_role;
create or replace function public.pm_art_claim(k text, worker uuid)
returns boolean language sql set search_path = '' as $$
  with lease as (
    insert into public.pm_art_lease(id,owner,expires) values(k,worker,now()+interval '6 minutes')
    on conflict(id) do update set owner=excluded.owner,expires=excluded.expires
      where public.pm_art_lease.expires<now() returning id
  ) select exists(select from lease);
$$;
create or replace function public.pm_art_release(k text, worker uuid)
returns void language sql set search_path = '' as $$
  delete from public.pm_art_lease where id=k and owner=worker;
$$;
revoke all on function public.pm_art_claim(text,uuid),public.pm_art_release(text,uuid) from public,anon,authenticated;
grant execute on function public.pm_art_claim(text,uuid),public.pm_art_release(text,uuid) to service_role;
-- Search metadata only. Image bytes stay out of the planner and search index.
create index if not exists pm_art_catalog_search on public.pm_art_catalog using gin
 (to_tsvector('simple', coalesce(payload->>'subject','') || ' ' || coalesce(payload->>'world','') || ' ' || coalesce(payload->>'style','')))
 where payload->>'origin'='generated';
create or replace function public.pm_art_candidates(words text, game_mode text)
returns table(asset jsonb) language sql stable set search_path = '' as $$
  with query as (
    select to_tsquery('simple',string_agg(quote_literal(t),' | ')) q
    from unnest(tsvector_to_array(to_tsvector('simple',left(words,2400)))) t
    where length(t)>2 and t not in ('with','the','and','une','avec','des','les','dans','edit')
  ), candidates as (
    select payload, to_tsvector('simple',coalesce(payload->>'subject','') || ' ' || coalesce(payload->>'world','') || ' ' || coalesce(payload->>'style','')) document
    from public.pm_art_catalog where payload->>'origin'='generated' and payload->>'mode'=game_mode
  )
  select jsonb_build_object('id',payload->>'id','slot',payload->>'role','subject',payload->>'subject',
    'world',payload->>'world','style',payload->>'style','mode',game_mode,'body',payload->>'body','rights',payload->'rights')
  from candidates,query where document @@ q order by ts_rank(document,q) desc,payload->>'id' limit 12;
$$;
revoke all on function public.pm_art_candidates(text,text) from public,anon,authenticated;
grant execute on function public.pm_art_candidates(text,text) to service_role;
commit;

