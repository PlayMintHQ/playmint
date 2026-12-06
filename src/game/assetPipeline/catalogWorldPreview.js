import { worldQualityProfile, validClip } from '../visualQuality/worldQuality.js';
export const WORLD_KEY='verdant-ruins-candidate-v1';
export const ROOT='/assets/catalog-retro-ruins/';
const own=(o,k)=>Object.hasOwn(o||{},k);
export function catalogSlotSpecs(manifest,mode){
  const profile=worldQualityProfile(mode,'retro');
  if(!profile?.playable||manifest?.version!==1||manifest.worldKey!==WORLD_KEY||manifest.family!=='retro'||manifest.status!=='candidate-not-approved')throw Error('Unknown library preview');
  const map=manifest.modes?.[mode];
  const required=[...profile.environment,...Object.keys(profile.roles),...profile.items,...(mode==='runner'?[]:['enemy_chaser','enemy_ranged'])];
  if(!map||required.some(slot=>!own(map,slot)))throw Error('Incomplete library world');
  return Object.fromEntries(Object.entries(map).map(([slot,key])=>{
    const actor=manifest.actors?.[key],rec=actor||manifest.world?.records?.[key];
    if(!rec||!/^[-_a-z0-9]+\.png$/.test(rec.path)||!Number.isInteger(rec.width)||!Number.isInteger(rec.height)||rec.width<=0||rec.height<=0||!/^\w{64}$/.test(rec.sha256))throw Error('Bad asset '+slot);
    const states=profile.roles[slot]||(slot.startsWith('enemy_')?profile.roles.enemy:null);
    if(states&&(!actor||actor.view!==profile.view||actor.cols*actor.frameWidth!==actor.width||actor.rows*actor.frameHeight!==actor.height||!actor.idleBox||states.some(state=>!validClip(actor,actor.clips?.[state]))))throw Error('Bad animation '+slot);
    return [slot,{...rec,actor:!!actor}];
  }));
}
export function catalogActorSlot(texture,extra=false){
  return ({dyn_player:'player',dyn_enemy:'enemy',dyn_boss:'boss',dyn_boss_context:'boss',...(extra?{enemy_chaser:'enemy_chaser',enemy_ranged:'enemy_ranged'}:{})})[texture];
}
export function isCatalogWorldPreview(c){
  if(c?.catalogWorldPreview!==WORLD_KEY||!c.dynamicAssetUrls||c.artFamily!=='retro'||c.assetMeta?.catalogWorld?.status!=='candidate-not-approved')return false;
  const p=worldQualityProfile(c.gameType,'retro');if(!p?.playable)return false;
  const required=[...p.environment,...Object.keys(p.roles),...p.items,...(c.gameType==='runner'?[]:['enemy_chaser','enemy_ranged'])];
  return required.every(slot=>{const img=c.preloadedImages?.[slot],m=c.assetMeta?.slots?.[slot];return img&&m?.provider==='catalog'&&(img.naturalWidth||img.width)===m.width&&(img.naturalHeight||img.height)===m.height;});
}
export function fitCatalogActor(actor,frames,target,topdown,player=false){
  if(!frames?.idleBox||!actor.body)return;
  const b=frames.idleBox,w=b.right-b.left,h=b.bottom-b.top;
  actor.setFrame(frames.idleFrameIndex);
  const scale=topdown?Math.min(1.35,target/Math.max(w,h)):target/h;
  actor.setScale(scale);
  if(topdown){const radius=Math.max(8,Math.min(24/scale,Math.min(w,h)*.55));actor.body.setCircle(radius,actor.width/2-radius,actor.height/2-radius);}
  else{if(player)actor.setOrigin(.5,1);const bw=Math.max(12,Math.round(w*.72));actor.body.setSize(bw,h,false).setOffset((actor.width-bw)/2,b.bottom-h);}
}
const loadJSON=async name=>{const r=await fetch(ROOT+name);if(!r.ok)throw Error('Cannot load '+name);return r.json();};
export async function loadCatalogWorld(mode){
  const [manifest,world,actors]=await Promise.all([loadJSON('manifest.json'),loadJSON('world-assets.json'),loadJSON(mode==='shooter'?'arena-assets.json':'side-assets.json')]);
  const specs=catalogSlotSpecs(manifest,mode);
  const images={},slots={};
  await Promise.all(Object.entries(specs).map(async([slot,record])=>{
    const encoded=(record.actor?actors:world)[record.path];
    if(typeof encoded!=='string')throw Error('Missing art: '+slot);
    if(globalThis.crypto?.subtle){const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==record.sha256)throw Error('Asset checksum mismatch: '+slot);}
    const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
    if(img.naturalWidth!==record.width||img.naturalHeight!==record.height)throw Error('Bad dimensions: '+slot);
    images[slot]=img;slots[slot]={provider:'catalog',role:slot==='background_far'&&mode==='shooter'?'ground':slot,width:record.width,height:record.height,...(record.actor?{frames:record,facingVerified:record.view==='side'}:{})};
  }));
  return {preloadedImages:images,assetMeta:{slots,catalogWorld:{worldKey:WORLD_KEY,status:manifest.status}}};
}
