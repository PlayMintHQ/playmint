import assert from 'node:assert/strict';
import { execFile as exec } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';
import generate from '../api/generate.js';
import animate from '../api/animate.js';
import { formatBudgetReport } from './report-ai-budget.mjs';
import { buildAlertEmail, deliverBudgetAlerts } from './send-ai-budget-alerts.mjs';

const { values } = parseArgs({ options: { container: { type: 'string' }, database: { type: 'string', default: 'postgres' } } });
if (!values.container) {
  console.log('SKIP: pass --container for a dedicated, network-isolated Postgres container with the migration applied.');
  process.exit(0);
}
const execFile = promisify(exec);
const dockerNetwork = await execFile('docker', ['inspect', '--format', '{{.HostConfig.NetworkMode}}', values.container]);
assert.equal(dockerNetwork.stdout.trim(), 'none', 'Integration tests require a network-isolated Postgres container.');
const sql = async (query, role = 'postgres') => (await execFile('docker', [
  'exec', values.container, 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', values.database,
  '-c', `set role ${role}; ${query}`,
])).stdout.trim();
const literal = (value) => {
  if (value == null) return 'null';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  return `'${str.replaceAll("'", "''")}'`;
};
const rpc = (name, args, role = 'service_role') => sql(
  `select public.${name}(${Object.entries(args).map(([key, value]) => `${key} => ${literal(value)}`).join(', ')});`, role,
);
const prefix = `test-${randomUUID().slice(0, 8)}`;
const daily = `${prefix}-daily`;
const monthly = `${prefix}-monthly`;
const alerts = `${prefix}-alerts`;
const live = `${prefix}-gateway`;
const retryLimited = `${prefix}-retry`;
const budgetDay = "(clock_timestamp() at time zone 'UTC')::date";
const budgetMonth = `date_trunc('month', ${budgetDay}::timestamp)::date`;
const reserve = (namespace, id, cost, provider = 'gemini') => rpc('ai_budget_reserve', {
  p_namespace: namespace, p_id: id, p_provider: provider, p_operation: provider === 'gemini' ? 'image' : 'estimate',
  p_model: 'fixture', p_version: 'gemini-standard-2026-11', p_ceiling: cost, p_retry: false,
});
const transition = (namespace, id, action, extra = {}) => rpc('ai_budget_transition', {
  p_namespace: namespace, p_id: id, p_action: action, ...extra,
});
const report = async (namespace) => JSON.parse(await rpc('ai_budget_report', { p_namespace: namespace }));
const total = (r, kind) => r.periods.find((p) => p.scope === 'all' && p.kind === kind);
const thresholds = (r, kind) => r.alerts.filter((a) => a.scope === 'all' && a.period_kind === kind).map((a) => a.threshold_percent).sort((a,b) => a-b);

const seed = await report('public-beta');
assert.deepEqual([seed.policy.paused, seed.policy.daily_limit, seed.policy.monthly_limit, seed.policy.early_percent, seed.policy.priority_percent], [true, 4000000, 60000000, 50, 80]);
assert.deepEqual([seed.policy.gemini_daily_limit, seed.policy.gemini_monthly_limit, seed.policy.pixellab_daily_limit, seed.policy.pixellab_monthly_limit], [null, null, null, null]);
for (const role of ['anon', 'authenticated']) {
  await assert.rejects(rpc('ai_budget_report', { p_namespace: daily }, role), /permission denied/);
  await assert.rejects(rpc('ai_budget_alert_delivery', { p_namespace: daily, p_action: 'claim' }, role), /permission denied/);
  assert.equal(await sql("select has_function_privilege(current_user, 'public.ai_budget_reserve(text,uuid,text,text,text,text,bigint,boolean)', 'execute');", role), 'f');
  assert.equal(await sql("select has_function_privilege(current_user, 'public.ai_budget_transition(text,uuid,text,text,bigint,jsonb,text,text)', 'execute');", role), 'f');
  await assert.rejects(sql('select * from playmint_ai_private.ai_spend_policy;', role), /permission denied/);
}
await assert.rejects(sql('select * from playmint_ai_private.ai_provider_attempts;', 'service_role'), /permission denied/);
await sql(`insert into playmint_ai_private.ai_spend_policy (namespace, paused)
  values (${literal(daily)},false),(${literal(monthly)},false),(${literal(alerts)},false),(${literal(live)},false),(${literal(retryLimited)},false);
  update playmint_ai_private.ai_spend_policy set daily_limit = 1000000 where namespace = ${literal(retryLimited)};`);
assert.equal(await reserve('public-beta', randomUUID(), 100), 'paused');
assert.equal(await reserve(`${prefix}-missing`, randomUUID(), 100), 'budget-unavailable');

const contenders = Array.from({ length: 16 }, (_, i) => ({ id: randomUUID(), provider: i % 2 ? 'gemini' : 'pixellab' }));
const decisions = await Promise.all(contenders.map(({ id, provider }) => reserve(daily, id, 500000, provider)));
assert.equal(decisions.filter((r) => r === 'reserved').length, 8);
assert.equal(decisions.filter((r) => r === 'budget-limit').length, 8);
let snapshot = await report(daily);
assert.equal(total(snapshot, 'day').in_flight_microusd, 4000000);
assert.equal(total(snapshot, 'day').remaining_microusd, 0);
assert.deepEqual(thresholds(snapshot, 'day'), []);
const winner = contenders[decisions.indexOf('reserved')];
assert.equal(await reserve(daily, winner.id, 500000, winner.provider), 'duplicate');
assert.deepEqual((await Promise.all([transition(daily, winner.id, 'dispatch'), transition(daily, winner.id, 'dispatch')])).sort(), ['dispatched', 'duplicate']);
assert.equal(await transition(daily, winner.id, 'settle', { p_outcome: 'failed', p_failure_kind: 'timeout' }), 'settled');
assert.equal(await transition(daily, winner.id, 'settle', { p_outcome: 'failed', p_estimate: 0 }), 'duplicate');
snapshot = await report(daily);
assert.equal(total(snapshot, 'day').uncertain_microusd, 500000);
assert.equal(total(snapshot, 'day').remaining_microusd, 0);
assert.equal(await transition(daily, winner.id, 'reconcile', { p_outcome: 'failed', p_estimate: 1000, p_reference: 'fixture-invoice' }), 'settled');
assert.equal(await transition(daily, winner.id, 'reconcile', { p_outcome: 'failed', p_estimate: 10, p_reference: 'duplicate' }), 'duplicate');
assert.equal(total(await report(daily), 'day').remaining_microusd, 499000);

await sql(`insert into playmint_ai_private.ai_spend_periods (namespace, scope, period_kind, period_start, estimated)
 values (${literal(monthly)}, 'all', 'month', ${budgetMonth}, 59500000);`);
const lastMonthly = randomUUID();
assert.equal(await reserve(monthly, randomUUID(), 500001), 'budget-limit');
assert.equal(await reserve(monthly, lastMonthly, 500000), 'reserved');
assert.equal(await reserve(monthly, randomUUID(), 1), 'budget-limit');
assert.equal(await transition(monthly, lastMonthly, 'dispatch'), 'dispatched');
assert.equal(await transition(monthly, lastMonthly, 'settle', { p_outcome: 'succeeded', p_estimate: 500000 }), 'settled');
snapshot = await report(monthly);
assert.equal(total(snapshot, 'month').remaining_microusd, 0);
assert.equal(total(snapshot, 'day').remaining_microusd, 3500000);
assert.deepEqual(thresholds(snapshot, 'month'), [50,80,100]);

await sql(`update playmint_ai_private.ai_spend_policy set pixellab_daily_limit = 300000 where namespace = ${literal(alerts)};`);
assert.equal(await reserve(alerts, randomUUID(), 300001, 'pixellab'), 'budget-limit');
assert.equal(await reserve(alerts, randomUUID(), null, 'pixellab'), 'budget-unpriced');
const pausedAttempt = randomUUID();
assert.equal(await reserve(alerts, pausedAttempt, 100), 'reserved');
await sql(`update playmint_ai_private.ai_spend_policy set gemini_paused=true where namespace = ${literal(alerts)};`);
assert.equal(await transition(alerts, pausedAttempt, 'dispatch'), 'provider-paused');
assert.equal(await transition(alerts, pausedAttempt, 'cancel'), 'duplicate');
assert.equal(await reserve(alerts, randomUUID(), 100), 'provider-paused');
await sql(`update playmint_ai_private.ai_spend_policy set gemini_paused=false where namespace = ${literal(alerts)};`);
for (const [cost, expected] of [[2000000,[50]], [1200000,[50,80]], [800000,[50,80,100]]]) {
  const id = randomUUID();
  assert.equal(await reserve(alerts, id, cost), 'reserved');
  assert.equal(await transition(alerts, id, 'dispatch'), 'dispatched');
  assert.equal(await transition(alerts, id, 'settle', { p_outcome: 'succeeded', p_estimate: cost, p_usage: { input: 11, output: 12 } }), 'settled');
  assert.deepEqual(thresholds(await report(alerts), 'day'), expected);
}
assert.equal(await reserve(alerts, randomUUID(), 1), 'budget-limit');
const previousDay = randomUUID();
assert.equal(await reserve(monthly, previousDay, 1), 'budget-limit');
await sql(`update playmint_ai_private.ai_spend_policy set monthly_limit = 61000000 where namespace = ${literal(monthly)};`);
assert.equal(await reserve(monthly, previousDay, 100), 'reserved');
await sql(`update playmint_ai_private.ai_provider_attempts set day_start = day_start - 1 where namespace = ${literal(monthly)} and id = ${literal(previousDay)};
 update playmint_ai_private.ai_spend_periods set reserved=reserved-100 where namespace = ${literal(monthly)} and period_kind='day';
 insert into playmint_ai_private.ai_spend_periods (namespace, scope, period_kind, period_start, reserved)
 values (${literal(monthly)}, 'all', 'day', ${budgetDay}-1, 100),(${literal(monthly)}, 'gemini', 'day', ${budgetDay}-1, 100);`);
assert.equal(await transition(monthly, previousDay, 'dispatch'), 'budget-unavailable');
assert.equal(total(await report(monthly), 'month').in_flight_microusd, 0);
const mails = [];
const mailRpc = async (name, args) => {
  const result = await rpc(name, { p_namespace: alerts, ...args });
  return result ? JSON.parse(result) : null;
};
const delivered = await Promise.all([1,2,3].map(() => deliverBudgetAlerts({
  rpc: mailRpc, send: (a) => mails.push({ id: a.id, mail: buildAlertEmail(a, 'finance@example.test') }),
})));
assert.equal(delivered.reduce((a,b) => a+b), 2);
assert.equal(new Set(mails.map((m) => m.id)).size, 2);
assert.equal(mails.some((m) => m.mail.subject.includes('100%')), false);
assert.equal(formatBudgetReport(await report(alerts), [
  { ts: new Date().toISOString(), kind: 'generate', reachedPlayable: true, tier: 'fresh', estUsd: 0.2 },
  { ts: new Date().toISOString(), kind: 'generate', reachedPlayable: true, tier: 'exact', estUsd: 0 },
  { ts: new Date().toISOString(), kind: 'generate', reachedPlayable: false, tier: 'fresh', estUsd: 0.4 },
]).periods.find((p) => p.scope === 'all' && p.kind === 'day').browserPlayReport.cacheReuseRate, 0.5);

const originalFetch = globalThis.fetch;
const originalInfo = console.info;
const originalWarn = console.warn;
Object.assign(process.env, { PLAYMINT_AI_BUDGET_NAMESPACE: live, GEMINI_API_KEY: 'fake-gemini', PIXELLAB_API_KEY: 'fake-pixellab',
  SUPABASE_URL: 'https://ledger.test', SUPABASE_SERVICE_ROLE_KEY: 'fake-service', SUPABASE_ANON_KEY: 'fake-anon' });
const calls = [];
let problem = null;
let unavailable = false;
let exceeded = false;
let omitUsage = false;
let failSettlement = false;
console.info = () => {};
console.warn = () => {};
globalThis.fetch = async (raw, options) => {
  const url = new URL(raw);
  if (url.hostname === 'ledger.test') {
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'simulated-user' });
    const body = JSON.parse(options.body);
    const fn = url.pathname.split('/').at(-1);
    if (fn === 'check_and_increment_rate_limit') {
      calls.push(body.p_identifier);
      return Response.json({ exceeded, limit: body.p_limit, remaining: 23, reset_at: 1800000000 });
    }
    assert.ok(['ai_budget_reserve','ai_budget_transition'].includes(fn));
    if (unavailable) throw new TypeError('fixture network error');
    if (failSettlement && body.p_action === 'settle') throw new TypeError('fixture settlement response lost');
    assert.equal(options.headers.Authorization, 'Bearer fake-service');
    return Response.json(await rpc(fn, body));
  }
  if (url.hostname === 'generativelanguage.googleapis.com') {
    calls.push({ path: url.pathname, body: JSON.parse(options.body) });
    if (problem instanceof Error) throw problem;
    if (problem) {
      const { status, message } = problem;
      if (status === 400) problem = null;
      return Response.json({ error:{ code:status, message } }, { status });
    }
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"made":true}' }, { inlineData: { data:'AA==', mimeType:'image/png' } }] } }],
      ...(!omitUsage && { usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 200 } }) });
  }
  if (url.hostname === 'api.pixellab.ai' && url.pathname.startsWith('/v2/background-jobs/')) {
    return Response.json({ status:'completed', last_response:{ images:['AA=='] } });
  }
  throw new Error('Unexpected outbound request in simulated-provider test.');
};
async function request(handler, body, auth = false) {
  const res = { setHeader() {}, status(n) { this.code = n; return this; }, json(value) { this.result = value; return this; } };
  await handler({ method:'POST', body, headers:{ 'x-forwarded-for':'192.0.2.10', ...(auth && { authorization:'Bearer fixture-session' }) } }, res);
  return res;
}

try {
  Object.assign(process.env, { VERCEL: '1', VERCEL_ENV: 'production' }); // Mock deployment with isolated transport.
  delete process.env.PLAYMINT_PAID_AI_DISABLED;
  const image = { action:'image', prompt:'Synthetic landscape' };
  const json = { action:'json', prompt:'Synthetic design' };
  assert.equal((await request(generate, image)).code, 200);
  assert.equal((await request(generate, json, true)).code, 200);
  assert.ok(calls.includes('ip:192.0.2.10') && calls.includes('text:user:simulated-user'));
  assert.match(calls.find((call) => call.path?.includes('flash-lite')).path, /gemini-3.1-flash-lite/);
  assert.ok(calls.filter((c) => c.body).every((c) => c.body.generationConfig.maxOutputTokens > 0));
  exceeded = true;
  assert.equal((await request(generate, image)).result.kind, 'quota');
  exceeded = false;
  assert.equal(total(await report(live), 'day').in_flight_microusd, 0);
  problem = { status: 402, message: 'Prepaid credits are exhausted' };
  const beforeBilling = calls.length;
  assert.equal((await request(generate, image)).result.kind, 'billing');
  assert.equal(calls.slice(beforeBilling).filter((c) => c.body).length, 1);
  problem = new TypeError('simulated upstream connection dropped');
  assert.equal((await request(generate, json)).result.kind, 'network');
  problem = { status:400, message:'INVALID_ARGUMENT' };
  const beforeRetry = calls.length;
  assert.equal((await request(generate, image)).code, 200);
  assert.equal(calls.slice(beforeRetry).filter((c) => c.body).length, 2);
  snapshot = await report(live);
  const observed = total(snapshot, 'day');
  assert.equal(observed.gateway_retry_attempts, 1);
  assert.ok(observed.estimated_retry_microusd > 0 && observed.uncertain_microusd > 0);
  assert.equal(observed.unknown_charges, 3);
  const beforeBlock = calls.length;
  assert.equal((await request(generate, { ...image, imageSize: '8K' })).result.kind, 'invalid-request');
  for (const body of [image,json]) {
    process.env.PLAYMINT_PAID_AI_DISABLED = 'true';
    assert.equal((await request(generate, body)).result.kind, 'paused');
    delete process.env.PLAYMINT_PAID_AI_DISABLED;
    unavailable = true;
    assert.equal((await request(generate, body)).result.kind, 'budget-unavailable');
    unavailable = false;
  }
  process.env.PLAYMINT_AI_BUDGET_NAMESPACE = ' ';
  assert.equal((await request(generate, image)).result.kind, 'budget-unavailable');
  process.env.PLAYMINT_AI_BUDGET_NAMESPACE = live;
  await sql(`update playmint_ai_private.ai_spend_policy set paused=true where namespace = ${literal(live)};`);
  assert.equal((await request(generate, image)).result.kind, 'paused');
  await sql(`update playmint_ai_private.ai_spend_policy set paused=false,daily_limit=1 where namespace = ${literal(live)};`);
  assert.equal((await request(generate, image, true)).result.kind, 'budget-limit');
  assert.equal((await request(animate, { action:'estimate', image:'AA==' })).result.kind, 'budget-unpriced');
  assert.equal((await request(animate, { action:'poll', jobId:randomUUID() })).result.status, 'completed');
  assert.equal(calls.length, beforeBlock, 'budget denials must not use quota or send paid calls');
  await sql(`update playmint_ai_private.ai_spend_policy set daily_limit=4000000 where namespace = ${literal(live)};`);
  assert.equal((await request(generate, image)).code, 200);
  omitUsage = true;
  assert.equal((await request(generate, image)).code, 200);
  omitUsage = false;
  assert.equal(total(await report(live), 'day').unknown_charges, 4);
  failSettlement = true;
  assert.equal((await request(generate, image)).code, 200);
  failSettlement = false;
  assert.ok(total(await report(live), 'day').in_flight_microusd > 0);
  process.env.PLAYMINT_AI_BUDGET_NAMESPACE = retryLimited;
  problem = { status:400, message:'INVALID_ARGUMENT' };
  const deniedRetryStart = calls.length;
  const deniedRetry = await request(generate, image);
  assert.equal(deniedRetry.result.kind, 'budget-limit');
  assert.equal(deniedRetry.result.priorProviderAttempt, true);
  assert.equal(calls.slice(deniedRetryStart).filter((c) => c.body).length, 1);
  assert.equal(total(await report(retryLimited), 'day').gateway_retry_attempts, 0);
} finally {
  globalThis.fetch = originalFetch;
  console.info = originalInfo;
  console.warn = originalWarn;
}

console.log('Postgres concurrency, daily/monthly/provider caps, all alert levels, outbox, role grants, reconciliation, guest/auth quotas and mocked gateways passed.');
