// Workers AI REST adapter. All credentials stay on the server.
// Pricing basis: developers.cloudflare.com/workers-ai/platform/pricing/
// FLUX.2 klein: 59 microUSD per input tile, 287 per output tile.
// Gemma 4: 0.10 / 0.30 microUSD per input / output token.
// Ledger amounts represent conservative equivalent list-price usage, not invoices.
import { Buffer } from 'node:buffer';
export const CF_IMAGE_MODEL='@cf/black-forest-labs/flux-2-klein-4b';
export const CF_TEXT_MODEL='@cf/google/gemma-4-26b-a4b-it';
const fail=(kind,status)=>Object.assign(Error('Cloudflare '+kind),{kind,status});
const int=n=>Number.isSafeInteger(n)&&n>=0?n:null;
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
function imageMime(data){
 if(typeof data!=='string'||data.length<48||data.length>5600000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw fail('no-image',502);
 const b=Buffer.from(data.slice(0,40),'base64');
 if(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.toString('ascii',12,16)==='IHDR'&&b.readUInt32BE(16)>0&&b.readUInt32BE(20)>0)return 'image/png';
 if(b.subarray(0,3).toString('hex')==='ffd8ff')return 'image/jpeg';
 if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp';
 throw fail('no-image',502);
}
// Serialize once and send an explicit Content-Type boundary matching the bytes.
// This also avoids relying on the hosting runtime's implicit FormData encoding.
export async function cloudflareWireRequest(request){
 if(request.action==='json')return {body:request.body,contentType:'application/json'};
 const serialized=new Response(request.body);
 const contentType=serialized.headers.get('content-type');
 if(!contentType?.includes('boundary='))throw fail('invalid-request',400);
 let body=Buffer.from(await serialized.arrayBuffer());
 if(body.subarray(-2).toString()!=='\r\n')body=Buffer.concat([body,Buffer.from('\r\n')]);
 return {body,contentType};
}
// Record numeric provider codes and fixed diagnostic categories only. No raw
// error body, prompt, references, credentials, or account ID are logged.
export async function cloudflareFailureDetails(res){
 let data=null;
 try{const raw=await res.text();if(raw.length<=32000)data=JSON.parse(raw);}catch{}
 const errors=Array.isArray(data?.errors)?data.errors.slice(0,8):[];
 const codes=errors.map(e=>Number(e?.code)).filter(n=>Number.isSafeInteger(n)&&n>=0&&n<=999999);
 const message=errors.map(e=>typeof e?.message==='string'?e.message:'').join(' ').slice(0,4000);
 const rules=[['multipart',/multipart|boundary|form.data/i],['dimensions',/\bwidth\b|\bheight\b|dimension|resolution/i],['reference',/input_image|reference image|image size|image format|decode image/i],['prompt-length',/prompt.{0,50}(?:long|length|token|limit)|token.{0,50}(?:maximum|limit|exceed)/i],['model',/model.{0,50}(?:unavailable|not found|unsupported)/i],['permission',/permission|unauthoriz|authentication/i],['billing',/credit|billing|payment/i],['quota',/quota|rate limit|neurons/i],['safety',/safety|moderation|policy violation|(?:prompt|output|image|content) (?:has been|was|is) flagged|copyright or\s*public personas/i]];
 return {codes,categories:rules.filter(([,re])=>re.test(message)).map(([key])=>key)};
}
export async function executeCloudflareRequest(request,{env=process.env,fetcher=globalThis.fetch}={}){
 const account=env.CLOUDFLARE_ACCOUNT_ID,token=env.CLOUDFLARE_API_TOKEN;
 if(!/^[a-f0-9]{32}$/.test(account||'')||!String(token||'').trim())throw fail('no-key',503);
 const wire=await cloudflareWireRequest(request);
 const headers={Authorization:'Bearer '+token,'Content-Type':wire.contentType,Accept:'application/json'};
 let res;
 try{res=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+'/ai'+request.path,{method:'POST',headers,body:wire.body,redirect:'error',signal:AbortSignal.timeout(55000)});}
 catch(e){throw fail(e?.name==='TimeoutError'?'timeout':'network',e?.name==='TimeoutError'?504:502);}
 if(!res.ok){
  const details=await cloudflareFailureDetails(res);
  console.warn('[Cloudflare request rejected]',{status:res.status,model:request.model,...request.diagnostic,...details});
  const kind=(details.codes.includes(3030)||details.categories.includes('safety'))?'safety':details.categories.includes('billing')?'billing':res.status===402?'billing':res.status===429?'quota':res.status===401||res.status===403?'auth':res.status===400||res.status===422?'invalid-request':res.status===404?'model-unavailable':'network';
  throw fail(kind,res.status);
 }
 let payload;
 try{payload=await res.json();}catch{throw fail('bad-output',502);}
 if(payload?.success===false)throw fail('bad-output',502);
 const result=payload?.result??payload;
 if(request.action==='image'){
  const data=result?.image,mimeType=imageMime(data);
  return {candidates:[{content:{parts:[{inlineData:{data,mimeType}}]}}],usageMetadata:{generations:1,cloudflareEstimatedMicrousd:request.estimate}};
 }
 const choice=result?.choices?.[0],value=choice?.message?.content??result?.response;
 if(choice?.finish_reason==='length')throw fail('bad-output',502);
 let parsed;
 try{parsed=typeof value==='string'?JSON.parse(value):value;if(parsed==null||typeof parsed!=='object')throw Error('not structured');}catch{throw fail('bad-output',502);}
 const usage=result?.usage??payload?.usage;
 const input=int(usage?.prompt_tokens),output=int(usage?.completion_tokens);
 const estimate=input!==null&&output!==null?Math.ceil(input*.10+output*.30):null;
 return {text:JSON.stringify(parsed),usageMetadata:{promptTokenCount:input,candidatesTokenCount:output,cloudflareEstimatedMicrousd:estimate}};
}
export function cloudflareSettlement(result){
 const u=result?.usageMetadata,estimate=int(u?.cloudflareEstimatedMicrousd);
 return {p_outcome:'succeeded',p_estimate:estimate,p_failure_kind:null,p_usage:{...(int(u?.generations)!==null?{cloudflare_generations:u.generations}:{}),...(int(u?.promptTokenCount)!==null?{cloudflare_input:u.promptTokenCount}:{}),...(int(u?.candidatesTokenCount)!==null?{cloudflare_output:u.candidatesTokenCount}:{})}};
}
