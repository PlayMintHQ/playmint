// Staging-only source reuse. Source candidates are not a commercial art approval.
// Do not let a world pack replace the prompt; extract compatible individual slots.
import {contextualVariantNeeds,chooseContextualVariant} from './contextualVariants.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {worldQualityProfile,modeLootSlots} from '../visualQuality/worldQuality.js';
import {catalogSlotSpecs,NATIVE_WORLD_KEY,OFFLINE_WORLD_KEYS} from './catalogWorldPreview.js';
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
// The explicit reward appearance wins; avoid even a neutral default on a
// prompt that describes a special reward, weapon, chest, color or power-up.
export function genericRewardAllowed(slot,prompt){
 const p=norm(prompt);
 if(!slot.startsWith('loot_'))return false;
 if(/\b(?:custom|specific|personalised|personalized|personnalis\w*|specifi\w*|unique)\s+(?:loot|butin|rewards?|recompens\w*|treasure|tresor\w*|bonus|power\s*ups?|upgrade\w*|amelioration\w*)\b/.test(p))return false;
 if(slot.startsWith('loot_chest')&&/\b(?:chest\w*|coffre\w*)\b/.test(p))return false;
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
export function sourceRewardWorld(family,world){
 return family==='retro'&&world==='forest'||family==='illustrated'&&['forest','fantasy'].includes(world)||family==='cinematic'&&['future','space'].includes(world);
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
  return {specs:catalogSlotSpecs(manifest,mode),assets,key:NATIVE_WORLD_KEY};
 }
 const key=OFFLINE_WORLD_KEYS[family];if(!key)return null;
 const bundle=await read('/assets/catalog-offline/'+family+'/world.json',fetcher);
 if(bundle.manifest?.worldKey!==key)return null;
 return {specs:catalogSlotSpecs(bundle.manifest,mode),assets:bundle.assets,key};
}
export async function resolveUnifiedSourceSlots({config,direction,prompt,requested,occupied=[],cancelToken,fetcher=globalThis.fetch,decoder=decode,loadNeutral=neutralPack,variantRecords}){
 const images={},meta={},selected=[];
 const finish=()=>({images,meta,reused:Object.keys(images),selected,reviewOnly:true});
 const profile=worldQualityProfile(config.gameType,direction?.family);
 if(!profile?.playable||direction.view!==profile.view)return finish();
 const family=direction.family,{world}=contextualWorld({...config,sourcePrompt:prompt},direction);
 const missing=new Set(requested.map(slotKey).filter(s=>!occupied.includes(s)));
 const add=async(slot,record,encoded,source)=>{
  if(!missing.has(slot)||images[slot]||record.actor||record.frames||!hashOk(record.sha256))return;
  checkCancel(cancelToken);
  const image=await decoder(encoded,record);
  if((image.naturalWidth||image.width)!==record.width||(image.naturalHeight||image.height)!==record.height||record.width<16||record.height<16)return;
  checkCancel(cancelToken);
  images[slot]=image;meta[slot]={provider:'catalog',source:'catalog',previewSourceOnly:true,qualification:'source-candidate-staging-review',role:slot,family,world,view:source.view||'neutral',width:record.width,height:record.height,medium:record.medium,sourceSha256:record.sha256,librarySource:source,visualQuality:{status:'source-verified'}};
  selected.push({slot,id:record.id||record.path,source:source.index});
 };
 const safe=async(work)=>{try{await work();}catch(e){if(e?.cancelled||cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});}};
 // Use actual static slots from a compatible existing source pack, not its
 // unrelated environment or cast. Do not fetch/decode any unused actor.
 {
  // Neutral default function icons can follow the same visual family across
  // worlds. Chests are a material-specific pair: require the matching world.
  const rewards=[...modeLootSlots(config.gameType),...(sourceRewardWorld(family,world)?['loot_chest','loot_chest_open']:[])].filter(s=>missing.has(s)&&genericRewardAllowed(s,prompt));
  if(rewards.length)await safe(async()=>{
   const pack=await loadNeutral(family,config.gameType,fetcher);if(!pack)return;
   for(const slot of rewards){
    const r=pack.specs[slot];if(!r)continue;
    await safe(()=>add(slot,r,pack.assets[r.path],{index:pack.key,view:'neutral'}));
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
 checkCancel(cancelToken);
 return finish();
}
