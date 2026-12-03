import { ACTION_PLATFORM_TILE_H, ACTION_WALK_SPEED_DEFAULT } from '../gameConfig.js';
import { selectTerrain } from './modes/terrainPlan.js';
import { ARENA_EDGES, ARENA_HAZARDS } from './modes/arenaHazards.js';
import { generateProceduralLayout, normalizeRunnerPacing } from './promptUtils.js';
import { planBoss } from './bosses/profile.js';
import { creationProgression, NORMAL_DIFFICULTY, stageRandom } from './progression.js';

export const DIFFICULTY_CONTROL = {
  name: 'difficulty', label: 'Difficulty', min: 1, max: 10, step: 1, fallback: 5,
  help: 'Adjusts several settings at once, such as Runner speed or the number of enemies.',
};

export const MOVEMENT_CONTROLS = {
  runner: [
    { name: 'runSpeed', label: 'Speed', min: 100, max: 1000, step: 10, fallback: 350 },
    { name: 'jumpForce', label: 'Jump force', min: 200, max: 1500, step: 10, fallback: 750, help: 'Higher values make the Runner jump higher. The game can raise this to clear obstacles.' },
    { name: 'gravity', label: 'Gravity', min: 500, max: 3500, step: 50, fallback: 1800, help: 'Higher gravity pulls the player down faster and shortens airtime.' },
  ],
  platformer: [
    { name: 'actionWalkSpeed', label: 'Move speed', min: 200, max: 600, step: 10, fallback: ACTION_WALK_SPEED_DEFAULT },
    { name: 'actionJumpHeight', label: 'Jump height', min: 200, max: 1500, step: 10, fallback: 600, help: 'Higher values give the player more jump height and airtime.' },
    { name: 'actionGravity', label: 'Gravity', min: 500, max: 3500, step: 50, fallback: 1500, help: 'Higher gravity makes the player fall faster.' },
  ],
  shooter: [
    { name: 'shooterMoveSpeed', label: 'Move speed', min: 100, max: 500, step: 10, fallback: 260 },
  ],
};

export const MODE_CONTROLS = {
  runner: [
    { name: 'obstacleDelay', label: 'Spawn delay (ms)', min: 400, max: 2500, step: 100, fallback: 1200, help: 'Time between obstacles. The game can increase this to leave enough time to land and jump again.' },
  ],
  platformer: [
    { name: 'actionEnemyCount', label: 'Enemy count', min: 0, max: 20, step: 1, fallback: 5, help: 'Maximum enemies. Short levels can have fewer safe spawn points.' },
  ],
  shooter: [
    { name: 'shooterFireRate', label: 'Fire rate (ms)', min: 150, max: 1500, step: 25, fallback: 500, help: 'Time between shots. Lower values let the player fire faster.' },
    { name: 'shooterProjectileSpeed', label: 'Projectile speed', min: 200, max: 900, step: 10, fallback: 500 },
    { name: 'shooterFireRange', label: 'Fire range', min: 150, max: 800, step: 10, fallback: 400 },
    { name: 'shooterEnemySpeed', label: 'Enemy speed', min: 40, max: 400, step: 10, fallback: 100 },
    { name: 'shooterWaveCount', label: 'Wave count', min: 1, max: 20, step: 1, fallback: 5 },
    { name: 'shooterEnemiesPerWave', label: 'Enemies per wave', min: 1, max: 20, step: 1, fallback: 4 },
  ],
};

export const HAZARD_COUNT_CONTROL = { name: 'shooterHazardCount', label: 'Hazard pool count', min: 1, max: 4, step: 1, fallback: 3 };

function difficultyFields(gameType, difficulty) {
  if (gameType === 'runner') {
    return { runSpeed: 200 + difficulty * 40, obstacleDelay: 2000 - difficulty * 120 };
  }
  if (gameType === 'platformer') {
    return { actionEnemyCount: Math.floor(difficulty * 1.5), actionJumpHeight: 400 + difficulty * 30 };
  }
  if (gameType === 'shooter') {
    return {
      shooterEnemiesPerWave: 2 + Math.round(difficulty * 0.6),
      shooterEnemySpeed: 70 + difficulty * 12,
      shooterFireRate: Math.max(200, 700 - difficulty * 40),
    };
  }
  return {};
}

export function applyDifficultyPreset(config, difficulty) {
  const next = { ...config, difficulty, ...difficultyFields(config.gameType, difficulty) };
  if (next.gameType === 'runner') {
    next.obstacleDelay = normalizeRunnerPacing({ ...next }).obstacleDelay;
  }
  return next;
}

export function buildActionQuestLayout(config, fitToPhysics = false, random) {
  return generateProceduralLayout(config.sourcePrompt || '', 'action_quest', config.worldWidth || 4000, config.difficulty, {
    walkSpeed: config.actionWalkSpeed,
    jumpHeight: config.actionJumpHeight,
    gravity: config.actionGravity,
    fitToPhysics,
    random,
  });
}

export function applyNewGameSettings(config, overrides) {
  const progression = creationProgression(config.gameType, overrides);
  if (config.progression?.bossEnabled === false || overrides?.bossEnabled === false) progression.bossEnabled = false;
  const initial = config.gameType === 'runner' ? config : { ...config, difficulty: NORMAL_DIFFICULTY };
  const final = { ...applyCreationSettings(initial, overrides), progression };
  if (final.gameType === 'platformer') {
    final.questEquipment ??= 1;
    if (/sans (?:aucun )?projectiles?|no projectiles?|melee only|mêlée uniquement/i.test(final.sourcePrompt || '')) final.actionProjectileEnabled = false;
  }
  if (['runner', 'platformer', 'shooter'].includes(final.gameType)) final.loot ??= { version: 1, healthChance: .20, weaponChance: .32, shieldChance: .12, runnerChance: .54, regularDrops: true };
  const boss = planBoss(final);
  if (boss) final.contextualBoss = boss;
  const terrain = selectTerrain(final);
  if (terrain) final.terrain = terrain;
  if (final.gameType === 'platformer') {
    final.questEncounters = { version: 1 };
    final.layoutArray = buildCampaignLayout(final, 1);
  }
  return final;
}

export function buildCampaignLayout(config, stage) {
  const difficulty = Math.min(10, (config.difficulty || NORMAL_DIFFICULTY) + stage - 1);
  const random = stageRandom(config.layoutSeed || config.sourcePrompt || config.gameName || 'quest', stage);
  const worldWidth = config.worldWidth || 4000;
  const finalStage = stage === config.progression?.levels;
  const reserve = Math.min(650, Math.round(worldWidth * 0.3));
  const terrainWidth = finalStage ? worldWidth - reserve : worldWidth;
  const layout = buildActionQuestLayout({ ...config, difficulty, worldWidth: terrainWidth }, true, random);
  if (finalStage) {
    // Keep a ground-level lane clear for both the player and the charging boss.
    layout.push({ x: worldWidth - Math.min(365, Math.round(worldWidth * 0.25)),
      y: 1000 + ACTION_PLATFORM_TILE_H / 2, scaleX: 3, hasEnemy: false });
  }
  return layout;
}

export function applyCreationSettings(config, overrides) {
  if (!overrides) return config;
  const { gameType } = config;
  const settings = {};
  const numericControls = [DIFFICULTY_CONTROL, ...(MOVEMENT_CONTROLS[gameType] || []), ...(MODE_CONTROLS[gameType] || [])];
  if (gameType === 'shooter') numericControls.push(HAZARD_COUNT_CONTROL);
  for (const { name, min, max, step } of numericControls) {
    const value = overrides[name];
    if (Number.isInteger(value) && value >= min && value <= max && (value - min) % step === 0) settings[name] = value;
  }
  if (gameType === 'platformer' && typeof overrides.actionProjectileEnabled === 'boolean') {
    settings.actionProjectileEnabled = overrides.actionProjectileEnabled;
  }
  if (gameType === 'shooter') {
    if (ARENA_EDGES.includes(overrides.shooterEdge)) settings.shooterEdge = overrides.shooterEdge;
    if (ARENA_HAZARDS.includes(overrides.shooterHazard)) settings.shooterHazard = overrides.shooterHazard;
  }
  if (!Object.keys(settings).length) return config;

  const baseline = settings.difficulty === undefined ? {} : difficultyFields(gameType, settings.difficulty);
  const final = { ...config, ...baseline, ...settings };
  if (gameType === 'runner') normalizeRunnerPacing(final);
  if (gameType === 'platformer' && (settings.difficulty !== undefined ||
    MOVEMENT_CONTROLS.platformer.some(({ name }) => settings[name] !== undefined))) {
    final.layoutArray = buildActionQuestLayout(final, true);
  }
  return final;
}
