import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.argv[2] || '@electric-sql/pglite');
import {fixture} from './art-provider-double.mjs';
import {accountArt} from '../server/creationAccounting.js';
import {createArtBroker} from '../server/artBroker.js';
import {requiredGeminiRoles} from '../src/game/advanced/geminiArt.js';
const db=new PGlite();
const sql=async(q,args)=>(await db.query(q,args)).rows;
try{
  await db.exec('create role anon;create role authenticated;create role service_role;');
  for(const f of ['unified_art_beta','gemini_uncapped_preproduction','staging_generation_economics'])await db.exec(await readFile('./supabase/manual/'+f+'.sql','utf8'));
  const lab=fixture({geminiOnly:true,providerNames:['gemini']});
  const storage={...lab.storage,
   creationEvent:async(k,g,e,d)=>(await sql('select public.pm_creation_event($1,$2,$3,$4) as v',[k,g,e,d]))[0].v,
   reserve:async({id,run,guest,ceiling,route})=>assert.equal((await sql('select public.pm_art_hold($1,$2,$3,$4,$5,0,0) as v',[id,run,guest,ceiling,route]))[0].v,true),
   settle:async(id,actual,calls,outcome)=>assert.equal((await sql('select public.pm_art_settle_receipts($1,$2,$3,$4) as v',[id,actual,JSON.stringify(calls),outcome]))[0].v,true)};
  let cold=0,warm=0;
  for(const mode of ['runner','platformer','shooter'])for(const family of ['pixel','illustrated','cinematic']){
    const guest=mode+family,slots=Object.fromEntries(requiredGeminiRoles(mode).map(s=>[s,null])),prompt='A glass observatory '+guest;
    const call=(body)=>accountArt({body,guest,storage,execute:s=>createArtBroker({secret:'test-only-signing-key',providers:lab.providers,settings:lab.settings,storage:s,geminiOnly:true})(body,guest)});
    for(const cached of [false,true]){
      const run=randomUUID(),before=lab.log.length;
      const p=await call({action:'plan',run,mode,artFamily:family,prompt,slots,missing:[{role:'art-direction',subject:prompt}]});
      for(const a of p.assets){const result=await call({action:'render',run,ticket:a.ticket});if(cached){assert.equal(result.source,'generated-cache');warm++;}else cold++;}
      assert.equal((await sql('select quota_unit from pm_creation where run=$1',[run]))[0].quota_unit,false);
      await call({action:'played',run});await call({action:'played',run});
      assert.equal((await sql('select quota_unit from pm_creation where run=$1',[run]))[0].quota_unit,!cached);
      if(cached)assert.equal(lab.log.length,before);
    }
  }
  const before=(await sql("select * from pm_unit_economics(now()-interval '1 hour',now()+interval '1 hour',1) where mode='runner' and family='pixel'"))[0];
  assert.equal(+before.quota_games,1);assert.equal(+before.playable,2);assert.equal(+before.cache_rate,.5);assert.equal(before.invoiced_usd,null);
  const k=randomUUID();
  await storage.creationEvent(k,'failure','open',{tier:'free',mode:'runner',family:'pixel',key:k});
  await storage.creationEvent(k,'failure','admit',{});
  await storage.reserve({id:'failed-op',run:k,guest:'failure',ceiling:60000,route:'gemini:image'});
  await storage.creationEvent(k,'failure','failed',{});
  const totals=async()=>(await sql("select * from pm_unit_economics(now()-interval '1 hour',now()+interval '1 hour',1) where mode='runner' and family='pixel'"))[0];
  assert.equal((await totals()).band,'unmeasured');
  await storage.settle('failed-op',55000,[{operation:'image',estimateMicrousd:55000,regeneration:true}],'rejected');
  const after=await totals();assert.equal(after.band,'critical');assert.equal(+after.failures,1);assert.equal(+after.quota_games,1);
  assert.ok(Math.abs(+after.estimated_eur_per_new_game-(+before.estimated_eur_per_new_game+.055))<1e-8);
  console.log('PASS 9 cold/9 warm, '+cold+' generated slots, '+warm+' exact cache responses. Paid operations on warm replay 0. Failed costs included, pending disables threshold, 0.05 EUR critical, unreconciled billing null.');
}finally{await db.close();}
