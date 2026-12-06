import test from 'node:test';
import assert from 'node:assert/strict';
import {planLibraryFirst,partialVisualSlots,preserveLibraryAssets,audioLibraryPlan} from '../src/game/assetPipeline/libraryFirstResolver.js';
import {generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {universalWorldSlots} from '../src/game/assetPipeline/universalWorldContract.js';
function base(){
 const config={gameType:'runner',artFamily:'retro',artFamilyChoice:'retro',themeKey:'forest',sourcePrompt:'forest trail',runnerFormat:'finite'};
 const slots=universalWorldSlots(config.gameType,config.artFamily);
 config.preloadedImages=Object.fromEntries(slots.map(s=>[s,{width:64,height:64}]));
 config.assetMeta={slots:Object.fromEntries(slots.map(s=>[s,{provider:'catalog',width:64,height:64}])),cost:{imageCalls:0}};
 return config;
}
test('complete library game: no paid provider, audio coverage and zero visual gaps',async()=>{
 const b=base();let calls=0;
 const r=await generateHybridCreator(b,'forest trail',{aiEnabled:true,generateNative:async()=>b,generatePartial:async()=>{calls++;throw Error('paid')},generateHybrid:async()=>{calls++;throw Error('paid')}});
 assert.equal(calls,0);assert.equal(r.assetMeta.assetPlan.route,'library-only');assert.equal(r.assetMeta.assetPlan.visual.missing.length,0);assert.equal(r.assetMeta.assetPlan.audio.effects.jump.source,'legacy');
});
test('explicit missing water and visual improvement schedule only the requested slots',async()=>{
 const b=base();const p=await planLibraryFirst(b,'forest trail with a river and higher quality scenery',{records:[]});
 assert.deepEqual(partialVisualSlots(p),['background_far','surface_water']);
 let request;const out=await generateHybridCreator(b,'forest trail with a river and higher quality scenery',{aiEnabled:true,generateNative:async()=>b,generatePartial:async opt=>{request=opt.slots;return {preloadedImages:Object.fromEntries(request.map(s=>[s,{width:128,height:128}])),meta:Object.fromEntries(request.map(s=>[s,{provider:'gemini'}])),cost:{imageCalls:2}}}});
 assert.deepEqual(request,['background_far','surface_water']);assert.equal(out.preloadedImages.player,b.preloadedImages.player);assert.equal(out.preloadedImages.floor,b.preloadedImages.floor);assert.equal(out.assetMeta.cost.imageCalls,2);
});
test('missing optional detail stays playable if paid AI disabled; explicit upgrade does not silently pass',async()=>{
 const b=base();const r=await generateHybridCreator(b,'forest trail with a river',{generateNative:async()=>b});
 assert.equal(r.assetMeta.assetPlan.route,'library-only-fallback');assert.deepEqual(r.assetMeta.assetPlan.pendingSlots,['surface_water']);
 await assert.rejects(generateHybridCreator(b,'forest trail with higher quality scenery',{generateNative:async()=>b}),/targeted completion/);
 const p=await planLibraryFirst(b,'forest trail without water pools',{records:[]});assert.deepEqual(partialVisualSlots(p),[]);
});
test('qualified contextual asset is reused; wrong world or style is a miss',async()=>{
 const b=base();b.preloadedImages.surface_water={width:64,height:64};b.assetMeta.slots.surface_water={kind:'water',family:'retro',world:'forest',view:'side',tileable:true,width:64,height:64};
 assert.deepEqual(partialVisualSlots(await planLibraryFirst(b,'forest trail with a river',{records:[]})),[]);
 b.assetMeta.slots.surface_water.world='ice';assert.deepEqual(partialVisualSlots(await planLibraryFirst(b,'forest trail with a river',{records:[]})),['surface_water']);
});
test('unrequested patch slots are never merged, invalid patches fail closed',()=>{
 const b=base(),patch={preloadedImages:{background_far:{width:128,height:128},player:{width:128,height:128}},meta:{background_far:{provider:'gemini'},player:{provider:'gemini'}}};
 const out=preserveLibraryAssets(b,patch,['background_far']);assert.equal(out.preloadedImages.player,b.preloadedImages.player);assert.notEqual(out.preloadedImages.background_far,b.preloadedImages.background_far);
 assert.throws(()=>preserveLibraryAssets(b,patch,['floor']),/Missing or invalid/);
});
test('audio gaps are reported, never routed to image generation',()=>{
 const b=base();const plan=audioLibraryPlan(b,[]);
 assert.equal(plan.providerAudioEnabled,false);assert.equal(plan.music.source,'legacy');assert.equal(plan.ambience.source,'procedural');assert.equal(plan.effects.footstep.source,'procedural');assert.equal(plan.missing.length,0);assert.equal(plan.proceduralFallbackEnabled,true);
});
