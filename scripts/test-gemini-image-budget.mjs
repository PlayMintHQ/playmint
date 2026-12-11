// Capture the real Gemini SDK HTTP request. This test never contacts a provider.
import assert from 'node:assert/strict';
import {providerBackend} from '../server/artProviders.js';
import {GEMINI_PRICE} from '../src/game/assetPipeline/usagePricing.js';

const model='gemini-3.1-flash-image';
const rate=GEMINI_PRICE.get(model);
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const originalFetch=globalThis.fetch;
const requests=[];
try{
  globalThis.fetch=async (input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url || input);
    assert.equal(url.origin,'https://generativelanguage.googleapis.com','Unexpected network destination');
    assert.ok(url.pathname.endsWith('/models/'+model+':generateContent'),'Unexpected model or operation');
    const body=typeof init?.body==='string'?JSON.parse(init.body):await input.clone().json();
    const config=body.generationConfig;
    assert.ok(Number.isSafeInteger(config?.maxOutputTokens) && config.maxOutputTokens>0,
      'Image requests must set an explicit output-token bound');
    assert.ok(config.maxOutputTokens<=rate.outputLimit,
      'The API output-token bound must fit the priced reservation');
    assert.deepEqual(config.responseModalities,['IMAGE']);
    assert.equal(config.imageConfig.imageSize,requests.length===2?'0.5K':'1K');
    requests.push(body);
    return Response.json({
      modelVersion:model,
      candidates:[{content:{role:'model',parts:[{inlineData:{mimeType:'image/png',data:png}}]},finishReason:'STOP'}],
      // Exercise settlement at the configured output boundary, not just a tiny mock response.
      usageMetadata:{promptTokenCount:112,candidatesTokenCount:config.maxOutputTokens,thoughtsTokenCount:0}
    });
  };
  const providers=providerBackend({GEMINI_API_KEY:'test-only'}, {});
  for(const spec of [{width:768,height:432},{width:576,height:480,frames:{cols:6}},{slot:'collectible',width:128,height:128}]){
    const result=await providers.image('gemini','Render one bounded test texture.',spec);
    assert.equal(result.value,png);
    assert.equal(result.model,model);
    assert.ok(Number.isSafeInteger(result.cost) && result.cost>0);
    assert.ok(result.cost<=providers.ceiling('gemini','image',spec),'Usage at the sent cap exceeds its reservation');
  }
  assert.equal(requests.length,3,'Unexpected retry or extra request');
  assert.equal(requests[2].generationConfig.maxOutputTokens,2048);
  assert.equal(requests[0].generationConfig.imageConfig.aspectRatio,'16:9');
  assert.equal(requests[1].generationConfig.imageConfig.aspectRatio,'5:4');
  console.log('PASS Gemini image request: SDK emits a priced output-token cap; 1K resolution and aspect ratios preserved; boundary usage fits reservation; all HTTP mocked.');
}finally{
  globalThis.fetch=originalFetch;
}

