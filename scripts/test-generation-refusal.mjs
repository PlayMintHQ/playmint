import assert from 'node:assert/strict';
import { beginGenerationRequest, guardedGeneration } from '../src/game/assetPipeline/providers/generationGuard.js';

let attempts = 0;
const quota = Object.assign(new Error('No provider credit'), { kind: 'quota' });
const fail = () => { attempts++; throw quota; };
const succeed = () => { attempts++; return 'ok'; };

await assert.rejects(guardedGeneration(fail), err => err === quota);
await assert.rejects(guardedGeneration(succeed), err => err === quota);
assert.equal(attempts, 1, 'No automatic provider fallback after a billing refusal');
beginGenerationRequest();
assert.equal(await guardedGeneration(succeed), 'ok');
assert.equal(attempts, 2, 'A new user request can proceed');
console.log('Provider refusal and explicit retry passed');
