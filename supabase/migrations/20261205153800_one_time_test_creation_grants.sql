begin;
create table playmint_creation_private.test_creation_grants (
 namespace text not null references playmint_creation_private.policy,
 account_id uuid not null references auth.users(id) on delete cascade,
 expires_at timestamptz not null,
 consumed_run uuid,
 primary key(namespace,account_id)
);
alter table playmint_creation_private.test_creation_grants enable row level security;
revoke all on playmint_creation_private.test_creation_grants from public,anon,authenticated,service_role;

-- Only the trusted gateway may call this, passing its verified Supabase account id.
-- Standard admission always runs first; a grant supplies exactly one extra run.
create function public.game_admission_claim_account(
 p_namespace text,p_subject text,p_registered boolean,p_run_id uuid,p_call_id uuid,p_operation text,p_account_id uuid
) returns text language plpgsql security definer set search_path='' as $$
declare
 decision text;
 grant_row playmint_creation_private.test_creation_grants;
 lease smallint;
 stamp timestamptz;
begin
 if p_registered is distinct from true or p_account_id is null then return 'game-admission-unavailable'; end if;
 decision:=public.game_admission_claim(p_namespace,p_subject,p_registered,p_run_id,p_call_id,p_operation);
 if decision<>'game-quota' then return decision; end if;
 -- The standard claim already holds the namespace/subject transaction lock.
 stamp:=clock_timestamp();
 select * into grant_row from playmint_creation_private.test_creation_grants
 where namespace=p_namespace and account_id=p_account_id and expires_at>stamp and consumed_run is null for update;
 if not found then return 'game-quota'; end if;
 select lease_minutes into lease from playmint_creation_private.policy where namespace=p_namespace;
 if not found then return 'game-admission-unavailable'; end if;
 insert into playmint_creation_private.admissions(namespace,subject,run_id,started_at,expires_at)
 values(p_namespace,p_subject,p_run_id,stamp,stamp+make_interval(mins=>lease));
 update playmint_creation_private.test_creation_grants set consumed_run=p_run_id
 where namespace=p_namespace and account_id=p_account_id;
 return public.game_admission_claim(p_namespace,p_subject,p_registered,p_run_id,p_call_id,p_operation);
end;
$$;
revoke all on function public.game_admission_claim_account(text,text,boolean,uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.game_admission_claim_account(text,text,boolean,uuid,uuid,text,uuid) to service_role;
notify pgrst,'reload schema';
commit;