import test from 'node:test';
import assert from 'node:assert/strict';
import {creationProgressStep} from '../src/game/assetPipeline/creationProgress.js';
test('unverified cache and gameplay planning never advance the artwork meter',()=>{
 let s={phase:'planning',percent:5};
 for(const [text,value] of [['Config ready',90],['[DESIGN] AI interpretation',72],['[CACHE] Candidate',95],['[LIBRARY] Missing art',76]]){
  const next=creationProgressStep(s,text,value);assert.ok(next.percent>=s.percent);assert.ok(next.percent<=74);s=next;
 }
 s=creationProgressStep(s,'[ARTWORK] Starting new artwork and animation generation',75);
 assert.deepEqual(s,{phase:'artwork',percent:75});
 s=creationProgressStep(s,'[FAST] Validating actor',81);assert.equal(s.percent,81);
 assert.equal(creationProgressStep(s,'late callback',76).percent,81);
 assert.equal(creationProgressStep(s,'artwork check',100).percent,94);
 assert.deepEqual(creationProgressStep({phase:'ready',percent:95},'late callback',10),{phase:'ready',percent:95});
});
