// PlayMint original procedural scene components. A fictional Sahel-inspired
// urban market, not a reconstruction of a specific city. No provider calls.
// Actor atlases are sourced from the existing native catalog and remain review-only.
import {loadCatalogWorld,NATIVE_WORLD_KEY,isCatalogWorldPreview} from './catalogWorldPreview.js';
import {makeArtDirection} from '../visualQuality/direction.js';
import {applyNewGameSettings} from '../gameplaySettings.js';
export const LOCAL_CITY_RECIPES=Object.freeze([
 {composer:'sahel-market-v1',gameType:'platformer',mode:'action_quest',family:'retro',prompt:'Samurai in African City',label:'Action Quest · Sahel Market'},
 {composer:'sahel-market-v1',gameType:'runner',mode:'standard',family:'retro',prompt:'Samurai in African City',label:'Runner · Sahel Market'},
 {composer:'sahel-market-v1',gameType:'platformer',mode:'action_quest',family:'retro',prompt:'Samouraï dans une ville africaine',label:'Action Quest · Ville du Sahel'},
 {composer:'sahel-market-v1',gameType:'runner',mode:'standard',family:'retro',prompt:'Samouraï dans une ville africaine',label:'Runner · Ville du Sahel'}
]);
const W=480;
function seeded(seed){let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);}
function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');if(!x)throw Error('Canvas unavailable');x.imageSmoothingEnabled=false;return {c,x};}
function rect(x,c,a,b,w,h){x.fillStyle=c;x.fillRect(Math.round(a),Math.round(b),Math.round(w),Math.round(h));}
function poly(x,c,points){x.fillStyle=c;x.beginPath();points.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();}
function arch(x,a,b,w,h,c){rect(x,c,a+3,b,w-6,h);rect(x,c,a+1,b+3,w-2,h-3);rect(x,c,a,b+6,w,h-6);}
function building(x,a,base,w,h,p,r,detail=true){
 const top=base-h,side=Math.max(6,Math.floor(w*.18));
 rect(x,p[3],a+2,top+3,w, h-3);rect(x,p[1],a,top,w-side,h);rect(x,p[2],a+w-side,top,side,h);
 rect(x,p[0],a,top+1,3,h-2);rect(x,p[0],a-2,top-3,w+4,4);rect(x,p[3],a-1,top+4,w+2,2);
 for(let i=0;i<w-3;i+=10){if(r()>.3)rect(x,p[1],a+i,top-7,5,4);}
 if(!detail)return;
 for(let yy=top+10;yy<base-4;yy+=9)for(let xx=a+4;xx<a+w-side-2;xx+=8){if(r()>.63)rect(x,r()>.5?p[0]:p[2],xx,yy,2+Math.floor(r()*3),1);}
 for(let yy=top+13;yy<base-25;yy+=23){
  for(let xx=a+8;xx+10<a+w-side;xx+=20){
   arch(x,xx-2,yy-2,12,16,p[0]);arch(x,xx,yy,8,12,p[3]);rect(x,'#a8926a',xx+3,yy+3,1,7);rect(x,p[2],xx-2,yy+13,12,2);
  }
  rect(x,p[2],a+2,yy+18,w-side-3,1);
 }
 const door=a+Math.max(4,Math.floor((w-side-15)/2));arch(x,door-3,base-25,21,25,p[0]);arch(x,door,base-22,15,22,p[3]);rect(x,p[2],door+7,base-19,1,19);rect(x,p[0],door-4,base-2,23,2);
 // Exposed beam ends and small roof parapets.
 for(let xx=a+4;xx<a+w-side-4;xx+=12){rect(x,p[3],xx,top+8,4,2);rect(x,p[0],xx,top+7,4,1);}
}
function palm(x,a,base,h){
 rect(x,'#634337',a-2,base-h,4,h);rect(x,'#a77b51',a-2,base-h,1,h);
 for(let k=base-h+5;k<base;k+=6)rect(x,'#50372f',a-2,k,4,1);
 const y=base-h;poly(x,'#384b3f',[[a,y],[a-28,y+4],[a-37,y+17],[a-17,y+8],[a,y+4],[a+22,y+9],[a+34,y+19],[a+31,y+8],[a+13,y]]);
 poly(x,'#63795a',[[a,y],[a-22,y-12],[a-35,y-9],[a-18,y-5],[a,y+2],[a+17,y-14],[a+32,y-8],[a+18,y-6],[a,y+4]]);
 rect(x,'#a17b50',a-3,y+1,6,5);
}
function market(x,a,base,w,color,trim){
 rect(x,'#69473c',a+3,base-36,3,36);rect(x,'#69473c',a+w-5,base-36,3,36);
 rect(x,'#af8054',a+2,base-16,w-4,14);rect(x,'#654738',a+2,base-7,w-4,3);
 poly(x,color,[[a-4,base-29],[a+4,base-47],[a+w-3,base-47],[a+w+5,base-29]]);
 for(let j=0;j<w;j+=10)poly(x,trim,[[a+j,base-47],[a+j+4,base-47],[a+j+5,base-29],[a+j-3,base-29]]);
 rect(x,trim,a-4,base-29,w+9,3);for(let j=4;j<w-3;j+=12){rect(x,'#5b463c',a+j,base-21,8,5);rect(x,'#e3ac60',a+j+1,base-24,6,4);}
}
function farLayer(){const {c,x}=surface(W,300),r=seeded(71);
 const colors=['#746b90','#8d7994','#ab8998','#c89c95','#e1b09a','#f0c49d','#f6d2a7'];
 for(let i=0;i<colors.length;i++)rect(x,colors[i],0,i*38,W,39);
 // stepped sun disc and distant haze
 for(let y=-24;y<=24;y++){const dx=Math.floor(Math.sqrt(24*24-y*y));rect(x,'#f9dfa5',292-dx,100+y,dx*2,1);}
 for(let j=0;j<14;j++){const a=Math.floor(r()*W),y=56+Math.floor(r()*65);rect(x,'#ebc8ad',a,y,12+Math.floor(r()*24),2);}
 for(let a=-12;a<W;a+=12){let h=26+Math.round(9*Math.sin(a/32)+9*Math.cos(a/18));rect(x,'#b89994',a,196-h,12,h+104);}
 let a=-10;while(a<W){const w=15+Math.floor(r()*20),h=19+Math.floor(r()*39);building(x,a,228,w,h,['#c3a099','#ac8b8b','#957a80','#866f77'],r,false);a+=w+2;}
 rect(x,'#c29b84',0,228,W,72);return c;
}
function midLayer(){const {c,x}=surface(W,188),r=seeded(84),p=[['#e3b478','#bf855d','#98634c','#5e423c'],['#e9c090','#ce986f','#a3735b','#77534a'],['#d5a176','#b77958','#925a49','#5c413a']];
 let a=-15,i=0;while(a<W){const w=38+Math.floor(r()*27),h=54+Math.floor(r()*53);building(x,a,174,w,h,p[i++%p.length],r);a+=w+3;}
 // taller central civic tower with stepped buttresses, not a generic castle.
 building(x,211,172,49,139,p[1],r);rect(x,p[1][0],219,21,29,6);rect(x,p[1][1],224,10,19,12);rect(x,p[1][2],230,4,7,8);
 for(let k=0;k<4;k++){rect(x,p[1][3],205,43+k*21,8,3);rect(x,p[1][3],258,43+k*21,8,3);}
 rect(x,'#a97b5e',0,174,W,14);palm(x,56,176,81);palm(x,404,176,66);return c;
}
function nearLayer(){const {c,x}=surface(W,112),r=seeded(111);
 rect(x,'#a87b58',0,91,W,21);rect(x,'#d7ad79',0,91,W,2);
 for(let a=0;a<W;a+=3)if(r()>.56)rect(x,'#886045',a,96+Math.floor(r()*15),2,1);
 market(x,23,90,54,'#2e7975','#c1cc9a');market(x,116,90,64,'#a34e49','#e2b573');market(x,312,90,60,'#597b9b','#d4c38f');market(x,403,90,51,'#aa7243','#e5bd71');
 for(const a of [87,197,293,386]){rect(x,'#694b39',a,73,3,17);rect(x,'#e6bb68',a-2,69,7,5);rect(x,'#6a4936',a-1,67,5,2);}
 // Terracotta jars, bundles, and shadow at street level.
 for(const a of [8,83,205,269,382,469]){rect(x,'#8e4f42',a,79,10,9);rect(x,'#ba7455',a-2,81,14,7);rect(x,'#d69a6b',a,80,2,6);rect(x,'#60483b',a+2,77,6,2);}
 return c;
}
function terrain(h){const {c,x}=surface(128,h),r=seeded(99);rect(x,'#68483c',0,0,128,h);
 rect(x,'#d7b078',0,0,128,4);rect(x,'#ae8057',0,4,128,3);
 for(let y=8,row=0;y<h;y+=12,row++){for(let a=-16+(row%2)*8;a<128;a+=16){const colors=['#a77a57','#986b50','#ba895e','#b0815a'];rect(x,colors[Math.floor(r()*4)],a+1,y,14,10);rect(x,'#d3a474',a+1,y,14,1);rect(x,'#81563f',a+2,y+9,13,1);}}
 return c;
}
function crate(){const {c,x}=surface(48,48);rect(x,'#513a30',4,8,40,36);rect(x,'#99714a',6,10,36,32);rect(x,'#c69a62',6,10,36,5);for(let y=17;y<41;y+=8)rect(x,'#6c4a34',8,y,32,1);poly(x,'#d1a569',[[7,11],[11,11],[41,37],[41,41],[37,41],[7,15]]);rect(x,'#634735',6,10,4,32);rect(x,'#634735',38,10,4,32);return c;}
function exitGate(){const {c,x}=surface(80,96);const r=seeded(31);building(x,8,94,64,78,['#dfb47d','#b9815d','#875747','#543e37'],r);arch(x,27,42,26,52,'#4c4540');rect(x,'#78a49a',31,54,18,40);rect(x,'#d8b878',36,63,8,2);return c;}
async function toImage(c){const im=new Image();im.src=c.toDataURL('image/png');await im.decode();return im;}
let cityPack;
export async function loadLocalCityComponents(){
 if(!cityPack)cityPack=(async()=>{
  const surfaces={background_far:farLayer(),background_mid:midLayer(),background_near:nearLayer(),floor:terrain(64),platform:terrain(24),obstacle:crate(),exit_exit:exitGate(),exit_finish:exitGate()};
  const entries=await Promise.all(Object.entries(surfaces).map(async([slot,c])=>[slot,await toImage(c)]));
  return Object.fromEntries(entries);
 })().catch(e=>{cityPack=null;throw e;});
 return cityPack;
}
export async function composeLocalCity(config,prompt,{overrides,onProgress,cancelToken,load=loadCatalogWorld,loadCity=loadLocalCityComponents}={}){
 const mode=config.gameType;
 if(!LOCAL_CITY_RECIPES.some(r=>r.gameType===mode&&r.prompt===prompt&&config.artFamilyChoice==='retro'))throw Error('No matching city composition.');
 const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};check();
 onProgress?.('[COMPOSER] Reusing native animated samurai and composing original city layers.',74);
 const [base,city]=await Promise.all([load(mode,NATIVE_WORLD_KEY),loadCity()]);check();
 const images={...base.preloadedImages},slots={...base.assetMeta.slots};
 for(const slot of Object.keys(images))if(slot.startsWith('surface_')||slot==='exit'||slot.startsWith('exit_')){delete images[slot];delete slots[slot];}
 for(const [slot,im] of Object.entries(city)){
  images[slot]=im;slots[slot]={provider:'catalog',role:slot,family:'retro',view:'side',width:im.naturalWidth||im.width,height:im.naturalHeight||im.height,medium:slot.startsWith('background_')?'native-layer-composite-preview':'original-procedural-pixel-2d',origin:'playmint-original-procedural',sourceId:'sahel-market-v1:'+slot,qualification:'visual-review-pending',...(slot.startsWith('exit_')?{kind:slot.slice(5),world:'sahel-city',tileable:false}:{})};
 }
 const next={...config,quickStartWorld:null,gameName:'Samurai · Sahel Market',themeKey:'desert',secondaryThemeKey:'desert',artFamily:'retro',artFamilyChoice:'retro',dynamicAssetUrls:true,catalogWorldPreview:NATIVE_WORLD_KEY,sourcePrompt:prompt,preloadedImages:images,autoSaveExempt:true,loot:{...config.loot,version:1,chests:true},layoutSeed:'sahel-market-v1|'+mode};
 next.assetMeta={...base.assetMeta,slots,sourcePreviewOnly:true,cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]},visualQuality:{version:1,direction:makeArtDirection(next,{})},nativeScenery:{version:1,recipe:'sahel-market-v1',layers:3,commerciallyApproved:false,skyColor:0x746b90,groundColor:0x68483c,sourceReview:'pending'},localComposition:{world:'fictional Sahel-inspired city',actor:'existing native samurai',cast:mode==='platformer'?'existing fantasy enemy and boss atlases':null,commerciallyApproved:false,sourceReview:'pending'}};
 if(!isCatalogWorldPreview(next))throw Error('City composition failed the complete native pack contract.');
 onProgress?.('[COMPOSER] City art and existing animation atlases ready for review.',95);
 return applyNewGameSettings(next,overrides);
}
