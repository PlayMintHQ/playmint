import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {interpretArt,missingArtJobs} from '../src/game/advanced/brief.js';
import {resolveArtSlots} from '../src/game/advanced/library.js';
import {isArtPreview} from '../server/artPreview.js';
import catalog from '../src/game/advanced/assets.json' with {type:'json'};

const modes=['platformer','runner','shooter'];
for(const [id,asset] of Object.entries(catalog)){
  const content=await readFile(new URL('../public/assets/advanced/'+asset.file,import.meta.url));
  assert.equal(createHash('sha256').update(content).digest('hex'),asset.hash,id);
  if(asset.frames)assert.equal(asset.frames.frameWidth*asset.frames.cols,asset.width,id);
}
for (const mode of modes) {
  for (const prompt of ['Volcanic world with ninjas','Monde volcanique avec des ninjas']) {
    const brief=interpretArt(prompt,mode);
    assert.deepEqual(brief.missing,[]);
    const id=resolveArtSlots(brief).enemy;
    assert.equal(id,'ninja-'+brief.view);
    assert.ok(catalog[id]);
  }
}
for(const mode of modes){
  for(const world of ['space','forest','ice','lava']){
    const b=interpretArt(world+' world aliens with crystals at night',mode);
    assert.deepEqual(b.missing,[]);
    const slots=resolveArtSlots(b);
    assert.equal(slots.enemy,'alien-'+b.view);
    assert.equal(slots.collectible,'gem');
    assert.equal(b.atmosphere,'night');
    if(mode==='runner')assert.equal(slots.obstacle,slots.enemy);
    for(const id of Object.values(slots))assert.ok(catalog[id],id);
    assert.deepEqual(missingArtJobs(b),[]);
  }
}
for (const mode of modes) {
  for (const prompt of ['African city and monsters','monsters in an African city','Ville africaine avec des monstres','Cité du Sahel avec des créatures']) {
    const brief=interpretArt(prompt,mode);
    assert.deepEqual(brief.missing,[],prompt);
    assert.equal(brief.environment,'sahel');
    assert.equal(brief.player,'traveler');
    assert.equal(brief.enemy,'kilnbeast');
    const slots=resolveArtSlots(brief);
    assert.equal(slots.enemy,'kilnbeast-'+brief.view);
    assert.equal(slots.background_far,mode==='shooter'?'sahel-arena':'sahel-sky');
    if(mode==='shooter') assert.equal(slots.cover,'sahel-cover');
    if(mode==='runner') assert.equal(slots.obstacle,slots.enemy);
    for(const id of Object.values(slots))assert.ok(catalog[id],id);
  }
  assert.equal(interpretArt('African city with spiders',mode).enemy,'spider');
  assert.equal(interpretArt('Forest with monsters',mode).enemy,'spider');
}
assert.deepEqual(interpretArt('underwater city and blue dragons','runner').missing,[
  {role:'environment',subject:'underwater city'},{role:'enemy',subject:'blue dragons'}]);
assert.deepEqual(interpretArt('African city with blue dragons','shooter').missing,[{role:'enemy',subject:'blue dragons'}]);
for(const prompt of ['modern African city with monsters','African city without monsters','African city and space with monsters','African city of Lagos']){
  assert.ok(interpretArt(prompt,'runner').missing.length,prompt);
}
for (const [description,enemy] of [
  ['Cyberpunk rooftop with robots','rooftop-robot'],
  ['Toit cyberpunk avec des drones','rooftop-drone'],
  ['Toit cyberpunk avec des drones qui attaquent, trois niveaux avant le boss final','rooftop-drone'],
  ['Cyberpunk rooftop with tanks that can also attack, three stages before the final boss','rooftop-tank'],
  ['Cyberpunk rooftop with tanks','rooftop-tank']
]) {
  const b=interpretArt(description,'shooter');
  assert.deepEqual(b.missing,[]);
  const slots=resolveArtSlots(b);
  assert.equal(slots.enemy,enemy);
  assert.equal(slots.heavy,undefined);
  assert.equal(slots.background_far,'rooftop-deck');
  for(const id of Object.values(slots))assert.ok(catalog[id],id);
}
assert.ok(interpretArt('Cyberpunk rooftop with drones','runner').missing.length);
assert.ok(interpretArt('Cyberpunk rooftop with blue dragons','shooter').missing.length);
assert.equal(interpretArt('Monde spatial avec des extraterrestres','runner').enemy,'alien');
for(const prompt of ['space forest','space with blue dragons','medieval underwater castle','space with no aliens']){
  const b=interpretArt(prompt,'runner');
  assert.ok(b.missing.length,prompt);
  assert.ok(missingArtJobs(b).every(j=>j.authorization==='required'));
}
assert.ok(interpretArt('knight in space','shooter').missing.some(m=>m.role==='player'));
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/advanced-world-art'};
assert.ok(isArtPreview(env));
assert.ok(isArtPreview({...env,VERCEL_GIT_COMMIT_REF:'integration/playmint-unified-engine'}));
assert.ok(!isArtPreview({...env,VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'integration/playmint-unified-engine'}));
assert.ok(!isArtPreview({...env,VERCEL_ENV:'production'}));
console.log('Verified catalog hashes, mode/world combinations including English and French market prompts, named actors, ambiguity and preview isolation.');
