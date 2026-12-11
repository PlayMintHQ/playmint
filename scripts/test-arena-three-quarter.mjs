import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './art-provider-double.mjs';
import {slotContract,normalizedSpec} from '../src/game/advanced/artContract.js';
import {ARENA_THREE_QUARTER,ARENA_CAMERA_DESCRIPTION,isThreeQuarter} from '../src/game/advanced/arenaPerspective.js';
import {requiredGeminiRoles} from '../src/game/advanced/geminiArt.js';
import {openArtKey} from '../src/game/advanced/generatedArt.js';
import {setupArenaFacing,arenaHeading,setArenaHeading,arenaVisualDepth} from '../src/game/modes/arenaFacing.js';
const mode='shooter',prompt='Cyborg war',guest='camera-fixture',role='background_far';
for(const slot of requiredGeminiRoles(mode)){
  const spec=slotContract(slot,mode,'pixel',ARENA_THREE_QUARTER);
  assert.match(spec.layout,/Fixed elevated 3\/4 top-down/);
  assert.equal(spec.view,'top');
  assert.equal(spec.width,slotContract(slot,mode,'pixel').width);
}
assert.notEqual(openArtKey(mode,prompt,'pixel',false,null,ARENA_THREE_QUARTER),openArtKey(mode,prompt,'pixel',false));
assert.notDeepEqual(normalizedSpec({mode,slot:role,world:'city',style:'pixel',subject:'floor',arenaPerspective:ARENA_THREE_QUARTER}),normalizedSpec({mode,slot:role,world:'city',style:'pixel',subject:'floor'}));
const actor={scene:{gameConfig:{assetMeta:{slots:{player:{arenaPerspective:ARENA_THREE_QUARTER}}}}},rotation:0,setFlipX(v){this.flipX=v;}};
setupArenaFacing(actor,'player');setArenaHeading(actor,Math.PI);assert.equal(actor.rotation,0);assert.equal(actor.flipX,true);assert.equal(arenaHeading(actor),Math.PI);
setArenaHeading(actor,-Math.PI/2);assert.equal(actor.flipX,true);assert.equal(arenaHeading(actor),-Math.PI/2);
setArenaHeading(actor,0);assert.equal(actor.flipX,false);assert.equal(actor.rotation,0);
const legacy={rotation:0};setupArenaFacing(legacy,'player');setArenaHeading(legacy,1.8);assert.equal(legacy.rotation,1.8);
assert.ok(arenaVisualDepth(200,1000)<arenaVisualDepth(300,1000));
const lab=fixture({geminiOnly:true,providerNames:['gemini']});
const base={action:'plan',run:randomUUID(),mode,prompt,bossEnabled:false,slots:Object.fromEntries(requiredGeminiRoles(mode,false).map(s=>[s,null])),missing:[{role:'art-direction',subject:prompt}]};
const old=await lab.broker(base,guest),oldAsset=await lab.broker({action:'render',run:base.run,ticket:old.assets.find(a=>a.slot===role).ticket},guest);
const j=lab.providers.json,i=lab.providers.image;
lab.providers.json=async(provider,instruction,image,schema)=>{assert.ok(instruction.includes(ARENA_CAMERA_DESCRIPTION));return j(provider,instruction,image,schema);};
lab.providers.image=async(provider,instruction,spec,...rest)=>{assert.ok(instruction.includes(ARENA_CAMERA_DESCRIPTION));return i(provider,instruction,spec,...rest);};
const fresh={...base,run:randomUUID(),arenaPerspective:ARENA_THREE_QUARTER};
const plan=await lab.broker(fresh,guest);
for(const slot of [role,'player','enemy','cover','projectile','collectible']){
  const body={action:'render',run:fresh.run,ticket:plan.assets.find(a=>a.slot===slot).ticket};
  const result=await lab.broker(body,guest);
  assert.ok(isThreeQuarter(result.asset));assert.equal(result.source,'generated');
  if(slot===role)assert.notEqual(result.asset.id,oldAsset.asset.id);
  assert.deepEqual((await lab.broker(body,guest)).calls,[]);
}
assert.deepEqual((await lab.broker({action:'render',run:base.run,ticket:old.assets.find(a=>a.slot===role).ticket},guest)).calls,[]);
console.log('PASS new three-quarter Shooter visual contracts, separate cache, unchanged legacy replay, fixed sprite facing, aim heading and depth ordering (simulated provider).');
