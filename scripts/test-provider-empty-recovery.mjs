import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './art-provider-double.mjs';
import {requiredGeminiRoles,approvedGeminiArt,GEMINI_ART_POLICY} from '../src/game/advanced/geminiArt.js';
import {eliteBoss,allowsEliteBoss} from '../src/game/advanced/bossRecoveryContract.js';
import {currentGeneratedEntry} from '../src/game/advanced/generatedArt.js';
import {requestVisualComponent} from '../src/game/advanced/visualRetry.js';
import {planBoss,bossNotice} from '../src/game/bosses/profile.js';
import {bossMotionTexture} from '../src/game/bosses/motion.js';
import {geminiQuickEdit} from '../src/game/advanced/quickEdits.js';
const mode='platformer',guest='empty-response-fixture',prompt='Cyborg war',roles=requiredGeminiRoles(mode);
const req=(text=prompt)=>({action:'plan',run:randomUUID(),mode,prompt:text,slots:Object.fromEntries(roles.map(slot=>[slot,null])),missing:[{role:'art-direction',subject:text}]});
const render=(p,plan,slot)=>({action:'render',run:p.run,ticket:plan.assets.find(a=>a.slot===slot).ticket});
const noImage=(blocked=false)=>Object.assign(Error('The provider returned unusable artwork.'),{status:422,completedProviderResponse:{cost:2,model:'fixture-image'},providerNoImage:!blocked});
assert.ok(allowsEliteBoss(prompt));assert.ok(!allowsEliteBoss('Cyborg war, final boss: Dragon'));
assert.ok(!allowsEliteBoss('Defeat an ice dragon'));
const lab=fixture({geminiOnly:true,providerNames:['gemini'],planOverride:(ctx,p)=>ctx.bossUpgradeFrom?{...p,assets:[{slot:'boss',subject:'New armored boss',body:'other',addresses:[0]}]}:p});
const draw=lab.providers.image;let bossCalls=0,playerCalls=0,block=false,upgrade=false;
lab.providers.image=async(provider,cue,spec,...rest)=>{
  if(spec.slot==='boss'){bossCalls++;if(!upgrade)throw noImage(block);}
  if(spec.slot==='player' && ++playerCalls===1)throw noImage();
  return draw(provider,cue,spec,...rest);
};
const p=req(),plan=await lab.broker(p,guest),slots={},images={};
for(const slot of roles.filter(s=>s!=='boss')){
  const body=render(p,plan,slot);
  const {asset}=await requestVisualComponent(b=>lab.broker(b,guest),body,null,{total:0,componentRetried:false},()=>{});
  slots[slot]=asset;images[slot]=new Blob([Buffer.from(asset.data,'base64')]);
}
assert.equal(playerCalls,2);
const b=render(p,plan,'boss');
const response=await lab.broker(b,guest),boss=response.asset;
assert.equal(response.source,'derived-enemy');assert.equal(bossCalls,1);assert.equal(response.calls[0].estimateMicrousd,2);
assert.ok(eliteBoss(boss));assert.ok(approvedGeminiArt(boss,'boss',mode));assert.equal(boss.hash,slots.enemy.hash);
assert.equal(boss.sourceReceipt.id,slots.enemy.id);assert.equal(boss.origin,'derived');
slots.boss=boss;images.boss=new Blob([Buffer.from(boss.data,'base64')]);
const config={gameType:mode,artFamily:'pixel',sourcePrompt:prompt,artPolicy:GEMINI_ART_POLICY,progression:{levels:3},bossEnabled:true,assetMeta:{slots}};
assert.ok(await currentGeneratedEntry({sourcePrompt:prompt,config,images,assetMeta:{artFamily:'pixel',generatorRevision:1,slots,assetPlan:{required:roles}}},{mode,prompt,artFamily:'pixel'}));
assert.equal(planBoss(config).verified.source,'derived-gemini-enemy');assert.match(bossNotice(planBoss(config),true),/Elite enemy/);
assert.equal(bossMotionTexture({gameConfig:config}),null);
assert.equal(approvedGeminiArt({...boss,sourceReceipt:{...boss.sourceReceipt,hash:'0'.repeat(64)}},'boss',mode),false);
const p2={...p,run:randomUUID(),cacheOnly:true},plan2=await lab.broker(p2,guest);
assert.deepEqual((await lab.broker(render(p2,plan2,'boss'),guest)).calls,[]);assert.equal(bossCalls,1);
// Explicit boss requests cannot be silently replaced by the generic enemy.
const explicit=req('Cyborg war, final boss: Dragon'),xp=await lab.broker(explicit,guest);
await lab.broker(render(explicit,xp,'enemy'),guest);
await assert.rejects(lab.broker(render(explicit,xp,'boss'),guest),e=>e.code==='art_boss_recovery');
assert.equal(bossCalls,2);
// A prior rejected generic boss can be recovered without calling Gemini.
const q=req('Cyborg war again'),qp=await lab.broker(q,guest);
const bq=render(q,qp,'boss');
// The fixture uses identical art jobs, hence use a separate fixture for prior-rejection and safety tests.
const second=fixture({geminiOnly:true,providerNames:['gemini']});
const qp2=await second.broker(q,guest),draw2=second.providers.image;
let actualBoss=0;
second.providers.image=async(provider,cue,spec,...rest)=>{if(spec.slot==='boss'){actualBoss++;throw noImage(true);}return draw2(provider,cue,spec,...rest);};
await second.broker(render(q,qp2,'enemy'),guest);
await assert.rejects(second.broker(render(q,qp2,'boss'),guest),e=>e.status===422 && !e.code);
assert.equal(actualBoss,1);
assert.ok(![...second.rows.values()].some(eliteBoss));
assert.ok([...second.holds.values()].includes(2));
// A rejected draft with a verified enemy is enough to reconstruct, even with no provider.
const third=fixture({geminiOnly:true,providerNames:['gemini']});
const tp=await third.broker(q,guest);
const tb=render(q,tp,'boss'),te=render(q,tp,'enemy');
await third.broker(te,guest);
const orig=third.providers.json;
third.providers.json=async(provider,cue,image,schema,...rest)=>{
  if(image && cue.includes('Independently review the actual frames'))return {value:{subject:true,style:true,view:true,usable:false,motion:false,feedback:'Clipping'},cost:1,model:'fixture-review'};
  return orig(provider,cue,image,schema,...rest);
};
const rebuilt=await third.broker(tb,guest);assert.ok(eliteBoss(rebuilt.asset));
const n=third.log.length;assert.deepEqual((await third.broker(tb,guest)).calls,[]);assert.equal(third.log.length,n);
console.log('PASS empty Gemini output: known usage settled, ordinary component retried, generic boss derived from exact approved enemy, cache-only replay, explicit boss and safety gates.');
