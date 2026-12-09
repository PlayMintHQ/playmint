import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {universalWorldSlots,planUniversalWorld,CHEST_SLOTS} from '../src/game/assetPipeline/universalWorldContract.js';
import {chestReward,canPlaceChest,markChestOpened} from '../src/game/loot/chests.js';
import {items,setEffect,ageEffects} from '../src/game/loot/rules.js';
import {planQuestRouteLoot} from '../src/game/loot/questRoute.js';
import {catalogSlotSpecs} from '../src/game/assetPipeline/catalogWorldPreview.js';
test('all live modes and styles require both chest states plus existing loot',()=>{
 for(const mode of ['runner','platformer','shooter'])for(const family of ['retro','illustrated','cinematic']){
  const required=universalWorldSlots(mode,family);for(const slot of CHEST_SLOTS)assert.ok(required.includes(slot));
  for(const [type,def] of Object.entries(items))if(type!=='chest'&&def.modes.includes(mode))assert.equal(required.includes('loot_'+type),def.localArt!==true);
  assert.equal(planUniversalWorld({mode,family,prompt:'space'}).complete,false);
 }
});
test('native variants contain distinct closed/open PNGs and reject missing chest',()=>{
 const root=new URL('../public/assets/catalog-native-forest/',import.meta.url);
 const manifest=JSON.parse(readFileSync(new URL('manifest.json',root))),world=JSON.parse(readFileSync(new URL('world-assets.json',root)));
 for(const mode of ['runner','platformer','shooter'])for(const variant of ['mistwood','forest-road']){
  const specs=catalogSlotSpecs(manifest,mode,variant);assert.notEqual(specs.loot_chest.sha256,specs.loot_chest_open.sha256);
  for(const slot of CHEST_SLOTS){const rec=specs[slot];assert.equal(createHash('sha256').update(Buffer.from(world[rec.path],'base64')).digest('hex'),rec.sha256);}
 }
 const bad=structuredClone(manifest);delete bad.modes.runner.loot_chest_open;assert.throws(()=>catalogSlotSpecs(bad,'runner'));
});
test('chest reward is legal, never an unusable heal or duplicate shield',()=>{
 for(const mode of ['runner','platformer','shooter'])for(const hearts of [1,3])for(const shield of [true,false])for(const sample of [0,.3,.6,.99]){
  const type=chestReward({mode,hearts,maxHearts:3,shield,random:()=>sample});assert.ok(items[type].modes.includes(mode));assert.notEqual(type,'chest');if(hearts===3)assert.notEqual(type,'heart');if(shield)assert.notEqual(type,'shield');
 }
});
test('one chest per stage and one-shot opening',()=>{
 assert.equal(canPlaceChest({enabled:true,placed:false,mode:'runner',attempt:4}),true);
 assert.equal(canPlaceChest({enabled:true,placed:false,mode:'runner',attempt:3}),false);
 assert.equal(canPlaceChest({enabled:true,placed:true,mode:'runner',attempt:4}),false);
 const p={active:true,lootType:'chest'};assert.equal(markChestOpened(p),true);assert.equal(markChestOpened(p),false);
});
test('quest chest on reachable lane, existing route unchanged by default',()=>{
 const opts={lanes:[{left:0,right:1000,y:500}],startX:0,endX:1000,stage:1};
 assert.equal(planQuestRouteLoot(opts).length,3);const rewards=planQuestRouteLoot({...opts,chests:true});
 assert.equal(rewards.length,4);assert.equal(rewards.filter(r=>r.type==='chest').length,1);assert.ok(rewards.every(r=>r.y===479));
});

test('local elemental rewards use independent slot, replace each other, expire and appear on reachable quest lanes',()=>{
 const state={shield:false,effects:{}};
 setEffect(state,'melee');setEffect(state,'power_fire');
 assert.equal(state.effects.weapon.type,'melee');assert.equal(state.effects.projectile.type,'power_fire');
 setEffect(state,'power_ice');assert.equal(state.effects.projectile.type,'power_ice');assert.equal(state.effects.weapon.type,'melee');
 assert.deepEqual(ageEffects(state,15000),['melee']);assert.equal(state.effects.projectile.ms,5000);
 assert.deepEqual(ageEffects(state,5000),['power_ice']);assert.equal(state.effects.projectile,undefined);
 const opts={lanes:[{left:0,right:1000,y:500}],startX:0,endX:1000,stage:1,powers:true};
 const rewards=planQuestRouteLoot(opts);assert.ok(rewards.some(x=>x.type==='power_fire'));assert.ok(rewards.some(x=>x.type==='power_ice'));
 assert.ok(rewards.every(x=>x.y===479));assert.equal(planQuestRouteLoot({...opts,powers:false}).filter(x=>x.type.startsWith('power_')).length,0);
});

import {authoredChestPair,genericRewardAllowed,sourceRewardWorld,resolveUnifiedSourceSlots,nativeChestWorlds} from '../src/game/assetPipeline/unifiedSourceLibrary.js';
test('authored chest material pairs are selected together only in matching Retro worlds',async()=>{
 const slots=['loot_chest','loot_chest_open'],world='ocean';
 const records=Object.fromEntries(slots.map((slot,i)=>[slot,{path:slot+'.png',sha256:String(i+1).repeat(64),origin:'original-pixel-art',artReview:'pending',family:'retro',world,role:slot,view:'neutral',medium:'native-pixel-2d',width:24,height:24,pairId:'original-chest-v2-'+world}]));
 const pack={records,specs:{},assets:Object.fromEntries(slots.map(s=>[s+'.png','test'])),chestVariants:{[world]:Object.fromEntries(slots.map(s=>[s,s]))},key:'native'};
 assert.equal(Object.keys(authoredChestPair(pack,world)).length,2);
 assert.equal(authoredChestPair(pack,'future'),null);
 assert.equal(authoredChestPair({...pack,records:{...records,loot_chest_open:{...records.loot_chest_open,pairId:'different'}}},world),null);
 assert.equal(genericRewardAllowed('loot_chest','A diver collects coins'),true);
 for(const p of ['golden treasure chest','coffre en or','a treasure box','a sarcophagus','custom rewards'])assert.equal(genericRewardAllowed('loot_chest',p),false,p);
 assert.ok(nativeChestWorlds.every(w=>sourceRewardWorld('retro',w)));
 assert.equal(sourceRewardWorld('cinematic','ocean'),false);
 const opts={config:{gameType:'runner',themeKey:'default'},direction:{family:'retro',view:'side'},prompt:'Underwater adventure',requested:slots,loadNeutral:async()=>pack,decoder:async()=>({width:24,height:24}),scaleIcon:async(i,f)=>({width:i.width*f,height:i.height*f}),variantRecords:[]};
 const result=await resolveUnifiedSourceSlots(opts);
 assert.deepEqual(result.reused,slots);assert.equal(result.meta.loot_chest.librarySource.pairId,'original-chest-v2-ocean');
 assert.equal(result.meta.loot_chest.previewSourceOnly,true);
 assert.deepEqual((await resolveUnifiedSourceSlots({...opts,prompt:'Underwater adventure with a golden chest'})).reused,[]);
 assert.deepEqual((await resolveUnifiedSourceSlots({...opts,occupied:['loot_chest']})).reused,[]);
});
