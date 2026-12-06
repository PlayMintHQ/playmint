import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectCreatorCatalog,NATIVE_CREATOR_EXAMPLES} from '../src/game/assetPipeline/catalogCreator.js';
import {catalogSlotSpecs} from '../src/game/assetPipeline/catalogWorldPreview.js';
const config=gameType=>({gameType,artFamilyChoice:'retro'});
test('French and English prompts choose different native compositions without switching mode',()=>{
 for(const mode of ['runner','platformer','shooter']){
  assert.equal(selectCreatorCatalog(config(mode),'Une forêt brumeuse').variant,'mistwood');
  assert.equal(selectCreatorCatalog(config(mode),'Un chemin dans la forêt').variant,'forest-road');
  assert.equal(selectCreatorCatalog(config(mode),'A forest trail').variant,'forest-road');
 }
});
test('reject out of catalog and premium prompts instead of silently showing forest',()=>{
 for(const prompt of ['Tokyo cyberpunk','A space station','Un guerrier africain dans une forêt','Un château hanté','An underwater forest','Une forêt enneigée','Un dragon dans la forêt'])
 assert.equal(selectCreatorCatalog(config('shooter'),prompt).matched,false);
 assert.equal(selectCreatorCatalog({...config('runner'),artFamilyChoice:'illustrated'},'forest').matched,false);
 assert.equal(selectCreatorCatalog(config('runner'),'A forest boss').matched,false);
 assert.equal(selectCreatorCatalog(config('rpg-lite'),'forest').matched,false);
});
test('variant uses different actual background or arena ground, not only a new name',()=>{
 const m=JSON.parse(readFileSync(new URL('../public/assets/catalog-native-forest/manifest.json',import.meta.url)));
 for(const mode of ['runner','platformer','shooter']){
  const a=catalogSlotSpecs(m,mode),b=catalogSlotSpecs(m,mode,'forest-road');
  assert.notEqual(a.background_far.sha256,b.background_far.sha256);
  assert.throws(()=>catalogSlotSpecs(m,mode,'space'));
 }
});

test('every example displayed in the offline Creator is playable in its own mode',()=>{
 for(const a of NATIVE_CREATOR_EXAMPLES){assert.equal(selectCreatorCatalog(config(a.gameType),a.prompt).matched,true,a.label);}
 assert.equal(new Set(NATIVE_CREATOR_EXAMPLES.map(a=>a.gameType)).size,3);
});
