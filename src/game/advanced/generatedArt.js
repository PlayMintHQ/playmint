import {paintedFamily} from './artFamilyStyles.js';
import {ART_REVISION} from './artContract.js';
import {approvedGeminiArt,requiredGeminiRoles,GEMINI_ART_POLICY,isLegacyRunnerRoleSet,hasLegacyShooterHeavy} from './geminiArt.js';
import {loadImage} from '../assetPipeline/postprocess.js';
import {requestVisualComponent} from './visualRetry.js';
import {artworkCacheSession} from './cacheSession.js';
import {ARENA_THREE_QUARTER,isThreeQuarter} from './arenaPerspective.js';
import {eliteBoss} from './bossRecoveryContract.js';

export const openArtKey=(mode,prompt,family,bossEnabled,referenceIdentity,arenaPerspective)=>JSON.stringify(['generative-art',ART_REVISION,mode,referenceIdentity?'private-reference':prompt.trim().normalize('NFC'),...(paintedFamily(family)?[family]:[]),...(bossEnabled===false?['boss-off']:[]),...(referenceIdentity?['references',referenceIdentity]:[]),...(mode==='shooter' && arenaPerspective===ARENA_THREE_QUARTER?[ARENA_THREE_QUARTER]:[])]);
const check=token=>{if(token?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
export function missingError(brief,message){
  const requested=brief.missing.find(m=>!m.technical && m.subject!=='unspecified')?.subject || brief.prompt;
  const subject=String(requested || '').trim();
  const label=subject.length>72?subject.slice(0,69).trimEnd()+'…':subject;
  return Object.assign(Error((label?'Gemini artwork for “'+label+'” is paused. ':'Gemini artwork is paused. ')+message),{artMissing:true});
}
export async function currentGeneratedEntry(entry,brief){
  const family=brief.artFamily || 'pixel';
  if((entry?.assetMeta?.artFamily || 'pixel')!==family)return false;
  if(entry?.assetMeta?.generatorRevision!==ART_REVISION || (!brief.referenceIdentity && entry.sourcePrompt!==brief.prompt) || entry.config?.gameType!==brief.mode)return false;
  if((entry.config.referenceIdentity || null)!==(brief.referenceIdentity || null))return false;
  const slots=entry.assetMeta.slots || {},required=entry.assetMeta.assetPlan?.required;
  const keepHeavy=brief.mode==='shooter' && (brief.keepLegacyHeavy || Array.isArray(required) && required.includes('heavy'));
  const roles=brief.mode==='runner' && isLegacyRunnerRoleSet(required)?required:requiredGeminiRoles(brief.mode,brief.bossEnabled,keepHeavy);
  if(!Array.isArray(required) || required.length!==roles.length ||
    Object.keys(slots).length!==required.length || Object.keys(entry.images || {}).length!==required.length || !roles.every(k=>required.includes(k)))return false;
  for(const slot of required){
    const meta=slots[slot],blob=entry.images?.[slot];
    if(!blob?.size || !approvedGeminiArt(meta,slot,brief.mode,family) || (brief.arenaPerspective && !isThreeQuarter(meta)))return false;
    if(await blobHash(blob)!==meta.hash)return false;
  }
  return true;
}
async function blobHash(blob){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
async function post(body,token){
  check(token);
  const controller=new AbortController();
  const poll=setInterval(()=>{if(token?.cancelled)controller.abort();},200);
  const timeout=setTimeout(()=>controller.abort(),300000);
  try{
    const headers={'Content-Type':'application/json','x-pm-art-cache':artworkCacheSession()};
    {
      const {getSupabase}=await import('../../auth/supabaseClient.js');
      const client=await getSupabase();
      const {data}=client?await client.auth.getSession():{};
      if(body.referenceToken && !data?.session?.access_token)throw Error('Reconnecte-toi pour utiliser ces références. Ton prompt est conservé.');
      if(data?.session?.access_token)headers.Authorization='Bearer '+data.session.access_token;
    }
    const response=await fetch('/api/art',{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal});
    const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error || 'Artwork service unavailable.'),{code:result.code,calls:result.calls});
    return result;
  }finally{clearInterval(poll);clearTimeout(timeout);}
}
export async function composeGenerated(config,brief,{onProgress,cancelToken,existing,request=post,cacheOnly=false,referenceToken,referenceCalls=[]}={}){
  const family=brief.artFamily || 'pixel';
  const ids=Object.fromEntries(requiredGeminiRoles(brief.mode,brief.bossEnabled,brief.keepLegacyHeavy || hasLegacyShooterHeavy(config,existing)).map(role=>[role,null]));
  const run=crypto.randomUUID(),calls=[...referenceCalls],images={},slots={},sources={cache:0,library:0,'in-flight':0,generated:0,'generated-cache':0};
  let artworkStep='';
  const visualRetries={total:0,componentRetried:false};
  try{
    for(const slot of Object.keys(ids)){
      const meta=existing?.slots[slot],image=existing?.images?.[slot];
      if(image && approvedGeminiArt(meta,slot,brief.mode,family)){
        ids[slot]=meta.id;images[slot]=image;slots[slot]={...meta,source:'cache'};
      }
    }
    check(cancelToken);
    onProgress?.('[ART] Interpreting the missing artwork in the context of this game.',77);
    const plan=await request({action:'plan',run,...(referenceToken?{referenceToken}:{}),...(cacheOnly?{cacheOnly:true}:{}),...(brief.bossEnabled===false?{bossEnabled:false}:{}),mode:brief.mode,...(brief.arenaPerspective?{arenaPerspective:brief.arenaPerspective}:{}),...(paintedFamily(family)?{artFamily:family}:{}),prompt:brief.prompt,slots:ids,missing:brief.missing},cancelToken);
    calls.push(...plan.calls);
    if(plan.reuse?.length)throw Error('This plan contains unverified artwork.');
    for(const [index,job] of plan.assets.entries()){
      check(cancelToken);
      artworkStep='Your plan is ready. Artwork step '+(index+1)+' of '+plan.assets.length+' is paused. ';
      onProgress?.('[ART] Resolving and reviewing '+job.slot+'.',78+Math.round(index/plan.assets.length*17));
      const body={action:'render',run,ticket:job.ticket,...(referenceToken?{referenceToken}: {})},deadline=Date.now()+360000;
      visualRetries.componentRetried=false;visualRetries.bossRetries=0;
      const resolve=()=>requestVisualComponent(request,body,cancelToken,visualRetries,error=>{
        if(Array.isArray(error.calls))calls.push(...error.calls);
        onProgress?.(error.code==='art_boss_recovery'?'[ART] Recovering the boss only; keeping the approved world.':'[ART] Correcting '+job.slot+' only; keeping the approved artwork.',78+Math.round(index/plan.assets.length*17));
      },cacheOnly);
      let result=await resolve();
      while(result.pending && Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,2000));
        check(cancelToken);result=await resolve();
      }
      if(result.pending)throw Error('Artwork is still being prepared by another creation.');
      const {asset,source,calls:usage}=result;
      const {data,...meta}=asset,url='data:image/png;base64,'+data;
      if(!Object.hasOwn(ids,job.slot) || !approvedGeminiArt(meta,job.slot,brief.mode,family) || (brief.arenaPerspective && !isThreeQuarter(meta)) || await blobHash(await (await fetch(url)).blob())!==meta.hash)throw Error('Artwork integrity check failed.');
      const image=await loadImage(url);
      if(image.naturalWidth!==meta.width || image.naturalHeight!==meta.height)throw Error('Invalid image dimensions.');
      slots[job.slot]={...meta,source};images[job.slot]=image;calls.push(...usage);
      if(eliteBoss(meta))onProgress?.('[ART] Using an elite enemy as the boss; you can improve it later.',95);
    }
    check(cancelToken);
    if(!Object.keys(ids).every(k=>slots[k] && images[k]))throw Error('Incomplete artwork.');
    for(const meta of Object.values(slots))sources[meta.source]=(sources[meta.source]||0)+1;
    const edits=[...plan.assets,...(plan.reuse || [])];
    const worldChanged=edits.some(a=>a.slot==='background_far');
    const finalBrief={...brief,missing:[],environment:(!worldChanged && brief.environment) || plan.world,
      artDirection:plan.style,setting:plan.world,...Object.fromEntries(['player','enemy','collectible'].filter(s=>slots[s]?.origin==='generated').map(s=>[s,slots[s].subject]))};
    const theme=config.themeKey;
    const generatedSlots=Object.keys(slots).filter(s=>slots[s].source==='generated');
    const required=Object.keys(slots);
    const imageCalls=calls.filter(c=>['image','animation'].includes(c.operation)).length;
    return {config:{...config,artPolicy:GEMINI_ART_POLICY,quickPlayer:undefined,quickEnemy:undefined,quickExit:undefined,quickBoss:undefined,advancedLibraryRevision:2,artFamily:family,sourcePrompt:brief.prompt,dynamicAssetUrls:true,
      themeKey:theme,secondaryThemeKey:theme,quickStartWorld:null},
      preloadedImages:images,assetMeta:{...(existing?.meta || {}),advancedWorld:{revision:2,brief:finalBrief,sources},generatorRevision:ART_REVISION,
        ...((slots.boss?.origin==='generated' || eliteBoss(slots.boss))?{bossDesign:{name:slots.boss.encounter?.name || slots.boss.subject}}:{}),
        view:brief.view==='top'?'topdown':'side',artFamily:family,tags:[finalBrief.environment],visualProfile:'advanced',slots,
        artEdits:edits.map(job=>job.slot),assetPlan:{route:'hybrid-generation',required,resolved:required.length,generatedSlots,missing:[],imageCalls},
        cost:{calls,imageCalls,visionCalls:calls.filter(c=>c.operation==='review').length,
          estUsd:calls.reduce((n,c)=>n+(c.estimateMicrousd??c.ceilingMicrousd),0)/1e6,
          includesReservation:calls.some(c=>c.estimateMicrousd===null)}}};
  }catch(error){
    check(cancelToken);
    if(error.code==='art_cache_miss')throw Object.assign(Error('No completed Gemini game is cached for this description, mode and style. No AI call was made. Generate can create missing artwork when budget is available.'),{artMissing:true,code:error.code});
    if(error.code==='art_reservation_denied')throw Object.assign(Error(artworkStep+error.message+' Your prompt is kept. You can reopen a completed game without AI spending.'),{artMissing:true,code:error.code});
    throw missingError(brief,error.message);
  }
}

