import { acceptedArtProvider } from '../assetPipeline/catalogQualification.js';
import { normalizeWorldPrompt, canReusePremiumPack } from './coherence.js';
import { canonicalMode, assetNeed, assetFitsNeed, selectCompatibleAssets, reuseRole } from './assetReuseContract.js';
import { findGameMode } from '../modes/catalog.js';
import { validClip } from './worldQuality.js';
export function neutralLibrarySlots(entry){return [...new Set([...(Array.isArray(entry?.neutralReuse)?entry.neutralReuse:[]),...Object.entries(entry?.assetMeta?.slots||{}).filter(([,m])=>m?.reuseContract?.view==='neutral'&&m.reuseContract.neutralVerified===true&&m.reuseContract.quality==='pass').map(([s])=>s)])];}
export function sharedWorldCandidate(entry,config,prompt){
 const mode=canonicalMode(entry?.config?.gameType),target=canonicalMode(config?.gameType),pack=entry?.assetMeta?.visualQuality?.coherence;
 if(!entry?.id||!mode||!target||entry.derivedFrom||entry.assetMeta?.derivedFrom||entry.assetMeta?.procedural||!canReusePremiumPack(entry,config.artFamily,mode,pack?.composition))return false;
 const exact=mode!==target&&!!normalizeWorldPrompt(prompt)&&normalizeWorldPrompt(entry.sourcePrompt)===normalizeWorldPrompt(prompt)&&(findGameMode(mode)?.view!==findGameMode(target)?.view||!config.worldComposition||pack?.composition===config.worldComposition);
 const neutral=neutralLibrarySlots(entry).some(s=>['pickup','effect'].includes(reuseRole(target,config.artFamily,s)?.kind))&&(!config.themeKey||!entry.config?.themeKey||entry.config.themeKey===config.themeKey);
 return exact||neutral;
}
const blocking=new Set(['check-transparency','pale-edge-bar','backdrop-residue','empty-frame','check-frame-layout']);
const dims=i=>[i?.naturalWidth||i?.width,i?.naturalHeight||i?.height];
export function acceptableAsset(m,image,kind){
 const [w,h]=dims(image);
 if(!Number.isSafeInteger(w)||w<=0||!Number.isSafeInteger(h)||h<=0||!acceptedArtProvider(m)||m.dropped||m.procedural||m.materialFrom||m.fallback||m.groundSource==='procedural'||m.visualQuality?.status==='invalid'||m.visualQuality?.issues?.some(x=>blocking.has(x)))return false;
 if(kind!=='actor')return !m.frames;
 const f=m.frames;
 return !!m.motionVerified&&!!f&&[f.cols,f.rows,f.frameWidth,f.frameHeight].every(n=>Number.isSafeInteger(n)&&n>0)&&f.cols*f.frameWidth===w&&f.rows*f.frameHeight===h;
}
export function verifiedStates(m){
 const f=m?.frames;if(!m?.motionVerified||!f)return [];
 const count=f.cols*f.rows, index=n=>Number.isInteger(n)&&n>=0&&n<count,out=[];
 if(index(f.idleFrameIndex))out.push('idle');
 if(Number.isInteger(f.runFrameCount)&&f.runFrameCount>=3&&f.runFrameCount<count)out.push('run','move');
 if(index(f.jumpFrameIndex))out.push('jump');
 if(m.actionMotionVerified){if(validClip(f,f.clips?.walk,3))out.push('walk');if(validClip(f,f.clips?.attack,3))out.push('attack');if(validClip(f,f.clips?.hurt,2))out.push('hurt');}
 return out;
}
const makeNeed=(d,s,identity,options,neutral=!!options.neutralFor?.(d.mode,s))=>assetNeed({mode:d.mode,slot:s,direction:d,identity,geometryKey:options.geometryFor(d.mode,s,d.family),requiredStates:options.requiredStatesFor?.(d.mode,s),neutral});
export function sharedWorldPlan(bases,direction,finalPrompts,{slots=Object.keys(finalPrompts||{}),geometryFor=()=>null,requiredStatesFor,neutralFor,verifiedStatesFor=verifiedStates,userPrompt=null,catalogRecords=[]}={}){
 if(!direction||!findGameMode(direction.mode))return {};
 const options={geometryFor,requiredStatesFor,neutralFor,verifiedStatesFor},needs={},records=(catalogRecords||[]).filter(r=>r?.contract&&acceptableAsset(r.meta,r.image,r.contract.kind));
 for(const raw of slots){const s=raw==='player_sheet'?'player':raw;const n=makeNeed(direction,s,finalPrompts[raw],options);if(n)needs[s]=n;}
 for(const base of Array.isArray(bases)?bases:[bases]){
  const e=base?.entry,d=e?.assetMeta?.visualQuality?.direction,pack=e?.assetMeta?.visualQuality?.coherence;
  if(!d||!e?.id||e.derivedFrom||e.assetMeta?.derivedFrom||!canReusePremiumPack(e,direction.family,canonicalMode(d.mode),pack?.composition))continue;
  const sameWorld=(userPrompt===null||normalizeWorldPrompt(e.sourcePrompt)===normalizeWorldPrompt(userPrompt))&&canonicalMode(d.mode)!==canonicalMode(direction.mode);
  const anchor=e.assetMeta.libraryAnchor||e.id;
  for(const [s,image] of Object.entries(base.images||{})){
   const m=e.assetMeta.slots?.[s],role=reuseRole(d.mode,d.family,s);
   if(!role||!acceptableAsset(m,image,role.kind))continue;
   let a=m.reuseContract;
   const neutral=a?.view==='neutral'&&a.neutralVerified===true&&!!options.neutralFor?.(d.mode,s);
   if(!sameWorld&&!neutral)continue;
   if(a){
    const [w,h]=dims(image);if(a.width!==w||a.height!==h)continue;
    if(neutral&&m.visualQuality?.status!=='pass')continue;
    let source=makeNeed(d,s,a.identity,options,neutral);
    if(role.kind==='actor'){
      const states=verifiedStatesFor(m).filter(state=>role.states.includes(state));
      if(!states.length)continue;
      a={...a,states};
      source=makeNeed(d,s,a.identity,{...options,requiredStatesFor:()=>states},neutral);
    }
    if(!assetFitsNeed(source,a))continue;
   }else{
    // Legacy static assets need their exact recorded request; grid cells and
    // animation identity cannot be inferred safely from old metadata.
    if(role.kind==='actor'||m.via==='props_grid'||typeof m.promptUsed!=='string')continue;
    const n=makeNeed(d,s,m.promptUsed,options,false);if(!n)continue;
    a={...n,quality:'pass'};
   }
   records.push({entryId:e.id,anchor,image,meta:m,contract:a});
  }
 }
 return selectCompatibleAssets(needs,records);
}
export function stampAssetReuseContracts(images,meta,direction,finalPrompts,options){
 for(const [s,image] of Object.entries(images||{})){
  const m=meta[s],role=reuseRole(direction?.mode,direction?.family,s);
  if(m)delete m.reuseContract;
  if(!role||!acceptableAsset(m,image,role.kind))continue;
  const identity=s==='player'&&(options.slots?options.slots.includes('player_sheet'):!!finalPrompts.player_sheet)?finalPrompts.player_sheet:finalPrompts[s];
  const states=(options.verifiedStatesFor||verifiedStates)(m).filter(state=>role.states.includes(state));
  if(role.kind==='actor'&&!states.length)continue;
  const n=makeNeed(direction,s,identity,role.kind==='actor'?{...options,requiredStatesFor:()=>states}:options);if(!n)continue;
  if(n.view==='neutral'&&m.visualQuality?.status!=='pass')continue;
  const [width,height]=dims(image),a={...n,width,height,quality:'pass',states,motionVerified:!!m.motionVerified,...(n.view==='neutral'?{neutralVerified:true}:{})};
  if(assetFitsNeed(n,a))m.reuseContract=a;
 }
}
