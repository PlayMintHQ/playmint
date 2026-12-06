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
test('original African village gets both explicitly experimental local styles when exact library artwork is unavailable',async()=>{
 const base=game(),session=makeStyleSession(base);
 const actorSlots=['player','enemy','enemy_chaser','enemy_ranged','boss'];
 for(const slot of actorSlots){base.assetMeta.slots[slot].sourceSha256='a'.repeat(64);base.assetMeta.slots[slot].frames={frameWidth:32,frameHeight:32,cols:2,rows:2,idleBox:{left:2,top:3,right:30,bottom:32},clips:{idle:[0],run:[1,2]},idleFrameIndex:0};}
 assert.ok(styleRedrawEligible(base,'illustrated'));
 assert.equal(styleRedrawEligible({...base,gameType:'shooter'},'illustrated'),false);
 let paints=0,searches=0;
 const options={session,allowStudy:true,generate:async()=>{searches++;throw Error('No matching library artwork');},redraw:(source,family,opt)=>redrawSourceStyle(source,family,{...opt,planner:async()=>({visual:{},audio:{}}),renderer:async(old,meta)=>{paints++;const frames=meta.frames?scaleAnimationGeometry(meta.frames,2):undefined;return {image:{width:frames?.width||old.width,height:frames?.height||old.height},frames};}})};
 const illustrated=await resolveStyleVariant(base,'illustrated',options);
 assert.ok(isCatalogWorldPreview(illustrated));assert.equal(illustrated.assetMeta.styleStudy.status,'experimental-not-premium-approved');assert.equal(illustrated.assetMeta.cost.imageCalls,0);assert.equal(illustrated.layoutArray,base.layoutArray);
 const cinematic=await resolveStyleVariant(illustrated,'cinematic',options);assert.ok(isCatalogWorldPreview(cinematic));assert.equal(cinematic.assetMeta.styleStudy.family,'cinematic');assert.equal(cinematic.assetMeta.slots.player.frames.clips,base.assetMeta.slots.player.frames.clips);
 assert.equal(cinematic.assetMeta.slots.player.frames.frameWidth,64);assert.equal(cinematic.saveRunId,base.saveRunId);
 const back=await resolveStyleVariant(cinematic,'retro',options);assert.equal(back.preloadedImages,base.preloadedImages);
 const again=await resolveStyleVariant(back,'cinematic',options);assert.equal(again.preloadedImages,cinematic.preloadedImages);
 assert.equal(searches,2);assert.equal(paints,Object.keys(base.preloadedImages).length*2);
 assert.equal(base.artFamily,'retro');assert.equal(base.assetMeta.slots.player.frames.frameWidth,32);
});
