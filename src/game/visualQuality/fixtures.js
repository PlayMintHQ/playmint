import { readArtDirection } from './direction.js';

const kits = {
  'medieval-quest-v1': { mode: 'platformer', theme: 'forest', roster: 'medieval-quest', name: 'quest' },
  'cyberpunk-arena-v1': { mode: 'shooter', theme: 'city', roster: 'cyberpunk-arena', name: 'arena' },
};

export function visualFixture(config) {
  const id = config.visualFixture;
  if (!Object.hasOwn(kits, id) || config.dynamicAssetUrls || config.preloadedImages?.player || config.preloadedImages?.enemy) return null;
  const kit = kits[id];
  const direction = readArtDirection(config);
  if (!direction || direction.mode !== kit.mode || direction.theme !== kit.theme ||
      config.encounterRoster?.artworkId !== kit.roster) return null;
  return kit;
}

export function visualFixtureKey(kit, role) {
  return `vq-${kit.name}-${role}`;
}

export function validatedFixtureTexture(textures, kit, role) {
  if (!textures || !kit) return null;
  const key = visualFixtureKey(kit, role);
  if (!textures.exists(key)) return null;
  const questHero = role === 'hero' && kit.mode === 'platformer';
  const frame = textures.getFrame(key, questHero ? 0 : undefined);
  const [width, height] = questHero ? [51, 45] : role === 'hero' ? [48, 48] : [54, 48];
  return frame?.width === width && frame?.height === height ? key : null;
}

export function preloadVisualFixture(scene) {
  const kit = visualFixture(scene.gameConfig);
  if (!kit) return;
  for (const role of ['hero', 'chaser', 'ranged', 'heavy']) {
    const key = visualFixtureKey(kit, role);
    if (scene.textures.exists(key)) continue;
    const url = `assets/visual-quality/${kit.name}-${role}.png`;
    if (role === 'hero' && kit.mode === 'platformer') {
      scene.load.spritesheet(key, url, { frameWidth: 51, frameHeight: 45 });
    } else scene.load.image(key, url);
  }
}
