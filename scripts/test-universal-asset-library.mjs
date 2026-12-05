import assert from 'node:assert/strict';
import { gameModes } from '../src/game/modes/catalog.js';
import { worldQualityProfile } from '../src/game/visualQuality/worldQuality.js';
import { assetNeed,assetFitsNeed,selectCompatibleAssets,canonicalMode } from '../src/game/visualQuality/assetReuseContract.js';
import { premiumCoreSlots,canReusePremiumPack } from '../src/game/visualQuality/coherence.js';
import { acceptableAsset,sharedWorldCandidate,verifiedStates } from '../src/game/visualQuality/sharedWorldReuse.js';
const families=['retro','illustrated','cinematic'];
const dir=(mode,family='retro')=>({version:1,mode:canonicalMode(mode.id),family,view:mode.view,composition:mode.view==='side'?'immersive':'overhead',theme:'forest',style:'example',palette:'green',accent:'gold',material:'wood',lighting:'day',density:'fine'});
const make=(mode,slot,more={})=>assetNeed({mode:mode.id,slot,direction:dir(mode),identity:slot,geometryKey:'geometry:'+slot,...more});
const certify=(need,extra={})=>({...need,quality:'pass',motionVerified:true,states:need.requiredStates,...extra});
for(const mode of gameModes)for(const family of families){
 const d=dir(mode,family),p=worldQualityProfile(mode.id,family),slots=[...p.environment,...Object.keys(p.roles),...p.items];
 for(const slot of slots){
  const n=assetNeed({mode:mode.id,slot,direction:d,identity:slot,geometryKey:'geometry:'+slot});
  assert.ok(n);assert.equal(assetFitsNeed(n,certify(n)),true);
  assert.equal(assetFitsNeed(n,certify(n,{geometryKey:'wrong'})),false);
  assert.equal(assetFitsNeed(n,certify(n,{identity:'wrong'})),false);
  assert.equal(assetFitsNeed(n,certify(n,{quality:'review'})),false);
  if(n.kind==='actor')assert.equal(assetFitsNeed(n,certify(n,{states:[]})),false);
 }
 const entry={id:'a',config:{gameType:d.mode},sourcePrompt:'forest',assetMeta:{visualQuality:{coherence:{revision:4,mode:d.mode,family,view:d.view,composition:d.composition,complete:true,backgroundAnchored:true,missing:[]}}}};
 assert.ok(canReusePremiumPack(entry,family,d.mode,d.composition));
 if(!mode.playable)assert.ok(premiumCoreSlots(d.mode).includes(Object.keys(p.roles)[0]));
 for(const target of gameModes.filter(m=>m.id!==mode.id))assert.equal(sharedWorldCandidate(entry,{gameType:canonicalMode(target.id),artFamily:family,worldComposition:dir(target,family).composition},'forest'),true);
}
const quest=gameModes.find(m=>m.id==='action-quest'),runner=gameModes.find(m=>m.id==='runner'),shooter=gameModes.find(m=>m.id==='shooter-arena'),rpg=gameModes.find(m=>m.id==='rpg-lite'),fight=gameModes.find(m=>m.id==='fighting-arena');
const bg=make(quest,'background_far'),floor=make(quest,'floor'),hero=make(quest,'player');
assert.equal(assetFitsNeed(make(runner,'background_far'),certify(bg)),true);
assert.equal(assetFitsNeed(make(fight,'background_far'),certify(bg)),true);
assert.equal(assetFitsNeed(make(shooter,'background_far'),certify(bg)),false);
assert.equal(assetFitsNeed(make(runner,'player'),certify(hero)),true);
assert.equal(assetFitsNeed(make(runner,'player'),certify(hero,{states:['idle','run']})),false);
const shield=make(quest,'loot_shield',{neutral:true}),rpgShield=make(rpg,'loot_shield',{neutral:true});
assert.ok(shield&&rpgShield);
assert.equal(assetFitsNeed(rpgShield,certify(shield)),false);
assert.equal(assetFitsNeed(rpgShield,certify(shield,{neutralVerified:true})),true);
assert.equal(make(quest,'background_far',{neutral:true}),null);
assert.equal(make(quest,'player',{neutral:true}),null);
const record=(entryId,anchor,contract)=>({entryId,anchor,contract,image:{}});
const records=[record('q','world-a',certify(bg)),record('other','world-b',certify(floor)),record('q','world-a',certify(hero)),record('q','world-a',certify(shield,{neutralVerified:true}))];
const selected=selectCompatibleAssets({background_far:make(runner,'background_far'),floor:make(runner,'floor'),player:make(runner,'player'),loot_shield:make(runner,'loot_shield',{neutral:true})},records);
assert.deepEqual(Object.keys(selected),['background_far','player','loot_shield']);
assert.deepEqual(Object.keys(selectCompatibleAssets({background_far:make(rpg,'background_far'),loot_shield:rpgShield},records)),['loot_shield']);
assert.deepEqual(Object.keys(selectCompatibleAssets({floor},records)),[]);
assert.equal(acceptableAsset({provider:'gemini',visualQuality:{status:'invalid'}},{width:128,height:128},'prop'),false);
assert.equal(acceptableAsset({provider:'gemini',frames:{cols:3,rows:4,frameWidth:32,frameHeight:32},motionVerified:true},{width:96,height:96},'actor'),false);
assert.ok(!verifiedStates({motionVerified:true,frames:{cols:4,rows:2,runFrameCount:4,idleFrameIndex:4,jumpFrameIndex:5}}).includes('death'));
console.log('PASS universal library: seven modes, three families, exact role/identity/style/geometry, animation coverage and independent neutral items');
