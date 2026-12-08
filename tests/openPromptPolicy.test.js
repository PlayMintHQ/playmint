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
