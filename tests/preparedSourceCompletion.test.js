import test from 'node:test';
import assert from 'node:assert/strict';
import {preparedSourcePlan,targetedMotionSlots,mayReuseDefaultProp} from '../src/game/assetPipeline/preparedSourcePlan.js';
import {generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {premiumCoreSlots,premiumPackContract,canReusePremiumPack} from '../src/game/visualQuality/coherence.js';
const prompt='An African warrior chasing monsters in the savanna';
const config={gameType:'platformer',artFamily:'retro',artFamilyChoice:'retro',themeKey:'desert',sourcePrompt:prompt};
function prepared(){
 const names=['background_far','floor','platform','obstacle','loot_heart','loot_shield','loot_melee','loot_chest','loot_chest_open','player'];
 const imgs=Object.fromEntries(names.map(s=>[s,{width:64,height:64}]));
 const meta=Object.fromEntries(names.map(s=>[s,{provider:'catalog',width:64,height:64,sourceSha256:'a'.repeat(64),family:'retro',view:'side',medium:'atlas-composite-preview',sources:[{rowId:1}]}]));
 return {mode:'platformer',family:'retro',prompt,themeKey:'desert',ready:names,missing:['enemy','boss'],preloadedImages:imgs,meta,commerciallyApproved:false};
}
test('partial source preparation keeps scenery and neutral loot, never treats a static actor as completed',()=>{
 const p=prepared(),requested=['background_far','floor','player_sheet','enemy','boss','loot_chest','loot_chest_open'];
 const plan=preparedSourcePlan(p,config,prompt,requested);
 assert.deepEqual(plan.reused,['background_far','floor','loot_chest','loot_chest_open']);
 assert.deepEqual(plan.missing,['player_sheet','enemy','boss']);
 assert.equal(plan.images.floor,p.preloadedImages.floor);
 assert.equal(plan.images.player,undefined);
 assert.equal(plan.meta.floor.previewSourceOnly,true);
 assert.throws(()=>preparedSourcePlan(p,{...config,artFamily:'cinematic'},prompt,requested),/does not match/);
 const missingOpen={...p,preloadedImages:{...p.preloadedImages,loot_chest_open:undefined}};
 assert.equal(preparedSourcePlan(missingOpen,config,prompt,requested).images.loot_chest,undefined);
});
test('default neutral props are reused only when no specific object is requested and source provenance is present',()=>{
 const p=prepared();const img={width:64,height:64};
 p.ready.push('collectible','projectile');
 for(const s of ['collectible','projectile']){
  p.preloadedImages[s]=img;
  p.meta[s]={provider:'catalog',role:s,medium:'native-pixel-2d',width:64,height:64,sourceSha256:'b'.repeat(64),defaultFunctionalProp:true};
 }
 assert.equal(mayReuseDefaultProp('collectible',prompt),true);
 assert.equal(mayReuseDefaultProp('projectile',prompt),true);
 assert.equal(mayReuseDefaultProp('collectible','Un guerrier ramasse des cristaux'),false);
 assert.equal(mayReuseDefaultProp('projectile','A warrior fires arrows'),false);
 assert.equal(mayReuseDefaultProp('projectile','Un guerrier lance des boules de feu'),false);
 assert.deepEqual(preparedSourcePlan(p,config,prompt,['collectible','projectile','player_sheet']).reused,['collectible','projectile']);
 const explicit='A warrior collects coins and fires arrows';
 assert.deepEqual(preparedSourcePlan({...p,prompt:explicit},config,explicit,['collectible','projectile']).reused,[]);
 delete p.meta.projectile.defaultFunctionalProp;
 assert.deepEqual(preparedSourcePlan(p,config,prompt,['collectible','projectile']).reused,['collectible']);
});
test('explicit atlas pickup can survive a partial preview without a paid redraw or qualifying the whole pack',()=>{
 const text='A pirate collects purple crystals',p={...prepared(),prompt:text};
 p.ready.push('collectible');
 p.preloadedImages.collectible={width:64,height:64};
 p.meta.collectible={provider:'catalog',role:'collectible',family:'retro',view:'neutral',width:64,height:64,atlasRow:42,atlasSubject:'crystal',atlasCaption:'purple crystal',preparedExplicitPickup:true,qualification:'preview-candidate-not-commercially-approved',sourceArchiveSha256:'6c9771d1f0db422d7f360f3104bef1fc3cfebf87b6caba2dc7b1a6c1bcb7f24b'};
 const result=preparedSourcePlan(p,config,text,['collectible','player_sheet']);
 assert.deepEqual(result.reused,['collectible']);
 assert.equal(result.meta.collectible.previewSourceOnly,true);
 assert.deepEqual(result.missing,['player_sheet']);
 p.meta.collectible.sourceArchiveSha256='bad';
 assert.deepEqual(preparedSourcePlan(p,config,text,['collectible']).reused,[]);
});
test('existing actor motion pipeline is scoped to the requested runtime role',()=>{
 assert.deepEqual(targetedMotionSlots('platformer',['player_sheet','floor','enemy','enemy']),['player','enemy']);
 assert.deepEqual(targetedMotionSlots('runner',['player_sheet','enemy','boss']),['player']);
 assert.deepEqual(targetedMotionSlots('shooter',['boss','floor']),['boss']);
});
test('mixed source preview can never be accepted as an approved shared cache pack',()=>{
 const direction={family:'retro',mode:'runner',view:'side',composition:'immersive'};
 const core=premiumCoreSlots('runner'),images=Object.fromEntries(core.map(s=>[s,{}]));
 const frames={cols:8,rows:1,runFrameCount:5,idleFrameIndex:5,jumpFrameIndex:6,frameWidth:64,frameHeight:64,idleBox:{left:4,top:4,right:60,bottom:64}};
 const meta=Object.fromEntries(core.map(s=>[s,{provider:'gemini'}]));
 meta.player={provider:'gemini',frames,motionVerified:true};
 meta.floor={provider:'catalog',previewSourceOnly:true};
 meta.platform={provider:'catalog',previewSourceOnly:true};
 const p=premiumPackContract({direction,images,meta,backgroundAnchored:true,previewSourceSlots:['floor','platform']});
 assert.equal(p.candidateOnly,true);
 assert.equal(canReusePremiumPack({assetMeta:{visualQuality:{coherence:{...p,complete:true,missing:[]}}}},'retro','runner'),false);
});
test('guarded Creator sends the actual prepared resource objects only after cache miss, preserves them in completed preview',async()=>{
 const p=prepared(),calls=[];
 const slots=premiumCoreSlots(config.gameType),imgs=Object.fromEntries(slots.map(s=>[s,p.preloadedImages[s]||{width:64,height:64}]));
 const result=await generateHybridCreator(config,prompt,{universal:true,preparePartial:true,aiEnabled:true,
  resolveOpen:async()=>null,restoreExact:async()=>{calls.push('cache');return null;},
  compose:async(c,semantic,o)=>{calls.push('prepare');assert.equal(o.prepareOnly,true);return p;},
  generateHybrid:async o=>{calls.push('guarded');assert.equal(o.preparedCandidates,p);assert.equal(o.config.contextualArtQuality,true);assert.equal(o.config.gameType,'platformer');assert.equal(o.userPrompt,prompt);return {config:{...o.config,autoSaveExempt:true},preloadedImages:imgs,assetMeta:{slots:{},visualQuality:{coherence:{complete:true,candidateOnly:true}}}};},
  plan:async()=>({visual:{},audio:{}})
 });
 assert.deepEqual(calls,['cache','prepare','guarded']);assert.equal(result.preloadedImages.floor,p.preloadedImages.floor);assert.equal(result.assetMeta.assetPlan.route,'guarded-prepared-preview');
 const again=await generateHybridCreator(config,prompt,{universal:true,preparePartial:true,aiEnabled:true,resolveOpen:async()=>null,restoreExact:async()=>null,compose:async()=>{throw Error('already prepared');},generateHybrid:async()=>{throw Error('must not spend twice');},plan:async()=>({visual:{},audio:{}})});
 assert.equal(again.preloadedImages.floor,p.preloadedImages.floor);assert.equal(again.assetMeta.assetPlan.route,'preview-session-cache');
});
