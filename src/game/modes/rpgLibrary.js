import {buildAuthoredRpgSet} from './rpgAuthoredArt.js';
function actorOK(r){const f=r?.frames||r;return r?.view==='topdown'&&Number.isInteger(f.frameWidth)&&Number.isInteger(f.frameHeight)&&f.cols*f.frameWidth===r.width&&f.rows*f.frameHeight===r.height&&Array.isArray(f.clips?.run)&&Array.isArray(f.clips?.idle);}
export function pickRpgActors(plan,records){
 const sci=['city','space'].includes(plan.regions?.[0]);
 const mage=records.find(r=>r.id==='mage-topdown-directional'&&actorOK(r));
 const robot=records.find(r=>r.id==='ual-robot-topdown'&&actorOK(r));
 return {hero:plan.role==='mage'&&!sci?mage:null,npc:!sci?mage:null,enemy:sci?robot:null,boss:sci&&plan.bossKind==='robot'?robot:null};
}
// User's curated PlayMint source library. Preserve native PNG bytes.
const BANK='/assets/contextual-variants/environment-bank.json',DETAIL='/assets/source-detail-library/retro.json',ADV='/assets/contextual-variants/advanced-actors.json';
const files=new Map();
async function read(path){if(!files.has(path))files.set(path,fetch(path).then(r=>{if(!r.ok)throw Error(path);return r.json()}).catch(e=>{files.delete(path);throw e}));return files.get(path);}
const slots={baobab:3982,baobab2:345308,acacia:883064,acacia2:10395,grass:904541,grass2:493,hut:235979,hut2:322915,hut3:2610,cottage:1035278,cottage2:376368,cabin:75642,cabin2:375282,rock:326778,slate:1119613,palm:384045,palm2:2751,pyramid:1060662,sandstone:437096,sandstone2:3436,sand:442699,sand2:961045,cactus:720516,cactus2:23294,termite:8792,gate:470075,gate2:1964,templeGate:1050616,templeGate2:102247};
async function native(record,bytes=record.png){
 const raw=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 if(sha256!==record.sha256)throw Error('Native asset checksum mismatch: '+record.id);
 const image=new Image();image.src='data:image/png;base64,'+bytes;await image.decode();
 if(record.width&&record.width!==image.naturalWidth||record.height&&record.height!==image.naturalHeight)throw Error('Native dimensions mismatch');
 return {image,rec:{...record,width:image.naturalWidth,height:image.naturalHeight},qualification:'playmint-native-library'};
}
async function nativeFile(path,id){
 const response=await fetch(path);if(!response.ok)throw Error(path);
 const data=await response.arrayBuffer(),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
 const image=new Image(),url=URL.createObjectURL(new Blob([data],{type:'image/png'}));try{image.src=url;await image.decode();}finally{URL.revokeObjectURL(url);}
 return {image,rec:{id,sha256,width:image.naturalWidth,height:image.naturalHeight},qualification:'playmint-native-library'};
}
async function buildNativeSet(plan,set){
 const [bank,detail,advanced,manifest,world]=await Promise.all([read(BANK),read(DETAIL),read(ADV),read('/assets/catalog-retro-ruins/manifest.json'),read('/assets/catalog-retro-ruins/world-assets.json')]);
 const props={},grounds={},actors={...set.actors},report=[],missing=[];
 const add=(group,slot,a)=>{group[slot]=a;report.push({slot,id:a.rec.id||a.rec.path,qualification:a.qualification});};
 const records=new Map(bank.records.map(r=>[r.id,r]));
 const selected=Object.entries(slots);
 const loaded=Object.fromEntries(await Promise.all(selected.map(async ([slot,id])=>[slot,await native(records.get(id))])));
 const crystal=await native(detail.records.find(r=>r.id==='12a73a337bf9cfcb-retro-topdown-collectible'));
 const fire=await native(detail.records.find(r=>r.kind==='fire'&&r.view==='topdown'));
 const ruins=await native(manifest.world.records.arena_floor,world[manifest.world.records.arena_floor.path]);
 const grass=await nativeFile('/assets/themes/forest/ground_tile.png','forest-ground-tile');
 const winter=await read('/assets/expanded-worlds/retro-winter.json'),snow=await native(winter.records.arena_floor);
 for(const biome of new Set(plan.regions)){
  for(const key of Object.keys(set.props).filter(k=>k.startsWith(biome+':'))){
   const slot=key.split(':')[1];if(slot==='collectible')add(props,key,crystal);
   else if(loaded[slot])add(props,key,loaded[slot]);
   else{props[key]=set.props[key];missing.push(key);}
  }
  if(biome==='forest'||biome==='water')add(grounds,biome,grass);
  else if(biome==='ruins')add(grounds,biome,ruins);
  else if(biome==='ice')add(grounds,biome,snow);
  else {grounds[biome]=set.grounds[biome];missing.push('ground:'+biome);}
 }
 if(plan.role==='mage'){const mage=advanced.records.find(r=>r.id==='mage-topdown-directional');add(actors,'hero',await native(mage));}
 for(const slot of Object.keys(set.actors))if(!report.some(r=>r.slot===slot))missing.push('actor:'+slot);
 for(const key of Object.keys(set.props).filter(k=>k.startsWith('fx:'))){if(key==='fx:fire')add(props,key,fire);else{props[key]=set.props[key];missing.push(key);}}
 return {actors,props,grounds,report,missing};
}
const ready=new Map();
const keyFor=c=>JSON.stringify([c.sourcePrompt,c.rpg?.regions,c.rpg?.role,c.rpg?.bossKind,'native-library-v1']);
export const getRpgLibrary=c=>ready.get(keyFor(c));
export async function prepareRpgLibrary(config,onProgress){
 const key=keyFor(config);if(ready.has(key))return ready.get(key);
 const p={...(config.rpg||{role:'warrior',regions:[config.themeKey||'forest'],bossKind:'champion',enemy:'Sentinel'}),art:'retro'};
 onProgress?.('[RPG] Building one coherent 16-bit world',78);
 const set=await buildAuthoredRpgSet(p);
 if(!set)throw Error('This RPG scenario is not supported by the unified art set.');
 const curated=await buildNativeSet(p,set);
 const result={art:'retro',actors:curated.actors,grounds:curated.grounds,props:curated.props,aiProps:{},harmony:{directionId:'playmint-native-preview-v1',palettes:set.palettes,authored:true,native:true},report:{library:curated.report,fallback:curated.missing.map(slot=>({slot,reason:'Native matching asset not yet located; previous original art retained'})),providerCalls:0,harmony:'native-library-partial',aiPack:'not-used'}};
 ready.set(key,result);onProgress?.('[RPG] Native PlayMint library preview ready',95);return result;
}
export function installRpgLibrary(scene,library){
 if(!library)throw Error('RPG art set must be prepared before starting.');
 const out={art:library.art||'retro',actors:{},grounds:{},props:{},aiProps:{},harmony:library.harmony||null};
 for(const [group,slots] of Object.entries({actors:library.actors,grounds:library.grounds,props:library.props,aiProps:library.aiProps||{}})){
  for(const [slot,a] of Object.entries(slots)){
   const key='pm-rpg-'+group+'-'+slot+'-'+a.rec.sha256.slice(0,12);
   const frames=a.rec.frames||(group==='actors'?a.rec:null);
   if(!scene.textures.exists(key)){if(frames)scene.textures.addSpriteSheet(key,a.image,{frameWidth:frames.frameWidth,frameHeight:frames.frameHeight});else if(group==='aiProps'||a.image instanceof HTMLCanvasElement)scene.textures.addCanvas(key,a.image);else scene.textures.addImage(key,a.image);}
   if(group==='props'&&a.qualification==='environment-bank-preview-decoration')scene.textures.get(key).setFilter(1);
   if(group==='actors'||group==='aiProps'||library.harmony)scene.textures.get(key).setFilter(library.art==='retro'?1:0);
   out[group][slot]={key,frames,qualification:a.qualification};
  }
 }
 return out;
}
export function setRpgActor(sprite,a,target,tint){
 if(!a)return false;
 const f=a.frames,b=f.idleBox;
 sprite.setTexture(a.key,f.idleFrameIndex).setRotation(0).setScale(target/Math.max(b.right-b.left,b.bottom-b.top)).setTint(tint||0xffffff);
 if(sprite.body){const r=Math.max(8,Math.min(17,Math.min(b.right-b.left,b.bottom-b.top)*.4));sprite.body.setCircle(r,(b.left+b.right)/2-r,(b.top+b.bottom)/2-r);}
 sprite._rpgArt=a;sprite._rpgDir='down';return true;
}
export function poseRpg(sprite,vx,vy,time,state){
 const a=sprite?._rpgArt;if(!a)return false;
 const f=a.frames,dir=Math.abs(vx)>Math.abs(vy)?(vx<0?'left':'right'):Math.abs(vy)>.01?(vy<0?'up':'down'):sprite._rpgDir||'down';
 if(Math.hypot(vx,vy)>.01)sprite._rpgDir=dir;
 const moving=Math.hypot(vx,vy)>.01;
 const action=state||(sprite._rpgAttackUntil>time?'attack':moving?'walk':'idle');
 const clip=(f.directions?.[dir]||f.clips)?.[action]||f.clips?.[action]||f.clips?.idle;
 if(clip?.length){const frame=clip[Math.floor(time/115)%clip.length];if(sprite.frame?.name!==frame)sprite.setFrame(frame);}
 if(f.directions)sprite.setRotation(0);else if(moving)sprite.setRotation(Math.atan2(vy,vx));
 return true;
}
