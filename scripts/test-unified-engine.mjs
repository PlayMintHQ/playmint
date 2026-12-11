import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {candidateSlots} from '../src/game/advanced/libraryCandidates.js';
import {availableWorlds, worldsForMode} from '../src/game/advanced/creatorIntent.js';
import {resolveArtBrief} from '../src/game/advanced/semantics.js';
import {interpretArt} from '../src/game/advanced/brief.js';
import {planOpenEdit,previewQuickEdit} from '../src/game/advanced/quickEdits.js';
import {resolveArtSlots} from '../src/game/advanced/library.js';
import {validateNativeActor} from '../src/game/assetPipeline/nativeAnimationLibrary.js';
import {sourceComponent} from '../src/game/assetPipeline/unifiedSourceLibrary.js';
import {hybridCacheKey} from '../src/game/assetPipeline/hybridCreator.js';
import {makeDecodedAssetCache} from '../src/game/assetPipeline/visualEngineLab.js';
import {planSceneryLayout} from '../src/game/assetPipeline/modularPromptWorld.js';
import {generateSoundSamples} from '../src/game/audio/proceduralFallback.js';
import {selectCatalogAsset} from '../src/game/assetPipeline/universalCatalog.js';
import {createHash} from 'node:crypto';
import catalog from '../src/game/advanced/assets.json' with {type:'json'};

const parse=(text,mode='platformer')=>interpretArt(text,mode);
const aboard=parse('Space ship world');
assert.deepEqual(aboard.missing,[]);
assert.notEqual(hybridCacheKey(aboard),hybridCacheKey(parse('Space world')));
for(const name of ['Spaceship','Inside a starship','À bord d’un vaisseau spatial']){
  assert.equal(hybridCacheKey(parse(name)),hybridCacheKey(aboard));
}
assert.equal(resolveArtSlots(aboard).exit_exit,'airlock');
assert.equal(resolveArtSlots(parse('Inside a spaceship with a stone gate')).exit_exit,'stone-gate');
// Each design must bind to the exit only, even when its material belongs to another world.
const designs={'woodland arch':'woodland-arch','ice arch':'glacial-arch','volcanic arch':'volcanic-arch',
  'stone gate':'stone-gate','space airlock':'airlock','amethyst arch':'amethyst-exit'};
for(const environment of ['Forest','Glacier','Volcanic world','Amethyst forest','Spaceship','Ruins']){
  const base=parse(environment);
  for(const [design,id] of Object.entries(designs)){
    const mixed=parse(environment+' with a '+design);
    assert.deepEqual(mixed.missing,[],mixed.prompt);
    assert.equal(mixed.environment,base.environment);
    assert.equal(resolveArtSlots(mixed).exit_exit,id);
    const edit=previewQuickEdit({visualProfile:'advanced',gameType:'platformer',assetMeta:{advancedWorld:{brief:base}}},'Change the exit door to a '+design);
    assert.deepEqual(edit.changes,{quickExit:id});
    assert.equal(edit.restart,false);
  }
}
assert.equal(resolveArtSlots(parse('Forêt avec une arche d’améthyste')).exit_exit,'amethyst-exit');
assert.ok(previewQuickEdit({visualProfile:'advanced',gameType:'platformer'},'Change the exit to a stone gate covered in jellyfish').unrecognized);
for(const request of ['Play as a space ship','A spaceship hero','Space ship enemies','Pilot a spaceship',
  'Inside a starship made of glass','A pirate ship in space','Spaceship and forest']){
  assert.ok(parse(request).missing.length,request);
}
const b=parse('Frozen forest play as a skeletal mage with robots, pine trees and an airlock');
assert.deepEqual(b.missing,[]);
assert.deepEqual([b.player,b.enemy,b.exit],['skeletal-mage','robot','space airlock']);
assert.equal(resolveArtSlots(b).exit_exit,'airlock');
assert.ok(parse('Dungeon with dragons and flying pianos').missing.length);
assert.ok(parse('Neon city with robots','shooter').missing.length);
assert.ok(parse('Forest with icy platforms and lava platforms').missing.length);
assert.equal(sourceComponent('stone gate','exit','top'),undefined);
const different=parse('Ruins with icy platforms and skeletal rogues');
assert.notEqual(hybridCacheKey(different),hybridCacheKey(parse('Ruins with lava platforms and skeletal rogues')));
assert.notEqual(hybridCacheKey(b),hybridCacheKey({...b,scenery:[]}));
assert.equal(hybridCacheKey(parse('Ruines antiques avec des robots')),hybridCacheKey(parse('Ancient ruins with robots')));
const edited=previewQuickEdit({gameType:'platformer',assetMeta:{advancedWorld:{brief:b}}},'replace coins with gems');
const afterExitEdit=previewQuickEdit({visualProfile:'advanced',gameType:'platformer',quickExit:'glacial-arch',assetMeta:{advancedWorld:{brief:b}}},'replace coins with gems');
assert.equal(resolveArtSlots(parse(afterExitEdit.world)).exit_exit,'glacial-arch');
assert.deepEqual(parse(edited.world).scenery,b.scenery);
assert.equal(parse(edited.world).exit,b.exit);
assert.equal(parse(edited.world).collectible,'gem');
assert.ok(planSceneryLayout(['pine tree'],'a forest').some(o=>o.layer===2));
const candidate={id:'ref',source:'review',role:'floor',subject:'stone',style:'source',perspective:'side',themes:['ruins'],
  width:16,height:16,url:'/assets/sample.png',license:{id:'CC0',reviewed:true,commercialUse:true,redistribution:true},quality:{approved:true}};
const request={role:'floor',subject:'stone',style:'source',perspective:'side',theme:'ruins'};
assert.equal(selectCatalogAsset([candidate],request).id,'ref');
assert.equal(selectCatalogAsset([{...candidate,license:{...candidate.license,commercialUse:false}}],request),null);
const provenance=JSON.parse(await readFile(new URL('../public/assets/advanced/restored/sources.json',import.meta.url)));
for(const [id,r] of Object.entries(catalog).filter(([,r])=>r.sourcePack)){
  assert.equal(r.license,'CC0-1.0');
  assert.equal(r.qualification,'unified-preview');
  assert.equal(provenance.records[id].sha256,r.hash);
  assert.equal(createHash('sha256').update(await readFile(new URL('../public/assets/advanced/'+r.file,import.meta.url))).digest('hex'),r.hash);
  if(r.frames)validateNativeActor(id,r,r.frames);
}
const cache=makeDecodedAssetCache({maxBytes:4,maxEntries:1});
let reads=0;
const record={hash:'a'.repeat(64),width:1,height:1};
const decode=async()=>{reads++;return {width:1,height:1};};
await cache.resolve(record,decode);await cache.resolve(record,decode);
assert.equal(reads,1);
await cache.resolve({...record,hash:'b'.repeat(64)},decode);
assert.equal(cache.stats().entries,1);
await assert.rejects(cache.resolve({...record,hash:'c'.repeat(64)},async()=>({width:2,height:1})));
const effect=generateSoundSamples('effect','questShot',{theme:'ice',family:'retro'});
assert.ok(effect.samples.some(n=>Math.abs(n)>.01));
console.log('Verified source provenance, rights, native grids, cache identities, terrain, parallax, exits, retained edits and local audio.');
for(const mode of ['runner','platformer']){
  for(const [text,player] of [
    ['A skeletal mage in a dungeon with ninjas','skeletal-mage'],
    ['Un voleur squelette traverse le donjon avec des ninjas','skeletal-rogue'],
  ]){
    const brief=parse(text,mode);
    assert.deepEqual(brief.missing,[]);
    assert.deepEqual([brief.player,brief.enemy],[player,'ninja']);
  }
  assert.ok(parse('A translucent skeletal mage in a dungeon with ninjas',mode).missing.length);
}
const city=parse('Ninja in japan city');
assert.deepEqual([city.environment,city.player,city.missing],['japan','ninja',[]]);
const urbanConfig={gameType:'platformer',sourcePrompt:city.prompt,themeKey:'japan',assetMeta:{advancedWorld:{brief:city}}};
const gemEdit=previewQuickEdit(urbanConfig,'Replace coins with gems');
const editedCity=parse(gemEdit.world);
assert.deepEqual([editedCity.environment,editedCity.player,editedCity.enemy,editedCity.collectible],['japan','ninja','ninja','gem']);
assert.equal(resolveArtSlots(editedCity).enemy,'ninja-rival-side');
for(const phrase of ['A city in Japan','Japanese town','Ville japonaise','Ville du Japon']){
  assert.equal(hybridCacheKey(parse(phrase)),hybridCacheKey(city));
}
for(const phrase of ['Ninja in an underwater Japanese city','Japanese astronaut in a forest','A Japanese temple on Mars']){
  assert.ok(parse(phrase).missing.length,phrase);
}

const editWithMissingHero='Change this into a Japanese city with 6 hearts and replace my hero with a clockwork heron';
const pending=planOpenEdit(urbanConfig,editWithMissingHero,previewQuickEdit(urbanConfig,editWithMissingHero));
assert.equal(pending.changes.playerHearts,6);
assert.ok(pending.artEdit.includes('clockwork heron'));
const conflicting='Set player speed to 310 and set player speed to 500 and replace my hero with a clockwork heron';
assert.ok(planOpenEdit(urbanConfig,conflicting,previewQuickEdit(urbanConfig,conflicting)).error);

// A generated starter must resolve every mandatory slot in the selected view.
let starters=0;
for(const mode of ['runner','platformer','shooter']){
  for(const world of worldsForMode(mode)){
    for(const item of ['coins','crystals']){
      for(const lighting of ['',' at night']){
        const text=availableWorlds[world]+' with '+item+lighting;
        const brief=await resolveArtBrief(text,mode);
        assert.equal(brief.environment,world,text);
        assert.deepEqual(brief.missing,[],text);
        const slots=candidateSlots(brief);
        assert.ok(slots.player && slots.enemy && slots.background_far,text);
        assert.ok(Object.values(slots).every(Boolean),text);
        starters++;
      }
    }
  }
}
console.log('Verified '+starters+' genre-only starter compositions across the three playable modes.');
