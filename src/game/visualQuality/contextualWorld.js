// Shared contextual art resolver. Presentation only: never changes gameplay or spends AI credits.
import { promptWorldBrief } from './promptWorldBrief.js';
import { worldMaterials } from './worldMaterials.js';

const knownFamilies = new Set(['retro','illustrated','cinematic']);
export function contextualWorld(config = {}, direction = null) {
  const prompt = String(config.sourcePrompt || config.userPrompt || '');
  const named = worldMaterials(prompt)?.id || ([['japan',/\b(japan|japon|sengoku)\b/i],['egypt',/\b(egypt|egypte|pharaoh|pharaon)\b/i],['sahel',/\b(sahel|mand[eé]|mali empire|empire du mali)\b/i],['ocean',/\b(underwater|subaquatique|sous-marin)\b/i]].find(([,pattern])=>pattern.test(prompt.normalize('NFD').replace(/[\u0300-\u036f]/g,'')))?.[0]);
  const theme = direction?.theme || config.themeKey || 'default';
  const family = direction?.family || config.artFamily || config.artFamilyChoice;
  const explicit=promptWorldBrief(prompt);
  const world = named || (explicit?.id?.startsWith('desert')?'desert':explicit?'default':['city','space'].includes(theme) ? 'future' : theme);
  return { family: knownFamilies.has(family) ? family : 'retro', world, theme };
}

// A texture alone is not proof of compatibility: Phaser may retain textures
// from a previous game. Require a current preloaded slot, matching metadata
// and semantic kind. Legacy dyn_hazard has its own existing compatibility gate.
export function contextualAssetKey(scene, role, kind) {
  const cfg = scene.gameConfig || {};
  const { family, world } = contextualWorld(cfg, scene.visualDirection);
  const specific='exit_'+kind;
  const slot = role === 'exit' ? (cfg.preloadedImages?.[specific]?specific:'exit') : 'surface_' + kind;
  const meta = cfg.assetMeta?.slots?.[slot];
  const img = cfg.preloadedImages?.[slot];
  const view = scene.visualDirection?.view || (['shooter','rpg-lite','football-lite','racing-rush'].includes(cfg.gameType)?'topdown':'side');
  if (!img || !meta || meta.kind !== kind || meta.family !== family || meta.world !== world || meta.view !== view || meta.tileable !== (role !== 'exit')) return null;
  if (meta.width !== (img.naturalWidth || img.width) || meta.height !== (img.naturalHeight || img.height)) return null;
  return scene.textures.exists(slot) ? slot : null;
}

export const gateShapes = Object.freeze({
  japan:'torii', egypt:'pylon', sahel:'earthen', ocean:'reef', future:'airlock',
  forest:'ruin', fantasy:'ruin', ice:'crystal', lava:'obsidian', desert:'pylon', default:'arch'
});
export function gateShape(world) { return gateShapes[world] || gateShapes.default; }

export function surfaceColors(kind, world) {
  if (kind === 'fire' || kind === 'lava') return world === 'future' ? ['#fff0bd','#ef8944','#a03934','#391e37'] : ['#fff0a0','#ed812d','#a33218','#401922'];
  if (kind === 'acid') return ['#d8ff9a','#81bd47','#3f741d','#183922'];
  if (world === 'ice') return ['#e1faff','#82c9eb','#397ba3','#203b66'];
  if (world === 'ocean') return ['#a7f9ed','#329fbc','#245d90','#102747'];
  if (world === 'forest' || world === 'sahel') return ['#c5ecd3','#579c8a','#2e6965','#193e48'];
  if (world === 'future') return ['#b2f6ff','#4ca8c6','#285c89','#1a3055'];
  return ['#b2ece3','#3dabb0','#206a7b','#113644'];
}
