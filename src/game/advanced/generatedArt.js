import {paintedFamily,paintedSlots} from './artFamilies.js';
import {readPaintedSlots} from './paintedLibrary.js';
import {acceptsLibraryArt,ART_REVISION} from './artContract.js';
import {resolveArtSlots,readLibrarySlots} from './library.js';
import {libraryChoices} from './artCatalog.js';
import {framesFor} from './actorLibrary.js';
import {worldTheme} from '../assetPipeline/unifiedSourceLibrary.js';
import {loadImage} from '../assetPipeline/postprocess.js';
import records from './assets.json' with {type:'json'};

export const openArtKey=(mode,prompt,family)=>JSON.stringify(['generative-art',ART_REVISION,mode,prompt.trim().normalize('NFC'),...(paintedFamily(family)?[family]:[])]);
const check=token=>{if(token?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
export function missingError(brief,message){
  const requested=brief.missing.find(m=>!m.technical && m.subject!=='unspecified')?.subject || brief.prompt;
  const subject=String(requested || '').trim();
  const label=subject.length>72?subject.slice(0,69).trimEnd()+'…':subject;
  return Object.assign(Error((label?'Missing compatible art: “'+label+'”. ':'Missing compatible art. ')+message),{artMissing:true});
}
export function candidateSlots(brief) {
  if(paintedFamily(brief.artFamily))return Object.fromEntries(Object.keys(paintedSlots(brief.mode,brief.artFamily)).map(role=>[role,null]));
  let ids;
  try{ids=resolveArtSlots(brief);}catch{
    // Incompatible source packs cannot supply a different projection. Keep common, role-bound art.
    ids=resolveArtSlots({...brief,environment:null,terrainOverride:null,exit:null,scenery:[]});
  }
  const slots={};
  for(const [slot,id] of Object.entries(ids)){
    const record=records[id];
    slots[slot]=record && acceptsLibraryArt(slot,record,framesFor(id),brief.mode)?id:null;
  }
  if(brief.missing.some(m=>m.role==='environment') || !brief.environment){
    for(const slot of [...brief.layers,...brief.terrain,'obstacle'])slots[slot]=null;
    // Unspecified actors in a novel world need casting by the art director.
    if(!brief.environment){
      for(const role of ['player','enemy'])if(!brief.namedCast?.[role])slots[role]=null;
    }
  }
  for(const {role} of brief.missing){
    if(['player','enemy','collectible'].includes(role))slots[role]=null;
    if(role==='terrain')for(const s of brief.terrain)slots[s]=null;
  }
  if(brief.mode!=='runner' && (brief.missing.some(m=>m.role==='boss') || /\b(?:boss|guardian|gardien)\b/i.test(brief.prompt) && brief.missing.length))slots.boss??=null;
  return slots;
}
export async function currentGeneratedEntry(entry,brief){
  const family=brief.artFamily || 'pixel';
  if((entry?.assetMeta?.artFamily || 'pixel')!==family)return false;
  if(entry?.assetMeta?.generatorRevision!==ART_REVISION || entry.sourcePrompt!==brief.prompt || entry.config?.gameType!==brief.mode)return false;
  const slots=entry.assetMeta.slots || {},required=entry.assetMeta.assetPlan?.required;
  if(!Array.isArray(required) || !required.includes('background_far') || !required.includes('player') || (!required.includes('enemy') && !(brief.mode==='runner' && paintedFamily(brief.artFamily))) ||
    required.length!==Object.keys(slots).length)return false;
  for(const slot of required){
    const meta=slots[slot],blob=entry.images?.[slot];
    if(!blob?.size || !meta?.hash)return false;
    if(meta.origin==='generated'){
      if((meta.artFamily || 'pixel')!==family || !meta.rights?.length || !meta.qa?.usable || meta.revision!==ART_REVISION)return false;
    }else if(paintedFamily(brief.artFamily)){
      const record=paintedSlots(brief.mode,brief.artFamily)[slot];
      if(record?.id!==meta.id || record.hash!==meta.hash)return false;
    }else if(records[meta.id]?.hash!==meta.hash)return false;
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
    const response=await fetch('/api/art',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
    const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error || 'Artwork service unavailable.'),{code:result.code});
    return result;
  }finally{clearInterval(poll);clearTimeout(timeout);}
}
export async function composeGenerated(config,brief,{onProgress,cancelToken,existing,request=post}={}){
  const family=brief.artFamily || 'pixel';
  const readSlots=ids=>paintedFamily(family)?readPaintedSlots(brief.mode,family,ids,cancelToken):readLibrarySlots(ids,brief.view,cancelToken);
  const ids=existing?Object.fromEntries(Object.entries(existing.slots).map(([k,m])=>[k,m.id])):candidateSlots(brief);
  if(existing && brief.mode!=='runner' && /\b(?:boss|guardian|gardien)\b/i.test(brief.missing[0]?.subject || ''))ids.boss??=null;
  if(existing && brief.mode==='platformer' && /\b(?:exit|door|gate|portal|sortie|porte|portail|arche)\b/i.test(brief.missing[0]?.subject || ''))ids.exit_exit??=null;
  const run=crypto.randomUUID(),calls=[],images={},slots={},sources={cache:0,library:0,'in-flight':0,generated:0,'generated-cache':0};
  let artworkStep='';
  try{
    // Check candidate files before asking the planner. A damaged source is a targeted miss.
    await Promise.all(Object.entries(ids).map(async ([slot,id])=>{
      if(!id)return;
      if(existing){images[slot]=existing.images[slot];slots[slot]={...existing.slots[slot],source:'cache'};return;}
      try{
        const result=await readSlots({[slot]:id});
        images[slot]=result.images[slot];slots[slot]=result.slots[slot];
      }catch(error){if(error.cancelled)throw error;ids[slot]=null;}
    }));
    check(cancelToken);
    onProgress?.('[ART] Interpreting the missing artwork in the context of this game.',77);
    const plan=await request({action:'plan',run,mode:brief.mode,...(paintedFamily(family)?{artFamily:family}:{}),prompt:brief.prompt,slots:ids,missing:brief.missing},cancelToken);
    calls.push(...plan.calls);
    const choices=libraryChoices(brief.mode,ids,family);
    for(const {slot,id} of plan.reuse || []){
      if(!choices[slot]?.includes(id))throw Error('Incompatible library selection.');
      const result=await readSlots({[slot]:id});
      slots[slot]=result.slots[slot];images[slot]=result.images[slot];
    }
    for(const [index,job] of plan.assets.entries()){
      check(cancelToken);
      artworkStep='Your plan is ready. Artwork step '+(index+1)+' of '+plan.assets.length+' is paused. ';
      onProgress?.('[ART] Resolving and reviewing '+job.slot+'.',78+Math.round(index/plan.assets.length*17));
      const body={action:'render',run,ticket:job.ticket},deadline=Date.now()+360000;
      let result=await request(body,cancelToken);
      while(result.pending && Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,2000));
        check(cancelToken);result=await request(body,cancelToken);
      }
      if(result.pending)throw Error('Artwork is still being prepared by another creation.');
      const {asset,source,calls:usage}=result;
      const {data,...meta}=asset,url='data:image/png;base64,'+data;
      if((meta.artFamily || 'pixel')!==family || !meta.rights?.length || !meta.qa?.usable || await blobHash(await (await fetch(url)).blob())!==meta.hash)throw Error('Artwork integrity check failed.');
      const image=await loadImage(url);
      if(image.naturalWidth!==meta.width || image.naturalHeight!==meta.height)throw Error('Invalid image dimensions.');
      slots[job.slot]={...meta,source};images[job.slot]=image;calls.push(...usage);
    }
    check(cancelToken);
    if(!Object.keys(ids).every(k=>slots[k] && images[k]))throw Error('Incomplete artwork.');
    // Runner obstacles share the enemy atlas unless the user requested distinct obstacle art.
    if(brief.mode==='runner' && slots.enemy?.origin==='generated' && !plan.assets.some(a=>a.slot==='obstacle') &&
      (ids.obstacle===ids.enemy || existing?.slots.obstacle?.id===existing?.slots.enemy?.id)){
      slots.obstacle={...slots.enemy,role:'obstacle',source:'cache'};images.obstacle=images.enemy;
    }
    for(const meta of Object.values(slots))sources[meta.source]=(sources[meta.source]||0)+1;
    const edits=[...plan.assets,...(plan.reuse || [])];
    const worldChanged=edits.some(a=>a.slot==='background_far');
    const finalBrief={...brief,missing:[],environment:(!worldChanged && brief.environment) || plan.world,
      artDirection:plan.style,setting:plan.world,...Object.fromEntries(['player','enemy','collectible'].filter(s=>slots[s]?.origin==='generated').map(s=>[s,slots[s].subject]))};
    const theme=worldTheme(finalBrief.environment);
    const generatedSlots=Object.keys(slots).filter(s=>slots[s].source==='generated');
    const required=Object.keys(slots);
    const imageCalls=calls.filter(c=>['image','animation'].includes(c.operation)).length;
    return {config:{...config,advancedLibraryRevision:2,artFamily:family,sourcePrompt:brief.prompt,dynamicAssetUrls:true,
      themeKey:theme,secondaryThemeKey:theme,quickStartWorld:null},
      preloadedImages:images,assetMeta:{...(existing?.meta || {}),advancedWorld:{revision:2,brief:finalBrief,sources},generatorRevision:ART_REVISION,
        ...(slots.boss?.origin==='generated'?{bossDesign:{name:slots.boss.subject}}:{}),
        view:brief.view==='top'?'topdown':'side',artFamily:family,tags:[finalBrief.environment],visualProfile:'advanced',slots,
        artEdits:edits.map(job=>job.slot),assetPlan:{route:'hybrid-generation',required,resolved:required.length,generatedSlots,missing:[],imageCalls},
        cost:{calls,imageCalls,visionCalls:calls.filter(c=>c.operation==='review').length,
          estUsd:calls.reduce((n,c)=>n+(c.estimateMicrousd??c.ceilingMicrousd),0)/1e6,
          includesReservation:calls.some(c=>c.estimateMicrousd===null)}}};
  }catch(error){
    check(cancelToken);
    if(error.code==='art_reservation_denied')throw Object.assign(Error(artworkStep+error.message+' Your prompt is kept.'),{artMissing:true,code:error.code});
    throw missingError(brief,error.message);
  }
}

