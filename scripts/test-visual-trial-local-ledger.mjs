import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { BUDGET_PRICING_VERSION, budgetRpc, isVisualTrialLedger } from '../server/aiBudget.js';
import { planVisualTrial, visualTrialPreflight } from '../server/visualTrial.js';

const origin = process.env.SUPABASE_URL;
const namespace = 'visual-trial-ledger-smoke';
assert.ok(isVisualTrialLedger(origin, namespace), 'Load the private loopback ledger bindings first');

const unauthenticated = await fetch(`${origin}/rpc/ai_budget_report`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_namespace: namespace }),
});
assert.ok([401, 403, 404].includes(unauthenticated.status), 'An anonymous reader must be denied');

const plan = await planVisualTrial();
assert.equal(plan.id, '4db28e83940243897e8b');
await visualTrialPreflight(plan);

const remaining = async () => {
  const { periods } = await budgetRpc('ai_budget_report', {}, namespace);
  return ['day', 'month'].map(kind => periods.find(period => period.scope === 'all' && period.kind === kind).remaining_microusd);
};
const id = randomUUID();
const ceiling = Math.round(plan.conservativeCeilingUsd * 1_000_000);
const reservation = {
  p_provider: 'gemini', p_model: plan.attempts[0].model, p_operation: 'image',
  p_version: BUDGET_PRICING_VERSION, p_retry: false,
};
assert.deepEqual(await remaining(), [4_000_000, 60_000_000]);
assert.equal(await budgetRpc('ai_budget_reserve', { ...reservation, p_id: id, p_ceiling: ceiling }, namespace), 'reserved');
try {
  assert.deepEqual(await remaining(), [4_000_000 - ceiling, 60_000_000 - ceiling]);
  assert.equal(await budgetRpc('ai_budget_reserve', {
    ...reservation, p_id: randomUUID(), p_ceiling: 3_000_000,
  }, namespace), 'budget-limit');
} finally {
  assert.equal(await budgetRpc('ai_budget_transition', { p_id: id, p_action: 'cancel' }, namespace), 'cancelled');
}
assert.deepEqual(await remaining(), [4_000_000, 60_000_000]);
console.log('PASS isolated PostgREST authorization, exact UTC caps, approved reservation, over-cap denial and hold release. No provider invoked.');
