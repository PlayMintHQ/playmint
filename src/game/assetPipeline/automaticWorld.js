import {NATIVE_CREATOR_EXAMPLES,generateCatalogCreator} from './catalogCreator.js';
import {OFFLINE_PREMIUM_EXAMPLES,generateOfflinePremium} from './offlinePremiumCreator.js';
import {EXPANDED_WORLD_EXAMPLES,generateExpandedWorld} from './expandedWorlds.js';
import {resolveFamily} from '../visualQuality/families.js';
import {requirePlayableMode} from '../modes/catalog.js';

// Empty input delegates the creative choice to PlayMint. Explicit input never
// enters this path, and the mode and selected visual family remain authoritative.
const worlds=Object.freeze([...NATIVE_CREATOR_EXAMPLES.map(e=>({...e,family:'retro'})),...OFFLINE_PREMIUM_EXAMPLES,...EXPANDED_WORLD_EXAMPLES]);
export function automaticWorldOptions(mode,style){
 const selected=requirePlayableMode(mode),family=resolveFamily(style);
 return worlds.filter(w=>w.gameType===selected.gameType&&w.family===family);
}
const id=w=>w.world||'base-'+w.family;
export function automaticWorldOrder(mode,style,{recent=null,random=Math.random}={}){
 const pool=automaticWorldOptions(mode,style);
 if(!pool.length)throw Error('No automatic world for this mode and art style.');
 const fresh=pool.filter(w=>id(w)!==recent);
 const choices=fresh.length?fresh:pool;
 const first=choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))];
 return [first,...pool.filter(w=>w!==first)];
}
const storageKey=(mode,style)=>'PM_AUTO_WORLD:'+requirePlayableMode(mode).gameType+':'+resolveFamily(style);
const check=token=>{if(token?.cancelled)throw Object.assign(Error('Creation cancelled'),{cancelled:true});};
export async function generateAutomaticWorld({mode,style,buildConfig,overrides,onProgress,cancelToken,random=Math.random,loadNative=generateCatalogCreator,loadPainted=generateOfflinePremium,loadExpanded=generateExpandedWorld}){
 const selected=requirePlayableMode(mode),family=resolveFamily(style);
 const key=storageKey(mode,style);
 let recent=null;try{recent=globalThis.localStorage?.getItem(key);}catch{}
 const candidates=automaticWorldOrder(mode,family,{recent,random});
 let lastError;
 for(const entry of candidates){
  check(cancelToken);
  try{
   onProgress?.('[LIBRARY] Selecting '+entry.label+' automatically.',20);
   const config=await buildConfig(entry.prompt,selected.key);
   check(cancelToken);
   const load=entry.world?loadExpanded:family==='retro'?loadNative:loadPainted;
   const result=await load({...config,gameType:selected.gameType,artFamilyChoice:family},entry.prompt,{overrides,onProgress,cancelToken});
   check(cancelToken);
   if(result.gameType!==selected.gameType||result.artFamily!==family||!result.preloadedImages?.player||!result.preloadedImages?.background_far)throw Error('Incomplete automatic world.');
   try{globalThis.localStorage?.setItem(key,id(entry));}catch{}
   // New gameplay layout even when a cached or packaged artwork set is reused.
   return {...result,sourcePrompt:entry.prompt,quickStartWorld:id(entry),layoutSeed:Math.floor(random()*0x100000000).toString(36)+'-'+Date.now().toString(36),autoSaveExempt:true,assetMeta:{...result.assetMeta,automaticCreation:{source:'library',world:id(entry),family,mode:selected.gameType}}};
  }catch(error){if(error?.cancelled||cancelToken?.cancelled)throw error;lastError=error;}
 }
 throw lastError||Error('Automatic world could not be loaded.');
}
