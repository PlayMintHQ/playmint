import test from 'node:test';
import assert from 'node:assert/strict';
import {requiredActorStages,runRequiredActorStages} from '../src/game/assetPipeline/actorStages.js';
import {recoverJsonRequest,recoveryKeyInput,recoveryEligible} from '../src/game/assetPipeline/requestRecovery.js';

test('actor validation happens before other queued assets in all existing modes',async()=>{
 for(const mode of ['runner','platformer','shooter']){
  const queue=['floor','__props_grid__','player','cover','loot_chest',...(mode==='shooter'?[]:['player_sheet']),...(mode==='runner'?[]:['enemy','boss'])];
  const calls=[];
  await runRequiredActorStages({mode,queue,runSlot:async s=>calls.push(s),validate:async s=>calls.push('verify:'+s.role)});
  assert.deepEqual(queue,['floor','__props_grid__','cover','loot_chest']);
  assert.deepEqual(calls,requiredActorStages(mode).flatMap(s=>[...s.slots,'verify:'+s.role]));
 }
});
test('actor rejection stops all subsequent actor and scenery work without silently downgrading',async()=>{
 const queue=['loot_chest','enemy','boss','player','player_sheet','floor'];
 const calls=[];
 const rejection=Object.assign(new Error('Provider refused'),{kind:'safety'});
 await assert.rejects(runRequiredActorStages({mode:'platformer',queue,runSlot:async s=>calls.push(s),validate:async()=>{throw rejection;}}),e=>e===rejection);
 assert.deepEqual(calls,['player','player_sheet']);
 assert.deepEqual(queue,['loot_chest','enemy','boss','floor']);
});
test('cached actor still goes through validation; cancellation prevents subsequent scheduling',async()=>{
 const calls=[],queue=['floor','enemy','boss'];
 let cancelled=false;
 await assert.rejects(runRequiredActorStages({mode:'shooter',queue,runSlot:async s=>calls.push(s),validate:async s=>{calls.push(s.role);cancelled=true;},cancelled:()=>cancelled}),e=>e.cancelled);
 assert.deepEqual(calls,['player']);
 assert.deepEqual(queue,['floor','enemy','boss']);
 assert.deepEqual(requiredActorStages('rpg-lite'),[]);
});
test('exact QA response recovery does not share results across images or sessions',()=>{
 assert.equal(recoverJsonRequest('qa:player','image',true),true);
 assert.equal(recoverJsonRequest('qa:player','image',false),false);
 assert.equal(recoverJsonRequest('other','image',true),false);
 assert.equal(recoverJsonRequest('design',null),true);
 assert.notEqual(recoveryKeyInput('scope',{image:'a'}),recoveryKeyInput('scope',{image:'b'}));
 assert.notEqual(recoveryKeyInput('scopeA',{image:'a'}),recoveryKeyInput('scopeB',{image:'a'}));
 assert.equal(recoveryEligible({run:'old',expires:1000,uses:0,value:null},'new',500),false);
});
