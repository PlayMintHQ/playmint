// Explicit, protected preview qualification. Builds of the creator never run this command.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {betaCallSettings,providerBackend,providerSettings} from '../server/artProviders.js';
import {createArtBroker,guestKey,publishedPlanKey} from '../server/artBroker.js';
import {GEMINI_ART_POLICY} from '../src/game/advanced/geminiArt.js';
import {ART_REVISION,normalizedSpec} from '../src/game/advanced/artContract.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const env=process.env;
async function qualify(){
  const [cap,sourceKey,mode,artFamily,prompt]=process.argv.slice(2);
  const approvedMicro=new Map([['--approved-3-usd',3000000],['--approved-5-usd',5000000],['--approved-10-usd',10000000]]).get(cap);
  const replayOnly=cap==='--verified-cache';
  assert.ok(replayOnly || approvedMicro,'An explicit approved staging budget of 3, 5 or 10 USD is required.');
  assert.match(sourceKey,/^[a-f0-9]{64}$/);
  assert.ok(betaBranch(env) && env.PM_ART_BROKER_ENABLED==='1' && env.PM_ART_PAID_APPROVED==='1');
  assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
  const storage=betaStorage(env);
  if(!replayOnly)assert.equal(Number((await storage.readWallet()).approved_micro),approvedMicro);
  const saved=await storage.get(sourceKey);
  const bossOff=process.argv.includes('--without-boss');
  if(bossOff)assert.ok(['platformer','shooter'].includes(mode) && saved.assets.some(a=>a.slot==='boss'));
  const old=bossOff?{...saved,assets:saved.assets.filter(a=>a.slot!=='boss')}:saved;
  assert.ok(old?.assets?.length && old.assets.every(a=>a.mode===mode && (a.artFamily || 'pixel')===artFamily));
  const slots=Object.fromEntries([...old.assets.map(a=>[a.slot,null]),...old.reuse.map(a=>[a.slot,a.id])]);
  const context={mode,prompt,slots,missing:[{role:'art-direction',subject:prompt}],...(artFamily!=='pixel'?{artFamily}:{}),...(bossOff?{bossEnabled:false}:{})};
  const run=randomUUID(),guest=guestKey(storage.ticketSecret,'preview-world-qualification');
  const activeKey=hash(['plan',ART_REVISION,GEMINI_ART_POLICY,guest,context]);
  // Use the explicitly supplied plan for this run without copying it between visitor caches.
  const source={...storage,get:key=>key===activeKey?Promise.resolve(old):storage.get(key)};
  const settings=providerSettings(env),callSettings=betaCallSettings(settings);
  const upstream=providerBackend(env,callSettings,{meteredLite:process.argv.includes('--metered-lite')});
  if(process.argv.includes('--review-only')){
    assert.ok(upstream.measuredCeiling);
    const quote=upstream.measuredCeiling;
    upstream.measuredCeiling=(operation,...args)=>{
      assert.equal(operation,'review','This retry can only review an existing Gemini image.');
      return quote(operation,...args);
    };
  }
  const cacheOnly=replayOnly || bossOff || process.argv.includes('--cache-only');
  const broker=createArtBroker({secret:storage.ticketSecret,settings,callSettings,storage:source,providers:cacheOnly?{}:upstream});
  const plan=await broker({action:'plan',run,...context,...(cacheOnly?{cacheOnly:true}:{})},guest);
  assert.equal(plan.calls.length,0);
  console.log('WORLD START',run,plan.assets.length);
  const root='dist/qualified-world',assets={};
  await mkdir(root,{recursive:true});
  let failures=0;
  for(const item of plan.assets){
    try{
      const answer=await broker({action:'render',run,ticket:item.ticket},guest);
      assert.ok(answer.asset?.qa?.usable && answer.asset?.qa?.style);
      const {data,...meta}=answer.asset;
      assert.equal(meta.id,'generated-'+hash(normalizedSpec(old.assets.find(a=>a.slot===item.slot))));
      await writeFile(root+'/'+meta.hash+'.png',Buffer.from(data,'base64'));
      assets[item.slot]=meta;
      console.log('WORLD ASSET',item.slot,answer.source,meta.hash);
    }catch(error){
      console.log('WORLD STOP',item.slot,error.status || 'error',String(error.message).replace(/https?:\/\/\S+|AIza[\w-]+|sb_secret_[\w-]+/g,'[redacted]').slice(0,200));
      if(error.status!==422 || ++failures>=2)break;
    }
  }
  const wallet=await storage.readWallet();
  console.log('WORLD SUMMARY',Object.keys(assets).length,plan.assets.length,wallet.held_micro,run);
  if(Object.keys(assets).length===plan.assets.length){
    // The operator explicitly qualified this entire world for public preview.
    assert.equal(plan.reuse.length,0);
    await storage.put(publishedPlanKey(mode,prompt,artFamily,context.bossEnabled),old);
    const replayRun=randomUUID(),visitor=guestKey(storage.ticketSecret,'fresh-preview-visitor-'+replayRun);
    const reader=createArtBroker({secret:storage.ticketSecret,settings,callSettings,storage,providers:{}});
    const replay=await reader({action:'plan',run:replayRun,cacheOnly:true,...context},visitor);
    assert.deepEqual(replay.calls,[]);
    for(const entry of replay.assets){
      const response=await reader({action:'render',run:replayRun,ticket:entry.ticket},visitor);
      assert.equal(response.source,'generated-cache');
      assert.deepEqual(response.calls,[]);
      assert.equal(response.asset.hash,assets[entry.slot].hash);
    }
    console.log('WORLD REPLAY',replay.assets.length,'fresh guest, exact cache, zero provider calls');
    await writeFile(root+'/world.json',JSON.stringify({mode,artFamily,prompt,...(bossOff?{bossEnabled:false}:{}),world:plan.world,style:plan.style,reuse:plan.reuse,assets}));
  }
}
await qualify();
