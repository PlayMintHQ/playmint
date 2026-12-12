-- Staging only. Server-side admission, outcome and fiscal reconciliation.
create table public.pm_creation (
 run uuid primary key, actor text not null, brief_key text not null, mode text not null,
 family text not null, tier text not null, premium_reference boolean not null default false,
 started timestamptz not null default now(), touched timestamptz not null default now(), ended timestamptz,
 state text not null default 'open', admitted boolean not null default false,
 plan_key text, expected text[], assets jsonb not null default '{}', quota_unit boolean not null default false,
 billing_month date not null default date_trunc('month',now() at time zone 'UTC')::date);
create index pm_creation_admit on public.pm_creation(actor,billing_month,state);
alter table public.pm_creation enable row level security;
revoke all on public.pm_creation from public,anon,authenticated;
grant select on public.pm_creation to service_role;
alter table public.pm_art_attempt add column operations text[], add column receipts jsonb,
 add column provider_outcome text, add column reconciled_microusd bigint check(reconciled_microusd>=0);

create function public.pm_creation_event(k uuid, who text, event text, details jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare c public.pm_creation%rowtype; lim int; begin
 perform pg_advisory_xact_lock(hashtextextended(who,0));
 select * into c from public.pm_creation where run=k for update;
 if found and c.actor<>who then return 'invalid'; end if;
 if event='open' then
   if c.run is not null then
     if c.brief_key<>details->>'key' or c.mode<>details->>'mode' or c.family<>details->>'family' then return 'invalid'; end if;
     if c.state<>'open' then return 'closed'; end if;
     return 'ok';
   end if;
   if (select count(*) from public.pm_creation where actor=who and started>now()-interval '10 minutes')>=18 then return 'busy'; end if;
   insert into public.pm_creation(run,actor,brief_key,mode,family,tier,premium_reference)
     values(k,who,details->>'key',details->>'mode',details->>'family',details->>'tier',coalesce((details->>'reference')::boolean,false)); return 'ok';
 end if;
 if c.run is null then return 'missing'; end if;
 if event='played' and c.state='played' then return 'ok'; end if;
 if c.state<>'open' or c.touched<now()-interval '12 minutes' or c.started<now()-interval '2 hours' then return 'closed'; end if;
 if event='admit' then
   if (select count(*) from public.pm_art_attempt where run_id=k)>=64 then return 'busy'; end if;
   if not c.admitted then
     update public.pm_creation set state='expired',ended=now() where actor=who and state='open' and touched<now()-interval '12 minutes';
     if (select count(*) from public.pm_creation where actor=who and admitted and state='open')>=2 then return 'busy'; end if;
     lim:=case c.tier when 'free' then 3 when 'founder' then 50 when 'creator' then 100 when 'premium' then 200 end;
     if lim is not null and (select count(*) from public.pm_creation where actor=who and billing_month=c.billing_month and
        (quota_unit or (admitted and state='open')))>=lim then return 'quota'; end if;
   end if;
   update public.pm_creation set admitted=true,touched=now() where run=k;
 elsif event='bind-plan' then
   if c.plan_key is not null and c.plan_key<>details->>'key' then return 'invalid'; end if;
   update public.pm_creation set plan_key=details->>'key' where run=k;
 elsif event='plan' then
   update public.pm_creation set premium_reference=premium_reference or coalesce((details->>'reference')::boolean,false),expected=array(select jsonb_array_elements_text(details->'slots')),touched=now() where run=k;
 elsif event='asset' then
   if c.expected is null or not(details->>'slot'=any(c.expected)) then return 'invalid'; end if;
   update public.pm_creation set assets=jsonb_build_object(details->>'slot',details->>'source')||assets,touched=now() where run=k;
 elsif event='replayed' and c.expected is null then
   update public.pm_creation set state='local-replay',ended=now() where run=k;
 elsif event='played' then
   if c.expected is null or not(c.assets ?& c.expected) then return 'incomplete'; end if;
   update public.pm_creation set state='played',ended=now(),quota_unit=c.admitted and (exists(
     select from jsonb_each_text(c.assets) where value in ('generated','derived-enemy')) or exists(select from public.pm_art_attempt where run_id=k and provider_route='gemini:plan' and charged>0)) where run=k;
 elsif event='failed' then
   update public.pm_creation set state='failed',ended=now() where run=k;
 else return 'invalid'; end if;
 return 'ok';
end $$;
revoke all on function public.pm_creation_event(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.pm_creation_event(uuid,text,text,jsonb) to service_role;

-- Filter before ranking: unrelated visitors and styles cannot evict useful candidates.
create function public.pm_art_scoped_candidates(words text, game_mode text, family text, scope_key text, camera text)
returns table(asset jsonb) language sql stable set search_path='' as $$
 with terms as (select to_tsquery('simple',string_agg(quote_literal(t),' | ')) q
 from unnest(tsvector_to_array(to_tsvector('simple',left(words,2400)))) t where length(t)>2 and t not in ('with','the','and','une','avec','des','les','dans','edit')),
 ranked as (select payload,to_tsvector('simple',coalesce(payload->>'subject','')||' '||coalesce(payload->>'world','')||' '||coalesce(payload->>'style','')) doc
 from public.pm_art_catalog where payload->>'origin'='generated' and payload->>'mode'=game_mode
 and coalesce(payload->>'artFamily','pixel')=family and payload->>'cacheScope'=scope_key
 and not(payload ? 'privateReferenceOwner') and (payload->>'arenaPerspective') is not distinct from camera)
 select jsonb_build_object('id',payload->>'id') from ranked,terms where doc @@ q order by ts_rank(doc,q) desc,payload->>'id' limit 12;
$$;
revoke all on function public.pm_art_scoped_candidates(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.pm_art_scoped_candidates(text,text,text,text,text) to service_role;

create function public.pm_art_settle_receipts(k text, amount bigint, receipts_in jsonb, outcome text)
returns boolean language plpgsql set search_path='' as $$
begin
 if not public.pm_art_settle(k,amount) then return false; end if;
 update public.pm_art_attempt set receipts=receipts_in,provider_outcome=outcome,
 operations=array(select r->>'operation' from jsonb_array_elements(receipts_in) r) where id=k;
 return true;
end $$;
revoke all on function public.pm_art_settle_receipts(text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.pm_art_settle_receipts(text,bigint,jsonb,text) to service_role;

-- One row per creation; rejected requests, unknown usage and invoices stay distinct.
create view public.pm_creation_costs with (security_invoker=true) as
select c.run,c.mode,c.family,c.tier,c.premium_reference,c.started,c.billing_month,c.quota_unit,
 case when c.state='open' and c.touched<now()-interval '12 minutes' then 'expired' else c.state end as state,
 extract(epoch from (c.ended-c.started)) as elapsed_seconds,
 (select count(*) from jsonb_each_text(c.assets)) as resolved_slots,
 (select count(*) from jsonb_each_text(c.assets) where value='generated-cache') as cache_hits,
 ledger.recorded_microusd,ledger.pending_microusd,ledger.billed_microusd,ledger.unknown_pricing,
 usage.image_calls,usage.text_calls,usage.redraws,usage.reference_analysis_microusd
from public.pm_creation c
cross join lateral (select coalesce(sum(charged),0) as recorded_microusd,
 coalesce(sum(ceiling) filter(where charged is null),0) as pending_microusd,
 case when count(*)=count(reconciled_microusd) then coalesce(sum(reconciled_microusd),0) end as billed_microusd,
 count(*) filter(where charged is null or (charged>0 and (receipts is null or exists(select from jsonb_array_elements(receipts) r where r->>'estimateMicrousd' is null)))) as unknown_pricing
 from public.pm_art_attempt a where a.run_id=c.run) ledger
cross join lateral (select count(*) filter(where r->>'operation'='image') as image_calls,
 count(*) filter(where r->>'operation'<>'image') as text_calls,
 count(*) filter(where r->>'regeneration'='true') as redraws,
 sum((r->>'estimateMicrousd')::bigint) filter(where r->>'operation'='reference-analysis') as reference_analysis_microusd
 from public.pm_art_attempt a cross join lateral jsonb_array_elements(a.receipts) r where a.run_id=c.run) usage;
revoke all on public.pm_creation_costs from public,anon,authenticated;
grant select on public.pm_creation_costs to service_role;

-- Bound paid file analysis separately, including analyses that never become games.
create function public.pm_reference_hold(k text, run uuid, visitor text, amount bigint, route text, run_limit bigint, day_limit bigint)
returns boolean language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(visitor,0));
 if route<>'gemini:reference-analysis' or (select count(*) from public.pm_art_attempt a where a.guest=visitor and a.provider_route=route and a.created_at>now()-interval '10 minutes')>=8 or
 (select count(*) from public.pm_art_attempt a where a.guest=visitor and a.provider_route=route and a.charged is null and a.created_at>now()-interval '12 minutes')>=2 then return false; end if;
 return public.pm_art_hold(k,run,visitor,amount,route,run_limit,day_limit);
end $$;
revoke all on function public.pm_reference_hold(text,uuid,text,bigint,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.pm_reference_hold(text,uuid,text,bigint,text,bigint,bigint) to service_role;

-- Run for a closed cohort with an explicit EUR per USD conversion.
create function public.pm_unit_economics(from_time timestamptz, to_time timestamptz, eur_per_usd numeric)
returns table(mode text, family text, attempts bigint, playable bigint, quota_games bigint, failures bigint,
 recorded_usd numeric, pending_usd numeric, invoiced_usd numeric, cache_rate numeric, estimated_eur_per_new_game numeric, band text)
language sql stable set search_path='' as $$
 with totals as (select c.mode,c.family,count(*) n,count(*) filter(where c.state='played') p,
 count(*) filter(where c.quota_unit) g,count(*) filter(where c.state in ('failed','expired')) f,
 sum(c.recorded_microusd)/1e6 est,sum(c.pending_microusd)/1e6 pending,
 case when count(*)=count(c.billed_microusd) then sum(c.billed_microusd)/1e6 end billed,
 sum(c.cache_hits)::numeric/nullif(sum(c.resolved_slots),0) cache,
 sum(c.unknown_pricing) unknown,count(*) filter(where c.state='open') active
 from public.pm_creation_costs c where c.started>=from_time and c.started<to_time group by c.mode,c.family),
 units as (select *,case when eur_per_usd>0 and pending=0 and unknown=0 and active=0 then est*eur_per_usd/nullif(g,0) end unit from totals)
 select mode,family,n,p,g,f,est,pending,billed,cache,unit,
 case when unit is null then 'unmeasured' when unit>=0.05 then 'critical' when unit>=0.02 then 'watch' when unit>0.01 then 'above_target' else 'target' end from units;
$$;
revoke all on function public.pm_unit_economics(timestamptz,timestamptz,numeric) from public,anon,authenticated;
grant execute on function public.pm_unit_economics(timestamptz,timestamptz,numeric) to service_role;
