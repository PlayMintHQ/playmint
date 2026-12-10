import { hasArenaBackdrop } from './arenaGround.js';

// The three rooftop sheets share four 96px columns. The Sentinel has eight 80px columns.
const actors = { pilot: 'player', drone: 'drone', tank: 'tank', sentinel: 'warden' };
const vehicle = { move: [0, 3, 10], idle: [4, 5, 3], fire: [6, 9, 18], hurt: [10, 11, 16] };
const sentinel = { idle: [0, 5, 7], move: [6, 13, 12], charge: [14, 19, 8], pulse: [20, 23, 16], recover: [24, 29, 10] };

export function preloadArenaCast(scene) {
  const cfg = scene.gameConfig;
  const restored = cfg.dynamicAssetUrls && (cfg.preloadedImages ||
    (scene.textures.exists('dyn_player') && scene.textures.exists('dyn_enemy') && hasArenaBackdrop(scene)));
  for (const [role, file] of Object.entries(actors)) {
    const key = 'arena-' + role;
    if (scene.textures.exists(key)) continue;
    if (restored && role === 'pilot' && scene.textures.exists('dyn_player')) continue;
    if (restored && (role === 'drone' || role === 'tank') && scene.textures.exists('dyn_enemy')) continue;
    const size = role === 'sentinel' ? 80 : 96;
    scene.load.spritesheet(key, 'assets/arena-cast/' + file + '.webp', { frameWidth: size, frameHeight: size });
  }
  if (!restored && cfg.themeKey === 'space' && !scene.textures.exists('orbital-deck')) {
    scene.load.image('orbital-deck', 'assets/arena-cast/orbital-deck.webp');
  }
}

export function registerArenaCast(scene) {
  for (const role of Object.keys(actors)) {
    const texture = 'arena-' + role;
    if (!scene.textures.exists(texture)) continue;
    const clips = role === 'sentinel' ? sentinel : vehicle;
    for (const [name, [start, end, frameRate]] of Object.entries(clips)) {
      const key = texture + '-' + name;
      if (scene.anims.exists(key)) continue;
      scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(texture, { start, end }),
        frameRate, repeat: name === 'move' || name === 'idle' ? -1 : 0 });
    }
  }
}

export function playActor(sprite, pose) {
  if (!sprite.texture.key.startsWith('arena-')) return;
  sprite.play(sprite.texture.key + '-' + pose, true);
}

export function runActor(sprite, moving) {
  const anim = sprite.anims.currentAnim;
  if (anim?.repeat === 0 && sprite.anims.isPlaying) return;
  playActor(sprite, moving ? 'move' : 'idle');
}
