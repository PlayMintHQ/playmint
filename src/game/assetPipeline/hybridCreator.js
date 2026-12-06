import {selectExpandedWorld,generateExpandedWorld} from './expandedWorlds.js';
import { selectOfflinePremium,generateOfflinePremium } from './offlinePremiumCreator.js';
import {resolveFamily} from '../visualQuality/families.js';
import {selectCreatorCatalog,generateCatalogCreator} from './catalogCreator.js';
import {applyNewGameSettings} from '../gameplaySettings.js';
import {hasPremiumCoreImages} from '../visualQuality/coherence.js';
export function hybridRoute(config,prompt,{native=true,aiEnabled=false,offlinePremium=false}={}){
 const expanded=selectExpandedWorld(config,prompt);
 if(expanded&&(expanded.family==='retro'?native:offlinePremium))return {route:'expanded',world:expanded.id,family:expanded.family};
 const choice=selectCreatorCatalog(config,prompt);
 if(native&&choice.matched)return {route:'native',variant:choice.variant};
 const offline=offlinePremium?selectOfflinePremium(config,prompt):null;
 if(offline)return {route:'offline-premium',family:offline.family};
 return {route:aiEnabled?'hybrid':'unavailable',family:resolveFamily(config.artFamilyChoice||config.artFamily,prompt)};
}
// The native candidate is allowed only on review surfaces. Every unmatched
// prompt goes to the same guarded cache/library/provider pipeline, unchanged.
export async function generateHybridCreator(config,prompt,{native=true,aiEnabled=false,offlinePremium=false,overrides,onProgress,cancelToken,generateExpanded=generateExpandedWorld,generateNative=generateCatalogCreator,generateOffline=generateOfflinePremium,generateHybrid}={}){
 const choice=hybridRoute(config,prompt,{native,aiEnabled,offlinePremium});
 if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
 if(choice.route==='expanded')return generateExpanded(config,prompt,{overrides,onProgress,cancelToken});
 if(choice.route==='native')return generateNative(config,prompt,{overrides,onProgress,cancelToken});
 if(choice.route==='offline-premium')return generateOffline(config,prompt,{overrides,onProgress,cancelToken});
 if(choice.route==='unavailable'){const e=Error('This prompt needs artwork that is not available in the offline library. Library-only mode is active: no Gemini calls. Your prompt and selected mode have been kept.');e.kind='hybrid-unavailable';throw e;}
 if(typeof generateHybrid!=='function')throw Error('Hybrid generator is unavailable.');
 onProgress?.('[LIBRARY] No complete native match. Checking compatible cached and catalog artwork before requesting missing art.',75);
 const gen=await generateHybrid({config:{...config,artFamily:choice.family},userPrompt:prompt,onProgress,cancelToken});
 if(cancelToken?.cancelled){const e=Error('Cancelled');e.cancelled=true;throw e;}
 const coherence=gen?.assetMeta?.visualQuality?.coherence;
 if(gen?.staticBoot||gen?.config?.gameType!==config.gameType||gen?.config?.artFamily!==choice.family||!coherence?.complete||!hasPremiumCoreImages(gen.preloadedImages,choice.family,config.gameType)||!gen.preloadedImages.loot_chest||!gen.preloadedImages.loot_chest_open)throw Error('The requested world is incomplete. No unrelated or lower-quality world will be substituted.');
 return applyNewGameSettings({...gen.config,sourcePrompt:prompt,preloadedImages:gen.preloadedImages,assetMeta:gen.assetMeta,loot:{...gen.config.loot,version:1,chests:true}},overrides);
}
