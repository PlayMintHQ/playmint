import { enemySheetId } from './enemyCatalog.js';
import { rooftopSlots, rooftopBriefSlots, rooftopMetadata } from './rooftop.js';
import {readComponent} from './slotCache.js';
import records from './assets.json' with {type:'json'};
import { interpretArt, missingArtJobs } from './brief.js';
import { loadImage } from '../assetPipeline/postprocess.js';

const frames = {
  cols:6, rows:4, frameWidth:48, frameHeight:48, runFrameCount:6, idleFrameIndex:6, jumpFrameIndex:10,
  clips:{run:[0,1,2,3,4,5],idle:[6,7,8],jump:[9,10,11],attack:[12,13,14,15],walk:[16,17,18,19],hurt:[20,21]}
};
const CC0 = new Set(['knight-side','ranger-top','skeleton-side','skeleton-top','coin','gem','stone-cover']);
export function resolveArtSlots(b) {
  const w=b.environment;
  if (w==='rooftop' && b.view==='top') return rooftopBriefSlots(b);
  return {
    background_far:b.view==='top'?w+'-arena':w+'-sky',
    ...(b.view==='top'?{cover:w==='sahel'?'sahel-cover':'stone-cover'}:{background_mid:w+'-mid',background_near:w+'-near',floor:w+'-floor',platform:w+'-ledge'}),
    player:enemySheetId(b.player,b.view) || b.player+'-'+b.view, enemy:enemySheetId(b.enemy,b.view) || b.enemy+'-'+b.view,
    obstacle:b.mode==='runner'?b.enemy+'-side':w+'-obstacle',
    projectile:'pulse', collectible:b.collectible, mote:'mote'
  };
}

// Content-addressed decoded-asset LRU from the Library First lab. Coalesce
// concurrent slot reads (Runner enemy/obstacle) and retry a failed decode.
const ready=new Map(), pending=new Map();
let bytes=0;
const budget=32*1024*1024;
async function decode(record) {
  const {src,source}=await readComponent(record,records);
  const img=await loadImage(src);
  if (img.naturalWidth!==record.width || img.naturalHeight!==record.height) throw Error('Invalid library texture: '+record.file);
  const size=record.width*record.height*4;
  if (size<=budget) {
    while(ready.size && bytes+size>budget) {
      const oldest=ready.keys().next().value;
      bytes-=ready.get(oldest).size;
      ready.delete(oldest);
    }
    ready.set(record.hash,{img,size}); bytes+=size;
  }
  return {image:img,source};
}
async function resolveImage(record) {
  const key=record.hash;
  if (ready.has(key)) {
    const row=ready.get(key); ready.delete(key);ready.set(key,row);
    return {image:row.img,source:'cache'};
  }
  if (pending.has(key)) return {image:(await pending.get(key)).image,source:'in-flight'};
  pending.set(key,decode(record));
  try {return await pending.get(key);}
  finally {pending.delete(key);}
}
async function readLibrarySlots(ids,view,cancelToken) {
  const slots={},images={}, sources={cache:0,library:0,'in-flight':0};
  await Promise.all(Object.entries(ids).map(async ([slot,id])=>{
    const record=records[id];if(!record)throw Error('Missing library asset: '+id);
    const {image,source}=await resolveImage(record);
    if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
    const animated=record.frames||(['astronaut','alien','spider','traveler','kilnbeast','ninja'].includes(id.split('-')[0])?frames:null);
    images[slot]=image; sources[source]++;
    slots[slot]={id,hash:record.hash,width:record.width,height:record.height,source,
      origin:CC0.has(id)?'external-cc0':'playmint',role:slot==='background_far'&&view==='top'?'ground':slot,
      ...(animated?{frames:animated,facingVerified:true}:{})};
  }));
  return {slots,images,sources};
}

export function loadEnemySheet(id) {
  return readLibrarySlots({enemy:id},null);
}
export async function loadRooftopArt() {
  const {slots,images,sources}=await readLibrarySlots(rooftopSlots,'top');
  return {
    dynamicAssetUrls:true, preloadedImages:images,
    assetMeta:{...rooftopMetadata,view:'topdown',visualProfile:'standard',slots,sources,
      cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]}}
  };
}

export async function buildAdvancedLibrary(config,prompt,{onProgress,cancelToken,interpret=interpretArt}={}) {
  const brief=await interpret(prompt,config.gameType);
  if(brief.missing.length) {
    const details=brief.missing.map(m=>m.role+' ('+m.subject+')').join(', ');
    const compatible=Object.entries(resolveArtSlots(brief)).filter(([,id])=>Object.hasOwn(records,id));
    throw Object.assign(Error('Missing compatible art: '+details+'. Your description is kept.'),{
      artMissing:true,jobs:missingArtJobs(brief),resolvedSlots:Object.fromEntries(compatible)
    });
  }
  onProgress?.('[ART] Resolving scenery, cast, terrain and props from local libraries.',78);
  const {slots,images,sources}=await readLibrarySlots(resolveArtSlots(brief),brief.view,cancelToken);
  const art={revision:2,brief,sources};
  return {preloadedImages:images,assetMeta:{...(brief.environment==='rooftop'?rooftopMetadata:{}),advancedWorld:art,view:brief.view==='top'?'topdown':'side',
    artFamily:'pixel',tags:[brief.environment],visualProfile:'advanced',slots},
    config:{...config,advancedLibraryRevision:2,artFamily:'pixel',sourcePrompt:prompt,dynamicAssetUrls:true,themeKey:brief.environment,secondaryThemeKey:brief.environment,quickStartWorld:null}};
}
export function currentLibraryEntry(entry,brief) {
  const art=entry?.assetMeta?.advancedWorld;
  if (art?.revision!==2 || brief.missing.length || art.brief?.mode!==brief.mode) return false;
  return Object.entries(resolveArtSlots(brief)).every(([slot,id])=>
    entry.images?.[slot]?.size>0 && entry.assetMeta.slots?.[slot]?.hash===records[id]?.hash);
}
