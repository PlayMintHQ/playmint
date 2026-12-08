// Google standard Gemini Developer API pricing, USD per million tokens.
// Verified 2026-12-05: https://ai.google.dev/gemini-api/docs/pricing
export const PRICED_TEXT_MODEL='gemini-3.1-flash-lite';
export const GEMINI_PRICE = new Map([
  [PRICED_TEXT_MODEL, { input: 0.25, output: 1.50, thoughts: 1.50, inputLimit: 1048576, outputLimit: 8192 }],
  ['gemini-3.1-flash-lite-image', { input: 0.25, output: 30, thoughts: 1.50, inputLimit: 131072, outputLimit: 4096 }],
  ['gemini-3.1-flash-image', { input: 0.50, output: 60, thoughts: 3, inputLimit: 131072, outputLimit: 4096 }],
  ['gemini-3-pro-image', { input: 2, output: 120, thoughts: 12, inputLimit: 131072, outputLimit: 4096 }],
  ['gemini-2.5-flash-image', { input: 0.30, output: 30, thoughts: 2.50, inputLimit: 131072, outputLimit: 4096 }],
]);


const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
export function estimateGeminiUsageMicrousd(model,usage,isImage){
 // Historical gateway function also handles the explicitly identified
 // Cloudflare staging models. This is equivalent list-price usage, not a bill.
 if(model==='@cf/black-forest-labs/flux-2-klein-4b'||model==='@cf/google/gemma-4-26b-a4b-it'){
  const n=count(usage?.cloudflareEstimatedMicrousd);return n!==null&&n<=1e12?n:null;
 }
 const rate=GEMINI_PRICE.get(model),input=count(usage?.promptTokenCount),output=count(usage?.candidatesTokenCount),thinking=count(usage?.thoughtsTokenCount);
 if(!rate||input===null||output===null||(isImage&&output===0))return null;
 const details=Array.isArray(usage.candidatesTokensDetails)?usage.candidatesTokensDetails:[];
 const text=isImage?Math.min(output,details.filter(d=>d.modality==='TEXT').reduce((n,d)=>n+(count(d.tokenCount)??0),0)):0;
 const cost=Math.ceil(input*rate.input+(output-text)*rate.output+(text+(thinking??0))*rate.thoughts);
 return Number.isSafeInteger(cost)&&cost<=1e12?cost:null;
}
// Compatibility helper for legacy reports/tests; missing/unknown model is not a measured cost.
export function estimateGeminiUsd(isImage,model,input,output,thinking){const n=estimateGeminiUsageMicrousd(model,{promptTokenCount:input,candidatesTokenCount:output,thoughtsTokenCount:thinking},isImage);return n===null?null:n/1e6;}
