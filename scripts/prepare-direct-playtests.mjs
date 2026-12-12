// Explicit, read-only packaging of four complete reviewed staging worlds.
// No model backend, reservation or database write is available to this script.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {providerSettings} from '../server/artProviders.js';
import {normalizedSpec} from '../src/game/advanced/artContract.js';
import {approvedGeminiArt,requiredGeminiRoles,sameGeminiRoleSet} from '../src/game/advanced/geminiArt.js';
import {qualifiedWorlds} from '../src/game/advanced/qualifiedWorlds.js';
const env=process.env;
assert.ok(betaBranch(env));assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
const db=betaStorage(env),settings=providerSettings(env),before=await db.readWallet();
const ids={
 castle:'8f3d47efeeef29339776c0a08c444dd009635c0f1efa36d5356df1e501bf94b1',
 'shooter-three-quarter':'916dc0513620eaafd49ef0b4a096633a68770a971f021607773215fa19bdb4f5',
 'runner-volcano':'50cce858f88ddbba2b187976a486c0e2ee6944107997142e72371a17e1dcdb6c',
 'runner-city':'59d46d9f7dc813f80ced95b85b3e934ab240773f8ff536e6e7d467aa023e25a2'
};
const hash=x=>createHash('sha256').update(x).digest('hex');
for(const [slug,id] of Object.entries(ids)){
  const selection=qualifiedWorlds.find(w=>w.slug===slug),plan=await db.get(id);
  assert.ok(selection && plan && Array.isArray(plan.assets) && !plan.reuse?.length && !plan.referenceIdentity);
  const {mode,artFamily,arenaPerspective,prompt,bossEnabled}=selection;
  assert.ok(sameGeminiRoleSet(plan.assets.map(a=>a.slot),requiredGeminiRoles(mode,bossEnabled)));
  const assets={},root='dist/qualified-world/'+slug;
  await mkdir(root,{recursive:true});
  for(const job of plan.assets){
    assert.equal(job.mode,mode);assert.equal(job.artFamily || 'pixel',artFamily);
    assert.equal(job.arenaPerspective,arenaPerspective);assert.ok(!job.referenceIdentity && !job.privateReferenceOwner);
    const key=hash(JSON.stringify(normalizedSpec(job))),asset=await db.get(key);
    assert.ok(approvedGeminiArt(asset,job.slot,mode,artFamily),'Unapproved slot '+slug+'/'+job.slot);
    assert.equal(asset.id,'generated-'+key);assert.equal(asset.arenaPerspective,arenaPerspective);
    assert.ok(!asset.privateReferenceOwner && asset.rights.every(r=>r.provider==='gemini' && r.terms===settings.gemini?.reuseTerms));
    const {data,cacheScope,privateReferenceOwner,...meta}=asset;
    const bytes=Buffer.from(data,'base64');assert.equal(hash(bytes),meta.hash);
    await writeFile(root+'/'+meta.hash+'.png',bytes);assets[job.slot]=meta;
  }
  await writeFile(root+'/world.json',JSON.stringify({mode,artFamily,prompt,bossEnabled,arenaPerspective,world:plan.world,style:plan.style,reuse:[],assets}));
  console.log('DIRECT PLAYTEST '+slug+': '+Object.keys(assets).length+' verified cached components; zero provider calls.');
}
const after=await db.readWallet();
console.log('DIRECT PLAYTEST WALLET '+before.held_micro+' -> '+after.held_micro+'; packaging cannot spend.');
