// Request preparation from Hybrid Creator (7d034b7). No transport in this preview.
// Workers AI REST adapter. All credentials stay on the server.
// Pricing basis: developers.cloudflare.com/workers-ai/platform/pricing/
// FLUX.2 klein: 59 microUSD per input tile, 287 per output tile.
// Gemma 4: 0.10 / 0.30 microUSD per input / output token.
// Ledger amounts represent conservative equivalent list-price usage, not invoices.
import { Buffer } from 'node:buffer';
export const CF_IMAGE_MODEL='@cf/black-forest-labs/flux-2-klein-4b';
export const CF_TEXT_MODEL='@cf/google/gemma-4-26b-a4b-it';
const fail=(kind,status)=>Object.assign(Error('Cloudflare '+kind),{kind,status});
const tile=(w,h)=>Math.ceil(w/512)*Math.ceil(h/512);
export function cloudflareDimensions(aspect='1:1',size='1K'){
 const match=String(aspect||'1:1').match(/^(\d{1,2}):(\d{1,2})$/);
 if(!match||+match[1]<1||+match[2]<1)throw fail('invalid-request',400);
 const ratio=+match[1]/+match[2],edge=({'0.5K':512,'1K':1024,'2K':1536,'4K':1536})[size||'1K'];
 if(!edge||ratio<.125||ratio>8)throw fail('invalid-request',400);
 const align=x=>Math.max(256,Math.round(x/64)*64);
 return {width:align(edge*Math.min(1,ratio)),height:align(edge*Math.min(1,1/ratio))};
}
function pngInput(src,max){
 const m=typeof src==='string'&&src.match(/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!m||m[1].length>3800000)throw fail('invalid-request',400);
 const bytes=Buffer.from(m[1],'base64');
 if(bytes.length<24||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.toString('ascii',12,16)!=='IHDR')throw fail('invalid-request',400);
 const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
 if(!w||!h||w>max||h>max)throw fail('invalid-request',400);
 return {bytes,w,h};
}
export function prepareCloudflareRequest({action,prompt,aspectRatio,imageSize,referenceImageDataUrls,responseSchema,imageDataUrl}){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>16000)throw fail('invalid-request',400);
 if(action==='image'){
  const {width,height}=cloudflareDimensions(aspectRatio,imageSize);
  const refs=referenceImageDataUrls??[];
  if(!Array.isArray(refs)||refs.length>4)throw fail('invalid-request',400);
  const form=new FormData();form.append('prompt',prompt);form.append('width',String(width));form.append('height',String(height));
  let tiles=0,bytes=0;
  refs.forEach((src,i)=>{const r=pngInput(src,511);tiles+=tile(r.w,r.h);bytes+=r.bytes.length;form.append('input_image_'+i,new Blob([r.bytes],{type:'image/png'}),'reference-'+i+'.png');});
  if(bytes>2600000)throw fail('invalid-request',400);
  const estimate=287*tile(width,height)+59*tiles;
  return {action,model:CF_IMAGE_MODEL,path:'/run/'+CF_IMAGE_MODEL,body:form,estimate,ceiling:Math.ceil(estimate*1.25),diagnostic:{width,height,references:refs.length,promptChars:prompt.length,referenceBytes:bytes}};
 }
 if(action!=='json')throw fail('invalid-request',400);
 const schema=responseSchema?JSON.stringify(responseSchema):'';
 if(schema.length>16000)throw fail('invalid-request',400);
 const instruction='Return exactly one valid JSON value, without Markdown or explanation.'+(schema?' Follow this schema (type names may be uppercase): '+schema:'');
 let content=prompt;
 if(imageDataUrl){pngInput(imageDataUrl,1024);content=[{type:'text',text:prompt},{type:'image_url',image_url:{url:imageDataUrl}}];}
 const maxTokens=4096;
 const body=JSON.stringify({model:CF_TEXT_MODEL,messages:[{role:'system',content:instruction},{role:'user',content}],max_completion_tokens:maxTokens,temperature:.1,stream:false,chat_template_kwargs:{enable_thinking:false},response_format:{type:'json_object'}});
 // Full model context is the hard upper bound; unknown usage retains the
 // reservation. The provider's free tier is an additional external limit.
 const ceiling=Math.ceil((256000*.10+maxTokens*.30)*1.10);
 return {action,model:CF_TEXT_MODEL,path:'/v1/chat/completions',body,ceiling};
}
