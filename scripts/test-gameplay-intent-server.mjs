import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createArtBroker} from '../server/artBroker.js';
import {providerBackend} from '../server/artProviders.js';
import {fixture} from './art-provider-double.mjs';
import {gameplayCapabilities} from '../src/game/gameDirector.js';
import {requiredGeminiRoles} from '../src/game/advanced/geminiArt.js';
import {artPlanSchema} from '../server/artSchemas.js';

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

  // Reproduce the real runner brief at the gameplay/art boundary. The art
  // request must describe supported engine settings without inventing features.
  const runnerPrompt='Une athlète en veste jaune court dans une serre tropicale abandonnée. Elle évite des caisses et des racines. Je veux un runner terminable en deux niveaux, avec une vitesse du joueur de 300 et un délai des obstacles de 1400.';
  const artInput={action:'plan',run:randomUUID(),mode:'runner',artFamily:'illustrated',prompt:runnerPrompt,
    slots:Object.fromEntries(requiredGeminiRoles('runner').map(slot=>[slot,null])),
    missing:[{role:'art-direction',subject:runnerPrompt}]};
  const art=fixture({providerNames:['gemini'],geminiOnly:true});
  const originalPlan=art.providers.json;
  art.providers.json=async(provider,prompt,image,schema)=>{
    const context=JSON.parse(prompt.split('\n').at(-1));
    assert.equal(context.prompt,runnerPrompt,'The artistic brief must not lose requested scenery');
    const kinds=Object.fromEntries(context.engineGameplayCapabilities.map(c=>[c.kind,c]));
    assert.deepEqual(kinds.finiteRunner.values,[true,false]);
    assert.equal(kinds.levels.min,1);assert.equal(kinds.levels.max,3);
    assert.equal(kinds.playerSpeed.min,150);assert.equal(kinds.playerSpeed.max,800);
    assert.equal(kinds.obstacleDelay.min,400);assert.equal(kinds.obstacleDelay.max,3000);
    assert.equal(kinds.obstacleDelay.wholeNumbers,true);
    for(const absent of ['playerHearts','boss','multiplayer','inventory','modeMix'])assert.equal(kinds[absent],undefined);
    assert.match(prompt,/endless runner cannot also have a finite level count/);
    assert.match(schema.properties.unsupported.description,/engineGameplayCapabilities/);
    assert.equal(schema.properties.assets.minItems,6);assert.equal(schema.properties.assets.maxItems,6);
    assert.equal(schema.properties.reuse.maxItems,0);
    assert.equal(schema.properties.assets.items.properties.addresses.minItems,1);
    assert.equal(schema.properties.assets.items.properties.addresses.maxItems,1);
    assert.ok(prompt.includes('Required empty slots: '+JSON.stringify(requiredGeminiRoles('runner'))));
    return originalPlan(provider,prompt,image,schema);
  };
  const artworkPlan=await art.broker(artInput,'runner-guest');
  assert.equal(artworkPlan.assets.length,6);assert.equal(art.log.length,1);
  assert.deepEqual(artworkPlan.calls.map(c=>c.operation),['plan']);
  assert.equal([...art.holds.values()][0],1,'The known plan response still settles usage');
  assert.equal(gameplayCapabilities('shooter').some(c=>c.kind==='finiteRunner'),false);
  assert.equal(gameplayCapabilities('platformer').find(c=>c.kind==='playerSpeed').max,600);
  // The strict [0] address applies only to a whole new Gemini art brief.
  const partial={...artInput,missing:[{role:'edit',subject:'Replace only the player'}]};
  assert.equal(artPlanSchema(partial,{geminiOnly:true}).properties.assets.items.properties.addresses.minItems,undefined);
  const legacy=artPlanSchema(artInput);
  assert.equal(legacy.properties.assets.minItems,undefined);
  assert.equal(legacy.properties.reuse.maxItems,6);
  assert.equal(legacy.properties.assets.items.properties.addresses.minItems,undefined);

  const shooterRoles=requiredGeminiRoles('shooter',false);
  const shooterInput={...artInput,run:randomUUID(),mode:'shooter',bossEnabled:false,
    slots:Object.fromEntries(shooterRoles.map(slot=>[slot,null]))};
  for(const [alter,expected] of [
    [plan=>({...plan,assets:plan.assets.filter(a=>a.slot!=='cover')}),{missingSlots:['cover'],unresolvedBriefCount:0,plannedComponentCount:5}],
    [plan=>({...plan,assets:plan.assets.map(a=>({...a,addresses:[]}))}),{missingSlots:[],unresolvedBriefCount:1,plannedComponentCount:6}]
  ]){
    const incomplete=fixture({providerNames:['gemini'],geminiOnly:true,planOverride:(_,plan)=>alter(plan)});
    const base=incomplete.providers.json;
    incomplete.providers.json=async(provider,prompt,image,schema)=>{
      assert.equal(schema.properties.assets.minItems,6);
      assert.equal(schema.properties.assets.maxItems,6);
      assert.deepEqual(schema.properties.assets.items.properties.slot.enum,shooterRoles);
      return base(provider,prompt,image,schema);
    };
    await assert.rejects(incomplete.broker(shooterInput,'shooter-guest'),error=>{
      assert.equal(error.status,422);assert.equal(error.code,'art_plan_incomplete');
      assert.deepEqual(error.artPlanDiagnostic,expected);
      assert.equal(JSON.stringify(error).includes(runnerPrompt),false);
      return true;
    });
    assert.equal(incomplete.rows.size,0);
    assert.equal([...incomplete.holds.values()][0],1);
  }

  // Supported capability context never overrides a planner's explicit refusal.
  // Diagnostics name only fixed gameplay kinds and cannot quote reference data.
  for(const [reasons,expected] of [
    [['runner terminable en deux niveaux','PRIVATE_REFERENCE_TEXT'],{reasonCount:2,mentionedGameplayKinds:['finiteRunner','levels'],unclassifiedReasonCount:1}],
    [['caisses et racines'],{reasonCount:1,mentionedGameplayKinds:[],unclassifiedReasonCount:1}],
    [['multiplayer'],{reasonCount:1,mentionedGameplayKinds:['multiplayer'],unclassifiedReasonCount:0}]
  ]){
    const refusal=fixture({providerNames:['gemini'],geminiOnly:true,planOverride:(_,plan)=>({...plan,unsupported:reasons})});
    await assert.rejects(refusal.broker({...artInput,run:randomUUID()},'runner-guest'),error=>{
      assert.equal(error.status,422);assert.equal(error.code,'art_plan_unsupported');
      assert.deepEqual(error.artPlanDiagnostic,expected);
      assert.equal(JSON.stringify(error).includes('PRIVATE_REFERENCE_TEXT'),false);
      return true;
    });
    assert.equal(refusal.rows.size,0,'A rejected plan cannot enter the cache');
    assert.equal([...refusal.holds.values()][0],1,'A rejected known response still settles usage');
    assert.deepEqual(refusal.log,['gemini:plan'],'A refusal must not generate images');
  }
  const artDenied=fixture({providerNames:['gemini'],geminiOnly:true,approved:false});
  await assert.rejects(artDenied.broker(artInput,'runner-guest'),/budget/);
  assert.deepEqual(artDenied.log,[]);
  console.log('PASS gameplay server: real broker, visitor cache, usage receipt, schema, budget and disabled-provider gates; zero network calls.');
  console.log('PASS art/gameplay boundary: runner capabilities, unchanged brief, preserved refusals, private diagnostics and settled usage; zero network calls.');
}finally{globalThis.fetch=previousFetch;}
