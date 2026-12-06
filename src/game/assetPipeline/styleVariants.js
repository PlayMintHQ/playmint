import {redrawSourceStyle,styleRedrawEligible} from './sourceStyleRedraw.js';
import {families} from '../visualQuality/families.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {universalWorldSlots} from './universalWorldContract.js';
import {isCatalogWorldPreview} from './catalogWorldPreview.js';
import {hasPremiumCoreImages} from '../visualQuality/coherence.js';

const norm=s=>typeof s==='string'?s.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
const identity=(config,slot)=>{
 const m=config.assetMeta?.slots?.[slot];
 return norm(m?.variantSubject||m?.verifiedIdentity||m?.frames?.subject||config.assetMeta?.design?.subjects?.[slot]);
};
const isActor=s=>['player','enemy','enemy_chaser','enemy_ranged','boss'].includes(s);
const error=msg=>Object.assign(Error(msg),{kind:'style-unavailable'});
export function validateStyleVariant(base,candidate,family){
 if(!candidate||candidate.gameType!==base.gameType||candidate.artFamily!==family||norm(candidate.sourcePrompt)!==norm(base.sourcePrompt))throw error('The requested style did not preserve the game mode and original prompt.');
 if(candidate.themeKey!==base.themeKey||contextualWorld(candidate,candidate.assetMeta?.visualQuality?.direction).world!==contextualWorld(base,base.assetMeta?.visualQuality?.direction).world)throw error('No matching artwork for this world in the requested style.');
 const required=universalWorldSlots(base.gameType,family);
 if(!required.length||required.some(s=>!candidate.preloadedImages?.[s]||!candidate.assetMeta?.slots?.[s]||candidate.assetMeta.slots[s].dropped))throw error('The requested style has missing artwork.');
 if(candidate.catalogWorldPreview?!isCatalogWorldPreview(candidate):(!candidate.assetMeta?.visualQuality?.coherence?.complete||!hasPremiumCoreImages(candidate.preloadedImages,family,base.gameType)))throw error('The requested style has no qualified complete artwork.');
 const pending=candidate.assetMeta?.assetPlan?.pendingSlots||[];
 if(pending.length&&!candidate.assetMeta?.styleStudy)throw error('The requested style has unresolved elements: '+pending.join(', ')+'.');
 for(const s of required.filter(isActor)){
  const a=base.assetMeta?.slots?.[s],b=candidate.assetMeta?.slots?.[s];
  const sameBytes=!!a?.sourceSha256&&a.sourceSha256===b?.sourceSha256;
  const sameIdentity=!!identity(base,s)&&identity(base,s)===identity(candidate,s);
  const derived=candidate.assetMeta?.styleStudy?.status==='experimental-not-premium-approved'&&b?.styleDerivation?.sourceFamily==='retro'&&!!a?.sourceSha256&&a.sourceSha256===b.styleDerivation.sourceSha256&&JSON.stringify(a.frames?.clips)===JSON.stringify(b.frames?.clips);
  if(!sameBytes&&!sameIdentity&&!derived)throw error('The '+s+' has no verified equivalent in '+families[family]+'. The existing game has been kept.');
 }
 return candidate;
}
export function mergeStyleVariant(base,variant,family){
 // Only artwork-related fields change. Retain layout seed, progression,
 // physics, difficulty, title, source prompt, and the session identity.
 return {...base,artFamily:family,artFamilyChoice:family,preloadedImages:variant.preloadedImages,
  assetMeta:{...variant.assetMeta,...(base.assetMeta?.bossDesign?{bossDesign:base.assetMeta.bossDesign}:{})},catalogWorldPreview:variant.catalogWorldPreview,
  dynamicAssetUrls:variant.dynamicAssetUrls,worldComposition:variant.worldComposition,
  gameId:variant.gameId||undefined,autoSaveExempt:true,staticNotice:undefined};
}
export function makeStyleSession(config){
 return {runId:config.saveRunId,prompt:config.sourcePrompt,mode:config.gameType,variants:new Map([[config.artFamily,config]])};
}
export function sameStyleSession(session,config){
 return !!session&&session.runId===config.saveRunId&&session.prompt===config.sourcePrompt&&session.mode===config.gameType&&session.variants.get(config.artFamily)?.preloadedImages===config.preloadedImages;
}
export async function resolveStyleVariant(base,family,{session,generate,cancelToken,onProgress,allowStudy=false,redraw=redrawSourceStyle}={}){
 if(!Object.hasOwn(families,family))throw error('Unknown art style.');
 if(!base.sourcePrompt||!base.preloadedImages||!base.assetMeta?.slots)throw error('Generate a game first.');
 if(base.artFamily===family)return base;
 const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};check();
 const cached=session?.variants.get(family);
 if(cached){onProgress?.('[STYLE] Reusing the previously loaded artwork.',100);return mergeStyleVariant(base,cached,family);}
 // Never send the current world's pixels to an unrelated generation path.
 // The existing Library First router gets the exact original prompt and mode.
 const input={...base,artFamily:family,artFamilyChoice:family,preloadedImages:undefined,assetMeta:undefined,catalogWorldPreview:undefined,gameId:undefined};
 let variant;
 const original=session?.variants.get('retro')||base;
 try{variant=await generate(input,base.sourcePrompt);check();validateStyleVariant(base,variant,family);}
 catch(e){
  check();
  if(e?.cancelled||!allowStudy||!styleRedrawEligible(original,family))throw e;
  onProgress?.('[STYLE] No exact alternate pack. Reconstructing the existing source art locally; experimental style study.',8);
  variant=await redraw(original,family,{cancelToken,onProgress});check();
  validateStyleVariant(original,variant,family);
 }
 const result=mergeStyleVariant(base,variant,family);
 session?.variants.set(family,result);
 return result;
}
