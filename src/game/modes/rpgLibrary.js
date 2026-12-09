// Mistwood RPG: one immutable native 2D pixel-art pack; no legacy art loader.
export const RPG_BIOMES=['forest','desert','ruins','ice','water','lava','city','space'];
const common={chest:'chest',chestOpen:'chestOpen',collectible:'crystal',gate:'gate',templeGate:'templeGate',ruin:'ruin',rock:'rock',bush:'bush',sign:'sign'};
const forest={...common,tree:'tree-orange',tree2:'tree-pink',small:'bush-tall',house:'hut',house2:'house',landmark:'rock-monument'};
const desert={...common,tree:'palm',tree2:'cactus',small:'rock',house:'sandhouse',house2:'sandhouse',landmark:'pyramid',bush:'cactus'};
const ruins={...common,tree:'tree-dried',tree2:'rock-monument',small:'trunk',house:'ruin',house2:'ruin',landmark:'ruin'};
const ice={...forest,tree:'tree-dried',tree2:'tree-dried',house:'house',house2:'house',landmark:'rock-monument',small:'rock'};
const urban={...common,tree:'crate',tree2:'crate',small:'rock',house:'sandhouse',house2:'ruin',landmark:'ruin',bush:'crate'};
const BIOMES={forest,desert,ruins,ice,water:{...forest,tree:'palm',tree2:'tree-orange'},lava:{...ruins,tree2:'tree-dried',small:'rock'},city:urban,space:urban};
const FX=['attack','skill','heal','pickup','fire','frost'];
const ROLES=['mage','archer','rogue','guardian','warrior'];
const ready=new Map();
const keyFor=c=>JSON.stringify([c.sourcePrompt,c.rpg?.regions,c.rpg?.role,c.rpg?.bossKind,'mistwood-v1']);
export const getRpgLibrary=c=>ready.get(keyFor(c));
export function pickRpgActors(plan,records){return Object.fromEntries(['hero','npc','enemy','boss'].map(k=>[k,records.find(r=>r.id===k)||null]));}
export function nativeSlots(plan){
 const role=ROLES.includes(plan.role)?plan.role:'warrior';
 const actors={hero:'hero-'+role+'-0',heroRare:'hero-'+role+'-1',heroLegendary:'hero-'+role+'-2',npc:'oracle',merchant:'merchant',companion:'companion',enemy:'mole',boss:plan.bossKind==='dragon'?'dragon':plan.bossKind==='sorcerer'?'sorcerer':plan.bossKind==='robot'?'companion':'treant'};
 const props={},grounds={};for(const biome of new Set(plan.regions||[])){
  if(!BIOMES[biome])throw Error('Unsupported RPG biome: '+biome);
  grounds[biome]='ground-'+biome;
  for(const [slot,id] of Object.entries(BIOMES[biome]))props[biome+':'+slot]=id;
  props[biome+':road']='road-'+biome;
 }
 props['sanctuary:ground']='ground-ruins';for(const fx of FX)props['fx:'+fx]='fx-'+fx;
 return {actors,props,grounds};
}
let catalog;
async function getCatalog(){
 if(!catalog)catalog=(async()=>{const r=await fetch('/assets/rpg-native/pack.json');if(!r.ok)throw Error('Native RPG pack not installed');
 const p=await r.json();if(p.version!==1||p.directionId!=='playmint-mistwood-native-v1'||p.sourceSha256!=='20820baf4fcc4172d0bb68507010a91abe3087b78ecceb8c3382903ff76409e6')throw Error('Native pack identity mismatch');return p;
 })().catch(e=>{catalog=null;throw e;});return catalog;
}
const decoded=new Map();
async function loadAsset(p,id){
 if(!decoded.has(id))decoded.set(id,(async()=>{const r=p.assets[id];if(!r||!r.png||!r.origin)throw Error('Native RPG asset missing: '+id);
 const data=Uint8Array.from(atob(r.png),c=>c.charCodeAt(0)),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');if(hash!==r.sha256)throw Error('Native asset checksum mismatch: '+id);
 const image=new Image();image.src='data:image/png;base64,'+r.png;await image.decode();if(image.naturalWidth!==r.width||image.naturalHeight!==r.height)throw Error('Native size mismatch: '+id);
 if(r.frames){const f=r.frames,n=f.cols*f.rows;if(f.cols*f.frameWidth!==r.width||f.rows*f.frameHeight!==r.height||!f.idleBox||!['down','up','left','right'].every(d=>['idle','walk','attack'].every(k=>f.directions[d]?.[k]?.length&&f.directions[d][k].every(i=>Number.isInteger(i)&&i>=0&&i<n))))throw Error('Native frame layout mismatch: '+id);}
 return {image,rec:r,qualification:'mistwood-native-pixel'};
 })().catch(e=>{decoded.delete(id);throw e;}));return decoded.get(id);
}
export async function prepareRpgLibrary(config,onProgress){
 const key=keyFor(config);if(ready.has(key))return ready.get(key);
 const plan=config.rpg||{role:'warrior',regions:[config.themeKey||'forest'],bossKind:'champion'};
 onProgress?.('[RPG] Loading the native Mistwood library',78);
 const p=await getCatalog(),slots=nativeSlots(plan),result={art:'retro',actors:{},props:{},grounds:{},aiProps:{},harmony:{directionId:p.directionId,authored:true,native:true,palettes:{}},report:{library:[],fallback:[],providerCalls:0,harmony:'mistwood-native-candidate',aiPack:'not-used'}};
 await Promise.all(Object.entries(slots).flatMap(([group,entries])=>Object.entries(entries).map(async([slot,id])=>{const a=await loadAsset(p,id);result[group][slot]=a;result.report.library.push({slot,id,qualification:a.qualification,origin:a.rec.origin});})));
 ready.set(key,result);onProgress?.('[RPG] Native pixel pack ready — no legacy assets',95);return result;
}
export function installRpgLibrary(scene,library){
 if(!library)throw Error('RPG art set must be prepared before starting.');
 const out={art:library.art||'retro',actors:{},grounds:{},props:{},aiProps:{},harmony:library.harmony||null};
 for(const [group,slots] of Object.entries({actors:library.actors,grounds:library.grounds,props:library.props,aiProps:library.aiProps||{}})){
  for(const [slot,a] of Object.entries(slots)){
   const key='pm-mistwood-'+a.rec.id+'-'+a.rec.sha256.slice(0,12);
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
 sprite.setTexture(a.key,f.idleFrameIndex).setRotation(0).setScale(3.2).setTint(0xffffff);
 if(sprite.body){const r=Math.max(4,Math.min(12,Math.min(b.right-b.left,b.bottom-b.top)*.32));sprite.body.setCircle(r,(b.left+b.right)/2-r,b.bottom-r*2-1);}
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
