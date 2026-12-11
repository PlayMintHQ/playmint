// Explicit no-spend recovery of the user's already generated Cyborg war world.
// Read staging only; write the recovered receipt to a temporary in-memory map
// and package the exact assets inside the protected preview. No AI credentials
// are used, and reserve() is deliberately forbidden.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {providerSettings,betaCallSettings} from '../server/artProviders.js';
import {createArtBroker} from '../server/artBroker.js';
import {normalizedSpec,ART_REVISION} from '../src/game/advanced/artContract.js';
import {approvedGeminiArt,GEMINI_ART_POLICY,requiredGeminiRoles} from '../src/game/advanced/geminiArt.js';
import {eliteBoss} from '../src/game/advanced/bossRecoveryContract.js';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const env=process.env;
assert.ok(betaBranch(env));assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
const db=betaStorage(env),before=await db.readWallet(),settings=providerSettings(env),callSettings=betaCallSettings(settings);
assert.equal(Number(before.approved_micro),10000000);
const prompt='Cyborg war',mode='platformer',artFamily='pixel',guest='cyborg-readonly-qualification',run=randomUUID();
const old=await db.get('3d634326aca02fdaaa2aa56560b0521ee3ad0891510855380f73418c19a352df');
assert.ok(old?.assets?.length===10 && old.assets.every(a=>a.mode===mode && !a.artFamily && !a.referenceIdentity));
const roles=requiredGeminiRoles(mode),context={mode,prompt,slots:Object.fromEntries(roles.map(slot=>[slot,null])),missing:[{role:'art-direction',subject:prompt}]};
const activeKey=hash(['plan',ART_REVISION,GEMINI_ART_POLICY,guest,context]);
const local=new Map([[activeKey,old]]);
const storage={...db,get:async key=>local.has(key)?local.get(key):db.get(key),put:async(key,value)=>local.set(key,value),claim:async()=>true,release:async()=>{},reserve:async()=>assert.fail('Paid call forbidden'),settle:async()=>assert.fail('Paid settlement forbidden')};
const broker=createArtBroker({secret:'cyborg-no-spend-qualification',settings,callSettings,storage,providers:{}});
const plan=await broker({action:'plan',run,...context},guest);assert.deepEqual(plan.calls,[]);
const assets={},root='dist/qualified-world/cyborg';await mkdir(root,{recursive:true});
for(const item of plan.assets){
  const response=await broker({action:'render',run,ticket:item.ticket},guest);
  assert.deepEqual(response.calls,[]);assert.ok(approvedGeminiArt(response.asset,item.slot,mode,artFamily));
  const {data,...meta}=response.asset;
  assert.equal(createHash('sha256').update(Buffer.from(data,'base64')).digest('hex'),meta.hash);
  assert.equal(response.source,item.slot==='boss'?'derived-enemy':'generated-cache');
  await writeFile(root+'/'+meta.hash+'.png',Buffer.from(data,'base64'));assets[item.slot]=meta;
}
assert.ok(eliteBoss(assets.boss));assert.equal(assets.boss.hash,assets.enemy.hash);
assert.deepEqual(Object.keys(assets),roles);
await writeFile(root+'/world.json',JSON.stringify({mode,artFamily,prompt,world:plan.world,style:plan.style,reuse:[],assets}));
const after=await db.readWallet();
console.log('CYBORG RECOVERED: 9 actual approved Gemini components + 1 explicitly derived elite enemy boss; no provider dispatch; wallet '+before.held_micro+' -> '+after.held_micro+'.');
