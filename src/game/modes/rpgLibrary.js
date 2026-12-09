import {buildAuthoredRpgSet} from './rpgAuthoredArt.js';
import {loadRpgHarmony} from './rpgHarmony.js';
import {loadRpgAiPack} from './rpgAiPack.js';
// RPG adapter for PlayMint's pinned contextual source library.
// Asset bytes and source manifests come from feat/contextual-world-details.
// No provider calls; no remote Blob mutations.
const bundles=new Map(), ready=new Map();
async function json(path){if(!bundles.has(path))bundles.set(path,fetch('/assets/'+path).then(async r=>{if(!r.ok)throw Error('Library unavailable: '+path);return r.json();}).catch(e=>{bundles.delete(path);throw e;}));return bundles.get(path);}
async function decode(rec,png){
 if(!rec||typeof png!=='string'||!/^([a-f0-9]{64})$/.test(rec.sha256||'')||!globalThis.crypto?.subtle)throw Error('Missing integrity metadata');
 const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==rec.sha256)throw Error('Library checksum mismatch');
 const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
 if(image.naturalWidth!==rec.width||image.naturalHeight!==rec.height)throw Error('Library dimensions mismatch');
 return {image,rec};
}
function actorOK(r){const f=r?.frames||r;return r?.view==='topdown'&&Number.isInteger(f.frameWidth)&&Number.isInteger(f.frameHeight)&&f.cols*f.frameWidth===r.width&&f.rows*f.frameHeight===r.height&&Array.isArray(f.clips?.run)&&Array.isArray(f.clips?.idle);}
export function pickRpgActors(plan,records){
 const sci=['city','space'].includes(plan.regions?.[0]);
 const mage=records.find(r=>r.id==='mage-topdown-directional'&&actorOK(r));
 const robot=records.find(r=>r.id==='ual-robot-topdown'&&actorOK(r));
 return {hero:plan.role==='mage'&&!sci?mage:null,npc:!sci?mage:null,enemy:sci?robot:null,boss:sci&&plan.bossKind==='robot'?robot:null};
}
const keyFor=c=>JSON.stringify([c.sourcePrompt,c.rpg?.regions,c.rpg?.role,c.rpg?.bossKind,c.rpg?.art]);
export const getRpgLibrary=c=>ready.get(keyFor(c));
export async function prepareRpgLibrary(config,onProgress){
 const key=keyFor(config);if(ready.has(key))return ready.get(key);
 const p=config.rpg||{role:'warrior',regions:[config.themeKey||'forest'],bossKind:'champion'};
 const result={art:p.art||'retro',actors:{},grounds:{},props:{},aiProps:{},report:{library:[],fallback:[],providerCalls:0,aiPack:'not-available'}};
 const add=async(group,slot,record,png,qualification='compatible-preview-candidate')=>{try{const a=await decode(record,png);result[group][slot]={...a,qualification};result.report.library=result.report.library.filter(x=>x.slot!==slot);result.report.library.push({slot,id:record.id||record.key||record.path||record.sha256.slice(0,12),qualification});}catch(e){result.report.fallback.push({slot,reason:e.message});}};
 onProgress?.('[RPG LIBRARY] Resolving compatible top-down assets',78);
 const harmony=await loadRpgHarmony({...p,art:p.art||'retro'});
 result.report.harmony=harmony.status;
 if(harmony.status==='complete-candidate'){
  result.actors=harmony.actors;result.props=harmony.props;result.grounds=harmony.grounds;
  result.harmony={directionId:harmony.directionId,palettes:harmony.palettes};
  result.report.library=harmony.report;result.report.aiPack='complete-candidate';
  ready.set(key,result);onProgress?.('[RPG] Complete single-direction candidate pack loaded; 0 provider calls',95);
  return result;
 }
 if(['illustrated','cinematic'].includes(p.art)){
  try{
   const authored=await buildAuthoredRpgSet(p);
   if(authored){
    result.actors=authored.actors;result.props=authored.props;result.grounds=authored.grounds;
    result.harmony={directionId:authored.directionId,palettes:authored.palettes,authored:true};
    result.report.harmony=authored.status;result.report.library=authored.report;result.report.aiPack='not-used-authored-preview';
    ready.set(key,result);onProgress?.('[RPG] Unified original art set loaded; 0 provider calls',95);return result;
   }
  }catch(e){result.report.fallback.push({slot:'authored',reason:e.message});}
 }
 if(harmony.status!=='not-requested')result.report.fallback.push({slot:'harmony',reason:harmony.reason||'Full harmonized pack not available; previous experimental assets only'});
 let advanced={records:[]},manifest=null,legacy={},world={};
 try{advanced=await json('contextual-variants/advanced-actors.json');}catch{}
 try{[manifest,legacy,world]=await Promise.all([json('catalog-retro-ruins/manifest.json'),json('catalog-retro-ruins/arena-assets.json'),json('catalog-retro-ruins/world-assets.json')]);}catch{}
 const selected=pickRpgActors(p,advanced.records||[]);
 const sci=['city','space'].includes(p.regions?.[0]);
 const art=p.art||'retro';
 // The illustrated top-down hero, skeleton and wizard boss are distinct
 // existing, directionally animated source candidates. Prefer them to a
 // single unarmed mannequin when exact subject matching fails.
 let castWorld=null;
 try{castWorld=await json('catalog-offline/illustrated/world.json');}catch{}
 const addCast=async(slot,role)=>{
  const rec=castWorld?.manifest?.actors?.['arena-'+role];
  if(!actorOK(rec))return;
  try{const b=await json('catalog-offline/illustrated/arena-'+role+'.png.json');await add('actors',slot,rec,b[rec.path],'illustrated-cast-fallback');}catch{}
 };
 // The guide should be visually distinct from the player, even on a mage run.
 if(p.role==='mage')selected.npc=null;
 const legacyActor=manifest?.actors?.['arena-enemy'];
 await Promise.all(Object.entries(selected).map(async([slot,r])=>{
  if(r)await add('actors',slot,r,r.png,'subject-compatible-preview-candidate');
  // Unarmed humanoid rather than gun-carrying Shooter hero.
  if(!result.actors[slot]&&!sci)await addCast(slot,slot==='boss'?'boss':slot==='enemy'?'enemy':'player');
  if(!result.actors[slot]&&sci&&slot==='hero')await addCast(slot,'player');
  if(!result.actors[slot]&&sci&&slot==='npc')await addCast(slot,'player');
  if(!result.actors[slot]&&legacyActor&&actorOK(legacyActor))await add('actors',slot,legacyActor,legacy[legacyActor.path],'generic-humanoid-fallback');
  if(result.actors[slot]?.qualification?.includes('fallback'))result.report.fallback.push({slot,reason:'specific actor identity not present in compatible library'});
 }));
 const biomeKeys=[...new Set(p.regions||['forest'])];
 await Promise.all(biomeKeys.map(async biome=>{
  let path=biome==='city'||biome==='space'?'cinematic-cybercity':biome==='ice'?'retro-winter':biome==='ruins'?'illustrated-dungeon':null;
  if(path){try{const pack=await json('expanded-worlds/'+path+'.json');const r=pack.records?.arena_floor;if(r?.view==='topdown')await add('grounds',biome,r,r.png,biome==='space'?'compatible-metal-material':'theme-compatible-preview-candidate');}catch{}}
  if(!result.grounds[biome]&&['forest','ruins'].includes(biome)){const r=manifest?.world?.records?.arena_floor;if(r)await add('grounds',biome,r,world[r.path],'compatible-ruins-material');}
  if(!result.grounds[biome])result.report.fallback.push({slot:biome,reason:'built-in themed material'});
 }));
 const collect=manifest?.world?.records?.collectible;
 if(collect)await add('props','collectible',collect,world[collect.path],'generic-reward');
 const cover=manifest?.world?.records?.cover;
 if(cover)await add('props','cover',cover,world[cover.path],'ruins-prop');
 const crystal=/cristal|cristaux|crystal|gem/i.test(p.item||config.sourcePrompt||'');
 if(crystal){try{const detail=await json('source-detail-library/retro.json');const r=detail.records.find(r=>r.id==='12a73a337bf9cfcb-retro-topdown-collectible'&&r.view==='topdown'&&r.kind==='collectible');if(r)await add('props','collectible',r,r.png,'subject-compatible-neutral-pickup');}catch{}}
 // Preview-only source bank: explicit reviewed visual IDs, not blind semantic
 // matches. These small 3/4-view sprites are decorative world objects, never
 // reused as collision-sized actor sheets or approved commercial assets.
 try{const bank=await json('contextual-variants/environment-bank.json');
  const chosen={baobab:3982,baobab2:345308,acacia:883064,acacia2:10395,grass:904541,grass2:493,hut:235979,hut2:322915,hut3:2610,cottage:1035278,cottage2:376368,cabin:75642,cabin2:375282,rock:326778,slate:1119613,palm:384045,palm2:2751,pyramid:1060662,pyramid2:251055,sandstone:437096,sandstone2:3436,sand:442699,sand2:961045,cactus:720516,cactus2:23294,termite:8792,gate:470075,gate2:1964,templeGate:1050616,templeGate2:102247};
  await Promise.all(Object.entries(chosen).map(async([slot,id])=>{const r=bank.records.find(x=>x.id===id);if(!r?.png)return;const b=Uint8Array.from(atob(r.png),c=>c.charCodeAt(0)),v=new DataView(b.buffer);if(b.length<24)return;const width=v.getUint32(16),height=v.getUint32(20);if(width>128||height>128||width<1||height<1)return;await add('props',slot,{...r,width,height},r.png,'environment-bank-preview-decoration');}));
 }catch{}
 // Use a themed crate instead of flat geometric boxes in urban rooms.
 try{const bank=await json('contextual-variants/covers.json');const r=bank.records.find(x=>x.id==='cinematic-overhead-crate'&&x.view==='topdown');if(r)await add('props','urbanCrate',r,r.png,'topdown-preview-prop');}catch{}
 // Neutral, perspective-compatible high resolution loot icons and chest.
 // Source records remain candidates and never become production approvals.
 if(castWorld){for(const [slot,k] of [['chest','loot_chest'],['chestOpen','loot_chest_open'],['gem','loot_gem'],['heart','loot_heart']]){
  const r=castWorld.manifest.world.records[k];if(r)await add('props',slot,r,castWorld.assets[r.path],'library-neutral-object');
 }}
 try{
  const bank=await json('contextual-variants/props.json');
  const crystalRecord=bank.records.find(r=>r.view==='neutral'&&r.subject==='crystal'&&r.worlds?.includes(sci?'space':'lava'));
  if(crystal&&art!=='retro'&&crystalRecord)await add('props','collectible',crystalRecord,crystalRecord.png,'library-neutral-object');
  else if(crystal&&art!=='retro'&&result.props.gem)result.props.collectible=result.props.gem;
 }catch{}
 try{
  const bank=await json('source-detail-library/'+(art==='retro'?'retro':'illustrated')+'.json');
  for(const kind of ['water','lava']){
    const r=bank.records.find(x=>x.view==='topdown'&&x.kind===kind&&x.tileable);
    if(r)await add('props',kind+'Tile',r,r.png,'library-surface-material');
  }
 }catch{}
 // Only forest/village decor is covered by the paid trial. Never apply
 // its vegetation to desert, cyberpunk or other unrelated biomes.
 if(biomeKeys.includes('forest')){
  try{const props=await loadRpgAiPack(p.art||'retro');if(props){result.aiProps=props;result.report.aiPack='cached';for(const [slot,a] of Object.entries(props))result.report.library.push({slot:'ai-'+slot,id:a.rec.id,qualification:a.qualification});}}
  catch(e){result.report.fallback.push({slot:'aiPack',reason:e.message});}
  if(result.report.aiPack!=='cached')result.report.fallback.push({slot:'aiPack',reason:'No transferred AI atlas for this style'});
 }
 ready.set(key,result);
 onProgress?.('[RPG LIBRARY] '+result.report.library.length+' library assets; '+result.report.fallback.length+' unresolved slots; 0 provider calls',95);
 return result;
}
export function installRpgLibrary(scene,library){
 if(!library)return {actors:{},grounds:{},props:{},aiProps:{}};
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
