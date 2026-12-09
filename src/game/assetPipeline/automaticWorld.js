import {NATIVE_CREATOR_EXAMPLES,generateCatalogCreator} from './catalogCreator.js';
import {OFFLINE_PREMIUM_EXAMPLES,generateOfflinePremium} from './offlinePremiumCreator.js';
import {EXPANDED_WORLD_EXAMPLES,generateExpandedWorld} from './expandedWorlds.js';
import {resolveFamily} from '../visualQuality/families.js';
import {requirePlayableMode} from '../modes/catalog.js';
import {QUICK_START_WORLDS,viewForMode} from '../quickStart.js';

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
   return {...result,sourcePrompt:entry.prompt,quickStartWorld:id(entry),layoutSeed:Math.floor(random()*0x100000000).toString(36)+'-'+Date.now().toString(36),autoSaveExempt:true,assetMeta:{...result.assetMeta,automaticCreation:{source:'library',world:id(entry),family,mode:selected.gameType,reviewOnly:true}}};
  }catch(error){if(error?.cancelled||cancelToken?.cancelled)throw error;lastError=error;}
 }
 throw lastError||Error('Automatic world could not be loaded.');
}


// The original Quick Start pool supplies ideas, not mandatory artwork.
// Route the chosen description into the same free-prompt hybrid engine:
// reuse exact/compatible art if present, purchase missing art if allowed.
// Curated, original game concepts for NEW automatic creations. The user
// delegates character selection only when the field is empty. Do not edit
// explicit user prompts, or retry a refused generation using these concepts.
const originalWorlds=[
 ['garden-courier','a sunny botanical garden with stone bridges','a teal adult explorer in a yellow jacket','small clockwork beetles','a large brass garden automaton','gold leaf tokens'],
 ['orbital-maintenance','a bright orbital research station','a blue maintenance robot with a round helmet','orange inspection drones','a large violet maintenance automaton','energy cells'],
 ['sandstone-observatory','an ancient sandstone observatory in a golden desert','an adult cartographer in a blue travel outfit','animated stone sentinels','a large turquoise stone guardian','star-shaped gems'],
 ['cloud-workshop','a floating workshop among white clouds','an adult inventor in a red flight suit','small copper wind-up robots','a large clockwork airship guardian','brass gear tokens'],
 ['crystal-library','a luminous crystal library with blue arches','a silver service robot with a green visor','violet clockwork spheres','a large amber crystal automaton','glowing crystal tokens'],
 ['forest-clockworks','a green forest with watermills and wooden bridges','an adult engineer in a purple jacket','small wooden clockwork creatures','a large wooden guardian automaton','silver cog tokens']
];
export function automaticPromptOptions(mode){
 const selected=requirePlayableMode(mode);
 if(selected.gameType==='runner')return (QUICK_START_WORLDS[viewForMode(selected.key)]||[]).filter(w=>typeof w.prompt==='string'&&w.prompt.trim());
 return originalWorlds.map(([id,world,hero,enemies,boss,pickups])=>({
  id:'original-'+selected.gameType+'-'+id,label:id,
  prompt:'An original fictional arcade game set in '+world+'. Player: '+hero+'. Opponents: '+enemies+'. Final guardian: '+boss+'. Collect '+pickups+'. '+(selected.gameType==='shooter'?'Use stylized energy projectiles in an overhead arena.':'Explore platforms and use stylized arcade actions.')+' Colorful family-friendly game artwork; no graphic injury or real-world people.'
 }));
}
export function chooseAutomaticPrompt(mode,style,{recent=[],random=Math.random}={}){
 const pool=automaticPromptOptions(mode);
 if(!pool.length)throw Error('No automatic prompt for this mode.');
 const available=pool.filter(w=>!recent.includes(w.id));
 const choices=available.length?available:pool.filter(w=>w.id!==recent[0]);
 const final=choices.length?choices:pool;
 return final[Math.min(final.length-1,Math.max(0,Math.floor(random()*final.length)))];
}
export function pickAutomaticPrompt(mode,style,{random=Math.random}={}){
 const key='PM_AUTO_PROMPT:'+requirePlayableMode(mode).gameType+':'+resolveFamily(style);
 let recent=[];try{const saved=JSON.parse(globalThis.localStorage?.getItem(key)||'[]');if(Array.isArray(saved))recent=saved;}catch{}
 const chosen=chooseAutomaticPrompt(mode,style,{recent,random});
 try{globalThis.localStorage?.setItem(key,JSON.stringify([chosen.id,...recent.filter(id=>id!==chosen.id)].slice(0,5)));}catch{}
 return chosen;
}
export function resolveCreationInput(input,{mode,style,useNativeCatalog,aiEnabled,cacheOnly=false,preferLibrary=false,pick=pickAutomaticPrompt}={}){
 const text=String(input??'').trim();
 if(text)return {text,automatic:null,route:'prompt'};
 if(!useNativeCatalog)return {text:'',automatic:null,route:'legacy'};
 if(preferLibrary||!aiEnabled||cacheOnly)return {text:'',automatic:null,route:'library'};
 const world=pick(mode,style);
 return {text:world.prompt,automatic:world.id,route:'prompt'};
}
