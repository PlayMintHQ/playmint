import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fixture} from './art-provider-double.mjs';
import {requiredGeminiRoles} from '../src/game/advanced/geminiArt.js';
const {PGlite}=await import(process.argv[2] || '@electric-sql/pglite');
const db=new PGlite();
try{
  await db.exec('create role anon; create role authenticated; create role service_role;');
  for(const name of ['unified_art_beta','gemini_uncapped_preproduction','staging_generation_economics'])
    await db.exec(await readFile(new URL('../supabase/manual/'+name+'.sql',import.meta.url),'utf8'));
  const query=async(sql,params)=>(await db.query(sql,params)).rows[0];
  const event=async(k,who,op,details={})=>(await query('select public.pm_creation_event($1,$2,$3,$4) as state',[k,who,op,JSON.stringify(details)])).state;
  const open=(k,who,tier)=>event(k,who,'open',{tier,mode:'runner',family:'pixel',key:k});
  const session=async(who,tier)=>{const k=randomUUID();assert.equal(await open(k,who,tier),'ok');return k;};
  for(const [tier,limit] of Object.entries({free:3,founder:50,creator:100,premium:200})){
    // Preceding monthly completions are fixture rows. Exercise the last and next unit through the RPC.
    await db.query("insert into public.pm_creation(run,actor,brief_key,mode,family,tier,state,quota_unit,started) select gen_random_uuid(),$1,'past','runner','pixel',$1,'played',true,now()-interval '1 hour' from generate_series(1,$2::integer)",[tier,limit-1]);
    const bad=await session(tier,tier);assert.equal(await event(bad,tier,'admit'),'ok');assert.equal(await event(bad,tier,'failed'),'ok');
    const k=await session(tier,tier),other=await session(tier,tier);
    assert.deepEqual(await Promise.all([event(k,tier,'admit'),event(other,tier,'admit')]),['ok','quota']);
    assert.equal(await event(k,tier,'admit'),'ok');
    assert.equal(await event(k,tier,'plan',{slots:['player','floor']}),'ok');
    assert.equal(await event(k,tier,'asset',{slot:'player',source:'generated'}),'ok');
    assert.equal(await event(k,tier,'played'),'incomplete');
    assert.equal(await event(k,'foreign','played'),'invalid');
    assert.equal(await event(k,tier,'asset',{slot:'floor',source:'generated-cache'}),'ok');
    assert.equal(await event(k,tier,'played'),'ok');assert.equal(await event(k,tier,'played'),'ok');
    assert.equal(await event(other,tier,'admit'),'quota');
    const a=await query('select count(*)::int as n from public.pm_creation where actor=$1 and quota_unit',[tier]);
    assert.equal(a.n,limit);
  }
  const guestRuns=[];
  for(let i=0;i<3;i++)guestRuns.push(await session('guest','guest'));
  assert.deepEqual(await Promise.all(guestRuns.map(k=>event(k,'guest','admit'))),['ok','ok','busy']);
  await event(guestRuns[0],'guest','failed');assert.equal(await event(guestRuns[2],'guest','admit'),'ok');
  const k=guestRuns[1];
  await db.query("select public.pm_art_hold('op',$1,'guest',100,'gemini:image',0,0)",[k]);
  const receipt=[{provider:'gemini',operation:'image',estimateMicrousd:30,regeneration:true}];
  await db.query("select public.pm_art_settle_receipts('op',30,$1,'rejected')",[JSON.stringify(receipt)]);
  const cost=await query('select * from public.pm_creation_costs where run=$1',[k]);
  assert.equal(Number(cost.recorded_microusd),30);assert.equal(cost.billed_microusd,null);assert.equal(cost.redraws,1);
  await db.exec('set role anon');await assert.rejects(db.query('select * from public.pm_creation_costs'));
  await assert.rejects(event(k,'guest','played'));await db.exec('reset role');
  console.log('PASS quota boundaries 3/50/100/200, internal retry, failure, first frame after all roles, idempotency, admission, privacy and unsettled invoice.');
}finally{await db.close();}
const lab=fixture({geminiOnly:true,providerNames:['gemini']});
const request=()=>({action:'plan',run:randomUUID(),mode:'runner',prompt:'A moonlit copper harbor',
  slots:Object.fromEntries(requiredGeminiRoles('runner').map(k=>[k,null])),missing:[{role:'art-direction',subject:'A moonlit copper harbor'}]});
const a=request(),b=request(),guest='same-creator';
const [p,q]=await Promise.all([lab.broker(a,guest),lab.broker(b,guest)]);
assert.equal(p.calls.length+q.calls.length,1);
const render=(p,run,slot)=>lab.broker({action:'render',run,ticket:p.assets.find(a=>a.slot===slot).ticket},guest);
const floor=await render(p,a.run,'floor');
const original=lab.providers.json;
lab.providers.json=async(provider,prompt,image,...rest)=>image?{value:{subject:true,view:true,style:false,usable:true,motion:true,feedback:'Inconsistent material'},cost:1,model:'fixture-review'}:original(provider,prompt,image,...rest);
for(let i=0;i<2;i++)await assert.rejects(render(p,a.run,'collectible'),e=>e.code==='art_visual_retryable');
const calls=lab.log.length,holds=lab.holds.size;
await assert.rejects(render(q,b.run,'collectible'),/Two drawings/);
assert.equal(lab.holds.size,holds);assert.equal(lab.log.length,calls);
const recovered=await render(q,b.run,'floor');assert.deepEqual(recovered.calls,[]);assert.equal(recovered.asset.hash,floor.asset.hash);
console.log('PASS concurrent briefs share one plan, rejected component capped across new runs, approved floor preserved.');
