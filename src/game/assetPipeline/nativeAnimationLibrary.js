// Native source candidates are usable only on isolated review surfaces.
import {validClip} from '../visualQuality/worldQuality.js';
const PIN='081a88f814d1c38b57a97af3659723bb15ed655e00847fcba0d8c08f4b98757f';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const hex=x=>/^[a-f0-9]{64}$/.test(x||'');
export function defaultCastleCast(plan){
 if(plan?.family!=='retro'||plan.view!=='side'||!['runner','platformer'].includes(plan.mode)||plan.namedCast?.length||plan.regionalHero||plan.mixed||!plan.recipe?.scenery?.includes('castle'))return false;
 // Open generic scene requests leave cast choice to the engine. Any other
 // identity or action (including negation) must stay on the normal resolver.
 const p=norm(plan.prompt);
 return /^(?:explore|exploring|discover|discovering|traverse|cross|visit|explorer|explore|decouvrir|traverser|visiter)(?: (?:inside|in|dans|l interieur de))? (?:a |an |the |un |une |le |la )?(?:(?:medieval|medievale|gothic|gothique|old|ancien|dark|sombre) )?(?:castle|chateau)(?: (?:medieval|gothic|gothique|medievale))?(?: (?:surrounded by|entoure de|avec|with) (?:oak|chene|chene vert|fir|pine|cherry|willow|sapin|cerisier|saule)(?: trees?|s)?)?(?: (?:and fight monsters|and battle monsters|et combattre des monstres))?$/.test(p);
}
export function nativeHeroRecordOK(r,mode){
 const f=r?.frames;
 if(r?.id!=='gothic-hero'||r.archiveSha256!==PIN||r.status!=='preview-candidate'||r.family!=='retro'||r.view!=='side'||r.medium!=='native-pixel-2d'||r.referenceOnly!==true||r.technicalQA!=='source-grid-checked'||!hex(r.sha256)||r.url!=='/assets/native-animation-library/gothic-hero.png'||!f||f.view!=='side')return false;
 if(![f.cols,f.rows,f.frameWidth,f.frameHeight].every(n=>Number.isSafeInteger(n)&&n>0)||f.cols*f.frameWidth!==r.width||f.rows*f.frameHeight!==r.height||r.width>2048||r.height>2048||!f.idleBox)return false;
 const b=f.idleBox;if(![b.left,b.top,b.right,b.bottom].every(Number.isFinite)||b.left<0||b.top<0||b.right>f.frameWidth||b.bottom>f.frameHeight||b.left>=b.right||b.top>=b.bottom)return false;
 const required=mode==='platformer'?['idle','run','jump','attack','hurt']:['idle','run','jump'];
 if(!required.every(a=>validClip(f,f.clips?.[a],a==='idle'?1:2)&&hex(r.sourceClips?.[a]?.sha256)&&r.sourceClips[a].count===f.clips[a].length))return false;
 return f.runFrameCount===f.clips.run.length&&f.clips.run.every((n,i)=>n===i)&&f.clips.idle.includes(f.idleFrameIndex)&&f.clips.jump.includes(f.jumpFrameIndex);
}
let nativeIndex;
export async function readNativeSourceIndex(fetcher,path){
 if(path==='animations'){
  nativeIndex??=fetcher('/assets/native-animation-library/index.json').then(async r=>{if(!r.ok)throw Error('Animation library unavailable');const d=await r.json();if(d.version!==1||d.status!=='source-animation-candidates-only'||!Array.isArray(d.records))throw Error('Invalid animation library');return d.records;}).catch(e=>{nativeIndex=null;throw e;});
  return nativeIndex;
 }
 const r=await fetcher('/assets/native-source-library/index.json');if(!r.ok)throw Error('Native source unavailable');const d=await r.json();return d.version===1&&d.status==='source-candidates-only'&&Array.isArray(d.records)?d.records:[];
}
export async function verifiedNativeImage(r,fetcher){
 const res=await fetcher(r.url);if(!res.ok)throw Error('Source image unavailable');
 const bytes=new Uint8Array(await res.arrayBuffer());
 if(bytes.length>4*1024*1024||!globalThis.crypto?.subtle)throw Error('Source verification unavailable');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==r.sha256)throw Error('Source digest mismatch');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const im=new Image();im.src='data:image/png;base64,'+btoa(binary);await im.decode();
 if(im.naturalWidth!==r.width||im.naturalHeight!==r.height)throw Error('Source dimensions mismatch');
 return im;
}
export async function resolveNativeCastleHero(plan,{fetcher=globalThis.fetch,enabled=typeof window!=='undefined'&&typeof Image!=='undefined'}={}){
 if(!enabled||!defaultCastleCast(plan))return null;
 try{
  const r=(await readNativeSourceIndex(fetcher,'animations')).find(x=>nativeHeroRecordOK(x,plan.mode));
  if(!r)return null;
  const image=await verifiedNativeImage(r,fetcher);
  return {image,meta:{provider:'catalog',role:'player',medium:r.medium,family:'retro',view:'side',width:r.width,height:r.height,sourceSha256:r.sha256,sourceArchiveSha256:PIN,sourceClips:r.sourceClips,subject:r.subject,frames:r.frames,qualification:'preview-candidate-not-commercially-approved',artReview:'pending',gameplayReview:'pending',motionMissing:['walk','death']}};
 }catch{return null;}
}
export function castleInteriorSource(records,plan){
 const p=norm(plan?.prompt);
 if(!defaultCastleCast(plan)||/\b(?:surrounded|entoure|oak|trees?|forest|chene|arbres?|foret|outside|exterior|exterieur|daylight|jour)\b/.test(p)||!/\b(?:inside|interieur|gothic|gothique|dark|sombre)\b/.test(p))return null;
 return (records||[]).find(r=>r.archiveSha256===PIN&&r.family==='retro'&&r.view==='side'&&r.sourceMember?.endsWith('Gothic-Castle-Files/PNG/layers/gothic-castle-background.png')&&r.width===480&&r.height===336&&hex(r.sha256)&&/^\/assets\/native-source-library\/gothic-[a-f0-9]{24}\.png$/.test(r.url||''))||null;
}
export async function resolveCastleInterior(plan,{fetcher=globalThis.fetch,enabled=typeof window!=='undefined'&&typeof Image!=='undefined'}={}){
 if(!enabled||!defaultCastleCast(plan))return null;
 try{
  const r=castleInteriorSource(await readNativeSourceIndex(fetcher,'sources'),plan);
  if(!r)return null;
  return {image:await verifiedNativeImage(r,fetcher),record:r};
 }catch{return null;}
}

const castleEnemyIds=Object.freeze({enemy:'gothic-hound',enemy_chaser:'gothic-hound',enemy_ranged:'gothic-ghost',boss:'gothic-demon'});
export function nativeEnemyRecordOK(r,id){
 const f=r?.frames;
 if(!Object.values(castleEnemyIds).includes(id)||r?.id!==id||r.archiveSha256!==PIN||r.status!=='preview-candidate'||r.family!=='retro'||r.view!=='side'||r.medium!=='native-pixel-2d'||r.referenceOnly!==true||r.technicalQA!=='source-grid-checked'||!hex(r.sha256)||r.url!=='/assets/native-animation-library/'+id+'.png'||r.slot!==(id==='gothic-demon'?'boss':'enemy')||f?.view!=='side')return false;
 if(![f.cols,f.rows,f.frameWidth,f.frameHeight].every(n=>Number.isSafeInteger(n)&&n>0)||f.cols*f.frameWidth!==r.width||f.rows*f.frameHeight!==r.height||r.width>2048||r.height>2048)return false;
 const b=f.idleBox;if(!b||![b.left,b.top,b.right,b.bottom].every(Number.isFinite)||b.left<0||b.top<0||b.right>f.frameWidth||b.bottom>f.frameHeight||b.left>=b.right||b.top>=b.bottom)return false;
 if(!['run','idle','attack'].every(a=>validClip(f,f.clips?.[a],a==='idle'?1:3)&&hex(r.sourceClips?.[a]?.sha256)&&r.sourceClips[a].count===f.clips[a].length))return false;
 const expected=id==='gothic-hound'?{attack:'jump'}:{run:'idle'};
 if(Object.entries(expected).some(([a,v])=>r.motionAliases?.[a]!==v||r.sourceClips[a]?.authoredAction!==v))return false;
 return f.runFrameCount===f.clips.run.length&&f.clips.run.every((n,i)=>n===i)&&f.clips.idle.includes(f.idleFrameIndex)&&f.clips.attack.includes(f.attackFrameIndex);
}
export async function resolveNativeCastleEnemies(plan,{fetcher=globalThis.fetch,enabled=typeof window!=='undefined'&&typeof Image!=='undefined'}={}){
 if(!enabled||plan.mode!=='platformer'||!defaultCastleCast(plan))return null;
 try{
  const records=await readNativeSourceIndex(fetcher,'animations');
  const unique=[...new Set(Object.values(castleEnemyIds))];
  const loaded=Object.fromEntries(await Promise.all(unique.map(async id=>{
   const r=records.find(x=>nativeEnemyRecordOK(x,id));if(!r)throw Error('Missing compatible enemy '+id);
   return [id,{image:await verifiedNativeImage(r,fetcher),record:r}];
  })));
  return Object.fromEntries(Object.entries(castleEnemyIds).map(([slot,id])=>{
   const {image,record:r}=loaded[id];
   return [slot,{image,meta:{provider:'catalog',role:slot,medium:r.medium,family:'retro',view:'side',width:r.width,height:r.height,sourceSha256:r.sha256,sourceArchiveSha256:PIN,sourceClips:r.sourceClips,subject:r.subject,nativeCastId:id,frames:r.frames,motionAliases:r.motionAliases,qualification:'preview-candidate-not-commercially-approved',artReview:'pending',gameplayReview:'pending'}}];
  }));
 }catch{return null;}
}
export function compatibleCastleEnemies(cast){
 return Object.entries(castleEnemyIds).every(([slot,id])=>{
  const m=cast?.[slot]?.meta,im=cast?.[slot]?.image;
  return !!(im&&m?.provider==='catalog'&&m.role===slot&&m.nativeCastId===id&&m.sourceArchiveSha256===PIN&&m.family==='retro'&&m.view==='side'&&hex(m.sourceSha256)&&m.frames&&validClip(m.frames,m.frames.clips?.run,3)&&validClip(m.frames,m.frames.clips?.attack,3)&&validClip(m.frames,m.frames.clips?.idle,1)&&(im.naturalWidth||im.width)===m.width&&(im.naturalHeight||im.height)===m.height);
 });
}
