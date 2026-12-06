import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chooseSourceDetail,sourceDetailRequests,sourcePreviewArenaRules,attachSourceDetails} from '../src/game/assetPipeline/sourceDetailLibrary.js';
import {contextualAssetKey,contextualWorld} from '../src/game/visualQuality/contextualWorld.js';
import {selectCreatorCatalog} from '../src/game/assetPipeline/catalogCreator.js';
import {selectOfflinePremium} from '../src/game/assetPipeline/offlinePremiumCreator.js';
import {selectTerrain} from '../src/game/modes/terrainPlan.js';
const pack = family=>JSON.parse(readFileSync(new URL('../public/assets/source-detail-library/'+family+'.json',import.meta.url)));
const families=['retro','illustrated','cinematic'];
for(const family of families)test(family+' source detail images have verified PNG bytes, dimensions and provenance',()=>{
 const records=pack(family).records;
 const ids=new Set();
 for(const r of records){
   assert.equal(r.family,family);assert.equal(r.qualification,'source-backed-preview-candidate');assert.equal(r.license,'CC0-1.0');
   assert.ok(r.archive&&r.member);assert.match(r.sourceSha256,/^[a-f0-9]{64}$/);assert.ok(!ids.has(r.id),r.id);ids.add(r.id);
   const b=Buffer.from(r.png,'base64');
   assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256);
   assert.equal(b.readUInt32BE(16),r.width);assert.equal(b.readUInt32BE(20),r.height);
 }
 assert.ok(records.length>=17);
});
test('source variants never cross family, view, theme or semantic role',()=>{
 const all=families.flatMap(f=>pack(f).records);
 const need={family:'retro',world:'forest',view:'side',role:'exit',kind:'gate',prompt:'forest',seed:'fixed'};
 const a=chooseSourceDetail(all,need);assert.ok(a);assert.equal(a.family,'retro');assert.equal(a.view,'side');
 assert.equal(a.id,chooseSourceDetail(all,need).id);
 assert.equal(chooseSourceDetail(all,{...need,world:'egypt'}),null);
 assert.equal(chooseSourceDetail(all,{...need,view:'topdown'}),null);
 assert.equal(chooseSourceDetail(all,{...need,role:'surface',kind:'acid'}),null);
 const variations=new Set(Array.from({length:20},(_,i)=>chooseSourceDetail(all,{...need,seed:String(i)}).id));
 assert.ok(variations.size>1);
 for(const family of families){const world=family==='cinematic'?'future':'forest';for(const kind of ['lava','fire'])assert.ok(chooseSourceDetail(all,{family,world,view:'side',role:'surface',kind}),family+' '+kind);}
});
test('explicit environmental hazards preserve mode and reject unrelated worlds',()=>{
 assert.equal(sourcePreviewArenaRules('forest with fire pits').shooterHazard,'fire');
 assert.equal(sourcePreviewArenaRules('ruines avec bassins de lave').shooterHazard,'lava');
 assert.equal(sourcePreviewArenaRules('fire projectiles in a forest').shooterHazard,'none');
 assert.equal(sourcePreviewArenaRules('space outpost with toxic pools').shooterHazard,'acid');
 assert.equal(selectTerrain({gameType:'runner',themeKey:'forest',sourcePrompt:'une forêt avec fosses de feu'}).kind,'lava');
 assert.ok(selectCreatorCatalog({gameType:'runner',artFamilyChoice:'retro'},'forest with lava pools').matched);
 assert.ok(selectOfflinePremium({gameType:'runner',artFamilyChoice:'illustrated'},'forest ruins with lava pools'));
 assert.equal(selectOfflinePremium({gameType:'runner',artFamilyChoice:'illustrated'},'Tokyo cyberpunk'),null);
 assert.equal(contextualWorld({sourcePrompt:'samurai in a forest',themeKey:'forest',artFamily:'retro'}).world,'forest');
});
test('source-backed details reach game config and runtime texture selection; core pack stays intact',async()=>{
 const cfg={gameType:'runner',themeKey:'forest',artFamily:'retro',catalogWorldPreview:'native-mist-forest-v1',sourcePrompt:'forest with rocks and crystals',layoutSeed:'test',preloadedImages:{player:{width:64,height:64}},assetMeta:{slots:{player:{width:64,height:64}}}};
 const options={enabled:true,fetcher:async()=>({ok:true,json:async()=>pack('retro')}),decoder:async r=>({width:r.width,height:r.height})};
 const enriched=await attachSourceDetails(cfg,options);
 for(const slot of ['surface_water','surface_lava','surface_fire','exit_finish','obstacle','collectible'])assert.ok(enriched.preloadedImages[slot],slot);
 assert.equal(enriched.preloadedImages.player,cfg.preloadedImages.player);
 assert.equal(cfg.preloadedImages.surface_water,undefined);
 const scene={gameConfig:enriched,textures:{exists:()=>true}};
 assert.equal(contextualAssetKey(scene,'exit','finish'),'exit_finish');
 assert.equal(contextualAssetKey(scene,'surface','water'),'surface_water');
 const no=await attachSourceDetails({...cfg,catalogWorldPreview:null},options);assert.equal(no.preloadedImages.surface_water,undefined);
 assert.ok(!sourceDetailRequests({...cfg,gameType:'shooter'}).some(r=>r.role==='exit'));
});
