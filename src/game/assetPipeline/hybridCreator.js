import {brokerEnabled} from '../advanced/environment.js';
import {replayRequest,qualifiedSelection} from '../advanced/qualifiedReplay.js';
import {expectFirstFrame} from '../advanced/creationUsage.js';
import {findQualifiedWorld,qualifiedWorlds} from '../advanced/qualifiedWorlds.js';
import {composeGenerated,currentGeneratedEntry,missingError,openArtKey} from '../advanced/generatedArt.js';
import {assertOpenCreationResult} from './openPromptPolicy.js';
import {geminiRoles,surpriseBrief,hasLegacyShooterHeavy} from '../advanced/geminiArt.js';
import {ARENA_THREE_QUARTER,isThreeQuarter} from '../advanced/arenaPerspective.js';

export function hybridCacheKey(brief){
  const key=['advanced-world-v2',brief.mode,brief.environment,brief.player,brief.enemy,brief.collectible,brief.atmosphere];
  if(brief.terrainOverride)key.push(brief.terrainOverride.slot,brief.terrainOverride.world);
  if(brief.scenery?.length || brief.exit)key.push({scenery:brief.scenery || [],exit:brief.exit || null});
  return JSON.stringify(key);
}
export async function generateHybridCreator(config,input,{onProgress,cancelToken,restoreExact,save,cacheOnly=false,artEdit,quickStart=false,restoreSaved=false,referenceToken,referenceCalls=[]}){
  const mode=config.gameType,family=config.artFamily || 'pixel';
  const prompt=input?.trim() || surpriseBrief(mode);
  const bossOff=mode!=='runner' && (config.bossEnabled===false || config.progression?.bossEnabled===false);
  const selected=qualifiedSelection();
  const snapshot=(restoreSaved || (selected?.mode===mode && selected.prompt===prompt && selected.artFamily===family))?findQualifiedWorld({mode,prompt,artFamily:family,...(bossOff?{bossEnabled:false}:{})}):null;
  const threeQuarter=mode==='shooter' && (snapshot?.arenaPerspective===ARENA_THREE_QUARTER || (!restoreSaved && !artEdit && !quickStart) || isThreeQuarter(config.assetMeta?.slots?.player));
  const brief={mode,prompt,artFamily:family,...(threeQuarter?{arenaPerspective:ARENA_THREE_QUARTER}:{}),...(mode==='shooter' && (config.shooterEnemyVariant || hasLegacyShooterHeavy(config))?{includeHeavy:true}:{}),...(config.referenceIdentity?{referenceIdentity:config.referenceIdentity}:{}),...(bossOff?{bossEnabled:false}:{}),view:mode==='shooter'?'top':'side',layers:['background_far'],
    terrain:geminiRoles[mode].filter(role=>['floor','platform','cover'].includes(role)),scenery:[],
    missing:[{role:artEdit?'edit':'art-direction',subject:artEdit || prompt}]};
  const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
  check();
  let key=openArtKey(mode,prompt,family,brief.bossEnabled,brief.referenceIdentity,brief.arenaPerspective);
  if(artEdit)key+=JSON.stringify(Object.entries(config.assetMeta.slots).map(([role,meta])=>[role,meta.hash]));
  const cached=await restoreExact(key,brief,null,currentGeneratedEntry);
  check();
  if(cached){expectFirstFrame(config.creationAttempt,'replayed');return cached;}
  if(brief.referenceIdentity && !referenceToken)throw missingError(brief,'The original references are private and are not included in this game. Reattach them to generate new artwork; existing artwork can still be played.');
  if(!brokerEnabled)throw missingError(brief,'The artwork service is unavailable in this preview.');
  const existing=artEdit && {slots:config.assetMeta.slots,images:config.preloadedImages};
  let request=artEdit || brief.referenceIdentity?undefined:await replayRequest(brief,family,restoreSaved);
  // The protected build packages only these reviewed Gemini snapshots. Blank
  // descriptions may use them, but explicit briefs and references stay exact.
  if(!request && !artEdit && !restoreSaved && !brief.referenceIdentity && !config.shooterEnemyVariant &&
     prompt===surpriseBrief(mode)){
    const demo=qualifiedWorlds.find(w=>w.mode===mode && w.artFamily===family && w.bossEnabled===brief.bossEnabled &&
      w.arenaPerspective===brief.arenaPerspective);
    if(demo)request=await replayRequest({...brief,prompt:demo.prompt},family,true);
  }
  const game=await composeGenerated(config,brief,{onProgress,cancelToken,existing,request,referenceToken,referenceCalls,cacheOnly:cacheOnly || quickStart || restoreSaved});
  check();
  assertOpenCreationResult(game.config,{gameType:mode,family,prompt});
  await save(key,game);
  check();
  return {...game,fromCache:false};
}
