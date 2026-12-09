import test from 'node:test';
import assert from 'node:assert/strict';
import {promptWorldBrief,explicitPickup,applyPromptWorldBrief,currentPromptWorldPack,WORLD_BRIEF_REV} from '../src/game/visualQuality/promptWorldBrief.js';
import {makeArtDirection} from '../src/game/visualQuality/direction.js';
import {withProjectilePowers,activeProjectilePower,projectileHud} from '../src/game/combat/weaponProfiles.js';
const prompt='An explorer runs through an ancient desert city, jumps over stone obstacles and collects golden coins.';
test('explicit desert settlement overrides broad city art across the three modes and styles',()=>{
 const world=promptWorldBrief(prompt);
 assert.equal(world.id,'desert-settlement');assert.match(world.scene,/sandstone/);assert.match(world.era,/ancient/);
 for(const gameType of ['runner','platformer','shooter'])for(const artFamily of ['retro','illustrated','cinematic']){
  const design={subjects:{background_far:'neon skyline',floor:'blue metal',obstacle:'electric barrier'},styleGuide:{colorPalette:'neon blue'},entities:{collectible:'coin'}};
  applyPromptWorldBrief(design,prompt);
  assert.match(design.subjects.background_far,/sandstone/);assert.equal(design.subjects.floor,world.material);
  assert.match(design.subjects.collectible,/golden coin/);assert.doesNotMatch(design.subjects.obstacle,/electric/);
  const d=makeArtDirection({gameType,artFamily,themeKey:'city',sourcePrompt:prompt},design);
  assert.equal(d.world,'desert-settlement');assert.equal(d.material,world.material);assert.equal(d.lighting,world.lighting);
  assert.equal(d.worldBriefRevision,WORLD_BRIEF_REV);assert.equal(d.family,artFamily);
 }
});
test('generic city never implies future and explicit mixed future worlds remain supported',()=>{
 assert.equal(promptWorldBrief('An African city with monsters').id,'prompt-settlement');
 assert.equal(promptWorldBrief('A medieval town').id,'historic-settlement');
 assert.equal(promptWorldBrief('A futuristic desert city with neon lights'),null);
 assert.equal(promptWorldBrief('A forest trail'),null);
 assert.equal(explicitPickup('Collect golden coins','coin'),'a single solid golden coin');
 assert.equal(explicitPickup('Ramasse des cristaux'), 'a single crystal pickup');
});
test('old mismatched urban packs are not silently returned; unrelated caches remain valid',()=>{
 assert.equal(currentPromptWorldPack({sourcePrompt:prompt,assetMeta:{visualQuality:{direction:{theme:'city'}}}}),false);
 assert.equal(currentPromptWorldPack({sourcePrompt:prompt,assetMeta:{visualQuality:{direction:{world:'desert-settlement',worldBriefRevision:WORLD_BRIEF_REV}}}}),true);
 assert.equal(currentPromptWorldPack({sourcePrompt:'forest trail'}),true);
});
test('Classic Runner never activates attacks even on an old config; other modes unchanged',()=>{
 const state={effects:{projectile:{type:'power_fire',ms:20000}}};
 const runner=withProjectilePowers({gameType:'runner',projectilePowersEnabled:true});
 assert.equal(runner.projectilePowersEnabled,false);assert.equal(activeProjectilePower({...runner,projectilePowersEnabled:true},state),null);
 assert.equal(projectileHud({...runner,projectilePowersEnabled:true},[{type:'power_fire',seconds:10}]),null);
 for(const gameType of ['platformer','shooter'])assert.equal(activeProjectilePower(withProjectilePowers({gameType}),state).id,'fire');
});

import {isolatedActorSubject,pixelActorDescription} from '../src/game/assetPipeline/actorPrompt.js';
import {fullSceneSubject} from '../src/game/visualQuality/promptWorldBrief.js';
test('coastal and Egyptian briefs preserve material and hazards across modes and styles',()=>{
 const cases=[
  ['An unarmed adult human in a green tracksuit jogs along a sunny coastal path collecting coins.','coastal-path',/sand/,/driftwood|rock/,'coin'],
  ['A young explorer runs through ancient Egypt, past pyramids and golden temples, collecting precious gems.','ancient-egypt',/sandstone/,/stone|barrier/,'gem']
 ];
 for(const [sourcePrompt,id,material,hazard,pickup] of cases){
  for(const gameType of ['runner','platformer','shooter'])for(const artFamily of ['retro','illustrated','cinematic']){
   const design={source:'gemini',subjects:{background_far:'requested scenery',floor:'miniature landscape',obstacle:'shiny gem',collectible:pickup},entities:{collectible:pickup},styleGuide:{}};
   applyPromptWorldBrief(design,sourcePrompt);
   assert.match(design.subjects.floor,material);
   assert.match(design.subjects.obstacle,hazard);
   assert.equal(design.subjects.collectible,pickup);
   const d=makeArtDirection({gameType,artFamily,themeKey:'city',sourcePrompt},design);
   assert.equal(d.world,id);assert.match(d.material,material);assert.equal(d.family,artFamily);
  }
  assert.equal(currentPromptWorldPack({sourcePrompt,assetMeta:{visualQuality:{direction:{world:id,worldBriefRevision:1}}}}),false);
 }
});
test('actor is isolated from scenery while retaining identity and background excludes cast',()=>{
 const prompt='An unarmed adult human in a green tracksuit jogs along a sunny coastal path collecting coins.';
 const subject=isolatedActorSubject(prompt);
 assert.match(subject,/green tracksuit/);assert.doesNotMatch(subject,/coastal path/);
 assert.match(pixelActorDescription(prompt,'side'),/no attached ground tile/);
 assert.match(fullSceneSubject('coastal landscape',prompt),/never the character described/);
});
