import test from 'node:test';
import assert from 'node:assert/strict';
import {pickupAsset,preloadCatalogPickups,catalogPickupTexture} from '../src/game/assetPipeline/catalogPickups.js';
import {createRunProgress,creationProgression} from '../src/game/progression.js';
test('same heart is shared by the existing combat modes',()=>{
  const a=pickupAsset({themeKey:'forest',gameType:'platformer'},'heart');
  assert.equal(a.id,pickupAsset({themeKey:'city',gameType:'shooter'},'heart').id);
  assert.equal(pickupAsset({themeKey:'forest',gameType:'runner'},'heart'),null);
  assert.ok(pickupAsset({themeKey:'forest',gameType:'runner'},'gem'));
});
test('generated packs and unsupported themes keep existing art',()=>{
  assert.equal(pickupAsset({themeKey:'forest',gameType:'platformer',dynamicAssetUrls:true},'heart'),null);
  assert.equal(pickupAsset({themeKey:'desert',gameType:'platformer'},'heart'),null);
  assert.equal(pickupAsset({themeKey:'forest',gameType:'shooter'},'shield'),null);
});
test('Phaser loader uses relative paths and missing textures fall back',()=>{
  const queued=[];
  const scene={gameConfig:{themeKey:'forest',gameType:'shooter'},textures:{exists:()=>false},load:{image:(k,u)=>queued.push([k,u])}};
  preloadCatalogPickups(scene);
  assert.equal(queued.length,1);assert.equal('/'+queued[0][1],'/assets/universal-preview/heart.png');
  assert.equal(catalogPickupTexture(scene,'heart'),null);
});
test('campaign and existing boss progression remain three-stage',()=>{
  for(const gameType of ['platformer','shooter']){
    const p=createRunProgress({gameType,difficulty:5,progression:creationProgression(gameType)});
    assert.equal(p.levels,3);assert.equal(p.hearts,3);assert.equal(p.bossEnabled,true);
  }
});
