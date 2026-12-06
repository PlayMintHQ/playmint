import {readAtlasSceneryIndex,loadAtlasSceneryComponents} from './fullPixelAtlas.js';
import {canComposePrompt,chooseEnvironmentComponent,environmentRequests,openAtlasSceneryPlan} from './universalPrompt.js';
import {loadCatalogWorld,NATIVE_WORLD_KEY} from './catalogWorldPreview.js';
import {makeArtDirection} from '../visualQuality/direction.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {applyNewGameSettings} from '../gameplaySettings.js';
import {attachSourceDetails} from './sourceDetailLibrary.js';
const HASH='6c9771d1f0db422d7f360f3104bef1fc3cfebf87b6caba2dc7b1a6c1bcb7f24b';
let bank;
async function loadBank(){
 bank??=fetch('/assets/contextual-variants/environment-bank.json').then(async r=>{if(!r.ok)throw Error('Environment bank unavailable');const d=await r.json();if(d.version!==1||d.archiveSha256!==HASH||d.status!=='preview-candidates-not-commercially-approved'||!Array.isArray(d.records))throw Error('Invalid environment bank');return d.records;}).catch(e=>{bank=null;throw e;});
 return bank;
}
export async function resolveOpenPrompt(plan){
 if(typeof window==='undefined'||plan.family!=='retro'||plan.view!=='side'||plan.recipe||plan.namedCast.length||plan.qualityUpgrade)return null;
 try{const m=await readAtlasSceneryIndex();return openAtlasSceneryPlan(plan,m.index);}catch{return null;}
}
async function loadPromptComponents(plan){
 const bank=await loadBank();
 if(!plan.recipe.dynamic)return bank;
 const missing=environmentRequests(plan).filter(s=>!bank.some(r=>r.subject===s));
 const extra=await Promise.all(missing.map(s=>loadAtlasSceneryComponents(s,plan.prompt)));
 return [...bank,...extra.flat()];
}
async function decode(r){
 const bytes=Uint8Array.from(atob(r.png),c=>c.charCodeAt(0));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==r.sha256)throw Error('Environment source checksum mismatch');
 const im=new Image();im.src='data:image/png;base64,'+r.png;await im.decode();
 if(im.naturalWidth!==16||im.naturalHeight!==16)throw Error('Incorrect native dimensions');return im;
}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingEnabled=false;return {c,x};}
function seedInt(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
async function canvasImage(c,scale=1){const {c:o,x}=canvas(c.width*scale,c.height*scale);x.drawImage(c,0,0,o.width,o.height);const im=new Image();im.src=o.toDataURL('image/png');await im.decode();return im;}
export function selectEnvironmentComponents(plan,records){
 const result={};for(const subject of environmentRequests(plan)){
  const chosen=Array.from({length:3},(_,i)=>chooseEnvironmentComponent(records,subject,plan.prompt,i)).filter(Boolean);
  if(!chosen.length)throw Error('Missing environment component: '+subject);
  result[subject]=[...new Map(chosen.map(r=>[r.id,r])).values()];
 }return result;
}
async function render(plan,components){
 const w=plan.recipe;const images={};
 for(const [subject,rows] of Object.entries(components))images[subject]=await Promise.all(rows.map(decode));
 const {c:bg,x}=canvas(256,128);const p=w.palette;
 x.fillStyle=p[0];x.fillRect(0,0,256,128);
 // Distant landscape, then separately selected original architecture and flora.
 x.fillStyle=p[1];for(let i=0;i<256;i+=4){const h=12+Math.round(9*Math.sin(i/26)+4*Math.cos(i/11));x.fillRect(i,78-h,4,h+50);}
 x.fillStyle=p[2];x.fillRect(0,92,256,36);
 const seed=seedInt(plan.prompt);
 const order=w.scenery;
 for(let layer=0;layer<2;layer++){
  for(let i=0;i<9;i++){
   const subject=order[(i+layer)%order.length],variants=images[subject],im=variants[(i+layer+seed)%variants.length];
   const large=!/grass tuft|sand pile/.test(subject);const scale=large?(layer?2:1):1;
   const size=16*scale,px=(i*29+((seed>>>((i%4)*4))&7)+layer*11)%256,py=(layer?112:91)-size;
   x.globalAlpha=layer?1:.70;x.drawImage(im,px,py,size,size);
  }
 }x.globalAlpha=1;
 const tile=(width,height)=>{const {c,x}=canvas(width,height);x.fillStyle=p[3];x.fillRect(0,0,width,height);
  const a=images[w.material][0];const sample=canvas(16,16);sample.x.drawImage(a,0,0);const data=sample.x.getImageData(0,0,16,16).data;
  const colors=[];for(let i=0;i<data.length;i+=4)if(data[i+3]&&data[i]+data[i+1]+data[i+2]>100)colors.push('rgb('+data[i]+','+data[i+1]+','+data[i+2]+')');
  if(!colors.length)throw Error('No source palette');
  for(let y=2;y<height;y+=2)for(let k=0;k<width;k+=2){const n=(k*23+y*19+seed)%colors.length;x.fillStyle=colors[n];x.fillRect(k,y,2,2);}
  x.fillStyle=p[2];x.fillRect(0,0,width,2);x.fillStyle=p[1];x.fillRect(0,0,width,1);return c;};
 const sprite=subject=>{const {c,x}=canvas(16,16);x.drawImage(images[subject][0],0,0);return c;};
 return {background_far:await canvasImage(bg,2),floor:await canvasImage(tile(64,32),2),platform:await canvasImage(tile(64,16),2),obstacle:await canvasImage(sprite(w.obstacle),4),exit_exit:await canvasImage(sprite(w.gate),4),exit_finish:await canvasImage(sprite(w.gate),4),exit_boss:await canvasImage(sprite(w.gate),4)};
}
export async function composePromptWorld(config,plan,{overrides,onProgress,cancelToken,load=loadCatalogWorld,loadComponents=loadPromptComponents,renderer=render,details=attachSourceDetails}={}){
 if(!canComposePrompt(plan))throw Error('No compatible modular environment');
 const stop=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};stop();
 onProgress?.('[PROMPT] Selecting independent original scenery, materials and props.',74);
 const [base,records]=await Promise.all([load(config.gameType,NATIVE_WORLD_KEY),loadComponents(plan)]);
 const selected=selectEnvironmentComponents(plan,records),rendered=await renderer(plan,selected);stop();
 const images={...base.preloadedImages},slots={...base.assetMeta.slots};
 // Remove previous forest-specific details instead of relabelling them.
 for(const k of Object.keys(images))if(k==='exit'||k.startsWith('exit_')||k.startsWith('surface_')){delete images[k];delete slots[k];}
 const w=plan.recipe;
 const next={...config,artFamily:'retro',artFamilyChoice:'retro',gameName:w.name,themeKey:w.theme,secondaryThemeKey:w.theme,sourcePrompt:plan.prompt,layoutSeed:plan.prompt+'|'+config.gameType,dynamicAssetUrls:true,catalogWorldPreview:NATIVE_WORLD_KEY,autoSaveExempt:true,loot:{...config.loot,version:1,chests:true},preloadedImages:images};
 const direction=makeArtDirection(next,{});const world=contextualWorld(next,direction).world;
 for(const [slot,im] of Object.entries(rendered)){
  const subjects=slot==='background_far'?w.scenery:slot==='obstacle'?[w.obstacle]:slot.startsWith('exit_')?[w.gate]:[w.material];
  const refs=subjects.flatMap(s=>selected[s]).map(r=>({rowId:r.id,subject:r.subject,sha256:r.sha256,tokenSha256:r.tokenSha256}));
  images[slot]=im;slots[slot]={provider:'catalog',role:slot,width:im.naturalWidth||im.width,height:im.naturalHeight||im.height,medium:'atlas-composite-preview',sourceArchiveSha256:HASH,sources:refs,qualification:'preview-candidate-not-commercially-approved',family:'retro',world,view:'side',...(slot.startsWith('exit_')?{kind:slot.slice(5),tileable:false}:{})};
 }
 const pending=[];
 if(plan.monsters&&config.gameType==='runner')pending.push({slot:'gameplay',subject:'active monsters',reason:'runner has no combat encounter mechanic'});
 // Generic source actors are explicitly marked as reused, never claimed as a
 // new culturally specific animated cast.
 next.assetMeta={...base.assetMeta,slots,tags:[w.id,w.theme],visualQuality:{version:1,direction},cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]},catalogCreator:{coverage:'modular-original-sprite-composition',notApproved:true},universalPrompt:{world:w.id,sourceSubjects:Object.keys(selected),genericCastReused:true,pending,commerciallyApproved:false}};
 const out=await details(applyNewGameSettings(next,{difficulty:config.difficulty||5,...overrides}));stop();
 onProgress?.('[PROMPT] '+Object.keys(selected).length+' source categories assembled; existing compatible animated cast reused.',92);
 return out;
}
