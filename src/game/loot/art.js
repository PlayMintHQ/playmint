import { promptWorldBrief } from '../visualQuality/promptWorldBrief.js';
import { catalogPickupTexture } from '../assetPipeline/catalogPickups.js';

const icons = {
  chest: ['..2222..','.233332.','22222222','23322332','23333332','22222222'],
  heart: ['.22..22.', '23322332', '23333332', '.233332.', '..2332..', '...22...'],
  shield: ['..2222..', '.233332.', '.231132.', '.231132.', '..2332..', '...22...'],
  melee: ['.....32.', '....332.', '...332..', '.2332...', '..321...', '.32.2...', '22......'],
  power_fire: ['....2...','...22...','..2332..','.233332.','.233332.','..2332..','...22...'],
  power_ice: ['....3...','...323..','..32223.','.322223.','..3223..','...33...','....3...'],
  power_lightning: ['....33..','...33...','..33....','..3333..','....33..','...33...','..33....'],
  power_poison:['...22...','..2332..','.233332.','.232232.','.233332.','..2.2...'],
  power_wind:['.333....','....33..','2333333.','....33..','.333....'],
  power_energy:['...3....','..333...','.33333..','3333333.','.33333..','..333...','...3....'],
  triple: ['.....3..', '...333..', '.22223..', '........', '..33333.', '.222222.', '.....3..'],
  rapid: ['..2..2..', '...2..2.', '....2..2', '....3..3', '...3..3.', '..3..3..'],
  pierce: ['....3...', '.....3..', '.223333.', '.3333333', '.....3..', '....3...'],
  gem: ['..2222..', '.233332.', '23311332', '.231132.', '..2332..', '...22...'],
  magnet: ['.22..22.', '.33..33.', '.33..33.', '.33..33.', '.233332.', '..2222..'],
  double: ['.323.3..', '...3.3..', '..3...3.', '.3.....3', '.323..3.', '.....3..'],
};

const skins = {
  neutral: { ward: '#64e4ff', boost: '#cc9cff', gem: '#ffcb65' },
  forest: { ward: '#95e3ae', boost: '#efe191', gem: '#62e6c6' },
  embers: { ward: '#ffd0a8', boost: '#ff865d', gem: '#ffda64' },
  future: { ward: '#5ae2ff', boost: '#d88fff', gem: '#aef3ff' },
  relic: { ward: '#ffc376', boost: '#ffd783', gem: '#9de0c2' },
};

export function lootSkin(config) {
  const world=promptWorldBrief(config.sourcePrompt||config.userPrompt);
  if(world?.id?.startsWith('desert')||world?.id==='historic-settlement')return 'relic';
  if(world?.id==='prompt-settlement')return 'neutral';
  const tags = config.dynamicAssetUrls ? new Set(config.assetMeta?.tags || []) : new Set([config.themeKey]);
  if (['city', 'space', 'cyberpunk', 'futuristic', 'space station'].some((key) => tags.has(key))) return 'future';
  if (['lava', 'volcanic', 'volcano'].some((key) => tags.has(key))) return 'embers';
  if (['forest', 'jungle', 'rainforest'].some((key) => tags.has(key))) return 'forest';
  if (['medieval', 'fantasy', 'feudal japan', 'desert'].some((key) => tags.has(key))) return 'relic';
  return 'neutral';
}

export function pickupTexture(scene, skin, type) {
  const slot='loot_'+type;
  if(scene.coherentWorld&&slot&&scene.gameConfig.assetMeta?.slots?.[slot]&&scene.textures.exists(slot))return slot;
  const catalogKey = catalogPickupTexture(scene, type);
  if (catalogKey) return catalogKey;
  const key = `loot-${skin}-${type}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 28, 28);
  const ctx = tex.context;
  const palette = skins[skin];
  const color = { heart: '#ff688e', shield: palette.ward, gem: palette.gem, power_fire:'#fa783b',power_ice:'#69ceff',power_lightning:'#ffe16a',power_poison:'#91df5a',power_wind:'#a9e3dd',power_energy:'#d9a6ff' }[type] || palette.boost;
  ctx.fillStyle = '#181528';
  ctx.fillRect(2, 5, 24, 18);
  ctx.fillRect(5, 2, 18, 24);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.strokeRect(4.5, 4.5, 19, 19);
  const rows = icons[type];
  ctx.globalAlpha = 1;
  rows.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    ctx.fillStyle = pixel === '3' ? '#fff3d4' : pixel === '2' ? color : '#70567e';
    ctx.fillRect(6 + x * 2, 14 - rows.length + y * 2, 2, 2);
  }));
  tex.refresh();
  return key;
}
