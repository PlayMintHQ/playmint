import assert from 'node:assert/strict';
import { applyNewGameSettings, buildCampaignLayout } from '../src/game/gameplaySettings.js';
import { bossProfile, createRunProgress, healthPreset, stageWaveLimit } from '../src/game/progression.js';
import { decodeShareConfig, encodeShareConfig, stripForShare } from '../src/game/shareLink.js';

assert.deepEqual(Array.from({ length: 10 }, (_, index) => healthPreset(index + 1).hearts), [5, 5, 5, 3, 3, 3, 2, 2, 1, 1]);
assert.equal(healthPreset().label, 'Normal');
assert.equal(healthPreset(0).hearts, 3);
assert.equal(createRunProgress({ gameType: 'runner', difficulty: 1 }).hearts, 0);
for (const gameType of ['platformer', 'shooter']) {
  assert.equal(createRunProgress({ gameType, difficulty: 8 }).hearts, 2);
  assert.equal(createRunProgress({ gameType }).bossEnabled, false);
}

const runner = applyNewGameSettings({ gameType: 'runner', difficulty: 4 }, { runnerFormat: 'finite', levelCount: 2 });
assert.equal(createRunProgress(runner).levels, 2);
assert.equal(createRunProgress(applyNewGameSettings({ gameType: 'runner' })).levels, 0);

const quest = applyNewGameSettings({ gameType: 'platformer', difficulty: 9, worldWidth: 4000, sourcePrompt: 'Forest' }, {
  actionEnemyCount: 0, actionWalkSpeed: 200, actionJumpHeight: 200, actionGravity: 3500, actionProjectileEnabled: false,
});
assert.equal(quest.difficulty, 5);
assert.equal(quest.actionEnemyCount, 0);
assert.equal(quest.actionProjectileEnabled, false);
assert.equal(createRunProgress(quest).levels, 3);
assert.equal(quest.layoutArray[0].y >= 1000, true); // standable with a <6px jump
assert.notDeepEqual(buildCampaignLayout(quest, 2), buildCampaignLayout(quest, 3));
assert.deepEqual(buildCampaignLayout(quest, 2), buildCampaignLayout(quest, 2));

const arena = applyNewGameSettings({ gameType: 'shooter' }, {
  difficulty: 8, levelCount: 3, shooterWaveCount: 2, shooterEnemiesPerWave: 3, shooterEdge: 'wall', shooterHazard: 'lava',
});
assert.equal(arena.gameType, 'shooter');
assert.equal(arena.shooterEnemiesPerWave, 3);
assert.equal(arena.shooterHazard, 'lava');
assert.equal(createRunProgress(arena).levels, 2);
assert.equal(createRunProgress(arena).hearts, 2);
assert.equal(bossProfile('shooter', 5).health, 20);
for (let count = 1; count <= 20; count++) {
  const levels = Math.min(count, 3);
  const limits = Array.from({ length: levels }, (_, index) => stageWaveLimit(index + 1, levels, count));
  assert.equal(limits.at(-1), count);
  assert.ok(limits.every((limit, index) => !index || limit > limits[index - 1]));
}
assert.deepEqual(stripForShare(arena, { forRow: true }).progression, { levels: 3 });
assert.deepEqual(decodeShareConfig(encodeShareConfig(runner)).progression, { levels: 2 });
console.log('Progression presets, settings priority, legacy boots, layouts, wave partitions and share payloads passed.');
