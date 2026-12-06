import {approvedRecords,eligibleExternalRecord} from './catalog.js';
import {assetNeed,assetFitsNeed} from '../visualQuality/assetReuseContract.js';
// First connector: neutral icons. All modes use the same contract; future
// engines must declare their geometry. Actors and anchored worlds stay gated.
export function matchExternalIcons({direction,finalPrompts,slots,adapter,records=approvedRecords}){
 const matched={};
 for(const slot of slots||[]){
  if(!adapter.neutralFor(direction.mode,slot))continue;
  const need=assetNeed({mode:direction.mode,slot,direction,identity:finalPrompts[slot],geometryKey:adapter.geometryFor(direction.mode,slot,direction.family),neutral:true});
  if(!need)continue;
  const r=records.find(r=>eligibleExternalRecord(r)&&assetFitsNeed(need,r.contract)&&r.contract.view==='neutral'&&['pickup','effect'].includes(r.contract.kind));
  if(r)matched[slot]=r;
 }
 return matched;
}
async function loadChecked(r){
 const res=await fetch(r.url,{credentials:'same-origin',redirect:'error'});
 if(!res.ok||!res.headers.get('content-type')?.startsWith('image/png'))throw Error('Missing library image');
 const b=await res.blob();if(b.size>8*1024*1024||!globalThis.crypto?.subtle)throw Error('Invalid library image');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
 if(digest!==r.sha256)throw Error('Library image hash mismatch');
 const url=URL.createObjectURL(b);
 try{const image=new Image();image.src=url;await image.decode();if(image.naturalWidth!==r.width||image.naturalHeight!==r.height)throw Error('Library geometry mismatch');return image;}finally{URL.revokeObjectURL(url);}
}
export async function resolveExternalIcons(options){
 const matched=matchExternalIcons(options),out={};
 await Promise.all(Object.entries(matched).map(async ([slot,r])=>{
  try{const image=await loadChecked(r);out[slot]={entryId:'library:'+r.id,anchor:null,image,contract:r.contract,meta:{provider:'library',source:'cache',library:{id:r.id,sha256:r.sha256},visualQuality:{status:'pass'},reuseContract:r.contract,promptUsed:options.finalPrompts[slot]}};}catch{/* no unsafe reuse */}
 }));
 return out;
}