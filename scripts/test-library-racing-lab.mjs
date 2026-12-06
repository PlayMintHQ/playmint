import assert from 'node:assert/strict';
import {selectPrototypeAsset,eligibleExternalRecord,coherentArtProvider,approvedRecords,prototypeRecords} from '../src/game/assetLibrary/catalog.js';
import {matchExternalIcons} from '../src/game/assetLibrary/engineAdapter.js';
import {gameModes} from '../src/game/modes/catalog.js';
import {assetNeed} from '../src/game/visualQuality/assetReuseContract.js';
import {worldQualityProfile} from '../src/game/visualQuality/worldQuality.js';
import {newRace,startRace,steer,stepRace,FINISH,PLAYER_Y} from '../src/game/racingLab/model.js';
const req={role:'vehicle',view:'topdown',style:'kenney-arcade',identity:'blue-car'};
assert.equal(selectPrototypeAsset(req).id,'kenney-racing-blue');assert.equal(selectPrototypeAsset({...req,view:'side'}),null);assert.equal(selectPrototypeAsset({...req,style:'cinematic'}),null);assert.equal(eligibleExternalRecord(prototypeRecords[0]),false);assert.equal(approvedRecords.length,0);assert.equal(coherentArtProvider({provider:'library',visualQuality:{status:'pass'}}),false);
let cases=0;
for(const m of gameModes)for(const family of ['retro','illustrated','cinematic']){
 const p=worldQualityProfile(m.id,family),direction={version:1,mode:m.gameType||m.id,family,view:m.view,composition:m.view==='side'?'immersive':'overhead',theme:'forest',style:'test',palette:'green',accent:'gold',material:'wood',lighting:'day',density:'fine'};
 for(const slot of p.items){
 const adapter={geometryFor:()=> 'icon-test',neutralFor:()=>true};
 const need=assetNeed({mode:direction.mode,slot,direction,identity:'test-icon',geometryKey:'icon-test',neutral:true});if(!need)continue;
 const sha256='a'.repeat(64),r={id:'fixture',scope:'production',status:'approved',license:'CC0-1.0',rightsVerified:true,visualVerified:true,source:'https://example.com/fixture',sha256,url:'/asset-library/approved/'+sha256+'.png',width:192,height:192,contract:{...need,width:192,height:192,quality:'pass',neutralVerified:true}};
 const args={direction,finalPrompts:{[slot]:'test-icon'},slots:[slot],adapter,records:[r]};
 assert.equal(matchExternalIcons(args)[slot].id,'fixture');assert.equal(Object.keys(matchExternalIcons({...args,records:[{...r,status:'quarantine'}]})).length,0);assert.equal(Object.keys(matchExternalIcons({...args,direction:{...direction,palette:'red'}})).length,0);assert.equal(Object.keys(matchExternalIcons({...args,records:[{...r,url:'https://example.com/icon.png'}]})).length,0);cases++;
 }
}
let s=newRace();stepRace(s,1);assert.equal(s.distance,0);startRace(s);steer(s,-1);steer(s,-1);assert.equal(s.target,0);for(let i=0;i<20;i++)stepRace(s,.05);assert.equal(s.x,90);steer(s,1);steer(s,1);assert.equal(s.target,2);
s=startRace(newRace());s.spawnIn=100;s.traffic=[{lane:1,y:PLAYER_Y,speed:90}];stepRace(s,.01);assert.equal(s.health,2);stepRace(s,.01);assert.equal(s.health,2);
s=startRace(newRace());s.health=1;s.traffic=[{lane:1,y:PLAYER_Y,speed:90}];stepRace(s,.01);assert.equal(s.status,'lost');
s=startRace(newRace());s.spawnIn=100;for(let i=0;i<1500&&s.status==='running';i++)stepRace(s,.02,{boost:true});assert.equal(s.status,'won');assert.equal(s.distance,FINISH);
console.log('PASS '+cases+' mode/family/icon cases and racing simulation');