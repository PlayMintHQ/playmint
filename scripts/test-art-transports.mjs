import assert from 'node:assert/strict';
import {testImage} from './art-provider-double.mjs';
import {providerBackend} from '../server/artProviders.js';
import {optimizeArt} from '../server/artQuality.js';

const png=await testImage({width:128,height:128,cutout:true});
const joints={'NOSE':[.5,.18],'NECK':[.5,.32],'LEFT EYE':[.49,.16],'RIGHT EYE':[.51,.16],
  'LEFT EAR':[.46,.17],'RIGHT EAR':[.54,.17],'LEFT SHOULDER':[.46,.34],'RIGHT SHOULDER':[.54,.34],
  'LEFT ELBOW':[.39,.46],'RIGHT ELBOW':[.61,.46],'LEFT ARM':[.37,.56],'RIGHT ARM':[.63,.56],
  'LEFT HIP':[.46,.58],'RIGHT HIP':[.54,.58],'LEFT KNEE':[.45,.75],'RIGHT KNEE':[.55,.75],'LEFT LEG':[.44,.9],'RIGHT LEG':[.56,.9]};
const keypoints=Object.entries(joints).map(([label,[x,y]],i)=>({label,x,y,z_index:i}));
const responses=[];
const original=globalThis.fetch;
try{
  globalThis.fetch=async (input,opts)=>{
    const url=new URL(typeof input==='string'?input:input.url || input);
    responses.push(url.hostname+url.pathname);
    if(url.hostname==='generativelanguage.googleapis.com'){
      const image=url.pathname.includes('flash-image:');
      return Response.json({candidates:[{content:{role:'model',parts:[image?{inlineData:{mimeType:'image/png',data:png}}:{text:'{"usable":true}'}]},finishReason:'STOP'}],
        usageMetadata:{promptTokenCount:112,candidatesTokenCount:27}});
    }
    assert.equal(url.hostname,'api.pixellab.ai');
    if(url.pathname.endsWith('/estimate-skeleton'))return Response.json({keypoints});
    if(url.pathname.endsWith('/animate-with-skeleton-v3')){
      const body=JSON.parse(opts.body);assert.equal(body.keypoints.length,10);
      return Response.json({background_job_id:'01234567-abcd-4567-8abc-0123456789ab'});
    }
    assert.ok(url.pathname.includes('/background-jobs/'));
    return Response.json({status:'completed',last_response:{images:Array(10).fill(png)}});
  };
  const providers=providerBackend({GEMINI_API_KEY:'test-only',PIXELLAB_API_KEY:'test-only'},{});
  assert.equal((await providers.json('gemini','Inspect texture.',png)).value.usable,true);
  assert.equal((await providers.image('gemini','Render texture.',{width:128,height:128})).value,png);
  const clip=await providers.animate(png,'side-view test biped');
  assert.equal(clip.spec.frames.runFrameCount,8);
  await assert.rejects(optimizeArt(clip.value,clip.spec),/repeated/);
  assert.equal(responses.length,5);
  globalThis.fetch=async()=>Response.json({error:{code:402,message:'Your prepayment credits are depleted.'}},{status:402});
  await assert.rejects(providers.json('gemini','Plan one scene'),error=>error.status===402 && error.unbilledRefusal===true);
  globalThis.fetch=async()=>Response.json({error:{code:400,message:"Unsupported image_size '0.5K'. Supported values are: 1K, 2K, 4K, 512."}},{status:400});
  await assert.rejects(providers.image('gemini','Render texture.',{slot:'collectible',width:128,height:128}),error=>error.unbilledRefusal===true);
  globalThis.fetch=async()=>Response.json({error:{code:500,message:'Internal server error.'}},{status:500});
  await assert.rejects(providers.json('gemini','Plan one scene'),error=>!error.unbilledRefusal);
  console.log('PASS simulated HTTP: Gemini SDK image/vision, PixelLab skeleton, animation submission, polling and rejection of ten identical frames.');
}finally{globalThis.fetch=original;}
