import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {nativeSlots,RPG_BIOMES} from '../src/game/modes/rpgLibrary.js';
import {roomComposition} from '../src/game/modes/rpgWorld.js';
const p=JSON.parse(readFileSync('public/assets/rpg-native/pack.json','utf8'));
assert.equal(p.directionId,'playmint-mistwood-native-v1');
let checks=0;
for(const [id,r] of Object.entries(p.assets)){const b=Buffer.from(r.png,'base64');assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256,id);assert.equal(b.readUInt32BE(16),r.width);assert.equal(b.readUInt32BE(20),r.height);assert.ok(r.origin);if(r.frames){const f=r.frames;assert.equal(f.frameWidth*f.cols,r.width);assert.equal(f.frameHeight*f.rows,r.height);for(const d of ['down','up','left','right'])for(const k of ['idle','walk','attack'])assert.ok(f.directions[d][k].every(i=>i>=0&&i<f.cols*f.rows));}checks++;}
for(const biome of RPG_BIOMES)for(const role of ['mage','archer','rogue','guardian','warrior'])for(const bossKind of ['dragon','champion','sorcerer','robot']){
 const plan={seed:'mistwood qa',regions:[biome,biome,biome],role,bossKind},slots=nativeSlots(plan);
 for(const group of Object.values(slots))for(const id of Object.values(group))assert.ok(p.assets[id],id);
 for(let stage=1;stage<=3;stage++){const map=roomComposition(plan,stage,1600,1100);for(const o of map.objects)assert.ok(slots.props[biome+':'+o.slot],o.slot);assert.ok(slots.props[biome+':'+map.gate]);}
 assert.notEqual(p.assets[slots.actors.hero].sha256,p.assets[slots.actors.npc].sha256);assert.notEqual(p.assets[slots.actors.npc].sha256,p.assets[slots.actors.merchant].sha256);checks++;
}
console.log('Native asset/coverage checks:',checks);
