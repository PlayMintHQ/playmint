import { currentPromptWorldPack } from './promptWorldBrief.js';
import { acceptedArtProvider } from '../assetPipeline/catalogQualification.js';
import { findGameMode } from '../modes/catalog.js';
import { worldQualityProfile } from './worldQuality.js';
import { isCoherentFamily, qualityComposition, actionFrames, modeLootSlots, validClip } from './worldQuality.js';
import { QUEST_LOOT_SLOTS, validQuestAnimation } from './questPremium.js';
// A revisioned generation contract, not human visual-quality certification.
export const PREMIUM_PACK_REV = 2;
export const premiumPackRevision = (mode,family='illustrated') => 5;
export function worldComposition(mode,prompt='') {
  return qualityComposition(mode,prompt);
}
export function compositionInstruction(composition) {
  if(composition==='overhead')return 'One directly overhead orthographic ground plane; no horizon.';
  if(composition==='panorama')return 'One unified wide landscape: distant horizon and middle distance, with continuous matching near terrain visible at the bottom. Keep the whole composition panoramic, no separately framed foreground panels.';
  return 'One unified immersive side-view environment from ground level: nearby trees, ruins or architecture and their bases fill the frame, continuous mid-distance and far depth in the same scene. Minimize empty sky, no aerial mountain vista or separate silhouette strips. The lower part depicts the same world material as the playable path.';
}
export const isPremiumFamily = family => family === 'illustrated' || family === 'cinematic';
export const normalizeWorldPrompt = prompt => String(prompt || '').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
export function premiumCoreSlots(mode) {
  const registered=findGameMode(mode);if(!registered)return [];
  if(!registered.playable){const p=worldQualityProfile(mode,'retro');return [...new Set([...p.environment,...Object.keys(p.roles),...p.items])];}
  mode=registered.gameType;
  const treasure=['loot_chest','loot_chest_open'];
  return mode === 'shooter' ? ['background_far','player','enemy','projectile','boss','collectible',...modeLootSlots(mode),...treasure] :
    mode === 'runner' ? ['background_far','floor','platform','player','obstacle','collectible',...modeLootSlots(mode),...treasure] :
    ['background_far','floor','platform','player','enemy','projectile','obstacle','collectible','boss',...QUEST_LOOT_SLOTS,...treasure];
}
export function premiumPackContract({direction,images,meta,backgroundAnchored=false,legacyReferenceId=null,requiredExtraSlots=[],previewSourceSlots=[]}) {
  if (!isCoherentFamily(direction?.family)||!findGameMode(direction?.mode)) return null;
  const core = [...new Set([...premiumCoreSlots(direction.mode),...requiredExtraSlots])];
  const accepted=(slot)=>acceptedArtProvider(meta?.[slot])||(previewSourceSlots.includes(slot)&&meta?.[slot]?.provider==='catalog'&&meta[slot].previewSourceOnly===true);
  const missing = core.filter(slot => !images?.[slot] || !meta?.[slot] || meta[slot].dropped || (slot==='player' && direction.mode!=='shooter' && meta[slot].animationFailed) || meta[slot].procedural || meta[slot].groundSource === 'procedural' || meta[slot].visualQuality?.status === 'invalid' || (['player','enemy','boss'].includes(slot) && meta[slot].visualQuality?.issues?.some(issue=>['check-transparency','pale-edge-bar','backdrop-residue','empty-frame'].includes(issue))) || meta[slot].fallback === 'procedural');
  if(direction.mode==='platformer'){
    for(const slot of QUEST_LOOT_SLOTS){if(!accepted(slot)||meta?.[slot]?.visualQuality?.issues?.some(issue=>['check-transparency','pale-edge-bar','backdrop-residue','empty-frame'].includes(issue)))if(!missing.includes(slot))missing.push(slot);}
    for(const slot of ['player','enemy','boss']){
      const m=meta?.[slot];
      if(!m?.motionVerified||!validQuestAnimation(m.frames,slot==='player'?5:3)|| (slot==='player'&&(!Number.isInteger(m.frames?.jumpFrameIndex)||m.frames.jumpFrameIndex<m.frames.runFrameCount||m.frames.jumpFrameIndex>=m.frames.cols*m.frames.rows)) || (slot!=='player'&&(!Number.isInteger(m.frames?.attackFrameIndex)||!Number.isInteger(m.frames?.hurtFrameIndex)||m.frames.attackFrameIndex>=m.frames.cols*m.frames.rows||m.frames.hurtFrameIndex>=m.frames.cols*m.frames.rows)))if(!missing.includes(slot))missing.push(slot);
    }
    for(const slot of ['platform','obstacle'])if(!accepted(slot)||meta?.[slot]?.materialFrom||meta?.[slot]?.via==='props_grid')if(!missing.includes(slot))missing.push(slot);
  }
  if(direction.mode==='platformer')for(const s of ['player','enemy','boss']){const m=meta?.[s],fr=m?.frames;if(!m?.actionMotionVerified||!validClip(fr,fr?.clips?.attack,3)||!validClip(fr,fr?.clips?.walk,3)||!validClip(fr,fr?.clips?.hurt,2))if(!missing.includes(s))missing.push(s);}
  if(direction.mode==='runner'){for(const s of ['platform','obstacle'])if(!accepted(s)||meta?.[s]?.materialFrom||meta?.[s]?.via==='props_grid')if(!missing.includes(s))missing.push(s);if((!meta?.player?.motionVerified||!validQuestAnimation(meta.player.frames,5)||!Number.isInteger(meta.player.frames.jumpFrameIndex))&&!missing.includes('player'))missing.push('player');}
  if(direction.mode==='shooter')for(const s of ['player','enemy','boss']){const m=meta?.[s];if(!m?.motionVerified||!m?.actionMotionVerified||!validQuestAnimation(m.frames,3)||!validClip(m.frames,m.frames.clips?.attack,3)||!validClip(m.frames,m.frames.clips?.walk,3)||!validClip(m.frames,m.frames.clips?.hurt,2))if(!missing.includes(s))missing.push(s);}
  for(const s of [...modeLootSlots(direction.mode),...(findGameMode(direction.mode)?.playable?['loot_chest','loot_chest_open']:[])])if(!accepted(s)||meta?.[s]?.visualQuality?.issues?.some(issue=>['check-transparency','pale-edge-bar','backdrop-residue','empty-frame'].includes(issue)))if(!missing.includes(s))missing.push(s);
  if(!findGameMode(direction.mode)?.playable){const profile=worldQualityProfile(direction.mode,direction.family);for(const [s,states] of Object.entries(profile.roles)){const a=meta?.[s]?.reuseContract;if(!a?.motionVerified||a.quality!=='pass'||!states.every(state=>a.states?.includes(state)))if(!missing.includes(s))missing.push(s);}}
  return { ...(previewSourceSlots.length?{candidateOnly:true}:{}),revision: premiumPackRevision(direction.mode,direction.family), family: direction.family, mode:direction.mode, view:direction.view, composition:direction.composition, backgroundAnchored:!!backgroundAnchored, legacyReferenceId, complete: missing.length === 0 && backgroundAnchored && ['immersive','panorama','overhead'].includes(direction.composition), missing };
}
export function canReusePremiumPack(entry, family, mode, composition = null) {
  if (!isCoherentFamily(family)) return true;
  if(!currentPromptWorldPack(entry))return false;
  const p = entry?.assetMeta?.visualQuality?.coherence;
  const registered=findGameMode(mode);if(!registered)return false;
  return !!p && !p.candidateOnly && p.revision === premiumPackRevision(mode,family) && p.family === family && p.mode === (registered.gameType||registered.id) && p.view === registered.view && ['immersive','panorama','overhead'].includes(p.composition) && (!composition || p.composition===composition) && p.complete === true && p.backgroundAnchored === true && Array.isArray(p.missing) && p.missing.length === 0;
}
export function hasPremiumCoreImages(images, family, mode) {
  return !isCoherentFamily(family) || premiumCoreSlots(mode).every(slot => !!images?.[slot]);
}
export function isLegacyWorldReference(entry, prompt, mode) {
  const src = normalizeWorldPrompt(entry?.sourcePrompt);
  return !entry?.assetMeta?.visualQuality?.coherence?.candidateOnly && entry?.assetMeta?.slots?.background_far?.medium!=='atlas-composite-preview' && currentPromptWorldPack(entry)&&!!entry?.id && !!src && src === normalizeWorldPrompt(prompt) &&
    entry.config?.gameType === mode && (entry.assetMeta?.view || 'side') === findGameMode(mode)?.view &&
    !entry.assetMeta?.procedural && !entry.assetMeta?.derivedFrom && !entry.derivedFrom;
}
export function referenceInstruction(slot, hasLegacy, composition='immersive',family='illustrated') {
  if (slot === 'background_far') return hasLegacy ?
    'Use Image 1 as the existing world reference. Preserve its world identity, landmarks and material palette, but recompose it as one consistent requested view. Do not copy old low-resolution pixels. '+compositionInstruction(composition) : compositionInstruction(composition);
  if (['floor','platform','rim','cover','hazard'].includes(slot)) return 'Image 1 is the visual palette reference only. Extract the material hues of its architecture or natural terrain. Draw only the requested physical surface, with coherent stone, soil, wood or metal coloration, subtle natural wear and the correct playable geometry. Never reproduce a miniature landscape, skyline, sunset, buildings, characters, sky or neon reflections as a floor tile. Match the reference lighting and finish; no unrelated fluorescent colors.';
  return 'Image 1 is the new world reference: match its material colors, light direction, '+(family==='retro'?'pixel cluster size and palette ramps':'brushwork')+', era and level of detail. Do not copy the scenery, horizon or background into the isolated gameplay asset. Preserve the requested slot geometry, transparency instructions and silhouette.';
}

export function artworkSourceNotice(config) {
  if(config?.assetMeta?.visualQuality?.coherence?.candidateOnly)return 'Staging hybrid: source candidates plus generated artwork. Commercial and visual approval pending.';
  if(config?.assetMeta?.sourcePreviewOnly)return 'Source library preview: actual matching artwork, artistic approval pending.';
  if(config?.assetMeta?.styleStudy?.status==='experimental-not-premium-approved')return 'Artwork: experimental local reconstruction of the original game. Premium quality pending.';
  const p=config?.assetMeta?.visualQuality?.coherence;
  const tier=config?.assetMeta?.run?.tier;
  if (config?.dynamicAssetUrls && p?.complete===true && p.revision===premiumPackRevision(p.mode,p.family) && isCoherentFamily(p.family)) {
    const family=p.family==='retro'?'Retro Enhanced':p.family==='illustrated'?'Illustrated Premium':'Cinematic Premium';
    if(tier==='fresh')return 'Artwork: new '+family+' pack generated.';
    if(tier==='reuse-partial')return 'Artwork: '+family+' world with compatible library artwork reused.';
    if(tier==='exact'||tier==='reuse')return 'Artwork: '+family+' pack reused from cache.';
  }
  if(config?.quickStartWorld) return 'Artwork: original Quick Start world (not a new premium pack).';
  return null;
}
