import { worldQualityProfile, validClip } from '../visualQuality/worldQuality.js';
import { universalWorldSlots } from './universalWorldContract.js';
export const WORLD_KEY='verdant-ruins-candidate-v1';
export const ROOT='/assets/catalog-retro-ruins/';
export const NATIVE_WORLD_KEY='native-mist-forest-v1';
export const NATIVE_ROOT='/assets/catalog-native-forest/';
export const OFFLINE_WORLD_KEYS=Object.freeze({illustrated:'offline-illustrated-v1',cinematic:'offline-cinematic-v1'});
const worldKeys=[WORLD_KEY,NATIVE_WORLD_KEY,...Object.values(OFFLINE_WORLD_KEYS)];
const familyFor=key=>Object.keys(OFFLINE_WORLD_KEYS).find(f=>OFFLINE_WORLD_KEYS[f]===key)||'retro';
const own=(o,k)=>Object.hasOwn(o||{},k);
export function catalogSlotSpecs(manifest,mode,variant='mistwood'){
  const family=familyFor(manifest?.worldKey);
  const profile=worldQualityProfile(mode,family);
  if(!profile?.playable||manifest?.version!==1||!worldKeys.includes(manifest.worldKey)||manifest.family!==family||manifest.status!=='candidate-not-approved')throw Error('Unknown library preview');
  const original=manifest.modes?.[mode];
  if(variant!=='mistwood'&&(manifest.worldKey!==NATIVE_WORLD_KEY||!own(manifest.variants,variant)||!own(manifest.variants[variant],mode)))throw Error('Unknown library variant');
  const map=original&&{...original,...(variant==='mistwood'?{}:manifest.variants[variant][mode])};
  const required=manifest.worldKey!==WORLD_KEY?universalWorldSlots(mode,family):[...profile.environment,...Object.keys(profile.roles),...profile.items,...(mode==='runner'?[]:['enemy_chaser','enemy_ranged'])];
  if(!map||required.some(slot=>!own(map,slot)))throw Error('Incomplete library world');
  return Object.fromEntries(Object.entries(map).map(([slot,key])=>{
    const actor=manifest.actors?.[key],rec=actor||manifest.world?.records?.[key];
    if(!rec||!/^[-_a-z0-9]+\.png$/.test(rec.path)||!Number.isInteger(rec.width)||!Number.isInteger(rec.height)||rec.width<=0||rec.height<=0||!/^\w{64}$/.test(rec.sha256))throw Error('Bad asset '+slot);
    const states=profile.roles[slot]||(slot.startsWith('enemy_')?profile.roles.enemy:null);
    const native=manifest.worldKey===NATIVE_WORLD_KEY;
    if(native&&rec.medium!=='native-pixel-2d')throw Error('Non-native art '+slot);
    if(family!=='retro'&&!['library-rendered-2d','library-composite-2d'].includes(rec.medium))throw Error('Unknown premium source medium '+slot);
    if(states&&(!actor||actor.view!==profile.view||actor.cols*actor.frameWidth!==actor.width||actor.rows*actor.frameHeight!==actor.height||!actor.idleBox||(native?(!validClip(actor,actor.clips?.run)||!validClip(actor,actor.clips?.idle,1)):states.some(state=>!validClip(actor,actor.clips?.[state])))))throw Error('Bad animation '+slot);
    if(native&&states&&mode==='shooter'&&['up','down','left','right'].some(d=>!validClip(actor,actor.directions?.[d]?.walk)||!validClip(actor,actor.directions?.[d]?.idle,1)))throw Error('Missing directional art '+slot);
    // New detail slots are optional for older complete packs. A dedicated
    // asset must identify its subject and camera before it can replace fallback art.
    if(slot==='exit'||slot.startsWith('surface_')){
      const kind=slot==='exit'?rec.kind:slot.slice('surface_'.length);
      if(actor||!kind||rec.kind!==kind||rec.family!==family||!rec.world||rec.view!==profile.view||rec.tileable!==(slot!=='exit'))throw Error('Incompatible contextual detail '+slot);
    }
    return [slot,{...rec,actor:!!actor}];
  }));
}
export function catalogActorSlot(texture,extra=false){
  return ({dyn_player:'player',dyn_enemy:'enemy',dyn_boss:'boss',dyn_boss_context:'boss',...(extra?{enemy_chaser:'enemy_chaser',enemy_ranged:'enemy_ranged'}:{})})[texture];
}
export function isCatalogWorldPreview(c){
  const study=c?.assetMeta?.styleStudy;
  if(study?.version===1&&study.status==='experimental-not-premium-approved'&&study.sourceWorldKey===NATIVE_WORLD_KEY&&study.sourceFamily==='retro'&&c.catalogWorldPreview===NATIVE_WORLD_KEY&&c.dynamicAssetUrls&&['platformer','runner'].includes(c.gameType)&&['illustrated','cinematic'].includes(c.artFamily)&&study.family===c.artFamily&&c.assetMeta?.catalogWorld?.status==='candidate-not-approved'){
    const required=universalWorldSlots(c.gameType,c.artFamily);
    return required.length>0&&required.every(slot=>{
      const im=c.preloadedImages?.[slot],m=c.assetMeta?.slots?.[slot],d=m?.styleDerivation;
      return im&&m?.medium==='source-vector-redraw-2d'&&m.family===c.artFamily&&d?.version===1&&d.sourceFamily==='retro'&&(im.naturalWidth||im.width)===m.width&&(im.naturalHeight||im.height)===m.height;
    });
  }
  if(!worldKeys.includes(c?.catalogWorldPreview)||!c.dynamicAssetUrls||c.artFamily!==familyFor(c.catalogWorldPreview)||c.assetMeta?.catalogWorld?.status!=='candidate-not-approved')return false;
  const family=familyFor(c.catalogWorldPreview),p=worldQualityProfile(c.gameType,family);if(!p?.playable)return false;
  const required=c.catalogWorldPreview!==WORLD_KEY?universalWorldSlots(c.gameType,family):[...p.environment,...Object.keys(p.roles),...p.items,...(c.gameType==='runner'?[]:['enemy_chaser','enemy_ranged'])];
  return required.every(slot=>{const img=c.preloadedImages?.[slot],m=c.assetMeta?.slots?.[slot];const completed=c.assetMeta?.libraryCompletion?.replaced?.includes(slot)&&['background_far','floor','platform','obstacle','collectible','projectile','cover','rim','surround','hazard'].includes(slot)&&m?.provider==='gemini'&&!m.dropped&&m.visualQuality?.status!=='invalid';return img&&(m?.provider==='catalog'||completed)&&(img.naturalWidth||img.width)===m.width&&(img.naturalHeight||img.height)===m.height;});
}
export function fitCatalogActor(actor,frames,target,topdown,player=false){
  if(!frames?.idleBox||!actor.body)return;
  if(topdown&&frames.directions){actor._nativeDirectional=true;actor._nativeAim=Number.isFinite(actor._nativeAim)?actor._nativeAim:-Math.PI/2;actor.setRotation(0);}
  const b=frames.idleBox,w=b.right-b.left,h=b.bottom-b.top;
  actor.setFrame(frames.idleFrameIndex);
  const scale=topdown?Math.min(1.35,target/Math.max(w,h)):target/h;
  actor.setScale(scale);
  if(topdown){const radius=Math.max(8,Math.min(24/scale,Math.min(w,h)*.55));actor.body.setCircle(radius,actor.width/2-radius,actor.height/2-radius);}
  else{if(player)actor.setOrigin(.5,1);const k=frames.sourceGeometry?.scale||1;const bw=Math.max(12,Math.round(w/k*.72))*k;actor.body.setSize(bw,h,false).setOffset((actor.width-bw)/2,b.bottom-h);}
}
const loadJSON=async (root,name)=>{const r=await fetch(root+name);if(!r.ok)throw Error('Cannot load '+name);return r.json();};
export async function loadCatalogWorld(mode,key=NATIVE_WORLD_KEY,variant='mistwood'){
  const family=familyFor(key);
  let manifest,world,actors;
  if(family!=='retro'){
    const root='/assets/catalog-offline/'+family+'/';
    const bundle=await loadJSON(root,'world.json');manifest=bundle.manifest;world=bundle.assets;
    const view=mode==='shooter'?'arena':'side';
    const roles=mode==='runner'?['player']:['player','enemy','boss'];
    actors=Object.assign({},...await Promise.all(roles.map(role=>loadJSON(root,view+'-'+role+'.png.json'))));
  }else{
    const root=key===NATIVE_WORLD_KEY?NATIVE_ROOT:ROOT;
    [manifest,world,actors]=await Promise.all([loadJSON(root,'manifest.json'),loadJSON(root,'world-assets.json'),loadJSON(root,mode==='shooter'?'arena-assets.json':'side-assets.json')]);
  }
  if(manifest.worldKey!==key)throw Error('Wrong preview art pack');
  const specs=catalogSlotSpecs(manifest,mode,variant);
  const images={},slots={};
  await Promise.all(Object.entries(specs).map(async([slot,record])=>{
    const encoded=(record.actor?actors:world)[record.path];
    if(typeof encoded!=='string')throw Error('Missing art: '+slot);
    if(globalThis.crypto?.subtle){const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==record.sha256)throw Error('Asset checksum mismatch: '+slot);}
    const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
    if(img.naturalWidth!==record.width||img.naturalHeight!==record.height)throw Error('Bad dimensions: '+slot);
    images[slot]=img;slots[slot]={provider:'catalog',medium:record.medium,sourceSha256:record.sha256,role:slot==='background_far'&&mode==='shooter'?'ground':slot,width:record.width,height:record.height,...((slot==='exit'||slot.startsWith('surface_'))?{kind:record.kind,family:record.family,world:record.world,view:record.view,tileable:record.tileable}:{}),...(record.actor?{frames:record,facingVerified:record.view==='side'}:{})};
  }));
  return {preloadedImages:images,assetMeta:{slots,catalogWorld:{worldKey:key,variant,status:manifest.status}}};
}

// Preserve aim math for normal sprites; directional 2D art does not rotate.
export const actorAim=actor=>actor?._nativeDirectional?actor._nativeAim:actor.rotation;
export function setActorAim(actor,angle){if(actor?._nativeDirectional){actor._nativeAim=angle;actor.setRotation(0);}else if(actor)actor.rotation=angle;}
