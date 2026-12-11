import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './art-provider-double.mjs';
import {geminiRoles,surpriseBrief,pixelDirection} from '../src/game/advanced/geminiArt.js';
import {currentGeneratedEntry,openArtKey} from '../src/game/advanced/generatedArt.js';
import {geminiQuickEdit} from '../src/game/advanced/quickEdits.js';

const settings=['Samurai in modern city with monsters','Cyborg war','Ninja in japan city','Space ship world',
  'An orchard on a comet with glass beekeepers','Des archivistes sous un océan de nuages','A village of ceramic moths',
  'Une mine de sel dans une baleine mécanique','A floating greenhouse patrolled by owls',
  'Un théâtre de papier dans les dunes','An observatory inside a frozen volcano','Une capitale sur des rails de cuivre',
  'An abandoned tide-powered clock','Des méduses dans un palais de basalte'];
const samples=['lava runner','ice quest','forest sprint'];
const guest='private-simulated-visitor';
const lab=fixture({geminiOnly:true});
lab.storage.search=async()=>assert.fail('Catalog lookup attempted');
const original=lab.providers.json;
lab.providers.json=async(provider,instruction,...rest)=>{
  assert.equal(provider,'gemini');
  if(!rest[0]){
    const ctx=JSON.parse(instruction.split('\n').at(-1));
    assert.deepEqual(ctx.catalog,{});assert.deepEqual(ctx.reviewedAssets,[]);
    if(!ctx.artFamily)assert.ok(instruction.includes(pixelDirection));
  }
  return original(provider,instruction,...rest);
};
let fresh=0,prepared=0,empty=0;
for(const [mode,roles] of Object.entries(geminiRoles)){
  for(const family of ['pixel','illustrated','cinematic']){
    for(const text of [...settings,...samples,'']){
      const prompt=text || surpriseBrief(mode);
      const body={action:'plan',run:randomUUID(),mode,...(family==='pixel'?{}:{artFamily:family}),prompt,
        slots:Object.fromEntries(roles.map(role=>[role,null])),missing:[{role:'art-direction',subject:prompt}]};
      const plan=await lab.broker(body,guest),repeat=await lab.broker({...body,run:randomUUID()},guest);
      assert.equal(plan.calls.length,1);assert.deepEqual(repeat.calls,[]);
      assert.deepEqual(plan.reuse,[]);assert.deepEqual(plan.assets.map(a=>a.slot),roles);
      if(!text)empty++;else if(samples.includes(text))prepared++;else fresh++;
    }
  }
}

const mode='platformer',prompt=settings[0],roles=geminiRoles[mode];
const req={action:'plan',run:randomUUID(),prompt,mode,artFamily:'cinematic',
  slots:Object.fromEntries(roles.map(k=>[k,null])),missing:[{role:'art-direction',subject:prompt}]};
const plan=await lab.broker(req,guest);
const slots={},images={};
for(const job of plan.assets){
  const body={action:'render',run:req.run,ticket:job.ticket};
  const {asset}=await lab.broker(body,guest);
  const hit=await lab.broker(body,guest);
  assert.deepEqual(hit.calls,[]);assert.equal(hit.asset.hash,asset.hash);
  assert.ok(asset.provenance.every(p=>p.provider==='gemini'));
  slots[job.slot]=asset;images[job.slot]=new Blob([Buffer.from(asset.data,'base64')]);
}
const entry={sourcePrompt:prompt,config:{gameType:mode},images,assetMeta:{artFamily:'cinematic',generatorRevision:1,slots,assetPlan:{required:roles}}};
const brief={prompt,mode,artFamily:'cinematic'};
assert.ok(await currentGeneratedEntry(entry,brief));
for(const invalid of [{origin:'playmint'},{rights:[]},{provenance:[{provider:'flux',operation:'image',model:'test'}]},
  {artFamily:'illustrated'},{mode:'runner'},{role:'boss'},{qa:{...slots.player.qa,motion:false}}]){
  const changed={...entry,assetMeta:{...entry.assetMeta,slots:{...slots,player:{...slots.player,...invalid}}}};
  assert.equal(await currentGeneratedEntry(changed,brief),false);
}
assert.equal(await currentGeneratedEntry({...entry,images:{...images,player:new Blob(['corrupt'])}},brief),false);
assert.equal(await currentGeneratedEntry({...entry,images:{...images,hazard:images.player}},brief),false);
const edit={...req,run:randomUUID(),slots:{...req.slots,player:'knight-side'},missing:[{role:'edit',subject:'New player'}]};
await assert.rejects(lab.broker(edit,guest),/verified Gemini/);
const dishonest=fixture({geminiOnly:true,planOverride:(_,p)=>({...p,reuse:[{slot:'player',id:'knight-side',addresses:[0]}]})});
await assert.rejects(dishonest.broker(req,guest),/catalog selection/);
const denied=fixture({geminiOnly:true,approved:false});
await assert.rejects(denied.broker(req,guest),/budget/);assert.deepEqual(denied.log,[]);
for(const family of ['pixel','illustrated','cinematic']){
  const cfg={gameType:mode,artFamily:family,sourcePrompt:prompt};
  for(const instruction of ['Replace enemies with skeletons','Change the exit to an amethyst portal','Change the world to forest']){
    const edit=geminiQuickEdit(cfg,instruction);
    assert.ok(edit.artEdit?.includes(instruction));assert.deepEqual(edit.changes,{});
  }
  const combined=geminiQuickEdit(cfg,'Replace my hero with a blue fox and give me 6 hearts');
  assert.equal(combined.changes.playerHearts,6);assert.ok(combined.artEdit.includes('blue fox'));
}
console.log('Simulated Gemini plans and exact replays:',{fresh,prepared,empty});
console.log('Ten reviewed simulated components, cache integrity, source isolation, budget refusal and Quick Edit passed.');

// A cold Quick Start cannot reserve money. Its signed render tickets retain that
// restriction even if an asset disappears between the plan and the image request.
const quick=fixture({geminiOnly:true});
const isMiss=e=>e.code==='art_cache_miss' && e.status===409;
const quickBody=(body)=>({...body,cacheOnly:true,run:randomUUID()});
const cold=quickBody(req);
await assert.rejects(quick.broker(cold,guest),isMiss);
assert.equal(quick.log.length,0);assert.equal(quick.holds.size,0);
const build=await quick.broker(req,guest);
const partial=await quick.broker(cold,guest);
const before=quick.log.length,held=quick.holds.size;
await assert.rejects(quick.broker({action:'render',run:cold.run,ticket:partial.assets[0].ticket,cacheOnly:false},guest),isMiss);
assert.equal(quick.log.length,before);assert.equal(quick.holds.size,held);
await assert.rejects(quick.broker(quickBody(req),'another-visitor'),isMiss);
for(const item of build.assets)await quick.broker({action:'render',run:req.run,ticket:item.ticket},guest);
const cached=await quick.broker(cold,guest),calls=quick.log.length,holds=quick.holds.size;
for(const item of cached.assets){
  const hit=await quick.broker({action:'render',run:cold.run,ticket:item.ticket},guest);
  assert.equal(hit.source,'generated-cache');assert.deepEqual(hit.calls,[]);
}
assert.equal(quick.log.length,calls);assert.equal(quick.holds.size,holds);
const basic=surpriseBrief(req.mode);
const blank={...req,run:randomUUID(),prompt:basic,missing:[{role:'art-direction',subject:basic}]};
await quick.broker(blank,guest);
assert.deepEqual((await quick.broker(quickBody(blank),'another-visitor')).calls,[]);
await assert.rejects(quick.broker(quickBody({...blank,artFamily:'illustrated'}),'another-visitor'),isMiss);
console.log('Quick Start: cold, incomplete, warm and visitor-scoped cache; zero calls and reservations during playback.');

for(const mode of ['platformer','shooter']){
  const roles=geminiRoles[mode].filter(role=>role!=='boss');
  const body={...req,mode,bossEnabled:false,run:randomUUID(),slots:Object.fromEntries(roles.map(role=>[role,null]))};
  const plan=await lab.broker(body,guest);
  assert.deepEqual(plan.assets.map(a=>a.slot),roles);
  await assert.rejects(lab.broker({...body,run:randomUUID(),bossEnabled:true},guest),/complete Gemini art plan/);
  assert.notEqual(openArtKey(mode,prompt,'cinematic',false),openArtKey(mode,prompt,'cinematic'));
}
const encounter=slots.boss.encounter;
assert.equal(encounter.action,'strike');
assert.equal(encounter.name,'Tide Sentinel');
assert.deepEqual(slots.boss.frames.clips.prepare,[4,5]);
assert.deepEqual(slots.boss.frames.clips.attack,[5,6,7]);
assert.deepEqual(slots.boss.frames.clips.recover,[7,4]);
