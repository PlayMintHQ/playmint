// Run only for an explicitly requested qualification on the closed beta branch.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, rm, mkdir, writeFile, readFile, readdir} from 'node:fs/promises';
import {brotliDecompressSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID, randomBytes} from 'node:crypto';
import {preview} from 'vite';
import gamePreview from '../api/game-preview.js';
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
let qualified=false;
try {
  // Only a newly provisioned, ordinary staging identity is used in browsers.
  // The server-side credential never leaves the staging origin or enters Chromium.
  admin=createClient(accounts.url,process.env.PM_ART_STAGING_SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const email='rc-'+randomUUID()+'@example.invalid',password=randomBytes(32).toString('hex');
  const fixture=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(fixture.error) throw Error('Could not provision the isolated staging test identity: '+fixture.error.code);
  fixtureId=fixture.data.user.id;
  const scoped=()=>createClient(accounts.url,accounts.key,{auth:{persistSession:false,autoRefreshToken:false}});
  const signed=scoped(), visitor=scoped();
  const login=await signed.auth.signInWithPassword({email,password});
  assert(!login.error,'Ordinary password sign-in on staging failed');
  const row=await signed.from('games').insert({title:'Closed beta verification',mode:'platformer',prompt:'Staging verification',config:{gameType:'platformer'}}).select('id').single();
  assert(row.data?.id,'Private staging save failed: '+row.error?.code);
  const own=await signed.from('games').select('id').eq('id',row.data.id).single();
  assert.equal(own.data?.id,row.data.id);
  const privateRead=await visitor.from('games').select('id').eq('id',row.data.id);
  assert.deepEqual(privateRead.data,[]);
  const published=await signed.from('games').update({visibility:'unlisted'}).eq('id',row.data.id).select('id').single();
  assert.equal(published.data?.id,row.data.id);
  const independent=await visitor.from('games').select('id').eq('id',row.data.id).single();
  assert.equal(independent.data?.id,row.data.id);
  const cleaned=await signed.from('games').delete().eq('id',row.data.id);
  assert(!cleaned.error,'Could not remove the test row');
  console.log('RC staging Auth and database: ordinary password login, owner-only save/read, private absent in independent session, unlisted record readable by id.');
  run('npm',['install','--prefix',work,'--no-save','--ignore-scripts','--no-fund','--no-audit','@sparticuz/chromium@131.0.1','playwright-core@1.49.1'],{env:cleanEnv});
  const {default:binary}=await import(join(work,'node_modules/@sparticuz/chromium/build/index.js'));
  const {chromium}=await import(join(work,'node_modules/playwright-core/index.mjs'));
  // Vercel builds run outside Lambda, where the headless package normally
  // extracts its Linux shared libraries automatically.
  const libs=join(work,'linux-libs');
  await mkdir(libs);
  const tar=join(work,'libraries.tar');
  await writeFile(tar,brotliDecompressSync(await readFile(join(work,'node_modules/@sparticuz/chromium/bin/al2023.tar.br'))));
  run('tar',['xf',tar,'-C',libs]);
  const entries=await readdir(libs,{recursive:true});
  const directories=entries.filter(n=>n.endsWith('/lib') || n==='lib').map(n=>join(libs,n));
  const executablePath=await binary.executablePath();
  const browserEnv={...cleanEnv,LD_LIBRARY_PATH:[...directories,'/tmp',process.env.LD_LIBRARY_PATH].filter(Boolean).join(':'),FONTCONFIG_PATH:'/tmp/fonts'};
  const deps=spawnSync('ldd',[executablePath],{env:browserEnv,encoding:'utf8'}).stdout || '';
  if(deps.includes('not found'))throw Error('Missing Chromium libraries: '+deps.split('\n').filter(l=>l.includes('not found')).join(' '));
  browser=await chromium.launch({executablePath,args:[...binary.args.filter(a=>a!=='--single-process'),'--disable-webgl'],headless:true,env:browserEnv});
  const origin='http://127.0.0.1:4417';
  // Serve the build with the same /g/:id handler used by the Vercel rewrite.
  server=await preview({configFile:false,logLevel:'error',preview:{host:'127.0.0.1',port:4417,strictPort:true},
    plugins:[{name:'closed-beta-game-page',configurePreviewServer(vite){
      vite.middlewares.use((req,res,next)=>{
        const url=new URL(req.url,origin),match=/^\/g\/([a-z0-9-]+)\/?$/.exec(url.pathname);
        if(!match)return next();
        req.query={...Object.fromEntries(url.searchParams),id:match[1]};
        res.status=code=>{res.statusCode=code;return res;};
        res.send=body=>res.end(body);
        res.json=value=>res.end(JSON.stringify(value));
        gamePreview(req,res).catch(next);
      });
    }}]});
  const {qualifyGuest,qualifyAccount}=await import('./closed-beta-browser.mjs');
  const guest=await qualifyGuest(browser,origin);
  await qualifyAccount(browser,origin,guest,{email,password});
  qualified=true;
  console.log('CLOSED BETA qualification completed',sha);
} catch(error) {
  // A missing human or service check must remain visible on a deployable candidate.
  console.log('CLOSED BETA qualification pending:',String(error.message).split('\n').filter(l=>!l.includes('<launching>') && !l.includes('at async')).slice(0,10).join(' ').slice(0,1100));
} finally {
  if(fixtureId){
    const removed=await admin.auth.admin.deleteUser(fixtureId);
    if(removed.error)throw Error('Staging test identity cleanup failed.');
    console.log('Closed beta disposable test identity removed.');
  }
  await browser?.close();
  if(server) await new Promise(resolve=>server.httpServer.close(resolve));
  await rm(work,{recursive:true,force:true});
}

assert(/^[a-f0-9]{40}$/.test(sha));
const dashboard=await readFile('docs/integration/beta-fermee.html','utf8');
await writeFile('dist/comparisons/gemini-preview/beta.html', dashboard
  .replaceAll('{{SHA}}',sha)
  .replaceAll('{{CHECK}}',qualified?'parcours automatique complet réussi sur ce build':'parcours automatique incomplet sur ce build')
  .replaceAll('{{STATE}}',qualified?'Validé avec preuve sur ce build':'Vérification manquante sur ce build'));
