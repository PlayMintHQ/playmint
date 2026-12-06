import test from 'node:test';
import assert from 'node:assert/strict';
import {premiumCoreSlots,premiumPackRevision,hasPremiumCoreImages,canReusePremiumPack} from '../src/game/visualQuality/coherence.js';
import {readFileSync} from 'node:fs';
test('every new coherent game requires a complete collectible and chest pair',()=>{
 for(const mode of ['runner','platformer','shooter'])for(const family of ['retro','illustrated','cinematic']){
  const required=premiumCoreSlots(mode);assert.ok(required.includes('collectible'));assert.ok(required.includes('loot_chest'));assert.ok(required.includes('loot_chest_open'));
  const all=Object.fromEntries(required.map(s=>[s,{}]));assert.equal(hasPremiumCoreImages(all,family,mode),true);delete all.loot_chest_open;assert.equal(hasPremiumCoreImages(all,family,mode),false);
  const old={assetMeta:{visualQuality:{coherence:{revision:4,family,mode,view:mode==='shooter'?'topdown':'side',composition:mode==='shooter'?'overhead':'immersive',complete:true,backgroundAnchored:true,missing:[]}}}};
  assert.equal(premiumPackRevision(mode,family),5);assert.equal(canReusePremiumPack(old,family,mode),false);
 }
});
test('shooter score tokens use the real themed texture and reachable landing checks',()=>{
 const s=readFileSync(new URL('../src/game/modes/ShooterMode.js',import.meta.url),'utf8');
 assert.match(s,/const landing=this.lootLanding\(enemy\)/);assert.match(s,/this.collectibles.create\(landing.x,landing.y,'dyn_collectible'\)/);
});
