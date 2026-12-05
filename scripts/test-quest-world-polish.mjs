import assert from 'node:assert/strict';
import {planQuestRouteLoot} from '../src/game/loot/questRoute.js';
import {effectProfile,resolveEffectCue} from '../src/game/audio/effectProfile.js';
import {referenceInstruction} from '../src/game/visualQuality/coherence.js';
const lanes=[{left:0,right:500,y:100},{left:650,right:1400,y:100}];
const solids=[{left:0,right:500,top:100,bottom:400},{left:650,right:1400,top:100,bottom:400},{left:780,right:890,top:65,bottom:100}];
const p=planQuestRouteLoot({lanes,solids,startX:100,endX:1250});
assert.equal(p.length,3);
assert.equal(new Set(p.map(x=>x.type)).size,3);
assert.ok(p.every(x=>x.x<500||x.x>650));
assert.ok(p.every(x=>!solids.some(s=>x.x+16>s.left&&x.x-16<s.right&&x.y+16>s.top&&x.y-16<s.bottom)));
assert.equal(planQuestRouteLoot({lanes:[],startX:0,endX:500}).length,0);
assert.deepEqual(planQuestRouteLoot({lanes,solids,startX:100,endX:1250}),p);
assert.equal(effectProfile('platformer','desert'),'quest-organic');
assert.equal(effectProfile('shooter','combat'),'default');
assert.equal(resolveEffectCue('heal').cue,'pickup');
assert.equal(resolveEffectCue('ward').cue,'projectileImpact');
assert.equal(resolveEffectCue('upgrade').cue,'waveComplete');
assert.notEqual(resolveEffectCue('questShot','quest-tech').rate,resolveEffectCue('questShot','quest-organic').rate);
assert.match(referenceInstruction('floor',false),/Never reproduce a miniature landscape/);
console.log('PASS route loot, effect profiles and material reference clauses');

// The production banner differentiates generated and cached art without asserting aesthetic quality.
