import test from 'node:test';
import assert from 'node:assert/strict';
import {hybridRoute,generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {premiumCoreSlots} from '../src/game/visualQuality/coherence.js';
test('the three styles and modes route arbitrary themes to the hybrid pipeline; native match is free',()=>{
 for(const gameType of ['runner','platformer','shooter'])for(const family of ['retro','illustrated','cinematic']){
  const c={gameType,artFamilyChoice:family};
  assert.equal(hybridRoute(c,'A space station',{aiEnabled:true}).route,'hybrid');
  assert.equal(hybridRoute(c,'Tokyo cyberpunk',{aiEnabled:false}).route,'unavailable');
  assert.equal(hybridRoute(c,'A misty forest',{aiEnabled:true}).route,family==='retro'?'native':'hybrid');
 }
});
test('hybrid forwards exact prompt and mode, keeps selected style, and refuses static or missing chest',async()=>{
 const config={gameType:'runner',artFamilyChoice:'cinematic'};
 const prompt='A runner on an alien planet';
 let calls=0;
 const images=Object.fromEntries([...premiumCoreSlots('runner'),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
 const generateHybrid=async options=>{calls++;assert.equal(options.userPrompt,prompt);assert.equal(options.config.gameType,'runner');assert.equal(options.config.artFamily,'cinematic');return {config:{...options.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}}};};
 const result=await generateHybridCreator(config,prompt,{aiEnabled:true,generateHybrid});
 assert.equal(result.loot.chests,true);assert.equal(result.sourcePrompt,prompt);assert.equal(calls,1);
 await assert.rejects(generateHybridCreator(config,prompt,{aiEnabled:true,generateHybrid:async()=>({staticBoot:true})}),/incomplete/);
 await assert.rejects(generateHybridCreator(config,prompt,{aiEnabled:false,generateHybrid}),/Library-only mode is active/);
 assert.equal(calls,1);
});
test('native hit never calls paid generator',async()=>{
 const config={gameType:'runner',artFamilyChoice:'retro'};
 const result=await generateHybridCreator(config,'A forest trail',{aiEnabled:true,generateNative:async()=>({native:true}),generateHybrid:async()=>{throw Error('unexpected paid call')}});
 assert.deepEqual(result,{native:true});
});

test('free creation does not launch a curated example even when the words match it',async()=>{
 for(const gameType of ['runner','platformer','shooter'])for(const family of ['retro','illustrated','cinematic']){
  const config={gameType,artFamilyChoice:family};
  const prompt='A forest trail';
  const images=Object.fromEntries([...premiumCoreSlots(gameType),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
  const result=await generateHybridCreator(config,prompt,{openCreation:true,aiEnabled:true,generateNative:async()=>{throw Error('Unexpected curated game')},generateHybrid:async options=>{
   assert.equal(options.userPrompt,prompt);assert.equal(options.config.gameType,gameType);assert.equal(options.config.artFamily,family);
   return {config:{...options.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}}};
  }});
  assert.equal(result.sourcePrompt,prompt);assert.equal(result.gameType,gameType);assert.equal(result.artFamily,family);
 }
});


test('a qualified zero-cost library probe is committed before any paid generation in all three modes',async()=>{
 for(const gameType of ['runner','platformer','shooter']){
  const prompt='A forest world with crystal lanterns';
  const config={gameType,artFamilyChoice:'retro',sourcePrompt:prompt};
  const images=Object.fromEntries([...premiumCoreSlots(gameType),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
  const calls=[];
  const result=await generateHybridCreator(config,prompt,{openCreation:true,universal:true,aiEnabled:true,
   resolveLibraryOnly:async opts=>{calls.push('probe');assert.equal(opts.libraryProbe,true);assert.equal(opts.libraryOnly,true);assert.equal(opts.userPrompt,prompt);return {config:{...opts.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}},commitLibraryProbe:async()=>{calls.push('commit')}};},
   generateHybrid:async()=>{throw Error('Unexpected paid generation');},
   plan:async()=>({visual:{complete:true,qualityOk:true,missing:[],details:[],pendingAnimatedOrReward:[]}})
  });
  assert.equal(result.assetMeta.assetPlan.route,'library-cache-slots');
  assert.equal(result.gameType,gameType);assert.equal(result.sourcePrompt,prompt);
  assert.deepEqual(calls,['probe','commit']);
 }
});
test('unqualified library probes are not committed and paid failure retains the budget reason',async()=>{
 const prompt='An underwater city with jellyfish';
 const config={gameType:'runner',artFamilyChoice:'retro',sourcePrompt:prompt};
 const images=Object.fromEntries([...premiumCoreSlots('runner'),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
 let commits=0,paid=0;
 await assert.rejects(generateHybridCreator(config,prompt,{openCreation:true,universal:true,aiEnabled:true,
  resolveLibraryOnly:async opts=>({config:{...opts.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}},commitLibraryProbe:async()=>{commits++}}),
  plan:async()=>({visual:{complete:false,qualityOk:true,missing:['player'],reused:['floor']}}),
  generateHybrid:async()=>{paid++;return {staticBoot:true,failureKind:'budget-limit'};}
 }),e=>e.kind==='budget-limit'&&e.libraryMiss?.missingSlots?.includes('player'));
 assert.equal(commits,0);assert.equal(paid,1);
});
test('cancellation of a free library probe never starts the paid generator',async()=>{
 const token={cancelled:false};let paid=0;
 await assert.rejects(generateHybridCreator({gameType:'shooter',artFamilyChoice:'retro'},'A city',{openCreation:true,universal:true,aiEnabled:true,cancelToken:token,
  resolveLibraryOnly:async()=>{token.cancelled=true;return null;},
  generateHybrid:async()=>{paid++;return null;}
 }),e=>e.cancelled===true);
 assert.equal(paid,0);
});
