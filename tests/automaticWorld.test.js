import test from 'node:test';
import assert from 'node:assert/strict';
import {automaticWorldOptions,automaticWorldOrder,generateAutomaticWorld} from '../src/game/assetPipeline/automaticWorld.js';

const modes={standard:'runner',action_quest:'platformer',shooter_arena:'shooter'};
for(const [mode,gameType] of Object.entries(modes))for(const style of ['retro','illustrated','cinematic']){
 test('blank prompt automatic creation '+mode+' '+style,async()=>{
  const pool=automaticWorldOptions(mode,style);
  assert.ok(pool.length>=2);
  assert.ok(pool.every(x=>x.family===style&&x.gameType===gameType&&x.prompt));
  const first=automaticWorldOrder(mode,style,{random:()=>0})[0];
  const next=automaticWorldOrder(mode,style,{random:()=>0,recent:first.world||'base-'+first.family})[0];
  assert.notEqual(first,next);
  let count=0;
  const loader=async(config,prompt,{overrides})=>{
   count++;assert.equal(config.gameType,gameType);assert.equal(config.artFamilyChoice,style);assert.ok(prompt);assert.equal(overrides.levelCount,3);
   return {...config,artFamily:style,preloadedImages:{player:{},background_far:{}},assetMeta:{catalogWorld:{status:'candidate-not-approved'}}};
  };
  const result=await generateAutomaticWorld({mode,style,random:()=>0,overrides:{levelCount:3},buildConfig:async(prompt,key)=>{assert.equal(key,mode);assert.ok(prompt);return {gameType};},loadNative:loader,loadPainted:loader,loadExpanded:loader});
  assert.equal(count,1);assert.equal(result.artFamily,style);assert.equal(result.gameType,gameType);assert.equal(result.assetMeta.automaticCreation.source,'library');assert.ok(result.layoutSeed);assert.equal(result.autoSaveExempt,true);
 });
}
test('automatic creation tries another compatible world on missing artwork but not after cancellation',async()=>{
 let calls=0;
 const loader=async(config)=>{if(++calls===1)throw Error('missing asset');return {...config,artFamily:'retro',preloadedImages:{player:{},background_far:{}}}};
 const options={mode:'standard',style:'retro',buildConfig:async()=>({gameType:'runner'}),loadNative:loader,loadExpanded:loader,random:()=>0};
 await generateAutomaticWorld(options);assert.equal(calls,2);
 await assert.rejects(generateAutomaticWorld({...options,cancelToken:{cancelled:true}}),e=>e.cancelled===true);assert.equal(calls,2);
});


import {resolveCreationInput,automaticPromptOptions,chooseAutomaticPrompt} from '../src/game/assetPipeline/automaticWorld.js';
for(const mode of Object.keys(modes))for(const style of ['retro','illustrated','cinematic']){
 test('AI-enabled automatic and explicit creation share the same hybrid prompt route '+mode+' '+style,()=>{
  const base={mode,style,useNativeCatalog:true,aiEnabled:true};
  const pool=automaticPromptOptions(mode);
  assert.ok(pool.length>3);
  const a=chooseAutomaticPrompt(mode,style,{random:()=>0});
  assert.notEqual(chooseAutomaticPrompt(mode,style,{random:()=>0,recent:[a.id]}).id,a.id);
  const automatic=resolveCreationInput('',{...base,pick:()=>a});
  assert.deepEqual(automatic,{text:a.prompt,automatic:a.id,route:'prompt'});
  const userPrompt='Un renard violet dans une cité de verre, avec un manteau rouge';
  assert.deepEqual(resolveCreationInput(userPrompt,base),{text:userPrompt,automatic:null,route:'prompt'});
  assert.equal(resolveCreationInput('',{...base,cacheOnly:true}).route,'library');
  assert.equal(resolveCreationInput('',{...base,aiEnabled:false}).route,'library');
  assert.equal(resolveCreationInput(userPrompt,{...base,cacheOnly:true}).text,userPrompt);
 });
}

test('new automatic combat-mode concepts define original characters, preserve mode and never rewrite explicit input',()=>{
 for(const mode of ['action_quest','shooter_arena']){
  const pool=automaticPromptOptions(mode);
  assert.ok(pool.length>=6);
  assert.equal(new Set(pool.map(w=>w.id)).size,pool.length);
  for(const w of pool){
   assert.match(w.prompt,/original fictional arcade game/);
   assert.match(w.prompt,/Player: .+\. Opponents: .+\. Final guardian: /);
   assert.match(w.prompt,/family-friendly game artwork/);
  }
  const opts={mode,style:'illustrated',useNativeCatalog:true,aiEnabled:true,pick:()=>pool[0]};
  assert.equal(resolveCreationInput('',opts).text,pool[0].prompt);
  assert.deepEqual(resolveCreationInput('My original custom adventure',opts),{text:'My original custom adventure',automatic:null,route:'prompt'});
 }
});

test('library-first preview does not invoke an AI prompt picker; explicit input remains authoritative',()=>{
 for(const mode of Object.keys(modes))for(const style of ['retro','illustrated','cinematic']){
  const opts={mode,style,useNativeCatalog:true,aiEnabled:true,preferLibrary:true,pick:()=>{throw Error('unexpected automatic AI prompt');}};
  assert.deepEqual(resolveCreationInput('   ',opts),{text:'',automatic:null,route:'library'});
  assert.deepEqual(resolveCreationInput('Custom original game',opts),{text:'Custom original game',automatic:null,route:'prompt'});
 }
});
