// Fixed, opt-in trial. Normal builds and the creator never execute this file.
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {betaCallSettings,providerBackend,providerSettings} from '../server/artProviders.js';
import {createArtBroker,guestKey} from '../server/artBroker.js';
import {paintedSlots,paintedStarts} from '../src/game/advanced/artFamilies.js';
const env=process.env;
async function run(){
  assert.ok(betaBranch(env) && env.PM_ART_BROKER_ENABLED==='1' && env.PM_ART_PAID_APPROVED==='1');
  assert.equal(process.argv[2],'--approved-1.40-usd');
  assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
  const storage=betaStorage(env);
  assert.equal(Number((await storage.readWallet()).approved_micro),1400000);
  const settings=providerSettings(env),callSettings=betaCallSettings(settings);
  assert.ok(callSettings.gemini?.reuseTerms);
  const broker=createArtBroker({secret:storage.ticketSecret,settings,callSettings,storage,providers:providerBackend(env,callSettings)});
  const mode='platformer',artFamily='illustrated',edit='Remplace uniquement le cristal à ramasser par une lanterne ronde en ambre avec une poignée en bronze.';
  const id='21a37b52-2e5e-46e9-92a9-0c609ed5cc21';
  const guest=guestKey(storage.ticketSecret,'preview-three-style-qualification');
  const body={action:'plan',run:id,mode,artFamily,prompt:paintedStarts[mode].fr+'\nEdit: '+edit,
    slots:Object.fromEntries(Object.entries(paintedSlots(mode,artFamily)).map(([role,record])=>[role,record.id])),
    missing:[{role:'edit',subject:edit}]};
  const plan=await broker(body,guest);
  assert.deepEqual(plan.assets.map(x=>x.slot),['collectible']);
  assert.ok(plan.reuse.every(({slot,id})=>body.slots[slot]===id));
  const result=await broker({action:'render',run:id,ticket:plan.assets[0].ticket},guest);
  const a=result.asset;
  assert.equal(a.artFamily,artFamily);assert.equal(a.role,'collectible');assert.equal(a.mode,mode);assert.ok(a.qa.usable && a.qa.style);
  const repeat=await broker(body,guest);
  const restored=await broker({action:'render',run:id,ticket:repeat.assets[0].ticket},guest);
  assert.equal(restored.asset.hash,a.hash);assert.equal(restored.source,'generated-cache');assert.deepEqual([...repeat.calls,...restored.calls],[]);
  const receipt={mode,artFamily,edit,scope:'one new collectible',subject:a.subject,modelCalls:[...plan.calls,...result.calls],
    id:a.id,hash:a.hash,review:a.qa,repeatCalls:0};
  const out='dist/comparisons/gemini-preview';await mkdir(out,{recursive:true});
  await writeFile(out+'/illustrated-lantern.png',Buffer.from(a.data,'base64'));
  await writeFile(out+'/illustrated-lantern.json',JSON.stringify(receipt,null,2));
  console.log('Verified creator style trial',JSON.stringify(receipt));
}
try{await run();}catch(e){console.error('Creator style trial stopped',e.status || e.code || e.name,
  String(e.message).replace(/https?:\/\/\S+|AIza[\w-]+|sb_secret_[\w-]+/g,'[redacted]').slice(0,200));process.exitCode=1;}
