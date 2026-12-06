import test from 'node:test';
import assert from 'node:assert/strict';
import { contextualWorld, contextualAssetKey, gateShape, surfaceColors } from '../src/game/visualQuality/contextualWorld.js';
import { liquidTexture } from '../src/game/visualQuality/liquidSurface.js';
import { createLevelMarker } from '../src/game/modes/levelMarker.js';

test('named worlds choose distinct silhouettes without changing chosen family',()=>{
 for(const [prompt,shape] of [['Japon féodal','torii'],['Ancient Egypt','pylon'],['Sahel','earthen'],['underwater world','reef'],['space station','airlock']]){
   const w=contextualWorld({sourcePrompt:prompt,themeKey:'forest',artFamily:'illustrated'});
   assert.equal(gateShape(w.world),shape);assert.equal(w.family,'illustrated');
 }
 assert.notDeepEqual(surfaceColors('water','forest'),surfaceColors('water','ice'));
 assert.notDeepEqual(surfaceColors('water','future'),surfaceColors('fire','future'));
});
test('only current compatible detail metadata permits a library texture',()=>{
 const scene={gameConfig:{gameType:'runner',themeKey:'forest',artFamily:'retro',preloadedImages:{surface_water:{width:64,height:64}},assetMeta:{slots:{surface_water:{kind:'water',family:'retro',world:'forest',view:'side',tileable:true,width:64,height:64}}}},textures:{exists:()=>true}};
 assert.equal(contextualAssetKey(scene,'surface','water'),'surface_water');
 const meta=scene.gameConfig.assetMeta.slots.surface_water;
 for(const [field,value] of [['world','ice'],['family','cinematic'],['view','topdown'],['kind','fire'],['tileable',false],['width',32]]){
   const before=meta[field];meta[field]=value;assert.equal(contextualAssetKey(scene,'surface','water'),null,field);meta[field]=before;
 }
 assert.equal(contextualAssetKey(scene,'surface','lava'),null);
 delete scene.gameConfig.preloadedImages.surface_water;
 assert.equal(contextualAssetKey(scene,'surface','water'),null);
});
const mockScene = cfg => {
 const made=new Map();
 const gradient={addColorStop(){}};
 const noop=()=>{};
 const ctx=new Proxy({createLinearGradient:()=>gradient},{get:(target,key)=>target[key]??noop});
 const obj=()=>({width:128,height:128,setOrigin(){return this},setScale(){return this},setDepth(){return this},setName(n){this.name=n;return this}});
 return {gameConfig:cfg,events:{once(){}},textures:{exists:k=>made.has(k),remove:k=>made.delete(k),createCanvas(k,w,h){made.set(k,{w,h});return {context:ctx,getContext:()=>ctx,refresh(){},setFilter(){}}}},add:{image:obj,text:obj,container(x,y,children){return {...obj(),x,y,children}}},made};
};
test('liquid fallback is cached by family, world and kind; marker keeps placement contract',()=>{
 const s=mockScene({gameType:'runner',themeKey:'forest',artFamily:'retro'});
 const a=liquidTexture(s,'water');assert.equal(a,liquidTexture(s,'water'));
 s.gameConfig.artFamily='cinematic';const b=liquidTexture(s,'water');assert.notEqual(a,b);
 assert.notEqual(b,liquidTexture(s,'lava'));
 const gate=createLevelMarker(s,400,200,'finish');assert.equal(gate.x,400);assert.equal(gate.y,200);
 assert.equal(gate.name,'finish-forest-marker');assert.equal(gate.children.length,2);assert.equal(gate.body,undefined);
});
