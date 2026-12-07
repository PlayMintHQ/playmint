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
 return Math.max(base,Math.min(1.18,Math.max(.97,w/700,h/740)));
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
 x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height),p=d.data,original=new Uint8ClampedArray(p);
 for(let y=0;y<c.height;y++)for(let xx=0;xx<c.width;xx++){
  const i=(y*c.width+xx)*4;if(original[i+3]<120){p[i+3]=0;continue;}p[i+3]=255;
  const l=.25*p[i]+.55*p[i+1]+.20*p[i+2];
  const exposed=y>0&&original[i-4*c.width+3]<120;
  const snow=depth!=='far'&&exposed&&y>c.height*.12;
  const q=Math.min(232,Math.round((snow?Math.max(176,l+70):l*.76+(depth==='far'?65:32))/12)*12);
  p[i]=Math.min(255,q*.83);p[i+1]=Math.min(255,q+5);p[i+2]=Math.min(255,q+24);
 }x.putImageData(d,0,0);return c;
}
function repeat(x,im,w,h){const count=Math.max(1,Math.round(w/im.width));const cell=w/count;const hh=Math.round(im.height*cell/im.width);for(let i=0;i<count;i++)x.drawImage(im,Math.round(i*cell),h-hh,Math.round((i+1)*cell)-Math.round(i*cell),hh);}
async function winterRunner(config,fetcher){
 const refs=selectWinterForest(await readNativeSourceIndex(fetcher,'sources'));if(!refs)return config;
 const art=Object.fromEntries(await Promise.all(Object.entries(refs).map(async([k,r])=>[k,winterize(await verifiedNativeImage(r,fetcher),k==='back'?'far':'near')])));
 const W=768,far=canvas(W,240),mid=canvas(W,224),near=canvas(W,96);
 for(let y=0;y<240;y+=8){const q=Math.round(y/240*8)*5;far.x.fillStyle='rgb('+(130+q)+','+(157+q)+','+(187+q)+')';far.x.fillRect(0,y,W,8);}
 repeat(far.x,art.back,W,240);repeat(mid.x,art.trees,W,224);
 // A sparse foreground with transparent surroundings, not a second panorama.
 // The front tree is clipped at the top in the original source; omit it.
 // Original local pixel shrubs, with no rectangular opaque crop.
 for(let j=0;j<12;j++){const x=j*64+((j*17)%19),y=96,h=12+(j*13)%18;near.x.fillStyle='#426175';near.x.fillRect(x+12,y-h,5,h);near.x.fillStyle='#537b8c';for(let k=0;k<4;k++)near.x.fillRect(x+5-k*2,y-h+5+k*4,19+k*4,4);near.x.fillStyle='#d5edf3';near.x.fillRect(x+10,y-h+2,10,3);near.x.fillRect(x+4,y-h+11,16,2);}
 const floor=canvas(128,64);floor.x.drawImage(winterize(config.preloadedImages.floor,'near'),0,0,128,64);
 floor.x.fillStyle='#41596e';floor.x.fillRect(0,9,128,55);for(let y=12;y<64;y+=4)for(let x=0;x<128;x+=4){floor.x.fillStyle=['#354b60','#405a6e','#4a6578','#557184'][((x*13+y*7+(x^y)*3)%17)%4];floor.x.fillRect(x,y,4,4);}
 floor.x.fillStyle='#e2f4fb';floor.x.fillRect(0,0,128,7);
 floor.x.fillStyle='#b9dbe9';for(let i=0;i<128;i+=8)floor.x.fillRect(i,7,5,2+(i%3));
 const obstacle=canvas(64,64);const ox=obstacle.x;
 ox.fillStyle='#29465c';ox.beginPath();ox.moveTo(5,61);ox.lineTo(9,43);ox.lineTo(20,25);ox.lineTo(43,18);ox.lineTo(58,38);ox.lineTo(61,61);ox.fill();
 ox.fillStyle='#6489a3';ox.beginPath();ox.moveTo(9,43);ox.lineTo(20,25);ox.lineTo(43,18);ox.lineTo(54,34);ox.lineTo(34,39);ox.lineTo(26,55);ox.lineTo(12,59);ox.fill();
 ox.fillStyle='#e2f4fb';ox.beginPath();ox.moveTo(15,31);ox.lineTo(20,25);ox.lineTo(43,18);ox.lineTo(51,29);ox.lineTo(33,34);ox.lineTo(23,30);ox.fill();
 // Native-resolution winter obstacles, each with a separate silhouette.
 const log=canvas(64,64),lx=log.x;
 lx.fillStyle='#243b48';lx.fillRect(6,43,51,17);lx.fillRect(10,38,43,23);
 lx.fillStyle='#506b79';lx.fillRect(10,43,40,13);lx.fillStyle='#a8c4ce';lx.fillRect(10,39,42,5);lx.fillStyle='#e2f4fb';lx.fillRect(15,35,32,5);
 lx.fillStyle='#77939b';lx.fillRect(48,44,10,12);lx.fillStyle='#334a57';lx.fillRect(51,47,5,6);
 for(let i=15;i<46;i+=8){lx.fillStyle='#344d5c';lx.fillRect(i,48,5,2);}
 const ice=canvas(64,64),ix=ice.x;
 for(const [x,y,w] of [[5,34,17],[20,15,23],[40,28,18]]){
  ix.fillStyle='#29465c';ix.beginPath();ix.moveTo(x,61);ix.lineTo(x+w*.6,y);ix.lineTo(x+w,61);ix.fill();
  ix.fillStyle='#8ac1da';ix.beginPath();ix.moveTo(x+3,57);ix.lineTo(x+w*.6,y+5);ix.lineTo(x+w*.6,57);ix.fill();
  ix.fillStyle='#e1f7ff';ix.fillRect(Math.floor(x+w*.6)-1,y+7,2,9);
 }
 const boxes={obstacle:{x:8,y:21,w:48,h:40},runner_obstacle_log:{x:6,y:35,w:52,h:26},runner_obstacle_ice:{x:5,y:15,w:53,h:46}};
 const made={background_far:far.c,background_mid:mid.c,background_near:near.c,floor:floor.c,obstacle:obstacle.c,runner_obstacle_log:log.c,runner_obstacle_ice:ice.c};
 const sources={background_far:[metaSource(refs.back)],background_mid:[metaSource(refs.trees)],background_near:[],floor:config.assetMeta.slots.floor.sources||[]};
 const images={...config.preloadedImages},slots={...config.assetMeta.slots};
 for(const [slot,c] of Object.entries(made)){images[slot]=await image(c);slots[slot]={...slots[slot],provider:'catalog',role:slot,family:'retro',view:'side',width:c.width,height:c.height,medium:'native-layer-composite-preview',sources:sources[slot]||[],qualification:'preview-candidate-not-commercially-approved',...(boxes[slot]?{collisionBox:boxes[slot],originalLocalArt:true}:slot==='background_near'?{originalLocalArt:true}:{})};}
 return {...config,runSpeed:runnerReviewSpeed(config.runSpeed),preloadedImages:images,assetMeta:{...config.assetMeta,sourcePreviewOnly:true,slots,modeReview:'winter-runner',nativeScenery:{version:1,recipe:'winter-forest',layers:3,commerciallyApproved:false,skyColor:0x829dbb,groundColor:0x536b82,sourceReview:'pending'}}};
}
// Original 2D overhead mechanical designs. Distinct silhouettes, materials,
// emissive details and attack frames; no external source or license invented.
export function vehicleFrames(){
 return {view:'topdown',frameWidth:192,frameHeight:192,cols:4,rows:4,runFrameCount:4,idleFrameIndex:4,idleBox:{left:24,top:34,right:174,bottom:158},attackFrameIndex:6,hurtFrameIndex:10,clips:{run:[0,1,2,3],walk:[0,1,2,3],move:[0,1,2,3],idle:[4,5],fire:[6,7,8,9],attack:[6,7,8,9],hurt:[10,11],death:[12,13,14,15]}};
}
function machine(x,kind,i){
 const tank=kind==='tank'||kind==='boss',drone=kind==='drone',friendly=kind==='player';
 const accent=friendly?'#6cdeff':tank?'#ff9b55':'#f573c7';
 const boss=kind==='boss';
 const box=(a,b,w,h,r,fill,stroke='#182536')=>{x.beginPath();x.roundRect(a,b,w,h,r);x.fillStyle=fill;x.fill();x.strokeStyle=stroke;x.lineWidth=1.5;x.stroke();};
 const metal=x.createLinearGradient(20,20,65,75);metal.addColorStop(0,friendly?'#e1f4ff':'#b8c9d5');metal.addColorStop(.22,'#859cab');metal.addColorStop(.48,'#465f73');metal.addColorStop(.7,'#344b60');metal.addColorStop(1,'#1c2a39');
 x.save();x.globalAlpha=i>=12?Math.max(.12,1-(i-11)*.23):1;
 x.fillStyle='#09142066';x.beginPath();x.ellipse(47,51,38,28,0,0,Math.PI*2);x.fill();
 if(tank){
  for(const yy of [18,62]){box(12,yy,58,16,5,'#202b39');for(let j=0;j<7;j++){const xx=15+j*8;box(xx,yy+2+(i%2),5,11,1,'#536675');}}
  box(20,27,51,42,8,metal);box(25,31,40,34,8,'#354e64');box(40,34,25,28,7,metal);
  box(55-(i>=6&&i<=9?2:0),42,32,12,2,'#536d83');box(80,40,7,16,2,'#182c40');
  box(23,35,5,5,1,accent);box(23,56,5,5,1,accent);
  for(const yy of [26,67]){box(26,yy,27,3,1,'#829bab');for(let n=0;n<3;n++)box(33+n*7,yy,2,3,0,'#283746');}
  for(const yy of [35,55]){box(30,yy,8,6,1,'#203346');box(31,yy+1,6,1,0,'#a9c2ce');}
  box(43,38,14,20,4,'#293d50');box(45,40,9,16,2,metal);box(48,43,3,10,1,accent);
  if(boss){for(const yy of [29,61]){box(32,yy,39,7,2,metal);box(67,yy-1,15,9,1,'#24394d');box(78,yy+1,4,5,1,accent);}box(31,41,9,14,2,'#ffb466');box(33,43,5,10,1,'#f9e6aa');}
 }else if(drone){
  for(const yy of [24,62]){box(15,yy-5,25,18,8,'#344e64');x.fillStyle=accent;x.beginPath();x.arc(24,yy+4,5+i%2,0,Math.PI*2);x.fill();}
  x.beginPath();x.moveTo(27,48);x.lineTo(44,23);x.lineTo(75,35);x.lineTo(85,48);x.lineTo(75,61);x.lineTo(44,73);x.closePath();x.fillStyle=metal;x.fill();x.strokeStyle='#192b3b';x.stroke();
  box(49,39,22,18,8,'#203c55');box(65,44,21,8,2,'#7898ab');box(56,44,8,6,2,accent);
  for(const yy of [30,66]){box(36,yy-3,24,7,3,metal);box(38,yy-1,15,2,1,'#b1c8d6');box(57,yy-1,5,3,1,accent);}
  for(const yy of [28,66]){x.strokeStyle='#94bbca';x.lineWidth=1.4;x.beginPath();x.arc(24,yy,7,0,Math.PI*2);x.stroke();}
  box(74,42,11,12,2,'#1a2c3b');box(83,46,5,4,1,accent);
 }else{
  const leg=i<4?(i%2?4:-4):0;box(19+leg,28,21,16,5,metal);box(19-leg,52,21,16,5,metal);
  box(29,30,30,36,9,metal);box(44,35,23,26,8,'#354d65');box(59,38,5,20,2,accent);
  box(31,20,23,13,5,'#667d90');box(31,63,23,13,5,'#667d90');
  box(52,26,22,12,3,metal);box(68,28,19,8,2,'#263b4b');box(81,27,5,10,1,accent);
  // Distinct armored humanoid silhouette: helmet, visor, articulated joints,
  // chest plating and a rifle attached to the right arm.
  box(42,38,19,20,6,metal);box(54,41,7,14,3,'#182c42');box(58,43,3,10,1,accent);
  for(const yy of [22,65]){box(33,yy,13,9,3,metal);box(37,yy+2,7,2,1,accent);}
  for(const yy of [31,57]){box(23,yy,7,7,2,'#263a4d');box(24,yy+1,5,2,1,'#92a9ba');}
  box(63,27,19,11,2,'#25384b');box(66,29,12,2,1,'#a4bac8');box(78,30,9,5,1,accent);
 }
 if(i>=6&&i<=8){const y=tank||drone?48:32;x.fillStyle=accent+'88';x.beginPath();x.arc(87,y,5+i%2,0,Math.PI*2);x.fill();x.fillStyle=i===6?'#fffad4':accent;x.beginPath();x.moveTo(87,y-5);x.lineTo(95,y);x.lineTo(87,y+5);x.closePath();x.fill();}
 if(i===10||i===11){x.strokeStyle='#ffae91';x.lineWidth=2;x.strokeRect(16,18,65,58);}
 x.restore();
}
async function vehicle(kind){
 const f=vehicleFrames(),{c,x}=canvas(f.cols*f.frameWidth,f.rows*f.frameHeight);
 for(let i=0;i<16;i++){x.save();x.translate(i%4*f.frameWidth,Math.floor(i/4)*f.frameHeight);x.scale(2,2);machine(x,kind,i);x.restore();}
 return {image:await image(c),frames:f,width:c.width,height:c.height};
}
async function cyberArena(config){
 const images={...config.preloadedImages},slots={...config.assetMeta.slots};
 // A native sheet must be sharp at the target scale, not just have a large
 // atlas file. The previous 24x31 useful pixels fail that requirement.
 // Replace the entire cast atomically with one consistent preview art family.
 const roles={player:'player',enemy_chaser:'robot',enemy_ranged:'drone',enemy:'tank',boss:'boss'};
 for(const [slot,kind] of Object.entries(roles)){
  const a=await vehicle(kind);
  images[slot]=a.image;slots[slot]={provider:'catalog',role:slot,family:'cinematic',view:'topdown',medium:'original-local-2d-preview',originalLocalArt:true,artSetId:'cyber-mechanical-hd-v2',nativeFrameResolution:192,subject:kind==='boss'?'armored command tank':kind,qualification:'preview-candidate-not-commercially-approved',width:a.width,height:a.height,frames:a.frames};
 }
 return {...config,preloadedImages:images,assetMeta:{...config.assetMeta,slots,sourcePreviewOnly:true,modeReview:'cyber-arena',combatProfiles:{version:1,slots:{player:'firearm',enemy_chaser:'firearm',enemy_ranged:'dronePulse',enemy:'tankCannon',boss:'tankCannon'}},bossDesign:{label:'tank',name:'District Command Tank'},reviewCast:{player:'local armed robot HD',enemy:'tank',enemy_chaser:'robot',enemy_ranged:'drone',boss:'command tank',commerciallyApproved:false}}};
}
export async function refineExpandedMode(config,{fetcher=globalThis.fetch,enabled=typeof document!=='undefined'&&typeof Image!=='undefined'}={}){
 if(!enabled)return config;
 const review=reviewMode(config);if(!review)return config;
 if(review==='winter-runner')return winterRunner(config,fetcher);
 return cyberArena(config);
}
