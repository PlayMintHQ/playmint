import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {catalogSlotSpecs,OFFLINE_WORLD_KEYS,isCatalogWorldPreview} from '../src/game/assetPipeline/catalogWorldPreview.js';
import {selectOfflinePremium,OFFLINE_PREMIUM_EXAMPLES,generateOfflinePremium} from '../src/game/assetPipeline/offlinePremiumCreator.js';
import {generateHybridCreator,hybridRoute} from '../src/game/assetPipeline/hybridCreator.js';
const read=(family,name)=>JSON.parse(readFileSync(new URL('../public/assets/catalog-offline/'+family+'/'+name,import.meta.url)));
for(const family of ['illustrated','cinematic'])for(const mode of ['runner','platformer','shooter'])test(family+' '+mode+' full source pack checksum, animations and runtime gate',()=>{
 const {manifest,assets}=read(family,'world.json');assert.equal(manifest.worldKey,OFFLINE_WORLD_KEYS[family]);const specs=catalogSlotSpecs(manifest,mode);
 const images={},slots={};
 for(const [slot,rec] of Object.entries(specs)){
  const b=Buffer.from((rec.actor?read(family,rec.path+'.json'):assets)[rec.path],'base64');
  assert.equal(createHash('sha256').update(b).digest('hex'),rec.sha256);assert.equal(b.readUInt32BE(16),rec.width);assert.equal(b.readUInt32BE(20),rec.height);
  images[slot]={width:rec.width,height:rec.height};slots[slot]={provider:'catalog',width:rec.width,height:rec.height};
 }
 assert.notEqual(specs.loot_chest.sha256,specs.loot_chest_open.sha256);
 assert.ok(isCatalogWorldPreview({gameType:mode,artFamily:family,dynamicAssetUrls:true,catalogWorldPreview:manifest.worldKey,preloadedImages:images,assetMeta:{slots,catalogWorld:{status:manifest.status}}}));
 delete images.loot_chest_open;assert.equal(isCatalogWorldPreview({gameType:mode,artFamily:family,dynamicAssetUrls:true,catalogWorldPreview:manifest.worldKey,preloadedImages:images,assetMeta:{slots,catalogWorld:{status:manifest.status}}}),false);
});
test('all six examples route to offline packs, never a paid provider',async()=>{
 for(const a of OFFLINE_PREMIUM_EXAMPLES){
  const c={gameType:a.gameType,artFamilyChoice:a.family};
  assert.ok(selectOfflinePremium(c,a.prompt));assert.equal(hybridRoute(c,a.prompt,{offlinePremium:true,aiEnabled:false}).route,'offline-premium');
  const res=await generateHybridCreator(c,a.prompt,{offlinePremium:true,aiEnabled:false,generateOffline:async()=>({family:a.family}),generateHybrid:async()=>{throw Error('paid generation attempted')}});
  assert.equal(res.family,a.family);
 }
 assert.equal(selectOfflinePremium({gameType:'runner',artFamilyChoice:'illustrated'},'A samurai in futuristic Tokyo'),null);
});
