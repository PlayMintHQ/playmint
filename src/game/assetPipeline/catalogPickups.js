import { selectCatalogAsset } from './universalCatalog.js';

// Only qualified, view-independent pickup icons. No unreviewed archive entry,
// animated actor, terrain tile or premium world artwork is eligible here.
const common = {
  source: 'Kenney / New Platformer Pack',
  license: { id: 'CC0-1.0', commercialUse: true, redistribution: true, reviewed: true },
  quality: { approved: true },
  width: 64, height: 64, role: 'collectible', style: 'arcade-icon',
  perspective: 'icon', transparent: true,
  themes: ['forest', 'city', 'space', 'ice', 'lava']
};
export const qualifiedPickups = [
  { ...common, id: 'kenney-npp-heart', subject: 'heart', modes: ['platformer','shooter'], url: '/assets/universal-preview/heart.png' },
  { ...common, id: 'kenney-npp-gem-green', subject: 'gem', modes: ['runner'], url: '/assets/universal-preview/gem-green.png' }
];

export function pickupAsset(config, type) {
  // Generated world art is authoritative. Never substitute a generic icon
  // inside a generated pack or mark a catalog image as generated/coherent.
  if (!config || config.dynamicAssetUrls || config.preloadedImages?.player) return null;
  return selectCatalogAsset(qualifiedPickups, {
    role: 'collectible', subject: type, style: 'arcade-icon', perspective: 'icon',
    theme: config.themeKey, mode: config.gameType, transparent: true, minWidth: 32, minHeight: 32
  });
}

export function catalogPickupKey(asset) { return 'catalog-pickup-' + asset.id; }

export function preloadCatalogPickups(scene) {
  for (const type of ['heart','gem']) {
    const asset = pickupAsset(scene.gameConfig, type);
    if (!asset) continue;
    const key = catalogPickupKey(asset);
    if (!scene.textures.exists(key)) {
      // Phaser already has setPath('/'); use a path relative to that root.
      scene.load.image(key, asset.url.slice(1));
    }
  }
}

export function catalogPickupTexture(scene, type) {
  const asset = pickupAsset(scene.gameConfig, type);
  if (!asset) return null;
  const source = catalogPickupKey(asset);
  if (!scene.textures.exists(source)) return null;
  const frame = scene.textures.getFrame(source);
  if (frame?.width !== asset.width || frame?.height !== asset.height) return null;
  // Normalize into the existing 28x28 loot geometry; never change hitboxes.
  const key = source + '-28';
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, 28, 28);
    if (!tex) return null;
    const ctx = tex.context;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scene.textures.get(source).getSourceImage(), 0, 0, 28, 28);
    tex.refresh();
  }
  return key;
}
