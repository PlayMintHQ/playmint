// Guarded source-preview recovery for the two expanded worlds. Original project
// vehicle art and native forest layers are reused; derived animation/colour
// treatment is explicitly marked and never enters the approved shared cache.
import {readNativeSourceIndex,verifiedNativeImage} from './nativeAnimationLibrary.js';
const PIN='1db88b28715f5dd9aabc80b69c055ae8b0727ac153ebde3cfebfd62c2a8f366a';
const forest={
 back:'c30fea352da246fb7ecb1e44c860c9daf8336cd90140ab3b9599677c2cd3afef',
 trees:'9f6b36fde6616f5c59191f8bcc826f8c109878f60785eec40a8fba5f897ff638',
 front:'e3c654cdc74387542204980e86fc80a7ebcb571863847c03c362249dc0a116a5',
 rocks:'409fc054c894272d4a6282095d4043e76af1f1aec08c500ce42a08521c8ba11d'
};
const vehiclePins={ranged:'e714b62eda985620da9bd764431c8cf36564ffce',heavy:'55538623c85efbfc230d85c07027075f06245d06'};
export function previewRecoveryKind(config){
 if(config?.gameType==='runner'&&config.artFamily==='retro'&&config.assetMeta?.expandedWorld?.id==='retro-winter')return 'winter-runner';
 if(config?.gameType==='shooter'&&config.artFamily==='cinematic'&&config.assetMeta?.expandedWorld?.id==='cinematic-cybercity')return 'cyber-arena';
 return null;
}
export function selectWinterLayers(records){
 const out={};
 for(const [role,sha] of Object.entries(forest)){
  const r=records.find(x=>x.archiveSha256===PIN&&x.sha256===sha&&x.view==='side'&&x.family==='retro'&&/^\/assets\/native-source-library\/side-[a-f0-9]{24}\.png$/.test(x.url||''));
  if(!r)return null;out[role]=r;
 }
 return out;
}
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;return {c,x};
}
async function image(c){const im=new Image();im.src=c.toDataURL('image/png');await im.decode();return im;}
function winterize(im,depth=0){
 const {c,x}=canvas(im.naturalWidth||im.width,im.naturalHeight||im.height);
 x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height),p=d.data;
 const source=new Uint8ClampedArray(p);
 for(let y=0;y<c.height;y++)for(let xx=0;xx<c.width;xx++){
  const i=(y*c.width+xx)*4;if(!p[i+3])continue;
  const l=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];
  const base=Math.min(235,l*.77+34+depth*18);
  const top=y>1&&source[i-c.width*4+3]<35&&l>38;
  const v=top?Math.max(base,210):base;
  p[i]=Math.max(0,Math.min(255,v-14));p[i+1]=Math.min(255,v+9);p[i+2]=Math.min(255,v+25);
 }
 x.putImageData(d,0,0);return c;
}
function repeat(ctx,im,width,y=0){for(let x=0;x<width;x+=im.width)ctx.drawImage(im,x,y);}
const metaSource=r=>({sourceMember:r.sourceMember,sha256:r.sha256,archiveSha256:r.archiveSha256});
async function winterWorld(game,fetcher){
 const sources=selectWinterLayers(await readNativeSourceIndex(fetcher,'sources'));if(!sources)return game;
 const im=Object.fromEntries(await Promise.all(Object.entries(sources).map(async([k,r])=>[k,await verifiedNativeImage(r,fetcher)])));
 const W=672,far=canvas(W,224),mid=canvas(W,160),near=canvas(W,72);
 const bg=winterize(im.back,2),trees=winterize(im.trees,1),front=winterize(im.front),rocks=winterize(im.rocks);
 far.x.fillStyle='#9fbfcf';far.x.fillRect(0,0,W,224);
 repeat(far.x,bg,W);repeat(far.x,trees,W);
 repeat(mid.x,front,W,160-front.height);
 repeat(near.x,rocks,W,72-rocks.height);
 const floor=canvas(128,64);floor.x.drawImage(game.preloadedImages.floor,0,0,128,64);
 const floorCold=winterize(floor.c);floor.x.drawImage(floorCold,0,0);
 // Snow cap remains aligned to the actual collision top.
 floor.x.fillStyle='#f0f8fc';floor.x.fillRect(0,0,128,5);
 floor.x.fillStyle='#b8d7e8';for(let j=0;j<128;j+=8)floor.x.fillRect(j,5,5,2+j%3);
 const obstacle=canvas(64,64);obstacle.x.drawImage(game.preloadedImages.obstacle,0,0,64,64);
 const iceObstacle=winterize(obstacle.c);
 const layers={background_far:far.c,background_mid:mid.c,background_near:near.c,floor:floor.c,obstacle:iceObstacle};
 const images={...game.preloadedImages},slots={...game.assetMeta.slots};
 const refs={background_far:[metaSource(sources.back),metaSource(sources.trees)],background_mid:[metaSource(sources.front)],background_near:[metaSource(sources.rocks)]};
 for(const [slot,c] of Object.entries(layers)){
  images[slot]=await image(c);
  slots[slot]={...slots[slot],provider:'catalog',role:slot,family:'retro',view:'side',width:c.width,height:c.height,medium:refs[slot]?'native-layer-composite-preview':'winter-palette-derived-preview',...(refs[slot]?{sources:refs[slot]}:{}),qualification:'preview-candidate-not-commercially-approved'};
 }
 const px=far.x.getImageData(0,0,1,1).data;
 return {...game,autoSaveExempt:true,preloadedImages:images,assetMeta:{...game.assetMeta,sourcePreviewOnly:true,slots,nativeScenery:{version:1,recipe:'winter-forest',layers:3,commerciallyApproved:false,skyColor:(px[0]<<16)|(px[1]<<8)|px[2],groundColor:0x526c7c},previewRecovery:'winter-runner'}};
}
async function loadVehicle(role,fetcher){
 const path='/assets/visual-quality/arena-'+role+'.png';
 const r=await fetcher(path);if(!r.ok)throw Error('Vehicle source unavailable');
 const bytes=new Uint8Array(await r.arrayBuffer());
 if(bytes.length>100000||!globalThis.crypto?.subtle)throw Error('Vehicle integrity unavailable');
 const header=new TextEncoder().encode('blob '+bytes.length+'\0'),blob=new Uint8Array(header.length+bytes.length);
 blob.set(header);blob.set(bytes,header.length);
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',blob)),b=>b.toString(16).padStart(2,'0')).join('');
 if(sha!==vehiclePins[role])throw Error('Vehicle source mismatch');
 let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
 const im=new Image();im.src='data:image/png;base64,'+btoa(binary);await im.decode();
 if(im.naturalWidth!==54||im.naturalHeight!==48)throw Error('Vehicle source geometry');
 return {im,path,sha};
}
// Existing right-facing project vehicles have no authored sprite sheet. Derive
// mechanical motion, turret flash and damaged frames from their actual art.
async function vehicleSheet(source,role){
 const F=96,cols=6,rows=3,{c,x}=canvas(F*cols,F*rows);
 for(let i=0;i<cols*rows;i++){
  const xx=i%cols*F,yy=Math.floor(i/cols)*F;
  x.save();x.translate(xx,yy);x.imageSmoothingEnabled=true;
  const moving=i<6,attack=i>=8&&i<12,hurt=i>=12&&i<14,death=i>=14;
  x.globalAlpha=death?Math.max(.25,1-(i-13)*.18):1;
  x.drawImage(source.im,8,12+(role==='ranged'&&moving?Math.sin(i*Math.PI/3)*2:0),80,72);
  if(moving&&role==='heavy'){x.fillStyle='#7d9bac';for(let t=0;t<5;t++)for(const y of [19,75])x.fillRect(13+t*12+i%3,y,4,2);}
  if(attack){x.fillStyle='#51e3f2';x.fillRect(80+(i%2),43,9,10);x.fillStyle='#fff9d6';x.fillRect(85,46,8,4);}
  if(hurt){x.globalCompositeOperation='source-atop';x.fillStyle='rgba(255,132,90,.32)';x.fillRect(8,12,80,72);}
  x.restore();
 }
 const frame={view:'topdown',cols,rows,frameWidth:F,frameHeight:F,runFrameCount:6,idleFrameIndex:6,attackFrameIndex:8,hurtFrameIndex:12,deathFrameIndex:14,idleBox:{left:8,top:12,right:88,bottom:84},clips:{run:[0,1,2,3,4,5],walk:[0,1,2,3,4,5],move:[0,1,2,3,4,5],idle:[6,7],attack:[8,9,10,11],fire:[8,9,10,11],hurt:[12,13],death:[14,15,16,17]}};
 return {image:await image(c),meta:{provider:'catalog',family:'cinematic',view:'topdown',width:c.width,height:c.height,medium:'project-vehicle-derived-preview',sourceMember:source.path,sourceGitBlobSha:source.sha,frames:frame,animationSource:'derived mechanical motion, not authored animation',qualification:'preview-candidate-not-commercially-approved'}};
}
async function cyberWorld(game,fetcher){
 const robot=game.assetMeta.slots.player;
 if(robot?.variantId!=='ual-robot-topdown'||!robot.frames?.directions||!game.preloadedImages.player)return game;
 const [drone,tank]=await Promise.all(['ranged','heavy'].map(async role=>vehicleSheet(await loadVehicle(role,fetcher),role)));
 const images={...game.preloadedImages},slots={...game.assetMeta.slots};
 const hostile=canvas(robot.width,robot.height);hostile.x.drawImage(images.player,0,0);
 hostile.x.globalCompositeOperation='source-atop';hostile.x.fillStyle='rgba(232,77,105,.34)';hostile.x.fillRect(0,0,robot.width,robot.height);
 images.enemy_chaser=await image(hostile.c);slots.enemy_chaser={...robot,role:'enemy_chaser',variantSubject:'robot',hostilePalette:true};
 for(const [slot,item,subject] of [['enemy_ranged',drone,'sentry drone'],['enemy',tank,'combat tank'],['boss',tank,'command tank']]){
  images[slot]=item.image;slots[slot]={...item.meta,role:slot,variantSubject:subject};
 }
 return {...game,autoSaveExempt:true,preloadedImages:images,assetMeta:{...game.assetMeta,slots,sourcePreviewOnly:true,previewRecovery:'cyber-arena',modeReview:'cyber-arena',reviewCast:{player:'source robot',enemy:'tank',enemy_chaser:'robot',enemy_ranged:'drone',boss:'command tank',commerciallyApproved:false},combatProfiles:{version:1,slots:{player:'firearm',enemy_chaser:'firearm',enemy_ranged:'dronePulse',enemy:'tankCannon',boss:'tankCannon'}},bossDesign:{label:'tank',name:'Command Tank'}}};
}
export async function recoverExpandedPreview(game,{fetcher=globalThis.fetch,enabled=typeof document!=='undefined'&&typeof Image!=='undefined'}={}){
 if(!enabled)return game;
 const kind=previewRecoveryKind(game);
 try{return kind==='winter-runner'?await winterWorld(game,fetcher):kind==='cyber-arena'?await cyberWorld(game,fetcher):game;}
 catch(e){console.warn('[Preview recovery] source unavailable',e?.message);return game;}
}
