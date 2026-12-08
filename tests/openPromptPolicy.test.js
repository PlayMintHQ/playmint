import test from 'node:test';
import assert from 'node:assert/strict';
import {useSemanticDesigner,exactCuratedPrompt,routeOpenPrompt,preserveSemanticSubject} from '../src/game/assetPipeline/openPromptPolicy.js';
import {applyPromptWorldBrief} from '../src/game/visualQuality/promptWorldBrief.js';
import {applyContextualArtBrief} from '../src/game/assetPipeline/contextArtQuality.js';
import {makeArtDirection} from '../src/game/visualQuality/direction.js';
import {recoverJsonRequest} from '../src/game/assetPipeline/requestRecovery.js';
test('live guarded creator uses semantic analysis; library-only and offline fixtures never do',()=>{
 const base={configured:true,fixture:true,guardedPreview:true,prompt:'A glass octopus runs on floating islands'};
 assert.equal(useSemanticDesigner(base),true);
 assert.equal(useSemanticDesigner({...base,libraryOnly:true}),false);
 assert.equal(useSemanticDesigner({...base,guardedPreview:false}),false);
 assert.equal(useSemanticDesigner({...base,configured:false}),false);
 assert.equal(useSemanticDesigner({...base,prompt:' '}),false);
});
test('fuzzy curated worlds are suggestions, not forced answers to arbitrary prompts',()=>{
 const config={gameType:'runner'},examples=[{gameType:'runner',prompt:'A forest trail'}];
 assert.equal(exactCuratedPrompt(config,'A forest trail','retro',examples),true);
 assert.equal(exactCuratedPrompt(config,'A forest trail with glass octopuses','retro',examples),false);
 assert.equal(exactCuratedPrompt(config,'A forest trail','cinematic',examples),false);
 for(const route of ['native','modular','expanded','offline-premium']){
  const choice={route,family:'retro'};
  assert.equal(routeOpenPrompt(choice,{interactive:true,aiEnabled:true,family:'retro'}).route,'hybrid');
  assert.equal(routeOpenPrompt(choice,{interactive:true,aiEnabled:false,family:'retro'}).route,'unavailable');
  assert.equal(routeOpenPrompt(choice,{interactive:true,exactExample:true,family:'retro'}),choice);
 }
});
test('all current styles and modes retain specific semantic assets instead of default world subjects',()=>{
 const p='A glass octopus in an ancient desert city with violet ceramic bridges and floating lanterns';
 for(const gameType of ['runner','platformer','shooter'])for(const artFamily of ['retro','illustrated','cinematic']){
  const cfg={gameType,artFamily,themeKey:'city',sourcePrompt:p};
  const design={source:'gemini',subjects:{player:'glass octopus',enemy:'clockwork beetle',boss:'floating lantern guardian',background_far:'violet ceramic bridges over sandstone alleys',floor:'violet ceramic tiles',platform:'floating ceramic arch',obstacle:'glass lantern',collectible:'small lantern'},styleGuide:{colorPalette:'violet and gold',accentPalette:'green',lighting:'sunrise'},entities:{}};
  applyContextualArtBrief(design,cfg,p);applyPromptWorldBrief(design,p);
  assert.match(design.subjects.player,/glass octopus/);
  assert.match(design.subjects.background_far,/violet ceramic bridges/);
  assert.equal(design.subjects.floor,'violet ceramic tiles');
  assert.equal(design.subjects.obstacle,'glass lantern');
  assert.equal(design.subjects.collectible,'small lantern');
  assert.equal(design.subjects.boss,'floating lantern guardian');
  const direction=makeArtDirection(cfg,design);
  assert.equal(direction.material,'violet ceramic tiles');assert.equal(direction.palette,'violet and gold');assert.equal(direction.lighting,'sunrise');assert.equal(direction.family,artFamily);assert.equal(direction.mode,gameType);
 }
 assert.equal(preserveSemanticSubject({source:'local',subjects:{player:'generic'}},'player','fallback'),'fallback');
});
test('semantic cache decisions can be recovered only for exact guarded requests',()=>{
 assert.equal(recoverJsonRequest('cache-match',null,true),true);
 assert.equal(recoverJsonRequest('cache-match',null,false),false);
 assert.equal(recoverJsonRequest('cache-match','image',true),false);
});

import {openCreationRoute,assertOpenCreationResult} from '../src/game/assetPipeline/openPromptPolicy.js';
test('free creation only routes through compatible cache/library and the guarded generator',()=>{
 for(const family of ['retro','illustrated','cinematic']){
  assert.deepEqual(openCreationRoute({family,aiEnabled:true}),{route:'hybrid',family});
  assert.deepEqual(openCreationRoute({family,aiEnabled:false}),{route:'unavailable',family});
 }
});
test('a different mode, style or description cannot launch as the requested game',()=>{
 const req={gameType:'runner',family:'illustrated',prompt:'Une méduse dans une ville de verre'};
 const result={gameType:req.gameType,artFamily:req.family,sourcePrompt:req.prompt};
 assert.equal(assertOpenCreationResult(result,req),result);
 for(const patch of [{gameType:'shooter'},{artFamily:'retro'},{sourcePrompt:'forest'}])assert.throws(()=>assertOpenCreationResult({...result,...patch},req),/preserve/);
});


import {RUNNER_HERO_CLAUSE,SLOT_SPECS} from '../src/game/assetPipeline/slotSpecs.js';
import {paintedSlotStyleClauses} from '../src/game/assetPipeline/paintedSlotPolicy.js';
import {premiumCoreSlots,premiumPackContract} from '../src/game/visualQuality/coherence.js';
import {contextualArtBrief,qualifiedStyleIssues} from '../src/game/assetPipeline/contextArtQuality.js';

for(const gameType of ['runner','platformer','shooter'])for(const family of ['retro','illustrated','cinematic']){
 test('cross-mode art contract '+gameType+' × '+family+' preserves arbitrary cast, colors, style and mandatory motion',()=>{
  const prompt='A violet glass octopus with a crimson cape and golden staff in a city of floating glass bridges';
  const config={gameType,artFamily:family,artFamilyChoice:family,themeKey:'city',sourcePrompt:prompt};
  const subject='violet glass octopus with a crimson cape and golden staff';
  const design={source:'gemini',subjects:{player:subject,enemy:'clockwork beetle',boss:'floating lantern guardian',background_far:'floating glass bridges',floor:'glass tiles',platform:'glass ledge',obstacle:'glass barrier',collectible:'violet crystal'},styleGuide:{colorPalette:'violet and gold',accentPalette:'green',lighting:'sunrise'},entities:{}};
  applyContextualArtBrief(design,config,prompt);applyPromptWorldBrief(design,prompt);
  assert.ok(design.subjects.player.includes(subject));
  assert.doesNotMatch(design.subjects.player,/no weapon|no cape|no held weapon/i);
  const direction=makeArtDirection(config,design);
  assert.equal(direction.family,family);assert.equal(direction.mode,gameType);assert.equal(direction.view,gameType==='shooter'?'topdown':'side');
  if(gameType==='runner'){
   assert.match(RUNNER_HERO_CLAUSE,/preserve the requested species, body shape, outfit, held items and equipment/);
   assert.doesNotMatch(RUNNER_HERO_CLAUSE,/no sword|no long flowing cape|hands empty/i);
   assert.ok(SLOT_SPECS.player.scaffold(subject,'STYLE',{gameType,chroma:'magenta'}).includes(subject));
  }
  if(family!=='retro'){
   const bg=paintedSlotStyleClauses('background_far',family,gameType);
   assert.match(bg,family==='cinematic'?/Cinematic stylized realism/:/Detailed hand-painted illustration/);
   if(gameType==='shooter'){assert.match(bg,/Directly overhead orthographic flat playable surface/);assert.doesNotMatch(bg,/near and far depth|rendered landmarks/);}
   else assert.match(bg,/near and far depth/);
   assert.match(paintedSlotStyleClauses('player',family,gameType),/Keep the requested subject, colors, equipment/);
  }
  const slots={},images={};
  for(const slot of premiumCoreSlots(gameType)){
   const actor=['player','enemy','boss'].includes(slot);
   const sideHero=slot==='player'&&gameType!=='shooter';
   const frames=sideHero?{cols:8,rows:3,frameWidth:8,frameHeight:8,runFrameCount:8,idleFrameIndex:8,jumpFrameIndex:9,attackFrameIndex:10,hurtFrameIndex:13,clips:{attack:[10,11,12],hurt:[13,14],walk:[15,16,17]}}:{cols:3,rows:4,frameWidth:8,frameHeight:8,runFrameCount:3,idleFrameIndex:6,attackFrameIndex:4,hurtFrameIndex:7,clips:{attack:[3,4,5],hurt:[7,8],walk:[9,10,11]}};
   slots[slot]={provider:'gemini',visualQuality:{status:'pass'},...(actor?{motionVerified:true,actionMotionVerified:true,frames}:{})};
   images[slot]=actor?{width:frames.cols*8,height:frames.rows*8}:{width:64,height:64};
  }
  const pack=()=>premiumPackContract({direction,images,meta:slots,backgroundAnchored:true});
  assert.equal(pack().complete,true);
  const assetMeta={contextArt:contextualArtBrief(config,prompt),slots,visualQuality:{direction,coherence:pack()}};
  assert.deepEqual(qualifiedStyleIssues({...config,assetMeta,preloadedImages:images},family),[]);
  slots.player.motionVerified=false;assert.equal(pack().complete,false);
  slots.player.motionVerified=true;
  if(gameType!=='runner'){slots.boss.frames={...slots.boss.frames,clips:{...slots.boss.frames.clips,attack:[3,3,3]}};assert.equal(pack().complete,false);}
 });
}


import {preserveTraversalStructure} from '../src/game/assetPipeline/openPromptPolicy.js';
test('the requested traversable structure is preserved instead of replaced by generic terrain',()=>{
 const design={source:'gemini',subjects:{platform:'a floating violet glass bridge with gold cables'}};
 assert.match(preserveTraversalStructure(design,'violet glass'),/a floating violet glass bridge with gold cables/);
 assert.match(preserveTraversalStructure(design,'violet glass'),/clear walkable lip/);
 assert.match(preserveTraversalStructure({subjects:{}},'sandstone'),/sandstone/);
});
