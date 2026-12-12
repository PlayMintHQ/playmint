import {GEMINI_SLOT_MODEL} from '../src/game/assetPipeline/slotSpecs.js';
import {GoogleGenAI} from '@google/genai';
import sharp from 'sharp';
import {Buffer} from 'node:buffer';
import {prepareCloudflareRequest,executeCloudflareRequest,CF_IMAGE_MODEL,CF_TEXT_MODEL} from './cloudflareAi.js';
import {geminiBudgetProfile,geminiBudgetSettlement,PRICED_TEXT_MODEL} from './geminiBudgetPricing.js';
import {buildRunSkeletons,RUN_SHEET_META} from '../src/game/assetPipeline/runCycle.js';
import {optimizeArt} from './artQuality.js';

const imageModel='gemini-3.1-flash-image';
const unavailable=()=>Object.assign(Error('No authorized provider meets the artwork, rights and price requirements.'),{status:403});
const noOutput=()=>Object.assign(Error('The provider returned unusable artwork.'),{status:422});
const textCeiling=prepareCloudflareRequest({action:'json',prompt:'quote'}).ceiling;
const supported=['flux','gemma','gemini','pixellab'];
export function providerSettings(env) {
  let policy={};
  try{policy=JSON.parse(env.PM_ART_PROVIDERS || '{}') || {};}catch{/* disabled */}
  const cf=/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID||'') && !!env.CLOUDFLARE_API_TOKEN;
  const keys={flux:cf,gemma:cf,gemini:!!env.GEMINI_API_KEY,pixellab:!!env.PIXELLAB_API_KEY};
  return Object.fromEntries(supported.filter(name=>keys[name] && policy[name]?.enabled===true &&
    !/^(1|true)$/i.test(env['PLAYMINT_'+({flux:'CLOUDFLARE',gemma:'CLOUDFLARE',gemini:'GEMINI',pixellab:'PIXELLAB'})[name]+'_DISABLED']||'')).map(name=>[name,policy[name]]));
}
// New beta requests may spend only with Gemini. Historical reuse keeps its own terms.
export function betaCallSettings(settings) {
  return settings.gemini ? {gemini: settings.gemini} : {};
}
function rights(cfg){return typeof cfg?.reuseTerms==='string' && cfg.reuseTerms.trim().length>=4 && cfg.reuseTerms.length<=160;}
export function providerRoutes(settings,job,spec) {
  const vision=['gemini','gemma'].filter(name=>settings[name]);
  if(!vision.length)throw unavailable();
  if(!job)return ['gemma','gemini'].filter(name=>settings[name]).map(name=>({steps:[name],kind:'plan'}));
  const generators=['flux','gemini'].filter(name=>rights(settings[name]));
  const precise=!!spec.frames || /(?:intricate|ornate|filigree|complex pattern|calligraph|dentelle|filigrane)/iu.test(job.style+' '+job.subject);
  if(precise)generators.reverse();
  const routes=[];
  const pixel=settings.pixellab,cap=pixel?.maxAnimationMicrousd;
  if(spec.frames && job.mode==='runner' && job.slot==='player' && job.body==='biped' && rights(pixel) &&
    Number.isSafeInteger(cap) && cap>0 && cap<=5_000_000){
    for(const seed of ['flux','gemini'].filter(p=>generators.includes(p)))
      for(const qa of vision)routes.push({kind:'skeleton',steps:[seed,'pixellab',qa]});
  }
  for(const image of generators)for(const qa of vision)routes.push({kind:'image',steps:[image,qa]});
  if(!routes.length)throw unavailable();
  return routes;
}
function aspectRatio(spec){
  if(spec.frames?.cols===6)return '5:4';
  if(spec.width===spec.height)return '1:1';
  return spec.width>spec.height?'16:9':'3:4';
}
function geminiImageProfile(spec,model=imageModel){
  const small=spec?.slot && !spec.frames && Math.max(spec.width,spec.height)<=256;
  // Use a bounded output for each model and size. Send and
  // reserve the same bound, retaining the full input/thinking allowances.
  return {...geminiBudgetProfile(model,model===GEMINI_SLOT_MODEL?1664:2048),imageSize:small && model===imageModel?'512':'1K'};
}
export function providerBackend(env,settings,{meteredLite=false,meteredText=false}={}) {
  const drawingModel=meteredLite?GEMINI_SLOT_MODEL:imageModel;
  const contents=(prompt,image,references=[])=>[{parts:[{text:prompt},...(image?[{inlineData:{mimeType:'image/png',data:image}}]:[]),
    ...references.flatMap(ref=>[{text:'Creative reference role: '+ref.role},{inlineData:{mimeType:ref.mimeType,data:ref.data}}])]}];
  const cf=async request=>{
    const response=await executeCloudflareRequest(request,{env});
    return {response,cost:response.usageMetadata?.cloudflareEstimatedMicrousd};
  };
  const ai=()=>new GoogleGenAI({apiKey:env.GEMINI_API_KEY,httpOptions:{timeout:60000,retryOptions:{attempts:1}}});
  const gemini=async (model,parts,config,image)=>{
    let response;
    try{
      response=await ai().models.generateContent({model,contents:[{parts}],config});
    }catch(error){
      if(image && error.status===400 && /Unsupported image_size ['"][^'"]+['"]\. Supported values are:/i.test(error.message)){
        throw Object.assign(Error('Gemini rejected the image size before generation.'),{status:422,unbilledRefusal:true});
      }
      if(error.status===402 && /prepayment credits are depleted/i.test(error.message)){
        throw Object.assign(Error('New artwork is temporarily unavailable because the preview’s Gemini credits are depleted. Your description is kept.'),{status:402,unbilledRefusal:true});
      }
      throw error;
    }
    return {response,cost:geminiBudgetSettlement(response,model,image).p_estimate};
  };
  return {
    ceiling(provider,operation,spec){
      if(provider==='pixellab')return settings.pixellab.maxAnimationMicrousd;
      if(provider==='gemma')return textCeiling;
      if(provider==='gemini')return operation==='image'?geminiImageProfile(spec,drawingModel).ceiling:
        operation==='gameplay'?geminiBudgetProfile(PRICED_TEXT_MODEL,4096,32768,{thinkingDisabled:true}).ceiling:geminiBudgetProfile(PRICED_TEXT_MODEL).ceiling;
      return prepareCloudflareRequest({action:'image',prompt:'quote',aspectRatio:aspectRatio(spec),imageSize:'1K'}).ceiling;
    },
    ...((meteredLite || meteredText)?{
      async measuredCeiling(operation,prompt,image,schema){
        const drawing=operation==='image',model=drawing?drawingModel:PRICED_TEXT_MODEL;
        // The normal image model keeps its original, conservative reservation.
        // Only text/vision requests use the token-count preflight in the live beta.
        if(drawing && !meteredLite)return geminiImageProfile(undefined,drawingModel).ceiling;
        const output=drawing?geminiImageProfile(undefined,drawingModel).maxOutputTokens:meteredLite?1024:4096;
        // Count the exact text and image using the Developer API's token-count
        // method. Price schema overhead and a safety margin for the disabled
        // thinking setting. An unavailable count retains the full reservation.
        const count=await ai().models.countTokens({model,contents:contents(prompt,image)}).catch(()=>null);
        const n=count?.totalTokens;
        if(!Number.isSafeInteger(n) || n<1)return geminiBudgetProfile(model,meteredLite?output:undefined).ceiling;
        const overhead=Buffer.byteLength(JSON.stringify(schema || {}))+4096;
        const bound=Math.max(16384,2*n+overhead);
        // The normal beta retains the full 65,536-thinking-token allowance,
        // the actual 4,096 output-token cap and a doubled measured input + schema overhead.
        // CountTokens is not a guaranteed bound: keep the safety multiplier and
        // fall back to the full original quote if measurement is unavailable.
        return geminiBudgetProfile(model,output,bound,{thinkingDisabled:meteredLite}).ceiling;
      }
    }:{}),
    async referenceAnalysis(prompt,referenceParts,responseJsonSchema){
      const {response,cost}=await gemini(PRICED_TEXT_MODEL,[{text:prompt},...referenceParts],
        {responseMimeType:'application/json',responseJsonSchema,maxOutputTokens:4096,thinkingConfig:{thinkingBudget:0}},false);
      return {value:JSON.parse(response.text),cost,model:PRICED_TEXT_MODEL};
    },
    async json(provider,prompt,image,responseJsonSchema,references=[]){
      if(references.length && provider!=='gemini')throw unavailable();
      const [{parts}]=contents(prompt,image,references);
      const {response,cost}=provider==='gemma'
        ?await cf(prepareCloudflareRequest({action:'json',prompt,...(image?{imageDataUrl:'data:image/png;base64,'+image}:{})}))
        :await gemini(PRICED_TEXT_MODEL,parts,{responseMimeType:'application/json',...(responseJsonSchema?{responseJsonSchema}:{}),maxOutputTokens:meteredLite?1024:4096,thinkingConfig:{thinkingBudget:0}},false);
      return {value:JSON.parse(response.text),cost,model:provider==='gemma'?CF_TEXT_MODEL:PRICED_TEXT_MODEL};
    },
    async image(provider,prompt,spec,references=[]){
      if(references.length && provider!=='gemini')throw unavailable();
      const aspect=aspectRatio(spec);
      const profile=geminiImageProfile(spec,drawingModel);
      const {response,cost}=provider==='flux'?await cf(prepareCloudflareRequest({action:'image',prompt,aspectRatio:aspect,imageSize:'1K'})):
        await gemini(drawingModel,contents(prompt,undefined,references)[0].parts,{...(meteredLite?{thinkingConfig:{thinkingBudget:0}}:{}),responseModalities:['IMAGE'],maxOutputTokens:profile.maxOutputTokens,imageConfig:{aspectRatio:aspect,imageSize:profile.imageSize}},true);
      const data=response.candidates?.[0]?.content?.parts?.find(p=>p.inlineData)?.inlineData?.data;
      if(!data){
        const reason=String(response.candidates?.[0]?.finishReason || '');
        const blocked=!!response.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII|IMAGE_SAFETY|IMAGE_PROHIBITED/i.test(reason);
        const error=noOutput();
        // This is a completed provider response, not an ambiguous network error.
        if(provider==='gemini')Object.assign(error,{completedProviderResponse:{cost,model:drawingModel},providerNoImage:!blocked});
        throw error;
      }
      return {value:data,cost,model:provider==='flux'?CF_IMAGE_MODEL:drawingModel};
    },
    async animate(first,subject){
      const call=async (path,body)=>{
        const res=await fetch('https://api.pixellab.ai/v2/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+env.PIXELLAB_API_KEY,'Content-Type':'application/json'},
          body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(15000)});
        if(!res.ok)throw noOutput();return res.json();
      };
      const ref=await optimizeArt(first,{width:128,height:128,cutout:true});
      const frame={type:'base64',format:'png',base64:ref.data};
      const {keypoints}=await call('estimate-skeleton',{image:frame});
      const poses=buildRunSkeletons(keypoints);
      const {background_job_id:id}=await call('animate-with-skeleton-v3',{description:subject.slice(0,280),action:'run',direction:'east',view:'side',
        first_frame:frame,first_frame_keypoints:keypoints,keypoints:poses,no_background:true,seed:0});
      if(!/^[a-f0-9-]{20,64}$/i.test(id))throw noOutput();
      for(let i=0;i<30;i++){
        await new Promise(resolve=>setTimeout(resolve,2000));
        const result=await call('background-jobs/'+id);
        if(result.status==='failed')throw noOutput();
        if(result.status!=='completed')continue;
        const cells=result.last_response?.images;
        if(!Array.isArray(cells)||cells.length!==poses.length)throw noOutput();
        const layers=await Promise.all(cells.map(async (im,i)=>{
          const cell=await optimizeArt(typeof im==='string'?im:im.base64,{width:96,height:96,cutout:true});
          return {input:Buffer.from(cell.data,'base64'),left:96*i,top:0};
        }));
        const frames={...RUN_SHEET_META,frameWidth:96,frameHeight:96,clips:{run:[0,1,2,3,4,5,6,7],walk:[0,1,2,3,4,5,6,7],idle:[8],jump:[9]}};
        const width=frames.cols*96,height=96;
        const sheet=await sharp({create:{width,height,channels:4,background:'#00000000'}}).composite(layers).png().toBuffer();
        // PixelLab returns generation units. Keep the approved ceiling until billing reconciliation.
        return {value:sheet,cost:null,model:'animate-with-skeleton-v3',spec:{width,height,frames,cutout:true}};
      }
      throw Object.assign(Error('Animation timed out.'),{status:504});
    }
  };
}


