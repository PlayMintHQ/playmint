import assert from 'node:assert/strict';
import { ageEffects, enemyReward, items, lootHud, lootRules, runnerReward, setEffect } from '../src/game/loot/rules.js';
import { applyNewGameSettings } from '../src/game/gameplaySettings.js';
import { createRunProgress } from '../src/game/progression.js';
import { stripForShare } from '../src/game/shareLink.js';

const policy = lootRules({ loot: { version: 1 } });
assert.equal(lootRules({}), null);
assert.equal(lootRules({ loot: { version: 2 } }), null);
assert.equal(lootRules({ loot: { version: 1, healthChance: 8 } }).healthChance, 1);
assert.equal(policy.lifetime, 10000);

const drop = (difficulty, hearts, roll, shield = false, elite = false) => {
  const config = { gameType: 'platformer', difficulty };
  const progress = { ...createRunProgress(config), hearts };
  return enemyReward({ config, progress, shield, policy, elite, random: () => roll });
};
assert.equal(drop(2, 4, .11), 'heart');
assert.equal(drop(5, 2, .08), 'heart');
assert.notEqual(drop(8, 1, .092), 'heart');
assert.notEqual(drop(10, 1, .001), 'heart');
assert.notEqual(drop(5, 3, .003), 'heart');
assert.equal(drop(5, 3, .095, false, true), 'melee');
assert.notEqual(drop(5, 2, .109, true), 'shield');
assert.equal(runnerReward(policy, () => .18, false), 'gem');
for (const [type, duration] of [['melee', 15000], ['triple', 12000], ['rapid', 15000], ['pierce', 10000], ['magnet', 8000], ['double', 10000]]) {
  assert.equal(items[type].ms, duration);
}
const state = { shield: false, effects: {} };
setEffect(state, 'triple');
ageEffects(state, 3200);
setEffect(state, 'pierce');
setEffect(state, 'shield');
setEffect(state, 'shield');
assert.deepEqual(lootHud(state), [{ type: 'shield', seconds: null }, { type: 'pierce', seconds: 10 }]);
assert.deepEqual(ageEffects(state, 10000), ['pierce']);
assert.deepEqual(lootHud(state), [{ type: 'shield', seconds: null }]);
for (const gameType of ['runner', 'platformer', 'shooter']) {
  const config = applyNewGameSettings({ gameType, lootReview: true }, {});
  assert.equal(config.loot.regularDrops, true);
  assert.deepEqual(stripForShare(config).loot, config.loot);
  assert.equal(stripForShare(config).lootReview, undefined);
}
console.log('PASS loot odds, four tiers, effect slots, timers, reward metadata and legacy opt-out');
