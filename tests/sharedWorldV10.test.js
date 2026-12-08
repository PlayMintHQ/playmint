import test from 'node:test';
import assert from 'node:assert/strict';
import {localAtmosphereEdit,quickEditSuggestions,incompatibleCombatEdit,atmospherePaint,requestedAtmosphere,panoramaDrift} from '../src/game/visualQuality/worldAtmosphere.js';
import {promptWorldBrief,currentPromptWorldPack} from '../src/game/visualQuality/promptWorldBrief.js';
import {makeArtDirection} from '../src/game/visualQuality/direction.js';
import {providerRollup,assetOrigin} from '../src/game/assetPipeline/providerProvenance.js';
test('local atmosphere applies across registered modes and styles without changing the game',()=>{
 for(const gameType of ['runner','platformer','shooter','rpg-lite','football-lite','fighting-arena','racing-rush'])for(const artFamily of ['retro','illustrated','cinematic']){
  const cfg={gameType,artFamily,sourcePrompt:'Ancient desert city',score:40};
  const e=localAtmosphereEdit(cfg,'Make it night');
  assert.deepEqual(e.changes,{worldAtmosphere:'night'});
  assert.equal(cfg.score,40);assert.ok(atmospherePaint(e.changes.worldAtmosphere).alpha>0);
  assert.deepEqual(localAtmosphereEdit(cfg,'Make it day').changes,{worldAtmosphere:'day'});
 }
 assert.equal(localAtmosphereEdit({sourcePrompt:'Ancient city at night'},'Make it day'),null);
 assert.equal(localAtmosphereEdit({},'Make it night and add monsters'),null);
 assert.equal(requestedAtmosphere('a knight in a forest'),null);
});
test('day/night brief preserves era and changes actual art direction in all three current modes',()=>{
 const p='Ancient desert city at night';
 assert.match(promptWorldBrief(p).lighting,/moonlight/);
 for(const gameType of ['runner','platformer','shooter'])for(const artFamily of ['retro','illustrated','cinematic']){
  const d=makeArtDirection({gameType,artFamily,themeKey:'city',sourcePrompt:p});
  assert.equal(d.world,'desert-settlement');assert.match(d.lighting,/moonlight/);assert.match(d.material,/sandstone/);
  assert.equal(currentPromptWorldPack({sourcePrompt:p,assetMeta:{visualQuality:{direction:d}}}),true);
 }
 assert.equal(currentPromptWorldPack({sourcePrompt:p,assetMeta:{visualQuality:{direction:{world:'desert-settlement',worldBriefRevision:1,lighting:'sunlight'}}}}),false);
});
test('suggestions are based on genre roles and classic runner cannot request enemies',()=>{
 assert.ok(!quickEditSuggestions({gameType:'runner'}).some(s=>s.includes('enemies')));
 assert.ok(quickEditSuggestions({gameType:'platformer'}).some(s=>s.includes('enemies')));
 assert.ok(quickEditSuggestions({gameType:'shooter'}).some(s=>s.includes('enemies')));
 assert.equal(incompatibleCombatEdit({gameType:'runner'},'Replace the enemies with robots'),true);
 assert.equal(incompatibleCombatEdit({gameType:'platformer'},'Replace the enemies with robots'),false);
});
test('provider and cache provenance are distinct and no unknown cost is invented',()=>{
 const p=providerRollup([{model:'@cf/test',kind:'image',estUsd:.01},{model:'pixellab-x',kind:'animation',estUsd:.03},{model:'@cf/test',kind:'recovered',estUsd:0},{model:'@cf/test',kind:'image',failed:true,costUnknown:true}],{floor:{provider:'gemini',upstreamProvider:'cloudflare'},player:{provider:'gemini',animSource:'pixellab'},coin:{provider:'catalog'},bg:{provider:'gemini',source:'cache'}});
 assert.equal(p.byProvider.cloudflare.estimatedUsd,.01);assert.equal(p.byProvider.cloudflare.unknownCost,1);assert.equal(p.byProvider.cache.recovered,1);
 assert.deepEqual(p.byOrigin,{library:1,cache:1,gemini:0,cloudflare:1,pixellab:1,other:0});
 assert.equal(assetOrigin({provider:'gemini',fromCheckpoint:true}),'cache');
});
test('panorama drift never uncovers image edges',()=>{
 assert.equal(panoramaDrift(500,100,100),0);
 for(let x=0;x<10000;x+=33)assert.ok(Math.abs(panoramaDrift(x,120,100))<=10);
});


import {classifyGenerationError,generationFailureCause,generationFailureMessage,mayRetryGeneration} from '../src/game/assetPipeline/generationErrors.js';
test('local animation failure and provider moderation remain distinct; neither is automatically retried',()=>{
 const local=Object.assign(new Error('Motion invalid'),{kind:'animation-quality',slot:'player_motion'});
 const moderation=Object.assign(new Error('Provider refused'),{kind:'safety',status:400});
 for(const err of [local,moderation]){
   assert.equal(classifyGenerationError(generationFailureCause(new Error('Wrapped',{cause:err}))),err.kind);
   assert.equal(mayRetryGeneration(err.kind),false);
 }
 assert.equal(mayRetryGeneration('asset-processing'),false);
 assert.match(generationFailureMessage('safety'),/not necessarily your game description/);
 assert.match(generationFailureMessage('animation-quality'),/movement quality check/);
});
