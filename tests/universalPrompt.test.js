import test from 'node:test';
import {weaponProfile,actorWeapon,activeProjectilePower,withProjectilePowers,releaseDelay,weaponMuzzle,launchWeaponProjectile,powerEffect,applyPowerStatus,advancePowerStatus,chainTargets,projectileHud,modeProjectileProfile,installWeaponProjectile} from '../src/game/combat/weaponProfiles.js';
import {generateSoundSamples} from '../src/game/audio/proceduralFallback.js';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {defaultCastleCast,nativeHeroRecordOK,castleInteriorSource,nativeEnemyRecordOK} from '../src/game/assetPipeline/nativeAnimationLibrary.js';
import {createHash} from 'node:crypto';
import {nativeSceneryRecipe,selectNativeScenerySources,rankMasonryTiles,castleStructure} from '../src/game/assetPipeline/nativeSceneryComposition.js';
import {nativeBackdropLayout,nativeBackdropEnabled,nativeBackdropX} from '../src/game/visualQuality/nativeBackdropLayout.js';
import {analyzeUniversalPrompt,canComposePrompt,canPreparePrompt,environmentRequests,chooseEnvironmentComponent,openAtlasSceneryPlan} from '../src/game/assetPipeline/universalPrompt.js';
import {composePromptWorld,selectEnvironmentComponents,loadPromptComponents,planSceneryLayout,makeCastleSourcePreview,applyNativeComposition} from '../src/game/assetPipeline/modularPromptWorld.js';
import {generateHybridCreator,hybridRoute} from '../src/game/assetPipeline/hybridCreator.js';
import {universalWorldSlots} from '../src/game/assetPipeline/universalWorldContract.js';
const bank=JSON.parse(readFileSync(new URL('../public/assets/contextual-variants/environment-bank.json',import.meta.url))).records;
const base=(gameType='platformer',artFamilyChoice='retro')=>({gameType,artFamilyChoice,artFamily:artFamilyChoice});
test('original African-village prompt has a real modular route, not a renamed forest',()=>{
 const prompt='Village africain avec monstres',p=analyzeUniversalPrompt(base(),prompt);
 assert.equal(p.world,'sahel-village');assert.equal(p.monsters,true);assert.equal(p.prompt,prompt);
 assert.ok(canComposePrompt(p));assert.equal(hybridRoute(base(),prompt,{universal:true}).route,'modular');
 assert.deepEqual(p.recipe.scenery,['stone hut','baobab tree','acacia tree']);
 assert.equal(hybridRoute(base('shooter'),prompt,{universal:true}).route,'unavailable');
 assert.equal(hybridRoute(base('platformer','cinematic'),prompt,{universal:true,aiEnabled:true}).route,'hybrid');
});
test('bilingual prompt, exact mode/style, independent source categories and no false named-cast substitution',()=>{
 for(const [prompt,world] of [['African village with monsters','sahel-village'],['savane','savanna'],['Pyramides en Egypte','egypt'],['Desert trail','desert'],['Un petit village','rural-village']]){
  const p=analyzeUniversalPrompt(base('runner'),prompt);assert.equal(p.world,world);assert.ok(canComposePrompt(p));
  assert.ok(environmentRequests(p).every(subject=>chooseEnvironmentComponent(bank,subject,prompt)));
 }
 assert.equal(canComposePrompt(analyzeUniversalPrompt(base(),'Village africain avec des zombies')),false);
 assert.equal(canComposePrompt(analyzeUniversalPrompt(base(),'Village africain cyberpunk')),false);
 assert.equal(canComposePrompt(analyzeUniversalPrompt(base(),'Village africain plus réaliste')),false);
 assert.equal(analyzeUniversalPrompt(base('runner','illustrated'),'Shooter in a village cinematic').mode,'runner');
 assert.equal(analyzeUniversalPrompt(base('runner','illustrated'),'Shooter in a village cinematic').family,'illustrated');
 assert.equal(canComposePrompt(analyzeUniversalPrompt(base(),'Un village japonais')),false);
});
test('environment component PNG hashes and native geometry are real',()=>{
 assert.equal(bank.length,38);
 for(const r of bank){const b=Buffer.from(r.png,'base64');assert.equal(b.readUInt32BE(16),16);assert.equal(b.readUInt32BE(20),16);assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256);}
 const p=analyzeUniversalPrompt(base(),'Village africain avec monstres');
 const parts=selectEnvironmentComponents(p,bank);
 assert.ok(parts['stone hut'].length>1);assert.ok(parts['baobab tree'].length>1);
 assert.ok(parts['mud brick'].every(r=>r.subject==='mud brick'));
});
test('modular world attaches independently composed slots, keeps existing animated cast and original prompt',async()=>{
 const cfg=base(),prompt='Village africain avec monstres',p=analyzeUniversalPrompt(cfg,prompt);
 const imgs=Object.fromEntries(universalWorldSlots(cfg.gameType,'retro').map(s=>[s,{width:64,height:64}]));
 imgs.exit={width:64,height:64};
 const slots=Object.fromEntries(Object.keys(imgs).map(s=>[s,{provider:'catalog',width:64,height:64}]));
 const out=await composePromptWorld(cfg,p,{load:async()=>({preloadedImages:imgs,assetMeta:{slots,catalogWorld:{status:'candidate-not-approved'}}}),loadComponents:async()=>bank,renderer:async()=>Object.fromEntries(['background_far','floor','platform','obstacle','exit_exit','exit_finish','exit_boss'].map(s=>[s,{width:128,height:64}])),details:async c=>c});
 assert.equal(out.sourcePrompt,prompt);assert.equal(out.gameType,'platformer');assert.equal(out.artFamily,'retro');assert.equal(out.preloadedImages.player,imgs.player);assert.equal(out.preloadedImages.enemy,imgs.enemy);
 assert.notEqual(out.preloadedImages.background_far,imgs.background_far);assert.equal(out.preloadedImages.exit,undefined);assert.equal(out.assetMeta.slots.exit_exit.world,'sahel');
 assert.equal(out.assetMeta.cost.imageCalls,0);assert.equal(out.assetMeta.universalPrompt.commerciallyApproved,false);
 assert.equal(out.assetMeta.universalPrompt.genericCastReused,true);
});
test('unmatched prompt checks exact cache before any paid provider; disabled AI never called',async()=>{
 const c=base('runner','cinematic'),p='Floating glass kingdom',calls=[];
 await assert.rejects(generateHybridCreator(c,p,{universal:true,restoreExact:async o=>{calls.push('cache');assert.equal(o.exactOnly,true);assert.equal(o.cacheOnlyOverride,true);return null;},generateHybrid:async()=>{calls.push('paid');throw Error('paid')}}),/Gemini is currently disabled/);
 assert.deepEqual(calls,['cache']);
 await assert.rejects(generateHybridCreator(c,p,{universal:true,aiEnabled:true,restoreExact:async()=>{calls.push('cache');return null;},generateHybrid:async o=>{calls.push('paid');assert.equal(o.userPrompt,p);assert.equal(o.config.gameType,'runner');throw Error('provider simulated');}}),/provider simulated/);
 assert.deepEqual(calls,['cache','cache','paid']);
});

test('open-vocabulary source index supports scenery not in the original five recipes',()=>{
 const index=Object.fromEntries(['castle','oak tree','grass tuft','sandstone block','rock pile','fence gate','lighthouse','computer tower'].map(s=>[s,{}]));
 const p=analyzeUniversalPrompt(base(),'Un château avec monstres');
 const open=openAtlasSceneryPlan(p,index);
 assert.ok(canComposePrompt(open));assert.ok(open.recipe.dynamic);assert.ok(open.recipe.scenery.includes('castle'));
 assert.equal(openAtlasSceneryPlan(analyzeUniversalPrompt(base(),'Floating castle'),index),null);
 assert.equal(openAtlasSceneryPlan(analyzeUniversalPrompt(base(),'Computer tower'),index),null);
 assert.ok(openAtlasSceneryPlan(analyzeUniversalPrompt(base(),'Lighthouse at night'),index).recipe.scenery.includes('lighthouse'));
});

test('known recipes also load full atlas subject candidates; curated rows are only fallback',async()=>{
 const p=analyzeUniversalPrompt(base(),'Village africain avec monstres'),calls=[];
 const records=await loadPromptComponents(p,{loadCurated:async()=>bank,loadSubject:async s=>{calls.push(s);return s==='stone hut'?[{id:999,subject:s}]:[];}});
 assert.deepEqual(calls,environmentRequests(p));assert.ok(records.some(r=>r.id===999));
 assert.equal(records.filter(r=>r.subject==='stone hut').length,1);
 assert.ok(records.some(r=>r.subject==='acacia tree'));
});
test('named actors no longer prevent preparation of independent open atlas scenery',()=>{
 const index=Object.fromEntries(['castle','oak tree','grass tuft','sandstone block','rock pile','fence gate'].map(s=>[s,{}]));
 const p=analyzeUniversalPrompt(base(),'A pirate in a castle');
 assert.equal(openAtlasSceneryPlan(p,index),null);
 const open=openAtlasSceneryPlan(p,index,{allowNamedCast:true});
 assert.ok(canPreparePrompt(open));assert.equal(canComposePrompt(open),false);
 assert.deepEqual(open.namedCast,['pirate']);
 assert.equal(open.prompt,p.prompt);
});
test('library review of a castle prepares real scenery without provider or unrelated actor boot',async()=>{
 const cfg=base(),prompt='Explore a medieval castle surrounded by oak trees.';
 const index=Object.fromEntries(['castle','oak tree','grass tuft','sandstone block','rock pile','fence gate'].map(s=>[s,{}]));
 const open=openAtlasSceneryPlan(analyzeUniversalPrompt(cfg,prompt),index,{allowNamedCast:true});
 assert.ok(canPreparePrompt(open));
 const partial={environment:open.world,ready:['background_far','floor'],missing:['player'],preloadedImages:{background_far:{src:'data:image/png;base64,test'}}};
 let paid=0;
 await assert.rejects(generateHybridCreator(cfg,prompt,{universal:true,preparePartial:true,aiEnabled:false,resolveOpen:async()=>open,compose:async(c,p,o)=>{assert.equal(o.prepareOnly,true);return partial;},readAtlasIndex:async()=>({index}),generateHybrid:async()=>{paid++;}}),e=>e.kind==='library-partial'&&e.partialReport.ready.includes('background_far')&&e.partialReport.missing.includes('player'));
 assert.equal(paid,0);
});
test('scenery composition preserves an explicit focal landmark and limits repeated architecture',()=>{
 const subjects=['castle','oak tree','grass tuft'];
 const rows=planSceneryLayout(subjects,'medieval castle');
 assert.deepEqual(rows,planSceneryLayout(subjects,'medieval castle'));
 assert.equal(rows.filter(r=>r.subject==='castle').length,1);
 const castle=rows.find(r=>r.subject==='castle');
 assert.equal(castle.scale,4);
 assert.equal(castle.x+8*castle.scale,256);
 assert.ok(rows.some(r=>r.subject==='oak tree'&&r.layer===0));
 assert.ok(rows.some(r=>r.subject==='oak tree'&&r.layer===3));
 assert.ok(rows.every(r=>subjects.includes(r.subject)));
 assert.ok(rows.length<40);
 assert.ok(rows.every((r,i)=>!i||rows[i-1].layer<=r.layer));
});
test('generic castle cast is selected only when the prompt leaves identities open',()=>{
 const index=Object.fromEntries(['castle','oak tree','grass tuft','sandstone block','rock pile','fence gate'].map(s=>[s,{}]));
 const open=p=>openAtlasSceneryPlan(analyzeUniversalPrompt(base(),p),index,{allowNamedCast:true});
 assert.equal(defaultCastleCast(open('Explore a medieval castle surrounded by oak trees.')),true);
 assert.equal(defaultCastleCast(open('Explore inside a gothic castle.')),true);
 for(const p of ['A pirate in a castle','A knight in a castle','Explore a castle as a princess','Explore a castle without enemies','Explore a castle with zombies','Explore a castle and collect purple crystals'])assert.equal(defaultCastleCast(open(p)),false,p);
 assert.equal(defaultCastleCast({...open('Explore a castle'),family:'illustrated'}),false);
});
test('native hero source has real clips, matching PNG and no fabricated death or walk',()=>{
 const path=new URL('../public/assets/native-animation-library/index.json',import.meta.url);
 if(!existsSync(path))return;
 const data=JSON.parse(readFileSync(path,'utf8'));
 const hero=data.records.find(r=>r.id==='gothic-hero');
 // An unavailable pinned archive remains a miss, never a fake source.
 if(!hero)return;
 assert.ok(nativeHeroRecordOK(hero,'platformer'));assert.ok(nativeHeroRecordOK(hero,'runner'));
 assert.equal(hero.frames.clips.run.length,12);assert.equal(hero.frames.clips.idle.length,4);assert.equal(hero.frames.clips.jump.length,5);assert.equal(hero.frames.clips.attack.length,6);assert.equal(hero.frames.clips.hurt.length,3);
 assert.equal(hero.frames.clips.death,undefined);assert.equal(hero.frames.clips.walk,undefined);
 const bytes=readFileSync(new URL('../public'+hero.url,import.meta.url));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),hero.sha256);
 assert.equal(bytes.readUInt32BE(16),hero.width);assert.equal(bytes.readUInt32BE(20),hero.height);
 assert.equal(nativeHeroRecordOK({...hero,archiveSha256:'bad'},'platformer'),false);
});
test('native castle preview keeps exact scene, chooses generic cast and never qualifies cache',()=>{
 const cfg=base(),prompt='Explore a medieval castle surrounded by oak trees.';
 const index=Object.fromEntries(['castle','oak tree','grass tuft','sandstone block','rock pile','fence gate'].map(s=>[s,{}]));
 const plan=openAtlasSceneryPlan(analyzeUniversalPrompt(cfg,prompt),index,{allowNamedCast:true});
 const f={view:'side',cols:4,rows:2,frameWidth:32,frameHeight:32,clips:{run:[0,1],idle:[2],attack:[3,4],jump:[5,6]},idleBox:{left:4,top:4,right:28,bottom:32}};
 const im={width:128,height:64};
 const m={provider:'catalog',role:'player',medium:'native-pixel-2d',width:128,height:64,frames:f};
 const actors=['player','enemy','enemy_chaser','enemy_ranged','boss'];
 const bg={width:512,height:256};
 const out={...cfg,sourcePrompt:prompt,catalogWorldPreview:'native-mist-forest-v1',dynamicAssetUrls:true,preloadedImages:{background_far:bg,...Object.fromEntries(actors.map(s=>[s,im]))},assetMeta:{universalPrompt:{},slots:{...Object.fromEntries(actors.map(s=>[s,{...m,role:s}]))}}};
 const hero={image:{...im},meta:{...m,subject:'gothic adventurer'}};
 const ef={...f,cols:5,rows:2,clips:{run:[0,1,2],idle:[3],attack:[4,5,6]},idleBox:f.idleBox};
 const cast=Object.fromEntries(Object.entries({enemy:'gothic-hound',enemy_chaser:'gothic-hound',enemy_ranged:'gothic-ghost',boss:'gothic-demon'}).map(([slot,id])=>[slot,{image:{width:160,height:64},meta:{...m,role:slot,width:160,height:64,frames:ef,nativeCastId:id,family:'retro',view:'side',sourceArchiveSha256:'081a88f814d1c38b57a97af3659723bb15ed655e00847fcba0d8c08f4b98757f',sourceSha256:'a'.repeat(64)}}]));
 assert.equal(makeCastleSourcePreview(out,plan,hero,actors,null),null);
 const game=makeCastleSourcePreview(out,plan,hero,actors,null,cast);
 assert.ok(game?.assetMeta.nativeCastPreview.sameArchiveCast);
 assert.equal(game.preloadedImages.enemy,cast.enemy.image);
 assert.equal(makeCastleSourcePreview(out,plan,hero,actors,null,{...cast,boss:null}),null);
 assert.ok(game);assert.equal(game.sourcePrompt,prompt);assert.equal(game.preloadedImages.background_far,bg);assert.equal(game.preloadedImages.player,hero.image);assert.equal(game.autoSaveExempt,true);assert.equal(game.assetMeta.nativeCastPreview.commerciallyApproved,false);assert.ok(game.assetMeta.nativeCastPreview.motionPending.some(x=>x.action==='death'));
 assert.equal(makeCastleSourcePreview(out,plan,hero,[...actors,'collectible'],null,cast),null);
 assert.equal(makeCastleSourcePreview(out,{...plan,namedCast:['pirate']},hero,actors,null,cast),null);
});
test('known backdrop does not authorize an unrelated named enemy or village architecture',()=>{
 assert.equal(hybridRoute(base(),'A forest with goblins',{universal:true}).route,'unavailable');
 assert.equal(hybridRoute(base(),'A forest with goblins',{universal:true,aiEnabled:true}).route,'hybrid');
 assert.equal(hybridRoute(base('platformer','illustrated'),'A medieval village in a forest',{universal:true,offlinePremium:true}).route,'unavailable');
 assert.equal(hybridRoute(base('platformer','retro'),'A samurai crosses a forest and fights a dragon',{universal:true}).route,'native');
});

test('African warrior pursuit separates actor, action and suggested setting; named cast never blocks source preparation',()=>{
 const cfg=base(),p=analyzeUniversalPrompt(cfg,'An african warrior chasing monsters');
 assert.equal(p.regionalHero,true);assert.equal(p.monsters,true);assert.equal(p.action,'pursuit');assert.equal(p.world,'savanna');assert.equal(p.environmentInferred,true);assert.deepEqual(p.namedCast,['warrior']);
 assert.ok(canPreparePrompt(p));assert.equal(canComposePrompt(p),false);
 const fr=analyzeUniversalPrompt(cfg,'Un guerrier africain poursuit des monstres');assert.equal(fr.action,'pursuit');assert.equal(fr.world,p.world);
 assert.equal(analyzeUniversalPrompt(cfg,'An African warrior in a snowy forest').recipe,null);
 assert.equal(analyzeUniversalPrompt(cfg,'An African warrior in a village of the Sahel').environmentInferred,false);
});
test('partial preparation decodes usable terrain and loot independently, without a falsely resolved hero',async()=>{
 const cfg=base(),prompt='An african warrior chasing monsters',p=analyzeUniversalPrompt(cfg,prompt);
 const imgs=Object.fromEntries(universalWorldSlots(cfg.gameType,'retro').map(s=>[s,{width:64,height:64}]));
 const slots=Object.fromEntries(Object.keys(imgs).map(s=>[s,{provider:'catalog',width:64,height:64}]));
 const partial=await composePromptWorld(cfg,p,{prepareOnly:true,load:async()=>({preloadedImages:imgs,assetMeta:{slots,catalogWorld:{status:'candidate-not-approved'}}}),loadComponents:async()=>bank,renderer:async()=>Object.fromEntries(['background_far','floor','platform','obstacle','exit_exit','exit_finish','exit_boss'].map(s=>[s,{width:128,height:64}])),details:async c=>c});
 assert.ok(partial.ready.includes('background_far'));assert.ok(partial.ready.includes('loot_chest'));assert.ok(partial.missing.includes('player'));assert.equal(partial.preloadedImages.player,undefined);assert.equal(partial.preloadedImages.loot_chest,imgs.loot_chest);assert.equal(partial.ready.length+partial.missing.length,universalWorldSlots(cfg.gameType,'retro').length);
 const log=[];
 await assert.rejects(generateHybridCreator(cfg,prompt,{universal:true,preparePartial:true,aiEnabled:false,compose:async(c,p,o)=>{log.push('prepare');assert.equal(o.prepareOnly,true);return partial;},restoreExact:async()=>{log.push('cache');return null;},readAtlasIndex:async()=>({index:{warrior:{count:252}}}),resolveLibraryOnly:async()=>{log.push('qualified');throw Object.assign(Error('no qualified set'),{reusedSlots:[]});},generateHybrid:async()=>{log.push('paid');}}),e=>e.kind==='library-partial'&&e.partialReport.ready.includes('floor')&&e.partialReport.staticActors[0].count===252&&e.partialReport.missing.includes('player'));
 assert.deepEqual(log,['cache','prepare','qualified']);
});

test('native castle scenery uses only exact compatible pinned sources',()=>{
 const plan={family:'retro',view:'side',mode:'platformer',prompt:'Explore a medieval castle surrounded by oak trees.',recipe:{scenery:['castle','oak tree']}};
 assert.equal(nativeSceneryRecipe(plan),'castle-exterior');
 for(const p of [{...plan,family:'illustrated'},{...plan,view:'topdown'},{...plan,prompt:'Explore a castle in a snowy night'},{...plan,prompt:'Explore inside a castle'},{...plan,mixed:true}])assert.equal(nativeSceneryRecipe(p),null);
 const path=new URL('../public/assets/native-source-library/index.json',import.meta.url);
 if(!existsSync(path))return;
 const records=JSON.parse(readFileSync(path,'utf8')).records;
 if(!records.some(r=>r.id.startsWith('gothic:')))return;
 const sources=selectNativeScenerySources(records,plan);
 assert.ok(sources);assert.deepEqual(Object.keys(sources),['sky','mountains','hills','trees','masonry']);
 for(const r of Object.values(sources)){
  const bytes=readFileSync(new URL('../public'+r.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256);
 }
 assert.equal(selectNativeScenerySources(records.filter(r=>r!==sources.masonry),plan),null);
});
test('masonry selection rejects transparent and untextured cells; architecture shares ground baseline',()=>{
 const w=48,h=16,d=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,v=x<16?100:x<32?70+(x+y)%3*25:100;
  d[i]=d[i+1]=d[i+2]=v;d[i+3]=x<32?255:0;
 }
 const rows=rankMasonryTiles(d,w,h);assert.equal(rows.length,1);assert.equal(rows[0].x,16);
 const castle=castleStructure();assert.equal(castle.parts.length,4);assert.equal(castle.parts.filter(p=>p.kind==='tower').length,2);
 assert.ok(castle.parts.every(p=>p.y+p.h===castle.baseline&&p.x>=0&&p.x+p.w<=castle.width));assert.equal(castle.gate.y+castle.gate.h,castle.baseline);
});
test('portrait framing keeps entire castle visible and parallax depths distinct',()=>{
 for(const [w,h] of [[320,720],[360,780],[780,360],[1280,720]]){
  const far=nativeBackdropLayout(w,h,h-100,768,224,'far'),mid=nativeBackdropLayout(w,h,h-100,768,184,'mid'),near=nativeBackdropLayout(w,h,h-100,768,152,'near');
  assert.ok(far.displayHeight<h);assert.equal(far.displayHeight,224*far.scale);assert.ok(224*mid.scale<=w);assert.equal(mid.y,h-100);
  assert.ok(far.speed<mid.speed&&mid.speed<near.speed);
  for(const layout of [far,mid,near])for(const scroll of [0,100,10000,-200]){
    const xs=Array.from({length:layout.copies},(_,i)=>nativeBackdropX(layout,scroll,i));
    assert.ok(xs[0]<=0&&xs.at(-1)+layout.period>=w);
    assert.ok(xs.every((x,i)=>i===0||Math.abs(x-xs[i-1]-layout.period)<1e-6));
  }
  const center=(mid.offset+w/(2*mid.scale));if(w/mid.scale<=768)assert.ok(Math.abs(center-384)<.001);
 }
});
test('layered composition preserves actor frame metadata and is confined to preview side modes',async()=>{
 const frames={frameWidth:32,frameHeight:32},actor={width:64,height:64},slot={provider:'catalog',width:64,height:64,frames};
 const game={gameType:'platformer',artFamily:'retro',preloadedImages:{player:actor},assetMeta:{sourcePreviewOnly:true,slots:{player:slot}}};
 const keys=['background_far','background_mid','background_near','floor','platform'];
 const composition={recipe:'castle-exterior',commerciallyApproved:false,masonryCell:{x:16,y:0,size:16},images:Object.fromEntries(keys.map(s=>[s,{width:96,height:48}])),sourceMeta:Object.fromEntries(keys.map(s=>[s,[{sha256:'source'}]]))};
 const next=await applyNativeComposition(game,composition,{grade:async im=>({...im,graded:true})});
 assert.equal(next.assetMeta.slots.player.frames,frames);assert.equal(next.preloadedImages.player.graded,true);
 assert.equal(next.assetMeta.nativeScenery.gradedActors[0],'player');assert.equal(nativeBackdropEnabled(next,true),true);
 assert.equal(nativeBackdropEnabled(next,false),false);assert.equal(nativeBackdropEnabled({...next,gameType:'shooter'},true),false);
 const other={...game,artFamily:'illustrated'};assert.equal(await applyNativeComposition(other,composition),other); 
});

test('Gothic enemy source candidates are integrity checked, with genuine attack and explicit motion aliases',()=>{
 const path=new URL('../public/assets/native-animation-library/index.json',import.meta.url);
 if(!existsSync(path))return;
 const records=JSON.parse(readFileSync(path,'utf8')).records;
 if(!records.some(r=>r.id==='gothic-hero'))return;
 for(const id of ['gothic-hound','gothic-ghost','gothic-demon']){
  const r=records.find(r=>r.id===id);assert.ok(nativeEnemyRecordOK(r,id),id);
  assert.equal(createHash('sha256').update(readFileSync(new URL('../public'+r.url,import.meta.url))).digest('hex'),r.sha256);
  assert.equal(nativeEnemyRecordOK({...r,archiveSha256:'wrong'},id),false);
  assert.equal(r.motionAliases[id==='gothic-hound'?'attack':'run'],id==='gothic-hound'?'jump':'idle');
 }
});

test('weapon profiles distinguish swords from ranged attacks and require actor animation metadata',()=>{
 const config={assetMeta:{sourcePreviewOnly:true,combatProfiles:{version:1,slots:{player:'sword',enemy_ranged:'spectral',boss:'fire'}},slots:{player:{frames:{clips:{attack:[1,2,3]}}},enemy_ranged:{frames:{clips:{attack:[1,2]}}}}}};
 assert.equal(actorWeapon(config).kind,'melee');
 assert.equal(actorWeapon(config).projectile,undefined);
 assert.equal(actorWeapon(config,'enemy_ranged').projectile,'spectral');
 assert.equal(actorWeapon(config,'boss'),null);
 assert.equal(actorWeapon({assetMeta:{...config.assetMeta,sourcePreviewOnly:false}}),null);
 for(const id of ['bow','crossbow','staff','spectral','fire','firearm']){
  const p=weaponProfile(id);assert.equal(p.kind,'ranged');assert.ok(releaseDelay(p)>0&&releaseDelay(p)<300);assert.ok(p.width>=20);
 }
 assert.equal(weaponProfile('unknown'),null);
 const body={center:{x:50,y:80},halfWidth:12,halfHeight:25};
 const p=weaponProfile('spectral'),right=weaponMuzzle(body,{x:500,y:80},p),left=weaponMuzzle(body,{x:-500,y:80},p);
 assert.ok(right.x>62&&left.x<38);assert.equal(right.y,80);assert.equal(left.y,80);
});
test('weapon-specific local audio is deterministic, distinct and audible',()=>{
 const ctx={family:'retro',theme:'forest',mode:'platformer',seed:'castle'};
 const samples=['swordSlash','biteAttack','bowRelease','magicCast','spectralCast','fireCast'].map(c=>generateSoundSamples('effect',c,ctx));
 for(const s of samples){assert.ok(s.samples.some(x=>Math.abs(x)>.01));assert.equal(s.sampleRate,22050);}
 assert.notDeepEqual(samples[4].samples,samples[5].samples);
});
test('profile projectile renderer gives distinct visible shapes with consistent collision sizing',()=>{
 const calls=[],keys=new Map();
 const scene={textures:{get:k=>keys.get(k),exists:k=>keys.has(k),createCanvas:(k,w,h)=>{const a=[];keys.set(k,{w,h,a});return {context:{fillStyle:'',fillRect(x,y,w,h){a.push([x,y,w,h,this.fillStyle]);}},refresh(){},setFilter(){}};}},audio:{play(c){calls.push(c);}}};
 const body={position:{x:1,y:2},setSize(w,h){this.width=w;this.height=h;},updateFromGameObject(){},prev:{copy(){}},prevFrame:{copy(){}},autoFrame:{copy(){}}};
 const bolt={body,setTexture(k){this.key=k;return this;},setScale(){return this;},setFlipX(){return this;},setDepth(){return this;},fireAt(...args){this.args=args;}};
 for(const id of ['bow','spectral','fire']){const p=weaponProfile(id);assert.ok(launchWeaponProjectile(scene,bolt,p,{x:20,y:20},{x:200,y:20}));assert.equal(bolt.key,'pm-weapon-'+p.projectile);assert.ok(body.width<p.width&&body.height<=p.height);assert.ok(keys.get(bolt.key).a.length>0);}
 assert.equal(keys.size,6);assert.deepEqual(calls,['bowRelease','spectralCast','fireCast']);
 assert.equal(launchWeaponProjectile(scene,bolt,weaponProfile('sword'),{x:0,y:0},{x:1,y:0}),false);
});

test('all preview quest heroes can fire secondary powers without losing their primary weapon',()=>{
 const cfg=withProjectilePowers({gameType:'platformer',themeKey:'forest',assetMeta:{sourcePreviewOnly:true,combatProfiles:{version:1,slots:{player:'sword'}},slots:{player:{frames:{clips:{attack:[1,2,3]}}}}}});
 assert.equal(cfg.actionProjectileEnabled,true);
 assert.equal(actorWeapon(cfg).id,'sword');
 assert.equal(activeProjectilePower(cfg).id,'bladeWave');
 for(const [type,id] of [['power_fire','fire'],['power_ice','ice'],['power_lightning','lightning']]){
  assert.equal(activeProjectilePower(cfg,{effects:{projectile:{type,ms:1000}}}).id,id);
  assert.equal(actorWeapon(cfg).id,'sword');
 }
 assert.equal(activeProjectilePower(cfg,{effects:{projectile:{type:'power_fire',ms:0}}}).id,'bladeWave');
 const unnamed=withProjectilePowers({gameType:'platformer',themeKey:'ice'});
 assert.equal(activeProjectilePower(unnamed).id,'ice');
 assert.equal(activeProjectilePower(unnamed,{effects:{projectile:{type:'power_fire',ms:1}}}).id,'fire');
 const runner=withProjectilePowers({gameType:'runner'});assert.equal(runner.projectilePowersEnabled,false);assert.equal(activeProjectilePower(runner),null);
 const other={gameType:'unsupported'};assert.equal(withProjectilePowers(other),other);
});


test('six elemental powers keep independent, bounded effects and live HUD',()=>{
 const cfg=withProjectilePowers({gameType:'platformer',themeKey:'forest'});
 for(const id of ['fire','ice','lightning','poison','wind','energy']){
  assert.equal(activeProjectilePower(cfg,{effects:{projectile:{type:'power_'+id,ms:1000}}}).id,id);
  const hud=projectileHud(cfg,[{type:'power_'+id,seconds:12}]);assert.equal(hud.id,id);assert.equal(hud.seconds,12);assert.ok(hud.symbol);
  assert.ok(generateSoundSamples('effect',weaponProfile(id).sound,{family:'retro'}).samples.some(x=>Math.abs(x)>.01));
 }
 assert.equal(projectileHud(cfg,[]).seconds,null);
 const enemy={active:true};
 applyPowerStatus(enemy,'fire',0);assert.equal(advancePowerStatus(enemy,599).damage,0);assert.equal(advancePowerStatus(enemy,600).damage,1);
 applyPowerStatus(enemy,'ice',700);assert.equal(advancePowerStatus(enemy,700).slow,.55);
 applyPowerStatus(enemy,'poison',700);assert.equal(advancePowerStatus(enemy,1700).damage,2);
 applyPowerStatus(enemy,'wind',1700,-1);assert.equal(advancePowerStatus(enemy,1750).push,-190);
 assert.equal(advancePowerStatus(enemy,2000).push,0);assert.equal(advancePowerStatus(enemy,2500).slow,1);
 assert.equal(powerEffect('energy').pierce,3);
 const target=x=>({active:true,body:{enable:true,center:{x,y:0}}});
 const near=target(40),next=target(80),far=target(200),blocked=target(10);
 assert.deepEqual(chainTargets({x:0,y:0},[far,next,near,blocked],null,(_,b)=>b.x!==10),[near,next]);
});

test('elemental tuning is shared across art families and adapted to mode pacing',()=>{
 const old={fire:240,ice:410,lightning:560,poison:350,wind:440,energy:490,staff:360};
 for(const [id,speed] of Object.entries(old)){
  const p=weaponProfile(id);assert.equal(p.speed,Math.round(speed*1.30));assert.ok(releaseDelay(p)<=117);assert.equal(p.animated,true);
  for(const mode of ['platformer','shooter','runner']){
   const cfg=withProjectilePowers({gameType:mode,artFamily:'retro'});
   const state={effects:{projectile:{type:'power_fire',ms:20000}}};
   const a=activeProjectilePower(cfg,state);
   for(const family of ['retro','illustrated','cinematic'])assert.deepEqual(activeProjectilePower({...cfg,artFamily:family},state),a);
   if(mode==='runner'){assert.equal(a,null);continue;}
   assert.equal(a.id,'fire');assert.equal(a.speed,mode==='platformer'?312:500);
   assert.equal(releaseDelay(a),mode==='platformer'?117:0);
  }
  assert.equal(modeProjectileProfile(p,'platformer'),p);
 }
 assert.equal(activeProjectilePower(withProjectilePowers({gameType:'shooter'})),null);
 assert.equal(activeProjectilePower(withProjectilePowers({gameType:'runner'})),null);
 assert.equal(activeProjectilePower({gameType:'shooter',projectilePowersEnabled:false},{effects:{projectile:{type:'power_fire',ms:1000}}}),null);
});
test('four cached frames keep identical geometry and change the visible projectile',()=>{
 const keys=new Map();const scene={visualDirection:{family:'retro'},textures:{exists:k=>keys.has(k),createCanvas:(k,w,h)=>{const a=[];keys.set(k,{w,h,a});return{context:{fillStyle:'',fillRect(...args){a.push([...args,this.fillStyle]);}},refresh(){},setFilter(){}};}}};
 for(const id of ['fire','ice','lightning','poison','wind','energy']){
  const p=weaponProfile(id),frames=Array.from({length:4},(_,i)=>installWeaponProjectile(scene,p,i));
  assert.equal(new Set(frames).size,4);
  assert.ok(frames.every(k=>keys.get(k).w===p.width&&keys.get(k).h===p.height));
  assert.notDeepEqual(keys.get(frames[0]).a,keys.get(frames[1]).a);
  assert.equal(installWeaponProjectile(scene,p,2),frames[2]);
 }
});

test('mode review is isolated to exact expanded preview worlds; camera and runner speed stay bounded',async()=>{
 const {reviewMode,reviewArenaZoom,runnerReviewSpeed,vehicleFrames,selectWinterForest}=await import('../src/game/assetPipeline/modePreviewRefinement.js');
 const cfg={gameType:'shooter',autoSaveExempt:true,catalogWorldPreview:'offline-cinematic-v1',assetMeta:{expandedWorld:{id:'cinematic-cybercity'}}};
 assert.equal(reviewMode(cfg),'cyber-arena');
 assert.equal(reviewMode({...cfg,autoSaveExempt:false}),null);
 assert.equal(reviewMode({...cfg,gameType:'platformer'}),null);
 assert.equal(reviewMode({...cfg,gameType:'runner',assetMeta:{expandedWorld:{id:'retro-winter'}}}),'winter-runner');
 assert.equal(reviewArenaZoom(360,720,2000,1500,.5,false),.5);
 assert.ok(reviewArenaZoom(360,720,2000,1500,.5,true)>.8);
 assert.equal(runnerReviewSpeed(350),290);assert.equal(runnerReviewSpeed(100),180);
 const f=vehicleFrames();for(const a of ['run','walk','move','idle','fire','attack','hurt','death'])assert.ok(f.clips[a].every(i=>i>=0&&i<f.cols*f.rows));
 assert.equal(selectWinterForest([]),null);
 const layout=nativeBackdropLayout(360,720,620,768,240,'far',true);
 assert.ok(layout.displayHeight>=620);
});

test('source vehicle integrity and differentiated weapons',async()=>{
 const {previewRecoveryKind,selectWinterLayers}=await import('../src/game/assetPipeline/expandedPreviewRecovery.js');
 const cfg={gameType:'shooter',artFamily:'cinematic',assetMeta:{expandedWorld:{id:'cinematic-cybercity'}}};
 assert.equal(previewRecoveryKind(cfg),'cyber-arena');assert.equal(previewRecoveryKind({...cfg,artFamily:'retro'}),null);
 assert.equal(previewRecoveryKind({...cfg,gameType:'platformer'}),null);
 assert.equal(selectWinterLayers([]),null);
 const shots=['firearm','tankCannon','dronePulse'].map(weaponProfile);
 assert.equal(new Set(shots.map(p=>p.projectile)).size,3);
 assert.ok(shots[1].width>shots[0].width&&shots[1].speed<shots[0].speed);
 for(const [role,pin] of [['heavy','55538623c85efbfc230d85c07027075f06245d06'],['ranged','e714b62eda985620da9bd764431c8cf36564ffce']]){
  const bytes=readFileSync(new URL('../public/assets/visual-quality/arena-'+role+'.png',import.meta.url));
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),pin);
 }
});

test('permanent genre contract covers all declared modes without enabling unimplemented modes',async()=>{
 const {genreContract,auditGenreAssets}=await import('../src/game/modes/genreQuality.js');
 const {gameModes,requirePlayableMode}=await import('../src/game/modes/catalog.js');
 for(const mode of gameModes){
  const c=genreContract(mode.id);assert.ok(c,mode.id);assert.equal(c.view,mode.view);assert.ok(c.roles.length&&c.slots.length&&c.mechanics.length);assert.ok(c.common.includes('no-silent-substitution'));
  if(mode.playable)assert.equal(requirePlayableMode(mode.id),mode);else assert.throws(()=>requirePlayableMode(mode.id));
 }
 assert.equal(genreContract('platformer').id,'action-quest');assert.equal(genreContract('shooter').id,'shooter-arena');
 assert.equal(genreContract('unregistered'),null);
 assert.ok(genreContract('runner').mechanics.includes('independent-collectibles'));
 assert.ok(genreContract('shooter').mechanics.includes('manual-fire'));
 assert.ok(genreContract('platformer').mechanics.includes('boss'));
 const incomplete=auditGenreAssets({gameType:'runner',artFamily:'retro'});
 assert.ok(incomplete.issues.includes('missing:collectible'));assert.equal(incomplete.releaseReady,false);
});
test('runner gaps exceed the visible actor width only when physically reachable, and spawn positions seek safe terrain',async()=>{
 const {runnerGapGeometry,runnerSpawnPosition}=await import('../src/game/modes/genreQuality.js');
 const fit=runnerGapGeometry({speed:290,jump:750,gravity:1800,bodyWidth:40,visualWidth:75,tier:0});
 assert.ok(fit.width>=94&&fit.width<=fit.max);assert.ok(fit.width>75);
 const impossible=runnerGapGeometry({speed:100,jump:400,gravity:1800,bodyWidth:40,visualWidth:75});
 assert.equal(impossible.width,0);assert.equal(impossible.reason,'insufficient-jump-reach');
 assert.equal(runnerSpawnPosition({start:400,limit:1000,step:20,last:440,spacing:100,allows:x=>x>700}),720);
 assert.equal(runnerSpawnPosition({start:400,limit:500,allows:()=>false}),null);
 assert.equal(runnerSpawnPosition({start:400,limit:500,last:500,spacing:80}),null);
});
test('cyber preview refuses a blurred or mixed actor set and requires full animation geometry',async()=>{
 const {coherentArenaCast,attachGenreQuality}=await import('../src/game/modes/genreQuality.js');
 const {vehicleFrames}=await import('../src/game/assetPipeline/modePreviewRefinement.js');
 const f=vehicleFrames();assert.equal(f.frameWidth,192);assert.equal(f.frameHeight,192);
 const roles=['player','enemy','enemy_chaser','enemy_ranged','boss'];
 const slots=Object.fromEntries(roles.map(role=>[role,{family:'cinematic',view:'topdown',artSetId:'cyber-hd',width:768,height:768,frames:f}]));
 const preloadedImages=Object.fromEntries(roles.map(role=>[role,{width:768,height:768}]));
 const cfg={gameType:'shooter',artFamily:'cinematic',preloadedImages,assetMeta:{modeReview:'cyber-arena',slots}};
 assert.equal(coherentArenaCast(cfg),true);
 assert.equal(attachGenreQuality(cfg).assetMeta.genreQuality.releaseReady,false);
 const broken={...cfg,assetMeta:{...cfg.assetMeta,slots:{...slots,enemy:{...slots.enemy,artSetId:'unrelated'}}}};
 assert.equal(coherentArenaCast(broken),false);assert.throws(()=>attachGenreQuality(broken),/mixed visual substitution/);
 const blur={...cfg,assetMeta:{...cfg.assetMeta,slots:{...slots,player:{...slots.player,frames:{...f,idleBox:{left:53,right:77,top:52,bottom:83}}}}}};
 assert.equal(coherentArenaCast(blur),false);
});
