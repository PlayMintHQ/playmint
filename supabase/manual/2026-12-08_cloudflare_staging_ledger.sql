-- Isolated staging only. Do not apply to production until a separate review.
alter table playmint_ai_private.ai_spend_policy add column cloudflare_paused boolean not null default true,
 add column cloudflare_daily_limit bigint not null default 80000 check (cloudflare_daily_limit between 1 and 1000000000000),
 add column cloudflare_monthly_limit bigint not null default 560000 check (cloudflare_monthly_limit between 1 and 1000000000000);
alter table playmint_ai_private.ai_spend_periods drop constraint ai_spend_periods_scope_check,
 add constraint ai_spend_periods_scope_check check (scope in ('all','gemini','pixellab','cloudflare'));
alter table playmint_ai_private.ai_spend_alerts drop constraint ai_spend_alerts_scope_check,
 add constraint ai_spend_alerts_scope_check check (scope in ('all','gemini','pixellab','cloudflare'));
alter table playmint_ai_private.ai_provider_attempts drop constraint ai_provider_attempts_provider_check,
 drop constraint ai_provider_attempts_check,
 add constraint ai_provider_attempts_provider_check check (provider in ('gemini','pixellab','cloudflare')),
 add constraint ai_provider_attempts_check check ((provider in ('gemini','cloudflare') and operation in ('image','json')) or (provider='pixellab' and operation in ('estimate','start')));
create or replace function playmint_ai_private.ai_budget_limit(p playmint_ai_private.ai_spend_policy,s text,k text)
returns bigint language sql immutable set search_path='' as $$
 select case
 when s='all' and k='day' then p.daily_limit when s='all' then p.monthly_limit
 when s='gemini' and k='day' then p.gemini_daily_limit when s='gemini' then p.gemini_monthly_limit
 when s='pixellab' and k='day' then p.pixellab_daily_limit when s='pixellab' then p.pixellab_monthly_limit
 when s='cloudflare' and k='day' then p.cloudflare_daily_limit when s='cloudflare' then p.cloudflare_monthly_limit end
$$;
create or replace function playmint_ai_private.ai_budget_pause_reason(p playmint_ai_private.ai_spend_policy,provider text)
returns text language sql immutable set search_path='' as $$
 select case when p.paused then 'paused'
 when (provider='gemini' and p.gemini_paused) or (provider='pixellab' and p.pixellab_paused) or (provider='cloudflare' and (p.cloudflare_paused or p.namespace<>'staging-validation')) then 'provider-paused' end
$$;
update playmint_ai_private.ai_spend_policy set cloudflare_paused=false where namespace='staging-validation';
