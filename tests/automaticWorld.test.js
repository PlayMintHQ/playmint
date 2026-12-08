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
