import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseLibraryRecipe,makeDecodedAssetCache,buildLibraryLabGame,assertLibraryLabGame,isMatchingLabReady,resolveLibraryFirstCreation} from '../src/game/assetPipeline/visualEngineLab.js';
const recipe={gameType:'platformer',family:'retro',prompt:'A samurai crosses a misty forest.',label:'Quest'};
const config={gameType:'platformer'};
const image={width:64,height:64};
const frames={cols:2,rows:2,frameWidth:32,frameHeight:32};
const game={gameType:'platformer',artFamily:'retro',sourcePrompt:recipe.prompt,autoSaveExempt:true,catalogWorldPreview:'native',preloadedImages:{player:image,enemy:image,boss:image,background_far:image,floor:image},assetMeta:{slots:{player:{frames},enemy:{frames},boss:{frames}},cost:{estUsd:0,imageCalls:0,visionCalls:0}}};
test('exact recipe selection binds mode, family, wording and refuses mixed or missing content',()=>{
 assert.equal(chooseLibraryRecipe({mode:'platformer',family:'retro',prompt:recipe.prompt,recipes:[recipe]}),recipe);
 for(const [mode,family,prompt] of [['runner','retro',recipe.prompt],['platformer','illustrated',recipe.prompt],['platformer','retro','Samurai in African City'],['platformer','retro',recipe.prompt+' with spiders']])assert.equal(chooseLibraryRecipe({mode,family,prompt,recipes:[recipe]}),null);
});
test('hash-keyed decoded assets are reused across recipes and cache remains bounded',async()=>{
 const c=makeDecodedAssetCache({maxBytes:32,maxEntries:2});let calls=0;
 const r=h=>c.resolve({hash:h.repeat(64),width:2,height:2},async()=>{calls++;return {width:2,height:2};});
 const first=await r('a');assert.equal(await r('a'),first);await r('b');await r('c');assert.equal(c.stats().bytes,32);await r('a');assert.equal(calls,4);assert.equal(c.stats().entries,2);
 await assert.rejects(c.resolve({hash:'unverified',width:2,height:2},async()=>({width:2,height:2})));
 await assert.rejects(c.resolve({hash:'d'.repeat(64),width:2,height:2},async()=>({width:3,height:2})));
});
test('real recipe loader is called only on exact match; unsupported input never boots',async()=>{
 let calls=0;const options={config,family:'retro',recipes:[recipe],loaders:{native:async()=>{calls++;return game;}}};
 const result=await buildLibraryLabGame({...options,prompt:recipe.prompt});
 assert.equal(result.assetMeta.visualEngineLab.route,'exact-recipe');assert.equal(calls,1);
 await assert.rejects(buildLibraryLabGame({...options,prompt:'Samurai in African City'}),{kind:'library-unavailable'});
 assert.equal(calls,1);
});
test('missing atlas, wrong mode or nonzero provider spend cannot pass',()=>{
 const opts={mode:'platformer',family:'retro',prompt:recipe.prompt};
 assert.throws(()=>assertLibraryLabGame({...game,preloadedImages:{...game.preloadedImages,boss:null}},opts));
 assert.throws(()=>assertLibraryLabGame({...game,gameType:'runner'},opts));
 assert.throws(()=>assertLibraryLabGame({...game,assetMeta:{...game.assetMeta,cost:{estUsd:.01,imageCalls:1,visionCalls:0}}},opts));
});

test('only the current fully created lab scene may finish the transition',()=>{
 assert.equal(isMatchingLabReady('boot-new',{bootId:'boot-new',verified:true}),true);
 for(const detail of [undefined,{}, {bootId:'boot-old',verified:true},{bootId:'boot-new',verified:false}])assert.equal(isMatchingLabReady('boot-new',detail),false);
 assert.equal(isMatchingLabReady(null,{bootId:null,verified:true}),false);
});
test('a city recipe invokes the component composer rather than the old pack loader',async()=>{
 const city={...recipe,composer:'sahel-market-v1',prompt:'Samurai in African City'};
 const result=await buildLibraryLabGame({config,prompt:city.prompt,family:'retro',recipes:[city],loaders:{native:()=>{throw Error('wrong route');},compose:async()=>({...game,sourcePrompt:city.prompt,quickStartWorld:'old'})}});
 assert.equal(result.assetMeta.visualEngineLab.route,'component-composition');
 assert.equal(result.quickStartWorld,null);
 assert.equal(result.sourcePrompt,city.prompt);
});

test('arbitrary prompts reach slot resolver and never substitute an unrelated game',async()=>{
 const prompt='Space world aliens';let called=0;
 const options={config,family:'retro',prompt,recipes:[recipe],loadRecipe:async()=>{throw Error('wrong route');},resolveSlots:async()=>{called++;return {...game,sourcePrompt:prompt,dynamicAssetUrls:true};}};
 const result=await resolveLibraryFirstCreation(options);assert.equal(called,1);assert.equal(result.sourcePrompt,prompt);assert.equal(result.autoSaveExempt,true);
 await assert.rejects(resolveLibraryFirstCreation({...options,resolveSlots:async()=>({...game,sourcePrompt:'forest',dynamicAssetUrls:true})}));
 await assert.rejects(resolveLibraryFirstCreation({...options,resolveSlots:async()=>({...game,sourcePrompt:prompt,dynamicAssetUrls:null})}));
});
