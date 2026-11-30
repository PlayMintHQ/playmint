-- Server-only per-creation admissions. Provider quotas and the spend ledger remain independent.
begin;
create schema playmint_creation_private;
revoke all on schema playmint_creation_private from public, anon, authenticated, service_role;

create table playmint_creation_private.policy (
  namespace text primary key check (namespace ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  guest_limit smallint not null default 1 check (guest_limit between 0 and 100),
  registered_limit smallint not null default 2 check (registered_limit between 0 and 100),
  lease_minutes smallint not null default 20 check (lease_minutes between 5 and 120),
  image_attempt_limit smallint not null default 64 check (image_attempt_limit between 1 and 250),
  support_attempt_limit smallint not null default 140 check (support_attempt_limit between 1 and 500)
);

create table playmint_creation_private.admissions (
  namespace text not null references playmint_creation_private.policy,
  subject text not null check (subject ~ '^[a-f0-9]{64}$'),
  run_id uuid not null,
  started_at timestamptz not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  closing_at timestamptz,
  closed_at timestamptz,
  image_attempts integer not null default 0,
  support_attempts integer not null default 0,
  primary key (namespace, subject, run_id)
);
create index game_admission_used on playmint_creation_private.admissions (namespace, subject, used_at) where used_at is not null;
create index game_admission_active on playmint_creation_private.admissions (namespace, subject, expires_at) where closed_at is null;

create table playmint_creation_private.calls (
  namespace text not null,
  subject text not null,
  run_id uuid not null,
  call_id uuid not null,
  operation text not null check (operation in ('image', 'json', 'estimate', 'start')),
  finished_at timestamptz,
  primary key (namespace, subject, run_id, call_id),
  foreign key (namespace, subject, run_id) references playmint_creation_private.admissions on delete cascade
);
alter table playmint_creation_private.policy enable row level security;
alter table playmint_creation_private.admissions enable row level security;
alter table playmint_creation_private.calls enable row level security;
revoke all on all tables in schema playmint_creation_private from public, anon, authenticated, service_role;

-- A transaction-level lock serializes all changes for one actor across instances.
-- A hash collision only serializes unrelated actors. Exact keys still identify rows.
create function playmint_creation_private.lock_subject(p_namespace text, p_subject text)
returns void language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(p_namespace || '/' || p_subject, 47736));
$$;

create function public.game_admission_claim(
  p_namespace text, p_subject text, p_registered boolean, p_run_id uuid, p_call_id uuid, p_operation text
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  policy playmint_creation_private.policy;
  entry playmint_creation_private.admissions;
  stamp timestamptz;
  allowance smallint;
  used bigint;
  art boolean := p_operation in ('image', 'start');
begin
  if p_subject is null or p_subject !~ '^[a-f0-9]{64}$' or p_registered is null or
     p_run_id is null or p_call_id is null or p_operation is null or
     p_operation not in ('image', 'json', 'estimate', 'start') then
    return 'game-admission-unavailable';
  end if;
  perform playmint_creation_private.lock_subject(p_namespace, p_subject);
  select * into policy from playmint_creation_private.policy where namespace = p_namespace;
  if not found then return 'game-admission-unavailable'; end if;
  stamp := clock_timestamp();
  allowance := case when p_registered then policy.registered_limit else policy.guest_limit end;

  select * into entry from playmint_creation_private.admissions
    where namespace = p_namespace and subject = p_subject and run_id = p_run_id;
  if found then
    if entry.closing_at is not null or entry.closed_at is not null or entry.expires_at <= stamp then
      return 'game-admission-expired';
    end if;
    if (art and entry.image_attempts >= policy.image_attempt_limit) or
       (not art and entry.support_attempts >= policy.support_attempt_limit) then
      return 'game-admission-attempts';
    end if;
  else
    select count(*) into used from playmint_creation_private.admissions
      where namespace = p_namespace and subject = p_subject and (
        used_at > stamp - interval '24 hours' or (closed_at is null and expires_at > stamp)
      );
    if used >= allowance then return 'game-quota'; end if;
    insert into playmint_creation_private.admissions (namespace, subject, run_id, started_at, expires_at)
      values (p_namespace, p_subject, p_run_id, stamp, stamp + make_interval(mins => policy.lease_minutes));
  end if;

  insert into playmint_creation_private.calls (namespace, subject, run_id, call_id, operation)
    values (p_namespace, p_subject, p_run_id, p_call_id, p_operation) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  update playmint_creation_private.admissions set
    image_attempts = image_attempts + case when art then 1 else 0 end,
    support_attempts = support_attempts + case when art then 0 else 1 end
    where namespace = p_namespace and subject = p_subject and run_id = p_run_id;
  return 'claimed';
end;
$$;

create function public.game_admission_finish_call(
  p_namespace text, p_subject text, p_run_id uuid, p_call_id uuid, p_usable_art boolean
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  entry playmint_creation_private.admissions;
  stamp timestamptz;
  kind text;
begin
  perform playmint_creation_private.lock_subject(p_namespace, p_subject);
  select * into entry from playmint_creation_private.admissions
    where namespace = p_namespace and subject = p_subject and run_id = p_run_id;
  if not found then return 'game-admission-unavailable'; end if;
  stamp := clock_timestamp();
  update playmint_creation_private.calls set finished_at = stamp
    where namespace = p_namespace and subject = p_subject and run_id = p_run_id and call_id = p_call_id
      and finished_at is null returning operation into kind;
  if not found then return 'duplicate'; end if;
  -- Gateway must see this acknowledgement before serving any newly usable art.
  -- Closing a ticket or reaching its lease boundary discards late outputs.
  if entry.closing_at is not null then
    if not exists (select 1 from playmint_creation_private.calls c
                   where (c.namespace, c.subject, c.run_id) = (p_namespace, p_subject, p_run_id) and c.finished_at is null) then
      update playmint_creation_private.admissions set closed_at = coalesce(closed_at, stamp)
        where namespace = p_namespace and subject = p_subject and run_id = p_run_id;
    end if;
    return 'game-admission-expired';
  end if;
  if entry.closed_at is not null or entry.expires_at <= stamp then return 'game-admission-expired'; end if;
  if p_usable_art is true and kind in ('image', 'start') then
    update playmint_creation_private.admissions set used_at = coalesce(used_at, stamp)
      where namespace = p_namespace and subject = p_subject and run_id = p_run_id;
  end if;
  return 'finished';
end;
$$;

create function public.game_admission_close(p_namespace text, p_subject text, p_run_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare stamp timestamptz;
begin
  perform playmint_creation_private.lock_subject(p_namespace, p_subject);
  stamp := clock_timestamp();
  update playmint_creation_private.admissions set closed_at = stamp
    where namespace = p_namespace and subject = p_subject and run_id = p_run_id and closed_at is null
      and not exists (select 1 from playmint_creation_private.calls c
                      where (c.namespace, c.subject, c.run_id) = (p_namespace, p_subject, p_run_id)
                        and c.finished_at is null and stamp < admissions.expires_at);
  if found then return 'closed'; end if;
  update playmint_creation_private.admissions set closing_at = coalesce(closing_at, stamp)
    where namespace = p_namespace and subject = p_subject and run_id = p_run_id and closed_at is null;
  if found then return 'pending'; end if;
  return 'closed';
end;
$$;

revoke all on function playmint_creation_private.lock_subject(text, text) from public, anon, authenticated, service_role;
revoke all on function public.game_admission_claim(text, text, boolean, uuid, uuid, text),
  public.game_admission_finish_call(text, text, uuid, uuid, boolean), public.game_admission_close(text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.game_admission_claim(text, text, boolean, uuid, uuid, text),
  public.game_admission_finish_call(text, text, uuid, uuid, boolean), public.game_admission_close(text, text, uuid)
  to service_role;
insert into playmint_creation_private.policy(namespace) values ('public-beta');
notify pgrst, 'reload schema';
commit;
