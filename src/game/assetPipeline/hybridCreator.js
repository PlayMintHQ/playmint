// Adapt the contextual creator's exact-restore / per-slot / missing-art
// routes to the Advanced runtime. An absent slot never dispatches a provider.
import {resolveArtBrief} from '../advanced/semantics.js';
import {resolveArtSlots,buildAdvancedLibrary,currentLibraryEntry} from '../advanced/library.js';
import {worldTheme} from './unifiedSourceLibrary.js';
import {assertOpenCreationResult} from './openPromptPolicy.js';

export function hybridCacheKey(brief){
  const key=['advanced-world-v2',brief.mode,brief.environment,brief.player,brief.enemy,brief.collectible,brief.atmosphere];
  if(brief.terrainOverride)key.push(brief.terrainOverride.slot,brief.terrainOverride.world);
  if(brief.scenery?.length || brief.exit)key.push({scenery:brief.scenery || [],exit:brief.exit || null});
  return JSON.stringify(key);
}
export async function generateHybridCreator(config,prompt,{onProgress,cancelToken,restoreExact,save}){
  const brief=await resolveArtBrief(prompt,config.gameType);
  const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
  check();
  const key=hybridCacheKey(brief);
  if(!brief.missing.length){
    const game=await restoreExact(key,brief,worldTheme(brief.environment),currentLibraryEntry);
    check();
    if(game){
      assertOpenCreationResult(game.config,{gameType:config.gameType,family:'pixel',prompt});
      return game;
    }
  }
  const game=await buildAdvancedLibrary(config,prompt,{onProgress,cancelToken,interpret:()=>brief});
  check();
  assertOpenCreationResult(game.config,{gameType:config.gameType,family:'pixel',prompt});
  const required=Object.keys(resolveArtSlots(brief));
  for(const slot of required){
    const image=game.preloadedImages[slot],meta=game.assetMeta.slots[slot];
    if(!image || !meta || image.naturalWidth!==meta.width || image.naturalHeight!==meta.height)
      throw Error('Incomplete library component: '+slot);
  }
  game.assetMeta.assetPlan={route:'library-composition',required,resolved:required.length,missing:[],imageCalls:0};
  await save(key,game);
  check();
  return {...game,fromCache:false};
}
