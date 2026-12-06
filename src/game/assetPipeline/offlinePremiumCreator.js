import { attachSourceDetails, sourcePreviewArenaRules } from './sourceDetailLibrary.js';
import {resolveFamily} from '../visualQuality/families.js';
import {makeArtDirection} from '../visualQuality/direction.js';
import {OFFLINE_WORLD_KEYS,loadCatalogWorld} from './catalogWorldPreview.js';
import {planUniversalWorld} from './universalWorldContract.js';
import {applyNewGameSettings} from '../gameplaySettings.js';
const modes=[['Action Quest','action_quest','platformer'],['Runner','standard','runner'],['Shooter Arena','shooter_arena','shooter']];
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const worlds=Object.freeze({
 illustrated:{name:'Emerald Ruins',theme:'forest',prompts:{platformer:'A knight crosses ancient forest ruins and fights armored enemies and a sorcerer boss.',runner:'A knight runs through ancient forest ruins, jumping over obstacles and collecting treasure.',shooter:'A forest adventurer battles enemies in ancient forest ruins with magic projectiles and a sorcerer boss.'},boss:{label:'sorcerer',name:'The Ruins Sorcerer'}},
 cinematic:{name:'Orbital Outpost',theme:'space',prompts:{platformer:'A metallic robot explores a space outpost, fighting enemy robots and a robot boss.',runner:'A metallic robot runs across a space outpost, jumping over energy crates and collecting crystals.',shooter:'A metallic robot battles enemy robots in a space outpost with energy projectiles and a robot boss.'},boss:{label:'combat robot',name:'Outpost Commander'}}
});
export const OFFLINE_PREMIUM_EXAMPLES=Object.freeze(Object.entries(worlds).flatMap(([family,w])=>modes.map(([label,mode,gameType])=>({family,label:label+' · '+w.name,mode,gameType,prompt:w.prompts[gameType]}))));
export function selectOfflinePremium(config,prompt){
 const family=resolveFamily(config?.artFamilyChoice||config?.artFamily,prompt);
 const w=worlds[family];if(!w||!modes.some(m=>m[2]===config?.gameType))return null;
 const text=normalize(prompt);
 // Only compatible source-world prompts. Unrelated or explicit unsupported settings are not silently replaced.
 const bad=/\b(afric\w*|afrique|japon|japan|tokyo|desert|sahara|snow\w*|neige\w*|ice|winter|hiver|volcan\w*|ocean|underwater|subaquatique|pirat\w*|cyberpunk|city|ville|rooftop|zombie\w*|vampire\w*|dragon\w*|samurai\w*|samourai\w*)\b/;
 if(bad.test(text))return null;
 const forest=/\b(forest|woodland|woods|foret|bois|ruin\w*|medieval|medievale)\b/,space=/\b(space|espace|orbital\w*|outpost|station spatiale)\b/;
 if(family==='illustrated'&&(!forest.test(text)||space.test(text)||/\b(robot\w*|astronaut\w*|alien\w*)\b/.test(text)))return null;
 if(family==='cinematic'&&(!space.test(text)||forest.test(text)||/\b(astronaut\w*|astronaute\w*|alien\w*|chevalier\w*|knight\w*|wizard\w*|sorcier\w*)\b/.test(text)))return null;
 return {family,key:OFFLINE_WORLD_KEYS[family],...w};
}
export async function generateOfflinePremium(config,prompt,{overrides,onProgress,cancelToken,load=loadCatalogWorld}={}){
 const choice=selectOfflinePremium(config,prompt);if(!choice)throw Error('No matching offline premium candidate.');
 onProgress?.('[LIBRARY] Loading '+choice.name+' — source artwork, no Gemini.',75);
 const art=await load(config.gameType,choice.key);
 if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
 const worldPlan=planUniversalWorld({mode:config.gameType,family:choice.family,prompt,matchingSlots:art.preloadedImages});
 if(!worldPlan.complete)throw Error('Incomplete library world: '+worldPlan.missing.join(', '));
 const base={...config,...art,themeKey:choice.theme,secondaryThemeKey:choice.theme,artFamily:choice.family,artFamilyChoice:choice.family,dynamicAssetUrls:true,catalogWorldPreview:choice.key,sourcePrompt:prompt,gameName:choice.name,layoutSeed:choice.key+'|'+config.gameType+'|'+normalize(prompt),autoSaveExempt:true,loot:{...config.loot,version:1,chests:true},...(config.gameType==='shooter'?sourcePreviewArenaRules(prompt):{})};
 base.assetMeta={...art.assetMeta,tags:[choice.theme,choice.family==='cinematic'?'science fiction':'fantasy'],...(config.gameType!=='runner'?{bossDesign:choice.boss}:{}),visualQuality:{version:1,direction:makeArtDirection(base,{})},cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]},catalogCreator:{coverage:'offline-source-candidate',notApproved:true,worldPlan}};
 onProgress?.('[LIBRARY] '+Object.keys(art.preloadedImages).length+' slots verified.',95);
 return attachSourceDetails(applyNewGameSettings(base,{difficulty:5,levelCount:3,...overrides}));
}
