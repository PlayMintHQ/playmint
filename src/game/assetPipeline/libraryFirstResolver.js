import {canSynthesizeCue} from '../audio/proceduralFallback.js';
import {universalWorldSlots} from './universalWorldContract.js';
import {selectSourceAudio,loadSourceAudio} from '../audio/sourceAudioLibrary.js';
import {selectMusic} from '../audio/selection.js';
import {resolveEffectCue} from '../audio/effectProfile.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';

const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const cues={
 runner:['jump','landing','collision','pickup','footstep','waveComplete','gameOver','victory'],
 platformer:['jump','landing','melee','punch','questShot','projectileImpact','enemyDamage','enemyDefeat','playerDamage','pickup','footstep','waveComplete','gameOver','victory','heal','ward','upgrade'],
 shooter:['arenaShot','projectileImpact','enemyDamage','enemyDefeat','playerDamage','pickup','footstep','waveComplete','gameOver','victory','heal','ward','upgrade']
};
const legacy=new Set(['jump','landing','collision','pickup','melee','punch','questShot','arenaShot','projectileImpact','enemyDamage','enemyDefeat','playerDamage','waveComplete','gameOver','victory']);
const imageOk=(image,meta)=>!!image&&!!meta&&!meta.dropped&&meta.visualQuality?.status!=='invalid'&&(image.naturalWidth||image.width)>0&&(image.naturalHeight||image.height)>0&&(!meta.width||meta.width===(image.naturalWidth||image.width))&&(!meta.height||meta.height===(image.naturalHeight||image.height));
const qualityRequest=p=>/\b(higher quality|more detailed|ultra detailed|photorealistic|photor[eé]aliste|qualite superieure|plus detaille[e]?[s]?|plus realiste|ultra realiste|4k)\b/.test(norm(p));
export function visualLibraryPlan(config,prompt=config.sourcePrompt){
 const family=config.artFamily,mode=config.gameType;
 const required=universalWorldSlots(mode,family);
 const imgs=config.preloadedImages||{},meta=config.assetMeta?.slots||{};
 const reused=required.filter(s=>imageOk(imgs[s],meta[s]));
 const missing=required.filter(s=>!reused.includes(s));
 const upgrades=[];
 // Only explicit requests for additional visual quality; selecting Premium
 // alone does not force redraws of the entire library.
 if(qualityRequest(prompt)){
  const p=norm(prompt);const target=/\b(obstacle[s]?|barrier[s]?|barriere[s]?)\b/.test(p)?(mode==='shooter'?'cover':'obstacle'):/\b(floor|terrain|ground|sol)\b/.test(p)?'floor':/\b(platform[s]?|plateforme[s]?)\b/.test(p)&&mode!=='shooter'?'platform':'background_far';
  if(reused.includes(target))upgrades.push(target);
 }
 const p=norm(prompt);
 const pending=[...(config.assetMeta?.contextualVariants?.pending||[]),...(config.assetMeta?.atlasVariants?.pending||[])];
 const details=pending.filter(d=>['obstacle','collectible','cover'].includes(d.slot)).map(d=>({slot:d.slot,status:'contextual-fallback',explicit:true,subject:d.subject}));
 const pendingAnimatedOrReward=pending.filter(d=>!['obstacle','collectible','cover'].includes(d.slot));
 for(const [kind,re] of [['water',/\b(rivers?|water pools?|rivieres?|bassins? d'eau)\b/],['lava',/\b(lava pools?|lava pits?|bassins? de lave|fosses? de lave)\b/],['fire',/\b(fire pits?|fire pools?|brasier[s]?|fosses? de feu)\b/],['acid',/\b(acid pools?|bassins? d'acide)\b/]]){
  if(re.test(p)&&!/\b(no hazards|without hazards|sans danger|sans piege)\b/.test(p)&&!new RegExp('\\b(?:no|without|sans)\\s+(?:any\\s+|de\\s+)?'+({water:'(?:water|eau|river)',lava:'(?:lava|lave)',fire:'(?:fire|feu)',acid:'(?:acid|acide)'})[kind]+'\\b').test(p)){
   const slot='surface_'+kind;
   const m=meta[slot];
   const world=contextualWorld(config,config.assetMeta?.visualQuality?.direction).world;
   const ok=imageOk(imgs[slot],m)&&m.kind===kind&&m.family===family&&m.world===world&&m.view===(mode==='shooter'?'topdown':'side')&&m.tileable===true;
   details.push({slot,status:ok?'library':'contextual-fallback',explicit:true});
  }
 }
 if(mode==='platformer'||(mode==='runner'&&config.runnerFormat==='finite')){
  const slot=mode==='runner'?'exit_finish':'exit_exit';
  const explicit=/\b(custom gate|custom portal|torii|airlock|porte personnalisee|portail personnalise|sas futuriste)\b/.test(p);
  details.push({slot,status:imageOk(imgs[slot],meta[slot])?'library':'contextual-fallback',explicit});
 }
 return {required,reused,missing,upgrades,details,pendingAnimatedOrReward,complete:required.length>0&&missing.length===0,qualityOk:upgrades.length===0,qualityBasis:'technical metadata and explicit quality requests; artistic review not certified'};
}
export function audioLibraryPlan(config,records=[]){
 const context={family:config.artFamily||'retro',theme:config.themeKey||'default',mode:config.gameType,seed:config.layoutSeed||config.sourcePrompt||''};
 const record=(kind,cue='')=>selectSourceAudio(records,context,kind,cue)?.id||null;
 const music=record('music'),ambience=record('ambience');
 const effects=Object.fromEntries((cues[context.mode]||[]).map(cue=>{
  const id=record('effect',cue);
  return [cue,id?{source:'library',id}:legacy.has(resolveEffectCue(cue).cue)?{source:'legacy'}:canSynthesizeCue(cue)?{source:'procedural'}:{source:'unavailable'}];
 }));
 return {context,music:music?{source:'library',id:music}:{source:'legacy',track:selectMusic(config,true)},ambience:ambience?{source:'library',id:ambience}:{source:'procedural'},effects,missing:Object.keys(effects).filter(c=>effects[c].source==='unavailable'),providerAudioEnabled:false,proceduralFallbackEnabled:true};
}
export async function planLibraryFirst(config,prompt,{fetcher=globalThis.fetch,records}={}){
 const visual=visualLibraryPlan(config,prompt);
 const audio=audioLibraryPlan(config,records??(typeof window!=='undefined'&&fetcher?await loadSourceAudio(fetcher):[]));
 return {version:1,visual,audio,route:visual.complete&&visual.qualityOk&&!visual.details.some(d=>d.explicit&&d.status!=='library')?(visual.pendingAnimatedOrReward?.length?'library-only-fallback':'library-only'):'hybrid-partial',world:contextualWorld(config).world};
}
export function partialVisualSlots(plan){return [...new Set([...plan.visual.missing,...plan.visual.upgrades,...plan.visual.details.filter(d=>d.explicit&&d.status!=='library').map(d=>d.slot)])];}
export function preserveLibraryAssets(base,patch,requested){
 const images={...base.preloadedImages},slots={...base.assetMeta.slots};
 const replaced=[];
 for(const slot of requested){
  if(!imageOk(patch.preloadedImages?.[slot],patch.meta?.[slot]))throw Error('Missing or invalid targeted asset: '+slot);
  images[slot]=patch.preloadedImages[slot];const im=images[slot];slots[slot]={...patch.meta[slot],width:im.naturalWidth||im.width,height:im.naturalHeight||im.height};replaced.push(slot);
 }
 return {...base,preloadedImages:images,assetMeta:{...base.assetMeta,slots,cost:patch.cost||base.assetMeta.cost,libraryCompletion:{replaced}}};
}
