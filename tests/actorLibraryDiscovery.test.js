import test from 'node:test';
import assert from 'node:assert/strict';
import {explicitActorSubjects} from '../src/game/assetPipeline/sourceActorLibrary.js';
import {actorAtlasLabels} from '../src/game/assetPipeline/fullPixelAtlas.js';
test('world-first encounter detection retains hero and chosen mode',()=>{
 assert.deepEqual(explicitActorSubjects('Samurai in African City','platformer'),{player:'samurai'});
 assert.deepEqual(explicitActorSubjects('Cat in Japan City','runner'),{player:'cat'});
 assert.deepEqual(explicitActorSubjects('Space world aliens','platformer'),{enemy:'alien'});
 assert.deepEqual(explicitActorSubjects('Forest with Spiders','runner'),{obstacle:'spider'});
 assert.deepEqual(explicitActorSubjects('Forêt avec araignées','runner'),{obstacle:'spider'});
 assert.deepEqual(explicitActorSubjects('Cyberpunk Robots','shooter'),{enemy:'robot'});
 assert.deepEqual(explicitActorSubjects('Forest without spiders','runner'),{});
 assert.deepEqual(explicitActorSubjects('Samurai with cat','platformer'),{player:'samurai'});
});
test('actor subject discovery includes breeds but not accessories or representations',()=>{
 const index=Object.fromEntries(['black cat','tabby cat','cat tree','cat mask','toy cat','cat statue','cat','black widow spider','jar of spiders','spider web','spider','robot head','humanoid robot','robot'].map(s=>[s,{count:1}]));
 assert.deepEqual(actorAtlasLabels(index,'cat'),['cat','black cat','tabby cat']);
 assert.deepEqual(actorAtlasLabels(index,'spider'),['spider','black widow spider']);
 assert.deepEqual(actorAtlasLabels(index,'robot'),['robot','humanoid robot']);
});
