import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {worldQualityProfile} from '../src/game/visualQuality/worldQuality.js';
import {contextualVariantNeeds,actorVariantCompatible,chooseContextualVariant,attachContextualVariants} from '../src/game/assetPipeline/contextualVariants.js';
import {atlasRoleRequest,atlasCollisionReadable,requestedAtlasPickup} from '../src/game/assetPipeline/fullPixelAtlas.js';
import {generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {universalWorldSlots} from '../src/game/assetPipeline/universalWorldContract.js';
const get=name=>JSON.parse(readFileSync(new URL('../public/assets/contextual-variants/'+name+'.json',import.meta.url))).records;
const props=get('props'),actors=get('actors');
function base(family='illustrated',mode='runner',theme='forest',prompt='A barbarian runs through ancient forest ruins, jumps over barrels and collects coins.'){
 const slots=universalWorldSlots(mode,family);
 return {gameType:mode,artFamily:family,artFamilyChoice:family,themeKey:theme,sourcePrompt:prompt,catalogWorldPreview:'candidate',layoutSeed:'test',
  preloadedImages:Object.fromEntries(slots.map(s=>[s,{width:64,height:64}])),assetMeta:{slots:Object.fromEntries(slots.map(s=>[s,{provider:'catalog',width:64,height:64}]))}};
}
const need=(c,slot)=>contextualVariantNeeds(c).find(n=>n.slot===slot);
const choose=(c,slot,records=props)=>chooseContextualVariant(records,need(c,slot),worldQualityProfile(c.gameType,c.artFamily));
test('44 extracted prop and 3 animated source records have verified PNGs, dimensions and provenance',()=>{
 assert.equal(props.length,44);assert.equal(actors.length,3);
 for(const r of [...props,...actors]){
  const b=Buffer.from(r.png,'base64');assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256);
  assert.equal(b.readUInt32BE(16),r.width);assert.equal(b.readUInt32BE(20),r.height);
  assert.equal(r.license,'CC0-1.0');
  for(const s of r.sources||[r.source]){assert.ok(s.archive&&s.member);assert.match(s.sha256,/^[a-f0-9]{64}$/);}
 }
});
test('explicit contextual objects and role-specific animated casts select only compatible sources',()=>{
 const c=base();
 assert.equal(choose(c,'obstacle').subject,'barrel');
 assert.equal(choose(c,'collectible').subject,'coin');
 assert.equal(choose(c,'player',actors).subject,'barbarian');
 assert.equal(choose(c,'player',props),null);
 const arena=base('cinematic','shooter','space','A robot battles enemy robots in a space outpost and collects purple crystals.');
 assert.equal(choose(arena,'collectible').subject,'crystal');
 assert.match(choose(arena,'collectible').source.member,/Purple/);
 assert.equal(contextualVariantNeeds(arena).some(n=>n.slot==='obstacle'),false);
 const tech=base('cinematic','runner','space','A robot runs through a space outpost, jumps over crates and collects energy cells.');
 assert.match(choose(tech,'obstacle').source.member,/space-kit\//);assert.equal(choose(tech,'collectible').subject,'energy cell');
 const ice=base('illustrated','runner','ice','A barbarian runs through a snowy forest, jumps over rocks and collects coins.');
 assert.equal(choose(ice,'obstacle').subject,'snow rock');assert.equal(choose(ice,'collectible'),null);
});
test('animation contracts reject static or wrong-camera sheets and unsupported combat clips',()=>{
 const runner=base(),n=need(runner,'player'),rp=worldQualityProfile('runner','illustrated');
 const b=actors.find(r=>r.subject==='barbarian'),m=actors.find(r=>r.subject==='mage');
 assert.ok(actorVariantCompatible(b,n,rp));assert.equal(actorVariantCompatible({...b,frames:null},n,rp),false);
 assert.equal(actorVariantCompatible(b,n,worldQualityProfile('shooter','illustrated')),false);
 assert.equal(actorVariantCompatible(b,n,worldQualityProfile('platformer','illustrated')),false);
 const quest=base('illustrated','platformer','forest','A knight crosses ancient forest ruins, fights mage ranged enemies and collects coins.');
 assert.equal(choose(quest,'enemy_ranged',actors).subject,'mage');
 assert.ok(actorVariantCompatible(m,need(quest,'enemy_ranged'),worldQualityProfile('platformer','illustrated')));
 assert.equal(actorVariantCompatible({...m,clipSources:{attack:'Idle_A'}},need(quest,'enemy_ranged'),worldQualityProfile('platformer','illustrated')),false);
});
test('full atlas static roles require exact subjects, readable silhouette and correct family/camera',()=>{
 const index={barrel:{},'wooden crate':{},crate:{},shield:{},sword:{},'crystal shard':{}};
 const c=base('retro','runner','forest','A samurai runs through a forest trail, jumps over barrels and collects purple crystals.');
 const n=need(c,'obstacle');assert.equal(atlasRoleRequest(index,n).subject,'barrel');
 assert.equal(atlasRoleRequest(index,{...n,slot:'player'}),null);
 assert.equal(atlasRoleRequest(index,{...n,family:'cinematic'}),null);
 assert.equal(atlasRoleRequest(index,{...n,view:'topdown'}),null);
 assert.deepEqual(requestedAtlasPickup(index,c.sourcePrompt),{subject:'crystal shard',modifiers:['purple']});
 const pixels=new Uint16Array(256);for(let y=2;y<14;y++)for(let x=2;x<14;x++)pixels[y*16+x]=1;
 assert.ok(atlasCollisionReadable({pixels,opaque:144}));
 const narrow=new Uint16Array(256);for(let y=0;y<16;y++)narrow[y*16+8]=1;
 assert.equal(atlasCollisionReadable({pixels:narrow,opaque:16}),false);
});
test('selected variant art is actually attached with sheet metadata and no paid generation',async()=>{
 const c=base(),all=[...props,...actors];let paid=0;
 const r=await generateHybridCreator(c,c.sourcePrompt,{offlinePremium:true,aiEnabled:false,generateOffline:async()=>c,attachVariants:(b,p)=>attachContextualVariants(b,p,{enabled:true,records:all,decoder:async r=>({width:r.width,height:r.height})}),generateHybrid:async()=>{paid++;throw Error('paid')}});
 assert.equal(paid,0);assert.equal(r.assetMeta.slots.player.animationSource,'kaykit');assert.equal(r.assetMeta.slots.player.variantSubject,'barbarian');
 assert.equal(r.assetMeta.slots.obstacle.variantSubject,'barrel');assert.equal(r.assetMeta.slots.collectible.variantSubject,'coin');
 assert.equal(r.preloadedImages.floor,c.preloadedImages.floor);assert.equal(r.assetMeta.contextualVariants.selected.length,3);
});
