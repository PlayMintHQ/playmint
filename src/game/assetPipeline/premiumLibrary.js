import { assetNeed,assetFitsNeed } from '../visualQuality/assetReuseContract.js';
import { reviewedLicense,qualifiedCatalogMeta,compareLibraryQuality } from './catalogQualification.js';
import {scoreLibraryRecord} from './librarySearch.js';
const root='/assets/catalog-premium/';
const normalize=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const includesTerm=(text,term)=>(' '+normalize(text).replace(/[^a-z0-9]+/g,' ')+' ').includes(' '+normalize(term).replace(/[^a-z0-9]+/g,' ').trim()+' ');
export const premiumLibraryFamily=family=>['illustrated','cinematic'].includes(family);
const validSource=a=>a?.sourceReview==='pass'&&reviewedLicense(a.license)&&typeof a.id==='string'&&Number.isInteger(a.width)&&Number.isInteger(a.height)&&a.width>0&&a.height>0&&/^\/assets\/catalog-premium\/[a-zA-Z0-9_./-]+\.png$/.test(a.url||'')&&!a.url.includes('..')&&/^[a-f0-9]{64}$/.test(a.sha256||'');
export function selectLibraryReference(records,{direction,slot,prompt='',subject=''}){
 if(!premiumLibraryFamily(direction?.family))return null;
 const theme=direction.world?.startsWith('desert')?'desert':direction.theme;
 return (records||[]).filter(a=>validSource(a)&&a.referenceOnly===true&&a.slot===slot&&(a.themes?.includes(theme)||(theme==='default'&&a.keywords?.some(k=>includesTerm(prompt,k))))&&(!a.subjectTerms?.length||a.subjectTerms.some(k=>includesTerm(subject,k)))).sort((a,b)=>scoreLibraryRecord(b,subject)-scoreLibraryRecord(a,subject)||scoreLibraryRecord(b,prompt)-scoreLibraryRecord(a,prompt)||compareLibraryQuality(a,b))[0]||null;
}
export function directCatalogCandidates(records,need,family){
 if(!['retro','illustrated','cinematic'].includes(family)||!need)return [];
 return (records||[]).filter(a=>validSource(a)&&a.referenceOnly===false&&a.family===family&&a.artReview==='pass'&&a.technicalQA==='pass'&&Number.isFinite(a.qualityRank)&&a.qualityRank>=0&&a.qualityRank<=5&&assetFitsNeed(need,a.contract)&&a.contract.width===a.width&&a.contract.height===a.height&&(need.view==='neutral'||!!a.anchor)).sort(compareLibraryQuality);
}
export async function readPremiumLibrary(fetcher=fetch){
 try{const response=await fetcher(root+'index.json');if(!response.ok)return [];const data=await response.json();return data.version===1&&Array.isArray(data.records)?data.records:[];}catch{return [];}
}
export async function loadVerifiedSource(record,fetcher=fetch){
 if(!validSource(record)||!globalThis.crypto?.subtle)throw Error('Unverified library source');
 const res=await fetcher(record.url);if(!res.ok)throw Error('Library source unavailable');
 const bytes=new Uint8Array(await res.arrayBuffer());
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==record.sha256)throw Error('Library source hash mismatch');
 const chunks=[];for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
 return 'data:image/png;base64,'+btoa(chunks.join(''));
}
export async function loadDirectLibraryRecords(records,direction,finalPrompts,{slots,adapter,loadImage,cancelToken}){
 if(!['retro','illustrated','cinematic'].includes(direction?.family))return [];
 const output=[];
 for(const raw of slots){
  if(cancelToken?.cancelled)break;
  const slot=raw==='player_sheet'?'player':raw;
  const need=assetNeed({mode:direction.mode,slot,direction,identity:finalPrompts[raw],geometryKey:adapter.geometryFor(direction.mode,slot,direction.family),requiredStates:adapter.requiredStatesFor?.(direction.mode,slot),neutral:!!adapter.neutralFor?.(direction.mode,slot)});
  for(const a of directCatalogCandidates(records,need,direction.family)){
   if(cancelToken?.cancelled)break;
   try{
    const image=await loadImage(await loadVerifiedSource(a));
    if((image.naturalWidth||image.width)!==a.width||(image.naturalHeight||image.height)!==a.height)continue;
    const q={assetId:a.id,license:a.license,referenceOnly:false,sourceReview:a.sourceReview,artReview:a.artReview,technicalQA:a.technicalQA,qualityRank:a.qualityRank};
    const meta={...a.meta,provider:'catalog',source:'catalog',catalogQualification:q,promptUsed:finalPrompts[raw],visualQuality:{...a.meta?.visualQuality,status:'pass'},reuseContract:a.contract};
    if(qualifiedCatalogMeta(meta))output.push({entryId:a.id,anchor:a.anchor,image,meta,contract:a.contract});
   }catch{/* Failed source is a miss. */}
  }
 }
 return output;
}
export async function loadLibraryReferences(records,direction,slots,{prompt,subjects,cancelToken}){
 const result={};
 for(const slot of slots){
  if(cancelToken?.cancelled)break;
  const a=selectLibraryReference(records,{direction,slot,prompt,subject:subjects?.[slot]});
  if(!a)continue;
  try{result[slot]={id:a.id,source:a.source,path:a.path,width:a.width,height:a.height,dataUrl:await loadVerifiedSource(a)};}catch{/* Use normal Gemini fallback if source unavailable. */}
 }
 return result;
}
