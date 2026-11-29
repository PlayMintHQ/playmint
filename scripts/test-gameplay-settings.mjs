import assert from 'node:assert/strict';
import { GAME_PRESETS, ACTION_PLATFORM_TILE_H, ACTION_PLATFORM_TILE_W, actionJumpReach, actionJumpRise, runnerMinJumpForce, runnerMinObstacleInterval } from '../src/gameConfig.js';
import { applyCreationSettings, applyDifficultyPreset } from '../src/game/gameplaySettings.js';
import { resolveArenaRules } from '../src/game/modes/arenaHazards.js';
import { decodeShareConfig, encodeShareConfig, stripForShare } from '../src/game/shareLink.js';

const runner = { ...GAME_PRESETS.standard, gameId: 'cached-art', themeKey: 'lava' };
assert.equal(applyCreationSettings(runner, {}), runner);
assert.equal(applyCreationSettings(runner, { runSpeed: 25, difficulty: 4.5, shooterEnemySpeed: 120 }), runner);
const runnerResult = applyCreationSettings(runner, { difficulty: 9, runSpeed: 520, jumpForce: 200, gravity: 3500, obstacleDelay: 400 });
assert.equal(runnerResult.difficulty, 9);
assert.equal(runnerResult.runSpeed, 520);
assert.equal(runnerResult.gravity, 3500);
assert.equal(runnerResult.jumpForce, runnerMinJumpForce(runnerResult));
assert.ok(runnerResult.obstacleDelay >= runnerMinObstacleInterval(runnerResult));
assert.equal(runnerResult.gameId, runner.gameId);
assert.equal(runnerResult.themeKey, runner.themeKey);
assert.equal(applyCreationSettings(runner, { difficulty: 9 }).runSpeed, applyDifficultyPreset(runner, 9).runSpeed);

const platformer = { ...GAME_PRESETS.action_quest, sourcePrompt: 'a tall forest tower with sparse platforms' };
for (const physics of [
  { actionWalkSpeed: 200, actionJumpHeight: 200, actionGravity: 3500 },
  { actionWalkSpeed: 350, actionJumpHeight: 650, actionGravity: 2000 },
  { actionWalkSpeed: 600, actionJumpHeight: 1500, actionGravity: 500 },
]) {
  const result = applyCreationSettings(platformer, { difficulty: 8, actionEnemyCount: 0, actionProjectileEnabled: false, ...physics });
  assert.equal(result.actionEnemyCount, 0);
  assert.equal(result.actionProjectileEnabled, false);
  for (const [name, value] of Object.entries(physics)) assert.equal(result[name], value);
  const motion = { walkSpeed: physics.actionWalkSpeed, jumpHeight: physics.actionJumpHeight, gravity: physics.actionGravity };
  const rise = actionJumpRise(motion);
  const reach = actionJumpReach(motion);
  assert.ok(result.layoutArray.length >= 2);
  assert.ok(1000 - (result.layoutArray[0].y - ACTION_PLATFORM_TILE_H / 2) < rise);
  for (let index = 1; index < result.layoutArray.length; index++) {
    const before = result.layoutArray[index - 1];
    const after = result.layoutArray[index];
    const gap = (after.x - before.x) - (after.scaleX + before.scaleX) * ACTION_PLATFORM_TILE_W / 2;
    assert.ok(gap < reach);
    assert.ok(before.y - after.y < rise);
  }
}

const shooter = {
  ...GAME_PRESETS.shooter_arena,
  sourcePrompt: 'a lava rooftop',
  assetMeta: { slots: {}, arena: { edge: 'void', hazard: 'lava', src: 'a lava rooftop' } },
};
const overrides = {
  difficulty: 7, shooterMoveSpeed: 320, shooterFireRate: 300, shooterProjectileSpeed: 590,
  shooterFireRange: 550, shooterEnemySpeed: 180, shooterWaveCount: 8, shooterEnemiesPerWave: 6,
  shooterEdge: 'wall', shooterHazard: 'water', shooterHazardCount: 2,
};
const shooterResult = applyCreationSettings(shooter, overrides);
assert.deepEqual(resolveArenaRules(shooterResult), { edge: 'wall', hazard: 'water', count: 2 });
assert.equal(resolveArenaRules(applyCreationSettings(shooter, { shooterHazard: 'none', shooterHazardCount: 3 })).count, 0);
for (const config of [shooterResult, stripForShare(shooterResult, { forRow: true }), decodeShareConfig(encodeShareConfig(shooterResult))]) {
  for (const [name, value] of Object.entries(overrides)) assert.equal(config[name], value);
  assert.equal(config.sourcePrompt, shooter.sourcePrompt);
}

console.log('Gameplay settings, physics safeguards, arena rules, and saved and shared configuration passed.');
