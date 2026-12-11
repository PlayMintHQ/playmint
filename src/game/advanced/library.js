import {regionalCities} from './regionalCities.js';
import {planLibraryFirst} from '../assetPipeline/libraryFirstResolver.js';
import {makeDecodedAssetCache} from '../assetPipeline/visualEngineLab.js';
import {worldTheme,sourceSettings} from '../assetPipeline/unifiedSourceLibrary.js';
import { actorSheetId,framesFor } from './actorLibrary.js';
import { rooftopSlots, rooftopBriefSlots, rooftopMetadata } from './rooftop.js';
import {readComponent} from './slotCache.js';
import records from './assets.json' with {type:'json'};
import { interpretArt, missingArtJobs } from './brief.js';
import { loadImage } from '../assetPipeline/postprocess.js';

const CC0 = new Set(['knight-side','ranger-top','skeleton-side','skeleton-top','coin','gem','stone-cover']);
export function resolveArtSlots(b) {
  const w=b.environment;
  if (w==='rooftop' && b.view==='top') return rooftopBriefSlots(b);
  const enemy=actorSheetId(b.enemy,b.view,w,'enemy') || b.enemy+'-'+b.view;
  return planLibraryFirst(b,{
    background_far:b.view==='top'?w+'-arena':w+'-sky',
    ...(b.view==='top'?{cover:regionalCities[w]?.cover || 'stone-cover'}:{background_mid:w+'-mid',background_near:w+'-near',floor:w+'-floor',platform:w+'-ledge'}),
    player:actorSheetId(b.player,b.view,w,'player') || b.player+'-'+b.view, enemy,
    obstacle:b.mode==='runner'?enemy:(b.view==='top' && regionalCities[w]?.arenaObstacle) || w+'-obstacle',
    projectile:'pulse', collectible:b.collectible, mote:'mote'
  });
}

// Content-addressed decoded-asset LRU from the Library First lab. Coalesce
// concurrent slot reads (Runner enemy/obstacle) and retry a failed decode.
const decoded=makeDecodedAssetCache();
const pending=new Map();
async function resolveImage(record) {
  const identity=record.hash;
  if(pending.has(identity))return {image:(await pending.get(identity)).image,source:'in-flight'};
  const load=async()=>{
    let source='cache';
    const image=await decoded.resolve(record,async()=>{
      const result=await readComponent(record,records);
      source=result.source;
      return loadImage(result.src);
    });
    return {image,source};
  };
  pending.set(identity,load());
  try{return await pending.get(identity);}
  finally{pending.delete(identity);}
}
export async function readLibrarySlots(ids,view,cancelToken) {
  const slots={},images={}, sources={cache:0,library:0,'in-flight':0};
  await Promise.all(Object.entries(ids).map(async ([slot,id])=>{
    const record=records[id];if(!record)throw Error('Missing library asset: '+id);
    const {image,source}=await resolveImage(record);
    if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
    const animated=framesFor(id);
    images[slot]=image; sources[source]++;
    slots[slot]={id,hash:record.hash,width:record.width,height:record.height,source,
      origin:CC0.has(id)||record.license==='CC0-1.0'?'external-cc0':'playmint',...(record.sourcePack?{sourcePack:record.sourcePack}: {}),
      ...(record.view?{perspective:record.view}:{}),...(record.derivedFrom?{derivedFrom:record.derivedFrom}:{}),
      ...(record.cropAnchorX!=null?{cropAnchorX:record.cropAnchorX}:{}),role:slot==='background_far'&&view==='top'?'ground':slot,
      ...(animated?{frames:animated,facingVerified:true}:{})};
  }));
  return {slots,images,sources};
}

export async function loadActorSheet(id) {
  return (await resolveImage(records[id])).image;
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
    const compatible=Object.entries(sourceSettings[brief.environment] && !sourceSettings[brief.environment].modes.includes(brief.mode)?{}:resolveArtSlots(brief)).filter(([,id])=>Object.hasOwn(records,id));
    throw Object.assign(Error('Missing compatible art: '+details+'. Your description is kept.'),{
      artMissing:true,jobs:missingArtJobs(brief),resolvedSlots:Object.fromEntries(compatible)
    });
  }
  onProgress?.('[ART] Resolving scenery, cast, terrain and props from local libraries.',78);
  const {slots,images,sources}=await readLibrarySlots(resolveArtSlots(brief),brief.view,cancelToken);
  const art={revision:2,brief,sources};
  return {preloadedImages:images,assetMeta:{...(brief.environment==='rooftop'?rooftopMetadata:{}),advancedWorld:art,view:brief.view==='top'?'topdown':'side',
    artFamily:'pixel',tags:[brief.environment],visualProfile:'advanced',slots},
    config:{...config,advancedLibraryRevision:2,artFamily:'pixel',sourcePrompt:prompt,dynamicAssetUrls:true,themeKey:worldTheme(brief.environment),secondaryThemeKey:worldTheme(brief.environment),quickStartWorld:null}};
}
export function currentLibraryEntry(entry,brief) {
  const art=entry?.assetMeta?.advancedWorld;
  if (art?.revision!==2 || brief.missing.length || art.brief?.mode!==brief.mode) return false;
  const required=resolveArtSlots(brief);
  return Object.keys(required).length===Object.keys(entry.assetMeta.slots || {}).length && Object.entries(required).every(([slot,id])=>
    entry.images?.[slot]?.size>0 && entry.assetMeta.slots?.[slot]?.hash===records[id]?.hash);
}
