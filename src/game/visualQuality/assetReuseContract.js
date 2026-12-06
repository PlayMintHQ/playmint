import { compareLibraryQuality } from '../assetPipeline/catalogQualification.js';
import { findGameMode } from '../modes/catalog.js';
import { worldQualityProfile } from './worldQuality.js';
export const ASSET_REUSE_REV=1;
export const canonicalMode=mode=>{const m=findGameMode(mode);return m?.gameType||m?.id||null;};
const neutralKinds=new Set(['pickup','effect']);
export function reuseRole(mode,family,slot){
 const p=worldQualityProfile(mode,family);if(!p)return null;
 if(Object.hasOwn(p.roles,slot))return {key:slot,kind:'actor',states:p.roles[slot]};
 if(p.playable&&['loot_chest','loot_chest_open'].includes(slot))return {key:slot,kind:'pickup',states:[]};
 if(p.items.includes(slot))return {key:slot,kind:slot==='effect'?'effect':slot==='projectile'?'projectile':'pickup',states:[]};
 if(p.environment.includes(slot))return {key:slot,kind:slot==='background_far'?'scene':['floor','field','road','cover','rim','surround'].includes(slot)?'surface':'prop',states:[]};
 return null;
}
export function reuseStyleKey(d,neutral=false){
 if(!d||!d.style||!d.material)return null;
 const fields=['version','family','theme','style','palette','accent','lighting',...(neutral?[]:['material','view','composition','density'])];
 return JSON.stringify(fields.map(k=>d[k]??null));
}
export function assetNeed({mode,slot,direction,identity,geometryKey,neutral=false,requiredStates,semanticRole}={}){
 const role=reuseRole(mode,direction?.family,slot), m=findGameMode(mode);
 if(!role||!m||canonicalMode(direction?.mode)!==canonicalMode(mode)||direction.view!==m.view||typeof identity!=='string'||!identity.trim()||typeof geometryKey!=='string'||!geometryKey.trim())return null;
 if(neutral&&!neutralKinds.has(role.kind))return null;
 const styleKey=reuseStyleKey(direction,neutral), states=requiredStates??role.states;
 if(!styleKey||!Array.isArray(states)||states.some(s=>!role.states.includes(s))||(role.kind==='actor'&&!states.length))return null;
 return {revision:ASSET_REUSE_REV,role:semanticRole||role.key,kind:role.kind,identity:identity.normalize('NFC').trim(),geometryKey,styleKey,view:neutral?'neutral':m.view,requiredStates:[...new Set(states)]};
}
export function assetFitsNeed(n,a){
 return !!n&&!!a&&n.revision===ASSET_REUSE_REV&&a.revision===ASSET_REUSE_REV&&a.quality==='pass'&&['role','kind','identity','geometryKey','styleKey','view'].every(k=>n[k]===a[k])&&
 (n.view!=='neutral'||(neutralKinds.has(n.kind)&&a.neutralVerified===true))&&
 (n.kind!=='actor'||(a.motionVerified===true&&Array.isArray(a.states)&&n.requiredStates.every(s=>a.states.includes(s))));
}
// View-dependent pieces must share the same world anchor. A certified
// viewpoint-independent icon can instead be selected from any compatible pack.
export function selectCompatibleAssets(needs,records){
 const usable=(records||[]).filter(r=>r?.image&&r?.entryId&&r?.contract).sort(compareLibraryQuality);
 let out={};
 for(const bg of usable.filter(r=>r.anchor&&assetFitsNeed(needs.background_far,r.contract))){
  const candidate={background_far:bg};
  for(const [s,n] of Object.entries(needs)){if(s==='background_far'||n?.view==='neutral')continue;const r=usable.find(r=>r.anchor===bg.anchor&&assetFitsNeed(n,r.contract));if(r)candidate[s]=r;}
  if(Object.keys(candidate).length>Object.keys(out).length)out=candidate;
 }
 for(const [s,n] of Object.entries(needs)){if(n?.view==='neutral'){const r=usable.find(r=>assetFitsNeed(n,r.contract));if(r)out[s]=r;}}
 return out;
}
