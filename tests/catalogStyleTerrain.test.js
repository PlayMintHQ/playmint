import test from 'node:test';
import assert from 'node:assert/strict';
import {previewTerrain,preloadStyleTerrain,catalogTerrainTheme} from '../src/game/assetPipeline/catalogStyleTerrain.js';
const config={catalogStylePreview:'retro-forest',themeKey:'forest',gameType:'platformer',artFamily:'retro'};
test('terrain candidate reused between Runner and Quest',()=>{assert.equal(previewTerrain(config).floor.id,previewTerrain({...config,gameType:'runner'}).floor.id);});
test('never override other styles, modes or generated art',()=>{
 for(const patch of [{catalogStylePreview:null},{artFamily:'illustrated'},{artFamily:'cinematic'},{gameType:'shooter'},{dynamicAssetUrls:true},{secondaryThemeKey:'lava'}])assert.equal(previewTerrain({...config,...patch}),null);
});
test('relative preload path and fail closed on missing texture',()=>{
 const theme={floorTexture:'original',platformTexture:'original'};
 const queued=[];const scene={gameConfig:config,textures:{exists:()=>false},load:{image:(k,u)=>queued.push([k,u])}};
 preloadStyleTerrain(scene);assert.equal(queued.length,2);assert.ok(queued.every(([,u])=>!u.startsWith('/')));assert.equal(catalogTerrainTheme(scene,theme),theme);
});
test('preserve physical theme settings and original object',()=>{
 const theme={floorHeight:48,spawnX:48,gravity:500,floorTexture:'original',platformTexture:'original'};
 const scene={gameConfig:config,textures:{exists:()=>true,getFrame:k=>({width:21,height:k.endsWith('floor')?42:11})}};
 const result=catalogTerrainTheme(scene,theme);assert.equal(result.floorTexture,'catalog-style-floor');assert.equal(result.gravity,500);assert.equal(result.spawnX,48);assert.equal(result.floorHeight,48);assert.equal(theme.floorTexture,'original');
});
