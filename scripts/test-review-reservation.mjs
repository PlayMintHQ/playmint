import assert from 'node:assert/strict';
import {providerBackend} from '../server/artProviders.js';
import {geminiBudgetProfile,PRICED_TEXT_MODEL} from '../server/geminiBudgetPricing.js';
import {ART_REVIEW_SCHEMA} from '../server/artSchemas.js';
import {fixture} from './art-provider-double.mjs';
import {requiredGeminiRoles} from '../src/game/advanced/geminiArt.js';
import {randomUUID} from 'node:crypto';
const original=globalThis.fetch,requests=[];
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
let count=100;
try{
  globalThis.fetch=async (input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url || input);
    assert.equal(url.origin,'https://generativelanguage.googleapis.com');
    const body=typeof init?.body==='string'?JSON.parse(init.body):await input.clone().json();
    requests.push({url,body});
    if(url.pathname.endsWith(':countTokens'))return Response.json({totalTokens:count});
    assert.ok(url.pathname.endsWith(':generateContent'));
    return Response.json({candidates:[{content:{role:'model',parts:[{text:'{"usable":true}'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:20,thoughtsTokenCount:0},modelVersion:PRICED_TEXT_MODEL});
  };
  const providers=providerBackend({GEMINI_API_KEY:'test-only'},{},{meteredText:true});
  const full=providers.ceiling('gemini','review'),quote=await providers.measuredCeiling('review','Inspect',png,ART_REVIEW_SCHEMA);
  assert.equal(quote,geminiBudgetProfile(PRICED_TEXT_MODEL,4096,16384).ceiling);
  assert.ok(quote<366396 && quote<full);
  const review=await providers.json('gemini','Inspect',png,ART_REVIEW_SCHEMA);
  assert.equal(requests[1].body.generationConfig.maxOutputTokens,4096);
  assert.equal(requests[1].body.generationConfig.thinkingConfig.thinkingBudget,0);
  assert.deepEqual(requests[0].body.contents,requests[1].body.contents);
  assert.equal(review.model,PRICED_TEXT_MODEL);assert.ok(review.cost<quote);
  count=null;assert.equal(await providers.measuredCeiling('review','Inspect',png,ART_REVIEW_SCHEMA),full);
  const n=requests.length;
  assert.equal(await providers.measuredCeiling('image','Draw'),providers.ceiling('gemini','image',{}));
  assert.equal(requests.length,n);
}finally{globalThis.fetch=original;}
// Exercise a real broker reservation: the last image was paid before review
// stopped. A new run can use the retained PNG and the smaller quote, without
// a second image call. All tests are isolated from the real wallet.
const lab=fixture({geminiOnly:true,providerNames:['gemini'],cap:366396});
const originalReserve=lab.storage.reserve;
const originalCeiling=lab.providers.ceiling;
const mode='shooter',slot='collectible',prompt='A robot arena';
const body={action:'plan',run:randomUUID(),mode,prompt,bossEnabled:false,slots:Object.fromEntries(requiredGeminiRoles(mode,false).map(s=>[s,null])),missing:[{role:'art-direction',subject:prompt}]};
lab.providers.ceiling=(provider,operation,spec)=>operation==='review'?410010:originalCeiling(provider,operation,spec);
const plan=await lab.broker(body,'reservation-test'),render={action:'render',run:body.run,ticket:plan.assets.find(a=>a.slot===slot).ticket};
await assert.rejects(lab.broker(render,'reservation-test'),/budget/);
const before=lab.log.filter(x=>x==='gemini:image').length;assert.equal(before,1);
lab.providers.measuredCeiling=async operation=>operation==='review'?119399:2;
const resumed=await lab.broker(render,'reservation-test');
assert.equal(resumed.source,'generated');assert.equal(lab.log.filter(x=>x==='gemini:image').length,before);
assert.deepEqual(resumed.calls.map(c=>c.operation),['review']);
assert.deepEqual((await lab.broker(render,'reservation-test')).calls,[]);
console.log('PASS measured text reservation: original model and output cap, full thinking allowance, unknown-count fallback, unchanged image budget, retained PNG review under $0.366396.');
