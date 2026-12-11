import assert from 'node:assert/strict';
import {providerBackend} from '../server/artProviders.js';
import {geminiBudgetProfile,PRICED_TEXT_MODEL} from '../server/geminiBudgetPricing.js';
import {GEMINI_SLOT_MODEL} from '../src/game/assetPipeline/slotSpecs.js';

const original=globalThis.fetch,requests=[];
let total=42;
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
try{
  globalThis.fetch=async (input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url || input);
    assert.equal(url.origin,'https://generativelanguage.googleapis.com');
    const body=typeof init?.body==='string'?JSON.parse(init.body):await input.clone().json();
    requests.push({url,body});
    if(url.pathname.endsWith(':countTokens'))return Response.json({totalTokens:total});
    assert.ok(url.pathname.endsWith(':generateContent'));
    const draw=url.pathname.includes(GEMINI_SLOT_MODEL+':');
    return Response.json({candidates:[{content:{role:'model',parts:[draw?{inlineData:{mimeType:'image/png',data:png}}:{text:'{"usable":true}'}]},finishReason:'STOP'}],
      usageMetadata:{promptTokenCount:42,candidatesTokenCount:1000,thoughtsTokenCount:100},modelVersion:draw?GEMINI_SLOT_MODEL:PRICED_TEXT_MODEL});
  };
  const providers=providerBackend({GEMINI_API_KEY:'test-only'},{},{meteredLite:true});
  const subject='A single crystalline sentinel',spec={width:448,height:252,frames:{cols:4}};
  const cost=await providers.measuredCeiling('image',subject);
  const draw=await providers.image('gemini',subject,spec);
  assert.equal(draw.model,GEMINI_SLOT_MODEL);
  assert.deepEqual(requests[0].body.contents,requests[1].body.contents);
  assert.equal(requests[1].body.generationConfig.maxOutputTokens,1664);
  assert.equal(requests[1].body.generationConfig.thinkingConfig.thinkingBudget,0);
  assert.ok(draw.cost<cost && cost===geminiBudgetProfile(GEMINI_SLOT_MODEL,1664,16384,{thinkingDisabled:true}).ceiling);
  const schema={type:'OBJECT',properties:{usable:{type:'BOOLEAN'}}};
  const review=await providers.measuredCeiling('review','Inspect',png,schema);
  const checked=await providers.json('gemini','Inspect',png,schema);
  assert.equal(requests[3].body.generationConfig.maxOutputTokens,1024);
  assert.deepEqual(requests[2].body.contents,requests[3].body.contents);
  assert.equal(requests[3].body.generationConfig.thinkingConfig.thinkingBudget,0);
  assert.ok(checked.cost<review && review<cost);
  total=null;
  assert.equal(await providers.measuredCeiling('image',subject),geminiBudgetProfile(GEMINI_SLOT_MODEL,1664).ceiling);
  console.log('Metered Gemini SDK checks passed: same inputs for counting and generation, bounded output, full unknown-count reservation.');
}finally{globalThis.fetch=original;}
