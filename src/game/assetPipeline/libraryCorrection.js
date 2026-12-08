import {interpretEditPrompt,resolveAssetTargets} from '../gameEditor.js';
import {attachContextualVariants} from './contextualVariants.js';
import {attachAtlasVariants} from './fullPixelAtlas.js';
import {searchImportedLibraries,stampLibrarySearch} from './librarySearch.js';
import {preserveLibraryAssets} from './libraryFirstResolver.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {localAtmosphereEdit,incompatibleCombatEdit} from '../visualQuality/worldAtmosphere.js';

const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const staticSlots=new Set(['player','enemy','boss','background_far','floor','platform','obstacle','collectible','projectile','cover','rim','surround','hazard']);
const cache=new WeakMap();
const check=t=>{if(t?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
export function correctionSearchPrompt(instruction,targets){
 let p=norm(instruction);
 // Translate only the requested role into the query language understood by
 // the existing per-slot selectors. Preserve the subject and adjectives.
 const replacement=p.match(/\b(?:replace|swap|remplace[r]?|change[r]?)\b.*?\b(?:with|by|par|en)\s+(.+)$/)?.[1];
 if(replacement&&targets.length===1){
  if(targets[0]==='collectible')return 'collect '+replacement;
  if(targets[0]==='obstacle')return 'avoid '+replacement;
  if(targets[0]==='cover')return 'hide behind '+replacement;
  if(targets[0]==='player')return replacement;
 }
 return p;
}
export function correctionSlots(edit,base){
 return [...new Set(resolveAssetTargets(edit.assetTargets,base).map(s=>s==='player_sheet'?'player':s).filter(s=>base.preloadedImages?.[s]))];
}
export async function correctLibraryGame(base,instruction,{onProgress,cancelToken,aiEnabled=false,generatePartial,search=searchImportedLibraries,interpret=interpretEditPrompt,attachVariants=attachContextualVariants,attachAtlas=attachAtlasVariants}={}){
 check(cancelToken);
 if(incompatibleCombatEdit(base,instruction))return {applied:false,summary:'Classic Runner has no enemies or combat.'};
 const atmosphere=localAtmosphereEdit(base,instruction);
 if(atmosphere)return {applied:true,config:{...base,...atmosphere.changes},summary:atmosphere.summary,restart:false};
 const report=await search(base,instruction,{onProgress,cancelToken});check(cancelToken);
 const edit=await interpret(base,instruction,{localOnly:true});check(cancelToken);
 if(edit.intent==='tweak'){
  if(!Object.keys(edit.changes||{}).length)return {applied:false,summary:edit.summary||'No recognized change.'};
  return {applied:true,config:stampLibrarySearch({...base,...edit.changes},report),summary:edit.summary,restart:false};
 }
 if(edit.intent==='regenerate'||edit.assetTargets?.includes('all')){
  // Avoid silently turning an ambiguous correction into a new game.
  return {applied:false,summary:'This instruction needs a new world or a more specific correction. Use Create for a new game; the current game is unchanged.'};
 }
 const targets=correctionSlots(edit,base);
 if(!targets.length)return {applied:false,summary:'No compatible gameplay asset target was identified.'};
 const key=norm(instruction)+'|'+targets.join(','),memo=cache.get(base.preloadedImages)||new Map();
 if(memo.has(key))return {applied:true,config:stampLibrarySearch({...base,...memo.get(key)},report),restart:true,summary:'Previously resolved correction reused.'};
 const q=correctionSearchPrompt(instruction,targets);
 const before=base.assetMeta;
 let candidate=await attachVariants(base,q,{onProgress,cancelToken,searchReport:report});
 candidate=await attachAtlas(candidate,q,{onProgress,cancelToken});check(cancelToken);
 const selected=new Set([...(candidate.assetMeta?.contextualVariants?.selected||[]),...(candidate.assetMeta?.atlasVariants?.selected||[])].map(r=>r.slot));
 if(['selected-preview-candidate','curated-source-reused'].includes(candidate.assetMeta?.fullPixelAtlas?.status))selected.add('collectible');
 // A carried-over selection from an earlier request is not evidence of this
 // correction. Only new, changed image objects count as a replacement.
 const matched=targets.filter(s=>selected.has(s)&&candidate.preloadedImages?.[s]!==base.preloadedImages[s]);
 let next=base;
 if(matched.length){
  next=preserveLibraryAssets(base,{preloadedImages:candidate.preloadedImages,meta:candidate.assetMeta.slots},matched);
 }
 const missing=targets.filter(s=>!matched.includes(s));
 if(missing.length){
  if(!aiEnabled||!report||!generatePartial||missing.some(s=>!staticSlots.has(s)))return {applied:false,summary:'No qualified library match for '+missing.join(', ')+'. The original game is kept; no paid generation was performed.'};
  const patch=await generatePartial({config:next,instruction,slots:missing,onProgress,cancelToken});check(cancelToken);
  next=preserveLibraryAssets(next,patch,missing);
 }
 const corrected={...next,...edit.changes,sourcePrompt:base.sourcePrompt,assetMeta:{...next.assetMeta,correction:{instruction,targets,librarySlots:matched,generatedSlots:missing},...(before?.assetPlan?{assetPlan:{...before.assetPlan,pendingSlots:(before.assetPlan.pendingSlots||[]).filter(s=>!targets.includes(s))}}:{})}};
 if(contextualWorld(corrected).world!==contextualWorld(base).world)throw Error('Correction would change the current world.');
 memo.set(key,{preloadedImages:corrected.preloadedImages,assetMeta:corrected.assetMeta});if(memo.size>8)memo.delete(memo.keys().next().value);cache.set(base.preloadedImages,memo);
 return {applied:true,config:stampLibrarySearch(corrected,report),restart:true,summary:'Only '+targets.join(', ')+' updated; original mode and layout kept.'};
}
