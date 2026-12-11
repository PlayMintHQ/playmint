import {paintedSlots,paintedStarts} from './artFamilies.js';
import {loadImage} from '../assetPipeline/postprocess.js';

export async function readPaintedSlots(mode,family,ids,cancelToken) {
  const records=paintedSlots(mode,family), images={},slots={};
  await Promise.all(Object.entries(ids).map(async ([role,id])=>{
    const record=records[role];
    if(!record || record.id!==id)throw Error('Incompatible artwork for '+role);
    const response=await fetch('/comparisons/gemini-preview/library/'+record.hash+'.webp');
    if(!response.ok)throw Error('Missing artwork for '+role);
    const blob=await response.blob();
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
    if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==record.hash)throw Error('Artwork integrity check failed');
    if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
    const src=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
    });
    const image=await loadImage(src);
    if(image.width!==record.width || image.height!==record.height)throw Error('Invalid artwork dimensions');
    images[role]=image;
    slots[role]={...record,artFamily:family,source:'library',sourcePack:paintedStarts[mode].pack,
      perspective:mode==='shooter'?'top':'side',role:role==='background_far'&&mode==='shooter'?'ground':role,
      ...(record.frames?{facingVerified:true}:{})};
  }));
  return {images,slots};
}
