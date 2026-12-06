import {contextualArtBrief,applyContextualArtBrief,qualifiedStyleIssues} from '../src/game/assetPipeline/contextArtQuality.js';
import {hybridRoute,generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {premiumCoreSlots,premiumPackRevision} from '../src/game/visualQuality/coherence.js';
import {redrawSourceStyle,styleRedrawEligible,scaleAnimationGeometry,traceRegions} from '../src/game/assetPipeline/sourceStyleRedraw.js';
import {isCatalogWorldPreview,fitCatalogActor} from '../src/game/assetPipeline/catalogWorldPreview.js';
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

test('vector regions preserve transparent holes and source frame indices',()=>{
 const pixels=new Uint8ClampedArray(5*5*4);
 for(let y=1;y<4;y++)for(let x=1;x<4;x++){if(x===2&&y===2)continue;pixels.set([180,80,40,255],(y*5+x)*4);}
 const regions=traceRegions(pixels,5,5);assert.equal(regions.length,1);assert.equal(regions[0].loops.length,2);
 assert.deepEqual(regions[0].rgb,[180,80,40]);
 const frames={frameWidth:32,frameHeight:48,cols:4,rows:2,idleBox:{left:4,top:6,right:28,bottom:48},clips:{run:[0,1,2],idle:[3]},idleFrameIndex:3};
 const f=scaleAnimationGeometry(frames,2);assert.equal(f.width,256);assert.equal(f.height,192);assert.equal(f.frameWidth,64);assert.deepEqual(f.idleBox,{left:8,top:12,right:56,bottom:96});assert.equal(f.clips,frames.clips);
 const fit=(fr)=>{const a={width:fr.frameWidth,body:{setSize(w,h){this.w=w;this.h=h;return this;},setOffset(x,y){this.x=x;this.y=y;}},setFrame(){},setScale(s){this.scale=s},setOrigin(){}};fitCatalogActor(a,fr,64,false,true);return [a.body.w*a.scale,a.body.h*a.scale,a.body.x*a.scale,a.body.y*a.scale]};
 assert.deepEqual(fit(frames),fit(f));
});

function qualifiedGame(family){
 const c=game(family);c.catalogWorldPreview=undefined;
 c.assetMeta.visualQuality={direction:{family,theme:'desert'},coherence:{revision:premiumPackRevision(c.gameType,family),family,mode:c.gameType,view:'side',composition:'immersive',complete:true,backgroundAnchored:true,missing:[]}};
 c.assetMeta.contextArt=contextualArtBrief(c);
 for(const slot of premiumCoreSlots(c.gameType)){c.preloadedImages[slot]={width:128,height:128};c.assetMeta.slots[slot]={provider:'gemini',width:128,height:128,visualQuality:{status:'pass'},motionVerified:true,actionMotionVerified:true,frames:{cols:2,rows:2,frameWidth:64,frameHeight:64}};}
 return c;
}
test('real style quality gate rejects pixel-art source, experimental redraws and missing actors',()=>{
 const c=qualifiedGame('illustrated');
 assert.deepEqual(qualifiedStyleIssues(c),[]);
 for(const slot of ['background_far','floor','player','enemy','boss']){
  const bad={...c,assetMeta:{...c.assetMeta,slots:{...c.assetMeta.slots,[slot]:{...c.assetMeta.slots[slot],medium:'native-pixel-2d'}}}};
  assert.ok(qualifiedStyleIssues(bad).includes(slot));
 }
 const study={...c,assetMeta:{...c.assetMeta,styleStudy:{status:'experimental-not-premium-approved'}}};
 assert.ok(qualifiedStyleIssues(study).includes('experimental-art'));
 assert.equal(isCatalogWorldPreview(study),false);
 const wrong={...c,assetMeta:{...c.assetMeta,contextArt:{...c.assetMeta.contextArt,prompt:'space robot'}}};
 assert.ok(qualifiedStyleIssues(wrong).includes('context-brief'));
});
test('contextual cast is shared across the three styles; no samurai default for African village',()=>{
 const c=game(),briefs=['retro','illustrated','cinematic'].map(f=>contextualArtBrief({...c,artFamily:f,artFamilyChoice:f},c.sourcePrompt));
 assert.deepEqual(briefs[0].cast,briefs[1].cast);assert.deepEqual(briefs[1].cast,briefs[2].cast);
 assert.match(briefs[0].cast.player,/local adventurer/);assert.match(briefs[0].subjects.background_far,/sky at most upper third/);
 assert.notEqual(briefs[1].style,briefs[2].style);
 const d={subjects:{enemy:'zombie',player:'local hero'},styleGuide:{},entities:{enemy:'zombie'}};
 applyContextualArtBrief(d,c,'Village africain avec zombies');assert.match(d.subjects.enemy,/zombie/);
});
test('strict same-game style routes real qualified art and never falls back to local reconstruction',async()=>{
 const base=game(),session=makeStyleSession(base);
 const q=qualifiedGame('illustrated'),calls=[];
 const changed=await resolveStyleVariant(base,'illustrated',{session,strictQuality:true,generate:async(input,prompt)=>{calls.push(prompt);assert.equal(input.contextualArtQuality,true);return q;}});
 assert.equal(changed.artFamily,'illustrated');assert.equal(changed.layoutArray,base.layoutArray);
 await assert.rejects(resolveStyleVariant(changed,'cinematic',{session,strictQuality:true,generate:async()=>{throw Error('Gemini disabled')}}),/disabled/);
 assert.equal(session.variants.has('cinematic'),false);
 assert.equal((await resolveStyleVariant(changed,'retro',{session,strictQuality:true,generate:async()=>{throw Error('cache only')}})).preloadedImages,base.preloadedImages);
 assert.equal(calls.length,1);
});
test('strict router skips unqualified preset packs, looks in exact qualified cache and never calls provider when off',async()=>{
 const base=game('illustrated'),prompt=base.sourcePrompt,calls=[];
 assert.equal(hybridRoute(base,prompt,{universal:true,qualifiedOnly:true,offlinePremium:true,aiEnabled:false}).route,'unavailable');
 await assert.rejects(generateHybridCreator(base,prompt,{universal:true,qualifiedOnly:true,aiEnabled:false,restoreExact:async x=>{calls.push('cache');assert.equal(x.config.contextualArtQuality,true);assert.equal(x.exactOnly,true);return null;},generateHybrid:async()=>{calls.push('paid');throw Error('unexpected')}}),/disabled/);
 assert.deepEqual(calls,['cache']);
 await assert.rejects(generateHybridCreator(base,prompt,{universal:true,qualifiedOnly:true,aiEnabled:true,restoreExact:async()=>null,generateHybrid:async x=>{assert.equal(x.config.contextualArtQuality,true);calls.push('guarded');throw Error('simulated provider');}}),/simulated provider/);
 assert.deepEqual(calls,['cache','guarded']);
});
