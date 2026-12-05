import { normalizeWorldPrompt, canReusePremiumPack } from './coherence.js';
// A library of complete reviewed-contract packs; reuse only a single compatible
// world anchor and exact asset descriptions, never a loose theme match.
const sideModes=new Set(['platformer','runner']);
const styleFields=['version','family','view','composition','theme','style','palette','accent','material','lighting','density'];
export function sharedWorldCandidate(entry,config,prompt){
 const mode=entry?.config?.gameType,target=config?.gameType;
 return !!entry?.id&&sideModes.has(mode)&&sideModes.has(target)&&mode!==target&&!!normalizeWorldPrompt(prompt)&&normalizeWorldPrompt(entry.sourcePrompt)===normalizeWorldPrompt(prompt)&&
 !entry.derivedFrom&&!entry.assetMeta?.derivedFrom&&canReusePremiumPack(entry,config.artFamily,mode,config.worldComposition);
}
export function sharedWorldPlan(base,direction,finalPrompts){
 const entry=base?.entry,images=base?.images,old=entry?.assetMeta?.visualQuality?.direction;
 if(!old||!direction||!sideModes.has(old.mode)||!sideModes.has(direction.mode)||old.mode===direction.mode||old.view!=='side'||direction.view!=='side')return [];
 if(!styleFields.every(k=>old[k]===direction[k]))return [];
 const accept=slot=>{
  const m=entry.assetMeta?.slots?.[slot];
  return !!images?.[slot]&&m?.provider==='gemini'&&!m.dropped&&!m.procedural&&!m.frames&&!m.materialFrom&&!m.fallback&&m.groundSource!=='procedural'&&m.visualQuality?.status!=='invalid'&&typeof finalPrompts?.[slot]==='string'&&m.promptUsed===finalPrompts[slot];
 };
 // Every retained prop shares the very same background; a palette match
 // alone cannot justify mixing assets from different worlds.
 if(!accept('background_far'))return [];
 return ['background_far',...['floor','collectible','loot_shield'].filter(accept)];
}
