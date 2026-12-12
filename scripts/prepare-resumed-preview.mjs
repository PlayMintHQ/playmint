// Post-build packaging for the approved, isolated beta preview only.
// Reuse the existing nine-asset world; do not generate artwork or create users.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {access,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {betaBranch,betaStorage} from '../server/artLedger.js';

const env=process.env;
assert.ok(betaBranch(env),'This preparation is restricted to the real integration/playmint-unified-engine Vercel preview.');
const sha=env.VERCEL_GIT_COMMIT_SHA || '';
assert.match(sha,/^[a-f0-9]{40}$/,'A deployed commit SHA is required.');
const root=fileURLToPath(new URL('../',import.meta.url));
await access(new URL('../dist/index.html',import.meta.url));

// Select only an explicitly supported staging wallet; qualification checks the
// same amount again. Cached packaging cannot grant or increase a paid budget.
// --without-boss forces cacheOnly and providers:{} inside that command, so no
// provider can generate or review an image if an existing component is missing.
assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
const approvedMicro=Number((await betaStorage(env).readWallet()).approved_micro);
const cap=new Map([[5000000,'--approved-5-usd'],[10000000,'--approved-10-usd']]).get(approvedMicro);
assert.ok(cap,'Cached preview packaging requires an approved staging wallet of exactly 5 or 10 USD.');
execFileSync(process.execPath,[
  'scripts/qualify-guest-world.mjs',cap,
  '09107acea9f3e5f7aba6483c2cc05c77a01a565414752cdf9b198ccc64ea50a1',
  'platformer','cinematic','Samurai in modern city with monsters','--without-boss'
],{cwd:root,env,stdio:'inherit'});

const directory=new URL('../dist/qualified-world/',import.meta.url);
const world=JSON.parse(await readFile(new URL('world.json',directory),'utf8'));
assert.equal(world.mode,'platformer');
assert.equal(world.artFamily,'cinematic');
assert.equal(world.prompt,'Samurai in modern city with monsters');
assert.equal(world.bossEnabled,false);
assert.deepEqual(world.reuse,[]);
assert.equal(Object.keys(world.assets).length,9);
assert.equal(world.assets.boss,undefined);
const files=[];
for(const asset of Object.values(world.assets)){
  assert.match(asset.hash,/^[a-f0-9]{64}$/);
  const filename=asset.hash+'.png';
  const bytes=await readFile(new URL(filename,directory));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.hash);
  files.push(filename);
}
assert.equal(new Set(files).size,9);
assert.deepEqual((await readdir(directory)).filter(name=>name.endsWith('.png')).sort(),files.sort());

const template=await readFile(new URL('../docs/integration/beta-fermee.html',import.meta.url),'utf8');
for(const name of ['SHA','CHECK','STATE'])assert.ok(template.includes('{{'+name+'}}'));
const dashboard=template
  .replaceAll('{{SHA}}',sha)
  .replaceAll('{{CHECK}}','Neuf assets déjà approuvés ont été préparés depuis le cache, sans nouvel appel IA. Cette préparation ne rejoue pas le parcours réel complet')
  .replaceAll('{{STATE}}','À requalifier sur ce build');
assert.ok(!/\{\{(?:SHA|CHECK|STATE)\}\}/.test(dashboard));
const target=new URL('../dist/comparisons/gemini-preview/',import.meta.url);
await mkdir(target,{recursive:true});
await writeFile(new URL('beta.html',target),dashboard);
console.log('Resumed preview prepared: nine cached assets, no provider calls, no account creation; full journey remains to be qualified.');

execFileSync(process.execPath,['scripts/qualify-cyborg-recovery.mjs'],{cwd:root,env,stdio:'inherit'});

execFileSync(process.execPath,['scripts/prepare-direct-playtests.mjs'],{cwd:root,env,stdio:'inherit'});
