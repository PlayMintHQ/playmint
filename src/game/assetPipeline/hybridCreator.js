import {brokerEnabled} from '../advanced/environment.js';
import {replayRequest} from '../advanced/qualifiedReplay.js';
import {composeGenerated,currentGeneratedEntry,missingError,openArtKey} from '../advanced/generatedArt.js';
import {assertOpenCreationResult} from './openPromptPolicy.js';
import {geminiRoles,surpriseBrief} from '../advanced/geminiArt.js';

export function hybridCacheKey(brief){
  const key=['advanced-world-v2',brief.mode,brief.environment,brief.player,brief.enemy,brief.collectible,brief.atmosphere];
  if(brief.terrainOverride)key.push(brief.terrainOverride.slot,brief.terrainOverride.world);
  if(brief.scenery?.length || brief.exit)key.push({scenery:brief.scenery || [],exit:brief.exit || null});
  return JSON.stringify(key);
}
export async function generateHybridCreator(config,input,{onProgress,cancelToken,restoreExact,save,cacheOnly=false,artEdit}){
  const mode=config.gameType,family=config.artFamily || 'pixel';
  const prompt=input?.trim() || surpriseBrief(mode);
  const brief={mode,prompt,artFamily:family,view:mode==='shooter'?'top':'side',layers:['background_far'],
    terrain:geminiRoles[mode].filter(role=>['floor','platform','cover'].includes(role)),scenery:[],
    missing:[{role:artEdit?'edit':'art-direction',subject:artEdit || prompt}]};
  const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
  check();
  let key=openArtKey(mode,prompt,family);
  if(artEdit)key+=JSON.stringify(Object.entries(config.assetMeta.slots).map(([role,meta])=>[role,meta.hash]));
  const cached=await restoreExact(key,brief,null,currentGeneratedEntry);
  check();
  if(cached)return cached;
  if(!brokerEnabled || cacheOnly)throw missingError(brief,cacheOnly?'Cache only is enabled. Your description is kept.':'Gemini artwork is unavailable in this preview.');
  const existing=artEdit && {slots:config.assetMeta.slots,images:config.preloadedImages};
  const request=artEdit?undefined:await replayRequest(brief,family);
  const game=await composeGenerated(config,brief,{onProgress,cancelToken,existing,request});
  check();
  assertOpenCreationResult(game.config,{gameType:mode,family,prompt});
  await save(key,game);
  check();
  return {...game,fromCache:false};
}
