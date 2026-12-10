// Supply an installed PGlite module path as argv[2] to run against disposable PostgreSQL.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import process from 'node:process';
const {PGlite}=await import(process.argv[2] || '@electric-sql/pglite');
const db=new PGlite();
try{
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(await readFile(new URL('../supabase/manual/unified_art_beta.sql',import.meta.url),'utf8'));
  const run=randomUUID();
  const hold=async(id,cost,opts={})=>(await db.query('select public.pm_art_hold($1,$2,$3,$4,$5,$6,$7) ok',
    [id,opts.run || run,opts.guest || 'guest',cost,'simulated',opts.runLimit || 50,opts.dayLimit || 65])).rows[0].ok;
  assert.equal(await hold('a',30),false);
  await assert.rejects(db.exec('update public.pm_art_wallet set approved_micro=5000001'));
  await db.exec('update public.pm_art_wallet set approved_micro=80');
  assert.equal(await hold('a',30),true);assert.equal(await hold('a',30),false);
  assert.equal(await hold('b',30),false);
  assert.equal((await db.query("select public.pm_art_settle('a',9) ok")).rows[0].ok,true);
  assert.equal((await db.query("select public.pm_art_settle('a',0) ok")).rows[0].ok,false);
  assert.equal(await hold('b',30),true);assert.equal(await hold('c',30,{run:randomUUID()}),false);
  const contenders=await Promise.all(['x','y'].map(id=>hold(id,30,{run:randomUUID(),guest:id})));
  assert.equal(contenders.filter(Boolean).length,1);
  assert.equal((await db.query('select held_micro from public.pm_art_wallet')).rows[0].held_micro,69);
  await db.query("insert into public.pm_art_catalog values('test',$1,now())",[JSON.stringify({id:'generated-test',origin:'generated',subject:'opal diver',world:'underwater',style:'teal glass',mode:'runner',role:'enemy',body:'other',rights:[],data:'private bytes'})]);
  const found=(await db.query("select * from public.pm_art_candidates('underwater observatory','runner')")).rows;
  assert.equal(found[0].asset.subject,'opal diver');assert.equal(found[0].asset.data,undefined);
  assert.equal((await db.query("select * from public.pm_art_candidates('underwater observatory','shooter')")).rows.length,0);
  const claim=async worker=>(await db.query("select public.pm_art_claim('asset',$1) ok",[worker])).rows[0].ok;
  assert.equal(await claim(run),true);assert.equal(await claim(randomUUID()),false);
  await db.query("select public.pm_art_release('asset',$1)",[randomUUID()]);assert.equal(await claim(randomUUID()),false);
  await db.query("select public.pm_art_release('asset',$1)",[run]);assert.equal(await claim(randomUUID()),true);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from public.pm_art_catalog'));
  await assert.rejects(hold('intruder',1));
  console.log('PASS PostgreSQL: zero grant, global ceiling, per-run and guest caps, duplicates, concurrent submissions, settlement and guest privileges.');
}finally{await db.close();}
