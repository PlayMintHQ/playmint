-- Dormant until an administrator configures plans for a namespace.
-- Only a trusted game creator may finalize a run and release its artifact.
begin;

create table playmint_creation_private.plans (
  namespace text not null references playmint_creation_private.policy,
  plan text not null check (plan in ('free','founder','creator','premium')),
  monthly_limit integer not null check (monthly_limit >= 0),
  monthly_cents integer not null check (monthly_cents >= 0),
  annual_cents integer check (annual_cents >= 0),
  primary key (namespace, plan)
);
-- Administrators mint a finite number of founder seats. Each seat carries its
-- promised lifetime monthly price even if catalog pricing changes later.
create table playmint_creation_private.founder_seats (
  namespace text not null references playmint_creation_private.policy,
  seat integer not null check (seat > 0),
  lifetime_monthly_cents integer not null default 500 check (lifetime_monthly_cents >= 0),
  primary key (namespace, seat)
);
create table playmint_creation_private.entitlements (
  namespace text not null,
  subject text not null check (subject ~ '^[0-9a-f]{64}$'),
  plan text not null,
  founder_seat integer,
  check ((plan = 'founder') = (founder_seat is not null)),
  primary key (namespace, subject),
  unique (namespace, founder_seat),
  foreign key (namespace, founder_seat) references playmint_creation_private.founder_seats,
  foreign key (namespace, plan) references playmint_creation_private.plans
);
create table playmint_creation_private.creations (
  namespace text not null,
  id uuid not null,
  subject text not null check (subject ~ '^[0-9a-f]{64}$'),
  plan text not null,
  mode text not null check (mode in ('runner','action-quest','shooter-arena','rpg-lite','football-lite','fighting-arena','racing-rush')),
  month_start date not null,
  started_at timestamptz not null,
  expires_at timestamptz not null,
  finished_at timestamptz,
  state text not null check (state in ('reserved','failed','completed')),
  artifact_id uuid,
  reused_slots integer check (reused_slots >= 0),
  generated_slots integer check (generated_slots >= 0),
  primary key (namespace, id),
  foreign key (namespace, plan) references playmint_creation_private.plans,
  unique (namespace, artifact_id)
);
create index creations_by_account_month on playmint_creation_private.creations (namespace, subject, month_start);
alter table playmint_ai_private.ai_provider_attempts add column creation_id uuid,
  add foreign key (namespace, creation_id) references playmint_creation_private.creations (namespace, id);
create index attempts_by_creation on playmint_ai_private.ai_provider_attempts (namespace, creation_id) where creation_id is not null;

create function public.creation_reserve(p_namespace text, p_subject text, p_run_id uuid, p_mode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  entry playmint_creation_private.creations;
  policy playmint_creation_private.plans;
  stamp timestamptz;
  month_utc date;
  used bigint;
  lease_minutes integer;
begin
  perform playmint_creation_private.lock_subject(p_namespace, p_subject);
  stamp := clock_timestamp();
  month_utc := date_trunc('month', stamp at time zone 'UTC')::date;
  select * into entry from playmint_creation_private.creations where namespace = p_namespace and id = p_run_id;
  if found then
    if entry.subject <> p_subject or entry.mode <> p_mode then return '{"status":"conflict"}'; end if;
    return jsonb_build_object('status', case when entry.state <> 'reserved' then entry.state
      when stamp >= entry.expires_at then 'expired' else 'pending' end, 'artifactId', entry.artifact_id);
  end if;
  select * into policy from playmint_creation_private.plans p where p.namespace = p_namespace and p.plan = coalesce(
    (select e.plan from playmint_creation_private.entitlements e where e.namespace = p_namespace and e.subject = p_subject), 'free');
  if not found then return '{"status":"unconfigured"}'; end if;
  select count(*) into used from playmint_creation_private.creations
    where namespace = p_namespace and subject = p_subject and month_start = month_utc
    and (state = 'completed' or (state = 'reserved' and expires_at > stamp));
  if used >= policy.monthly_limit then return '{"status":"quota"}'; end if;
  select p.lease_minutes into lease_minutes from playmint_creation_private.policy p where namespace = p_namespace;
  insert into playmint_creation_private.creations(namespace, id, subject, plan, mode, month_start, started_at, expires_at, state)
    values (p_namespace, p_run_id, p_subject, policy.plan, p_mode, month_utc, stamp, stamp + make_interval(mins => lease_minutes), 'reserved')
    on conflict (namespace, id) do nothing;
  if not found then return '{"status":"conflict"}'; end if;
  return '{"status":"reserved"}';
end;
$$;

create function public.creation_finish(p_namespace text, p_subject text, p_run_id uuid, p_artifact_id uuid,
  p_reused integer, p_generated integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  entry playmint_creation_private.creations;
  stamp timestamptz;
  outcome text := case when p_artifact_id is null then 'failed' else 'completed' end;
begin
  perform playmint_creation_private.lock_subject(p_namespace, p_subject);
  select * into entry from playmint_creation_private.creations where namespace = p_namespace and id = p_run_id and subject = p_subject for update;
  if not found then return 'missing'; end if;
  if entry.state <> 'reserved' then
    if entry.state = outcome and entry.artifact_id is not distinct from p_artifact_id then return outcome; end if;
    return 'conflict';
  end if;
  stamp := clock_timestamp();
  if p_artifact_id is not null and stamp >= entry.expires_at then return 'expired'; end if;
  update playmint_creation_private.creations set state = outcome, finished_at = stamp, artifact_id = p_artifact_id,
    reused_slots = p_reused, generated_slots = p_generated where namespace = p_namespace and id = p_run_id;
  return outcome;
end;
$$;

-- Attribute the existing provider reservation inside the same transaction.
create function public.creation_budget_reserve(p_namespace text, p_run_id uuid, p_subject text, p_id uuid,
  p_provider text, p_operation text, p_model text, p_version text, p_ceiling bigint, p_retry boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare decision text;
begin
  perform 1 from playmint_creation_private.creations where namespace = p_namespace and id = p_run_id and subject = p_subject
    and state = 'reserved' and expires_at > clock_timestamp() for share;
  if not found then return 'budget-unavailable'; end if;
  decision := public.ai_budget_reserve(p_namespace, p_id, p_provider, p_operation, p_model, p_version, p_ceiling, p_retry);
  if decision = 'reserved' then
    update playmint_ai_private.ai_provider_attempts set creation_id = p_run_id where namespace = p_namespace and id = p_id;
  end if;
  return decision;
end;
$$;

alter table playmint_creation_private.plans enable row level security;
alter table playmint_creation_private.founder_seats enable row level security;
alter table playmint_creation_private.entitlements enable row level security;
alter table playmint_creation_private.creations enable row level security;
revoke all on all tables in schema playmint_creation_private from public, anon, authenticated, service_role;
revoke all on function public.creation_reserve(text,text,uuid,text), public.creation_finish(text,text,uuid,uuid,integer,integer),
  public.creation_budget_reserve(text,uuid,text,uuid,text,text,text,text,bigint,boolean) from public, anon, authenticated;
grant execute on function public.creation_reserve(text,text,uuid,text), public.creation_finish(text,text,uuid,uuid,integer,integer),
  public.creation_budget_reserve(text,uuid,text,uuid,text,text,text,text,bigint,boolean) to service_role;
commit;
