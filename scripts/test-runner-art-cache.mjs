import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createArtBroker,publishedPlanKey} from '../server/artBroker.js';
import {digest,optimizeArt} from '../server/artQuality.js';
import {ART_REVISION,normalizedSpec,slotContract} from '../src/game/advanced/artContract.js';
import {GEMINI_ART_POLICY,requiredGeminiRoles,legacyRunnerGeminiRoles,intermediateRunnerGeminiRoles,surpriseBrief,matchesSavedGeminiArt} from '../src/game/advanced/geminiArt.js';
import {currentGeneratedEntry,composeGenerated} from '../src/game/advanced/generatedArt.js';
import {replayRequest} from '../src/game/advanced/qualifiedReplay.js';
import {generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {fixture,testImage} from './art-provider-double.mjs';

const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>assert.fail('Unexpected network request');
const hash=value=>digest(JSON.stringify(value));
const mode='runner',artFamily='illustrated',guest='same-visitor',prompt='An athlete in a yellow jacket crosses an abandoned greenhouse.';
const roles=requiredGeminiRoles(mode);
assert.deepEqual(roles,['background_far','player','floor','obstacle','collectible','exit_exit']);
const makeContext=(text=prompt)=>({mode,prompt:text,slots:Object.fromEntries(roles.map(slot=>[slot,null])),
  missing:[{role:'art-direction',subject:text}],artFamily});
const context=makeContext();
const legacyContext=(ctx,oldRoles=legacyRunnerGeminiRoles)=>({...ctx,slots:Object.fromEntries(oldRoles.map(slot=>[slot,null]))});
const privateKey=(ctx,visitor=guest)=>hash(['plan',ART_REVISION,GEMINI_ART_POLICY,visitor,ctx]);
const defaultKey=ctx=>hash(['default-plan',ART_REVISION,GEMINI_ART_POLICY,ctx]);
const legacyPlan={world:'Abandoned greenhouse',style:'Warm illustrated glass and dense green leaves',reuse:[],
  assets:legacyRunnerGeminiRoles.map(slot=>({slot,subject:'Illustrated greenhouse '+slot,body:slot==='player'?'biped':'other',
    world:'Abandoned greenhouse',style:'Warm illustrated glass and dense green leaves',mode,artFamily}))};
const cachedAssets={};
for(const job of legacyPlan.assets){
  const spec={...slotContract(job.slot,mode,artFamily),artFamily};
  const image=await optimizeArt(await testImage(spec),spec);
  cachedAssets[job.slot]={...image,id:'generated-'+hash(normalizedSpec(job)),origin:'generated',revision:ART_REVISION,
    role:job.slot,mode,artFamily,view:'side',subject:job.subject,world:job.world,style:job.style,
    qa:{subject:true,style:true,view:true,usable:true,motion:true},rights:[{provider:'gemini',terms:'TEST ONLY'}],
    provenance:[{provider:'gemini',model:'fixture-image',operation:'image'},{provider:'gemini',model:'fixture-review',operation:'review'}]};
}
function lab(){
  const f=fixture({geminiOnly:true,providerNames:['gemini']});
  f.providers.json=async()=>assert.fail('A historical plan must not invoke a planner');
  f.providers.image=async()=>assert.fail('Approved cached artwork must not be redrawn');
  f.storage.reserve=async()=>assert.fail('Cache replay must not reserve money');
  f.writes=[];
  const put=f.storage.put;
  f.storage.put=async(key,value)=>{f.writes.push(key);return put(key,value);};
  return f;
}
function seedAssets(f,onlyBackground=false){
  for(const [role,asset] of Object.entries(cachedAssets))if(!onlyBackground || role==='background_far')f.rows.set(asset.id.slice(10),asset);
}
const input=(ctx=context,cacheOnly=false)=>({action:'plan',run:randomUUID(),...ctx,...(cacheOnly?{cacheOnly:true}:{})});
const isMiss=error=>error.code==='art_cache_miss';
try{
  for(const oldRoles of [legacyRunnerGeminiRoles,intermediateRunnerGeminiRoles])for(const readOnly of [false,true]){
    const f=lab(),body=input(context,readOnly);
    const oldPlan={...structuredClone(legacyPlan),assets:legacyPlan.assets.filter(job=>oldRoles.includes(job.slot))};
    f.rows.set(privateKey(legacyContext(context,oldRoles)),oldPlan);seedAssets(f,true);
    const plan=await f.broker(body,guest);
    assert.deepEqual(plan.assets.map(job=>job.slot),roles);assert.deepEqual(plan.calls,[]);
    for(const job of plan.assets){
      const signed=JSON.parse(Buffer.from(job.ticket.split('.')[0],'base64url'));
      assert.deepEqual(signed.job,legacyPlan.assets.find(old=>old.slot===job.slot),'Every retained job must keep its exact asset key');
    }
    const background=await f.broker({action:'render',run:body.run,ticket:plan.assets[0].ticket},guest);
    assert.equal(background.asset.hash,cachedAssets.background_far.hash);
    assert.equal(background.source,'generated-cache');assert.deepEqual(background.calls,[]);
    assert.equal(f.writes.length,readOnly?0:1,'Read-only migration must not write to storage');
    if(!readOnly){
      assert.deepEqual(f.rows.get(privateKey(context)).assets,legacyPlan.assets.filter(job=>roles.includes(job.slot)));
      assert.equal(f.rows.get(privateKey(legacyContext(context,oldRoles))).assets.length,oldRoles.length,'Keep the historical plan intact');
    }else{
      await assert.rejects(f.broker({action:'render',run:body.run,ticket:plan.assets[1].ticket},guest),isMiss);
    }
    assert.equal(f.holds.size,0);
  }

  // Both explicitly published and shared-surprise historical plans are covered.
  for(const oldRoles of [legacyRunnerGeminiRoles,intermediateRunnerGeminiRoles])for(const source of ['published','default']){
    const f=lab(),ctx=source==='default'?makeContext(surpriseBrief(mode)):context,body=input(ctx,true);
    const key=source==='default'?defaultKey(legacyContext(ctx,oldRoles)):publishedPlanKey(mode,prompt,artFamily);
    f.rows.set(key,{...structuredClone(legacyPlan),assets:legacyPlan.assets.filter(job=>oldRoles.includes(job.slot))});seedAssets(f);
    const plan=await f.broker(body,'new-visitor');
    assert.deepEqual(plan.assets.map(job=>job.slot),roles);assert.deepEqual(plan.calls,[]);
    for(const job of plan.assets){
      const restored=await f.broker({action:'render',run:body.run,ticket:job.ticket},'new-visitor');
      assert.equal(restored.asset.hash,cachedAssets[job.slot].hash);assert.deepEqual(restored.calls,[]);
    }
    assert.equal(f.writes.length,0);assert.equal(f.holds.size,0);
  }
  const scoped=lab();scoped.rows.set(privateKey(legacyContext(context)),legacyPlan);
  await assert.rejects(scoped.broker(input(context,true),'another-visitor'),isMiss);
  await assert.rejects(scoped.broker(input(makeContext(prompt+' Different world.'),true),guest),isMiss);
  await assert.rejects(scoped.broker(input({...context,artFamily:'cinematic'},true),guest),isMiss);
  const privateReferences=createArtBroker({secret:'test-only-signing-key',settings:scoped.settings,storage:scoped.storage,
    providers:scoped.providers,referenceService:{resolve:async()=>({id:'private-reference',brief:{uncertainties:[]},images:[]})}});
  await assert.rejects(privateReferences({...input(context,true),referenceToken:'synthetic'},guest),isMiss);
  const notShared=lab();notShared.rows.set(defaultKey(legacyContext(context)),legacyPlan);
  await assert.rejects(notShared.broker(input(context,true),'new-visitor'),isMiss,'Only a true surprise brief can use the old default key');

  // A stale or corrupted plan never earns tickets merely by occupying an old key.
  for(const change of [
    p=>{p.assets[0].mode='shooter';},p=>{p.assets[0].artFamily='cinematic';},
    p=>{p.assets[1].slot='player';},p=>{p.assets.push({...p.assets[0],slot:'boss'});},
    p=>{p.assets[0].referenceIdentity='private';},p=>{p.reuse=[{slot:'player',id:'unverified'}];}
  ]){
    const f=lab(),bad=structuredClone(legacyPlan);change(bad);
    f.rows.set(privateKey(legacyContext(context)),bad);
    await assert.rejects(f.broker(input(context,true),guest),/Unverified historical Runner plan/);
    assert.equal(f.writes.length,0);assert.equal(f.holds.size,0);
  }

  // A complete old browser cache remains usable, including validation of its
  // otherwise unused projectile; unrelated surplus or corrupted art is rejected.
  const slots=Object.fromEntries(Object.entries(cachedAssets).map(([role,asset])=>{const {data,...meta}=asset;void data;return [role,meta];}));
  const images=Object.fromEntries(Object.entries(cachedAssets).map(([role,asset])=>[role,new Blob([Buffer.from(asset.data,'base64')])]));
  const entry={sourcePrompt:prompt,config:{gameType:mode},images,
    assetMeta:{artFamily,generatorRevision:ART_REVISION,slots,assetPlan:{required:legacyRunnerGeminiRoles}}};
  assert.equal(await currentGeneratedEntry(entry,context),true);
  const intermediate={...entry,images:Object.fromEntries(intermediateRunnerGeminiRoles.map(role=>[role,images[role]])),
    assetMeta:{...entry.assetMeta,slots:Object.fromEntries(intermediateRunnerGeminiRoles.map(role=>[role,slots[role]])),assetPlan:{required:intermediateRunnerGeminiRoles}}};
  assert.equal(await currentGeneratedEntry(intermediate,context),true);
  assert.equal(await currentGeneratedEntry({...entry,images:{...images,projectile:new Blob(['corrupt'])}},context),false);
  assert.equal(await currentGeneratedEntry({...entry,assetMeta:{...entry.assetMeta,slots:{...slots,projectile:{...slots.projectile,qa:{...slots.projectile.qa,style:false}}}}},context),false);
  assert.equal(await currentGeneratedEntry({...entry,images:{...images,extra:images.player}},context),false);
  assert.equal(matchesSavedGeminiArt(slots,Object.fromEntries(roles.map(role=>[role,slots[role]])),mode),true);
  assert.equal(matchesSavedGeminiArt(slots,{...slots,player:{hash:'changed'}},mode),false);
  assert.equal(matchesSavedGeminiArt(slots,Object.fromEntries(roles.map(role=>[role,slots[role]])),'shooter'),false);

  // An old qualified snapshot returns the seven still-used assets without
  // fetching or accepting the unused historical projectile.
  let fetches=0;
  const saved={prompt,mode,artFamily,world:legacyPlan.world,style:legacyPlan.style,reuse:[],assets:slots};
  globalThis.fetch=async url=>{assert.equal(url,'/qualified-world/world.json');fetches++;return Response.json(saved);};
  const request=await replayRequest(context,artFamily,true);
  assert.deepEqual((await request({action:'plan'})).assets.map(job=>job.slot),roles);
  await assert.rejects(request({action:'render',ticket:'projectile'}),/Unverified playtest asset/);
  await assert.rejects(request({action:'render',ticket:'enemy'}),/Unverified playtest asset/);
  assert.equal(fetches,1);
  globalThis.fetch=async()=>Response.json({...saved,assets:{...slots,projectile:{...slots.projectile,mode:'shooter'}}});
  await assert.rejects(replayRequest(context,artFamily,true),/Unverified historical Runner playtest/);
  globalThis.fetch=async()=>Response.json({...saved,assets:intermediate.assetMeta.slots});
  assert.deepEqual((await (await replayRequest(context,artFamily,true))({action:'plan'})).assets.map(job=>job.slot),roles);
  globalThis.fetch=async()=>assert.fail('Unexpected network request');

  // Shooter keeps historical heavy art for saved games and edits, while a new
  // composition omits it and reuses the remaining jobs of a paid old plan.
  const shooterRoles=requiredGeminiRoles('shooter',false),oldShooterRoles=requiredGeminiRoles('shooter',false,true);
  assert.deepEqual(shooterRoles,['background_far','projectile','player','enemy','cover','collectible']);
  assert.equal(oldShooterRoles.length,7);assert.equal(oldShooterRoles[4],'heavy');
  const shooterContext={mode:'shooter',prompt,slots:Object.fromEntries(shooterRoles.map(role=>[role,null])),
    missing:context.missing,artFamily,bossEnabled:false};
  const oldShooterContext=legacyContext(shooterContext,oldShooterRoles);
  const shooterPlan={...legacyPlan,assets:oldShooterRoles.map(slot=>({slot,subject:'Industrial arena '+slot,body:'other',
    world:legacyPlan.world,style:legacyPlan.style,mode:'shooter',artFamily}))};
  const shooterAssets={};
  for(const job of shooterPlan.assets){
    const spec={...slotContract(job.slot,'shooter',artFamily),artFamily};
    const image=await optimizeArt(await testImage(spec),spec);
    shooterAssets[job.slot]={...cachedAssets.player,...image,id:'generated-'+hash(normalizedSpec(job)),role:job.slot,
      mode:'shooter',view:'top',subject:job.subject};
  }
  for(const readOnly of [false,true]){
    const f=lab(),body=input(shooterContext,readOnly);
    f.rows.set(privateKey(oldShooterContext),shooterPlan);
    for(const asset of Object.values(shooterAssets))f.rows.set(asset.id.slice(10),asset);
    const plan=await f.broker(body,guest);
    assert.deepEqual(plan.assets.map(job=>job.slot),shooterRoles);assert.deepEqual(plan.calls,[]);
    for(const job of plan.assets){
      assert.deepEqual(JSON.parse(Buffer.from(job.ticket.split('.')[0],'base64url')).job,shooterPlan.assets.find(old=>old.slot===job.slot));
      assert.equal((await f.broker({action:'render',run:body.run,ticket:job.ticket},guest)).asset.hash,shooterAssets[job.slot].hash);
    }
    assert.equal(f.writes.length,readOnly?0:1);assert.equal(f.holds.size,0);
    const legacyReplay=await f.broker(input(oldShooterContext,true),guest);
    assert.deepEqual(legacyReplay.assets.map(job=>job.slot),oldShooterRoles,'A saved game requesting heavy must keep it');
  }
  const shooterPublished=lab();shooterPublished.rows.set(publishedPlanKey('shooter',prompt,artFamily,false),shooterPlan);
  assert.deepEqual((await shooterPublished.broker(input(shooterContext,true),'new-visitor')).assets.map(job=>job.slot),shooterRoles);
  const badShooter=lab(),badPlan=structuredClone(shooterPlan);badPlan.assets[0].mode='runner';
  badShooter.rows.set(privateKey(oldShooterContext),badPlan);
  await assert.rejects(badShooter.broker(input(shooterContext,true),guest),/Unverified historical Shooter plan/);

  const shooterSlots=Object.fromEntries(Object.entries(shooterAssets).map(([role,asset])=>{const {data,...meta}=asset;void data;return [role,meta];}));
  const shooterImages=Object.fromEntries(Object.entries(shooterAssets).map(([role,asset])=>[role,new Blob([Buffer.from(asset.data,'base64')])]));
  const shooterEntry={sourcePrompt:prompt,config:{gameType:'shooter'},images:shooterImages,
    assetMeta:{artFamily,generatorRevision:ART_REVISION,slots:shooterSlots,assetPlan:{required:oldShooterRoles}}};
  assert.equal(await currentGeneratedEntry(shooterEntry,shooterContext),true);
  assert.equal(await currentGeneratedEntry({...shooterEntry,images:{...shooterImages,heavy:new Blob(['corrupt'])}},shooterContext),false);
  const freshEntry={...shooterEntry,images:Object.fromEntries(shooterRoles.map(role=>[role,shooterImages[role]])),
    assetMeta:{...shooterEntry.assetMeta,slots:Object.fromEntries(shooterRoles.map(role=>[role,shooterSlots[role]])),assetPlan:{required:shooterRoles}}};
  assert.equal(await currentGeneratedEntry(freshEntry,shooterContext),true);
  assert.equal(await currentGeneratedEntry(freshEntry,{...shooterContext,keepLegacyHeavy:true}),false);
  assert.equal(matchesSavedGeminiArt(shooterSlots,freshEntry.assetMeta.slots,'shooter'),false,'Never ignore a saved heavy hash');
  assert.equal(matchesSavedGeminiArt(shooterSlots,shooterSlots,'shooter'),true);

  const baseConfig={gameType:'shooter',artFamily,bossEnabled:false};
  for(const [config,existing,expectedRoles] of [
    [baseConfig,undefined,shooterRoles],
    [{...baseConfig,assetMeta:{slots:{heavy:shooterSlots.heavy}}},undefined,oldShooterRoles],
    [{...baseConfig,assetMetaLite:{slots:{heavy:shooterSlots.heavy}}},undefined,oldShooterRoles],
    [baseConfig,{slots:{heavy:shooterSlots.heavy},images:{}},oldShooterRoles]
  ]){
    let captured;
    await assert.rejects(composeGenerated(config,shooterContext,{existing,request:async body=>{captured=body;throw Error('stop-after-plan');}}),/stop-after-plan/);
    assert.deepEqual(Object.keys(captured.slots),expectedRoles);
  }
  await generateHybridCreator({...baseConfig,assetMetaLite:{slots:{heavy:shooterSlots.heavy}}},prompt,
    {restoreExact:async(_key,brief)=>{assert.equal(brief.keepLegacyHeavy,true);return {fromCache:true};}});

  const savedShooter={prompt,mode:'shooter',artFamily,bossEnabled:false,world:shooterPlan.world,style:shooterPlan.style,reuse:[],assets:shooterSlots};
  globalThis.fetch=async()=>Response.json(savedShooter);
  const shooterRequest=await replayRequest(shooterContext,artFamily,true);
  assert.deepEqual((await shooterRequest({action:'plan',slots:shooterContext.slots})).assets.map(job=>job.slot),shooterRoles);
  await assert.rejects(shooterRequest({action:'render',ticket:'heavy'}),/Unverified playtest asset/);
  assert.deepEqual((await shooterRequest({action:'plan',slots:oldShooterContext.slots})).assets.map(job=>job.slot),oldShooterRoles);
  console.log('PASS six-role Runner and boss-free Shooter contracts; Runner historical 8/7 and Shooter heavy snapshots preserved; paid plans migrate without provider calls, reservations or read-only writes; retained hashes and private cache scopes remain strict.');
}finally{globalThis.fetch=originalFetch;}
