import test from 'node:test';
import assert from 'node:assert/strict';
import {makeStyleSession,sameStyleSession,resolveStyleVariant,validateStyleVariant} from '../src/game/assetPipeline/styleVariants.js';
import {universalWorldSlots} from '../src/game/assetPipeline/universalWorldContract.js';
import {NATIVE_WORLD_KEY,OFFLINE_WORLD_KEYS} from '../src/game/assetPipeline/catalogWorldPreview.js';
function game(family='retro'){
 const slots=universalWorldSlots('platformer',family),key=family==='retro'?NATIVE_WORLD_KEY:OFFLINE_WORLD_KEYS[family];
 const imgs=Object.fromEntries(slots.map(s=>[s,{width:64,height:64}]));
 const meta=Object.fromEntries(slots.map(s=>[s,{width:64,height:64,provider:'catalog',variantSubject:s+' same identity'}]));
 return {gameType:'platformer',themeKey:'desert',sourcePrompt:'Village africain avec monstres',artFamily:family,artFamilyChoice:family,preloadedImages:imgs,dynamicAssetUrls:true,catalogWorldPreview:key,assetMeta:{slots:meta,catalogWorld:{status:'candidate-not-approved'},bossDesign:{name:'Original guardian'}},saveRunId:'one',autoSaveExempt:true,gameName:'My village',difficulty:8,layoutSeed:'same layout',layoutArray:[{x:500,y:100}],progression:{levels:3,bossEnabled:true},terrain:{kind:'lava'},playerSpeed:450};
}
test('in-game style uses original prompt, keeps mode, game settings, layout and identity, caches the variants',async()=>{
 const base=game(),session=makeStyleSession(base);let calls=0;
 const painted=game('illustrated');painted.gameName='Unwanted name';painted.layoutSeed='new seed';painted.difficulty=2;painted.assetMeta.bossDesign={name:'Different name'};
 const changed=await resolveStyleVariant(base,'illustrated',{session,generate:async(input,prompt)=>{calls++;assert.equal(prompt,base.sourcePrompt);assert.equal(input.gameType,base.gameType);assert.equal(input.artFamilyChoice,'illustrated');assert.equal(input.preloadedImages,undefined);return painted;}});
 assert.equal(changed.artFamily,'illustrated');assert.equal(changed.preloadedImages,painted.preloadedImages);
 for(const k of ['sourcePrompt','gameType','gameName','layoutSeed','layoutArray','difficulty','progression','terrain','saveRunId','playerSpeed'])assert.equal(changed[k],base[k],k);
 assert.equal(changed.assetMeta.bossDesign,base.assetMeta.bossDesign);
 assert.ok(sameStyleSession(session,changed));
 const back=await resolveStyleVariant(changed,'retro',{session,generate:async()=>{throw Error('must use cache')}});
 assert.equal(back.preloadedImages,base.preloadedImages);
 const again=await resolveStyleVariant({...back,difficulty:4},'illustrated',{session,generate:async()=>{throw Error('must use cache')}});
 assert.equal(again.difficulty,4);assert.equal(calls,1);
 assert.equal(sameStyleSession(session,{...again,sourcePrompt:'another game'}),false);
});
test('refuse wrong world, changed actor, wrong style or incomplete art; no current game mutation',async()=>{
 const base=game(),session=makeStyleSession(base);
 const variants=[{...game('illustrated'),themeKey:'space'},{...game('retro')},{...game('illustrated'),sourcePrompt:'forest'}];
 for(const v of variants)assert.throws(()=>validateStyleVariant(base,v,'illustrated'));
 const wrong=game('illustrated');wrong.assetMeta.slots.player.variantSubject='unrelated robot';
 await assert.rejects(resolveStyleVariant(base,'illustrated',{session,generate:async()=>wrong}),/verified equivalent/);
 const missing=game('illustrated');delete missing.preloadedImages.floor;
 assert.throws(()=>validateStyleVariant(base,missing,'illustrated'),/missing artwork/);
 assert.equal(session.variants.size,1);assert.equal(base.artFamily,'retro');
});
test('provider failure and cancellation keep the original style; no cached partial result',async()=>{
 const base=game(),session=makeStyleSession(base);
 await assert.rejects(resolveStyleVariant(base,'cinematic',{session,generate:async()=>{throw Error('Gemini is currently disabled')}}),/disabled/);
 const token={cancelled:false};
 await assert.rejects(resolveStyleVariant(base,'cinematic',{session,cancelToken:token,generate:async()=>{token.cancelled=true;return game('cinematic')}}),/Cancelled/);
 assert.equal(session.variants.size,1);
});
