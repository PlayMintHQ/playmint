import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './art-provider-double.mjs';
import {createArtBroker} from '../server/artBroker.js';
import {artworkCacheScope,compatibleGeminiCandidates} from '../server/geminiReuse.js';
import {requiredGeminiRoles,approvedGeminiArt} from '../src/game/advanced/geminiArt.js';
const secret='test-only-signing-key',scope=artworkCacheScope(secret,null,randomUUID()),other=artworkCacheScope(secret,null,randomUUID());
assert.notEqual(scope,other);assert.equal(artworkCacheScope(secret,null,'invalid'),null);
const mode='runner',guest='same-network',slot='background_far',roles=requiredGeminiRoles(mode);
const req=prompt=>({action:'plan',run:randomUUID(),mode,prompt,slots:Object.fromEntries(roles.map(s=>[s,null])),missing:[{role:'art-direction',subject:prompt}]});
let candidate;
const lab=fixture({geminiOnly:true,providerNames:['gemini'],cacheScope:scope,planOverride:(ctx,p)=>{
  if(candidate && ctx.prompt==='Same observatory, different adventure'){
    assert.ok(ctx.reviewedAssets.some(a=>a.id===candidate));
    assert.ok(ctx.reviewedAssets.every(a=>!a.cacheScope && !a.data && !a.privateReferenceOwner));
    return {...p,assets:p.assets.filter(a=>a.slot!==slot),reuse:[{slot,id:candidate,addresses:[0]}]};
  }
  return p;
}});
const first=req('Glass observatory'),p1=await lab.broker(first,guest);
const generated=await lab.broker({action:'render',run:first.run,ticket:p1.assets.find(a=>a.slot===slot).ticket},guest);
candidate=generated.asset.id;assert.equal(generated.asset.cacheScope,undefined);
assert.equal(lab.rows.get(candidate.slice(10)).cacheScope,scope);
const second=req('Same observatory, different adventure'),p2=await lab.broker(second,guest);
const b={action:'render',run:second.run,ticket:p2.assets.find(a=>a.slot===slot).ticket};
const recovered=await lab.broker(b,guest);
assert.equal(recovered.asset.hash,generated.asset.hash);assert.deepEqual(recovered.calls,[]);
assert.equal(lab.log.filter(v=>v==='gemini:image').length,1);
const alien=createArtBroker({secret,settings:lab.settings,storage:lab.storage,providers:lab.providers,geminiOnly:true,cacheScope:other});
await assert.rejects(alien(b,guest),/another creator/);
const verify=(asset,role,mode,family)=>approvedGeminiArt(asset,role,mode,family);
assert.deepEqual(await compatibleGeminiCandidates(lab.storage,second,other,verify),[]);
assert.deepEqual(await compatibleGeminiCandidates(lab.storage,{...second,artFamily:'illustrated'},scope,verify),[]);
const stored=lab.rows.get(candidate.slice(10));stored.privateReferenceOwner='private';
assert.deepEqual(await compatibleGeminiCandidates(lab.storage,second,scope,verify),[]);
delete stored.privateReferenceOwner;
const repeat=await lab.broker({...second,run:randomUUID()},guest);assert.deepEqual(repeat.calls,[]);
assert.deepEqual(await compatibleGeminiCandidates({search:async()=>{throw Error('cache down');}},second,scope,verify),[]);
console.log('PASS Gemini semantic cache: scoped discovery, compatible reuse, zero image calls for reused art, exact plan replay, private/mismatched asset exclusion and cache failure fallback.');
