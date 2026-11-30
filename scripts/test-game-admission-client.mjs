import assert from 'node:assert/strict';
import { fetchWithGameAdmission, withGameAdmission } from '../src/game/assetPipeline/gameAdmissionClient.js';

const original = globalThis.fetch;
const calls = [];
let enabled = true;
globalThis.fetch = async (url, { headers }) => {
  calls.push({ url, headers });
  return Response.json({}, { headers: enabled && url !== '/api/game-admission' ? { 'X-PlayMint-Admission': 'tracked' } : {} });
};

try {
  await withGameAdmission(undefined, async (admission) => {
    const options = { headers: { Authorization: 'Bearer simulated' } };
    await Promise.all(['/api/generate', '/api/generate', '/api/animate'].map((url) => fetchWithGameAdmission(url, options, admission)));
  });
  assert.equal(calls.length, 4);
  assert.equal(calls.at(-1).url, '/api/game-admission');
  const ids = calls.map(({ headers }) => headers['X-PlayMint-Game-Run']);
  assert.ok(ids[0]);
  assert.ok(ids.every((id) => id === ids[0]));
  assert.equal(calls.at(-1).headers.Authorization, 'Bearer simulated');

  calls.length = 0;
  await withGameAdmission(undefined, async (admission) => {
    await fetchWithGameAdmission('/api/generate', {}, admission);
    await fetchWithGameAdmission('/api/generate', { headers: { Authorization: 'Bearer new-account' } }, admission);
  });
  assert.ok(calls.every(({ headers }) => headers.Authorization === undefined));

  calls.length = 0;
  await assert.rejects(withGameAdmission(undefined, async (admission) => {
    await fetchWithGameAdmission('/api/generate', {}, admission);
    throw new Error('mock failed creation');
  }), /mock failed/);
  assert.equal(calls.at(-1).url, '/api/game-admission');

  calls.length = 0;
  await withGameAdmission(undefined, () => 'cached asset');
  assert.deepEqual(calls, []);
  await fetchWithGameAdmission('/api/generate', {}, false);
  assert.equal(calls[0].headers, undefined);
  assert.equal(calls.length, 1);

  calls.length = 0;
  enabled = false;
  await fetchWithGameAdmission('/api/generate', {}, undefined);
  assert.equal(calls.length, 1);
} finally {
  globalThis.fetch = original;
}
console.log('One ephemeral admission across parallel slots, failed-run closure, passive repair, cached playback and disabled compatibility passed.');
