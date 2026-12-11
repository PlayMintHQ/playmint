import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createArtBroker} from '../server/artBroker.js';
import {providerBackend} from '../server/artProviders.js';
import {fixture} from './art-provider-double.mjs';

const previousFetch=globalThis.fetch;
globalThis.fetch=async()=>assert.fail('This test must never access the network.');
try{
  const f=fixture({providerNames:['gemini'],geminiOnly:true});
  const requests=[{kind:'playerHearts',value:'7',evidence:'a full life meter of seven units'}];
  let count=0;
  f.providers.json=async(provider,prompt,image,schema)=>{
    count++;
    assert.equal(provider,'gemini');assert.equal(image,undefined);
    assert.match(prompt,/Mode is authoritative: platformer/);
    assert.equal(schema.type,'object');assert.equal(schema.properties.requests.type,'array');
    assert.match(prompt,/full life meter of seven units/);
    return {value:{requests},cost:1,model:'fake-gameplay'};
  };
  const broker=createArtBroker({secret:'fixture',settings:f.settings,storage:f.storage,providers:f.providers});
  const input={action:'gameplay',run:randomUUID(),mode:'platformer',prompt:'Forest; start with a full life meter of seven units'};
  const first=await broker(input,'visitor-A');
  assert.deepEqual(first.interpretation,{requests});assert.equal(first.calls[0].operation,'gameplay');
  assert.equal(first.calls[0].estimateMicrousd,1);
  assert.deepEqual((await broker({...input,run:randomUUID()},'visitor-A')).calls,[]);
  assert.equal(count,1,'Exact replay must not call a model again');
  await broker({...input,run:randomUUID()},'visitor-B');assert.equal(count,2,'Private semantic cache is visitor-scoped');
  await assert.rejects(broker({...input,prompt:'x'.repeat(2401)},'visitor-A'),/2,400/);
  assert.equal(count,2);

  const denied=fixture({providerNames:['gemini'],approved:false});
  denied.providers.json=async()=>assert.fail('A denied budget must never call a model');
  const deniedBroker=createArtBroker({secret:'fixture',settings:denied.settings,storage:denied.storage,providers:denied.providers});
  await assert.rejects(deniedBroker(input,'guest'),/budget/);
  const disabled=createArtBroker({secret:'fixture',settings:{},storage:f.storage,providers:f.providers});
  await assert.rejects(disabled(input,'guest'),/unavailable/);
  await assert.rejects(broker({...input,run:randomUUID(),cacheOnly:true},'guest-C'),error=>error.code==='art_cache_miss');
  f.providers.json=async()=>({value:{requests:[{kind:'playerHearts',value:'7',evidence:'not in the user prompt'}]},cost:1,model:'fake'});
  await assert.rejects(broker({...input,run:randomUUID()},'guest-D'),/fully interpreted/);
  const bounded=providerBackend({},{}).ceiling('gemini','gameplay');
  assert.ok(bounded>0 && bounded<providerBackend({},{}).ceiling('gemini','plan'));
  console.log('PASS gameplay server: real broker, visitor cache, usage receipt, schema, budget and disabled-provider gates; zero network calls.');
}finally{globalThis.fetch=previousFetch;}
