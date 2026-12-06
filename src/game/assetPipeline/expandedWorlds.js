import {resolveFamily} from '../visualQuality/families.js';
import {makeArtDirection} from '../visualQuality/direction.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {loadCatalogWorld,NATIVE_WORLD_KEY,OFFLINE_WORLD_KEYS} from './catalogWorldPreview.js';
import {attachSourceDetails,sourcePreviewArenaRules} from './sourceDetailLibrary.js';
import {applyNewGameSettings} from '../gameplaySettings.js';
import {planUniversalWorld} from './universalWorldContract.js';

const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const worlds=[
 {id:'retro-winter',family:'retro',theme:'ice',name:'Frozen Mistwood',match:/\b(snowy forest|snow forest|winter forest|frozen forest|foret enneigee|foret de glace|foret hivernale)\b/,tag:'winter',actor:'samurai or forest adventurer'},
 {id:'illustrated-winter',family:'illustrated',theme:'ice',name:'Frostwood',match:/\b(snowy forest|snow forest|winter forest|frozen forest|foret enneigee|foret de glace|foret hivernale)\b/,tag:'winter',actor:'knight or forest adventurer'},
 {id:'illustrated-dungeon',family:'illustrated',theme:'lava',name:'Ember Dungeon',match:/\b(dungeon|donjon|volcanic ruins|ruines volcaniques)\b/,tag:'volcanic',actor:'knight or adventurer'},
 {id:'cinematic-cybercity',family:'cinematic',theme:'city',name:'Neon District',match:/\b(cyberpunk|neon city|ville futuriste|ville cyberpunk)\b/,tag:'cyberpunk',actor:'robot'}
];
const modeNames={platformer:'Action Quest',runner:'Runner',shooter:'Shooter Arena'};
const modeIds={platformer:'action_quest',runner:'standard',shooter:'shooter_arena'};
const hero=(w,m)=>w.family==='cinematic'?'A robot':m==='shooter'?'An adventurer':w.family==='retro'?'A samurai':'A knight';
const setting={ice:'a snowy forest',lava:'a dungeon with lava pools',city:'a cyberpunk neon city'};
export const EXPANDED_WORLD_EXAMPLES=Object.freeze(worlds.flatMap(w=>Object.keys(modeNames).map(gameType=>({world:w.id,family:w.family,mode:modeIds[gameType],gameType,label:modeNames[gameType]+' · '+w.name,prompt:hero(w,gameType)+' explores '+setting[w.theme]+(gameType==='runner'?', jumps and collects treasure.':gameType==='shooter'?', battles enemies and a guardian.':', fights enemies and a boss.')}))));
export function selectExpandedWorld(config,prompt){
 const p=norm(prompt),family=resolveFamily(config?.artFamilyChoice||config?.artFamily,prompt);
 if(!Object.hasOwn(modeNames,config?.gameType))return null;
 const matches=worlds.filter(w=>w.family===family&&w.match.test(p));if(matches.length!==1)return null;
 const w=matches[0];
 // Keep the accepted animated cast explicit. Never claim a new creature or
 // mixed world was generated just because the scene backdrop can be changed.
 if(/\b(egypt|egypte|afric\w*|afrique|japon|japan|tokyo|desert|sahara|underwater|subaquatique|pirat\w*|zombie\w*|vampire\w*|astronaut\w*|astronaute\w*|alien\w*|car|voiture\w*|football|dinosaur\w*)\b/.test(p))return null;
 if(w.family==='cinematic'&&!/\b(robot\w*|androi\w*)\b/.test(p))return null;
 if(w.family!=='cinematic'&&/\b(robot\w*|cyberpunk|neon city|space|espace|futurist\w*)\b/.test(p))return null;
 if(w.family==='retro'&&config.gameType==='shooter'&&/\b(samurai\w*|samourai\w*|dragon\w*)\b/.test(p))return null;
 if(w.family==='retro'&&config.gameType!=='shooter'&&/\b(knight\w*|chevalier\w*|wizard\w*|sorcier\w*)\b/.test(p))return null;
 if(w.family==='illustrated'&&/\b(samurai\w*|samourai\w*|dragon\w*)\b/.test(p))return null;
 return w;
}
const slotMapSide={background_far:'side_background',floor:'floor',platform:'platform',obstacle:'obstacle'};
const slotMapArena={background_far:'arena_background',floor:'arena_floor',rim:'rim',surround:'surround'};
export function expandedSlotMap(bundle,mode){return mode==='shooter'?{...slotMapArena,...(bundle.records.cover?{cover:'cover'}:{})}:slotMapSide;}
export function validateExpandedBundle(bundle,world){
 if(bundle?.version!==1||bundle.id!==world.id||bundle.family!==world.family||bundle.theme!==world.theme||bundle.status!=='source-composite-preview'||bundle.license!=='CC0-1.0')throw Error('Wrong expanded source pack');
 for(const [key,r] of Object.entries(bundle.records||{})){
  if(!Number.isInteger(r.width)||!Number.isInteger(r.height)||r.width<1||r.height<1||r.width>1024||r.height>512||!['side','topdown'].includes(r.view)||!Array.isArray(r.sources)||!r.sources.length||r.sources.some(s=>!s.archive||!s.member||! /^[a-f0-9]{64}$/.test(s.sha256))||! /^[a-f0-9]{64}$/.test(r.sha256)||typeof r.png!=='string')throw Error('Invalid source asset '+key);
 }
 for(const key of [...Object.values(slotMapSide),...Object.values(slotMapArena)])if(!bundle.records[key])throw Error('Missing expanded source '+key);
 return bundle;
}
async function loadBundle(world){const r=await fetch('/assets/expanded-worlds/'+world.id+'.json');if(!r.ok)throw Error('Expanded world source unavailable');return validateExpandedBundle(await r.json(),world);}
async function decode(r){
 const bytes=Uint8Array.from(atob(r.png),c=>c.charCodeAt(0));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==r.sha256)throw Error('Expanded world checksum mismatch');
 const im=new Image();im.src='data:image/png;base64,'+r.png;await im.decode();
 if(im.naturalWidth!==r.width||im.naturalHeight!==r.height)throw Error('Expanded world size mismatch');return im;
}
export async function generateExpandedWorld(config,prompt,{overrides,onProgress,cancelToken,load=loadCatalogWorld,loadEnvironment=loadBundle,decoder=decode,detail=attachSourceDetails}={}){
 const w=selectExpandedWorld(config,prompt);if(!w)throw Error('No matching expanded source world');
 const key=w.family==='retro'?NATIVE_WORLD_KEY:OFFLINE_WORLD_KEYS[w.family];
 onProgress?.('[LIBRARY] Loading '+w.name+' and compatible animated actors.',75);
 const [baseArt,raw]=await Promise.all([load(config.gameType,key),loadEnvironment(w)]);
 const bundle=validateExpandedBundle(raw,w);
 const view=config.gameType==='shooter'?'topdown':'side';
 const images={...baseArt.preloadedImages},slots={...baseArt.assetMeta.slots};
 const replacements=expandedSlotMap(bundle,config.gameType);
 await Promise.all(Object.entries(replacements).map(async([slot,k])=>{
  const r=bundle.records[k];if(r.view!==view)throw Error('Wrong camera '+k);
  const im=await decoder(r);if((im.naturalWidth||im.width)!==r.width||(im.naturalHeight||im.height)!==r.height)throw Error('Wrong expanded image size '+k);
  images[slot]=im;slots[slot]={provider:'catalog',role:slot,width:r.width,height:r.height,sourceSha256:r.sha256,sources:r.sources,medium:'library-composite-2d'};
 }));
 if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
 const worldPlan=planUniversalWorld({mode:config.gameType,family:w.family,prompt,matchingSlots:images});
 if(!worldPlan.complete)throw Error('Incomplete expanded world: '+worldPlan.missing.join(', '));
 const base={...config,preloadedImages:images,themeKey:w.theme,secondaryThemeKey:w.theme,artFamily:w.family,artFamilyChoice:w.family,dynamicAssetUrls:true,catalogWorldPreview:key,sourcePrompt:prompt,gameName:w.name,layoutSeed:w.id+'|'+config.gameType+'|'+norm(prompt),autoSaveExempt:true,loot:{...config.loot,version:1,chests:true},...(view==='topdown'?sourcePreviewArenaRules(prompt):{})};
 const boss=w.family==='cinematic'?{label:'combat robot',name:'District Commander'}:w.family==='retro'?(view==='topdown'?{label:'treant',name:'Frozen Treant'}:{label:'dragon',name:'Frost Dragon'}):{label:'sorcerer',name:w.theme==='ice'?'Frost Sorcerer':'Ember Sorcerer'};
 base.assetMeta={...baseArt.assetMeta,slots,tags:[w.tag],...(config.gameType!=='runner'?{bossDesign:boss}:{}),visualQuality:{version:1,direction:makeArtDirection(base,{})},cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]},catalogCreator:{coverage:'expanded-source-composite',notApproved:true,worldPlan},expandedWorld:{id:w.id,theme:w.theme,actorReuse:true,slots:Object.keys(replacements)}};
 const final=await detail(applyNewGameSettings(base,{difficulty:5,levelCount:3,...overrides}));
 if(view==='side'&&bundle.records.exit){
  const r=bundle.records.exit;const im=await decoder(r);const ctx=contextualWorld(final,final.assetMeta.visualQuality.direction);
  for(const kind of ['exit','finish','boss']){
   const slot='exit_'+kind;final.preloadedImages[slot]=im;final.assetMeta.slots[slot]={provider:'catalog',kind,family:w.family,world:ctx.world,view:'side',tileable:false,width:r.width,height:r.height,sourceSha256:r.sha256,sources:r.sources};
  }
 }
 if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
 onProgress?.('[LIBRARY] '+w.name+' source environment ready, no paid calls.',95);return final;
}
