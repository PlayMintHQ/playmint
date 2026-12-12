-- Apply only to the PlayMint staging project. Preserve usage and unsettled attempts.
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
update public.pm_art_wallet set gemini_uncapped=true where singleton;
