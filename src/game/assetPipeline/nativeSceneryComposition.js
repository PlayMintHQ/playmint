// Preview-only composition of original art, preserving source identity and
// native pixel geometry. No AI, no fabricated attribution.
import {readNativeSourceIndex,verifiedNativeImage} from './nativeAnimationLibrary.js';
const SIDE='1db88b28715f5dd9aabc80b69c055ae8b0727ac153ebde3cfebfd62c2a8f366a';
const GOTHIC='081a88f814d1c38b57a97af3659723bb15ed655e00847fcba0d8c08f4b98757f';
const ATLAS='6c9771d1f0db422d7f360f3104bef1fc3cfebf87b6caba2dc7b1a6c1bcb7f24b';
const HEX=/^[a-f0-9]{64}$/;
const root='/assets/native-source-library/';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const specs={
 sky:[SIDE,'sunny-rocky-mountains/PNG/sunny-mountains-sky.png',256,224],
 mountains:[SIDE,'sunny-rocky-mountains/PNG/sunny-mountains-far-back.png',256,224],
 hills:[SIDE,'sunny-rocky-mountains/PNG/sunny-mountains-hills.png',256,224],
 trees:[SIDE,'sunny-rocky-mountains/PNG/sunny-mountains-trees.png',66,106],
 masonry:[GOTHIC,'Gothic-Castle-Files/PNG/layers/gothic-castle-tileset.png',336,240]
};
export function nativeSceneryRecipe(plan){
 if(plan?.family!=='retro'||plan.view!=='side'||!['runner','platformer'].includes(plan.mode)||plan.mixed||plan.qualityUpgrade||!plan.recipe?.scenery?.includes('castle'))return null;
 const p=norm(plan.prompt);
 // Do not turn a castle interior, night scene, snow or exotic geography into
 // a sunny exterior. Other subjects retain their exact original resolver.
 if(/\b(?:inside|interior|interieur|night|nuit|dark|sombre|gothic|gothique|snow|neige|winter|hiver|ice|glace|haunted|hante|desert|afric\w*|japan|japon|floating|flottant|lava|lave|underwater|subaquatique)\b/.test(p))return null;
 if(!plan.recipe.scenery.includes('oak tree'))return null;
 return 'castle-exterior';
}
export function selectNativeScenerySources(records,plan){
 if(!nativeSceneryRecipe(plan))return null;
 const out={};
 for(const [role,[pin,suffix,w,h]] of Object.entries(specs)){
  const found=(records||[]).filter(r=>r.archiveSha256===pin&&r.family==='retro'&&r.view==='side'&&r.medium==='native-pixel-2d'&&r.sourceMember?.endsWith(suffix)&&r.width===w&&r.height===h&&HEX.test(r.sha256||'')&&/^\/assets\/native-source-library\/(?:side|gothic)-[a-f0-9]{24}\.png$/.test(r.url||''));
  if(found.length!==1)return null;
  out[role]=found[0];
 }
 return out;
}
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;
 return {c,x};
}
async function image(c){
 const im=new Image();im.src=c.toDataURL('image/png');await im.decode();return im;
}
function stampSource(r){return {sourceMember:r.sourceMember,sha256:r.sha256,archiveSha256:r.archiveSha256,sourcePage:r.sourcePage};}
// Choose a fully opaque, low-chroma textured cell from the actual masonry
// tilesheet. Refuse transparent edge/special-effect cells. Score is technical
// suitability, not a claim that the source has undergone art review.
export function rankMasonryTiles(data,w,h,cell=16){
 const out=[];
 if(!data||data.length!==w*h*4||!Number.isInteger(cell)||cell<4)return out;
 for(let y=0;y+cell<=h;y+=cell)for(let x=0;x+cell<=w;x+=cell){
  let opaque=0,sum=0,sat=0,sum2=0,edge=0;
  for(let j=0;j<cell;j++)for(let i=0;i<cell;i++){
   const k=((y+j)*w+x+i)*4,r=data[k],g=data[k+1],b=data[k+2];
   if(data[k+3]<250)continue;
   opaque++;const l=(r+g+b)/3;sum+=l;sum2+=l*l;sat+=Math.max(r,g,b)-Math.min(r,g,b);
   if(i===0||j===0||i===cell-1||j===cell-1)edge+=l;
  }
  if(opaque!==cell*cell)continue;
  const mean=sum/opaque,dev=Math.sqrt(Math.max(0,sum2/opaque-mean*mean)),chroma=sat/opaque;
  if(mean<27||mean>204||dev<5||chroma>85)continue;
  const border=edge/(4*cell-4);
  out.push({x,y,cell,score:Math.min(dev,34)-chroma*.60-Math.abs(mean-105)*.16-Math.abs(border-mean)*.12});
 }
 return out.sort((a,b)=>b.score-a.score||a.y-b.y||a.x-b.x);
}
export function castleStructure(width=240){
 // A keep, two towers and a curtain wall with alternating crenellations.
 // All parts share a baseline; no oversized whole-castle icon.
 const h=144,x=Math.floor((width-224)/2);
 return {width,height:h,baseline:128,parts:[
  {kind:'wall',x:x+16,y:70,w:192,h:58},
  {kind:'keep',x:x+80,y:26,w:64,h:102},
  {kind:'tower',x:x,y:38,w:48,h:90},
  {kind:'tower',x:x+176,y:54,w:48,h:74}
 ],gate:{x:x+98,y:96,w:28,h:32}};
}
function tileFill(ctx,texture,rect){
 ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.w,rect.h);ctx.clip();
 for(let y=rect.y;y<rect.y+rect.h;y+=16)for(let x=rect.x;x<rect.x+rect.w;x+=16)ctx.drawImage(texture,x,y);
 ctx.restore();
}
function renderCastle(tile){
 const plan=castleStructure(),{c,x}=canvas(plan.width,plan.height);
 for(const p of plan.parts){
  x.fillStyle='#242d3c';x.fillRect(p.x-1,p.y-1,p.w+2,p.h+1);tileFill(x,tile,p);
  x.fillStyle='rgba(12,21,32,.24)';x.fillRect(p.x+p.w-7,p.y,7,p.h);
  x.fillStyle='rgba(222,220,184,.16)';x.fillRect(p.x,p.y,3,p.h);
  for(let i=0;i<p.w;i+=16){
   x.fillStyle='#283544';x.fillRect(p.x+i,p.y-8,10,9);
   tileFill(x,tile,{x:p.x+i+1,y:p.y-7,w:8,h:7});
  }
  if(p.kind!=='wall'){
   // Stepped projecting cornice, stone seams and a recessed lower arcade.
   x.fillStyle='#303b48';x.fillRect(p.x-2,p.y+5,p.w+4,3);
   x.fillStyle='#89939a';x.fillRect(p.x-2,p.y+5,p.w+4,1);
   x.fillStyle='#253240';x.fillRect(p.x-1,p.y+p.h-9,p.w+2,3);
   x.fillStyle='rgba(12,21,32,.24)';for(let yy=p.y+13;yy<p.y+p.h-9;yy+=16)x.fillRect(p.x,yy,p.w,1);
  }
  if(p.kind!=='wall')for(let yy=p.y+20;yy<p.y+p.h-20;yy+=27){
   const cx=p.x+Math.floor(p.w/2)-5;
   x.fillStyle='#172435';x.fillRect(cx+2,yy-2,6,2);x.fillRect(cx,yy,10,15);
   x.fillStyle='#877d64';x.fillRect(cx,yy+15,10,2);
  }
 }
 const g=plan.gate;
 x.fillStyle='#202837';x.fillRect(g.x+6,g.y-5,g.w-12,5);x.fillRect(g.x+2,g.y-2,g.w-4,2);x.fillRect(g.x,g.y,g.w,g.h);
 x.fillStyle='#443a36';x.fillRect(g.x+5,g.y+1,g.w-10,g.h-1);
 x.fillStyle='#211f27';for(let i=7;i<g.w-3;i+=5)x.fillRect(g.x+i,g.y+1,2,g.h-1);
 x.fillStyle='#af9c76';x.fillRect(g.x+g.w-11,g.y+16,3,3);
 return c;
}
function repeat(ctx,im,w,y,step=im.width){
 for(let x=0;x<w;x+=step)ctx.drawImage(im,x,y);
}
function getTile(im){
 const {c,x}=canvas(im.naturalWidth||im.width,im.naturalHeight||im.height);
 x.drawImage(im,0,0);const data=x.getImageData(0,0,c.width,c.height).data;
 const choices=rankMasonryTiles(data,c.width,c.height);
 if(!choices.length)throw Error('No opaque masonry tile');
 const best=choices[0],{c:t,x:tx}=canvas(16,16);
 tx.drawImage(im,best.x,best.y,16,16,0,0,16,16);
 // The source is textured but its brown/gold ramp clashes with stonework.
 // Preserve pixel detail, derive a muted slate palette for this recipe.
 const d=tx.getImageData(0,0,16,16);
 for(let i=0;i<d.data.length;i+=4){const l=.2126*d.data[i]+.7152*d.data[i+1]+.0722*d.data[i+2];const v=Math.round(36+l*.83);d.data[i]=Math.max(0,Math.min(255,v-5));d.data[i+1]=Math.max(0,Math.min(255,v+1));d.data[i+2]=Math.max(0,Math.min(255,v+9));}
 tx.putImageData(d,0,0);
 return {tile:t,cell:best};
}
function floorTexture(tile,height){
 const {c,x}=canvas(96,height);
 tileFill(x,tile,{x:0,y:0,w:96,h:height});
 for(let y=0;y<height;y+=16){
  x.fillStyle='rgba(14,22,32,.35)';x.fillRect(0,y,96,1);
 }
 x.fillStyle='#343d47';x.fillRect(0,0,96,2);
 x.fillStyle='rgba(205,201,170,.28)';x.fillRect(0,2,96,2);
 return c;
}
async function decodeOak(r){
 if(r?.subject!=='oak tree'||!Number.isSafeInteger(r.id)||!HEX.test(r.sha256||'')||!HEX.test(r.tokenSha256||'')||typeof r.png!=='string')throw Error('Oak source missing');
 const bytes=Uint8Array.from(atob(r.png),c=>c.charCodeAt(0));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==r.sha256)throw Error('Oak digest mismatch');
 const im=new Image();im.src='data:image/png;base64,'+r.png;await im.decode();
 if(im.naturalWidth!==16||im.naturalHeight!==16)throw Error('Oak source geometry');
 return im;
}
export async function composeNativeScenery(plan,selected,{fetcher=globalThis.fetch,enabled=typeof window!=='undefined'&&typeof Image!=='undefined',cancelToken}={}){
 if(!enabled||!nativeSceneryRecipe(plan))return null;
 const stop=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};stop();
 try{
  const refs=selectNativeScenerySources(await readNativeSourceIndex(fetcher,'sources'),plan);
  if(!refs)return null;
  const art=Object.fromEntries(await Promise.all(Object.entries(refs).map(async([k,r])=>[k,await verifiedNativeImage(r,fetcher)])));
  const oakRows=(selected?.['oak tree']||[]).slice(0,3);
  if(!oakRows.length)return null;
  const oaks=await Promise.all(oakRows.map(decodeOak));stop();
  const W=768;
  const far=canvas(W,224);far.x.fillStyle='#93b8c2';far.x.fillRect(0,0,W,224);
  repeat(far.x,art.sky,W,0);repeat(far.x,art.mountains,W,0);repeat(far.x,art.hills,W,0);
  const px=far.x.getImageData(0,0,1,1).data,skyColor=(px[0]<<16)|(px[1]<<8)|px[2];
  const groundColor=0x354f38;
  const mid=canvas(W,144),near=canvas(W,64);
  const {tile,cell}=getTile(art.masonry),castle=renderCastle(tile);
  // One grounded architectural silhouette per period, with room for its
  // surroundings. At x=384 it is also centred on the first mobile frame.
  mid.x.drawImage(castle,(W-castle.width)/2,144-castle.height+16);
  // Native tree layer at its own pixel scale, not a scaled-up 16px icon.
  // Leave the central castle visible. Exact oak sprites remain foreground
  // details; the native trees are not asserted to be botanically identified.
  // Reject opaque rectangular background sources. Only an isolated tree
  // with transparent corners can be overlaid over the panorama.
  const tree=canvas(66,106);tree.x.drawImage(art.trees,0,0);
  const a=tree.x.getImageData(0,0,66,106).data;
  const corners=[0,65,105*66,106*66-1];
  if(corners.every(i=>a[4*i+3]<32)){
   for(const x of [30,110,180,520,600,680])mid.x.drawImage(art.trees,x,144-106);
  }
  for(const [i,x] of [8,96,183,540,633,712].entries()){
   const im=oaks[i%oaks.length];const size=i%2?32:40;near.x.drawImage(im,x,64-size,size,size);
  }
  // Restrained original foreground grass silhouettes at the common baseline.
  near.x.fillStyle='#354f38';for(let i=0;i<W;i+=9){const h=2+(i*17%7);near.x.fillRect(i,64-h,2,h);}
  const layers={background_far:far.c,background_mid:mid.c,background_near:near.c,floor:floorTexture(tile,48),platform:floorTexture(tile,16)};
  const result={};for(const [slot,c] of Object.entries(layers))result[slot]=await image(c);
  const refsBySlot={background_far:['sky','mountains','hills'],background_mid:['trees','masonry'],background_near:[],floor:['masonry'],platform:['masonry']};
  const sourceMeta=Object.fromEntries(Object.entries(refsBySlot).map(([s,keys])=>[s,keys.map(k=>stampSource(refs[k]))]));
  sourceMeta.background_near=oakRows.map(r=>({rowId:r.id,subject:r.subject,sha256:r.sha256,tokenSha256:r.tokenSha256,archiveSha256:ATLAS}));
  return {version:1,recipe:'castle-exterior',images:result,sourceMeta,masonryCell:{x:cell.x,y:cell.y,size:16},skyColor,groundColor,commerciallyApproved:false};
 }catch(e){if(e?.cancelled)throw e;return null;}
}
// One uniform, modest palette treatment for source actors. Pixel and alpha
// geometry are unchanged, so sprite-sheet frame and collision metadata stay valid.
export async function gradeSourceActor(im){
 const {c,x}=canvas(im.naturalWidth||im.width,im.naturalHeight||im.height);
 x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height),p=d.data;
 for(let i=0;i<p.length;i+=4){if(!p[i+3])continue;const l=(p[i]+p[i+1]+p[i+2])/3;
  const k=.90; p[i]=Math.round(p[i]*k+l*(1-k)*1.03);p[i+1]=Math.round(p[i+1]*k+l*(1-k));p[i+2]=Math.round(p[i+2]*k+l*(1-k)*.98);
 }
 x.putImageData(d,0,0);return image(c);
}
