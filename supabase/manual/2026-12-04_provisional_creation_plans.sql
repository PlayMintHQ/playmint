-- Administrator provisioning only. Use psql -v namespace=<approved namespace>.
-- A second execution leaves every previously approved allowance and price intact.
insert into playmint_creation_private.plans (namespace, plan, monthly_limit, monthly_cents, annual_cents)
values (:'namespace', 'free', 3, 0, null),
       (:'namespace', 'founder', 50, 500, null),
       (:'namespace', 'creator', 100, 900, 9000),
       (:'namespace', 'premium', 200, 1900, 19000)
on conflict (namespace, plan) do nothing;
insert into playmint_creation_private.reporting_policy (namespace) values (:'namespace') on conflict do nothing;
