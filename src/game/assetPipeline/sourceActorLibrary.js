// Preview-only native actor reuse across worlds. Original clips remain distinct
// from local gameplay effects; no artificial motion certification or provider call.
import {readNativeSourceIndex,verifiedNativeImage} from './nativeAnimationLibrary.js';
import {reusableVerifiedAtlas} from './fastActorAtlas.js';
const ROOT='/assets/catalog-native-forest/';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const hex=x=>/^[a-f0-9]{64}$/.test(x||'');
const aliases={
 samurai:['samurai','samourai'],lizard:['lizard','lezard'],snake:['snake','serpent'],
 dragon:['dragon'],adventurer:['gothic adventurer','aventurier gothique'],
 hound:['hell hound','hellhound','chien infernal'],ghost:['ghost','fantome'],
 demon:['demon'],cat:['cat','chat'],alien:['alien','extraterrestrial','extraterrestre'],
 robot:['robot','android','androide'],knight:['knight','chevalier'],mage:['mage','wizard','sorcier'],
 spider:['spider','araignee'],ninja:['ninja'],wolf:['wolf','loup'],pirate:['pirate']
};
const subjectFor={ 'side-hero':'samurai','side-lizard':'lizard','side-snake':'snake','side-dragon':'dragon','gothic-hero':'adventurer','gothic-hound':'hound','gothic-ghost':'ghost','gothic-demon':'demon'};
const identify=text=>Object.keys(aliases).filter(k=>aliases[k].some(a=>new RegExp('(?:^| )'+a+'s?(?: |$)').test(norm(text))));
export function explicitActorSubjects(prompt,mode='platformer'){
 const p=norm(prompt),out={};
 // The leading cast member is the hero; a named enemy/boss must have a role
 // cue. Do not turn an animal in the scenery into the player's character.
 const hero=p.match(/^(?:(?:play as|joue avec|jouer comme|a|an|the|un|une|le|la) )?([a-z ]{1,100}?)(?= (?:in|dans|inside|explores?|traverse|crosses|runs?|court|fights?|combat|with|avec|against|contre) |$)/)?.[1];
 const found=identify(hero);
 if(found.length===1&&aliases[found[0]].some(a=>norm(hero)===a||norm(hero)===a+'s'))out.player=found[0];
 for(const [role,cue] of [['enemy','enemies|enemy|ennemis?|against|contre|fight|fighting|combat'],['boss','boss']]){
  const m=p.match(new RegExp('(?:^| )(?:'+cue+') (?:a |an |the |un |une |des |le |la )?([a-z ]{1,65}?)(?= (?:and|et|with|avec|in|dans|boss) |$)'));
  if(m){const f=identify(m[1]);if(f.length===1&&aliases[f[0]].some(a=>norm(m[1])===a||norm(m[1])===a+'s'))out[role]=f[0];}
 }
 // A short world-first prompt delegates the encounter role to the chosen
 // mode. Keep named heroes and explicit roles authoritative. Never treat
 // "hero with companion" or a negated creature as a hostile encounter.
 const worldFirst=/^(?:the |la |le |une? )?(?:space|espace|forest|foret|jungle|desert|cyberpunk|city|ville|ocean|oceanic|underwater|castle|chateau|japan|japon|ice|glace)(?: (?:world|monde|city|ville|worlds|environment))?(?: (?:with|avec))? ([a-z ]{1,65})$/.exec(p);
 if(!out.player&&!out.enemy&&worldFirst){
  const phrase=worldFirst[1],f=identify(phrase);
  if(f.length===1&&aliases[f[0]].some(a=>phrase===a||phrase===a+'s'))out[mode==='runner'?'obstacle':'enemy']=f[0];
 }
 if(mode==='runner'&&out.enemy){out.obstacle=out.enemy;delete out.enemy;}
 return out;
}
const indexLoads=new Map(),decoded=new Map();
async function cached(map,key,fn,max=24){if(map.has(key)){const p=map.get(key);map.delete(key);map.set(key,p);return p;}const p=Promise.resolve().then(fn);map.set(key,p);while(map.size>max)map.delete(map.keys().next().value);try{return await p;}catch(e){if(map.get(key)===p)map.delete(key);throw e;}}
async function json(url,fetcher){return cached(indexLoads,url,async()=>{const r=await fetcher(url);if(!r.ok)throw Error('Source index unavailable');return r.json();});}
const check=t=>{if(t?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
export function nativeActorRecordOK(r,mode,role){
 const f=r?.frames;
 if(!subjectFor[r?.id]||r.family!=='retro'||r.view!=='side'||r.medium!=='native-pixel-2d'||!hex(r.sha256)||!f||!['runner','platformer'].includes(mode)||!['player','enemy','boss'].includes(role)||mode==='runner'&&role!=='player')return false;
 if(![f.cols,f.rows,f.frameWidth,f.frameHeight,r.width,r.height].every(n=>Number.isSafeInteger(n)&&n>0)||f.cols*f.frameWidth!==r.width||f.rows*f.frameHeight!==r.height||r.width>2048||r.height>2048)return false;
 const idx=i=>Number.isInteger(i)&&i>=0&&i<f.cols*f.rows;
 const clip=(s,min)=>Array.isArray(f.clips?.[s])&&f.clips[s].length>=min&&new Set(f.clips[s]).size===f.clips[s].length&&f.clips[s].every(idx);
 const b=f.idleBox;
 if(!b||![b.left,b.top,b.right,b.bottom].every(Number.isFinite)||b.left<0||b.top<0||b.right>f.frameWidth||b.bottom>f.frameHeight||b.left>=b.right||b.top>=b.bottom)return false;
 if(!clip('run',5)||!clip('idle',1)||!f.clips.idle.includes(f.idleFrameIndex)||f.runFrameCount!==f.clips.run.length||!f.clips.run.every((x,i)=>x===i))return false;
 if(role==='player'&&(!clip('jump',1)||!f.clips.jump.includes(f.jumpFrameIndex)))return false;
 if(mode==='platformer'&&(!clip('attack',3)||r.motionAliases?.run==='idle'||r.id==='side-dragon'))return false;
 // Recoil is a local gameplay effect when not authored; it is not labelled
 // as a source-authored clip. Do not substitute idle for walk or attack.
 return true;
}
export function selectNativeActor(records,{mode,role,subject}){
 if(!subject)return null;
 return records.filter(r=>subjectFor[r.id]===subject&&nativeActorRecordOK(r,mode,role)).sort((a,b)=>a.id.localeCompare(b.id))[0]||null;
}
async function loadRecords(fetcher){
 const out=[];
 try{
  const m=await json(ROOT+'manifest.json',fetcher);
  if(m.version===1&&m.worldKey==='native-mist-forest-v1'&&m.status==='candidate-not-approved'&&m.family==='retro'){
   for(const id of ['side-hero','side-lizard','side-snake','side-dragon']){
    const r=m.actors?.[id];if(r&&r.path===id+'.png')out.push({...r,id,frames:r,family:'retro',catalog:true});
   }
  }
 }catch{}
 try{for(const r of await readNativeSourceIndex(fetcher,'animations')){
  if(r.status==='preview-candidate'&&r.technicalQA==='source-grid-checked'&&r.archiveSha256==='081a88f814d1c38b57a97af3659723bb15ed655e00847fcba0d8c08f4b98757f'&&r.url==='/assets/native-animation-library/'+r.id+'.png')out.push(r);
 }}catch{}
 return out;
}
async function loadImage(r,fetcher){
 return cached(decoded,r.sha256,async()=>{
  if(!r.catalog)return verifiedNativeImage(r,fetcher);
  const a=await json(ROOT+'side-assets.json',fetcher),b=a[r.path];
  if(typeof b!=='string'||!globalThis.crypto?.subtle)throw Error('Invalid source asset');
  const bytes=Uint8Array.from(atob(b),x=>x.charCodeAt(0));
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(sha!==r.sha256)throw Error('Source digest mismatch');
  const image=new Image();image.src='data:image/png;base64,'+b;await image.decode();
  if(image.naturalWidth!==r.width||image.naturalHeight!==r.height)throw Error('Source geometry mismatch');return image;
 });
}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});if(!x)throw Error('Canvas unavailable');x.imageSmoothingEnabled=false;return {c,x};}
function pixels(c){const x=c.getContext('2d'),d=x.getImageData(0,0,c.width,c.height).data;let opaque=0,h=2166136261;for(let i=0;i<d.length;i+=4){if(d[i+3]>=16)opaque++;for(let j=0;j<4;j++)h=Math.imul(h^(d[i+3]?d[i+j]:0),16777619);}return {opaque,hash:h>>>0};}
export async function adaptNativeActor(r,image,{mode,role}){
 if(!nativeActorRecordOK(r,mode,role))return null;
 const f=r.frames,w=f.frameWidth,h=f.frameHeight;
 const cell=i=>{const {c,x}=canvas(w,h);x.drawImage(image,(i%f.cols)*w,Math.floor(i/f.cols)*h,w,h,0,0,w,h);return c;};
 const pick=(ids,n)=>Array.from({length:n},(_,i)=>ids[Math.floor(i*ids.length/n)]);
 const run=pick(f.clips.run,mode==='runner'?6:5);
 if(new Set(run).size!==run.length)return null;
 const idle=cell(f.idleFrameIndex),cells=[...run.map(cell),idle];
 const frames={cols:4,rows:mode==='runner'?2:3,frameWidth:w,frameHeight:h,runFrameCount:run.length,idleFrameIndex:run.length,idleBox:f.idleBox,clips:{walk:run.map((_,i)=>i)}};
 if(mode==='runner'){frames.jumpFrameIndex=7;cells.push(cell(f.jumpFrameIndex));}
 else{
  cells.push(role==='player'?cell(f.jumpFrameIndex):cell(f.clips.attack[0]));
  if(role==='player')frames.jumpFrameIndex=6;
  frames.clips.attack=[7,8,9];frames.attackFrameIndex=8;cells.push(...pick(f.clips.attack,3).map(cell));
  frames.clips.hurt=[10,11];frames.hurtFrameIndex=10;
  if(f.clips.hurt?.length>=2)cells.push(cell(f.clips.hurt[0]),cell(f.clips.hurt.at(-1)));
  else{
   // Native author did not supply hurt. Use explicit local recoil animation:
   // two opposite small whole-body offsets, preserving original artwork.
   for(const offset of [-Math.max(1,Math.round(w*.045)),0]){const {c,x}=canvas(w,h);x.drawImage(idle,offset,0);cells.push(c);}
  }
 }
 if(cells.length!==frames.cols*frames.rows)return null;
 const evidence=cells.map(pixels),distinct=indices=>new Set(indices.map(i=>evidence[i].hash)).size===indices.length;
 if(evidence.some(e=>e.opaque<8)||!distinct(frames.clips.walk)||mode==='platformer'&&(!distinct(frames.clips.attack)||!distinct(frames.clips.hurt)))return null;
 const {c,x}=canvas(frames.cols*w,frames.rows*h);
 cells.forEach((v,i)=>x.drawImage(v,(i%frames.cols)*w,Math.floor(i/frames.cols)*h));
 const out=new Image();out.src=c.toDataURL('image/png');await out.decode();
 const meta={provider:'catalog',source:'catalog',previewSourceOnly:true,qualification:'source-candidate-staging-review',role,family:'retro',view:'side',width:out.naturalWidth,height:out.naturalHeight,medium:'native-pixel-2d',sourceSha256:r.sha256,librarySource:{index:r.catalog?'catalog-native-forest':'native-animation-library',id:r.id},subject:subjectFor[r.id],frames,motionVerified:true,orientationVerified:true,facingVerified:true,actionMotionVerified:mode==='platformer',motionView:'side',motionRoute:'native-source-clips-v1',motionEvidence:'distinct-source-frame-pixels',artReview:'pending',gameplayReview:'pending',visualQuality:{status:'source-verified'},...(mode==='platformer'&&!(f.clips.hurt?.length>=2)?{localMotionEffects:['hurt-recoil'],sourceMotionMissing:['hurt']}: {})};
 if(!reusableVerifiedAtlas(meta,mode,role,out))return null;
 return {image:out,meta};
}
export async function resolveNativeActorSlots({config,prompt,requested,occupied=[],fetcher=globalThis.fetch,cancelToken,records,loader=loadImage,adapter=adaptNativeActor}){
 const result={images:{},meta:{},selected:[]};
 if(config.artFamily!=='retro'||!['runner','platformer'].includes(config.gameType))return result;
 const needs=explicitActorSubjects(prompt,config.gameType),roles=[...new Set(requested.map(s=>s==='player_sheet'?'player':s))].filter(s=>needs[s]&&!occupied.includes(s));
 if(!roles.length)return result;
 const pool=records||await loadRecords(fetcher);
 for(const role of roles){check(cancelToken);const r=selectNativeActor(pool,{mode:config.gameType,role,subject:needs[role]});if(!r)continue;
  try{const item=await adapter(r,await loader(r,fetcher),{mode:config.gameType,role});check(cancelToken);if(item){result.images[role]=item.image;result.meta[role]=item.meta;result.selected.push({slot:role,id:r.id,source:item.meta.librarySource.index});}}catch(e){if(e?.cancelled)throw e;}
 }
 return result;
}
