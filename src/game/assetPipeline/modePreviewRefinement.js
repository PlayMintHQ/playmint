// Isolated source-preview refinements. No Gemini, no shared cache writes.
// Native forest art retains its archive and digest; procedural vehicles are
// explicitly original local preview art, not claimed to be imported assets.
import {readNativeSourceIndex,verifiedNativeImage} from './nativeAnimationLibrary.js';
const PIN='1db88b28715f5dd9aabc80b69c055ae8b0727ac153ebde3cfebfd62c2a8f366a';
const forest={
 back:'mist-forest-background/layers/mist-forest-background-back.png',
 trees:'mist-forest-background/layers/mist-forest-background-back-trees.png',
 front:'mist-forest-background/layers/mist-forest-background-tree.png',
 rocks:'mist-forest-background/layers/mist-forest-background-rocks.png'
};
export function reviewMode(config){
 const id=config?.assetMeta?.expandedWorld?.id;
 if(!config?.autoSaveExempt||!config.catalogWorldPreview)return null;
 if(config.gameType==='runner'&&id==='retro-winter')return 'winter-runner';
 if(config.gameType==='shooter'&&id==='cinematic-cybercity')return 'cyber-arena';
 return null;
}
export function reviewArenaZoom(w,h,ww,wh,base,enabled){
 if(!enabled)return base;
 return Math.max(base,Math.min(1.05,Math.max(.78,w/700,h/850)));
}
export function runnerReviewSpeed(speed){return Math.min(290,Math.max(180,Number(speed)||260));}
export function selectWinterForest(records){
 const refs={};
 for(const [role,suffix] of Object.entries(forest)){
  const matches=records.filter(r=>r.archiveSha256===PIN&&r.family==='retro'&&r.view==='side'&&r.sourceMember?.endsWith(suffix)&&/^[a-f0-9]{64}$/.test(r.sha256||''));
  if(matches.length!==1)return null;refs[role]=matches[0];
 }return refs;
}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;return {c,x};}
async function image(c){const im=new Image();im.src=c.toDataURL('image/png');await im.decode();return im;}
const metaSource=r=>({sourceMember:r.sourceMember,archiveSha256:r.archiveSha256,sha256:r.sha256});
function winterize(im,depth){
 const {c,x}=canvas(im.naturalWidth||im.width,im.naturalHeight||im.height);
 x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height),p=d.data;
 for(let y=0;y<c.height;y++)for(let xx=0;xx<c.width;xx++){
  const i=(y*c.width+xx)*4;if(!p[i+3])continue;
  const l=.25*p[i]+.55*p[i+1]+.20*p[i+2];
  const exposed=y===0||p[i-4*c.width+3]<25;
  const snow=depth!=='far'&&exposed&&y>c.height*.12;
  const q=snow?Math.max(173,l+70):l*.76+(depth==='far'?65:32);
  p[i]=Math.min(255,q*.83);p[i+1]=Math.min(255,q+5);p[i+2]=Math.min(255,q+24);
 }x.putImageData(d,0,0);return c;
}
function repeat(x,im,w,y){for(let i=0;i<w;i+=im.width)x.drawImage(im,i,y);}
async function winterRunner(config,fetcher){
 const refs=selectWinterForest(await readNativeSourceIndex(fetcher,'sources'));if(!refs)return config;
 const art=Object.fromEntries(await Promise.all(Object.entries(refs).map(async([k,r])=>[k,winterize(await verifiedNativeImage(r,fetcher),k==='back'?'far':'near')])));
 const W=768,far=canvas(W,240),mid=canvas(W,224),near=canvas(W,96);
 const sky=far.x.createLinearGradient(0,0,0,240);sky.addColorStop(0,'#829dbb');sky.addColorStop(1,'#c7e0ee');far.x.fillStyle=sky;far.x.fillRect(0,0,W,240);
 repeat(far.x,art.back,W,16);repeat(mid.x,art.trees,W,0);
 // A sparse foreground with transparent surroundings, not a second panorama.
 for(const x of [40,300,550])near.x.drawImage(art.rocks,0,art.rocks.height-96,art.rocks.width,96,x,0,art.rocks.width,96);
 for(const x of [140,460])mid.x.drawImage(art.front,x,0);
 const floor=canvas(128,64);floor.x.drawImage(winterize(config.preloadedImages.floor,'near'),0,0,128,64);
 floor.x.fillStyle='#536b82';floor.x.fillRect(0,9,128,3);
 floor.x.fillStyle='#e2f4fb';floor.x.fillRect(0,0,128,7);
 floor.x.fillStyle='#b9dbe9';for(let i=0;i<128;i+=8)floor.x.fillRect(i,7,5,2+(i%3));
 const obstacle=canvas(64,64);const ox=obstacle.x;
 ox.fillStyle='#29465c';ox.beginPath();ox.moveTo(5,61);ox.lineTo(9,43);ox.lineTo(20,25);ox.lineTo(43,18);ox.lineTo(58,38);ox.lineTo(61,61);ox.fill();
 ox.fillStyle='#6489a3';ox.beginPath();ox.moveTo(9,43);ox.lineTo(20,25);ox.lineTo(43,18);ox.lineTo(54,34);ox.lineTo(34,39);ox.lineTo(26,55);ox.lineTo(12,59);ox.fill();
 ox.fillStyle='#e2f4fb';ox.beginPath();ox.moveTo(15,31);ox.lineTo(20,25);ox.lineTo(43,18);ox.lineTo(51,29);ox.lineTo(33,34);ox.lineTo(23,30);ox.fill();
 const made={background_far:far.c,background_mid:mid.c,background_near:near.c,floor:floor.c,obstacle:obstacle.c};
 const sources={background_far:[metaSource(refs.back)],background_mid:[metaSource(refs.trees),metaSource(refs.front)],background_near:[metaSource(refs.rocks)],floor:config.assetMeta.slots.floor.sources||[]};
 const images={...config.preloadedImages},slots={...config.assetMeta.slots};
 for(const [slot,c] of Object.entries(made)){images[slot]=await image(c);slots[slot]={...slots[slot],provider:'catalog',role:slot,family:'retro',view:'side',width:c.width,height:c.height,medium:'native-layer-composite-preview',sources:sources[slot]||[],qualification:'preview-candidate-not-commercially-approved',...(slot==='obstacle'?{originalLocalArt:true}:{})};}
 return {...config,runSpeed:runnerReviewSpeed(config.runSpeed),preloadedImages:images,assetMeta:{...config.assetMeta,sourcePreviewOnly:true,slots,modeReview:'winter-runner',nativeScenery:{version:1,recipe:'winter-forest',layers:3,commerciallyApproved:false,skyColor:0x829dbb,groundColor:0x536b82,sourceReview:'pending'}}};
}
// Original 2D overhead mechanical designs. Distinct silhouettes, materials,
// emissive details and attack frames; no external source or license invented.
export function vehicleFrames(){
 return {view:'topdown',frameWidth:96,frameHeight:96,cols:4,rows:4,runFrameCount:4,idleFrameIndex:4,idleBox:{left:12,top:17,right:87,bottom:79},attackFrameIndex:6,hurtFrameIndex:10,clips:{run:[0,1,2,3],walk:[0,1,2,3],move:[0,1,2,3],idle:[4,5],fire:[6,7,8,9],attack:[6,7,8,9],hurt:[10,11],death:[12,13,14,15]}};
}
function machine(x,kind,i){
 const tank=kind==='tank'||kind==='boss',drone=kind==='drone',friendly=kind==='player';
 const accent=friendly?'#6cdeff':tank?'#ff9b55':'#f573c7';
 const box=(a,b,w,h,r,fill,stroke='#182536')=>{x.beginPath();x.roundRect(a,b,w,h,r);x.fillStyle=fill;x.fill();x.strokeStyle=stroke;x.lineWidth=1.5;x.stroke();};
 const metal=x.createLinearGradient(20,20,65,75);metal.addColorStop(0,'#bacbd6');metal.addColorStop(.42,'#536879');metal.addColorStop(1,'#273543');
 x.save();x.globalAlpha=i>=12?Math.max(.12,1-(i-11)*.23):1;
 x.fillStyle='#09142066';x.beginPath();x.ellipse(47,51,38,28,0,0,Math.PI*2);x.fill();
 if(tank){
  for(const yy of [18,62]){box(12,yy,58,16,5,'#202b39');for(let j=0;j<7;j++){const xx=15+j*8;box(xx,yy+2+(i%2),5,11,1,'#536675');}}
  box(20,27,51,42,8,metal);box(25,31,40,34,8,'#354e64');box(40,34,25,28,7,metal);
  box(55-(i>=6&&i<=9?2:0),42,32,12,2,'#536d83');box(80,40,7,16,2,'#182c40');
  box(23,35,5,5,1,accent);box(23,56,5,5,1,accent);
 }else if(drone){
  for(const yy of [24,62]){box(15,yy-5,25,18,8,'#344e64');x.fillStyle=accent;x.beginPath();x.arc(24,yy+4,5+i%2,0,Math.PI*2);x.fill();}
  x.beginPath();x.moveTo(27,48);x.lineTo(44,23);x.lineTo(75,35);x.lineTo(85,48);x.lineTo(75,61);x.lineTo(44,73);x.closePath();x.fillStyle=metal;x.fill();x.strokeStyle='#192b3b';x.stroke();
  box(49,39,22,18,8,'#203c55');box(65,44,21,8,2,'#7898ab');box(56,44,8,6,2,accent);
 }else{
  const leg=i<4?(i%2?4:-4):0;box(19+leg,28,21,16,5,metal);box(19-leg,52,21,16,5,metal);
  box(29,30,30,36,9,metal);box(44,35,23,26,8,'#354d65');box(59,38,5,20,2,accent);
  box(31,20,23,13,5,'#667d90');box(31,63,23,13,5,'#667d90');
  box(52,26,22,12,3,metal);box(68,28,19,8,2,'#263b4b');box(81,27,5,10,1,accent);
 }
 if(i>=6&&i<=8){x.fillStyle=i===6?'#fffad4':accent;x.beginPath();x.moveTo(87,42);x.lineTo(95,48);x.lineTo(87,54);x.closePath();x.fill();}
 if(i===10||i===11){x.strokeStyle='#ffae91';x.lineWidth=2;x.strokeRect(16,18,65,58);}
 x.restore();
}
async function vehicle(kind){
 const f=vehicleFrames(),{c,x}=canvas(f.cols*96,f.rows*96);
 for(let i=0;i<16;i++){x.save();x.translate(i%4*96,Math.floor(i/4)*96);machine(x,kind,i);x.restore();}
 return {image:await image(c),frames:f,width:c.width,height:c.height};
}
async function cyberArena(config){
 const images={...config.preloadedImages},slots={...config.assetMeta.slots};
 const existingRobot=slots.player?.variantSubject==='robot'&&slots.player.frames?.directions;
 // Preserve verified library robot when available. Other roles use explicitly
 // local mechanical preview sheets instead of recolouring generic people.
 const roles={enemy_chaser:'robot',enemy_ranged:'drone',enemy:'tank',boss:'boss',...(existingRobot?{}:{player:'player'})};
 for(const [slot,kind] of Object.entries(roles)){
  const a=await vehicle(kind);
  images[slot]=a.image;slots[slot]={provider:'catalog',role:slot,family:'cinematic',view:'topdown',medium:'original-local-2d-preview',originalLocalArt:true,subject:kind==='boss'?'armored command tank':kind,qualification:'preview-candidate-not-commercially-approved',width:a.width,height:a.height,frames:a.frames};
 }
 return {...config,preloadedImages:images,assetMeta:{...config.assetMeta,slots,sourcePreviewOnly:true,modeReview:'cyber-arena',combatProfiles:{version:1,slots:{player:'firearm',enemy_chaser:'firearm',enemy_ranged:'dronePulse',enemy:'tankCannon',boss:'tankCannon'}},bossDesign:{label:'tank',name:'District Command Tank'},reviewCast:{player:existingRobot?'source robot':'local armed robot',enemy:'tank',enemy_chaser:'robot',enemy_ranged:'drone',boss:'command tank',commerciallyApproved:false}}};
}
export async function refineExpandedMode(config,{fetcher=globalThis.fetch,enabled=typeof document!=='undefined'&&typeof Image!=='undefined'}={}){
 if(!enabled)return config;
 const review=reviewMode(config);if(!review)return config;
 if(review==='winter-runner')return winterRunner(config,fetcher);
 return cyberArena(config);
}
