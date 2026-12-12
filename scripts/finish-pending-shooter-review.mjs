// Explicit operator-only one-shot: no image generation, no plan generation,
// no public cache publication. Finalize only the identified staged Shooter draft.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {providerSettings,betaCallSettings,providerBackend} from '../server/artProviders.js';
import {createArtBroker} from '../server/artBroker.js';
import {normalizedSpec,ART_REVISION} from '../src/game/advanced/artContract.js';
import {GEMINI_ART_POLICY,requiredGeminiRoles,approvedGeminiArt} from '../src/game/advanced/geminiArt.js';
import {ARENA_THREE_QUARTER} from '../src/game/advanced/arenaPerspective.js';
const env=process.env,planId=process.argv[2];
assert.match(planId,/^[a-f0-9]{64}$/);
assert.ok(betaBranch(env));assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
const db=betaStorage(env),before=await db.readWallet();
assert.equal(Number(before.approved_micro),10000000);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const digest=v=>createHash('sha256').update(Buffer.from(v,'base64')).digest('hex');
const saved=await db.get(planId),roles=requiredGeminiRoles('shooter');
assert.ok(saved?.assets?.length===roles.length && !saved.reuse?.length && roles.every(slot=>saved.assets.some(a=>a.slot===slot)));
assert.ok(saved.assets.every(a=>a.mode==='shooter' && !a.artFamily && a.arenaPerspective===ARENA_THREE_QUARTER && !a.referenceIdentity && !a.reuseFromScopedCache));
const slot='collectible',target=saved.assets.find(a=>a.slot===slot),key=hash(normalizedSpec(target));
const settings=providerSettings(env),callSettings=betaCallSettings(settings);
function valid(asset,role){
  return approvedGeminiArt(asset,role,'shooter','pixel') && asset.arenaPerspective===ARENA_THREE_QUARTER &&
    !asset.privateReferenceOwner && typeof asset.data==='string' && digest(asset.data)===asset.hash &&
    asset.rights.every(r=>r.terms===settings.gemini?.reuseTerms);
}
for(const a of saved.assets.filter(a=>a.slot!==slot)){
  const id=hash(normalizedSpec(a)),asset=await db.get(id);
  assert.ok(valid(asset,a.slot) && asset.id==='generated-'+id,'Existing approved component missing: '+a.slot);
}
const existing=await db.get(key);
if(valid(existing,slot)){
  console.log('SHOOTER REVIEW ALREADY COMPLETE: seven components available; zero new calls.');
  process.exit(0);
}
const draftKey=hash(['pending-image',key,settings.gemini.reuseTerms]),draft=await db.get(draftKey);
assert.ok(draft?.image && !draft.rejected && draft.image.hash===digest(draft.image.data) && draft.calls?.some(c=>c.provider==='gemini' && c.operation==='image'),'No intact paid collectible draft');
const h=hash(['one-shot-shooter-review-v1',planId]);
const run=h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
const guest='operator-review-'+h;
const context={mode:'shooter',prompt:'Operator verification of the already generated arena',slots:Object.fromEntries(roles.map(r=>[r,null])),missing:[{role:'art-direction',subject:'Operator verification of the already generated arena'}],arenaPerspective:ARENA_THREE_QUARTER};
const planKey=hash(['plan',ART_REVISION,GEMINI_ART_POLICY,guest,context]);
let reservations=0,inferences=0;
const storage={...db,get:id=>id===planKey?Promise.resolve(saved):db.get(id),
  put:(id,value)=>{assert.ok([key,draftKey].includes(id),'Unexpected write');return db.put(id,value);},
  reserve:async args=>{assert.equal(args.run,run);assert.equal(++reservations,1);assert.ok(args.ceiling<=150000,'Review quote exceeds the permitted one-shot amount');return db.reserve(args);}
};
const upstream=providerBackend(env,callSettings,{meteredText:true});
const providers={...upstream,image:async()=>assert.fail('Image generation forbidden in this verification'),
  json:async(provider,prompt,image,schema,...rest)=>{
    assert.equal(provider,'gemini');assert.ok(image && schema?.properties?.usable);assert.equal(++inferences,1);
    return upstream.json(provider,prompt,image,schema,...rest);
  }
};
const broker=createArtBroker({secret:db.ticketSecret,settings,callSettings,storage,providers});
const plan=await broker({action:'plan',run,...context},guest);assert.deepEqual(plan.calls,[]);
try{
  const result=await broker({action:'render',run,ticket:plan.assets.find(a=>a.slot===slot).ticket},guest);
  if(result.pending){console.log('SHOOTER REVIEW NOT RUN: asset already being processed');process.exit(0);}
  assert.ok(valid(result.asset,slot));assert.equal(result.asset.hash,draft.image.hash);
  assert.ok(result.calls.every(c=>c.operation==='review'));
  for(const a of saved.assets){
    const id=hash(normalizedSpec(a)),asset=await db.get(id);
    assert.ok(valid(asset,a.slot) && asset.id==='generated-'+id);
  }
  console.log('SHOOTER REVIEW COMPLETE: 7/7 verified components; no new images; review receipts '+JSON.stringify(result.calls.map(({operation,estimateMicrousd,ceilingMicrousd})=>({operation,estimateMicrousd,ceilingMicrousd})))+'; wallet '+before.held_micro+' -> '+(await db.readWallet()).held_micro+'.');
}catch(error){
  // No repeated inference on failure. The fixed run ID prevents duplicate
  // reservations if the command is accidentally re-executed later.
  console.log('SHOOTER REVIEW STOPPED: '+String(error.status || error.code || 'error')+'; one-shot reservations '+reservations+'; inferences '+inferences+'; wallet '+before.held_micro+' -> '+(await db.readWallet()).held_micro+'.');
}
