import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dispatchVisualTrial, planVisualTrial, previewFullSceneQuote, verifyVisualTrialKey } from '../server/visualTrial.js';

const plan = await planVisualTrial();
assert.equal(plan.id, '4db28e83940243897e8b');
assert.equal(plan.maximumPaidRequests, 2);
assert.equal(plan.conservativeCeilingUsd, 1.11739);
assert.equal(previewFullSceneQuote().conservativeCeilingUsdBothArms, 5.58695);
assert.equal(previewFullSceneQuote().maximumPaidRequests, 10);
assert.ok(plan.attempts.every(({ prompt }) => prompt.includes('#FF00FF') && !prompt.includes('#00FF00')));
assert.ok(!plan.attempts[0].prompt.includes('Shared world art direction'));
assert.ok(plan.attempts[1].prompt.includes('Shared world art direction'));
assert.ok(plan.attempts.every(({ model, imageSize }) => model === 'gemini-3.1-flash-image' && imageSize === '1K'));

const parent = await mkdtemp(join(tmpdir(), 'pm-visual-trial-test-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  VERCEL_ENV: 'preview',
  GEMINI_API_KEY: 'test-key-only',
  PLAYMINT_VISUAL_TRIAL_GOOGLE_ACCESS_TOKEN: 'test-token-only',
  PLAYMINT_VISUAL_TRIAL_GOOGLE_PROJECT_NUMBER: '123456789012',
  PLAYMINT_VISUAL_TRIAL_GOOGLE_BILLING_ACCOUNT: 'billingAccounts/AAAAAA-BBBBBB-CCCCCC',
  SUPABASE_URL: 'https://isolated-db.invalid',
  PLAYMINT_VISUAL_TRIAL_SUPABASE_ORIGIN: 'https://isolated-db.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'test-only',
  PLAYMINT_AI_BUDGET_NAMESPACE: 'visual-trial-tests',
  PLAYMINT_PAID_AI_DISABLED: '0',
  PLAYMINT_VISUAL_TRIAL_APPROVAL: plan.id,
  PLAYMINT_VISUAL_TRIAL_OUTPUT_ROOT: parent,
});

const params = { approvedPlanId: plan.id, reportRoot: parent };
let headroom = true, calls = 0, reject = false, fail = false, pause = false;
let correctKey = true, fundedAccountMatches = true;
let modelVisible = true;
let modelReads = 0;
const requests = [];
globalThis.fetch = async (url, options) => {
  const endpoint = new URL(url);
  if (endpoint.hostname === 'generativelanguage.googleapis.com') {
    assert.equal(endpoint.pathname, '/v1beta/models/gemini-3.1-flash-image');
    assert.equal(options.method, 'GET', 'model test is read-only');
    assert.equal(options.headers['x-goog-api-key'], 'test-key-only');
    assert.equal(options.redirect, 'error');
    modelReads++;
    return modelVisible ? Response.json({ name: 'models/gemini-3.1-flash-image' }) : new Response(null, { status: 403 });
  }
  if (endpoint.hostname.endsWith('.googleapis.com')) {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    if (endpoint.hostname === 'apikeys.googleapis.com') {
      assert.equal(endpoint.pathname, '/v2/keys:lookupKey');
      assert.equal(endpoint.searchParams.get('keyString'), 'test-key-only');
      const parent = correctKey ? 'projects/123456789012/locations/global' : 'projects/123456789013/locations/global';
      return Response.json({ parent, name: parent + '/keys/mock' });
    }
    if (endpoint.hostname === 'cloudresourcemanager.googleapis.com') {
      assert.equal(endpoint.pathname, '/v3/projects/123456789012');
      return Response.json({ name: 'projects/123456789012', projectId: 'mock-isolated-project', state: 'ACTIVE' });
    }
    assert.equal(endpoint.hostname, 'cloudbilling.googleapis.com');
    assert.equal(endpoint.pathname, '/v1/projects/mock-isolated-project/billingInfo');
    return Response.json({ projectId: 'mock-isolated-project', billingEnabled: true,
      billingAccountName: fundedAccountMatches ? 'billingAccounts/AAAAAA-BBBBBB-CCCCCC' : 'billingAccounts/111111-222222-333333' });
  }
  const operation = endpoint.pathname.split('/').at(-1);
  assert.equal(endpoint.hostname, 'isolated-db.invalid', 'no live dependency access');
  const body = JSON.parse(options.body);
  requests.push([operation, body]);
  if (operation === 'ai_budget_report') {
    return Response.json({
      policy: { paused: pause, gemini_paused: false },
      periods: [
        { scope: 'all', kind: 'day', limit_microusd: 4_000_000, remaining_microusd: headroom ? 1_117_390 : 300 },
        { scope: 'all', kind: 'month', limit_microusd: 60_000_000, remaining_microusd: 7_000_000 },
      ],
    });
  }
  if (operation === 'ai_budget_reserve') return Response.json(reject ? 'budget-limit' : 'reserved');
  assert.equal(operation, 'ai_budget_transition');
  return Response.json(body.p_action === 'dispatch' ? 'dispatched' : 'settled');
};

const createClient = () => ({ models: { generateContent: async (req) => {
  calls++;
  assert.equal(req.config.httpOptions.retryOptions.attempts, 1);
  assert.equal(req.config.imageConfig.imageSize, '1K');
  assert.equal(req.contents[0].parts[1].inlineData.mimeType, 'image/png');
  if (fail) throw Object.assign(new Error('simulated invalid arguments'), { status: 400 });
  return { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'c2ltdWxhdGVk' } }] } }],
    usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 1120, thoughtsTokenCount: 0 } };
} } });

try {
  await assert.rejects(dispatchVisualTrial({ ...params, createClient, approvedPlanId: 'stale' }), /approval/);
  assert.equal(requests.length, 0);
  await verifyVisualTrialKey(plan);
  modelVisible = false;
  await assert.rejects(verifyVisualTrialKey(plan), /model lookup failed/);
  assert.equal(modelReads, 2);
  assert.equal(calls, 0);
  assert.ok(requests.every(([operation]) => operation === 'ai_budget_report'));
  await chmod(parent, 0o755);
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /private directory/);
  await chmod(parent, 0o700);
  process.env.VERCEL_ENV = 'production';
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /non-production/);
  process.env.VERCEL_ENV = 'preview';
  headroom = false;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /headroom/);
  headroom = true;
  pause = true;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /headroom/);
  pause = false;
  correctKey = false;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /not belong/);
  correctKey = true;
  fundedAccountMatches = false;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /not actively linked/);
  fundedAccountMatches = true;
  process.env.PLAYMINT_VISUAL_TRIAL_SUPABASE_ORIGIN = 'https://different-db.invalid';
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /isolated Supabase origin/);
  process.env.PLAYMINT_VISUAL_TRIAL_SUPABASE_ORIGIN = 'https://isolated-db.invalid';
  assert.equal(calls, 0, 'wrong project, billing and ledger never dispatch');
  reject = true;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), { kind: 'budget-limit' });
  assert.equal(calls, 0);
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), { code: 'EEXIST' });
  await rm(join(parent, plan.id), { recursive: true });
  reject = false;
  fail = true;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), { status: 400 });
  assert.equal(calls, 1, 'a provider error stops the pair without retry');
  assert.equal(requests.at(-1)[1].p_action, 'settle');
  await rm(join(parent, plan.id), { recursive: true });
  fail = false;
  assert.equal((await dispatchVisualTrial({ ...params, createClient })).maximumPaidRequests, 2);
  assert.equal(calls, 3, 'two more calls for the approved successful pair');
  const settlement = JSON.parse(await readFile(join(parent, plan.id, 'stage5-cast-usage.json')));
  assert.equal(settlement.p_estimate, 67_700);
  assert.ok(requests.filter(([operation]) => operation === 'ai_budget_reserve')
    .every(([, payload]) => payload.p_ceiling === 558695 && payload.p_retry === false));
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), { code: 'EEXIST' });
  assert.equal(calls, 3);
} finally {
  await rm(parent, { recursive: true });
}
console.log('PASS plan and private directory, Google key/project/billing association, fail-closed ledger and pause, no SDK/application retry, paired dispatch using simulated provider, actual settlement and run lock');
