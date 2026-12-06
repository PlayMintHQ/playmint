import assert from 'node:assert/strict';
import { PLANS, quotaOffer, attachmentIssue } from '../src/game/commercialPreview.js';
import { isIsolatedEnvironment, isVisualFixturePreview } from '../server/environmentIsolation.js';
assert.deepEqual(PLANS.map(p=>[p.monthly,p.quota]),[[0,3],[5,50],[9,100],[19,200]]);
assert.equal(quotaOffer({authStatus:'guest', message:'Guest generation limit reached.'}).target,'founder');
assert.equal(quotaOffer({authStatus:'guest', message:'Your free guest session is over — credits used.',founderAvailable:false}).target,'creator');
for (const [plan,target] of [['free','founder'],['founder','creator'],['creator','premium'],['premium',null]]) {
  assert.equal(quotaOffer({authStatus:'authed',quota:{kind:'personal-monthly-quota',exhausted:true,plan}}).target,target);
}
for (const message of ['AI provider quota exceeded','Daily generation quota exceeded.','Your AI creation allowance is in use or has been reached for the last 24 hours.','PlayMint’s AI artwork budget can’t cover this request']) assert.equal(quotaOffer({authStatus:'guest',message}),null);
assert.equal(quotaOffer({authStatus:'authed',quota:{kind:'personal-monthly-quota',exhausted:false,plan:'free'}}),null);
assert.equal(quotaOffer({authStatus:'disabled',message:'Guest generation limit reached.'}),null);
assert.equal(attachmentIssue({name:'image.png',type:'image/png',size:500}),null);
assert.ok(attachmentIssue({name:'file.exe',type:'image/png',size:500}));
assert.ok(attachmentIssue({name:'file.pdf',type:'text/html',size:500}));
assert.ok(attachmentIssue({name:'file.pdf',type:'application/pdf',size:11*1024*1024}));
assert.ok(attachmentIssue({name:'file.wav',type:'audio/wav',size:3*1024*1024},[{size:9*1024*1024},{size:9*1024*1024}]));
assert.ok(isVisualFixturePreview({VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feat/creator-commercial-prep'}));
assert.ok(isIsolatedEnvironment({VERCEL:'1',VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'feat/creator-commercial-prep'}));
console.log('PASS commercial preview, quota offers, attachment prototype and environment guards');
