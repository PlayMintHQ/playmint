// Adapt the contextual creator's exact-restore / per-slot / missing-art
// routes to the Advanced runtime. Only the beta broker may dispatch providers.
import {brokerEnabled} from '../advanced/environment.js';
import {candidateSlots,composeGenerated,currentGeneratedEntry,missingError,openArtKey} from '../advanced/generatedArt.js';
import {resolveArtBrief} from '../advanced/semantics.js';
import {resolveArtSlots,buildAdvancedLibrary,currentLibraryEntry,readLibrarySlots} from '../advanced/library.js';
import {worldTheme} from './unifiedSourceLibrary.js';
import {assertOpenCreationResult} from './openPromptPolicy.js';

export function hybridCacheKey(brief){
  const key=['advanced-world-v2',brief.mode,brief.environment,brief.player,brief.enemy,brief.collectible,brief.atmosphere];
  if(brief.terrainOverride)key.push(brief.terrainOverride.slot,brief.terrainOverride.world);
  if(brief.scenery?.length || brief.exit)key.push({scenery:brief.scenery || [],exit:brief.exit || null});
  return JSON.stringify(key);
}
export async function generateHybridCreator(config,prompt,{onProgress,cancelToken,restoreExact,save,cacheOnly=false,artEdit}){
  const brief=artEdit?{...config.assetMeta.advancedWorld.brief,prompt,missing:[{role:'edit',subject:artEdit}]}:
    await resolveArtBrief(prompt,config.gameType);
  const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
  check();
  const ids=artEdit?{}:candidateSlots(brief);
  for(const [role,id] of Object.entries(ids)){
    if(!id && !brief.missing.some(m=>m.role===role))brief.missing.push({role,subject:'compatible '+role+' artwork',technical:true});
  }
  let key=hybridCacheKey(brief),game;
  if(!brief.missing.length){
    game=await restoreExact(key,brief,worldTheme(brief.environment),currentLibraryEntry);
    if(game){check();return game;}
    try{
      game=await buildAdvancedLibrary(config,prompt,{onProgress,cancelToken,interpret:()=>brief});
      const required=Object.keys(resolveArtSlots(brief));
      for(const slot of required){
        const image=game.preloadedImages[slot],meta=game.assetMeta.slots[slot];
        if(!image || !meta || image.naturalWidth!==meta.width || image.naturalHeight!==meta.height)
          throw Error('Incomplete library component: '+slot);
      }
      game.assetMeta.assetPlan={route:'library-composition',required,resolved:required.length,missing:[],imageCalls:0};
    }catch(error){
      check();game=null;brief.missing.push({role:'quality',subject:error.message,technical:true});
    }
  }
  if(!game){
    key=openArtKey(config.gameType,prompt);
    if(artEdit)key+=JSON.stringify([config.quickPlayer,config.quickEnemy,...(config.quickExit?[config.quickExit]:[]),...Object.entries(config.assetMeta.slots).map(([k,m])=>[k,m.hash])]);
    game=await restoreExact(key,brief,null,currentGeneratedEntry);
    if(game){check();return game;}
    if(!brokerEnabled || cacheOnly)throw missingError(brief,cacheOnly?'Cache only is enabled. Your description is kept.':
      'New AI artwork is off in this preview. You can edit your description.');
    const existing=artEdit && {slots:config.assetMeta.slots,images:config.preloadedImages,meta:config.assetMeta};
    if(existing && config.quickExit && brief.mode==='platformer'){
      const active=await readLibrarySlots({exit_exit:config.quickExit},brief.view,cancelToken);
      existing.images={...existing.images,...active.images};
      existing.slots={...existing.slots,...active.slots};
    }
    game=await composeGenerated(config,brief,{onProgress,cancelToken,existing});
  }
  check();
  assertOpenCreationResult(game.config,{gameType:config.gameType,family:'pixel',prompt});
  await save(key,game);
  check();
  return {...game,fromCache:false};
}
