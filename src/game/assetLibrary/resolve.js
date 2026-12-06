import { findGameMode } from '../modes/catalog.js';
// External assets are selected by technical need, never by source or game ownership.
// Keep prototype approvals separate from production quality approvals.
export const LIBRARY_SCHEMA=1;
const allowedKinds=new Set(['actor','vehicle','prop','surface','scene','pickup','effect','projectile','audio','animation']);
const validString=x=>typeof x==='string'&&x.trim().length>0;
const tokens=x=>String(x||'').normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const safePath=x=>typeof x==='string'&&/^\/assets\/library\/[a-z0-9/_-]+\.(png|webp|wav|ogg|glb)$/.test(x)&&!x.includes('..');
export function eligibleLibraryRecord(asset,{scope='production'}={}){
 return ['prototype','production'].includes(scope)&&!!asset&&asset.schema===LIBRARY_SCHEMA&&validString(asset.id)&&allowedKinds.has(asset.kind)&&
 asset.review?.rights==='pass'&&asset.review?.technical==='pass'&&asset.review?.art==='pass'&&
 asset.review?.scope===scope&&asset.license==='CC0-1.0'&&validString(asset.evidence)&&
 validString(asset.sourceRef)&&/^[a-f0-9]{40,64}$/.test(asset.contentHash||'')&&safePath(asset.url)&&
 validString(asset.family)&&validString(asset.styleKey)&&validString(asset.pack)&&validString(asset.geometry)&&
 ['side','topdown','neutral','audio','3d'].includes(asset.view)&&
 Array.isArray(asset.roles)&&asset.roles.length>0&&Array.isArray(asset.states)&&
 (asset.view!=='neutral'||(['pickup','effect','prop','projectile'].includes(asset.kind)&&asset.neutralVerified===true))&&
 (asset.kind==='audio'?asset.view==='audio':asset.view!=='audio')&&
 (['audio','3d'].includes(asset.view)||[asset.width,asset.height].every(n=>Number.isSafeInteger(n)&&n>0))&&
 (asset.kind!=='actor'&&asset.kind!=='animation'||asset.motionVerified===true);
}
export function normalizeLibraryNeed(request){
 const mode=findGameMode(request?.mode);
 if(!mode||!allowedKinds.has(request.kind)||!validString(request.role)||!validString(request.family)||!validString(request.styleKey)||!validString(request.geometry))return null;
 const view=request.view||mode.view;
 if(view==='neutral'&&!['pickup','effect','prop','projectile'].includes(request.kind))return null;
 if(view==='audio'&&request.kind!=='audio'||request.kind==='audio'&&view!=='audio')return null;
 if(view==='3d'&&request.stage!=='factory')return null;
 if(view!==mode.view&&!['neutral','audio','3d'].includes(view))return null;
 return {...request,mode:mode.id,view,states:[...new Set(request.states||[])],tags:tokens(request.query)};
}
export function libraryMatchesNeed(need,asset,opts={}){
 const n=normalizeLibraryNeed(need);
 if(!n||!eligibleLibraryRecord(asset,opts))return false;
 if(n.kind!==asset.kind||n.family!==asset.family||n.styleKey!==asset.styleKey||n.geometry!==asset.geometry||n.view!==asset.view||!asset.roles.includes(n.role))return false;
 if(n.pack&&asset.pack!==n.pack)return false;
 if(n.states.some(state=>!asset.states.includes(state)))return false;
 if(n.minWidth&&(asset.width||0)<n.minWidth||n.minHeight&&(asset.height||0)<n.minHeight)return false;
 return true;
}
export function resolveLibraryAsset(need,records,opts={}){
 const n=normalizeLibraryNeed(need);if(!n)return null;
 const scored=(records||[]).filter(a=>libraryMatchesNeed(n,a,opts)).map(a=>{
  const tags=new Set(tokens([a.label,...(a.tags||[])].join(' ')));
  const score=n.tags.filter(t=>tags.has(t)).length;
  return {asset:a,score};
 }).filter(x=>!n.tags.length||x.score===n.tags.length).sort((a,b)=>b.score-a.score||a.asset.id.localeCompare(b.asset.id));
 return scored[0]?.asset||null;
}
// Resolve a coherent pack atomically. No mixing world-dependent assets from
// distinct packs. Missing roles are explicit, not disguised as successful reuse.
export function planLibraryPack(needs,records,{scope='production'}={}){
 const requests=Object.entries(needs||{}),independent=([,n])=>['neutral','audio'].includes(n?.view),packs=[...new Set((records||[]).filter(a=>eligibleLibraryRecord(a,{scope})).map(a=>a.pack))].sort();
 const common={};for(const [s,n] of requests.filter(independent)){const a=resolveLibraryAsset(n,records,{scope});if(a)common[s]=a;}
 let best={pack:null,resolved:common,missing:requests.filter(([s])=>!common[s]).map(([s])=>s)};
 for(const pack of packs){
  const resolved={...common};for(const [slot,n] of requests.filter(r=>!independent(r))){const a=resolveLibraryAsset({...n,pack},records,{scope});if(a)resolved[slot]=a;}
  const missing=requests.filter(([s])=>!resolved[s]).map(([s])=>s);
  if(missing.length<best.missing.length)best={pack,resolved,missing};
 }
 return best;
}
