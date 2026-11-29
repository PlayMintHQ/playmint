// Models the proposed database transaction contract. No app imports this file,
// and the in-process lock models a database lock solely for the simulation.
import assert from 'node:assert/strict';

const windows = new Map(Object.entries({
  'all/day': 100, 'all/month': 200, 'gemini/day': 100, 'gemini/month': 200,
  'pixellab/day': 90, 'pixellab/month': 120,
}).map(([key, limit]) => [key, { limit, reserved: 0, estimated: 0, uncertain: 0 }]));
const attempts = new Map();
let tail = Promise.resolve();
function transaction(action) {
  const result = tail.then(action);
  tail = result.catch(() => {});
  return result;
}

function reserve({ id, provider, ceiling }) {
  return transaction(async () => {
    if (attempts.has(id)) return 'duplicate';
    const scopes = [...windows.entries()]
      .filter(([key]) => key.startsWith('all/') || key.startsWith(`${provider}/`))
      .map(([, row]) => row);
    if (scopes.some(({ limit, reserved, estimated, uncertain }) => reserved + estimated + uncertain + ceiling > limit)) {
      return 'budget';
    }
    await Promise.resolve(); // an interleaving point between checking and debiting
    for (const row of scopes) row.reserved += ceiling;
    attempts.set(id, { scopes, ceiling, state: 'reserved' });
    return 'authorized';
  });
}

function settle(id, state, knownMicrousd = null) {
  return transaction(() => {
    const row = attempts.get(id);
    if (row.state !== 'reserved') return 'duplicate';
    for (const scope of row.scopes) {
      scope.reserved -= row.ceiling;
      if (knownMicrousd === null) scope.uncertain += row.ceiling;
      else scope.estimated += knownMicrousd;
    }
    row.state = state;
    return state;
  });
}

const results = await Promise.all([
  reserve({ id: 'a', provider: 'gemini', ceiling: 60 }),
  reserve({ id: 'b', provider: 'pixellab', ceiling: 60 }),
  reserve({ id: 'a', provider: 'gemini', ceiling: 60 }),
]);
assert.deepEqual(results, ['authorized', 'budget', 'duplicate']);
assert.equal(await settle('a', 'uncertain'), 'uncertain'); // provider timeout after dispatch
assert.equal(await settle('a', 'succeeded', 10), 'duplicate'); // no automatic release on retry of settlement
assert.equal(windows.get('all/day').uncertain, 60);

assert.equal(await reserve({ id: 'b', provider: 'pixellab', ceiling: 40 }), 'authorized');
assert.equal(await settle('b', 'failed', 0), 'failed'); // fixture includes proof no provider charge
assert.equal(windows.get('all/day').reserved, 0);
assert.equal(await reserve({ id: 'c', provider: 'pixellab', ceiling: 41 }), 'budget'); // daily limit

windows.get('all/month').estimated = 135; // prior days have already spent this amount
assert.equal(await reserve({ id: 'd', provider: 'pixellab', ceiling: 6 }), 'budget'); // monthly limit
assert.equal(await reserve({ id: 'd', provider: 'pixellab', ceiling: 5 }), 'authorized');
assert.equal(await settle('d', 'succeeded', 3), 'succeeded');
assert.equal(windows.get('pixellab/month').estimated, 3);
assert.equal(windows.get('gemini/month').estimated, 0);

windows.get('all/month').limit = 250; // raise monthly limit to isolate the provider cap
windows.get('pixellab/day').limit = 10;
assert.equal(await reserve({ id: 'e', provider: 'pixellab', ceiling: 8 }), 'budget'); // global limits still have room
assert.equal(await reserve({ id: 'e', provider: 'pixellab', ceiling: 7 }), 'authorized');
assert.equal(await settle('e', 'succeeded'), 'succeeded'); // response usable, charge unknown
assert.equal(windows.get('pixellab/day').uncertain, 7);

console.log('Budget design simulation passed for concurrent reservations, daily/monthly and provider limits, idempotency, and unknown charges. No database or provider was contacted.');
