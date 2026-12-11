import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './art-provider-double.mjs';
import {requiredGeminiRoles} from '../src/game/advanced/geminiArt.js';
import {ARENA_GROUND_CONTRACT,arenaGroundJob,arenaGroundGuidance} from '../server/arenaGroundDirection.js';

const subject='Dense cityscape of stacked modular skyscrapers, steaming vents, billboards and tangled aerial cables.';
const job={mode:'shooter',slot:'background_far',subject};
const adapted=arenaGroundJob(job);
assert.notEqual(adapted,job);
assert.equal(job.subject,subject);
assert.match(adapted.subject,/orthographic overhead floor/);
assert.ok(adapted.subject.includes(subject));
for(const other of [{...job,mode:'platformer'},{...job,mode:'runner'},{...job,slot:'cover'}]){
  assert.equal(arenaGroundJob(other),other);
  assert.equal(arenaGroundGuidance(other),'');
}
assert.match(ARENA_GROUND_CONTRACT,/No horizon, sky, skyline/);
const lab=fixture({geminiOnly:true,providerNames:['gemini'],planOverride:(_,plan)=>({...plan,assets:plan.assets.map(a=>a.slot==='background_far'?{...a,subject}:a)})});
const originalJson=lab.providers.json, originalImage=lab.providers.image;
let accepted=false,plans=0,images=0,reviews=0;
const good={subject:true,style:true,view:true,usable:true,motion:true,feedback:''};
lab.providers.json=async(provider,instruction,image,schema)=>{
  if(!image){
    plans++;
    assert.ok(instruction.includes(ARENA_GROUND_CONTRACT));
    return originalJson(provider,instruction,image,schema);
  }
  reviews++;
  assert.ok(instruction.includes(ARENA_GROUND_CONTRACT));
  assert.match(instruction,/Set view and usable false/);
  assert.match(instruction,/orthographic overhead floor/);
  return {value:accepted?good:{...good,view:false,usable:false,feedback:'Vertical cityscape, not walkable ground.'},model:'fixture-review',cost:1};
};
lab.providers.image=async(provider,instruction,spec,...rest)=>{
  images++;
  assert.ok(instruction.startsWith(ARENA_GROUND_CONTRACT));
  assert.match(instruction,/orthographic overhead floor/);
  assert.ok(instruction.includes(subject));
  assert.match(instruction,/overrides any incompatible camera/);
  if(images===2)assert.match(instruction,/previous drawing was rejected/);
  return originalImage(provider,instruction,spec,...rest);
};
const prompt='Cyborg war',guest='shooter-ground-test';
const req={action:'plan',run:randomUUID(),mode:'shooter',prompt,slots:Object.fromEntries(requiredGeminiRoles('shooter').map(slot=>[slot,null])),missing:[{role:'art-direction',subject:prompt}]};
const plan=await lab.broker(req,guest);
const b={action:'render',run:req.run,ticket:plan.assets.find(a=>a.slot==='background_far').ticket};
await assert.rejects(lab.broker(b,guest),e=>e.code==='art_visual_retryable');
assert.equal([...lab.rows.values()].filter(v=>v.origin==='generated').length,0);
accepted=true;
const fixed=await lab.broker(b,guest);
assert.equal(fixed.asset.qa.usable,true);
assert.equal(fixed.asset.qa.view,true);
assert.equal(fixed.asset.mode,'shooter');
assert.equal(fixed.asset.view,'top');
assert.equal(fixed.asset.subject,subject);
assert.equal(images,2);assert.equal(reviews,2);
const second={...req,run:randomUUID()};
const cachedPlan=await lab.broker(second,guest);
const cached=await lab.broker({action:'render',run:second.run,ticket:cachedPlan.assets.find(a=>a.slot==='background_far').ticket},guest);
assert.equal(plans,1);assert.equal(images,2);assert.equal(reviews,2);
assert.equal(cached.asset.hash,fixed.asset.hash);
assert.deepEqual(cached.calls,[]);
console.log('PASS Shooter ground: plan/render/review share the overhead ground contract; legacy cityscape cues adapted without changing signed identity; wrong projection rejected, targeted retry and exact cache verified.');
