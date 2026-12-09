// Product visual profiles, distinct from subscription plans and legacy debug modes.
export const VISUAL_PROFILES = Object.freeze([
  { id: 'standard', title: 'Standard', description: 'Original PlayMint pixel art. Cache-first generation.', available: true },
  { id: 'advanced', title: 'Advanced', description: 'High-detail pixel art, layered scenery, crafted terrain and richer enemies.', available: true },
  { id: 'premium', title: 'Premium', description: 'Bespoke worlds, characters, enemies and animations.', available: false }
]);
export const ADVANCED_CACHE_REV = 'adv3';
const UPGRADED_SLOTS = new Set(['background_far', 'background_mid', 'background_near', 'enemy', 'floor', 'platform', 'obstacle', 'player', 'projectile', 'cover']);
// Only use the explicitly requested profile. Legacy q1/q2 are not product profiles.
export function visualCacheTier(profile, legacyTier = 'q0') {
  return profile === 'advanced' ? ADVANCED_CACHE_REV : profile === 'standard' ? 'q0' : legacyTier;
}
export function entryCacheTier(entry) {
  const match = /^v1\|[^|]+\|([^|]+)\|/.exec(entry?.promptKey || '');
  if (match) return match[1];
  // Legacy entries without a prompt key have no reliable tier. Do not mix them into higher quality.
  return null;
}
export function sameVisualCacheTier(entry, requestedTier) {
  const tier = entryCacheTier(entry);
  return tier === requestedTier || (tier === null && requestedTier === 'q0' && entry?.config?.visualProfile !== 'advanced' && entry?.assetMeta?.visualProfile !== 'advanced');
}
export function advancedModelForSlot(profile, slot, currentModel, liteModel, upgradedModel, mode = null) {
  return profile === 'advanced' && UPGRADED_SLOTS.has(slot) && (slot !== 'player' || mode === 'shooter') && currentModel === liteModel
    ? upgradedModel : currentModel;
}

export const ADVANCED_IMAGE_MODEL = 'gemini-3.1-flash-image';
export const ADVANCED_UPGRADE_SLOTS = [...UPGRADED_SLOTS];
export function advancedRequiredSlots(mode) {
  if (mode === 'shooter') return ['background_far','enemy','player'];
  return ['background_far','background_mid','enemy','floor',mode === 'runner' ? 'obstacle' : 'platform'];
}
export function advancedRedrawSlots(mode, images = {}) {
  const required = advancedRequiredSlots(mode);
  const optional = mode === 'shooter' ? ['projectile','cover'] : ['background_near','obstacle','platform','projectile'];
  return [...new Set([...required,...optional.filter(s=>images[s])])];
}
export function hasAdvancedArt(slots, mode, images) {
  const valid = slot => {
    const m = slots?.[slot];
    return !!m && m.model === ADVANCED_IMAGE_MODEL && m.visualRevision === ADVANCED_CACHE_REV && !m.dropped &&
      (!images || !!images[slot]) && (slot !== 'background_far' || mode !== 'shooter' || m.groundSource === 'picture');
  };
  return advancedRequiredSlots(mode).every(valid);
}
export function advancedSlotSpec(profile, slot, spec, mode) {
  if (profile !== 'advanced' || !UPGRADED_SLOTS.has(slot) || (slot === 'player' && mode !== 'shooter')) return spec;
  const layer = slot.startsWith('background_');
  const canvas = slot === 'background_far' ? spec.canvas : layer ? {width:2048,height:1024} :
    slot === 'platform' ? {width:256,height:128} :
    ['floor','enemy','obstacle','player'].includes(slot) ? {width:256,height:256} : spec.canvas;
  const post = slot === 'background_mid' || slot === 'background_near' ?
    {...spec.post, darken:slot === 'background_mid' ? 0.95 : 0.90, edgeErode:1, silhouette:false} : spec.post;
  return {...spec,canvas,post,gen:{...spec.gen,model:ADVANCED_IMAGE_MODEL,imageSize:layer?'2K':'1K'}};
}
export function advancedArtPrompt(profile, slot, original, mode) {
  if (profile !== 'advanced' || !UPGRADED_SLOTS.has(slot) || (slot==='player'&&mode!=='shooter')) return original;
  // Replace rather than append conflicting retro instructions. Keep the requested subject,
  // flat keying field, camera perspective, exact hex and gameplay geometry unchanged.
  let prompt = original.replace(/rendered as a SNES-era 16-bit video game sprite: limited color palette, hard pixel edges, no anti-aliasing, flat shading, bold readable shapes/g,
    'rendered as high-detail modern 2D pixel art with fine pixel clusters, rich material palettes, selective highlights, layered shading and crisp readable silhouettes')
    .replace(/detail simplified into clean pixel clusters/g,'finely articulated pixel clusters with distinct material detail')
    .replace(/very dark near-black silhouette tones, distinctly darker than a distant hazy background/g,'rich mid-dark material colors with readable internal texture and restrained rim lighting')
    .replace(/Draw a flat dark silhouette skyline strip/g,'Draw a richly textured midground cutout strip')
    .replace(/Solid silhouette cutout shapes, like paper cutouts,/g,'Separate cutout shapes with visible internal material detail,')
    .replace(/reaching at most half the frame height/g,'reaching at most half the frame height');
  const terrain = ['floor','platform','cover'].includes(slot);
  const detail = terrain ? 'Make the material visibly crafted: irregular masonry or organic strata, fine cracks, carved edges, nuanced highlights and shadows; retain exact flat top and tile seams. No green backdrop pixels inside the material.' :
    slot === 'background_mid' || slot === 'background_near' ? 'Detailed colored cutouts with visible bark, leaves, masonry or theme-specific surface detail. Keep the required white empty upper band and gaps perfectly white; never paint a rectangular scene.' :
    slot === 'background_far' ? (mode==='shooter'?'Use finely detailed top-down material with natural variation and readable ground markings; no skyline or walls.':'Atmospheric wide scene with distinct depth planes, fine handcrafted texture, nuanced directional light and subtle color transitions.') :
    'Distinct, readable silhouette with fine colored shading, carefully designed armor or organic surface details, highlights and themed ornament. Maintain the exact subject, facing, and clean isolated sprite contract.';
  return prompt+'\nADVANCED ART DIRECTION: '+detail;
}
