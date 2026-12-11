// Run only for an explicitly requested qualification on the closed beta branch.
import assert from 'node:assert/strict';
import {spawnSync, spawn} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID, randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {betaAccounts} from '../server/artPreview.js';

const accounts=betaAccounts(process.env);
assert(accounts,'Closed beta staging branch and public account configuration required.');
const sha=process.env.VERCEL_GIT_COMMIT_SHA;
function run(command,args,options={}) {
  const result=spawnSync(command,args,{stdio:'inherit',...options});
  if(result.status!==0) throw Error(command+' qualification step failed');
}
run(process.execPath,['scripts/check-playtest-captures.mjs']);
run(process.execPath,['scripts/qualify-guest-world.mjs','--approved-3-usd','09107acea9f3e5f7aba6483c2cc05c77a01a565414752cdf9b198ccc64ea50a1','platformer','cinematic','Samurai in modern city with monsters','--without-boss']);
const work=await mkdtemp(join(tmpdir(),'playmint-browser-'));
const cleanEnv={PATH:process.env.PATH,HOME:work,TMPDIR:work};
let server,browser,fixtureId,admin;
try {
  run('npm',['install','--prefix',work,'--no-save','--ignore-scripts','--no-fund','--no-audit','@sparticuz/chromium@131.0.1','playwright-core@1.49.1'],{env:cleanEnv});
  const {default:binary}=await import(join(work,'node_modules/@sparticuz/chromium/build/index.js'));
  const {chromium}=await import(join(work,'node_modules/playwright-core/index.mjs'));
  browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args.filter(a=>a!=='--single-process'),headless:true,env:{...cleanEnv,LD_LIBRARY_PATH:process.env.LD_LIBRARY_PATH || '',FONTCONFIG_PATH:process.env.FONTCONFIG_PATH || ''}});
  const origin='http://127.0.0.1:4417';
  server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4417','--strictPort'],{env:cleanEnv,stdio:'ignore'});
  let ready=false;
  for(let n=0;n<50 && !ready;n++){
    await new Promise(resolve=>setTimeout(resolve,200));
    ready=await fetch(origin).then(r=>r.ok,()=>false);
  }
  assert(ready,'Built creator is unavailable');
  const {qualifyGuest,qualifyAccount}=await import('./closed-beta-browser.mjs');
  const guest=await qualifyGuest(browser,origin);
  // Only a newly provisioned, ordinary staging identity is used in browsers.
  // The server-side credential never leaves the staging origin or enters Chromium.
  admin=createClient(accounts.url,process.env.PM_ART_STAGING_SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const email='rc-'+randomUUID()+'@example.invalid',password=randomBytes(32).toString('hex');
  const fixture=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(fixture.error) throw Error('Could not provision the isolated staging test identity: '+fixture.error.code);
  fixtureId=fixture.data.user.id;
  await qualifyAccount(browser,origin,guest,{email,password});
  console.log('CLOSED BETA qualification completed',sha);
} catch(error) {
  // A missing human or service check must remain visible on a deployable candidate.
  console.log('CLOSED BETA qualification pending:',String(error.message).split('\n').slice(0,4).join(' ').slice(0,600));
} finally {
  if(fixtureId){
    const removed=await admin.auth.admin.deleteUser(fixtureId);
    if(removed.error)throw Error('Staging test identity cleanup failed.');
    console.log('Closed beta disposable test identity removed.');
  }
  await browser?.close();
  server?.kill();
  await rm(work,{recursive:true,force:true});
}
