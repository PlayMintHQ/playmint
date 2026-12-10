// Staging-only source reuse. Source candidates are not a commercial art approval.
// Do not let a world pack replace the prompt; extract compatible individual slots.
import {contextualVariantNeeds,chooseContextualVariant} from './contextualVariants.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {worldQualityProfile,modeLootSlots} from '../visualQuality/worldQuality.js';
import {catalogSlotSpecs,NATIVE_WORLD_KEY,OFFLINE_WORLD_KEYS} from './catalogWorldPreview.js';
import {resolveAtlasPickupSource,resolveAtlasCreatureObstacle} from './fullPixelAtlas.js';
import {resolveNativeActorSlots,explicitActorSubjects} from './sourceActorLibrary.js';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const hashOk=s=>/^[a-f0-9]{64}$/.test(s||'');
const checkCancel=t=>{if(t?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
const paths=new Map();
async function read(path,fetcher){
 if(!paths.has(path))paths.set(path,(async()=>{const r=await fetcher(path);if(!r.ok)throw Error('Missing source index');return r.json();})().catch(e=>{paths.delete(path);throw e;}));
 return paths.get(path);
}
async function decode(encoded,record){
 if(typeof encoded!=='string'||!hashOk(record.sha256)||!globalThis.crypto?.subtle)throw Error('Unverified image');
 const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==record.sha256)throw Error('Source checksum mismatch');
 const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
 return image;
}
const slotKey=s=>s==='player_sheet'?'player':s;
// Native pixel icons legitimately use 7–9 pixel grids. Enlarge by an
// integer factor only; preserve every original pixel and transparent edge.
export function nativeIconScale(record,slot,family){
 if(family!=='retro'||record.medium!=='native-pixel-2d'||!slot.startsWith('loot_')||record.actor||record.frames)return 1;
 const {width:w,height:h}=record;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<4||h<4||w>128||h>128)return 1;
 return Math.max(1,Math.ceil(64/Math.min(w,h)));
}
async function scalePixelIcon(image,factor){
 if(factor===1)return image;
 const canvas=document.createElement('canvas');
 canvas.width=(image.naturalWidth||image.width)*factor;
 canvas.height=(image.naturalHeight||image.height)*factor;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const result=new Image();result.src=canvas.toDataURL('image/png');await result.decode();return result;
}
// The explicit reward appearance wins; avoid even a neutral default on a
// prompt that describes a special reward, weapon, chest, color or power-up.
export function genericRewardAllowed(slot,prompt){
 const p=norm(prompt);
 if(!slot.startsWith('loot_'))return false;
 if(/\b(?:custom|specific|personalised|personalized|personnalis\w*|specifi\w*|unique)\s+(?:loot|butin|rewards?|recompens\w*|treasure|tresor\w*|bonus|power\s*ups?|upgrade\w*|amelioration\w*)\b/.test(p))return false;
 if(slot.startsWith('loot_chest')&&/\b(?:chest\w*|coffre\w*|coffer\w*|treasure box\w*|treasure case\w*|malle\w*|sarcophag\w*)\b/.test(p))return false;
 const role={
  loot_heart:/\b(?:heart\w*|coeur\w*|heal\w*|soin\w*)\b/,
  loot_shield:/\b(?:shield\w*|bouclier\w*)\b/,
  loot_melee:/\b(?:sword\w*|epee\w*|weapon\w*|arme\w*|blade\w*|lame\w*)\b/,
  loot_gem:/\b(?:gem\w*|gemm\w*|crystal\w*|crist\w*|diamond\w*|diamant\w*)\b/,
  loot_magnet:/\b(?:magnet\w*|aimant\w*)\b/,
  loot_double:/\b(?:double|twice|deux)\b/,
  loot_triple:/\b(?:triple|three|trois)\b/,
  loot_rapid:/\b(?:rapid\w*|fast\w*|rapide\w*)\b/,
  loot_pierce:/\b(?:pierc\w*|perfor\w*)\b/
 }[slot];
 return !role?.test(p);
}
export const nativeChestWorlds=Object.freeze(['forest','default','future','ice','lava','desert','egypt','ocean','japan','sahel']);
export function sourceRewardWorld(family,world){
 return family==='retro'&&nativeChestWorlds.includes(world)||family==='illustrated'&&['forest','fantasy'].includes(world)||family==='cinematic'&&['future','space'].includes(world);
}
export function exactVariantPhrase(need){
 const p=norm(need.subjectPhrase);
 if(!p)return false;
 const cleaned=p.replace(/^(?:(?:a|an|the|some|un|une|des|du|de|les|le|la)\s+)+/,'');
 return need.terms.some(t=>norm(t)===cleaned||norm(t)+'s'===cleaned);
}
async function neutralPack(family,mode,fetcher){
 if(family==='retro'){
  const root='/assets/catalog-native-forest/';
  const [manifest,assets]=await Promise.all([read(root+'manifest.json',fetcher),read(root+'world-assets.json',fetcher)]);
  return {specs:catalogSlotSpecs(manifest,mode),assets,key:NATIVE_WORLD_KEY,chestVariants:manifest.chestVariants,records:manifest.world?.records};
 }
 const key=OFFLINE_WORLD_KEYS[family];if(!key)return null;
 const bundle=await read('/assets/catalog-offline/'+family+'/world.json',fetcher);
 if(bundle.manifest?.worldKey!==key)return null;
 return {specs:catalogSlotSpecs(bundle.manifest,mode),assets:bundle.assets,key};
}
export function authoredChestPair(pack,world){
 const slots=['loot_chest','loot_chest_open'];
 const variant=pack?.chestVariants?.[world];
 const records=slots.map(slot=>pack?.records?.[variant?.[slot]]);
 if(!records.every((r,i)=>r?.origin==='original-pixel-art'&&r.artReview==='pending'&&r.family==='retro'&&r.world===world&&r.role===slots[i]&&r.view==='neutral'&&r.medium==='native-pixel-2d'&&r.width===24&&r.height===24&&r.pairId==='original-chest-v2-'+world&&hashOk(r.sha256)&&typeof pack.assets?.[r.path]==='string')||records[0].sha256===records[1].sha256)return null;
 return Object.fromEntries(slots.map((slot,i)=>[slot,records[i]]));
}
export async function resolveUnifiedSourceSlots({config,direction,prompt,requested,occupied=[],cancelToken,fetcher=globalThis.fetch,decoder=decode,scaleIcon=scalePixelIcon,loadNeutral=neutralPack,variantRecords,atlasPickup=resolveAtlasPickupSource}){
 const images={},meta={},selected=[];
 const finish=()=>({images,meta,reused:Object.keys(images),selected,reviewOnly:true});
 const profile=worldQualityProfile(config.gameType,direction?.family);
 if(!profile?.playable||direction.view!==profile.view)return finish();
 const family=direction.family,{world}=contextualWorld({...config,sourcePrompt:prompt},direction);
 const missing=new Set(requested.map(slotKey).filter(s=>!occupied.includes(s)));
 const add=async(slot,record,encoded,source)=>{
  if(!missing.has(slot)||images[slot]||record.actor||record.frames||!hashOk(record.sha256))return;
  checkCancel(cancelToken);
  let image=await decoder(encoded,record);
  if((image.naturalWidth||image.width)!==record.width||(image.naturalHeight||image.height)!==record.height)return;
  const factor=nativeIconScale(record,slot,family);
  if(factor>1)image=await scaleIcon(image,factor);
  const width=record.width*factor,height=record.height*factor;
  if((image.naturalWidth||image.width)!==width||(image.naturalHeight||image.height)!==height||width<16||height<16)return;
  checkCancel(cancelToken);
  images[slot]=image;meta[slot]={provider:'catalog',source:'catalog',previewSourceOnly:true,qualification:'source-candidate-staging-review',role:slot,family,world,view:source.view||'neutral',width,height,medium:record.medium,sourceSha256:record.sha256,librarySource:source,visualQuality:{status:'source-verified'},...(factor>1?{sourceGeometry:{width:record.width,height:record.height,scale:factor,method:'nearest-neighbor'}}:{})};
  selected.push({slot,id:record.id||record.path,source:source.index});
 };
 const safe=async(work)=>{try{await work();}catch(e){if(e?.cancelled||cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});}};
 // Animated actors have a separate source contract. The static add() guard
 // remains appropriate for props but must not exclude original animation sheets.
 if(family==='retro'&&direction.view==='side')await safe(async()=>{
  const cast=await resolveNativeActorSlots({config:{...config,artFamily:family},prompt,requested,occupied:[...occupied,...Object.keys(images)],fetcher,cancelToken});
  for(const [role,image] of Object.entries(cast.images)){
   if(!missing.has(role)||images[role])continue;
   images[role]=image;meta[role]={...cast.meta[role],world};selected.push(cast.selected.find(r=>r.slot===role));
  }
 });
 // Use actual static slots from a compatible existing source pack, not its
 // unrelated environment or cast. Do not fetch/decode any unused actor.
 {
  // Neutral default function icons can follow the same visual family across
  // worlds. Chests are a material-specific pair: require the matching world.
  const rewards=[...modeLootSlots(config.gameType),...(sourceRewardWorld(family,world)?['loot_chest','loot_chest_open']:[])].filter(s=>missing.has(s)&&genericRewardAllowed(s,prompt));
  if(rewards.length)await safe(async()=>{
   const pack=await loadNeutral(family,config.gameType,fetcher);if(!pack)return;
   const chestPair=family==='retro'?authoredChestPair(pack,world):null;
   for(const slot of rewards){
    const chest=slot==='loot_chest'||slot==='loot_chest_open';
    // Never combine a new pair with only one previously occupied state.
    if(chest&&(!rewards.includes('loot_chest')||!rewards.includes('loot_chest_open')))continue;
    const r=chest&&family==='retro'?(chestPair?.[slot]||(world==='forest'?pack.specs[slot]:null)):pack.specs[slot];
    if(!r)continue;
    await safe(()=>add(slot,r,pack.assets[r.path],{index:pack.key,view:'neutral',...(chestPair&&chest?{pairId:r.pairId,materialWorld:world,origin:r.origin}:{})}));
   }
   if(!!images.loot_chest!==!!images.loot_chest_open){
    for(const slot of ['loot_chest','loot_chest_open']){delete images[slot];delete meta[slot];const i=selected.findIndex(r=>r.slot===slot);if(i>=0)selected.splice(i,1);}
   }
  });
 }
 // Exact named props from contextual libraries. No inferred extra object,
 // unsupported modifier or actor is substituted. Arena cover has a separate
 // material-texture contract and is not interchangeable with object art.
 const needs=contextualVariantNeeds({...config,artFamily:family,sourcePrompt:prompt,preloadedImages:Object.fromEntries([...missing].map(s=>[s,true])),assetMeta:{visualQuality:{direction}}},prompt)
  .filter(n=>['obstacle','collectible'].includes(n.slot)&&exactVariantPhrase(n)&&missing.has(n.slot)&&!images[n.slot]);
 if(needs.length)await safe(async()=>{
  const records=variantRecords??(await read('/assets/contextual-variants/props.json',fetcher)).records;
  for(const need of needs){
   const rec=chooseContextualVariant(records,need,profile);
   if(rec)await safe(()=>add(need.slot,rec,rec.png,{index:'contextual-variants/props.json',view:rec.view,source:rec.source}));
  }
 });
 // A named creature in Runner has the obstacle role, not the enemy sheet
 // role. Preserve its identity and use the existing static collider contract.
 if(family==='retro'&&direction.view==='side'&&config.gameType==='runner'&&missing.has('obstacle')&&!images.obstacle){
  const subject=explicitActorSubjects(prompt,config.gameType).obstacle;
  if(subject)await safe(async()=>{const match=await resolveAtlasCreatureObstacle(subject,{fetcher,cancelToken});if(match)await add('obstacle',match.record,match.encoded,match.source);});
 }
 // The full imported atlas is available to free prompts, not only to
 // curated world previews. Strict explicit pickup matching stays review-only.
 if(family==='retro'&&missing.has('collectible')&&!images.collectible&&/\b(?:collect(?:s|ing)?|pick up|pickup[s]?|ramasse(?:r|s|nt)?|collecte(?:r|s|nt)?|recupere(?:r|s|nt)?)\b/.test(norm(prompt)))await safe(async()=>{
  const match=await atlasPickup(prompt,{fetcher,cancelToken});
  if(match)await add('collectible',match.record,match.encoded,match.source);
 });
 checkCancel(cancelToken);
 return finish();
}
