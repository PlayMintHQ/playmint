import test from 'node:test';
import assert from 'node:assert/strict';
import {animationRecoveryPayload,usableAnimationCheckpoint} from '../src/game/assetPipeline/animationRecovery.js';
import {generationFailureMessage,classifyGenerationError} from '../src/game/assetPipeline/generationErrors.js';
import {recoveryEligible,recoveryKeyInput} from '../src/game/assetPipeline/requestRecovery.js';
test('exact completed animation reuse requires matching hero, description, seed and isolated scope',()=>{
 const a=animationRecoveryPayload('heroA','explorer',0);
 for(const other of [animationRecoveryPayload('heroB','explorer',0),animationRecoveryPayload('heroA','samurai',0),animationRecoveryPayload('heroA','explorer',1)])assert.notDeepEqual(a,other);
 assert.notEqual(recoveryKeyInput('tab-a',a),recoveryKeyInput('tab-b',a));
 assert.equal(recoveryEligible({run:'old',expires:1000,uses:0,value:{}},'new',500),true);
 assert.equal(recoveryEligible({run:'old',expires:1000,uses:2,value:{}},'new',500),false);
});
test('only completed ten-frame payloads are eligible and local failures have a distinct message',()=>{
 const frame='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2YAAAAASUVORK5CYII=';
 const value={images:Array(10).fill(frame),generations:3};
 assert.equal(usableAnimationCheckpoint(value),true);
 assert.equal(usableAnimationCheckpoint({...value,images:value.images.slice(0,9)}),false);
 assert.equal(usableAnimationCheckpoint({...value,images:Array(10).fill('https://example.com/image')}),false);
 assert.equal(classifyGenerationError({kind:'asset-processing'}),'asset-processing');
 assert.match(generationFailureMessage('asset-processing'),/local processing/);
 assert.equal(classifyGenerationError({kind:'response-size',status:502}),'response-size');
});
