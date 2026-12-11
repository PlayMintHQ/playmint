// Real Gemini SDK serialization + broker accounting; every HTTP request is mocked.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {providerBackend} from '../server/artProviders.js';
import {createArtBroker} from '../server/artBroker.js';
import {ART_REVIEW_SCHEMA} from '../server/artSchemas.js';
import {PRICED_TEXT_MODEL} from '../server/geminiBudgetPricing.js';

const imageModel='gemini-3.1-flash-image';
const width=768,height=432;
const pixels=Buffer.alloc(width*height*4);
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  pixels[i]=40+(x%128);pixels[i+1]=60+(y%128);pixels[i+2]=180;pixels[i+3]=255;
}
const png=(await sharp(pixels,{raw:{width,height,channels:4}}).png().toBuffer()).toString('base64');
const validPlan=()=>({
  world:'Amethyst valley',style:'Crisp purple pixel art and turquoise moonlight.',unsupported:[],
  reuse:[{slot:'player',id:'knight-side',addresses:[]},{slot:'enemy',id:'spider-side',addresses:[]}],
  assets:[{slot:'background_far',subject:'Distant violet amethyst spires under a turquoise moon.',body:'other',addresses:[0]}]
});
const validReview={subject:true,style:true,view:true,usable:true,motion:true,feedback:''};
const originalFetch=globalThis.fetch;
let scenario='valid';
const requests=[];
function memory(){
  const cache=new Map();
  return {
    reservations:[],settlements:[],
    get:async id=>cache.get(id),put:async(id,value)=>cache.set(id,value),search:async()=>[],
    claim:async()=>true,release:async()=>{},
    async reserve(row){this.reservations.push({...row,charged:null});},
    async settle(id,charged){
      this.settlements.push({id,charged});
      this.reservations.find(row=>row.id===id).charged=charged;
    }
  };
}
function fixture(){
  const storage=memory(),settings={gemini:{enabled:true,reuseTerms:'google-test-terms'}};
  const providers=providerBackend({GEMINI_API_KEY:'test-only'},settings);
  const broker=createArtBroker({secret:'test-only-broker-secret',settings,storage,providers,geminiOnly:false});
  const body={
    action:'plan',run:randomUUID(),mode:'platformer',prompt:'Forest with spiders. Replace only the distant background.',
    slots:{background_far:'forest-sky',player:'knight-side',enemy:'spider-side'},
    missing:[{role:'edit',subject:'Violet amethyst spires and a turquoise moon in the distant background.'}]
  };
  return {storage,broker,body,guest:'test-visitor'};
}
function response(value,model){
  return Response.json({
    modelVersion:model,
    candidates:[{content:{role:'model',parts:[model===imageModel
      ?{inlineData:{mimeType:'image/png',data:png}}:{text:JSON.stringify(value)}]},finishReason:'STOP'}],
    usageMetadata:{promptTokenCount:100,candidatesTokenCount:model===imageModel?1120:100,thoughtsTokenCount:0}
  });
}
try{
  globalThis.fetch=async (input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url || input);
    assert.equal(url.origin,'https://generativelanguage.googleapis.com','Unexpected network destination');
    const body=typeof init?.body==='string'?JSON.parse(init.body):await input.clone().json();
    const config=body.generationConfig,review=body.contents.some(content=>content.parts.some(part=>part.inlineData));
    const image=config.responseModalities?.includes('IMAGE');
    requests.push({scenario,kind:image?'image':review?'review':'plan',body});
    if(image){
      assert.ok(config.maxOutputTokens>0 && config.maxOutputTokens<=4096);
      return response(null,imageModel);
    }
    assert.ok(url.pathname.endsWith('/models/'+PRICED_TEXT_MODEL+':generateContent'));
    assert.equal(config.responseMimeType,'application/json');
    const schema=config.responseJsonSchema;
    assert.ok(schema,'The real SDK request must contain responseJsonSchema');
    assert.equal(schema.type,'object');
    assert.equal(schema.additionalProperties,false);
    if(review){
      assert.deepEqual(schema,ART_REVIEW_SCHEMA);
      assert.equal(schema.properties.feedback.type,'string');
      assert.ok(['subject','style','view','usable','motion'].every(k=>schema.properties[k].type==='boolean'));
      if(scenario==='interrupted-review')throw Error('Simulated review interruption');
      return response({...validReview,...(scenario==='rejected-review'?{usable:false}:{})},PRICED_TEXT_MODEL);
    }
    assert.deepEqual(schema.required,['world','style','unsupported','reuse','assets']);
    assert.equal(schema.properties.world.type,'string');
    assert.match(schema.properties.world.description,/160/);
    assert.equal(schema.properties.style.type,'string');
    assert.match(schema.properties.style.description,/360/);
    const asset=schema.properties.assets;
    assert.equal(asset.type,'array');
    assert.equal(asset.maxItems,3);
    assert.deepEqual(asset.items.required,['slot','subject','body','addresses']);
    assert.deepEqual(asset.items.properties.slot.enum,['background_far','player','enemy']);
    assert.deepEqual(asset.items.properties.body.enum,['biped','other']);
    assert.equal(asset.items.properties.addresses.items.minimum,0);
    assert.equal(asset.items.properties.addresses.items.maximum,0);
    assert.equal(asset.items.properties.addresses.maxItems,1);
    const plan=validPlan();
    if(scenario==='invalid-world')plan.world={name:'Not a string'};
    if(scenario==='long-style')plan.style='x'.repeat(361);
    return response(plan,PRICED_TEXT_MODEL);
  };

  const good=fixture();
  const plan=await good.broker(good.body,good.guest);
  assert.deepEqual(plan.assets.map(asset=>asset.slot),['background_far']);
  const rendered=await good.broker({action:'render',run:good.body.run,ticket:plan.assets[0].ticket},good.guest);
  assert.equal(rendered.source,'generated');
  assert.equal(rendered.asset.qa.usable,true);
  assert.equal(good.storage.settlements.length,3);
  assert.ok(good.storage.reservations.every(row=>row.charged>0 && row.charged<row.ceiling));
  const beforeReplay=requests.length;
  assert.equal((await good.broker({action:'render',run:good.body.run,ticket:plan.assets[0].ticket},good.guest)).source,'generated-cache');
  assert.equal(requests.length,beforeReplay,'Cache replay must not contact a provider');

  for(const [name,field] of [['invalid-world','world'],['long-style','style']]){
    scenario=name;
    const rejected=fixture();
    await assert.rejects(rejected.broker(rejected.body,rejected.guest),
      error=>error.status===422 && error.message.includes(field));
    assert.equal(rejected.storage.reservations.length,1);
    assert.equal(rejected.storage.settlements.length,1,'A complete but rejected response must settle its recorded usage');
    assert.equal(rejected.storage.reservations[0].charged,175);
  }

  scenario='rejected-review';
  const rejected=fixture(),rejectedPlan=await rejected.broker(rejected.body,rejected.guest);
  await assert.rejects(rejected.broker({action:'render',run:rejected.body.run,ticket:rejectedPlan.assets[0].ticket},rejected.guest),
    error=>error.status===422 && /visual review/.test(error.message));
  assert.equal(rejected.storage.settlements.length,3,'Completed image and failed QA verdict must both be accounted');
  assert.equal(rejected.storage.reservations.slice(1).reduce((sum,r)=>sum+r.charged,0),67425);

  scenario='interrupted-review';
  const interrupted=fixture(),interruptedPlan=await interrupted.broker(interrupted.body,interrupted.guest);
  await assert.rejects(interrupted.broker({action:'render',run:interrupted.body.run,ticket:interruptedPlan.assets[0].ticket},interrupted.guest),
    /Simulated review interruption/);
  assert.equal(interrupted.storage.reservations.length,3);
  assert.equal(interrupted.storage.settlements.length,2,'Only the interrupted review retains its reservation');
  assert.equal(interrupted.storage.reservations[2].charged,null);

  scenario='valid';
  const retryBody={...interrupted.body,run:randomUUID()};
  const retryPlan=await interrupted.broker(retryBody,interrupted.guest);
  const retryFrom=requests.length;
  const retry=await interrupted.broker({action:'render',run:retryBody.run,ticket:retryPlan.assets[0].ticket},interrupted.guest);
  assert.equal(retry.asset.qa.usable,true);
  assert.deepEqual(retry.calls.map(c=>c.operation),['review']);
  assert.deepEqual(retry.asset.provenance.map(c=>c.operation),['image','review']);
  assert.equal(requests.length,retryFrom+1);

  // The added Gemini schema argument must not change the existing Cloudflare wire protocol.
  globalThis.fetch=async (input,init)=>{
    assert.equal(new URL(input).origin,'https://api.cloudflare.com');
    const body=JSON.parse(init.body);
    assert.deepEqual(body.response_format,{type:'json_object'});
    assert.equal(body.max_completion_tokens,4096);
    assert.equal(Object.hasOwn(body,'responseJsonSchema'),false);
    return Response.json({choices:[{message:{content:JSON.stringify(validReview)},finish_reason:'stop'}],
      usage:{prompt_tokens:100,completion_tokens:100}});
  };
  const cloudflare=providerBackend({CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only'},{});
  assert.deepEqual((await cloudflare.json('gemma','Inspect the final texture.',undefined,ART_REVIEW_SCHEMA)).value,validReview);

  console.log('PASS Gemini structured artwork: real SDK plan/review schemas, valid plan/render/cache, typed and length validation, measured settlement after full rejection, reservation retained after interrupted review, Cloudflare protocol unchanged; all HTTP mocked.');
}finally{
  globalThis.fetch=originalFetch;
}

