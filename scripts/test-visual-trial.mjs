import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dispatchVisualTrial, planVisualTrial, previewFullSceneQuote } from '../server/visualTrial.js';

const plan = await planVisualTrial();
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
  SUPABASE_URL: 'https://isolated-db.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'test-only',
  PLAYMINT_AI_BUDGET_NAMESPACE: 'visual-trial-tests',
  PLAYMINT_PAID_AI_DISABLED: '0',
  PLAYMINT_VISUAL_TRIAL_APPROVAL: plan.id,
  PLAYMINT_VISUAL_TRIAL_OUTPUT_ROOT: parent,
});

const params = { approvedPlanId: plan.id, reportRoot: parent };
let headroom = true, calls = 0, reject = false, fail = false, pause = false;
const requests = [];
globalThis.fetch = async (url, options) => {
  const operation = new URL(url).pathname.split('/').at(-1);
  assert.equal(new URL(url).hostname, 'isolated-db.invalid', 'no live dependency access');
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
  process.env.VERCEL_ENV = 'production';
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /non-production/);
  process.env.VERCEL_ENV = 'preview';
  headroom = false;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /headroom/);
  headroom = true;
  pause = true;
  await assert.rejects(dispatchVisualTrial({ ...params, createClient }), /headroom/);
  pause = false;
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
console.log('PASS signed-off plan shape, fail-closed ledger and pause, no SDK/application retry, paired dispatch using simulated provider, actual settlement and run lock');
