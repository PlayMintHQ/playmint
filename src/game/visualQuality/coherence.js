// A revisioned generation contract, not human visual-quality certification.
export const PREMIUM_PACK_REV = 1;
export const isPremiumFamily = family => family === 'illustrated' || family === 'cinematic';
export const normalizeWorldPrompt = prompt => String(prompt || '').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
export function premiumCoreSlots(mode) {
  return mode === 'shooter' ? ['background_far','player','enemy','projectile'] :
    mode === 'runner' ? ['background_far','floor','platform','player','obstacle','collectible'] :
    ['background_far','floor','platform','player','enemy','projectile','obstacle','collectible'];
}
export function premiumPackContract({direction,images,meta,backgroundAnchored=false,legacyReferenceId=null,requiredExtraSlots=[]}) {
  if (!isPremiumFamily(direction?.family)) return null;
  const core = [...new Set([...premiumCoreSlots(direction.mode),...requiredExtraSlots])];
  const missing = core.filter(slot => !images?.[slot] || !meta?.[slot] || meta[slot].dropped || meta[slot].procedural || meta[slot].groundSource === 'procedural' || meta[slot].visualQuality?.status === 'invalid' || meta[slot].fallback === 'procedural');
  return { revision: PREMIUM_PACK_REV, family: direction.family, mode:direction.mode, view:direction.view, backgroundAnchored:!!backgroundAnchored, legacyReferenceId, complete: missing.length === 0 && backgroundAnchored, missing };
}
export function canReusePremiumPack(entry, family, mode) {
  if (!isPremiumFamily(family)) return true;
  const p = entry?.assetMeta?.visualQuality?.coherence;
  return !!p && p.revision === PREMIUM_PACK_REV && p.family === family && p.mode === mode && p.view === (mode === 'shooter' ? 'topdown' : 'side') && p.complete === true && p.backgroundAnchored === true && Array.isArray(p.missing) && p.missing.length === 0;
}
export function hasPremiumCoreImages(images, family, mode) {
  return !isPremiumFamily(family) || premiumCoreSlots(mode).every(slot => !!images?.[slot]);
}
export function isLegacyWorldReference(entry, prompt, mode) {
  const src = normalizeWorldPrompt(entry?.sourcePrompt);
  return !!entry?.id && !!src && src === normalizeWorldPrompt(prompt) &&
    entry.config?.gameType === mode && (entry.assetMeta?.view || 'side') === (mode === 'shooter' ? 'topdown' : 'side') &&
    !entry.assetMeta?.procedural && !entry.assetMeta?.derivedFrom && !entry.derivedFrom;
}
export function referenceInstruction(slot, hasLegacy) {
  if (slot === 'background_far') return hasLegacy ?
    'Use Image 1 as the existing world reference. Repaint the same composition, horizon, landmark positions, world identity and material palette in the requested higher-detail art family. Preserve camera perspective. Do not copy old low-resolution pixels.' : '';
  if (['floor','platform','rim','cover','hazard'].includes(slot)) return 'Image 1 is the visual palette reference only. Extract the material hues of its architecture or natural terrain. Draw only the requested physical surface, with coherent stone, soil, wood or metal coloration, subtle natural wear and the correct playable geometry. Never reproduce a miniature landscape, skyline, sunset, buildings, characters, sky or neon reflections as a floor tile. Match the reference lighting and finish; no unrelated fluorescent colors.';
  return 'Image 1 is the new world reference: match its material colors, light direction, brushwork, era and level of detail. Do not copy the scenery, horizon or background into the isolated gameplay asset. Preserve the requested slot geometry, transparency instructions and silhouette.';
}

export function artworkSourceNotice(config) {
  const p=config?.assetMeta?.visualQuality?.coherence;
  const tier=config?.assetMeta?.run?.tier;
  if (config?.dynamicAssetUrls && p?.complete===true && p.revision===PREMIUM_PACK_REV && isPremiumFamily(p.family)) {
    const family=p.family==='illustrated'?'Illustrated Premium':'Cinematic Premium';
    if(tier==='fresh')return 'Artwork: new '+family+' pack generated.';
    if(tier==='exact'||tier==='reuse')return 'Artwork: '+family+' pack reused from cache.';
  }
  if(config?.quickStartWorld) return 'Artwork: original Quick Start world (not a new premium pack).';
  return null;
}
