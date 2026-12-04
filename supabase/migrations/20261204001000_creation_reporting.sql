begin;
-- All inputs are server-side. Currency and coverage are explicit. Invoice lines
-- are entered only when billing can actually be attributed to an attempt.
create table playmint_creation_private.attempt_billing (
  namespace text not null, id uuid not null, invoice_reference text not null check (length(trim(invoice_reference)) > 0),
  billed_eur numeric(16,6) not null check (billed_eur >= 0),
  primary key (namespace, id), foreign key (namespace, id) references playmint_ai_private.ai_provider_attempts
);
create table playmint_creation_private.reporting_policy (
  namespace text primary key references playmint_creation_private.policy,
  opportunity_eur numeric not null default 0.01,
  optimization_eur numeric not null default 0.02,
  critical_eur numeric not null default 0.05,
  persistent_days integer not null default 3 check (persistent_days between 1 and 28),
  quota_fraction numeric not null default 0.25 check (quota_fraction between 0 and 1),
  margin_floor numeric not null default 0.50 check (margin_floor between 0 and 1),
  retry_alert_count integer check (retry_alert_count > 0),
  failure_alert_count integer check (failure_alert_count > 0),
  check (0 <= opportunity_eur and opportunity_eur < optimization_eur and optimization_eur < critical_eur)
);
alter table playmint_creation_private.attempt_billing enable row level security;
alter table playmint_creation_private.reporting_policy enable row level security;
revoke all on playmint_creation_private.attempt_billing, playmint_creation_private.reporting_policy from public, anon, authenticated, service_role;

-- Restricted analyst export. Includes legacy/unattributed attempts and zeros
-- for cache-only creations. No prompts, raw IP addresses or bearer tokens.
create function public.creation_report(p_namespace text, p_day date)
returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select least(date_trunc('month',p_day::timestamp)::date, p_day - 27) as lo, p_day + 1 as hi
  )
  select jsonb_build_object(
    'day', p_day, 'namespace', p_namespace,
    'thresholds', (select to_jsonb(p) - 'namespace' from playmint_creation_private.reporting_policy p where namespace = p_namespace),
    'limits', (select jsonb_object_agg(plan,monthly_limit) from playmint_creation_private.plans where namespace = p_namespace),
    'creations', coalesce((select jsonb_agg(jsonb_build_object(
      'subject', c.subject, 'plan', c.plan, 'mode', c.mode, 'month', c.month_start,
      'day', (coalesce(c.finished_at,c.started_at) at time zone 'UTC')::date,
      'state', case when c.state = 'reserved' and c.expires_at <= now() then 'expired' else c.state end,
      'reused', c.reused_slots, 'generated', c.generated_slots))
      from playmint_creation_private.creations c, bounds
      where c.namespace = p_namespace and (coalesce(c.finished_at,c.started_at) at time zone 'UTC')::date >= bounds.lo
      and (coalesce(c.finished_at,c.started_at) at time zone 'UTC')::date < bounds.hi), '[]'::jsonb),
    'attempts', coalesce((select jsonb_agg(jsonb_build_object(
      'day', a.day_start, 'subject', c.subject, 'plan', c.plan, 'mode', c.mode, 'retry', a.retry, 'outcome', a.outcome,
      'estimatedUsd', case when a.reconciliation_reference is null then a.estimated_cost / 1000000.0 end, 'billedEur', b.billed_eur))
      from playmint_ai_private.ai_provider_attempts a
      left join playmint_creation_private.creations c on (c.namespace,c.id) = (a.namespace,a.creation_id)
      left join playmint_creation_private.attempt_billing b on (b.namespace,b.id) = (a.namespace,a.id), bounds
      where a.namespace = p_namespace and a.dispatched_at is not null and a.day_start >= bounds.lo and a.day_start < bounds.hi), '[]'::jsonb)
  );
$$;
revoke all on function public.creation_report(text,date) from public, anon, authenticated;
grant execute on function public.creation_report(text,date) to service_role;
commit;
