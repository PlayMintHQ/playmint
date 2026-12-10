// Both looks dress the same built-in Action Quest. Only this comparison preloads both sets.
export const QUEST_LOOKS = {
  village: {
    label: 'Village enneigé', far: 'quest_village_sky', near: 'quest_village_houses',
    floor: 'winter_ground_1', platform: 'winter_ground_1'
  },
  encre: {
    label: 'Forêt à l’encre', far: 'quest_ink_paper', near: 'quest_ink_trees',
    floor: 'quest_ink_ground', platform: 'quest_ink_ledge'
  }
};

export function comparisonScene(key) {
  if (!Object.hasOwn(QUEST_LOOKS, key)) return null;
  return {
    gameName: 'Action Quest', gameType: 'platformer', themeKey: 'ice', questLook: key,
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
    quest_village_sky: 'village-sky', quest_village_houses: 'village-houses',
    quest_ink_paper: 'ink-paper', quest_ink_trees: 'ink-trees',
    quest_ink_ground: 'ink-ground', quest_ink_ledge: 'ink-ledge'
  })) {
    if (!scene.textures.exists(key)) scene.load.image(key, base + file + '.png');
  }
  if (!scene.textures.exists('quest_ink_hero')) {
    scene.load.spritesheet('quest_ink_hero', base + 'ink-hero.png', { frameWidth: 32, frameHeight: 48 });
    scene.load.atlas('quest_ink_fox', base + 'ink-atlas.png', 'assets/atlas/atlas.json');
  }
}

export function questTheme(base, look) {
  return {
    ...base, playerType: 'dude', floorTexture: look.floor, platformTexture: look.platform,
    backgroundLayers: [{ key: look.far, speed: 0.02, keepCovered: true }, { key: look.near, speed: 0.10, keepCovered: true }],
    enemyAnim: look === QUEST_LOOKS.encre ? 'quest_ink_fox_run' : base.enemyAnim
  };
}

export function createQuestAnimations(scene) {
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
  const ink = look === QUEST_LOOKS.encre;
  const hero = scene.player;
  const progress = hero.anims.getProgress();
  const running = hero.anims.isPlaying;
  const frame = Number.isInteger(hero.frame.name) ? hero.frame.name : 5;
  hero.anims.stop();
  hero.setTexture(ink ? 'quest_ink_hero' : 'dude', frame);
  if (running) hero.play(ink ? 'quest_ink_run' : 'run').anims.setProgress(progress);
  for (const enemy of scene.gameModeManager.activeMode.enemies.getChildren()) {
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
