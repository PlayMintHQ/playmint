// Explicit, one-off provider qualification. Never part of npm build or test.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {GoogleGenAI} from '@google/genai';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {providerBackend,providerSettings} from '../server/artProviders.js';
import {createArtBroker,guestKey} from '../server/artBroker.js';
import {interpretArt} from '../src/game/advanced/brief.js';
import {candidateSlots} from '../src/game/advanced/generatedArt.js';
import {PRICED_TEXT_MODEL} from '../server/geminiBudgetPricing.js';

const env=process.env;
const mode='platformer';
const original='Forest with spiders';
const edit='Replace only the distant background with a pixel-art panorama of violet amethyst spires and a large turquoise moon. Keep the hero, enemies, terrain and all other layers.';
const run='2bab58ac-cbb4-4cc7-81f2-4ed47f84f604';
let phase='configuration';
async function qualify(){
  assert.ok(betaBranch(env) && env.PM_ART_BROKER_ENABLED==='1' && env.PM_ART_PAID_APPROVED==='1');
  assert.equal(process.argv[2],'--approved-1.40-usd');
  assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
  const storage=betaStorage(env);
  const wallet=await storage.readWallet();
  assert.equal(Number(wallet.approved_micro),1400000);
  const settings=providerSettings(env);
  assert.deepEqual(Object.keys(settings),['gemini']);
  phase='model availability';
  const client=new GoogleGenAI({apiKey:env.GEMINI_API_KEY,httpOptions:{timeout:15000,retryOptions:{attempts:1}}});
  for(const model of [PRICED_TEXT_MODEL,'gemini-3.1-flash-image']){
    await client.models.get({model});
  }
  const guest=guestKey(storage.ticketSecret,'preview-art-qualification');
  const broker=createArtBroker({secret:storage.ticketSecret,storage,settings,providers:providerBackend(env,settings)});
  const slots=candidateSlots(interpretArt(original,mode));
  const body={action:'plan',run,mode,prompt:original+'\nEdit: '+edit,slots,missing:[{role:'edit',subject:edit}]};
  phase='plan';
  const plan=await broker(body,guest);
  assert.deepEqual(plan.assets.map(job=>job.slot),['background_far'],'The pilot permits one new background.');
  assert.ok((plan.reuse||[]).every(({slot,id})=>slots[slot]===id),'Unexpected change to existing artwork');
  phase='image and review';
  const render=ticket=>broker({action:'render',run,ticket},guest);
  const {asset,source,calls}=await render(plan.assets[0].ticket);
  assert.equal(asset.origin,'generated');
  assert.equal(asset.width,768);
  assert.equal(asset.height,432);
  assert.ok(['usable','subject','style','view','motion'].every(k=>asset.qa[k]===true));
  const bytes=Buffer.from(asset.data,'base64');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.hash);
  phase='repeat';
  const replayPlan=await broker(body,guest);
  assert.deepEqual(replayPlan.calls,[]);
  const replay=await render(replayPlan.assets[0].ticket);
  assert.equal(replay.source,'generated-cache');
  assert.deepEqual(replay.calls,[]);
  assert.equal(replay.asset.hash,asset.hash);
  const receipt={mode,original,edit,run,source,slot:asset.role,width:asset.width,height:asset.height,sha256:asset.hash,
    review:asset.qa,providers:asset.provenance,calls:[...plan.calls,...calls],repeat:{source:replay.source,calls:replay.calls.length}};
  const out='dist/comparisons/gemini-preview';
  await mkdir(out,{recursive:true});
  await writeFile(out+'/art.png',bytes);
  await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');
  console.log('Gemini preview verified',JSON.stringify({source,hash:asset.hash,replay:replay.source,calls:receipt.calls.length}));
}
try{await qualify();}catch(error){
  // Provider SDK errors can include the full response. Keep logs limited to its reason and status.
  let message=String(error.message||'').slice(0,320);
  try{const parsed=JSON.parse(error.message);message=String(parsed.error?.message||parsed.message||'Provider error');}catch{}
  message=message.replace(/https?:\/\/\S+|AIza[\w-]+|sb_secret_[\w-]+/g,'[redacted]');
  console.error('Preview qualification failed',phase,error.status||error.code||'',message.slice(0,260));
  process.exitCode=1;
}
