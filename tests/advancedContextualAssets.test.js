import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {worldQualityProfile} from '../src/game/visualQuality/worldQuality.js';
import {contextualVariantNeeds,actorVariantCompatible,chooseContextualVariant,attachContextualVariants} from '../src/game/assetPipeline/contextualVariants.js';
import {planQuestObstacles} from '../src/game/modes/questObstacles.js';
import {nativePixelFrame} from '../src/game/assetPipeline/nativePixelFacing.js';
import {universalWorldSlots} from '../src/game/assetPipeline/universalWorldContract.js';
const get=name=>JSON.parse(readFileSync(new URL('../public/assets/contextual-variants/'+name+'.json',import.meta.url)));
const actors=get('advanced-actors').records,covers=get('covers').records,index=get('animation-index');
function base(family,mode,theme,prompt){
 const slots=universalWorldSlots(mode,family);
 return {gameType:mode,artFamily:family,artFamilyChoice:family,themeKey:theme,sourcePrompt:prompt,catalogWorldPreview:'candidate',layoutSeed:'test',
  preloadedImages:Object.fromEntries(slots.map(s=>[s,{width:64,height:64}])),assetMeta:{slots:Object.fromEntries(slots.map(s=>[s,{provider:'catalog',width:64,height:64}]))}};
}
const need=(c,slot)=>contextualVariantNeeds(c).find(n=>n.slot===slot);
const choose=(c,slot,records)=>chooseContextualVariant(records,need(c,slot),worldQualityProfile(c.gameType,c.artFamily));
test('both Universal Animation Libraries indexed with original provenance; 3 new actor sheets and 3 overhead covers verified',()=>{
 assert.equal(index.records.length,86);assert.equal(index.uniqueNames,85);assert.equal(new Set(index.records.map(r=>r.source.archive)).size,2);
 for(const r of index.records){assert.ok(r.duration>=0&&r.channels>0);assert.match(r.source.sha256,/^[a-f0-9]{64}$/);}
 assert.equal(actors.length,3);assert.equal(covers.length,3);
 for(const r of [...actors,...covers]){const b=Buffer.from(r.png,'base64');assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256);assert.equal(b.readUInt32BE(16),r.width);assert.equal(b.readUInt32BE(20),r.height);}
});
test('Cinematic robot has side and direction-specific arena sheets; Illustrated mage has actual four-way clips',()=>{
 const r=base('cinematic','runner','space','A robot runs through a space outpost, jumps over crates.');
 assert.equal(choose(r,'player',actors).id,'ual-robot-side');
 const q=base('cinematic','platformer','space','A robot explores a space outpost, jumps over crates and fights enemies.');
 assert.equal(choose(q,'player',actors).id,'ual-robot-side');
 const s=base('cinematic','shooter','space','A robot battles enemies in a space outpost and hides behind crates.');
 const rob=choose(s,'player',actors);assert.equal(rob.id,'ual-robot-topdown');
 const m=base('illustrated','shooter','forest','A mage battles enemies in ancient forest ruins with magic projectiles and hides behind crates.');
 const mage=choose(m,'player',actors);assert.equal(mage.id,'mage-topdown-directional');
 for(const a of [rob,mage]){
  const ids=[0,Math.PI/2,Math.PI,-Math.PI/2].map(angle=>nativePixelFrame(a.frames,'fire',angle,200).frame);assert.equal(new Set(ids).size,4);
  assert.notEqual(nativePixelFrame(a.frames,'walk',0,0).frame,nativePixelFrame(a.frames,'walk',0,300).frame);
  const c=a.family==='cinematic'?s:m;
  assert.equal(actorVariantCompatible({...a,frames:{...a.frames,directions:{...a.frames.directions,left:undefined}}},need(c,'player'),worldQualityProfile('shooter',a.family)),false);
 }
});
test('camera-qualified square cover is selected in each family, not a side image or unrelated object',()=>{
 for(const [family,theme,prompt] of [
  ['retro','forest','A forest adventurer hides behind crates.'],
  ['illustrated','forest','A mage hides behind crates.'],
  ['cinematic','space','A robot hides behind crates.']]){
  const c=base(family,'shooter',theme,prompt),r=choose(c,'cover',covers);
  assert.equal(r.family,family);assert.equal(r.coverFootprint,'square');assert.equal(choose(c,'cover',[{...r,view:'side'}]),null);
 }
 const q=base('illustrated','platformer','forest','A knight jumps over barrels.');
 assert.equal(need(q,'obstacle').subject,'barrel');assert.equal(need(q,'cover'),undefined);
});
test('quest obstacles stay away from spawn, exits, overhead solids, unsafe jumps and impossible routes',()=>{
 const args={ground:[{left:0,right:900,top:400,bottom:650},{left:1000,right:1900,top:400,bottom:650}],platforms:[],shape:{left:-18,right:18,top:-55},motion:{jump:600,gravity:1500,speed:420},spawnX:150,exitX:1800};
 const p=planQuestObstacles(args);assert.equal(p.length,2);
 for(const r of p){assert.ok(r.left>args.spawnX+170&&r.right<args.exitX-190&&r.bottom===400&&r.height<=36);}
 assert.equal(planQuestObstacles({...args,canRoute:()=>false}).length,0);
 assert.equal(planQuestObstacles({...args,motion:{...args.motion,jump:100}}).length,0);
 assert.equal(planQuestObstacles({...args,platforms:[{left:0,right:1900,top:280,bottom:380}]}).length,0);
});
test('advanced actor and cover attachment preserves the mode, other slots and source identity',async()=>{
 const c=base('cinematic','shooter','space','A robot battles enemies in a space outpost and hides behind crates.');
 const r=await attachContextualVariants(c,c.sourcePrompt,{enabled:true,records:[...actors,...covers],decoder:async r=>({width:r.width,height:r.height})});
 assert.equal(r.gameType,'shooter');assert.equal(r.assetMeta.slots.player.animationSource,'quaternius-ual');assert.equal(r.assetMeta.slots.cover.coverFootprint,'square');assert.equal(r.preloadedImages.floor,c.preloadedImages.floor);
 const retro=base('retro','shooter','forest','A forest adventurer hides behind crates.');
 const rr=await attachContextualVariants(retro,retro.sourcePrompt,{enabled:true,records:covers,decoder:async r=>({width:r.width,height:r.height})});
 assert.equal(rr.assetMeta.slots.cover.family,'retro');assert.equal(rr.preloadedImages.player,retro.preloadedImages.player);
});
