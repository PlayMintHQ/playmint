import assert from 'node:assert/strict';
import {createRunProgress,stageWaveLimit,campaignLayout,runnerFinishDistance} from '../src/game/progression.js';
import {compileDirector,applyDirector,validateDirector,applyCampaignOptions} from '../src/game/gameDirector.js';
import {planBoss,bossTuning} from '../src/game/bosses/profile.js';
import {markerTheme} from '../src/game/modes/levelMarker.js';
import {readFile} from 'node:fs/promises';
const q=compileDirector('trois niveaux, cinq cœurs et un boss final','platformer');const c=applyDirector({gameType:'platformer'},q);assert(validateDirector(c,q).ok);assert.equal(createRunProgress(c).levels,3);assert.equal(createRunProgress(c).hearts,5);assert(createRunProgress(c).bossEnabled);assert(!createRunProgress(applyDirector({gameType:'platformer'},compileDirector('sans boss','platformer'))).bossEnabled);
assert.equal(createRunProgress(applyDirector({gameType:'runner'},compileDirector('runner infini','runner'))).levels,0);assert.equal(createRunProgress(applyDirector({gameType:'runner'},compileDirector('two levels','runner'))).levels,2);assert(runnerFinishDistance(3)>runnerFinishDistance(1));assert.deepEqual([1,2,3].map(s=>stageWaveLimit(s,3,5)),[2,4,5]);
for(const [id,prompt,gameType] of [['dragon','Medieval kingdom, final boss: a fire dragon','platformer'],['sorcerer','Medieval forest, final boss: a sorcerer','platformer'],['champion','Medieval castle, final boss: an armored champion','platformer'],['robot','Cyberpunk city, final boss: a combat robot','shooter']]){const p=planBoss({gameType,sourcePrompt:prompt,progression:{levels:3}});assert.equal(p.verified?.id,id);assert(bossTuning(p,8).health>bossTuning(p,2).health);const png=await readFile(new URL('../public'+p.asset.url,import.meta.url));assert.equal(png.readUInt32BE(16),p.asset.width);assert.equal(png.readUInt32BE(20),p.asset.height);}
assert.equal(markerTheme({sourcePrompt:'Samurai in Kyoto'},true),'japan');assert.equal(markerTheme({assetMeta:{tags:['jungle']}},true),'forest');
const l=[{x:500,y:900,scaleX:2},{x:800,y:920,scaleX:3}];assert.deepEqual(campaignLayout(l,c,2),campaignLayout(l,c,2));assert.equal(campaignLayout(l,c,2)[1].x,800);console.log('Campaign progression, contextual boss catalog, marker themes and asset contracts passed');

import {generateProceduralLayout} from '../src/game/promptUtils.js';
import {stageRandom} from '../src/game/progression.js';
const layoutFor=s=>generateProceduralLayout('forest','action_quest',4000,5,{walkSpeed:420,jumpHeight:600,gravity:1500},stageRandom('test',s));
assert.deepEqual(layoutFor(2),layoutFor(2));assert.notDeepEqual(layoutFor(2),layoutFor(3));assert.equal(applyCampaignOptions(compileDirector('forest','runner'),{levelCount:2}).changes.runnerFormat,'finite');assert(applyCampaignOptions(compileDirector('three levels','platformer'),{levelCount:2}).unsupported.length);assert.equal(applyCampaignOptions(compileDirector('forest','platformer'),{bossEnabled:false}).changes.bossEnabled,false);console.log('Campaign settings and reproducible stage layouts passed');

import {bossLoaderPath} from '../src/game/bosses/loaderPath.js';
const rooftop={gameType:'shooter',shooterWaveCount:1,assetMeta:{artSet:'cyber-rooftop-v1'}};
assert.equal(createRunProgress(rooftop).levels,3);
assert.equal(createRunProgress({...rooftop,progression:{levels:2}}).levels,2);
assert.equal(createRunProgress({...rooftop,progression:{levels:3,bossEnabled:false}}).bossEnabled,false);
const firing=compileDirector('Toit cyberpunk, les ennemis peuvent aussi attaquer, trois niveaux et un boss final','shooter');
assert.deepEqual(firing.unsupported,[]);
assert.deepEqual(firing.changes,{enemyAttacks:true,levelCount:3,bossEnabled:true});
for(const id of ['dragon','sorcerer','champion','robot']){const url='/assets/bosses/'+id+'.png';const queued='/'+bossLoaderPath(url);assert.equal(queued,url);assert.equal(new URL(queued,'https://playmint.example/g/test').origin,'https://playmint.example');}
assert.throws(()=>bossLoaderPath('//assets/bosses/dragon.png'));assert.throws(()=>bossLoaderPath('https://other.example/dragon.png'));
const sceneSource=await readFile(new URL('../src/game/GameManagerScene.js',import.meta.url),'utf8');assert(sceneSource.includes("this.load.setPath('/')"));assert(sceneSource.includes('this.load.image(bossAsset.key,bossLoaderPath(bossAsset.url))'));console.log('Boss preload URL regression passed for all four assets');
