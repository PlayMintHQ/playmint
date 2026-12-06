import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {catalogSlotSpecs,isCatalogWorldPreview,WORLD_KEY} from '../src/game/assetPipeline/catalogWorldPreview.js';
const read=n=>JSON.parse(readFileSync(new URL('../public/assets/catalog-retro-ruins/'+n,import.meta.url)));
const m=read('manifest.json'),world=read('world-assets.json'),side=read('side-assets.json'),arena=read('arena-assets.json');
for(const mode of ['platformer','runner','shooter'])test('complete source art and valid checksums: '+mode,()=>{
 const specs=catalogSlotSpecs(m,mode),slots={},preloadedImages={};
 for(const [slot,rec] of Object.entries(specs)){
  const data=Buffer.from((rec.actor?(mode==='shooter'?arena:side):world)[rec.path],'base64');
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(data.readUInt32BE(16),rec.width);assert.equal(data.readUInt32BE(20),rec.height);assert.equal(createHash('sha256').update(data).digest('hex'),rec.sha256);
  slots[slot]={provider:'catalog',width:rec.width,height:rec.height};preloadedImages[slot]={width:rec.width,height:rec.height};
 }
 const config={gameType:mode,artFamily:'retro',dynamicAssetUrls:true,catalogWorldPreview:WORLD_KEY,preloadedImages,assetMeta:{slots,catalogWorld:{status:m.status}}};
 assert.equal(isCatalogWorldPreview(config),true);delete preloadedImages.player;assert.equal(isCatalogWorldPreview(config),false);
});
test('reject incomplete and misclassified packs',()=>{const bad=structuredClone(m);delete bad.modes.platformer.boss;assert.throws(()=>catalogSlotSpecs(bad,'platformer'));assert.throws(()=>catalogSlotSpecs({...m,family:'cinematic'},'runner'));});
