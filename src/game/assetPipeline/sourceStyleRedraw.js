// Local source-art reconstruction for comparison ONLY. This is not a certified
// hand-painted or photorealistic pack. All gameplay/animation indices survive.
import {makeArtDirection} from '../visualQuality/direction.js';
import {planLibraryFirst} from './libraryFirstResolver.js';
import {NATIVE_WORLD_KEY,isCatalogWorldPreview} from './catalogWorldPreview.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';

const clamp=(n,lo=0,hi=255)=>Math.max(lo,Math.min(hi,n));
const dim=im=>[im.naturalWidth||im.width,im.naturalHeight||im.height];
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const check=t=>{if(t?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};
export const styleRedrawEligible=(source,family)=>source?.artFamily==='retro'&&source.catalogWorldPreview===NATIVE_WORLD_KEY&&['platformer','runner'].includes(source.gameType)&&['illustrated','cinematic'].includes(family)&&isCatalogWorldPreview(source);
export function scaleAnimationGeometry(f,scale){
 if(!f)return undefined;
 const box=f.idleBox;
 return {...f,frameWidth:f.frameWidth*scale,frameHeight:f.frameHeight*scale,width:f.cols*f.frameWidth*scale,height:f.rows*f.frameHeight*scale,idleBox:Object.fromEntries(Object.entries(box).map(([k,v])=>[k,v*scale])),sourceGeometry:{frameWidth:f.frameWidth,frameHeight:f.frameHeight,idleBox:{...box},scale}};
}
// Trace closed colour-region boundaries from the original sprite. The painter
// uses curved paths and material gradients, not a screen-wide tint or overlay.
export function traceRegions(rgba,w,h){
 const groups=new Map(),ids=new Int32Array(w*h).fill(-1),colors=[];
 const keys=new Map();
 for(let i=0;i<ids.length;i++){
  const p=i*4;if(rgba[p+3]<128)continue;
  const key=(rgba[p]>>5)*64+(rgba[p+1]>>5)*8+(rgba[p+2]>>5);
  let id=keys.get(key);if(id===undefined){id=colors.length;keys.set(key,id);colors.push([0,0,0,0]);groups.set(id,[]);}
  ids[i]=id;const c=colors[id];c[0]+=rgba[p];c[1]+=rgba[p+1];c[2]+=rgba[p+2];c[3]++;
 }
 const at=(x,y)=>x<0||y<0||x>=w||y>=h?-1:ids[y*w+x],stride=w+1;
 const edge=(g,x,y,X,Y)=>g.push([y*stride+x,Y*stride+X]);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const id=at(x,y);if(id<0)continue;const g=groups.get(id);
  if(at(x,y-1)!==id)edge(g,x,y,x+1,y);
  if(at(x+1,y)!==id)edge(g,x+1,y,x+1,y+1);
  if(at(x,y+1)!==id)edge(g,x+1,y+1,x,y+1);
  if(at(x-1,y)!==id)edge(g,x,y+1,x,y);
 }
 const point=i=>[i%stride,Math.floor(i/stride)];
 return [...groups].map(([id,edges])=>{
  const starts=new Map();for(const [a,b] of edges){if(!starts.has(a))starts.set(a,[]);starts.get(a).push(b);}
  const loops=[];let remaining=edges.length;
  for(const [first] of edges)while(starts.get(first)?.length){
   const loop=[first];let p=first;
   for(let i=0;i<=edges.length;i++){
    const list=starts.get(p);if(!list?.length)break;
    const next=list.pop();remaining--;p=next;
    if(p===first){if(loop.length>=4)loops.push(loop.map(point));break;}loop.push(p);
   }
  }
  const c=colors[id];return {rgb:c.slice(0,3).map(v=>Math.round(v/c[3])),loops};
 }).filter(g=>g.loops.length);
}
function drawRegion(ctx,region,w,h,family){
 const path=new Path2D();
 for(const loop of region.loops){
  const n=loop.length;
  const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const start=mid(loop[n-1],loop[0]);path.moveTo(...start);
  for(let i=0;i<n;i++){const a=loop[i],b=mid(a,loop[(i+1)%n]);path.quadraticCurveTo(a[0],a[1],b[0],b[1]);}path.closePath();
 }
 const [r,g,b]=region.rgb,cin=family==='cinematic';
 const rgb=(k,add=0)=>'rgb('+[r,g,b].map((x,i)=>Math.round(clamp(x*k+add+(cin?(i===0?3:i===2?-2:0):0)))).join(',')+')';
 const gradient=ctx.createLinearGradient(0,0,w*.35,h);
 gradient.addColorStop(0,rgb(cin?1.18:1.10,cin?12:5));gradient.addColorStop(.46,rgb(1));gradient.addColorStop(1,rgb(cin?.67:.88));
 ctx.fillStyle=gradient;ctx.fill(path,'evenodd');
}
function redrawFrame(input,sx,sy,w,h,output,dx,dy,scale,family){
 const a=canvas(w,h),ax=a.getContext('2d',{willReadFrequently:true});ax.drawImage(input,sx,sy,w,h,0,0,w,h);
 const rgba=ax.getImageData(0,0,w,h).data,ctx=output.getContext('2d');
 ctx.save();ctx.translate(dx,dy);ctx.scale(scale,scale);
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
 // Soft base fills subpixel joins; all opaque regions are then repainted as paths.
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(a,0,0);
 for(const region of traceRegions(rgba,w,h))drawRegion(ctx,region,w,h,family);
 ctx.restore();
}
const rng=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return ()=>{h=(Math.imul(h,1664525)+1013904223)|0;return(h>>>0)/4294967296;};};
function sahelBackdrop(seed,family){
 const c=canvas(1024,512),x=c.getContext('2d'),rand=rng(seed),cin=family==='cinematic';
 const sky=x.createLinearGradient(0,0,0,420);sky.addColorStop(0,cin?'#33566d':'#83bfcd');sky.addColorStop(.56,cin?'#f0a768':'#e5d7a2');sky.addColorStop(1,cin?'#f6c587':'#f9e3b4');x.fillStyle=sky;x.fillRect(0,0,1024,512);
 const sun=x.createRadialGradient(760,127,8,760,127,cin?110:52);sun.addColorStop(0,'#fff6ce');sun.addColorStop(.4,'#ffe9b7');sun.addColorStop(1,'#ffe5b000');x.fillStyle=sun;x.fillRect(0,0,1024,300);
 for(let layer=0;layer<3;layer++){
  x.fillStyle=(cin?['#a17e70','#a77c5c','#b08758']:['#a5a58b','#bfa879','#c5a06c'])[layer];x.beginPath();x.moveTo(0,512);
  for(let i=0;i<=1024;i+=16)x.lineTo(i,280+layer*25+Math.sin(i/(100-layer*15)+layer)*14+Math.cos(i/38)*4);x.lineTo(1024,512);x.closePath();x.fill();
 }
 const ground=x.createLinearGradient(0,300,0,512);ground.addColorStop(0,cin?'#c29762':'#d7b87e');ground.addColorStop(1,cin?'#785039':'#a77a4b');x.fillStyle=ground;x.fillRect(0,345,1024,167);
 function tree(px,py,s,baobab){
  x.save();x.translate(px,py);x.scale(s,s);
  const bark=x.createLinearGradient(-18,0,20,0);bark.addColorStop(0,'#62422f');bark.addColorStop(.4,'#ad8053');bark.addColorStop(1,'#5b402c');x.fillStyle=bark;x.beginPath();x.moveTo(-17,0);x.bezierCurveTo(-9,-32,-12,-64,-5,-84);x.lineTo(6,-84);x.bezierCurveTo(8,-48,11,-18,18,0);x.closePath();x.fill();
  x.strokeStyle='#72503a';x.lineWidth=baobab?9:5;x.lineCap='round';
  for(let n=0;n<6;n++){const side=n<3?-1:1;x.beginPath();x.moveTo(0,-65+n%3*8);x.quadraticCurveTo(side*13,-91,side*(22+n%3*13),-105+n%3*5);x.stroke();}
  for(let n=0;n<19;n++){let px=(rand()-.5)*(baobab?115:152),py=-99-rand()*25;const rx=12+rand()*22,ry=7+rand()*9;const g=x.createLinearGradient(px,py-ry,px,py+ry);g.addColorStop(0,cin?'#818749':'#79994f');g.addColorStop(1,cin?'#3f5036':'#3e623d');x.fillStyle=g;x.beginPath();x.ellipse(px,py,rx,ry,0,0,Math.PI*2);x.fill();}
  x.restore();
 }
 function hut(px,py,s){
  x.save();x.translate(px,py);x.scale(s,s);
  x.fillStyle='#51382355';x.beginPath();x.ellipse(17,1,69,11,0,0,Math.PI*2);x.fill();
  const wall=x.createLinearGradient(-45,0,45,0);wall.addColorStop(0,cin?'#935a37':'#c48952');wall.addColorStop(.38,cin?'#dca473':'#e2b47a');wall.addColorStop(1,cin?'#744631':'#af7949');x.fillStyle=wall;x.beginPath();x.moveTo(-44,-3);x.lineTo(-44,-55);x.quadraticCurveTo(0,-66,44,-55);x.lineTo(44,-3);x.quadraticCurveTo(0,6,-44,-3);x.fill();
  const roof=x.createLinearGradient(-40,-80,32,-31);roof.addColorStop(0,cin?'#e7b369':'#e9c380');roof.addColorStop(.65,cin?'#a56b3c':'#b68b49');roof.addColorStop(1,'#73502f');x.fillStyle=roof;x.beginPath();x.moveTo(-58,-53);x.quadraticCurveTo(-24,-88,-2,-105);x.quadraticCurveTo(26,-92,59,-53);x.quadraticCurveTo(0,-40,-58,-53);x.fill();
  x.strokeStyle='#62401f55';x.lineWidth=.85;for(let n=0;n<32;n++){const dx=(n/31-.5)*104;x.beginPath();x.moveTo(-2+(rand()-.5)*8,-99+rand()*9);x.quadraticCurveTo(dx*.4,-75,dx,-53+rand()*4);x.stroke();}
  x.fillStyle='#52372a';x.beginPath();x.moveTo(-13,0);x.lineTo(-13,-30);x.quadraticCurveTo(0,-44,13,-30);x.lineTo(13,0);x.fill();x.strokeStyle='#e3b17d';x.lineWidth=2;x.stroke();
  for(let n=0;n<55;n++){const a=-40+rand()*80,b=-47+rand()*43;if(Math.abs(a)<16&&b>-35)continue;x.fillStyle=n%2?'#7b57382b':'#f4d2a033';x.fillRect(a,b,1+rand()*3,1);}
  x.restore();
 }
 for(let i=0;i<11;i++){let p=i*104+rand()*45;tree(p,330+rand()*17,.35+rand()*.19,i%2===0);}
 for(let i=0;i<7;i++){const px=70+i*145+(rand()-.5)*42;hut(px,398+rand()*10,.66+rand()*.25);}
 for(let i=0;i<5;i++)tree(i*251+28,415+rand()*15,.72+rand()*.20,i%2===0);
 for(let i=0;i<420;i++){const a=rand()*1024,b=365+rand()*147;const t=(b-350)/160;x.strokeStyle=i%3?'#5e53362c':'#f1d29452';x.lineWidth=.6+t;x.beginPath();x.moveTo(a,b);x.lineTo(a+(rand()-.5)*9,b-(1+rand()*5)*t);x.stroke();}
 return c;
}
async function asImage(c){
 const im=new Image();im.src=c.toDataURL('image/png');await im.decode();return im;
}
async function redraw(input,meta,slot,family,source){
 const [w,h]=dim(input),f=meta.frames;
 if(slot==='background_far'&&contextualWorld(source).world==='sahel')return {image:await asImage(sahelBackdrop(source.layoutSeed||source.sourcePrompt,family)),frames:null};
 if(f){
  const scale=w*2<=4096&&h*2<=4096?2:1,output=canvas(w*scale,h*scale);
  for(let j=0;j<f.rows;j++)for(let i=0;i<f.cols;i++)redrawFrame(input,i*f.frameWidth,j*f.frameHeight,f.frameWidth,f.frameHeight,output,i*f.frameWidth*scale,j*f.frameHeight*scale,scale,family);
  return {image:await asImage(output),frames:scaleAnimationGeometry(f,scale)};
 }
 // Static collision textures retain their original sizes and tile periods.
 const output=canvas(w,h);
 if(w*h>300000){const ctx=output.getContext('2d');ctx.drawImage(input,0,0);return {image:await asImage(output),frames:null,unchanged:true};}
 redrawFrame(input,0,0,w,h,output,0,0,1,family);return {image:await asImage(output),frames:null};
}
export async function redrawSourceStyle(source,family,{cancelToken,onProgress,renderer=redraw,planner=planLibraryFirst}={}){
 if(!styleRedrawEligible(source,family))throw Error('No safe source-art reconstruction for this mode/style.');
 const images={},slots={},entries=Object.entries(source.preloadedImages),ctx=contextualWorld(source);
 for(let i=0;i<entries.length;i++){
  check(cancelToken);const [slot,old]=entries[i],meta=source.assetMeta.slots[slot];if(!meta)throw Error('Source metadata missing: '+slot);
  const result=await renderer(old,meta,slot,family,source),im=result.image,[width,height]=dim(im);
  if(!width||!height)throw Error('Redraw failed: '+slot);
  images[slot]=im;
  const styleDerivation={version:1,sourceFamily:'retro',sourceSha256:meta.sourceSha256||null,sourceWidth:meta.width,sourceHeight:meta.height,method:result.unchanged?'retained-source':slot==='background_far'&&ctx.world==='sahel'?'authored-sahel-landscape':'vector-region-redraw'};
  const renderedSha256=typeof im.src==='string'&&im.src.startsWith('data:image/png;base64,')&&globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(im.src.split(',')[1]),ch=>ch.charCodeAt(0)))),b=>b.toString(16).padStart(2,'0')).join(''):undefined;
  slots[slot]={...meta,sourceSha256:renderedSha256,width,height,family,medium:'source-vector-redraw-2d',styleDerivation,qualification:'experimental-style-study',...(result.frames?{frames:result.frames}:{})};
  onProgress?.('[STYLE] Repainting '+slot+' from the original game.',Math.round(10+80*(i+1)/entries.length));
  if(typeof window!=='undefined')await new Promise(r=>setTimeout(r,0));
 }
 check(cancelToken);
 const next={...source,artFamily:family,artFamilyChoice:family,preloadedImages:images,gameId:undefined};
 const {coherence,...visualQuality}=source.assetMeta.visualQuality||{};
 next.assetMeta={...source.assetMeta,slots,visualQuality:{...visualQuality,direction:makeArtDirection(next,{})},styleStudy:{version:1,sourceFamily:'retro',family,world:ctx.world,status:'experimental-not-premium-approved',method:'authored-landscape-and-vector-redraw',sourceWorldKey:source.catalogWorldPreview},cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]}};
 const plan=await planner(next,source.sourcePrompt);check(cancelToken);
 next.assetMeta.assetPlan={...plan,route:'local-style-study',pendingSlots:source.assetMeta.assetPlan?.pendingSlots||[]};
 return next;
}
