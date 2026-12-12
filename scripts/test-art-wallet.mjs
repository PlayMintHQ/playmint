// Supply an installed PGlite module path as argv[2] to run against disposable PostgreSQL.
// Optional argv[3]: prepared 5-to-10 USD SQL migration, tested only in this local DB.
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
  await db.exec('update public.pm_art_wallet set approved_micro=10000000');
  await assert.rejects(db.exec('update public.pm_art_wallet set approved_micro=10000001'));
  await db.exec('update public.pm_art_wallet set approved_micro=80');
  assert.equal(await hold('a',30),true);assert.equal(await hold('a',30),false);
  assert.equal(await hold('b',30),false);
  assert.equal((await db.query("select public.pm_art_settle('a',9) ok")).rows[0].ok,true);
  assert.equal((await db.query("select public.pm_art_settle('a',0) ok")).rows[0].ok,false);
  assert.equal(await hold('b',30),true);assert.equal(await hold('c',30,{run:randomUUID()}),false);
  const contenders=await Promise.all(['x','y'].map(id=>hold(id,30,{run:randomUUID(),guest:id})));
  assert.equal(contenders.filter(Boolean).length,1);
  assert.equal((await db.query('select held_micro from public.pm_art_wallet')).rows[0].held_micro,69);
  if(process.argv[3]){
    const migration=await readFile(process.argv[3],'utf8');
    await db.exec('update public.pm_art_wallet set approved_micro=5000000; alter table public.pm_art_wallet drop constraint pm_art_wallet_approved_micro_check; alter table public.pm_art_wallet add constraint pm_art_wallet_approved_micro_check check(approved_micro between 0 and 5000000);');
    const before=(await db.query('select held_micro from public.pm_art_wallet')).rows[0].held_micro;
    const attemptsBefore=(await db.query('select * from public.pm_art_attempt order by id')).rows;
    await db.exec(migration);
    const migrated=(await db.query('select approved_micro,held_micro from public.pm_art_wallet')).rows;
    assert.deepEqual(migrated,[{approved_micro:10000000,held_micro:before}]);
    await db.exec(migration);
    assert.deepEqual((await db.query('select approved_micro,held_micro from public.pm_art_wallet')).rows,migrated);
    assert.deepEqual((await db.query('select * from public.pm_art_attempt order by id')).rows,attemptsBefore);
    await assert.rejects(db.exec('update public.pm_art_wallet set approved_micro=10000001'));
    await db.exec('update public.pm_art_wallet set approved_micro=4000000');
    await assert.rejects(db.exec(migration),/Expected the authorized 5 USD wallet/);
    await db.exec('rollback');
    assert.deepEqual((await db.query('select approved_micro,held_micro from public.pm_art_wallet')).rows,[{approved_micro:4000000,held_micro:before}]);
    await db.exec('update public.pm_art_wallet set approved_micro=10000000; alter table public.pm_art_wallet drop constraint pm_art_wallet_approved_micro_check; alter table public.pm_art_wallet add constraint pm_art_wallet_approved_micro_check check(approved_micro between 0 and 11000000);');
    await assert.rejects(db.exec(migration),/Unexpected wallet ceiling constraint/);
    await db.exec('rollback');
    await db.exec('alter table public.pm_art_wallet drop constraint pm_art_wallet_approved_micro_check; alter table public.pm_art_wallet add constraint pm_art_wallet_approved_micro_check check(approved_micro between 0 and 10000000);');
    assert.deepEqual((await db.query('select approved_micro,held_micro from public.pm_art_wallet')).rows,migrated);
    console.log('PASS local wallet migration: exact 5-to-10 USD authorization, preserved engagements and attempts, safe repeat, refused unexpected approval/constraint.');
  }
  await db.query("insert into public.pm_art_catalog values('test',$1,now())",[JSON.stringify({id:'generated-test',origin:'generated',subject:'opal diver',world:'underwater',style:'teal glass',mode:'runner',role:'enemy',body:'other',rights:[],data:'private bytes'})]);
  const found=(await db.query("select * from public.pm_art_candidates('underwater observatory','runner')")).rows;
  assert.equal(found[0].asset.subject,'opal diver');assert.equal(found[0].asset.data,undefined);
  assert.equal((await db.query("select * from public.pm_art_candidates('underwater observatory','shooter')")).rows.length,0);
  const claim=async worker=>(await db.query("select public.pm_art_claim('asset',$1) ok",[worker])).rows[0].ok;
  assert.equal(await claim(run),true);assert.equal(await claim(randomUUID()),false);
  await db.query("select public.pm_art_release('asset',$1)",[randomUUID()]);assert.equal(await claim(randomUUID()),false);
  await db.query("select public.pm_art_release('asset',$1)",[run]);assert.equal(await claim(randomUUID()),true);
  const previous=(await db.query('select held_micro from public.pm_art_wallet')).rows[0].held_micro;
  await db.exec(await readFile(new URL('../supabase/manual/gemini_uncapped_preproduction.sql',import.meta.url),'utf8'));
  const track=async(id,route)=>(await db.query('select public.pm_art_hold($1,$2,$3,12000000,$4,0,0) ok',[id,run,'guest',route])).rows[0].ok;
  for(const [i,route] of ['gemini','gemini+gemini','gemini:reference-analysis'].entries()){
    assert.equal(await track('unlimited'+i,route),true);
    assert.equal(await track('unlimited'+i,route),false);
    assert.equal((await db.query('select public.pm_art_settle($1,17) ok',['unlimited'+i])).rows[0].ok,true);
  }
  assert.equal(await track('wrong-provider','gemini+flux'),false);
  assert.equal((await db.query('select held_micro from public.pm_art_wallet')).rows[0].held_micro,previous+51);
  console.log('PASS uncapped Gemini staging: guest exceeds all three ceilings, reuse does not duplicate reservations, historical totals persist.');
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from public.pm_art_catalog'));
  await assert.rejects(hold('intruder',1));
  console.log('PASS PostgreSQL: zero grant, global ceiling, per-run and guest caps, duplicates, concurrent submissions, settlement and guest privileges.');
}finally{await db.close();}
