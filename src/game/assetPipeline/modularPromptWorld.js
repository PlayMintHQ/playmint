import {readAtlasSceneryIndex,loadAtlasSceneryComponents,attachAtlasPickup} from './fullPixelAtlas.js';
import {canComposePrompt,canPreparePrompt,chooseEnvironmentComponent,environmentRequests,openAtlasSceneryPlan} from './universalPrompt.js';
import {loadCatalogWorld,NATIVE_WORLD_KEY} from './catalogWorldPreview.js';
import {makeArtDirection} from '../visualQuality/direction.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {applyNewGameSettings} from '../gameplaySettings.js';
import {universalWorldSlots} from './universalWorldContract.js';
import {mayReuseDefaultProp} from './preparedSourcePlan.js';
import {attachSourceDetails} from './sourceDetailLibrary.js';
import {resolveNativeCastleHero,resolveCastleInterior,defaultCastleCast,resolveNativeCastleEnemies,compatibleCastleEnemies} from './nativeAnimationLibrary.js';
import {validClip} from '../visualQuality/worldQuality.js';
import {composeNativeScenery,gradeSourceActor,nativeSceneryRecipe} from './nativeSceneryComposition.js';
const HASH='6c9771d1f0db422d7f360f3104bef1fc3cfebf87b6caba2dc7b1a6c1bcb7f24b';
let bank;
async function loadBank(){
 bank??=fetch('/assets/contextual-variants/environment-bank.json').then(async r=>{if(!r.ok)throw Error('Environment bank unavailable');const d=await r.json();if(d.version!==1||d.archiveSha256!==HASH||d.status!=='preview-candidates-not-commercially-approved'||!Array.isArray(d.records))throw Error('Invalid environment bank');return d.records;}).catch(e=>{bank=null;throw e;});
 return bank;
}
export async function resolveOpenPrompt(plan,{allowNamedCast=false}={}){
 if(typeof window==='undefined'||plan.family!=='retro'||plan.view!=='side'||plan.recipe||(!allowNamedCast&&plan.namedCast.length)||plan.qualityUpgrade)return null;
 try{const m=await readAtlasSceneryIndex();return openAtlasSceneryPlan(plan,m.index,{allowNamedCast});}catch{return null;}
}
// Known recipes and open recipes both consult the full indexed subject range.
// Curated source bank remains a verified fallback, not an exclusive universe.
export async function loadPromptComponents(plan,{cancelToken,onProgress,loadCurated=loadBank,loadSubject=loadAtlasSceneryComponents}={}){
 const bank=await loadCurated().catch(()=>[]);
 const result=[];
 for(const subject of environmentRequests(plan)){
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  let extra=[];
  try{extra=await loadSubject(subject,plan.prompt,{limit:3,cancelToken});}
  catch(e){if(e?.cancelled)throw e;}
  const rows=extra.length?extra:bank.filter(r=>r.subject===subject);
  result.push(...rows);
  onProgress?.('[LIBRARY] '+subject+': '+rows.length+' verified source candidate(s)'+(extra.length?' from full atlas subject range.':' from curated fallback.'),null);
 }
 return result;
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
// Compose around a focal landmark, with depth and negative space rather than
// repeating every category across every layer. Coordinates are native pixels.
export function planSceneryLayout(scenery,seed){
 const subjects=[...new Set(scenery||[])];
 const small=s=>/grass tuft|sand pile/.test(s);
 const tree=s=>/\btree$/.test(s);
 const landmarks=subjects.filter(s=>!small(s)&&!tree(s));
 const trees=subjects.filter(tree),accents=subjects.filter(small);
 let state=seedInt(seed)||1;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)|0;return(state>>>0)/4294967296;};
 const out=[];
 const add=(subject,cx,baseline,scale,alpha,layer)=>{
  if(subject)out.push({subject,x:Math.round(cx-8*scale),y:baseline-16*scale,scale,alpha,layer,variant:Math.floor(rand()*10000)});
 };
 // Distinct silhouettes: one focal structure, other explicit structures
 // in supporting positions. Keep the central skyline readable.
 if(landmarks.length){
  add(landmarks[0],256,155,4,0.96,1);
  landmarks.slice(1,4).forEach((s,i)=>add(s,[103,409,182][i],145+i*9,2,0.88,1));
  if(landmarks.length===1&&/hut|cottage|cabin|house/.test(landmarks[0])){
   add(landmarks[0],151,164,3,.94,1);add(landmarks[0],365,160,2,.9,1);
  }
 }
 if(trees.length){
  for(let i=0;i<8;i++)add(trees[i%trees.length],24+i*66+Math.round(rand()*12),122+Math.round(rand()*6),1,.50,0);
  for(let i=0;i<6;i++)add(trees[i%trees.length],[28,92,155,356,420,484][i],177+Math.round(rand()*12),2,.88,2);
  for(let i=0;i<4;i++)add(trees[i%trees.length],[17,74,443,499][i],224+Math.round(rand()*7),3,.98,3);
  // In a purely natural scene, fill the middle with trees, not a landmark.
  if(!landmarks.length)for(let i=0;i<3;i++)add(trees[i%trees.length],184+i*72,169,2,.85,2);
 }
 if(accents.length)for(let i=0;i<14;i++)add(accents[i%accents.length],16+i*36+Math.round(rand()*9),220+Math.round(rand()*28),1,.86,4);
 return out.sort((a,b)=>a.layer-b.layer||a.y-b.y);
}
async function render(plan,components){
 const w=plan.recipe;const images={};
 for(const [subject,rows] of Object.entries(components))images[subject]=await Promise.all(rows.map(decode));
 const W=512,H=256,{c:bg,x}=canvas(W,H),p=w.palette,seed=seedInt(plan.prompt);
 let state=seed||1;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)|0;return(state>>>0)/4294967296;};
 const rgb=(hex,k)=>{const v=parseInt(hex.slice(1),16);return 'rgb('+[v>>16,(v>>8)&255,v&255].map(n=>Math.max(0,Math.min(255,Math.round(n*k)))).join(',')+')';};
 // Draw the horizon in the upper third, so portrait cover-cropping does not
 // magnify a tiny strip of scenery below an empty sky.
 for(let y=0;y<H;y++){x.fillStyle=rgb(p[0],.90+.13*Math.min(1,y/104));x.fillRect(0,y,W,1);}
 for(let layer=0;layer<3;layer++){
  x.fillStyle=rgb(p[1],1-layer*.045);
  for(let px=0;px<W;px+=2){const y=65+layer*19+Math.round(9*Math.sin(px/(42+layer*12)+layer)+4*Math.cos(px/19));x.fillRect(px,y,2,H-y);}
 }
 x.fillStyle=p[2];x.fillRect(0,128,W,128);
 // Ground texture is laid down before sprites so it cannot obscure their
 // silhouettes. Concentrate it toward the foreground, with restrained contrast.
 for(let i=0;i<1700;i++){
  const px=Math.floor(rand()*W),py=139+Math.floor(rand()*(H-139));
  x.fillStyle=rgb(p[2],.87+rand()*.21);x.fillRect(px,py,1+Math.floor(rand()*3),1);
 }
 for(const item of planSceneryLayout(w.scenery,plan.prompt)){
  const variants=images[item.subject],im=variants[item.variant%variants.length];
  const size=16*item.scale;
  x.globalAlpha=item.alpha;x.drawImage(im,item.x,item.y,size,size);
 }
 x.globalAlpha=1;
 const tile=(width,height)=>{const {c,x}=canvas(width,height);
  const a=images[w.material][0];const sample=canvas(16,16);sample.x.drawImage(a,0,0);const data=sample.x.getImageData(0,0,16,16).data;
  const colors=[];for(let i=0;i<data.length;i+=4)if(data[i+3]&&data[i]+data[i+1]+data[i+2]>100)colors.push([data[i],data[i+1],data[i+2]]);
  if(!colors.length)throw Error('No source palette');
  colors.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]);const median=colors[Math.floor(colors.length*.56)];
  const tone=k=>'rgb('+median.map(v=>Math.max(0,Math.min(255,Math.round(v*k)))).join(',')+')';
  for(let y=0;y<height;y++){x.fillStyle=tone(.98-.26*y/height+.04*Math.sin(y*.34));x.fillRect(0,y,width,1);}
  // Sparse contiguous strata, small stones, and cracks; terrain period is unchanged.
  for(let i=0;i<Math.floor(width*height*.22);i++){
   const k=Math.floor(rand()*width),y=3+Math.floor(rand()*Math.max(1,height-3));
   x.fillStyle=tone(i%4===0?.73:i%4===1?1.12:.94);
   const length=1+Math.floor(rand()*5);x.fillRect(k,y,length,1);if(k+length>width)x.fillRect(0,y,k+length-width,1);
  }
  x.fillStyle=p[2];x.fillRect(0,0,width,2);x.fillStyle=p[1];x.fillRect(0,0,width,1);return c;};
 const sprite=subject=>{const {c,x}=canvas(16,16);x.drawImage(images[subject][0],0,0);return c;};
 return {background_far:await canvasImage(bg,2),floor:await canvasImage(tile(64,32),2),platform:await canvasImage(tile(64,16),2),obstacle:await canvasImage(sprite(w.obstacle),4),exit_exit:await canvasImage(sprite(w.gate),4),exit_finish:await canvasImage(sprite(w.gate),4),exit_boss:await canvasImage(sprite(w.gate),4)};
}
// Reuse a source-native fantasy cast only where the prompt explicitly leaves
// character selection open. Never promote these previews to qualified cache.
export function makeCastleSourcePreview(out,plan,hero,missing,interior,cast){
 if(!defaultCastleCast(plan)||!hero?.image||!hero.meta?.frames)return null;
 const actors=plan.mode==='runner'?['player']:['player','enemy','enemy_chaser','enemy_ranged','boss'];
 if(missing.some(s=>!actors.includes(s)))return null;
 const images={...out.preloadedImages,player:hero.image},slots={...out.assetMeta.slots,player:hero.meta};
 if(plan.mode==='platformer'){
  if(!compatibleCastleEnemies(cast))return null;
  for(const [s,item] of Object.entries(cast)){if(!actors.includes(s)||s==='player')continue;images[s]=item.image;slots[s]=item.meta;}
 }
 for(const slot of actors){
  const m=slots[slot],im=images[slot],f=m?.frames;
  if(m?.provider!=='catalog'||m.medium!=='native-pixel-2d'||!im||f?.view!=='side'||!validClip(f,f.clips?.run)||!validClip(f,f.clips?.idle,1)||f.cols*f.frameWidth!==(im.naturalWidth||im.width)||f.rows*f.frameHeight!==(im.naturalHeight||im.height)||!f.idleBox)return null;
  if(plan.mode==='platformer'&&!validClip(f,f.clips?.attack))return null;
 }
 if(interior?.image&&interior.record){
  const r=interior.record;images.background_far=interior.image;slots.background_far={provider:'catalog',role:'background_far',medium:'native-pixel-2d',family:'retro',view:'side',width:r.width,height:r.height,sourceSha256:r.sha256,sourceArchiveSha256:r.archiveSha256,sourceMember:r.sourceMember,qualification:'preview-candidate-not-commercially-approved'};
 }
 const motionPending=actors.flatMap(slot=>{
  const f=slots[slot].frames;
  const actions=slot==='player'?(plan.mode==='runner'?['idle','run','jump','hurt','death']:['idle','walk','run','jump','attack','hurt','death']):['idle','walk','run','attack','hurt','death'];
  return actions.filter(a=>!validClip(f,f.clips?.[a],a==='idle'?1:2)).map(action=>({slot,action}));
 });
 if(actors.includes('boss'))motionPending.push({slot:'boss',action:'distinct locomotion not verified'});
 return {...out,projectilePowersEnabled:plan.mode==='platformer',actionProjectileEnabled:plan.mode==='platformer'?true:out.actionProjectileEnabled,loot:plan.mode==='platformer'?{...out.loot,version:1}:out.loot,autoSaveExempt:true,preloadedImages:images,assetMeta:{...out.assetMeta,slots,sourcePreviewOnly:true,combatProfiles:{version:1,slots:plan.mode==='platformer'?{player:'sword',enemy:'bite',enemy_chaser:'bite',enemy_ranged:'spectral',boss:'fire'}:{}},universalPrompt:{...out.assetMeta.universalPrompt,pending:[],genericCastReused:true,commerciallyApproved:false},nativeCastPreview:{hero:'Gothic adventurer',enemies:plan.mode==='runner'?[]:['hell hound','castle ghost','castle demon'],sameArchiveCast:true,motionPending,commerciallyApproved:false,interior:!!interior},bossDesign:plan.mode==='platformer'?{label:'demon',name:'Castle Demon'}:out.assetMeta.bossDesign,assetPlan:{route:'native-cast-preview',pendingSlots:[],motionPending}}};
}
export async function applyNativeComposition(game,composition,{grade=gradeSourceActor,cancelToken}={}){
 if(!game||!composition||composition.commerciallyApproved!==false||game.artFamily!=='retro'||!['platformer','runner'].includes(game.gameType)||game.assetMeta?.sourcePreviewOnly!==true)return game;
 const required=['background_far','background_mid','background_near','floor','platform'];
 if(!required.every(s=>composition.images?.[s]&&composition.sourceMeta?.[s]?.length))return game;
 const images={...game.preloadedImages},slots={...game.assetMeta.slots};
 const stop=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};stop();
 for(const slot of required){
  const im=composition.images[slot];images[slot]=im;
  slots[slot]={provider:'catalog',role:slot,family:'retro',view:'side',width:im.naturalWidth||im.width,height:im.naturalHeight||im.height,medium:'native-layer-composite-preview',sources:composition.sourceMeta[slot],qualification:'preview-candidate-not-commercially-approved',...(slot==='floor'||slot==='platform'?{masonryCell:composition.masonryCell}:{})};
 }
 const actorSlots=['player','enemy','enemy_chaser','enemy_ranged','boss'].filter(s=>images[s]&&slots[s]?.frames);
 let graded=[];
 // A failed colour adjustment must not discard the original animation.
 for(const s of actorSlots){stop();try{const im=await grade(images[s]);if((im.naturalWidth||im.width)===slots[s].width&&(im.naturalHeight||im.height)===slots[s].height){images[s]=im;slots[s]={...slots[s],derivedColourTreatment:'shared-neutral-palette-v1',sourceReview:'pending'};graded.push(s);}}catch(e){if(e?.cancelled)throw e;}}
 stop();
 return {...game,preloadedImages:images,assetMeta:{...game.assetMeta,slots,nativeScenery:{version:1,recipe:composition.recipe,layers:3,commerciallyApproved:false,masonryCell:composition.masonryCell,gradedActors:graded,skyColor:composition.skyColor,groundColor:composition.groundColor,sourceReview:'pending'}}};
}
export async function composePromptWorld(config,plan,{overrides,onProgress,cancelToken,load=loadCatalogWorld,loadComponents=loadPromptComponents,renderer=render,details=attachSourceDetails,attachPickup=attachAtlasPickup,loadHero=resolveNativeCastleHero,loadInterior=resolveCastleInterior,loadEnemies=resolveNativeCastleEnemies,composeNative=composeNativeScenery,prepareOnly=false}={}){
 if(!(prepareOnly?canPreparePrompt(plan):canComposePrompt(plan)))throw Error('No compatible modular environment');
 const stop=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};stop();
 onProgress?.('[PROMPT] Selecting independent original scenery, materials and props.',74);
 const [base,records]=await Promise.all([load(config.gameType,NATIVE_WORLD_KEY),loadComponents(plan,{cancelToken,onProgress})]);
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
 const pending=[{slot:'player',subject:'world-compatible animated hero',reason:'modular world currently reuses an unrelated native cast'},...(config.gameType==='platformer'?[{slot:'enemy',subject:'world-compatible animated creature',reason:'native placeholder cast requires replacement'},{slot:'boss',subject:'world-compatible animated guardian',reason:'native placeholder cast requires replacement'}]:[])];
 if(plan.monsters&&config.gameType==='runner')pending.push({slot:'gameplay',subject:'active monsters',reason:'runner has no combat encounter mechanic'});
 // Generic source actors are explicitly marked as reused, never claimed as a
 // new culturally specific animated cast.
 next.assetMeta={...base.assetMeta,slots,tags:[w.id,w.theme],visualQuality:{version:1,direction},cost:{estUsd:0,imageCalls:0,visionCalls:0,calls:[]},catalogCreator:{coverage:'modular-original-sprite-composition',notApproved:true},universalPrompt:{world:w.id,sourceSubjects:Object.keys(selected),genericCastReused:true,pending,commerciallyApproved:false}};
 let out=await details(applyNewGameSettings(next,{difficulty:config.difficulty||5,...overrides}));stop();
 if(prepareOnly){
  // Never publish or play an unrelated hero as if it were the requested one.
  // Keep the actual verified reusable assets; actor substitutions are not
  // considered resolved, even when the baseline has a working animation.
  const excluded=new Set(['player','enemy','enemy_chaser','enemy_ranged','boss','hazard','projectile','collectible']);
  // Reuse the verified default neutral icon, not an unrelated named prop.
  for(const s of ['collectible','projectile']){
   const m=out.assetMeta.slots[s];
   if(mayReuseDefaultProp(s,plan.prompt)&&m?.medium==='native-pixel-2d'&&m.role===s&&/^[a-f0-9]{64}$/.test(m.sourceSha256||'')&&!m.frames){
    excluded.delete(s);out.assetMeta.slots[s]={...m,defaultFunctionalProp:true};
   }
  }
  // Resolve an explicit pickup before paid completion, even if the hero is missing.
  if(excluded.has('collectible')){
   out=await attachPickup(out,plan.prompt,{cancelToken,onProgress});stop();
   const a=out.assetMeta?.fullPixelAtlas,m=out.assetMeta?.slots?.collectible;
   if(a?.status==='selected-preview-candidate'&&m?.provider==='catalog'&&m.role==='collectible'&&m.atlasRow===a.rowId&&m.atlasSubject===a.subject&&m.sourceArchiveSha256===HASH&&m.qualification==='preview-candidate-not-commercially-approved'&&!m.frames){
    excluded.delete('collectible');
    out.assetMeta.slots.collectible={...m,preparedExplicitPickup:true};
   }
  }
  const required=universalWorldSlots(config.gameType,plan.family);
  const ready=required.filter(s=>!excluded.has(s)&&out.preloadedImages?.[s]&&out.assetMeta.slots[s]);
  const missing=required.filter(s=>!ready.includes(s));
  const images=Object.fromEntries(ready.map(s=>[s,out.preloadedImages[s]]));
  const meta=Object.fromEntries(ready.map(s=>[s,out.assetMeta.slots[s]]));
  let previewGame=null;
  if(defaultCastleCast(plan)){
   const [hero,interior,cast]=await Promise.all([loadHero(plan),loadInterior(plan),loadEnemies(plan)]);stop();
   previewGame=makeCastleSourcePreview(out,plan,hero,missing,interior,cast);
   if(previewGame&&nativeSceneryRecipe(plan)){
    const composition=await composeNative(plan,selected,{cancelToken});stop();
    if(composition)previewGame=await applyNativeComposition(previewGame,composition,{cancelToken});
    else onProgress?.('[LIBRARY] Detailed source composition unavailable; retaining previous preview artwork.',93);
   }
   if(previewGame)onProgress?.('[LIBRARY] Selected a source-native Gothic adventurer and default fantasy cast; preview only, no Gemini.',94);
  }
  return {version:1,mode:config.gameType,family:plan.family,prompt:String(plan.prompt).trim(),themeKey:w.theme,environment:plan.world,environmentInferred:plan.environmentInferred,action:plan.action,regionalHero:plan.regionalHero,ready,missing,preloadedImages:images,meta,commerciallyApproved:false,previewGame};
 }
 onProgress?.('[PROMPT] '+Object.keys(selected).length+' source categories assembled; animated cast remains a placeholder pending contextual qualification.',92);
 return out;
}
