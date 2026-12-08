import {regenerateAssetSlots} from './pipeline.js';
import {generateImage,isGeminiConfigured,resetUsageTally,getUsageTally} from './providers/geminiImage.js';
import {withGameAdmission} from './gameAdmissionClient.js';
import {postProcessAsset} from './postprocess.js';
import {inspectVisualSlot} from '../visualQuality/audit.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {qualityStyle} from '../visualQuality/worldQuality.js';
import {GEMINI_SLOT_MODEL,SLOT_SPECS} from './slotSpecs.js';

const staticSlots=new Set(['background_far','floor','platform','obstacle','collectible','projectile','cover','rim','surround','hazard']);
const animatedSlots=new Set(['player','enemy','boss']);
const special=s=>/^surface_(water|lava|fire|acid)$|^exit_(exit|finish|boss)$/.test(s);
export async function completeLibraryVisuals({config,instruction='',slots,onProgress,cancelToken,admission:parentAdmission}){
 if(!isGeminiConfigured())throw Error('Guarded artwork provider is disabled.');
 if(slots.some(s=>!staticSlots.has(s)&&!animatedSlots.has(s)&&!special(s)))throw Error('Unsupported completion slot.');
 const animated=slots.filter(s=>animatedSlots.has(s));
 if(config.gameType==='runner'&&animated.some(s=>s!=='player'))throw Error('Runner only supports a playable animated hero in this correction path.');
 if(animated.length&&config.catalogWorldPreview&&(config.gameType==='shooter'||animated.some(s=>s!=='player')))throw Error('This catalog cast requires camera-specific or differentiated enemy sheets; the original game is kept.');
 if(slots.length>6)throw Error('Too many targeted improvements for one preview generation.');
 return withGameAdmission(parentAdmission,async admission=>{
  const regular=slots.filter(s=>staticSlots.has(s)||animatedSlots.has(s)).map(s=>s==='player'&&config.gameType!=='shooter'?'player_sheet':s);
  const result=regular.length?await regenerateAssetSlots({config,instruction,slots:regular,onProgress,cancelToken,admission,targetedAnimation:animated.length>0,maxImageCalls:Math.max(1,(animated.length?12:6)-slots.filter(s=>special(s)).length)}):{preloadedImages:{},meta:{},cost:null};
  // Separate details use the same guarded image gateway, not an unrestricted key.
  if(!regular.length)resetUsageTally();
  const direction=config.assetMeta?.visualQuality?.direction;
  const {family,world}=contextualWorld(config,direction);
  const view=config.gameType==='shooter'?'topdown':'side';
  const ref=config.preloadedImages?.background_far?.src;
  for(const slot of slots.filter(s=>special(s))){
   if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
   const isGate=slot.startsWith('exit_'),kind=slot.slice(isGate?5:8);
   const desc=isGate?'One architectural '+kind+' gateway, side view, isolated centered on pure #00FF00 chroma green background, open passage, no lettering or cast shadow.':'Seamlessly repeatable '+kind+' surface tile, '+(view==='side'?'side cross section':'directly overhead')+', fill every pixel with the material, no border or objects.';
   const prompt=desc+' Match this world: '+String(config.sourcePrompt||instruction).slice(0,600)+'. '+qualityStyle(family)+'; preserve the reference palette and materials.';
   const raw=await generateImage({prompt,model:GEMINI_SLOT_MODEL,aspectRatio:'1:1',label:slot,admission,referenceImageDataUrl:typeof ref==='string'&&ref.startsWith('data:image/')?ref:null});
   const spec=isGate?{...SLOT_SPECS.obstacle,canvas:{width:256,height:256},post:{...SLOT_SPECS.obstacle.post,outline:false,pocketClean:true}}:{...SLOT_SPECS.hazard,post:{...SLOT_SPECS.hazard.post,tileable:view==='side'?'x':'both'}};
   let img=await postProcessAsset(raw.dataUrl,spec,isGate?{chroma:'green'}:{});
   if(isGate){const audit=await inspectVisualSlot(img,{slot:'obstacle',direction,chroma:'green'});if(audit.report.status!=='pass'||img.pmBoxed)throw Error('Gate failed local transparency checks');img=audit.image;}
   const width=img.naturalWidth||img.width,height=img.naturalHeight||img.height;
   if(!width||!height)throw Error('Invalid contextual image');
   result.preloadedImages[slot]=img;result.meta[slot]={provider:'gemini',upstreamProvider:raw.upstreamProvider||raw.provider,model:raw.model,source:raw.fromCheckpoint?'cache':'generated',kind,family,world,view,tileable:!isGate,width,height,visualQuality:{status:'pass'},promptUsed:prompt};
  }
  if(slots.some(s=>special(s)))result.cost=getUsageTally()||result.cost;
  return result;
 });
}
