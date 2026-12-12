import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,testImage} from './art-provider-double.mjs';
import {geminiRoles,approvedGeminiArt,GEMINI_ART_POLICY} from '../src/game/advanced/geminiArt.js';
import {STATIC_BOSS,bossUpgradeRequest,simplifiedBoss} from '../src/game/advanced/bossRecoveryContract.js';
import {ARENA_THREE_QUARTER} from '../src/game/advanced/arenaPerspective.js';
import {currentGeneratedEntry} from '../src/game/advanced/generatedArt.js';
import {geminiQuickEdit} from '../src/game/advanced/quickEdits.js';
import {requestVisualComponent} from '../src/game/advanced/visualRetry.js';
import {planBoss,bossNotice} from '../src/game/bosses/profile.js';
import {bossMotionTexture} from '../src/game/bosses/motion.js';
import {staticBossSpec,assertStaticBossMargin,staticBossEncounter} from '../server/bossRecovery.js';
const guest='boss-recovery-fixture',prompt='Cyborg war, final boss: Cyborg Warden',good={subject:true,style:true,view:true,usable:true,motion:true,feedback:''};
const full=(mode,family='pixel')=>({action:'plan',run:randomUUID(),mode,prompt,...(family==='pixel'?{}:{artFamily:family}),...(mode==='shooter'?{arenaPerspective:ARENA_THREE_QUARTER}:{}),slots:Object.fromEntries(geminiRoles[mode].map(s=>[s,null])),missing:[{role:'art-direction',subject:prompt}]});
function labFor({rejectAtlas=true,rejectStill=false,invalidMotion=false,badImage=false,cap=Infinity}={}){
  const lab=fixture({geminiOnly:true,providerNames:['gemini'],cap,planOverride:(ctx,p)=>ctx.bossUpgradeFrom?{...p,assets:[{slot:'boss',subject:'New armored boss',body:'other',addresses:[0]}]}:p});
  const original=lab.providers.json,draw=lab.providers.image;
  const stats={bossSheets:0,still:0,other:0,review:0,motion:0};
  let reject=rejectAtlas;
  lab.allowAtlas=()=>{reject=false;};
  lab.stats=stats;
  lab.providers.image=async(provider,cue,spec,...rest)=>{
    if(spec.slot==='boss'){
      if(spec.frames){
        stats.bossSheets++;assert.match(cue,/18 percent transparent padding/);
        if(stats.bossSheets===2)assert.match(cue,/previous drawing was rejected/);
        if(badImage){lab.log.push('gemini:image');return {value:await testImage(spec,true),cost:3,model:'fixture-image'};}
      }else{stats.still++;assert.match(cue,/ONE complete isolated standing boss/);assert.match(cue,/not a spritesheet or collage/);}
    }else stats.other++;
    return draw(provider,cue,spec,...rest);
  };
  lab.providers.json=async(provider,cue,image,schema,...rest)=>{
    if(image && schema?.properties?.prepare){stats.motion++;if(invalidMotion){lab.log.push('gemini:review');return {value:{usable:false},cost:1,model:'fixture-review'};}}
    if(image && cue.includes('Independently review the actual frames')){
      stats.review++;lab.log.push('gemini:review');
      return {value:reject?{...good,usable:false,motion:false,feedback:'Clipped limbs'}:good,cost:1,model:'fixture-review'};
    }
    if(image && cue.includes('SINGLE still boss sprite')){
      lab.log.push('gemini:review');
      return {value:{...good,usable:!rejectStill,name:'Cyborg Warden',action:'projectile'},cost:1,model:'fixture-review'};
    }
    return original(provider,cue,image,schema,...rest);
  };
  return lab;
}
const render=(p,plan,slot)=>({action:'render',run:p.run,ticket:plan.assets.find(a=>a.slot===slot).ticket});
const recover=async(lab,b,cacheOnly=false)=>{const repairs=[];const state={total:0,componentRetried:false,bossRetries:0};const value=await requestVisualComponent(body=>lab.broker(body,guest),b,null,state,error=>repairs.push(error.artCalls || error.calls),cacheOnly);return {value,repairs,state};};
for(const [mode,family] of [['platformer','pixel'],['shooter','illustrated'],['platformer','cinematic']]){
  const lab=labFor(),p=full(mode,family),plan=await lab.broker(p,guest),slots={},images={};
  // Exercise all components, not just the boss, and check one complete verified entry.
  for(const slot of geminiRoles[mode].filter(s=>s!=='boss')){
    const {asset}=await lab.broker(render(p,plan,slot),guest);
    slots[slot]=asset;images[slot]=new Blob([Buffer.from(asset.data,'base64')]);
  }
  const b=render(p,plan,'boss'),before=lab.stats.other;
  const {value:{asset},repairs,state}=await recover(lab,b);
  assert.equal(state.bossRetries,2);assert.equal(repairs.length,2);
  assert.equal(lab.stats.bossSheets,2);assert.equal(lab.stats.still,1);assert.equal(lab.stats.other,before);
  assert.ok(simplifiedBoss(asset));assert.equal(asset.bossPresentation,STATIC_BOSS);
  assert.ok(approvedGeminiArt(asset,'boss',mode,family));
  assert.equal(asset.encounter.action,'projectile');assert.equal(asset.frames.clips,undefined);
  assert.equal(asset.arenaPerspective,p.arenaPerspective);
  slots.boss=asset;images.boss=new Blob([Buffer.from(asset.data,'base64')]);
  const brief={mode,prompt,artFamily:family,...(p.arenaPerspective?{arenaPerspective:p.arenaPerspective}:{})};
  const config={gameType:mode,artFamily:family,sourcePrompt:prompt,artPolicy:GEMINI_ART_POLICY,progression:{levels:3},bossEnabled:true,assetMeta:{slots}};
  const entry={sourcePrompt:prompt,config,images,assetMeta:{artFamily:family,generatorRevision:1,slots,assetPlan:{required:geminiRoles[mode]}}};
  assert.ok(await currentGeneratedEntry(entry,brief));
  const boss=planBoss(config);
  assert.equal(boss?.generated,true);assert.equal(boss?.simplified,true);assert.match(bossNotice(boss,true),/still sprite/);
  assert.equal(bossMotionTexture({gameConfig:config}),null);
  const old=lab.log.length;
  assert.deepEqual((await lab.broker(b,guest)).calls,[]);
  for(const slot of geminiRoles[mode].filter(s=>s!=='boss'))assert.deepEqual((await lab.broker(render(p,plan,slot),guest)).calls,[]);
  assert.equal(lab.log.length,old);
  assert.equal([...lab.holds.values()].reduce((a,b)=>a+b,0),1+(before*4)+3+1+1+3+1+1+3+1);
  // A later upgrade must generate a new boss id, not replay the simplified one.
  lab.allowAtlas();
  const edit=geminiQuickEdit(config,'Améliore le boss');assert.ok(edit.artEdit);
  const up={...p,run:randomUUID(),prompt:edit.world,slots:Object.fromEntries(Object.entries(slots).map(([s,a])=>[s,a.id])),missing:[{role:'edit',subject:edit.artEdit}]};
  const upgradedPlan=await lab.broker(up,guest);assert.deepEqual(upgradedPlan.assets.map(a=>a.slot),['boss']);
  const upgraded=await lab.broker(render(up,upgradedPlan,'boss'),guest);
  assert.notEqual(upgraded.asset.id,asset.id);assert.equal(upgraded.asset.bossPresentation,undefined);assert.equal(lab.stats.other,before);
}
for(const options of [{rejectStill:true},{invalidMotion:true},{badImage:true}]){
  const lab=labFor(options),p=full('platformer'),plan=await lab.broker(p,guest),b=render(p,plan,'boss');
  if(options.rejectStill){
    await assert.rejects(recover(lab,b),/simplified boss did not pass/);
    assert.ok(![...lab.rows.values()].some(a=>a.origin==='generated'));
  }else{
    const {value}=await recover(lab,b);assert.ok(simplifiedBoss(value.asset));
  }
  assert.equal(lab.stats.bossSheets,2);assert.equal(lab.stats.still,1);
}
// A paid no-image response must also exhaust the still fallback on subsequent user attempts.
const noStill=labFor(),draw=noStill.providers.image;
noStill.providers.image=async(provider,cue,spec,...rest)=>{
  if(spec.slot==='boss' && !spec.frames)throw Object.assign(Error('Missing image'),{
    status:422,providerNoImage:true,completedProviderResponse:{cost:2,model:'fixture-image'}});
  return draw(provider,cue,spec,...rest);
};
for(const first of [true,false]){
  const request=full('platformer'),plan=await noStill.broker(request,guest),holds=noStill.holds.size;
  await assert.rejects(recover(noStill,render(request,plan,'boss')),e=>e.code==='art_boss_static_rejected');
  if(!first)assert.equal(noStill.holds.size,holds);
}
const limited=labFor({cap:10}),p=full('platformer'),plan=await limited.broker(p,guest);
await assert.rejects(recover(limited,render(p,plan,'boss')),/budget/);
assert.equal(limited.stats.bossSheets,1);assert.equal(limited.stats.still,0);
const cache=labFor(),q=full('platformer'),qPlan=await cache.broker(q,guest);
await assert.rejects(recover(cache,render(q,qPlan,'boss'),true),e=>e.code==='art_boss_recovery');
assert.equal(cache.stats.bossSheets,1);
assert.ok(bossUpgradeRequest('Improve boss animation'));assert.ok(!bossUpgradeRequest('Improve boss animation and give me five lives'));
assert.equal(staticBossEncounter({...good,name:'Warden',action:'unsupported'}),null);
console.log('PASS boss recovery: two isolated atlas attempts, separately reviewed still, all three art styles, complete verified entry, preserved other assets, explicit later upgrade, budget and rejection gates.');
