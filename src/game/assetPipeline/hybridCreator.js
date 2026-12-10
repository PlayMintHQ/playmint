import {searchImportedLibraries,stampLibrarySearch} from './librarySearch.js';
import {requireQualifiedStyle,qualifiedStyleIssues} from './contextArtQuality.js';
import {analyzeUniversalPrompt,canComposePrompt,canPreparePrompt} from './universalPrompt.js';
import {attachGenreQuality} from '../modes/genreQuality.js';
import {composePromptWorld,resolveOpenPrompt} from './modularPromptWorld.js';
import {attachAtlasVariants,readAtlasSceneryIndex,resolveAtlasActorCandidates} from './fullPixelAtlas.js';
import {explicitActorSubjects} from './sourceActorLibrary.js';
import {attachContextualVariants} from './contextualVariants.js';
import {refineExpandedMode} from './modePreviewRefinement.js';
import {planLibraryFirst,partialVisualSlots,preserveLibraryAssets} from './libraryFirstResolver.js';
import {selectExpandedWorld,generateExpandedWorld,EXPANDED_WORLD_EXAMPLES} from './expandedWorlds.js';
import { selectOfflinePremium,generateOfflinePremium,OFFLINE_PREMIUM_EXAMPLES } from './offlinePremiumCreator.js';
import {resolveFamily} from '../visualQuality/families.js';
import {selectCreatorCatalog,generateCatalogCreator,NATIVE_CREATOR_EXAMPLES} from './catalogCreator.js';
import {exactCuratedPrompt,routeOpenPrompt,openCreationRoute,assertOpenCreationResult} from './openPromptPolicy.js';
import {applyNewGameSettings} from '../gameplaySettings.js';
import {hasPremiumCoreImages} from '../visualQuality/coherence.js';
import {isCatalogWorldPreview} from './catalogWorldPreview.js';
import {generationFailureMessage} from './generationErrors.js';
import {previewSessionKey,readPreviewSession,savePreviewSession,clearPreviewSession} from './previewSessionCache.js';
import {verifiedMotionPack} from './fastActorAtlas.js';
const motionCacheOK=(strict,mode,result)=>!strict||verifiedMotionPack(mode,result?.preloadedImages,result?.assetMeta?.slots);
// A named unsupported cast must not pass simply because the background matches.
function castFitsRoute(semantic,family,mode){
 if(!semantic)return true;
 const allowed=family==='retro'?(mode==='platformer'?['samurai','dragon']:mode==='runner'?['samurai']:[]):family==='cinematic'?['robot']:mode==='runner'?['knight','mage','barbarian']:mode==='platformer'?['knight','mage']:['mage'];
 return semantic.namedCast.every(s=>allowed.includes(s));
}
// Source-backed preview packs are not commercially qualified packs. Only a
// known matching prompt can use this explicit test-only route; never restyle
// an unrelated world or call a pixel reconstruction "premium".
// Keep a bounded staging-only set of decoded candidates for subsequent work.
const preparedCandidates=new Map();
const completedPreviewCandidates=new Map();
export const getPreparedCandidates=(config,prompt)=>preparedCandidates.get(JSON.stringify([config.gameType,resolveFamily(config.artFamilyChoice||config.artFamily,prompt),prompt]));
const cleanPrompt=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function matchingSourcePreview(config,prompt){
 const family=resolveFamily(config.artFamilyChoice||config.artFamily,prompt);
 if(!['illustrated','cinematic'].includes(family))return false;
 const p=cleanPrompt(prompt);
 if([...EXPANDED_WORLD_EXAMPLES,...OFFLINE_PREMIUM_EXAMPLES].some(e=>e.family===family&&e.gameType===config.gameType&&cleanPrompt(e.prompt)===p))return true;
 // Bilingual free-text equivalents of the actual available scene/cast. No
 // broad wildcard: additional unsupported requests must remain a miss.
 if(config.gameType==='runner'&&family==='illustrated'&&/^(?:un chevalier dans une foret enneigee qui ramasse des cristaux|a knight in a snowy forest collecting crystals)$/.test(p))return true;
 if(config.gameType==='shooter'&&family==='cinematic'&&/^(?:un robot dans une ville futuriste avec des ennemis|a robot in a futuristic city with enemies)$/.test(p))return true;
 return false;
}
export function hybridRoute(config,prompt,{native=true,aiEnabled=false,offlinePremium=false,universal=false,qualifiedOnly=false,allowSourcePreview=false}={}){
 const semantic=universal?analyzeUniversalPrompt(config,prompt):null;
 const candidatePreview=allowSourcePreview&&!aiEnabled&&matchingSourcePreview(config,prompt);
 if(qualifiedOnly&&!candidatePreview)return {route:aiEnabled?'hybrid':'unavailable',family:resolveFamily(config.artFamilyChoice||config.artFamily,prompt)};
 if(universal&&native&&canComposePrompt(semantic))return {route:'modular',family:semantic.family,semantic};
 const expanded=selectExpandedWorld(config,prompt);
 if(expanded&&!semantic?.recipe&&castFitsRoute(semantic,expanded.family,config.gameType)&&(expanded.family==='retro'?native:offlinePremium))return {route:'expanded',world:expanded.id,family:expanded.family};
 const choice=selectCreatorCatalog(config,prompt);
 if(native&&choice.matched&&!semantic?.recipe&&castFitsRoute(semantic,'retro',config.gameType))return {route:'native',variant:choice.variant};
 const offline=offlinePremium?selectOfflinePremium(config,prompt):null;
 if(offline&&!semantic?.recipe&&castFitsRoute(semantic,offline.family,config.gameType))return {route:'offline-premium',family:offline.family};
 return {route:aiEnabled?'hybrid':'unavailable',family:resolveFamily(config.artFamilyChoice||config.artFamily,prompt)};
}
// The native candidate is allowed only on review surfaces. Every unmatched
// prompt goes to the same guarded cache/library/provider pipeline, unchanged.
async function generateHybridCreatorCore(config,prompt,{native=true,aiEnabled=false,offlinePremium=false,overrides,onProgress,cancelToken,generateExpanded=generateExpandedWorld,generateNative=generateCatalogCreator,generateOffline=generateOfflinePremium,generateHybrid,generatePartial,plan=planLibraryFirst,attachAtlas=attachAtlasVariants,attachVariants=attachContextualVariants,universal=false,compose=composePromptWorld,resolveOpen=resolveOpenPrompt,restoreExact,resolveLibraryOnly,qualifiedOnly=false,allowSourcePreview=false,preparePartial=false,openCreation=false,strictActorMotion=false,readAtlasIndex=readAtlasSceneryIndex,searchReport=null}={}){
 let choice=hybridRoute(config,prompt,{native,aiEnabled,offlinePremium,universal,qualifiedOnly,allowSourcePreview});
 let semantic=universal?analyzeUniversalPrompt(config,prompt):null;
 if(openCreation){
  // Free creation never launches a curated example or an unverified source preview.
  // Exact saved art and compatible individual library slots remain eligible.
  allowSourcePreview=false;
  choice=openCreationRoute({aiEnabled,family:resolveFamily(config.artFamilyChoice||config.artFamily,prompt)});
 }
 if(!openCreation&&semantic&&preparePartial)choice=routeOpenPrompt(choice,{interactive:true,aiEnabled,family:semantic.family,exactExample:exactCuratedPrompt(config,prompt,semantic.family,[...NATIVE_CREATOR_EXAMPLES,...EXPANDED_WORLD_EXAMPLES,...OFFLINE_PREMIUM_EXAMPLES])||(!aiEnabled&&allowSourcePreview&&matchingSourcePreview(config,prompt))});
 // A modular scenery pack has placeholder actors. In paid staging, complete
 // the missing cast rather than returning that unrelated cast as a success.
 if(preparePartial&&!qualifiedOnly&&choice.route==='modular')choice={route:aiEnabled?'hybrid':'unavailable',family:semantic.family};
 if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
 let openBase=null;
 if(!openCreation&&!qualifiedOnly&&universal&&native&&!preparePartial&&['unavailable','hybrid'].includes(choice.route)){
  const open=await resolveOpen(semantic);
  if(open&&canComposePrompt(open)){
   try{openBase=await compose(config,open,{overrides,onProgress,cancelToken});semantic=open;choice={route:'modular',family:open.family,semantic};}
   catch(e){if(e?.cancelled)throw e;onProgress?.('[LIBRARY] Open scenery candidates could not be verified; checking compatible cache.',74);}
  }
 }
 if(['modular','expanded','native','offline-premium'].includes(choice.route)){
  const fn=choice.route==='expanded'?generateExpanded:choice.route==='native'?generateNative:generateOffline;
  let base=choice.route==='modular'?(openBase||await compose(config,semantic,{overrides,onProgress,cancelToken})):await fn(config,prompt,{overrides,onProgress,cancelToken});
  // Lightweight injected test fixtures and legacy callers retain their contract.
  if(!base?.preloadedImages||!base.assetMeta?.slots)return base;
  base=await attachVariants(base,prompt,{onProgress,cancelToken,searchReport});
  base=await attachAtlas(base,prompt,{onProgress,cancelToken});
  if(allowSourcePreview&&!aiEnabled&&choice.route==='expanded'){
   // Prefer the existing vehicle sources; fall back to the explicit local preview if unavailable.
   // Never mix tiny legacy actors with a new higher-resolution cast.
   base=await refineExpandedMode(base);
   if(base.assetMeta?.modeReview)onProgress?.('[LIBRARY] Mode-specific composition ready for gameplay review.',93);
  }
  const coverage=await plan(base,prompt);
  if(qualifiedOnly&&allowSourcePreview){
   if(!matchingSourcePreview(config,prompt)||!isCatalogWorldPreview(base)||base.assetMeta?.styleStudy)throw Error('The matching source preview failed its integrity checks.');
   base={...base,autoSaveExempt:true,assetMeta:{...base.assetMeta,sourcePreviewOnly:true}};
  }
  if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
  const needed=partialVisualSlots(coverage);
  const pendingNonStatic=[...(coverage.visual.pendingAnimatedOrReward||[]),...(base.assetMeta?.universalPrompt?.pending||[])];
  if(semantic)coverage.promptRequirements={world:semantic.world,family:semantic.family,mode:semantic.mode,namedCast:semantic.namedCast,monsters:semantic.monsters};
  if(needed.length){
   // No full-world regeneration when a compatible world already exists.
   if(!aiEnabled||typeof generatePartial!=='function'){
    if(!coverage.visual.missing.length&&!coverage.visual.upgrades.length){
     onProgress?.('[LIBRARY] Contextual fallback art retained; paid detail completion is disabled.',95);
     return {...base,assetMeta:{...base.assetMeta,assetPlan:{...coverage,route:'library-only-fallback',completedSlots:[],pendingSlots:[...new Set([...needed,...pendingNonStatic.map(d=>d.slot)])]}}};
    }
    const e=Error('Library artwork needs targeted completion: '+needed.join(', ')+'. Paid AI is disabled or unavailable.');e.kind='hybrid-unavailable';e.assetPlan=coverage;throw e;
   }
   onProgress?.('[LIBRARY] Preserving compatible slots; completing only '+needed.join(', '),80);
   const patch=await generatePartial({config:base,instruction:prompt,slots:needed,onProgress,cancelToken});
   if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
   base=preserveLibraryAssets(base,patch,needed);
  }
  if(pendingNonStatic.length)onProgress?.('[LIBRARY] Requested animation or reward still needs qualification: '+pendingNonStatic.map(d=>d.slot+': '+d.subject).join(', '),94);
  onProgress?.('[LIBRARY] '+coverage.visual.reused.length+' core slots reused; audio library and legacy fallbacks planned.',95);
  return {...base,assetMeta:{...base.assetMeta,assetPlan:{...coverage,route:needed.length?'hybrid-partial':pendingNonStatic.length?'library-only-fallback':'library-only',completedSlots:needed,pendingSlots:pendingNonStatic.map(d=>d.slot)}}};
 }
 if(universal&&typeof restoreExact==='function'){
  onProgress?.('[CACHE] Checking exact compatible artwork before requesting new art.',74);
  let cached;try{cached=await restoreExact({config:{...config,artFamily:semantic.family,...(qualifiedOnly?{contextualArtQuality:true}: {})},userPrompt:prompt,onProgress,cancelToken,cacheOnlyOverride:true,exactOnly:true});}catch(e){if(e?.cancelled)throw e;}
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  if(motionCacheOK(strictActorMotion,config.gameType,cached)&&cached?.fromCache&&!cached.staticBoot&&cached.config?.gameType===config.gameType&&cached.config?.artFamily===semantic.family&&cached.assetMeta?.visualQuality?.coherence?.complete&&hasPremiumCoreImages(cached.preloadedImages,semantic.family,config.gameType)&&cached.preloadedImages?.loot_chest&&cached.preloadedImages?.loot_chest_open){
   const restored=applyNewGameSettings({...config,...cached.config,sourcePrompt:prompt,dynamicAssetUrls:true,preloadedImages:cached.preloadedImages,assetMeta:cached.assetMeta,loot:{...config.loot,version:1,chests:true}},overrides);
   if(qualifiedOnly)requireQualifiedStyle(restored,semantic.family);
   const coverage=await plan(restored,prompt);return {...restored,assetMeta:{...restored.assetMeta,assetPlan:{...coverage,route:'exact-cache'}}};
  }
 }
 // The interactive creator already obtained a semantic design in its admission.
 // This pass checks compatibility without buying additional artwork.
 // Do not accept partial or unqualified packs, and never substitute a world.
 let libraryMiss=null;
 if(openCreation&&universal&&aiEnabled&&typeof resolveLibraryOnly==='function'){
  onProgress?.('[LIBRARY] Checking complete compatible artwork before requesting new images.',75);
  try{
   const gen=await resolveLibraryOnly({config:{...config,artFamily:choice.family,...(qualifiedOnly?{contextualArtQuality:true}:{})},userPrompt:prompt,onProgress,cancelToken,libraryOnly:true,cacheOnlyOverride:true,libraryProbe:true});
   if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
   const coherence=gen?.assetMeta?.visualQuality?.coherence;
   if(motionCacheOK(strictActorMotion,config.gameType,gen)&&!gen?.staticBoot&&gen?.config?.gameType===config.gameType&&gen.config.artFamily===choice.family&&gen.config.sourcePrompt===prompt&&coherence?.complete&&!coherence.candidateOnly&&hasPremiumCoreImages(gen.preloadedImages,choice.family,config.gameType)&&gen.preloadedImages?.loot_chest&&gen.preloadedImages?.loot_chest_open){
    const result=applyNewGameSettings({...gen.config,dynamicAssetUrls:true,sourcePrompt:prompt,preloadedImages:gen.preloadedImages,assetMeta:gen.assetMeta,loot:{...gen.config.loot,version:1,chests:true}},overrides);
    if(qualifiedOnly)requireQualifiedStyle(result,choice.family);
    const coverage=await plan(result,prompt);
    if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
    const v=coverage.visual;
    if(v?.complete&&v.qualityOk&&!v.missing?.length&&!v.pendingAnimatedOrReward?.length&&!v.details?.some(d=>d.explicit&&d.status!=='library')){
     assertOpenCreationResult(result,{gameType:config.gameType,family:choice.family,prompt});
     await gen.commitLibraryProbe?.();
     if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
     onProgress?.('[LIBRARY] Complete compatible artwork ready. No new AI artwork requested.',95);
     return {...result,assetMeta:{...result.assetMeta,assetPlan:{...coverage,route:'library-cache-slots',pendingSlots:[]}}};
    }
    libraryMiss={missingSlots:v?.missing||[],reusedSlots:v?.reused||[]};
   }
  }catch(error){if(error?.cancelled||cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});libraryMiss={missingSlots:error?.missingSlots||[],reusedSlots:error?.reusedSlots||[]};}
  onProgress?.('[LIBRARY] A complete qualified pack was not available; checking targeted completion.',76);
 }
 let preparedForGeneration=null;
 // Resolve scenery independently of a named cast, after checking exact cache.
 // An open scene is still only a partial candidate until actors are validated.
 if(['unavailable','hybrid'].includes(choice.route)&&universal&&native&&preparePartial&&!qualifiedOnly&&!canPreparePrompt(semantic)){
  const open=await resolveOpen(semantic,{allowNamedCast:true});
  if(open&&canPreparePrompt(open))semantic=open;
 }
 if(['unavailable','hybrid'].includes(choice.route)&&universal&&preparePartial&&!qualifiedOnly&&canPreparePrompt(semantic)){
  // A named cast miss must not discard the independently resolved scenery.
  // This is a staged candidate set, not a completed or playable game.
  let partial;
  try{
   partial=getPreparedCandidates(config,prompt)||await compose(config,semantic,{overrides,onProgress,cancelToken,prepareOnly:true});
   const key=JSON.stringify([config.gameType,semantic.family,prompt]);
   preparedCandidates.set(key,partial);
   while(preparedCandidates.size>3)preparedCandidates.delete(preparedCandidates.keys().next().value);
  }catch(e){if(e?.cancelled)throw e;onProgress?.('[LIBRARY] Partial environment unavailable; checking qualified slots.',76);}
  // A verified, explicitly generic source cast can launch in the guarded
  // review route without sending a paid request or saving unapproved assets.
  if(allowSourcePreview&&partial?.previewGame&&isCatalogWorldPreview(partial.previewGame)){
   onProgress?.('[LIBRARY] Original pixel animation preview ready. No Gemini calls.',95);
   return partial.previewGame;
  }
  if(partial?.ready?.length&&aiEnabled){
   const key=JSON.stringify([config.gameType,semantic.family,prompt]);
   const cached=completedPreviewCandidates.get(key);
   if(cached){const coverage=await plan(cached,prompt);return {...applyNewGameSettings({...cached,...overrides},overrides),assetMeta:{...cached.assetMeta,assetPlan:{...coverage,route:'preview-session-cache',pendingSlots:[]}}};}
   preparedForGeneration=partial;
   onProgress?.('[LIBRARY] Prepared source images retained; only unresolved slots enter guarded generation.',79);
  }
  if(partial?.ready?.length&&!aiEnabled){
   let staticActors=[];
   try{
    const m=await readAtlasIndex();
    const subjects=[...new Set([...semantic.namedCast,...Object.values(explicitActorSubjects(prompt,config.gameType))])];
    staticActors=await Promise.all(subjects.map(async subject=>{try{return await resolveAtlasActorCandidates(subject,{cancelToken,limit:3});}catch(e){if(e?.cancelled)throw e;return {subject,count:m.index?.[subject]?.count??null,items:[]};}}));
   }catch{/* Index unavailable: do not invent candidate counts. */}
   if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
   const report={environment:partial.environment,environmentInferred:!!partial.environmentInferred,action:partial.action,ready:partial.ready,missing:partial.missing,staticActors,commerciallyApproved:false};
   // Query the qualified per-slot resolver too. If it finds a full pack,
   // prefer that pack; otherwise retain the decoded source candidates.
   if(typeof resolveLibraryOnly==='function'){
    try{
     const gen=await resolveLibraryOnly({config:{...config,artFamily:semantic.family},userPrompt:prompt,onProgress,cancelToken,libraryOnly:true,cacheOnlyOverride:true,preparedCandidates:partial});
     if(gen?.config?.gameType===config.gameType&&gen?.config?.artFamily===semantic.family&&gen?.assetMeta?.visualQuality?.coherence?.complete&&hasPremiumCoreImages(gen.preloadedImages,semantic.family,config.gameType)&&gen.preloadedImages?.loot_chest&&gen.preloadedImages?.loot_chest_open){
      const result=applyNewGameSettings({...gen.config,dynamicAssetUrls:true,sourcePrompt:prompt,preloadedImages:gen.preloadedImages,assetMeta:gen.assetMeta,loot:{...gen.config.loot,version:1,chests:true}},overrides);
      const coverage=await plan(result,prompt);
      return {...result,assetMeta:{...result.assetMeta,assetPlan:{...coverage,route:'library-cache-slots'}}};
     }
    }catch(e){if(e?.cancelled)throw e;report.qualifiedReusedSlots=e.reusedSlots||[];report.ready=[...new Set([...report.ready,...report.qualifiedReusedSlots])];report.missing=(e.missingSlots||report.missing).filter(s=>!report.qualifiedReusedSlots.includes(s));}
   }
   const e=Object.assign(Error('Library preparation: '+report.ready.length+' source slots ready for review; '+report.missing.length+' still need compatible artwork ('+report.missing.map(s=>s.replaceAll('_',' ')).join(', ')+'). No Gemini calls. The requested character will not be replaced silently.'),{kind:'library-partial',partialReport:report,missingSlots:report.missing,reusedSlots:report.ready});
   throw e;
  }
 }
 if(choice.route==='unavailable'&&universal&&typeof resolveLibraryOnly==='function'){
  onProgress?.('[LIBRARY] Resolving individual qualified library and cached slots, without Gemini.',76);
  const gen=await resolveLibraryOnly({config:{...config,artFamily:semantic.family,...(qualifiedOnly?{contextualArtQuality:true}:{})},userPrompt:prompt,onProgress,cancelToken,libraryOnly:true,cacheOnlyOverride:true});
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  if(gen?.config?.gameType!==config.gameType||gen?.config?.artFamily!==semantic.family||!gen?.assetMeta?.visualQuality?.coherence?.complete||!hasPremiumCoreImages(gen.preloadedImages,semantic.family,config.gameType)||!gen.preloadedImages?.loot_chest||!gen.preloadedImages?.loot_chest_open)throw Error('No complete compatible individual artwork set. Gemini is disabled; original prompt and mode kept.');
  const result=applyNewGameSettings({...gen.config,dynamicAssetUrls:true,sourcePrompt:prompt,preloadedImages:gen.preloadedImages,assetMeta:gen.assetMeta,loot:{...gen.config.loot,version:1,chests:true}},overrides);
  if(qualifiedOnly)requireQualifiedStyle(result,semantic.family);
  const coverage=await plan(result,prompt);
  return {...result,assetMeta:{...result.assetMeta,assetPlan:{...coverage,route:'library-cache-slots'}}};
 }
 if(choice.route==='unavailable'&&universal){const e=Error('No complete compatible library artwork was found for this prompt and selected style. Gemini is currently disabled. Your prompt and mode are unchanged.');e.kind='hybrid-unavailable';e.promptRequirements=semantic;throw e;}
 if(choice.route==='unavailable'){const e=Error('This prompt needs artwork that is not available in the offline library. Library-only mode is active: no Gemini calls. Your prompt and selected mode have been kept.');e.kind='hybrid-unavailable';throw e;}
 if(typeof generateHybrid!=='function')throw Error('Hybrid generator is unavailable.');
 onProgress?.('[LIBRARY] No complete native match. Checking compatible cached and catalog artwork before requesting missing art.',75);
 let gen;
 try{gen=await generateHybrid({config:{...config,artFamily:choice.family,...(qualifiedOnly||preparedForGeneration?{contextualArtQuality:true}: {}),...(preparedForGeneration?{themeKey:preparedForGeneration.themeKey,secondaryThemeKey:preparedForGeneration.themeKey}: {})},userPrompt:prompt,onProgress,cancelToken,...(preparedForGeneration?{preparedCandidates:preparedForGeneration}: {})});}
 catch(error){if(libraryMiss&&!error?.cancelled)error.libraryMiss=libraryMiss;throw error;}
 if(gen?.staticBoot&&openCreation&&gen.failureKind){
  const error=Object.assign(Error(generationFailureMessage(gen.failureKind)),{kind:gen.failureKind,libraryMiss});
  throw error;
 }
 if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
 const coherence=gen?.assetMeta?.visualQuality?.coherence;
 if(gen?.staticBoot||gen?.config?.gameType!==config.gameType||gen?.config?.artFamily!==choice.family||!coherence?.complete||!hasPremiumCoreImages(gen.preloadedImages,choice.family,config.gameType)||!gen.preloadedImages.loot_chest||!gen.preloadedImages.loot_chest_open)throw Error('The requested world is incomplete. No unrelated or lower-quality world will be substituted.');
 const unifiedReview=!!(openCreation&&config.unifiedSourcePreview===true&&gen?.assetMeta?.unifiedLibrary?.reviewOnly===true&&coherence.candidateOnly);
 const result=applyNewGameSettings({...gen.config,...(unifiedReview?{autoSaveExempt:true}:{}),dynamicAssetUrls:true,sourcePrompt:prompt,preloadedImages:gen.preloadedImages,assetMeta:gen.assetMeta,loot:{...gen.config.loot,version:1,chests:true}},overrides);
 if(qualifiedOnly&&!unifiedReview)requireQualifiedStyle(result,choice.family);
 if(qualifiedOnly&&unifiedReview){
  // The only relaxed gate is the acknowledged source artwork in this isolated
  // review. All newly generated slots and the contextual brief stay qualified.
  const sourceSlots=new Set((gen.assetMeta.unifiedLibrary.selected||[]).map(r=>r.slot).filter(s=>gen.assetMeta.slots?.[s]?.previewSourceOnly===true));
  const issues=qualifiedStyleIssues(result,choice.family).filter(i=>i!=='pack-contract'&&!sourceSlots.has(i));
  if(!sourceSlots.size||issues.length)throw Object.assign(Error('Staging art review failed: '+issues.join(', ')),{kind:'style-unavailable',missingSlots:issues});
 }
 if(coherence.candidateOnly){
  if(!unifiedReview&&(!preparedForGeneration||qualifiedOnly))throw Error('Unapproved source candidate cannot enter qualified artwork.');
  const key=JSON.stringify([config.gameType,choice.family,prompt]);
  completedPreviewCandidates.set(key,result);while(completedPreviewCandidates.size>3)completedPreviewCandidates.delete(completedPreviewCandidates.keys().next().value);
 }
 const coverage=await plan(result,prompt);
 return {...result,assetMeta:{...result.assetMeta,assetPlan:{...coverage,route:unifiedReview?'guarded-unified-source-review':coherence.candidateOnly?'guarded-prepared-preview':'guarded-cache-or-hybrid',...(semantic?{promptRequirements:{world:semantic.world,mode:semantic.mode,family:semantic.family,namedCast:semantic.namedCast}}:{})}}};
}

export async function generateHybridCreator(config,prompt,options={}){
 let search=null;
 try{
  const family=resolveFamily(config.artFamilyChoice||config.artFamily,prompt);
  let forceFresh=false;try{forceFresh=['PM_FORCE_FRESH','PM_DEMO_MODE','PM_QUALITY_MODE'].some(k=>localStorage.getItem(k)==='1');}catch{}
  const usePreviewCache=!!(options.openCreation&&config.unifiedSourcePreview===true&&options.previewScope&&!forceFresh);
  const key=usePreviewCache?previewSessionKey(config,prompt,family,options.overrides):null;
  if(options.openCreation&&!options.previewScope)clearPreviewSession();
  let result=key?readPreviewSession(options.previewScope,key):null;
  if(result&&!motionCacheOK(options.strictActorMotion,config.gameType,result))result=null;
  if(result){if(options.cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});search=result.assetMeta?.librarySearch?.search||null;options.onProgress?.('[CACHE] Exact staging review game reused. No new artwork requested.',95);}
  else {
   search=await searchImportedLibraries(config,prompt,{onProgress:options.onProgress,cancelToken:options.cancelToken,...options.searchOptions});
   result=await generateHybridCreatorCore(config,prompt,{...options,searchReport:search});
  }
  if(!motionCacheOK(options.strictActorMotion,config.gameType,result))throw Object.assign(Error('Required character motion or orientation is not verified. No substitute game was launched.'),{kind:'animation-quality'});
  if(options.openCreation)assertOpenCreationResult(result,{gameType:config.gameType,family,prompt});
  const final=stampLibrarySearch(attachGenreQuality(result),search);
  if(key&&!options.cancelToken?.cancelled&&final.assetMeta?.run?.tier!=='preview-session-cache')savePreviewSession(options.previewScope,key,final);
  return final;
 }catch(error){if(search&&!error?.cancelled)error.librarySearch=search;throw error;}
}
