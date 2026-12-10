import { PICKUPS } from './pickups.js';

// Bundled Action Quest looks share collision geometry. Preload them only for a styled quest.
export const QUEST_LOOKS = {
  braises: {
    label: 'Porte des braises', prompt: 'A samurai quest in a moonlit forest guarded by a dragon',
    far: 'ember_sky', floor: 'ember_floor', platform: 'ember_ledge',
    hero: 'ember_samurai', run: 'ember_run', idle: 'ember_idle', idleFrame: 12, enemyAnim: 'ember_patrol'
  },
  village: {
    label: 'Village enneigé', prompt: 'A snow village quest', far: 'quest_village_sky', near: 'quest_village_houses',
    floor: 'winter_ground_1', platform: 'winter_ground_1'
  },
  encre: {
    label: 'Forêt à l’encre', prompt: 'A woodland quest drawn in ink', far: 'quest_ink_paper', near: 'quest_ink_trees',
    floor: 'quest_ink_ground', platform: 'quest_ink_ledge',
    hero: 'quest_ink_hero', run: 'quest_ink_run', enemyAnim: 'quest_ink_fox_run'
  },
  boreal: {
    label: 'Diorama boréal', prompt: 'A winter quest under the northern lights',
    far: 'quest_boreal_sky', near: 'quest_boreal_pines',
    floor: 'quest_boreal_floor', platform: 'quest_boreal_platform',
    hero: 'quest_boreal_hero', idle: 'quest_boreal_idle', idleFrame: 6, run: 'quest_boreal_run', enemyAnim: 'quest_boreal_patrol'
  }
};

// A look change during play is cosmetic. Only starting this authored quest
// selects the encounter, which then survives look changes and share/reload.
export function questEncounterFor(key) {
  return key === 'braises' ? 'ember-dragon' : null;
}

export function comparisonScene(key) {
  if (!Object.hasOwn(QUEST_LOOKS, key)) return null;
  return {
    gameName: 'Action Quest', gameType: 'platformer', themeKey: 'ice', questLook: key,
    questEncounter: questEncounterFor(key),
    worldWidth: 2600, actionWalkSpeed: 240, actionJumpHeight: 600, actionGravity: 1500,
    playerScale: 64 / 48, actionEnemyCount: 3,
    layoutArray: [[310, 925, true], [540, 893, false], [760, 870, true], [1030, 865, false]]
      .map(([x, y, hasEnemy]) => ({ x, y, scaleX: 2, hasEnemy }))
  };
}

export function questLook(config) {
  if (config?.gameType !== 'platformer' || config.themeKey !== 'ice' ||
      config.gameId || config.dynamicAssetUrls || !Object.hasOwn(QUEST_LOOKS, config.questLook)) return null;
  return QUEST_LOOKS[config.questLook];
}

export function preloadQuestLooks(scene) {
  const base = 'assets/themes/quest-looks/';
  for (const [key, file] of Object.entries({
    ember_sky: 'ember-sky', ember_floor: 'ember-floor', ember_ledge: 'ember-ledge',
    quest_village_sky: 'village-sky', quest_village_houses: 'village-houses',
    quest_ink_paper: 'ink-paper', quest_ink_trees: 'ink-trees',
    quest_ink_ground: 'ink-ground', quest_ink_ledge: 'ink-ledge',
    quest_boreal_floor: 'boreal-floor', quest_boreal_platform: 'boreal-platform'
  })) {
    if (!scene.textures.exists(key)) scene.load.image(key, base + file + '.png');
  }
  if (!scene.textures.exists('ember_samurai')) {
    scene.load.spritesheet('ember_samurai', base + 'ember-samurai.png', { frameWidth: 96, frameHeight: 48 });
    scene.load.spritesheet('ember_lizard', base + 'ember-lizard.png', { frameWidth: 51, frameHeight: 45 });
  }
  if (scene.gameConfig.questEncounter === 'ember-dragon' && !scene.textures.exists('ember_dragon')) {
    scene.load.image('ember_gate', base + 'ember-gate.png');
    scene.load.json('ember_fire', base + 'ember-fire.json');
    scene.load.spritesheet('ember_dragon', base + 'ember-dragon.png', { frameWidth: 200, frameHeight: 64 });
  }
  if (!scene.textures.exists('quest_boreal_hero')) {
    scene.load.spritesheet('quest_boreal_pickups', base + 'boreal-pickups.png', { frameWidth: 32, frameHeight: 32 });
    scene.load.image('quest_boreal_sky', base + 'boreal-sky.webp');
    scene.load.image('quest_boreal_pines', base + 'boreal-pines.webp');
    scene.load.spritesheet('quest_boreal_hero', base + 'boreal-player.png', { frameWidth: 64, frameHeight: 48 });
    scene.load.spritesheet('quest_boreal_enemy', base + 'boreal-enemy.png', { frameWidth: 51, frameHeight: 45 });
  }
  if (!scene.textures.exists('quest_ink_hero')) {
    scene.load.spritesheet('quest_ink_hero', base + 'ink-hero.png', { frameWidth: 32, frameHeight: 48 });
    scene.load.atlas('quest_ink_fox', base + 'ink-atlas.png', 'assets/atlas/atlas.json');
  }
}

export function questTheme(base, look) {
  return {
    ...base, playerType: 'dude', floorTexture: look.floor, platformTexture: look.platform,
    backgroundLayers: [{ key: look.far, speed: 0.02, keepCovered: true }].concat(look.near ? [{ key: look.near, speed: 0.10, keepCovered: true }] : []),
    pickupTexture: look === QUEST_LOOKS.boreal ? 'quest_boreal_pickups' : 'run-pickups',
    enemyAnim: look.enemyAnim || base.enemyAnim
  };
}

export function createQuestAnimations(scene) {
  for (const [key, sheet, start, end, frameRate, repeat] of [
    ['ember_idle', 'ember_samurai', 12, 15, 5, -1],
    ['ember_run', 'ember_samurai', 0, 5, 12, -1],
    ['ember_swing', 'ember_samurai', 20, 27, 21, 0],
    ['ember_patrol', 'ember_lizard', 0, 5, 8, -1],
    ['quest_boreal_idle', 'quest_boreal_hero', 6, 8, 4, -1],
    ['quest_boreal_run', 'quest_boreal_hero', 0, 5, 12, -1],
    ['quest_boreal_swing', 'quest_boreal_hero', 12, 15, 16, 0],
    ['quest_boreal_patrol', 'quest_boreal_enemy', 0, 5, 8, -1]
  ]) {
    if (!scene.anims.exists(key)) scene.anims.create({ key, frameRate, repeat,
      frames: scene.anims.generateFrameNumbers(sheet, { start, end }) });
  }
  if (!scene.anims.exists('quest_ink_run')) {
    scene.anims.create({ key: 'quest_ink_run', frameRate: 10, repeat: -1,
      frames: scene.anims.generateFrameNumbers('quest_ink_hero', { start: 5, end: 8 }) });
  }
  if (!scene.anims.exists('quest_ink_fox_run')) {
    scene.anims.create({ key: 'quest_ink_fox_run', frameRate: 12, repeat: -1,
      frames: scene.anims.generateFrameNames('quest_ink_fox', { prefix: 'run-', start: 1, end: 8 }) });
  }
}

export function setQuestActors(scene, look) {
  const hero = scene.player;
  const progress = hero.anims.getProgress();
  const running = hero.anims.isPlaying && ['run', 'ember_run', 'quest_ink_run', 'quest_boreal_run'].includes(hero.anims.currentAnim?.key);
  hero.anims.stop();
  hero.setTexture(look.hero || 'dude', look.idleFrame ?? 4);
  // A wider transparent frame accommodates the sword. Keep the same centered body.
  hero.body.setOffset((hero.width - hero.body.sourceWidth) / 2, hero.body.offset.y);
  if (running) hero.play(look.run || 'run').anims.setProgress(progress);
  else if (look.idle) hero.play(look.idle);
  const mode = scene.gameModeManager.activeMode;
  for (const item of mode.collectibles.getChildren()) {
    if (item.pickupType) item.setTexture(scene.activeTheme.pickupTexture, PICKUPS[item.pickupType].frame);
  }
  for (const enemy of mode.enemies.getChildren()) {
    const stride = enemy.anims.getProgress();
    enemy.play(scene.activeTheme.enemyAnim, true).anims.setProgress(stride);
  }
}

// Rebind visuals in place. The bodies, platform list, camera and patrol timers keep running.
export function switchQuestLook(scene, base, look) {
  scene.activeTheme = questTheme(base, look);
  scene.createBackgroundLayers();
  for (const segment of scene.floorSegments) segment.setTexture(look.floor);
  scene.createFloorFill(scene.floor.width, scene.floor.height, look.floor, 0);
  for (const block of scene.gameModeManager.activeMode.platforms.getChildren()) block.setTexture(look.platform);
  setQuestActors(scene, look);
}
