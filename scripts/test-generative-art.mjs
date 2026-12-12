import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {fixture,testImage} from './art-provider-double.mjs';
import {slotContract,acceptsLibraryArt} from '../src/game/advanced/artContract.js';
import {candidateSlots} from '../src/game/advanced/libraryCandidates.js';
import {composeGenerated} from '../src/game/advanced/generatedArt.js';
import {interpretArt} from '../src/game/advanced/brief.js';
import {optimizeArt} from '../server/artQuality.js';
import {providerRoutes,providerSettings,betaCallSettings,providerBackend} from '../server/artProviders.js';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import handler from '../api/art.js';
import {createArtBroker} from '../server/artBroker.js';
import {prepareCloudflareRequest,cloudflareWireRequest,executeCloudflareRequest} from '../server/cloudflareAi.js';

const mode='platformer',prompt='A glass observatory beneath a bioluminescent sea';
const request=(more={})=>({action:'plan',run:randomUUID(),mode,prompt,slots:{player:'knight-side',enemy:'robot-side',background_far:null},missing:[{role:'environment',subject:'glass observatory'}],...more});
const render=(p,plan)=>({action:'render',run:p.run,ticket:plan.assets[0].ticket});
const guest='guest';
assert.equal(betaBranch({VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'integration/playmint-unified-engine'}),false);
assert.throws(()=>betaStorage({}),/isolated/);
const stagedEnv={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'integration/playmint-unified-engine',PM_ART_STAGING_DB_URL:'https://fcvohqfyoxdwunqdsthc.supabase.co'};
const testKey=(ref,role)=>'test.'+Buffer.from(JSON.stringify({role,ref})).toString('base64url')+'.test';
for(const token of ['sb_secret_test',testKey('pxtpktbykarmrigrvkth','service_role'),testKey('fcvohqfyoxdwunqdsthc','anon')])
  assert.throws(()=>betaStorage({...stagedEnv,SUPABASE_SERVICE_ROLE_KEY:token}),/isolated/);
const stagingToken=testKey('fcvohqfyoxdwunqdsthc','service_role');
assert.equal(betaStorage({...stagedEnv,SUPABASE_SERVICE_ROLE_KEY:stagingToken}).ticketSecret,stagingToken);
assert.throws(()=>betaStorage({...stagedEnv,VERCEL_ENV:'production',SUPABASE_SERVICE_ROLE_KEY:stagingToken}),/isolated/);
const previousFetch=globalThis.fetch;
try{
  for(const key of [stagingToken,'sb_secret_'+ 'x'.repeat(40)]){
    globalThis.fetch=async (url,options)=>{
      assert.equal(url,stagedEnv.PM_ART_STAGING_DB_URL+'/rest/v1/pm_art_wallet?singleton=eq.true&select=approved_micro,held_micro,gemini_uncapped');
      assert.equal(options.headers.apikey,key);
      assert.equal(options.headers.Authorization,key===stagingToken?'Bearer '+key:undefined);
      return Response.json([{approved_micro:1400000,held_micro:0}]);
    };
    assert.deepEqual(await betaStorage({...stagedEnv,PM_ART_STAGING_SERVICE_KEY:key}).readWallet(),{approved_micro:1400000,held_micro:0});
  }
  const sampler=fixture({providerNames:['gemini']});
  const ledger=betaStorage({...stagedEnv,SUPABASE_SERVICE_ROLE_KEY:stagingToken,PM_ART_PAID_APPROVED:'1',PM_ART_RUN_LIMIT_MICROUSD:'1400000',PM_ART_GUEST_DAY_LIMIT_MICROUSD:'1400000'});
  const localReserve=sampler.storage.reserve;
  sampler.storage.reserve=async op=>op.route==='gemini:image' && op.ceiling===558695?ledger.reserve(op):localReserve(op);
  sampler.providers.ceiling=(_provider,operation)=>operation==='image'?558695:410010;
  const brief={mode:'platformer',artFamily:'cinematic',prompt:'Samurai in modern city with monsters',missing:[{role:'art-direction',subject:'Samurai in modern city with monsters'}]};
  for(const held of [921662,0]){
    globalThis.fetch=async (url,options)=>{
      if(url.endsWith('/rpc/pm_art_hold')){
        assert.equal(JSON.parse(options.body).amount,558695);
        return Response.json(false);
      }
      assert.match(url,/pm_art_wallet\?/);
      return Response.json([{approved_micro:1400000,held_micro:held}]);
    };
    await assert.rejects(composeGenerated({},brief,{request:body=>sampler.broker(body,guest)}),e=>
      e.code==='art_reservation_denied' && e.artMissing && e.message.startsWith('Your plan is ready. Artwork step 1 of 10 is paused.') &&
      e.message.includes('$0.558695') && (held?e.message.includes('$0.478338 available'):e.message.includes('current generation limits')));
  }
  assert.deepEqual(sampler.log,['gemini:plan'],'The plan is reused and a refused reservation never dispatches a drawing');
}finally{globalThis.fetch=previousFetch;}
assert.deepEqual(providerSettings({GEMINI_API_KEY:'fake'}),{});
const res={setHeader(){},status(code){this.code=code;return this;},json(v){this.value=v;}};
await handler({method:'POST',headers:{},body:{}},res);assert.equal(res.code,403);
for(const [text,gameMode] of [['Forest with spiders','runner'],['Ruines antiques avec des robots','shooter'],['A knight in a dungeon with crystals','platformer']])
  assert.ok(Object.values(candidateSlots(interpretArt(text,gameMode))).every(Boolean),text);
for(const [text,gameMode,setting] of [
  ['Cyborg war','shooter','rooftop'],['Guerre des cyborgs','platformer','neoncity'],
  ['Cyborg war','runner','neoncity'],['Alien invasion','runner','space'],['Spider invasion','platformer','forest'],
  ['Cyborg war in space','shooter','space']
]){
  const brief=interpretArt(text,gameMode),ids=candidateSlots(brief);
  assert.deepEqual(brief.missing,[],text);
  assert.equal(brief.environment,setting,text);
  assert.ok(Object.values(ids).every(Boolean),text);
  if(/cyborg/i.test(text)){
    assert.equal(ids.player,'cyborg-scout-'+brief.view);assert.equal(ids.enemy,'cyborg-'+brief.view);
  }
}
const openBrief=interpretArt('Cyborg war in a submerged opal observatory','shooter');
assert.equal(openBrief.environment,null);
assert.ok(openBrief.missing.some(m=>m.subject.includes('observatory')));
const partial=candidateSlots(openBrief);
assert.equal(partial.background_far,null);assert.equal(partial.player,'cyborg-scout-top');assert.equal(partial.enemy,'cyborg-top');
assert.equal(acceptsLibraryArt('background_far',{hash:'ok',width:16,height:16},null,mode),false);
const p=request(),dry=fixture({approved:false});
await assert.rejects(dry.broker(p,guest),/budget/);assert.deepEqual(dry.log,[]);
// Beta option: a single remote provider, including quality review, backed by both caches.
for(const gameType of ['runner','platformer','shooter']){
  const single=fixture({providerNames:['gemini']});
  const view=gameType==='shooter'?'top':'side';
  const first=request({mode:gameType,slots:{player:'astronaut-'+view,enemy:'alien-'+view,background_far:null}});
  const plan=await single.broker(first,guest);
  const image=await single.broker(render(first,plan),guest);
  const repeat={...first,run:randomUUID()};
  const cachedPlan=await single.broker(repeat,guest);
  const cachedImage=await single.broker(render(repeat,cachedPlan),guest);
  assert.equal(image.source,'generated');
  assert.equal(cachedImage.source,'generated-cache');
  assert.deepEqual([...cachedPlan.calls,...cachedImage.calls],[]);
  assert.deepEqual(single.log,['gemini:plan','gemini:image','gemini:review']);
}
const deniedPlan=fixture({providerRefusal:'plan'});
await assert.rejects(deniedPlan.broker(p,guest),/Prepayment declined/);
assert.deepEqual([...deniedPlan.holds.values()],[0]);
const deniedReview=fixture({providerRefusal:'review'});
const planned=await deniedReview.broker(p,guest);
await assert.rejects(deniedReview.broker(render(p,planned),guest),/Prepayment declined/);
assert.deepEqual([...deniedReview.holds.values()],[1,3]); // Completed plan and image only.
const f=fixture(),plan=await f.broker(p,guest),reply=await f.broker(render(p,plan),guest);
assert.equal(reply.source,'generated');assert.equal(reply.asset.width,768);
assert.deepEqual(f.log,['gemma:plan','flux:image','gemini:review']);
const betaOptions={secret:'test-only-signing-key',settings:f.settings,storage:f.storage,providers:f.providers};
const betaBroker=createArtBroker({...betaOptions,callSettings:betaCallSettings(f.settings)});
const beforeReuse=f.log.length;
await assert.rejects(betaBroker(render(p,plan),guest),/ticket/);
assert.equal(f.log.length,beforeReuse);
assert.deepEqual(betaCallSettings({flux:{},gemma:{},pixellab:{}}),{});
assert.throws(()=>providerRoutes(betaCallSettings({flux:{},gemma:{}}),null),/authorized/);
assert.deepEqual(providerRoutes(betaCallSettings(f.settings),null)[0].steps,['gemini']);
assert.deepEqual(providerRoutes(betaCallSettings(f.settings),{slot:'player',mode:'runner',body:'biped'},slotContract('player','runner')).map(route=>route.steps),[['gemini','gemini']]);
await assert.rejects(f.broker(render(p,plan),'other'),/ticket/);
await assert.rejects(f.broker({...render(p,plan),run:randomUUID()},guest),/ticket/);
const again=await f.broker(render(p,plan),guest);
assert.equal(again.source,'generated-cache');assert.equal(again.asset.hash,reply.asset.hash);assert.deepEqual(again.calls,[]);
const p2=request({prompt:'A fresh wording for an illuminated undersea observatory'}),plan2=await f.broker(p2,guest);
assert.deepEqual((await f.broker(render(p2,plan2),guest)).calls,[]);
const indexed=fixture({planOverride:(ctx,defaultPlan)=>ctx.reviewedAssets?.length?{...defaultPlan,assets:[],reuse:[{slot:'background_far',id:ctx.reviewedAssets[0].id,addresses:[0]}]}:defaultPlan});
const cold=await indexed.broker(p,guest);
const attempts=await Promise.all([indexed.broker(render(p,cold),guest),indexed.broker(render(p,cold),guest)]);
assert.ok(attempts.some(r=>r.pending));assert.equal(indexed.log.filter(s=>s==='flux:image').length,1);
const reused=await indexed.broker(p2,guest);assert.equal((await indexed.broker(render(p2,reused),guest)).source,'generated-cache');
const disallowed=fixture({reject:true}),badPlan=await disallowed.broker(p,guest);
await assert.rejects(disallowed.broker(render(p,badPlan),guest),/visual review/);
assert.ok(![...disallowed.rows.values()].some(v=>v.data));
const tooLittle=fixture({cap:4}),capPlan=await tooLittle.broker(p,guest);
await assert.rejects(tooLittle.broker(render(p,capPlan),guest),/budget/);assert.deepEqual(tooLittle.log,['gemma:plan']);
const semantic=fixture({planOverride:()=>({world:'forest',style:'forest pixel art',unsupported:[],assets:[],reuse:[{slot:'background_far',id:'forest-sky',addresses:[0]}]})});
assert.equal((await semantic.broker(p,guest)).assets.length,0);assert.deepEqual(semantic.log,['gemma:plan']);
const invalid=fixture({planOverride:()=>({world:'forest',style:'forest art',unsupported:[],assets:[],reuse:[{slot:'background_far',id:'rooftop-tank',addresses:[0]}]})});
await assert.rejects(invalid.broker(p,guest),/Incompatible/);
const actor=slotContract('player','platformer');
await assert.rejects(optimizeArt(await testImage(actor,true),actor),/repeated/);
await assert.rejects(optimizeArt(await testImage({width:24,height:24}),actor),/resolution/);
const checked=await optimizeArt(await testImage(actor),actor);assert.equal(checked.frames.clips.attack.length,4);
// Remove a dark chroma guide in an otherwise valid sprite sheet without
// touching a same-coloured costume detail elsewhere.
const {data:raw,info}=await sharp(Buffer.from(checked.data,'base64')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const ink=Buffer.from([116,10,117,255]);
for(let x=0;x<info.width;x++)ink.copy(raw,4*(2*info.width+x));
ink.copy(raw,4*(7*info.width+17));
const ruled=await sharp(raw,{raw:info}).png().toBuffer();
const cleaned=await optimizeArt(ruled,{...actor,chroma:'magenta'});
const pixels=await sharp(Buffer.from(cleaned.data,'base64')).raw().toBuffer();
assert.equal(pixels[4*(2*info.width+17)+3],0);
assert.deepEqual(pixels.subarray(4*(7*info.width+17),4*(7*info.width+18)),ink);
const mobile=slotContract('player','runner');
assert.equal(providerRoutes(f.settings,{mode:'runner',slot:'player',body:'biped'},mobile)[0].kind,'skeleton');
assert.equal(providerRoutes(f.settings,{mode:'platformer',slot:'player',body:'other'},actor)[0].steps[0],'gemini');
assert.throws(()=>providerRoutes({gemma:{}},{mode,slot:'floor'},slotContract('floor',mode)),/authorized/);
const cf=prepareCloudflareRequest({action:'image',prompt,aspectRatio:'1:1',imageSize:'1K'});
assert.ok((await cloudflareWireRequest(cf)).contentType.includes('boundary='));
const fake=await executeCloudflareRequest(cf,{env:{CLOUDFLARE_ACCOUNT_ID:'0'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only'},fetcher:async()=>Response.json({result:{image:checked.data}})});
assert.ok(fake.usageMetadata.cloudflareEstimatedMicrousd>0);
assert.ok(providerBackend({},{}).ceiling('gemini','review')>0);
console.log('PASS without AI: three intact library modes, disabled endpoint, isolated ledger and zero dispatch.');
console.log('PASS simulated AI: catalog reuse, open setting, routing, signed tickets, budget denial, rendering, rights gates, visual rejection, motion QA and asset-level reuse.');
console.log('Real model inference: not run by this test.');
