import {contextualVariantNeeds} from './contextualVariants.js';
// Full original atlas is packed by subject. Only selected ranges are loaded.
// Synthetic captions are approximate; these are preview candidates, not approved
// commercial art or substitutes for required animated characters or premium scenery.
const ROOT='/assets/full-pixel-atlas/';
const SHA='6c9771d1f0db422d7f360f3104bef1fc3cfebf87b6caba2dc7b1a6c1bcb7f24b';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const hash=s=>{let n=2166136261;for(const c of String(s)){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}return n>>>0;};
const singular=s=>norm(s).split(' ').map(w=>w.length>3&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>3&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w).join(' ');
const translations={'cristal':'crystal','cristaux':'crystal','gemme':'gem','gemmes':'gem','piece':'coin','pieces':'coin','rubis':'ruby','emeraude':'emerald','diamant':'diamond','cle':'key','cles':'key','pomme':'apple','pommes':'apple','champignon':'mushroom','champignons':'mushroom','coquillage':'seashell','coquillages':'seashell','citrouille':'pumpkin','citrouilles':'pumpkin','fleur':'flower','fleurs':'flower','etoile':'star','etoiles':'star','rouge':'red','rouges':'red','bleu':'blue','bleue':'blue','bleus':'blue','bleues':'blue','vert':'green','verte':'green','verts':'green','vertes':'green','violet':'purple','violette':'purple','violettes':'purple','dore':'golden','dores':'golden','doree':'golden','argent':'silver'};
const translate=s=>norm(s).split(' ').map(w=>translations[w]||w).join(' ');
let manifestPromise,palettePromise;
export function validateAtlasManifest(m){
 if(m?.version!==1||m.dataset!=='Angais/pixel-art-atlas-1.4m'||m.archiveSha256!==SHA||m.status!=='preview-candidates-not-commercially-approved'||m.rows!==1409404||m.subjects!==6194||m.nativeSize!==16||!m.index||Object.keys(m.index).length!==m.subjects||!/^[a-f0-9]{64}$/.test(m.paletteSha256))throw Error('Invalid full atlas manifest');
 let total=0;for(const r of Object.values(m.index)){
  if(!/^shard-\d{3}\.bin$/.test(r.shard)||!Number.isSafeInteger(r.offset)||r.offset<0||!Number.isSafeInteger(r.length)||r.length<=0||r.length>512000||!Number.isInteger(r.count)||r.count<1||r.count>1000||!/^[a-f0-9]{64}$/.test(r.sha256))throw Error('Invalid atlas range');
  total+=r.count;
 }
 if(total!==m.rows)throw Error('Incomplete full atlas index');
 return m;
}
async function digest(bytes){if(!globalThis.crypto?.subtle)throw Error('Atlas integrity validation unavailable');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
export function findAtlasSubjects(index,query,limit=20){
 const q=singular(translate(query));if(!q)return [];
 return Object.keys(index||{}).filter(s=>singular(s).includes(q)).sort((a,b)=>Number(singular(b)===q)-Number(singular(a)===q)||a.length-b.length||a.localeCompare(b)).slice(0,limit);
}
export function requestedAtlasPickup(index,prompt){
 const p=norm(prompt);
 // Only a pickup role explicitly requested by the player. A noun mentioned as
 // part of scenery or an actor is never silently reassigned to the pickup.
 const m=p.match(/\b(?:collect(?:s|ing)?|pick up|pickup[s]?|ramasse(?:r|s|nt)?|collecte(?:r|s|nt)?|recupere(?:r|s|nt)?)\s+(.{2,100}?)(?=\s+(?:and|then|et|puis|while|pour|before|avant|with|avec|from|dans|in)\b|$)/);
 if(!m||/\b(?:no|without|sans|never)\s+(?:collect|collecting|ramasser|collecter|pickup)/.test(p))return null;
 const phrase=singular(translate(m[1]));
 const labels=Object.keys(index||{}).filter(s=>(' '+phrase+' ').includes(' '+singular(s)+' ')).sort((a,b)=>singular(b).length-singular(a).length||a.localeCompare(b));
 const subject=labels[0]||((' '+phrase+' ').includes(' crystal ')&&Object.hasOwn(index,'crystal shard')?'crystal shard':null);if(!subject)return null;
 const modifiers=phrase.split(' ').filter(x=>['red','blue','green','purple','pink','yellow','white','black','orange','golden','gold','silver','wooden','metal','crystal','ancient','glowing','icy','fire'].includes(x)&&!singular(subject).split(' ').includes(x));
 return {subject,modifiers:[...new Set(modifiers)]};
}
export function parseAtlasRows(bytes,count){
 const a=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 const d=new DataView(a.buffer,a.byteOffset,a.byteLength);const decoder=new TextDecoder('utf-8',{fatal:true}),rows=[],ids=new Set();let pos=0;
 while(pos<a.length){
  if(pos+518>a.length||rows.length>=count)throw Error('Truncated atlas block');
  const id=d.getUint32(pos,true),n=d.getUint16(pos+4,true);pos+=6;
  if(id>=1409404||ids.has(id)||n>1024||pos+512+n>a.length)throw Error('Invalid atlas row');
  const pixels=new Uint16Array(256);let opaque=0,max=0;
  for(let i=0;i<256;i++){const v=d.getUint16(pos+2*i,true);pixels[i]=v;if(v)opaque++;max=Math.max(max,v);}
  pos+=512;const caption=decoder.decode(a.subarray(pos,pos+n));pos+=n;ids.add(id);
  rows.push({id,caption,pixels,opaque,max});
 }
 if(rows.length!==count)throw Error('Atlas row count mismatch');return rows;
}
export function chooseAtlasRow(rows,need,seed=''){
 const terms=need?.modifiers||[];
 const candidates=rows.filter(r=>r.max<=4096&&r.opaque>=16&&r.opaque<=230&&terms.every(t=>(' '+singular(r.caption)+' ').includes(' '+singular(t)+' ')));
 if(!candidates.length)return null;
 candidates.sort((a,b)=>a.id-b.id);
 return candidates[hash(seed+'|'+need.subject+'|'+terms.join(','))%candidates.length];
}
async function manifest(fetcher){
 manifestPromise??=fetcher(ROOT+'manifest.json',{cache:'force-cache'}).then(async r=>{if(!r.ok)throw Error('Atlas index unavailable');return validateAtlasManifest(await r.json());}).catch(e=>{manifestPromise=null;throw e;});
 return manifestPromise;
}
async function palette(m,fetcher){
 palettePromise??=fetcher(ROOT+'palette.bin',{cache:'force-cache'}).then(async r=>{if(!r.ok)throw Error('Atlas palette unavailable');const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length!==12291||await digest(bytes)!==m.paletteSha256)throw Error('Invalid palette');return bytes;}).catch(e=>{palettePromise=null;throw e;});
 return palettePromise;
}
export async function loadAtlasSubject(m,subject,fetcher=globalThis.fetch){
 if(!Object.hasOwn(m.index,subject))return [];
 const b=m.index[subject],end=b.offset+b.length-1;
 const r=await fetcher(ROOT+b.shard,{headers:{Range:'bytes='+b.offset+'-'+end},cache:'force-cache'});
 if(!r.ok)throw Error('Atlas source range unavailable');
 let bytes=new Uint8Array(await r.arrayBuffer());
 if(r.status===200){if(bytes.length<end+1||bytes.length>16*1024*1024)throw Error('Invalid atlas shard');bytes=bytes.subarray(b.offset,end+1);}
 else if(r.status!==206||!r.headers.get('Content-Range')?.startsWith('bytes '+b.offset+'-'+end+'/'))throw Error('Invalid atlas range response');
 if(bytes.length!==b.length||await digest(bytes)!==b.sha256)throw Error('Atlas range integrity mismatch');
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const reader=stream.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>b.count*1542)throw Error('Atlas decompression limit');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const result=new Uint8Array(total);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length;}
 return parseAtlasRows(result,b.count);
}
function decodeImage(row,palette,width,height,collision=false){
 const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;const c=canvas.getContext('2d');const image=c.createImageData(16,16);
 for(let i=0;i<256;i++){const p=row.pixels[i];if(!p)continue;image.data.set([palette[p*3],palette[p*3+1],palette[p*3+2],255],i*4);}
 c.putImageData(image,0,0);
 const target=document.createElement('canvas');target.width=width;target.height=height;const t=target.getContext('2d');t.imageSmoothingEnabled=false;
 const size=Math.max(16,Math.floor(Math.min(width,height)/16)*16);if(collision){
  let x0=16,y0=16,x1=0,y1=0;for(let i=0;i<256;i++)if(row.pixels[i]){x0=Math.min(x0,i%16);y0=Math.min(y0,Math.floor(i/16));x1=Math.max(x1,i%16+1);y1=Math.max(y1,Math.floor(i/16)+1);}
  t.drawImage(canvas,x0,y0,x1-x0,y1-y0,0,0,width,height);
 }else t.drawImage(canvas,Math.floor((width-size)/2),Math.floor((height-size)/2),size,size);
 const img=new Image();img.src=target.toDataURL('image/png');return img.decode().then(()=>img);
}
export async function attachAtlasPickup(config,prompt,{fetcher=globalThis.fetch,enabled=typeof window!=='undefined'&&typeof Image!=='undefined',cancelToken,onProgress}={}){
 if(!enabled||config.artFamily!=='retro'||!config.catalogWorldPreview||!['runner','platformer','shooter'].includes(config.gameType)||!config.preloadedImages?.collectible)return config;
 if(!/\b(?:collect(?:s|ing)?|pick up|pickup[s]?|ramasse(?:r|s|nt)?|collecte(?:r|s|nt)?|recupere(?:r|s|nt)?)\b/.test(norm(prompt)))return config;
 const stamp=(status,extra={})=>({...config,assetMeta:{...config.assetMeta,fullPixelAtlas:{status,...extra}}});
 try{
  const m=await manifest(fetcher);const need=requestedAtlasPickup(m.index,prompt);
  if(!need)return stamp('no-explicit-matching-subject',{indexedRows:m.rows,subjects:m.subjects});
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  // Curated source details still win if their exact subject and requested
  // modifiers are evidenced. Otherwise try the much larger atlas.
  const current=config.assetMeta?.slots?.collectible;const described=norm(current?.sourceMember||'');
  if(described.includes(norm(need.subject))&&need.modifiers.every(t=>described.includes(t)))return stamp('curated-source-reused',{subject:need.subject,indexedRows:m.rows,subjects:m.subjects});
  const rows=await loadAtlasSubject(m,need.subject,fetcher);const row=chooseAtlasRow(rows,need,config.layoutSeed||prompt);
  if(!row)return stamp('no-qualified-preview-candidate',{subject:need.subject,indexedRows:m.rows,subjects:m.subjects,candidates:rows.length});
  const old=config.preloadedImages.collectible,w=Math.max(16,old.naturalWidth||old.width),h=Math.max(16,old.naturalHeight||old.height);
  if(w<16||h<16||w>512||h>512)throw Error('Unsupported pickup geometry');
  const image=await decodeImage(row,await palette(m,fetcher),w,h);
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  onProgress?.('[ATLAS] '+need.subject+' from '+rows.length+' original variants; no Gemini.',90);
  return {...config,preloadedImages:{...config.preloadedImages,collectible:image},assetMeta:{...config.assetMeta,slots:{...config.assetMeta.slots,collectible:{provider:'catalog',role:'collectible',width:w,height:h,family:'retro',view:'neutral',atlasRow:row.id,atlasSubject:need.subject,atlasCaption:row.caption,sourceArchiveSha256:SHA,qualification:'preview-candidate-not-commercially-approved'}},fullPixelAtlas:{status:'selected-preview-candidate',indexedRows:m.rows,subjects:m.subjects,subject:need.subject,rowId:row.id,caption:row.caption,candidates:rows.length}}};
 }catch(e){if(e?.cancelled)throw e;onProgress?.('[ATLAS] Source unavailable; retaining previous art.',null);return stamp('unavailable',{reason:e.message});}
}


// The full atlas is a static sprite collection, not an animation library.
// Only explicit collision/loot roles with a neutral or side-readable subject
// can be filled here. No static source may become a player or enemy sheet.
export function atlasRoleRequest(index,need){
 if(!['obstacle','loot_shield','loot_melee'].includes(need.slot)||need.family!=='retro'||(need.slot==='obstacle'&&need.view!=='side'))return null;
 const subjects=Object.keys(index||{}).filter(s=>need.terms.some(t=>singular(s)===singular(translate(t))));
 if(!subjects.length)return null;
 subjects.sort((a,b)=>a.localeCompare(b));
 const modifiers=norm(need.subjectPhrase||'').split(' ').filter(x=>['red','blue','green','purple','pink','yellow','white','black','orange','golden','gold','silver'].includes(x));
 return {subject:subjects[0],modifiers:[...new Set(modifiers)]};
}
export function atlasCollisionReadable(row){
 let left=16,top=16,right=0,bottom=0;
 for(let i=0;i<256;i++)if(row.pixels[i]){left=Math.min(left,i%16);right=Math.max(right,i%16+1);top=Math.min(top,Math.floor(i/16));bottom=Math.max(bottom,Math.floor(i/16)+1);}
 const w=right-left,h=bottom-top;
 return w>=9&&h>=9&&w/h>=.72&&w/h<=1.38&&row.opaque/(w*h)>=.60;
}
export async function attachAtlasVariants(config,prompt,{fetcher=globalThis.fetch,enabled=typeof window!=='undefined'&&typeof Image!=='undefined',cancelToken,onProgress}={}){
 let result=await attachAtlasPickup(config,prompt,{fetcher,enabled,cancelToken,onProgress});
 if(!enabled||config.artFamily!=='retro'||!config.catalogWorldPreview)return result;
 const needs=contextualVariantNeeds(result,prompt).filter(n=>['obstacle','loot_shield','loot_melee'].includes(n.slot));
 if(!needs.length)return result;
 const selected=[],pending=[],imgs={...result.preloadedImages},slots={...result.assetMeta.slots};
 for(const n of needs){
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  try{
   const current=slots[n.slot],described=norm(current?.sourceMember||'');
   // Qualified native or curated source remains preferable to approximate captions.
   if(n.terms.some(t=>(' '+described+' ').includes(' '+norm(t)+' '))){
    selected.push({slot:n.slot,subject:n.subject,source:'curated'});continue;
   }
   const m=await manifest(fetcher),need=atlasRoleRequest(m.index,n);
   if(!need){pending.push({slot:n.slot,subject:n.subject,reason:'no-exact-atlas-subject'});continue;}
   const rows=await loadAtlasSubject(m,need.subject,fetcher);
   const qualified=n.slot==='obstacle'?rows.filter(atlasCollisionReadable):rows;
   const row=chooseAtlasRow(qualified,need,n.seed);
   if(!row){pending.push({slot:n.slot,subject:n.subject,reason:'no-qualified-atlas-candidate'});continue;}
   const prev=imgs[n.slot],w=Math.max(16,prev.naturalWidth||prev.width),h=Math.max(16,prev.naturalHeight||prev.height);
   if(w>512||h>512)throw Error('Unsupported asset geometry');
   const image=await decodeImage(row,await palette(m,fetcher),w,h,n.slot==='obstacle');
   if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
   imgs[n.slot]=image;slots[n.slot]={provider:'catalog',role:n.slot,width:w,height:h,family:'retro',view:n.slot==='obstacle'?'side':'neutral',atlasRow:row.id,atlasSubject:need.subject,atlasCaption:row.caption,sourceArchiveSha256:SHA,qualification:'preview-candidate-not-commercially-approved'};
   selected.push({slot:n.slot,subject:need.subject,rowId:row.id,source:'atlas'});
  }catch(e){if(e?.cancelled)throw e;pending.push({slot:n.slot,subject:n.subject,reason:'atlas-unavailable'});}
 }
 if(selected.length)onProgress?.('[ATLAS] '+selected.length+' contextual obstacles or loot slots matched.',91);
 return {...result,preloadedImages:imgs,assetMeta:{...result.assetMeta,slots,atlasVariants:{selected,pending}}};
}


// Small, on-demand source slices for explicit scenery; no whole-atlas download.
// The synthetic descriptions and licensing still require artistic/legal approval.
export async function readAtlasSceneryIndex(fetcher=globalThis.fetch){return manifest(fetcher);}
// Scan every original row of a requested subject before selecting a small,
 // deterministic, visually readable shortlist. Captions are approximate.
export function rankSceneryRows(rows,subject,prompt){
 const stop=new Set(['the','and','with','from','dans','avec','des','les','une','pour','this','that','game','pixel','art','sprite']);
 const subjectWords=new Set(singular(subject).split(' '));
 const terms=[...new Set(singular(translate(prompt)).split(' ').filter(w=>w.length>2&&!stop.has(w)&&!subjectWords.has(w)))];
 const score=r=>{
  const caption=new Set(singular(r.caption).split(' '));
  return terms.reduce((n,w)=>n+Number(caption.has(w)),0);
 };
 return rows.filter(r=>r.max<=4096&&r.opaque>=40&&r.opaque<=245)
  .map(r=>({row:r,score:score(r)}))
  .sort((a,b)=>b.score-a.score||(hash(prompt+'|'+subject+'|'+a.row.id)-hash(prompt+'|'+subject+'|'+b.row.id))||a.row.id-b.row.id)
  .map(x=>x.row);
}
export async function loadAtlasSceneryComponents(subject,seed,{fetcher=globalThis.fetch,limit=3,cancelToken}={}){
 const m=await manifest(fetcher),rows=await loadAtlasSubject(m,subject,fetcher);
 const colors=await palette(m,fetcher),results=[];
 const eligible=rankSceneryRows(rows,subject,seed);
 for(const row of eligible.slice(0,Math.min(12,Math.max(0,limit)))){
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  const image=await decodeImage(row,colors,16,16);
  const png=image.src.split(',')[1],bytes=Uint8Array.from(atob(png),x=>x.charCodeAt(0));
  const tokens=new Uint8Array(512),view=new DataView(tokens.buffer);for(let n=0;n<256;n++)view.setUint16(n*2,row.pixels[n],true);
  results.push({id:row.id,subject,caption:row.caption,png,sha256:await digest(bytes),tokenSha256:await digest(tokens)});
 }
 return results;
}


// Free creation: source candidates for an explicitly requested pickup, without
// a curated world. Only exact nouns and supported modifiers qualify. Captions
// are approximate, so these remain staging review assets, never commercial art.
export function exactAtlasPickupRequest(index,prompt){
 const need=requestedAtlasPickup(index,prompt);
 if(!need)return null;
 const p=norm(prompt);
 const match=p.match(/\b(?:collect(?:s|ing)?|pick up|pickup[s]?|ramasse(?:r|s|nt)?|collecte(?:r|s|nt)?|recupere(?:r|s|nt)?)\s+(.{2,100}?)(?=\s+(?:and|then|et|puis|while|pour|before|avant|with|avec|from|dans|in)\b|$)/);
 if(!match)return null;
 const articles=new Set(['a','an','the','some','un','une','des','du','de','les','le','la']);
 const parts=s=>singular(translate(s)).split(' ').filter(x=>x&&!articles.has(x));
 const actual=parts(match[1]).sort().join(' ');
 const supported=parts([need.subject,...need.modifiers].join(' ')).sort().join(' ');
 return actual===supported?need:null;
}
export async function resolveAtlasPickupSource(prompt,{fetcher=globalThis.fetch,cancelToken}={}){
 const m=await manifest(fetcher),need=exactAtlasPickupRequest(m.index,prompt);
 if(!need)return null;
 if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
 const rows=await loadAtlasSubject(m,need.subject,fetcher);
 const row=chooseAtlasRow(rows,need,prompt);
 if(!row)return null;
 const image=await decodeImage(row,await palette(m,fetcher),64,64);
 if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
 const png=image.src.split(',')[1],bytes=Uint8Array.from(atob(png),x=>x.charCodeAt(0));
 return {record:{id:'atlas:'+row.id,width:64,height:64,medium:'native-pixel-2d',sha256:await digest(bytes)},encoded:png,source:{index:'full-pixel-atlas/manifest.json',view:'neutral',subject:need.subject,caption:row.caption,archiveSha256:SHA,rangeSha256:m.index[need.subject].sha256,reviewOnly:true}};
}

// Static character discovery is separate from runtime animated sheets.
// Return actual decoded pixels with immutable source provenance for review or
// future compatible rig preparation. Never claim these are animated assets.
export async function resolveAtlasActorCandidates(subject,{fetcher=globalThis.fetch,cancelToken,limit=3}={}){
 const m=await manifest(fetcher),wanted=singular(translate(subject));
 if(!wanted)return {subject,count:0,items:[]};
 const labels=actorAtlasLabels(m.index,subject);
 const count=labels.reduce((n,s)=>n+m.index[s].count,0),items=[];
 // Bound range requests, but count the entire matching subject index.
 for(const label of labels.slice(0,Math.max(1,Math.min(6,limit)))){
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  const rows=await loadAtlasSubject(m,label,fetcher);
  const candidates=rankSceneryRows(rows,label,subject).slice(0,Math.max(0,Math.min(labels.length>1?1:6,limit-items.length)));
  for(const row of candidates){
   if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
   const image=await decodeImage(row,await palette(m,fetcher),64,64);
   const png=image.src.split(',')[1],bytes=Uint8Array.from(atob(png),x=>x.charCodeAt(0));
   items.push({id:'atlas:'+row.id,subject:label,caption:row.caption,png,sha256:await digest(bytes),sourceArchiveSha256:SHA,rangeSha256:m.index[label].sha256,nativeSize:16,width:64,height:64,animated:false,qualification:'preview-candidate-not-commercially-approved'});
  }
 }
 return {subject,count,items};
}

// The atlas contains named breeds and body shapes, not just exact nouns.
// Match whole subjects and noun-final character variants; exclude accessories
// and depictions. The counts are indexed candidates, not approved animation.
export function actorAtlasLabels(index,subject){
 const wanted=singular(translate(subject));
 if(!wanted)return [];
 const objects=/\b(?:toy|figurine|statue|mask|helmet|armor|armour|gauntlet|headband|plush|doll|logo|icon|painting|portrait|skeleton|skull|head|torso|leg|arm|hand|egg|web|plant|jar|bottle|cage|box|basket|of)\b/;
 return Object.keys(index||{}).filter(label=>{
  const value=singular(label);
  return value===wanted||(!objects.test(value)&&value.endsWith(' '+wanted));
 }).sort((a,b)=>Number(singular(b)===wanted)-Number(singular(a)===wanted)||a.length-b.length||a.localeCompare(b));
}
// Static creatures can be genuine Runner obstacles. They are never promoted
// to an animated character atlas. Preserve the existing collider readability
// gate and original archive/range hashes.
export async function resolveAtlasCreatureObstacle(subject,{fetcher=globalThis.fetch,cancelToken}={}){
 const m=await manifest(fetcher),labels=actorAtlasLabels(m.index,subject);
 for(const label of labels.slice(0,4)){
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  const rows=await loadAtlasSubject(m,label,fetcher);
  const row=chooseAtlasRow(rows.filter(atlasCollisionReadable),{subject:label,modifiers:[]},subject);
  if(!row)continue;
  const image=await decodeImage(row,await palette(m,fetcher),64,64,true);
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  const png=image.src.split(',')[1],bytes=Uint8Array.from(atob(png),x=>x.charCodeAt(0));
  return {record:{id:'atlas:'+row.id,width:64,height:64,medium:'native-pixel-2d',sha256:await digest(bytes)},encoded:png,source:{index:'full-pixel-atlas/manifest.json',view:'side',subject:label,caption:row.caption,archiveSha256:SHA,rangeSha256:m.index[label].sha256,reviewOnly:true}};
 }
 return null;
}
