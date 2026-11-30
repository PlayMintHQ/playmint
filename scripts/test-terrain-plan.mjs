import assert from 'node:assert/strict';
import { applyNewGameSettings } from '../src/game/gameplaySettings.js';
import { stripForShare } from '../src/game/shareLink.js';
import { questTerrain, readTerrain, runnerGapWidth, selectTerrain } from '../src/game/modes/terrainPlan.js';
import { buildSurfaceGraph, surfaceNear, surfaceRoutes } from '../src/game/modes/surfaceNavigation.js';

const config = { gameType: 'platformer', themeKey: 'forest', progression: { levels: 3 } };
const choose = (sourcePrompt) => selectTerrain({ ...config, sourcePrompt }).kind;
assert.equal(choose('Jungle adventure across a river'), 'water');
assert.equal(choose('Lava pools in a dark forest'), 'lava');
assert.equal(choose('Run across chasms'), 'void');
assert.equal(choose('A lava world but keep continuous flat terrain'), 'none');
assert.equal(choose('No pits or gaps'), 'none');
assert.equal(choose('A canyon with no water'), 'void');
assert.notEqual(choose('Forest, no lava'), 'lava');
assert.equal(choose('Space with a broken bridge'), 'void');
assert.equal(selectTerrain({ gameType: 'shooter' }), undefined);
assert.equal(readTerrain(config), null);
assert.equal(readTerrain({ ...config, terrain: { version: 2, kind: 'lava' } }), null);

const created = applyNewGameSettings({ ...config, sourcePrompt: 'Jungle river' }, { actionEnemyCount: 0 });
assert.deepEqual(stripForShare(created).terrain, { version: 1, kind: 'water' });
assert.equal(created.actionEnemyCount, 0);
assert.deepEqual(created.questEncounters, { version: 1 });

const shape = { left: -20, right: 20, top: -50 };
for (const difficulty of [2, 5, 8, 10]) {
  for (const stage of [1, 2, 3]) {
    const motion = { speed: 420, jump: 640, gravity: 1500 };
    const plan = questTerrain({ config: { ...config, difficulty }, stage, floorY: 1000, worldWidth: 3500,
      motion, shape, spawnX: 150, exitX: 3200, kind: 'water' });
    assert.ok(plan?.gaps.length > 0);
    assert.ok(plan.gaps.every((gap) => gap.right > gap.left && gap.kind === 'water'));
    const graph = buildSurfaceGraph(plan.ground, plan.ground, shape, motion);
    const start = surfaceNear(graph, 150, 1000);
    assert.equal(surfaceRoutes(start).size, plan.ground.length);
    assert.equal(plan.ground.at(-1).top, 1000);
    assert.ok(runnerGapWidth({ speed: 350, jump: 750, gravity: 1800, playerWidth: 30, difficulty, stage }) >= 45);
  }
}
assert.equal(questTerrain({ config, stage: 1, floorY: 1000, worldWidth: 2400,
  motion: { speed: 200, jump: 200, gravity: 3500 }, shape, spawnX: 150, exitX: 2200, kind: 'void' }), null);
assert.equal(runnerGapWidth({ speed: 200, jump: 440, gravity: 2600, playerWidth: 55, difficulty: 10, stage: 3 }), 0);
console.log('PASS terrain intent, optional metadata, four tiers, three stages, and conservative physics fallback');
