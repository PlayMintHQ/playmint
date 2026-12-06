import { attachSourceDetails, sourcePreviewArenaRules } from './sourceDetailLibrary.js';
import { resolveFamily } from '../visualQuality/families.js';
import { makeArtDirection } from '../visualQuality/direction.js';
import { NATIVE_WORLD_KEY, loadCatalogWorld } from './catalogWorldPreview.js';
import { applyNewGameSettings } from '../gameplaySettings.js';
import { planUniversalWorld } from './universalWorldContract.js';

const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const supportedModes=new Set(['runner','platformer','shooter']);
const forest=/\b(forest|woodland|woods|wooded|foret|bois|forestier|forestiere|clairiere|clearing|mistwood)\b/;
const road=/\b(road|path|trail|chemin|sentier|route|clairiere|clearing)\b/;
// The current native catalog is NOT an arbitrary prompt-to-art generator.
// Reject explicit incompatible settings/actors and report its real coverage.
const unsupported=/\b(space|espace|astronaut\w*|astronaute\w*|alien\w*|extraterrestre\w*|planet\w*|planete\w*|cyberpunk|futuristic|futuriste|tokyo|japon|japan|afric\w*|afrique|desert|sahara|sand|sable|snow\w*|neige\w*|enneig\w*|glace\w*|glac\w*|ice|icy|winter|hiver|volcan\w*|ocean|oceanique|mer|underwater|subaquatique|sous-marin|pirat\w*|city|ville|urban|urbain|rooftop\w*|toit\w*|castle|chateau|dungeon|donjon|temple|ruin\w*|robot\w*|zombie\w*|skeleton\w*|squelette\w*|ghost\w*|fantome\w*|vampire\w*|car|voiture\w*|tank|gun\w*|fusil\w*|pistol\w*|katana laser|jungle)\b/;
const unsupportedSide=/\b(archer\w*|archere\w*|mage\w*|magicien\w*|wizard\w*|sorcerer\w*|sorcier\w*|knight\w*|chevalier\w*|treant\w*|tree guardian|gardien des arbres|mole\w*|taupe\w*)\b/;
const unsupportedArena=/\b(samurai\w*|samourai\w*|ninja\w*|dragon\w*|snake\w*|serpent\w*|lizard\w*|lezard\w*)\b/;
export const NATIVE_CREATOR_EXAMPLES=Object.freeze([
 {label:'Action Quest · Mistwood',mode:'action_quest',gameType:'platformer',prompt:'A samurai crosses a misty forest, battles lizards and snakes, and fights a dragon boss.'},
 {label:'Runner · Forest trail',mode:'standard',gameType:'runner',prompt:'A samurai runs along a forest trail, jumps over obstacles and collects treasure.'},
 {label:'Shooter Arena · Clearing',mode:'shooter_arena',gameType:'shooter',prompt:'A forest adventurer battles moles in a clearing, then fights an ancient tree guardian.'}
]);
export const CATALOG_COVERAGE='Retro library preview: misty forest or forest trail/clearing. Side view: samurai, lizards, snakes, dragon (Quest). Arena: adventurer, moles, tree guardian. Other worlds need new art.';
export function selectCreatorCatalog(config,prompt){
 const text=normalize(prompt);
 if(!supportedModes.has(config?.gameType))return {matched:false,reason:'Select Runner, Action Quest or Shooter Arena.'};
 if(resolveFamily(config.artFamilyChoice||config.artFamily,prompt)!=='retro')return {matched:false,reason:'Only Retro Enhanced is connected to this preview.'};
 if(!forest.test(text)||unsupported.test(text)||(config.gameType==='shooter'?unsupportedArena:unsupportedSide).test(text)|| (config.gameType==='runner'&&/\b(boss|dragon\w*)\b/.test(text)))
   return {matched:false,reason:CATALOG_COVERAGE};
 return {matched:true,variant:road.test(text)?'forest-road':'mistwood'};
}
export async function generateCatalogCreator(config,prompt,{overrides,onProgress,cancelToken,load=loadCatalogWorld}={}){
 const choice=selectCreatorCatalog(config,prompt);
 if(!choice.matched){const error=Error(choice.reason+' Required art has not been sourced for this world.');error.worldPlan=planUniversalWorld({mode:config.gameType,family:resolveFamily(config.artFamilyChoice||config.artFamily,prompt),prompt});throw error;}
 onProgress?.('[LIBRARY] Native 2D '+choice.variant+' selected; checking asset integrity.',75);
 const art=await load(config.gameType,NATIVE_WORLD_KEY,choice.variant);
 if(cancelToken?.cancelled){const err=Error('Cancelled');err.cancelled=true;throw err;}
 const worldPlan=planUniversalWorld({mode:config.gameType,family:'retro',prompt,matchingSlots:art.preloadedImages});
 if(!worldPlan.complete)throw Error('Missing world slots: '+worldPlan.missing.join(', '));
 const base={...config,...art,loot:{...config.loot,version:1,chests:true},themeKey:'forest',secondaryThemeKey:'forest',artFamily:'retro',artFamilyChoice:'retro',
  dynamicAssetUrls:true,catalogWorldPreview:NATIVE_WORLD_KEY,sourcePrompt:prompt,
  layoutSeed:choice.variant+'|'+config.gameType+'|'+normalize(prompt),autoSaveExempt:true,
  ...(config.gameType==='shooter'?sourcePreviewArenaRules(prompt):{})};
 const bossDesign=config.gameType==='platformer'?{label:'dragon',name:'Mistwood Dragon'}:config.gameType==='shooter'?{label:'treant',name:'Ancient Treant'}:null;
 base.assetMeta={...art.assetMeta,tags:['forest','fantasy'],...(bossDesign?{bossDesign}:{}),
  visualQuality:{version:1,direction:makeArtDirection(base,{})},cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]},
  catalogCreator:{variant:choice.variant,coverage:'limited-native-forest',notApproved:true,worldPlan}};
 onProgress?.('[LIBRARY] '+Object.keys(art.preloadedImages).length+' slots loaded. No AI image calls.',95);
 return attachSourceDetails(applyNewGameSettings(base,{difficulty:config.difficulty||5,...overrides}));
}
