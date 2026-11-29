-- Private paid-AI ledger. Run on an isolated database first.
begin;
create schema playmint_ai_private;
revoke all on schema playmint_ai_private from public, anon, authenticated, service_role;

create table playmint_ai_private.ai_spend_policy (
  namespace text primary key check (namespace ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  paused boolean not null default true,
  gemini_paused boolean not null default false,
  pixellab_paused boolean not null default false,
  daily_limit bigint not null default 4000000 check (daily_limit between 1 and 1000000000000),
  monthly_limit bigint not null default 60000000 check (monthly_limit between 1 and 1000000000000),
  gemini_daily_limit bigint check (gemini_daily_limit between 1 and 1000000000000),
  gemini_monthly_limit bigint check (gemini_monthly_limit between 1 and 1000000000000),
  pixellab_daily_limit bigint check (pixellab_daily_limit between 1 and 1000000000000),
  pixellab_monthly_limit bigint check (pixellab_monthly_limit between 1 and 1000000000000),
  early_percent smallint not null default 50,
  priority_percent smallint not null default 80,
  pricing_version text not null default 'gemini-standard-2026-11',
  check (early_percent > 0 and early_percent < priority_percent and priority_percent < 100)
);

create table playmint_ai_private.ai_spend_periods (
  namespace text not null references playmint_ai_private.ai_spend_policy,
  scope text not null check (scope in ('all', 'gemini', 'pixellab')),
  period_kind text not null check (period_kind in ('day', 'month')),
  period_start date not null,
  reserved bigint not null default 0 check (reserved >= 0),
  estimated bigint not null default 0 check (estimated >= 0),
  uncertain bigint not null default 0 check (uncertain >= 0),
  primary key (namespace, scope, period_kind, period_start)
);

create table playmint_ai_private.ai_provider_attempts (
  namespace text not null references playmint_ai_private.ai_spend_policy,
  id uuid not null,
  provider text not null check (provider in ('gemini', 'pixellab')),
  operation text not null check ((provider = 'gemini' and operation in ('image', 'json'))
                              or (provider = 'pixellab' and operation in ('estimate', 'start'))),
  model text not null check (char_length(model) between 1 and 80),
  pricing_version text not null,
  retry boolean not null,
  day_start date not null,
  month_start date not null,
  state text not null check (state in ('reserved', 'dispatched', 'cancelled', 'settled')),
  reserved_cost bigint not null check (reserved_cost between 1 and 1000000000000),
  estimated_cost bigint check (estimated_cost between 0 and 1000000000000),
  outcome text check (outcome in ('succeeded', 'failed', 'unknown')),
  provider_usage jsonb check (jsonb_typeof(provider_usage) = 'object' and octet_length(provider_usage::text) <= 1024),
  failure_kind text check (failure_kind ~ '^[a-z][a-z-]{0,39}$'),
  created_at timestamptz not null,
  dispatched_at timestamptz,
  settled_at timestamptz,
  reconciliation_reference text check (char_length(reconciliation_reference) <= 120),
  primary key (namespace, id)
);
create index ai_provider_attempts_by_day on playmint_ai_private.ai_provider_attempts (namespace, day_start);
create index ai_provider_attempts_by_month on playmint_ai_private.ai_provider_attempts (namespace, month_start);

create table playmint_ai_private.ai_spend_alerts (
  id uuid primary key default gen_random_uuid(),
  namespace text not null references playmint_ai_private.ai_spend_policy,
  scope text not null check (scope in ('all', 'gemini', 'pixellab')),
  period_kind text not null check (period_kind in ('day', 'month')),
  period_start date not null,
  threshold_percent smallint not null check (threshold_percent between 1 and 100),
  severity text not null check (severity in ('early', 'priority', 'limit')),
  estimated bigint not null,
  uncertain bigint not null,
  limit_microusd bigint not null,
  created_at timestamptz not null default now(),
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'sending', 'sent', 'unknown', 'recorded')),
  claimed_at timestamptz,
  sent_at timestamptz,
  unique (namespace, scope, period_kind, period_start, threshold_percent)
);
create index ai_spend_alert_queue on playmint_ai_private.ai_spend_alerts (namespace, created_at) where delivery_status = 'pending';

alter table playmint_ai_private.ai_spend_policy enable row level security;
alter table playmint_ai_private.ai_spend_periods enable row level security;
alter table playmint_ai_private.ai_provider_attempts enable row level security;
alter table playmint_ai_private.ai_spend_alerts enable row level security;
revoke all on playmint_ai_private.ai_spend_policy, playmint_ai_private.ai_spend_periods, playmint_ai_private.ai_provider_attempts, playmint_ai_private.ai_spend_alerts
  from public, anon, authenticated, service_role;

-- All mutations of a namespace's monetary state serialize on its policy row.
-- The lock is held only in Postgres, never while an external request is pending.
create function playmint_ai_private.ai_budget_limit(p playmint_ai_private.ai_spend_policy, s text, k text)
returns bigint language sql immutable set search_path = '' as $$
  select case
    when s = 'all' and k = 'day' then p.daily_limit
    when s = 'all' then p.monthly_limit
    when s = 'gemini' and k = 'day' then p.gemini_daily_limit
    when s = 'gemini' then p.gemini_monthly_limit
    when s = 'pixellab' and k = 'day' then p.pixellab_daily_limit
    when s = 'pixellab' then p.pixellab_monthly_limit
  end
$$;

create function playmint_ai_private.ai_budget_pause_reason(p playmint_ai_private.ai_spend_policy, provider text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p.paused then 'paused'
    when (provider = 'gemini' and p.gemini_paused) or (provider = 'pixellab' and p.pixellab_paused) then 'provider-paused'
  end
$$;

-- Booked exposure drives notifications. Temporary holds still count toward
-- authorization and available headroom, without triggering early emails.
create function playmint_ai_private.ai_budget_alert_thresholds(b playmint_ai_private.ai_spend_policy, day_start date, month_start date)
returns void language sql set search_path = '' as $$
  insert into playmint_ai_private.ai_spend_alerts (
    namespace, scope, period_kind, period_start, threshold_percent, severity, estimated, uncertain, limit_microusd, delivery_status
  )
    select s.namespace, s.scope, s.period_kind, s.period_start, t.percent, t.severity, s.estimated, s.uncertain, l.amount,
           case when t.percent = 100 then 'recorded' else 'pending' end
    from playmint_ai_private.ai_spend_periods s
    cross join lateral (select playmint_ai_private.ai_budget_limit(b, s.scope, s.period_kind) as amount) l
    cross join (values (b.early_percent, 'early'), (b.priority_percent, 'priority'), (100, 'limit')) t(percent, severity)
    where s.namespace = b.namespace
      and s.period_start = case when s.period_kind = 'day' then day_start else month_start end
      and (s.estimated + s.uncertain) * 100 >= l.amount * t.percent
    on conflict (namespace, scope, period_kind, period_start, threshold_percent) do nothing;
$$;

create function playmint_ai_private.ai_budget_policy_updated()
returns trigger language plpgsql set search_path = '' as $$
declare utc_now timestamp := clock_timestamp() at time zone 'UTC';
begin
  perform playmint_ai_private.ai_budget_alert_thresholds(new, utc_now::date, date_trunc('month', utc_now)::date);
  return new;
end;
$$;
create trigger ai_budget_policy_updated after update on playmint_ai_private.ai_spend_policy
  for each row execute function playmint_ai_private.ai_budget_policy_updated();

create function public.ai_budget_reserve(
  p_namespace text, p_id uuid, p_provider text, p_operation text, p_model text,
  p_version text, p_ceiling bigint, p_retry boolean
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  policy playmint_ai_private.ai_spend_policy;
  utc_now timestamptz;
  utc_day date;
  utc_month date;
  reason text;
begin
  select * into policy from playmint_ai_private.ai_spend_policy where namespace = p_namespace for update;
  if not found then return 'budget-unavailable'; end if;
  reason := playmint_ai_private.ai_budget_pause_reason(policy, p_provider);
  if reason is not null then return reason; end if;
  if p_ceiling is null then return 'budget-unpriced'; end if;
  if p_version is distinct from policy.pricing_version then return 'budget-unavailable'; end if;
  if exists (select 1 from playmint_ai_private.ai_provider_attempts where namespace = p_namespace and id = p_id) then
    return 'duplicate';
  end if;
  utc_now := clock_timestamp();
  utc_day := (utc_now at time zone 'UTC')::date;
  utc_month := date_trunc('month', utc_now at time zone 'UTC')::date;
  insert into playmint_ai_private.ai_spend_periods (namespace, scope, period_kind, period_start)
    select p_namespace, scope, period_kind, period_start
    from (values ('all'), (p_provider)) as scopes(scope)
    cross join (values ('day', utc_day), ('month', utc_month)) as periods(period_kind, period_start)
    on conflict do nothing;
  if exists (
    select 1 from playmint_ai_private.ai_spend_periods s
    where s.namespace = p_namespace and s.scope in ('all', p_provider)
      and s.period_start = case when s.period_kind = 'day' then utc_day else utc_month end
      and s.estimated + s.uncertain + s.reserved + p_ceiling > playmint_ai_private.ai_budget_limit(policy, s.scope, s.period_kind)
  ) then return 'budget-limit'; end if;
  insert into playmint_ai_private.ai_provider_attempts (
    namespace, id, provider, operation, model, pricing_version, retry, day_start, month_start,
    state, reserved_cost, created_at
  ) values (
    p_namespace, p_id, p_provider, p_operation, p_model, p_version, p_retry, utc_day, utc_month,
    'reserved', p_ceiling, utc_now
  );
  update playmint_ai_private.ai_spend_periods s set reserved = s.reserved + p_ceiling
    where s.namespace = p_namespace and s.scope in ('all', p_provider)
      and s.period_start = case when s.period_kind = 'day' then utc_day else utc_month end;
  return 'reserved';
end;
$$;

create function public.ai_budget_transition(
  p_namespace text, p_id uuid, p_action text, p_outcome text default null,
  p_estimate bigint default null, p_usage jsonb default null, p_failure_kind text default null,
  p_reference text default null
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  policy playmint_ai_private.ai_spend_policy;
  a playmint_ai_private.ai_provider_attempts;
  utc_now timestamptz;
  utc_day date;
  reason text;
  remove_reserved bigint := 0;
  change_uncertain bigint := 0;
  add_estimated bigint := 0;
begin
  select * into policy from playmint_ai_private.ai_spend_policy where namespace = p_namespace for update;
  if not found then return 'budget-unavailable'; end if;
  select * into a from playmint_ai_private.ai_provider_attempts where namespace = p_namespace and id = p_id;
  if not found then return 'missing'; end if;
  utc_now := clock_timestamp();

  case p_action
    when 'dispatch' then
      if a.state <> 'reserved' then return 'duplicate'; end if;
      reason := playmint_ai_private.ai_budget_pause_reason(policy, a.provider);
      if reason is null and a.pricing_version <> policy.pricing_version then reason := 'budget-unavailable'; end if;
      utc_day := (utc_now at time zone 'UTC')::date;
      if reason is null and a.day_start <> utc_day then reason := 'budget-unavailable'; end if;
      if reason is null and exists (
        select 1 from playmint_ai_private.ai_spend_periods s
        where s.namespace = p_namespace and s.scope in ('all', a.provider)
          and s.period_start = case when s.period_kind = 'day' then a.day_start else a.month_start end
          and s.estimated + s.uncertain + s.reserved > playmint_ai_private.ai_budget_limit(policy, s.scope, s.period_kind)
      ) then reason := 'budget-limit'; end if;
      if reason is null then
        update playmint_ai_private.ai_provider_attempts set state = 'dispatched', dispatched_at = utc_now
          where namespace = p_namespace and id = p_id;
        return 'dispatched';
      end if;
      -- A changed rule denied dispatch. Release the undispatched hold atomically.
      remove_reserved := a.reserved_cost;
    when 'cancel' then
      if a.state <> 'reserved' then return 'duplicate'; end if;
      reason := 'cancelled';
      remove_reserved := a.reserved_cost;
    when 'settle' then
      if a.state <> 'dispatched' then return 'duplicate'; end if;
      if p_outcome is null or p_outcome not in ('succeeded', 'failed', 'unknown') then
        raise exception 'Invalid settlement outcome' using errcode = '22023';
      end if;
      if p_outcome = 'unknown' and p_estimate is not null then
        raise exception 'Unknown outcome requires reconciliation' using errcode = '22023';
      end if;
      remove_reserved := a.reserved_cost;
      change_uncertain := case when p_estimate is null then a.reserved_cost else 0 end;
      add_estimated := coalesce(p_estimate, 0);
    when 'reconcile' then
      if a.state = 'settled' and a.estimated_cost is not null then return 'duplicate'; end if;
      if a.state not in ('settled', 'dispatched') then return 'duplicate'; end if;
      if p_estimate is null or p_outcome is null or p_outcome not in ('succeeded', 'failed') or nullif(btrim(p_reference), '') is null then
        raise exception 'Reconciliation requires an amount, outcome and evidence reference' using errcode = '22023';
      end if;
      remove_reserved := case when a.state = 'dispatched' then a.reserved_cost else 0 end;
      change_uncertain := case when a.state = 'settled' then -a.reserved_cost else 0 end;
      add_estimated := p_estimate;
    else raise exception 'Invalid budget transition' using errcode = '22023';
  end case;

  update playmint_ai_private.ai_spend_periods s set
    reserved = s.reserved - remove_reserved,
    uncertain = s.uncertain + change_uncertain,
    estimated = s.estimated + add_estimated
    where s.namespace = p_namespace and s.scope in ('all', a.provider)
      and s.period_start = case when s.period_kind = 'day' then a.day_start else a.month_start end;
  if p_action in ('dispatch', 'cancel') then
    update playmint_ai_private.ai_provider_attempts set state = 'cancelled', settled_at = utc_now
      where namespace = p_namespace and id = p_id;
    return reason;
  end if;

  update playmint_ai_private.ai_provider_attempts set
    state = 'settled', outcome = p_outcome, estimated_cost = p_estimate,
    provider_usage = coalesce(p_usage, provider_usage), failure_kind = coalesce(p_failure_kind, failure_kind),
    settled_at = utc_now, reconciliation_reference = p_reference
    where namespace = p_namespace and id = p_id;

  perform playmint_ai_private.ai_budget_alert_thresholds(policy, a.day_start, a.month_start);
  return 'settled';
end;
$$;

create function public.ai_budget_report(p_namespace text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with periods as (
    select s.scope, k.kind, k.start_day
    from (values ('all'), ('gemini'), ('pixellab')) s(scope)
    cross join (values ('day', (now() at time zone 'UTC')::date),
                       ('month', date_trunc('month', now() at time zone 'UTC')::date)) k(kind, start_day)
  ), summaries as (
    select t.scope, t.kind, t.start_day, l.amount as limit_microusd,
           coalesce(p.estimated, 0) as estimated_microusd, coalesce(p.uncertain, 0) as uncertain_microusd,
           coalesce(p.reserved, 0) as in_flight_microusd,
           greatest(0, l.amount - coalesce(p.estimated + p.uncertain + p.reserved, 0)) as remaining_microusd,
           stats.*
    from playmint_ai_private.ai_spend_policy b
    cross join periods t
    cross join lateral (select playmint_ai_private.ai_budget_limit(b, t.scope, t.kind) as amount) l
    left join playmint_ai_private.ai_spend_periods p on
      (p.namespace, p.scope, p.period_kind, p.period_start) = (b.namespace, t.scope, t.kind, t.start_day)
    cross join lateral (
      select count(*) filter (where a.dispatched_at is not null) as dispatched_attempts,
             count(*) filter (where a.outcome = 'succeeded') as successful_provider_responses,
             count(*) filter (where a.outcome = 'failed') as failed_provider_requests,
             count(*) filter (where a.dispatched_at is not null and (a.state = 'dispatched' or a.estimated_cost is null)) as unknown_charges,
             count(*) filter (where a.dispatched_at is not null and a.retry) as gateway_retry_attempts,
             coalesce(sum(a.estimated_cost) filter (where a.retry), 0) as estimated_retry_microusd,
             count(*) filter (where a.retry and a.dispatched_at is not null and a.estimated_cost is null) as unknown_retry_charges,
             count(*) filter (where a.provider_usage is not null) as responses_with_recorded_usage,
             sum((a.provider_usage->>'input')::numeric) as gemini_input_tokens,
             sum((a.provider_usage->>'output')::numeric) as gemini_output_tokens,
             sum((a.provider_usage->>'thinking')::numeric) as gemini_thinking_tokens,
             sum((a.provider_usage->>'generations')::numeric) as pixellab_generation_units
      from playmint_ai_private.ai_provider_attempts a
      where a.namespace = b.namespace and (t.scope = 'all' or a.provider = t.scope)
        and (case when t.kind = 'day' then a.day_start else a.month_start end) = t.start_day
    ) stats
    where b.namespace = p_namespace
  )
  select jsonb_build_object(
    'policy', to_jsonb(b),
    'periods', (select jsonb_agg(to_jsonb(s) || case when s.limit_microusd is null then '{"remaining_microusd":null}'::jsonb else '{}'::jsonb end order by scope, kind) from summaries s),
    'alerts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc, a.id), '[]'::jsonb)
               from (select * from playmint_ai_private.ai_spend_alerts where namespace = p_namespace order by created_at desc, id limit 40) a)
  )
  from playmint_ai_private.ai_spend_policy b where b.namespace = p_namespace
$$;

create function public.ai_budget_alert_delivery(p_namespace text, p_action text, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  alert playmint_ai_private.ai_spend_alerts;
begin
  if p_action = 'claim' then
    select * into alert from playmint_ai_private.ai_spend_alerts
      where namespace = p_namespace and delivery_status = 'pending'
      order by created_at, id limit 1 for update skip locked;
    if not found then return null; end if;
    update playmint_ai_private.ai_spend_alerts set delivery_status = 'sending', claimed_at = clock_timestamp()
      where id = alert.id returning * into alert;
    return to_jsonb(alert);
  end if;
  if p_action not in ('sent', 'unknown') or p_action is null then
    raise exception 'Invalid delivery transition' using errcode = '22023';
  end if;
  update playmint_ai_private.ai_spend_alerts set delivery_status = p_action,
    sent_at = case when p_action = 'sent' then clock_timestamp() end
    where namespace = p_namespace and id = p_id and delivery_status = 'sending'
    returning * into alert;
  if not found then return null; end if;
  return to_jsonb(alert);
end;
$$;

revoke all on function playmint_ai_private.ai_budget_limit(playmint_ai_private.ai_spend_policy, text, text),
  playmint_ai_private.ai_budget_pause_reason(playmint_ai_private.ai_spend_policy, text),
  playmint_ai_private.ai_budget_alert_thresholds(playmint_ai_private.ai_spend_policy, date, date),
  playmint_ai_private.ai_budget_policy_updated() from public, anon, authenticated, service_role;
revoke all on function public.ai_budget_reserve(text, uuid, text, text, text, text, bigint, boolean),
  public.ai_budget_transition(text, uuid, text, text, bigint, jsonb, text, text),
  public.ai_budget_report(text), public.ai_budget_alert_delivery(text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.ai_budget_reserve(text, uuid, text, text, text, text, bigint, boolean),
  public.ai_budget_transition(text, uuid, text, text, bigint, jsonb, text, text),
  public.ai_budget_report(text), public.ai_budget_alert_delivery(text, text, uuid) to service_role;

-- Opt-in server namespace. Start paused even if a deployment is linked early.
insert into playmint_ai_private.ai_spend_policy (namespace) values ('public-beta');

-- Refresh PostgREST's RPC schema cache when the migration is eventually applied.
notify pgrst, 'reload schema';
commit;
