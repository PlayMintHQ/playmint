// Opt-in side-view animation pilot. The only paid operation is the injected
// image request. Normal Standard/Advanced generation remains unchanged.
import {clipIndices,motionEvidence} from '../actorMotion.js';
import {processSheet,finalizeSheetFrames,sliceSheetFrames,contentBoundsOf,maskIoU,alphaFraction,chromaResidueFraction,loadImage} from './postprocess.js';
export const ACTION_ATLAS_REV='motion1';
export const ACTION_ATLAS_MODEL='gemini-3.1-flash-image';
export const ACTION_ACTORS=Object.freeze(['player','enemy']);
export const ACTION_CLIPS=Object.freeze({run:[0,1,2,3],walk:[4,5,6,7],jump:[8,9,10,11],attack:[12,13,14,15],idle:[16,17],hurt:[18,19]});
export const ACTION_LAYOUT=Object.freeze({cols:4,rows:5,runFrameCount:4,idleFrameIndex:16,jumpFrameIndex:9,attackFrameIndex:13,hurtFrameIndex:18,clips:ACTION_CLIPS});
const SPEC={canvas:{width:1024,height:1280},frames:ACTION_LAYOUT,post:{fit:'stretch',keying:'flood',outline:false,pocketClean:true}};
const stop=token=>{if(token?.cancelled)throw Object.assign(new Error('generation cancelled'),{cancelled:true});};
export function actionAtlasCacheKey(baseKey){
 if(typeof baseKey!=='string'||!/^v1\|platformer\|adv3\|/.test(baseKey))throw Error('Action pilot needs an exact Advanced Action Quest key');
 return baseKey.replace('|adv3|','|adv3-'+ACTION_ATLAS_REV+'|');
}
export function actionAtlasGeometry(frames,img){
 const w=img?.naturalWidth||img?.width,h=img?.naturalHeight||img?.height;
 return frames?.cols===4&&frames?.rows===5&&Number.isInteger(frames.frameWidth)&&frames.frameWidth>0&&Number.isInteger(frames.frameHeight)&&frames.frameHeight>0&&w===frames.cols*frames.frameWidth&&h===frames.rows*frames.frameHeight&&Object.entries(ACTION_CLIPS).every(([name,indices])=>JSON.stringify(clipIndices(frames,name))===JSON.stringify(indices));
}
export function inspectActionAtlas(img,frames,{role='player'}={}){
 if(!actionAtlasGeometry(frames,img))return {pass:false,reason:'invalid atlas dimensions or action mapping'};
 const cells=sliceSheetFrames(img,frames), evidence={};
 for(const cell of cells){
   const b=contentBoundsOf(cell,{alphaMin:16}),fill=alphaFraction(cell);
   if(!b||fill<.045||fill>.91||chromaResidueFraction(cell,'magenta')>.03)return {pass:false,reason:'empty, opaque or unkeyed frame'};
 }
 // A side-view enemy need not jump; idle can be a subtle breathing cycle.
 // Requiring motion only on supported actions prevents decorative wobble
 // from being counted as movement. Pixel evidence is not identity/anatomy QA.
 const actions=role==='player'?['run','walk','jump','attack','hurt']:['run','walk','attack','hurt'];
 for(const action of actions){
   const c=frames.clips[action].map(i=>cells[i]);
   const steps=c.slice(1).map((cell,i)=>1-maskIoU(c[i],cell));
   if(['run','walk'].includes(action))steps.push(1-maskIoU(c[c.length-1],c[0]));
   // Hurt contains two frames; require a meaningful silhouette change.
   const pass=steps.length===1?steps[0]>=.08:motionEvidence(steps);
   evidence[action]=steps.map(n=>Math.round(n*1000)/1000);
   if(!pass)return {pass:false,reason:'static or insufficient '+action,evidence};
 }
 return {pass:true,evidence,identityVerified:false};
}
export function validActionAtlas(img,meta,role){
 return !!meta&&meta.actionAtlas?.revision===ACTION_ATLAS_REV&&meta.actionAtlas?.model===ACTION_ATLAS_MODEL&&meta.actionAtlas?.role===role&&inspectActionAtlas(img,meta.frames,{role}).pass;
}
export async function makeActionAtlas({image,sourceFrames,role,generate,cancelToken}){
 if(!ACTION_ACTORS.includes(role)||typeof generate!=='function'||!image)throw Error('Missing actor reference or provider');
 stop(cancelToken);
 const source=sourceFrames?sliceSheetFrames(image,sourceFrames)[sourceFrames.idleFrameIndex??0]:image;
 if(!source)throw Error('Missing actor reference frame');
 const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
 const ref=document.createElement('canvas');ref.width=384;ref.height=384;
 const ctx=ref.getContext('2d');ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,384,384);ctx.imageSmoothingEnabled=false;
 const k=Math.min(340/w,340/h);ctx.drawImage(source,(384-w*k)/2,364-h*k,w*k,h*k);
 const prompt='Redraw the EXACT actor in the reference image as a 4 columns by 5 rows side-view sprite sheet, facing right. Same anatomy, identity, colors, clothes, equipment, pixel-art style and lighting. Twenty isolated equal cells with generous empty gutters. Row 1: four distinct running phases with real alternating limbs or species-appropriate motion. Row 2: four distinct slower walking phases. Row 3: four jump phases, crouch, lift, midair and landing (or species-appropriate leap). Row 4: four melee attack phases: anticipation, strike, follow-through, recovery, with the original equipment. Row 5: two idle poses, then two visible recoil/recovery poses after taking damage. Each pose has a stable body size and foot anchor, no scenery or effects, no duplicate figures, no text or dividing lines. Solid pure magenta #ff00ff background only; never use magenta on the actor. Preserve the reference rather than inventing a new character.';
 // Exactly one adapter call; no retry/escalation here.
 const raw=await generate({prompt,aspectRatio:'4:5',imageSize:'1K',model:ACTION_ATLAS_MODEL,referenceImageDataUrl:ref.toDataURL('image/png'),label:'action_atlas:'+role});
 stop(cancelToken);
 if(raw?.model!==ACTION_ATLAS_MODEL||!raw.dataUrl)throw Error('Requested action atlas model unavailable');
 const processed=await processSheet(raw.dataUrl,SPEC,{chroma:'magenta'});
 if(processed.cells.length!==20||processed.cells.some(c=>c.pmBoxed||!contentBoundsOf(c,{alphaMin:16})))throw Error('Incomplete action atlas: '+role);
 const sheet=await finalizeSheetFrames(processed.cells,SPEC,{framesMeta:ACTION_LAYOUT});
 if(!sheet)throw Error('Action atlas alignment failed: '+role);
 const report=inspectActionAtlas(sheet.img,sheet.frames,{role});
 if(!report.pass)throw Error('Action atlas rejected for '+role+': '+report.reason);
 return {image:sheet.img,frames:sheet.frames,actionAtlas:{revision:ACTION_ATLAS_REV,model:raw.model,role,report}};
}
export async function upgradeActionActors({images,slots,generate,onProgress,cancelToken}){
 const nextImages={...images},nextSlots={...slots},generated=[];
 for(const role of ACTION_ACTORS){
   stop(cancelToken);
   if(validActionAtlas(nextImages[role],nextSlots[role],role))continue;
   if(!nextImages[role]||!nextSlots[role]||nextSlots[role].dropped)throw Error('Missing cached actor: '+role);
   onProgress?.('[ANIMATION] Preparing '+role+' action atlas...',null);
   const out=await makeActionAtlas({image:nextImages[role],sourceFrames:nextSlots[role].frames,role,generate,cancelToken});
   nextImages[role]=out.image;
   nextSlots[role]={...nextSlots[role],frames:out.frames,actionAtlas:out.actionAtlas,source:'generated',animationFailed:undefined};
   generated.push(role);
 }
 return {images:nextImages,slots:nextSlots,generated};
}
