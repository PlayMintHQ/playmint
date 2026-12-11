import assert from 'node:assert/strict';
import {compileDirector,applyDirector,validateDirector,assertDirector,initialHealth,receiveDamage,adjustHealth,rewardHealth,questAttackStep,rewardTypes,planQuestRewards} from '../src/game/gameDirector.js';
const q=(p,mode='platformer',model=null)=>compileDirector(p,mode,model);
let p=q('A samurai with five hearts and 0 enemies, collect hearts, shield pickups, power sword, score bonus');
assert.equal(p.changes.playerHearts,5);assert.equal(p.changes.actionEnemyCount,0);assert.equal(p.changes.heartPickups,true);assert.equal(p.changes.shieldPickups,true);assert.equal(p.changes.weaponBoost,true);assert.equal(p.changes.scoreBonus,true);
let c=applyDirector({gameType:'platformer'},p);assert(validateDirector(c,p).ok);assert(!validateDirector({...c,playerHearts:3},p).ok);
p=q('Un samouraï avec cinq cœurs, ennemis avec deux cœurs et ennemis qui attaquent, cœurs à récupérer');assert.equal(p.changes.playerHearts,5);assert.equal(p.changes.enemyHearts,2);assert.equal(p.changes.enemyAttacks,true);
assert.equal(q('no enemies').changes.actionEnemyCount,0);assert.equal(q('sans bouclier').changes.shieldPickups,false);
assert.equal(q('three levels and a final boss').unsupported.length,0);assert.equal(q('four levels').unsupported.length,1);assert(q('change appearance').unsupported.length===1);assert(q('five hearts','runner').unsupported.length===1);
assert(q('11 hearts').unsupported.length===1);assert(q('Enemies shoot lasers').unsupported.length===1);
assert.equal(q('Tokyo city','platformer',{requests:[{kind:'playerHearts',value:'9',evidence:'not in prompt'}]}).changes.playerHearts,undefined);
assert.equal(q('five hearts','platformer',{requests:[{kind:'playerHearts',value:'8',evidence:'five hearts'}]}).changes.playerHearts,5);
assert.equal(q('start with a full life meter of seven units','platformer',{requests:[{kind:'playerHearts',value:'7',evidence:'full life meter of seven units'}]}).changes.playerHearts,7);
assert.throws(()=>assertDirector({},q('four levels')));
let h=initialHealth({playerHearts:5});let d=receiveDamage(h,0);assert.equal(d.state.hearts,4);assert(!receiveDamage(d.state,300).hit);h=rewardHealth(d.state);assert.equal(h.hearts,5);assert.equal(adjustHealth(h,2).hearts,2);
d=receiveDamage({...h,shield:true},1000);assert(d.absorbed);assert.equal(d.state.hearts,5);assert(receiveDamage({...h,hearts:1},1000).dead);
let a=questAttackStep({phase:'patrol',until:0},0,true);assert.equal(a.phase,'windup');assert(!questAttackStep(a,200,true).strike);a=questAttackStep(a,420,true);assert(a.strike);assert(!questAttackStep(a,500,true).strike);assert(!questAttackStep({phase:'windup',until:420},420,false).strike);assert.equal(questAttackStep(a,500,true,false).phase,'patrol');
assert.deepEqual(rewardTypes({heartPickups:false,weaponBoost:false}),['shield','gem']);
console.log('PASS gameplay director, validation, health, timed attack contracts');

const route=[{x:300,y:700,scaleX:2,hasEnemy:false},{x:500,y:700,scaleX:2,hasEnemy:true},{x:700,y:700,scaleX:2,hasEnemy:false},{x:900,y:700,scaleX:2,hasEnemy:false},{x:1100,y:700,scaleX:2,hasEnemy:false}];
let r=planQuestRewards(route,{});assert.deepEqual(r.map(x=>x.type),['heart','shield','melee','gem']);assert.equal(new Set(r.map(x=>x.index+':'+x.offset)).size,4);assert(r.every(x=>x.index<route.length-1));
for(const width of [128,208]){
  const shelves=[{x:320,y:700,scaleX:width/64},{x:850,y:660,scaleX:2}];
  const standard=planQuestRewards(shelves,{});
  const larger=planQuestRewards(shelves,{visualProfile:'advanced'});
  assert.deepEqual(larger.map(x=>x.type),standard.map(x=>x.type));
  const xs=larger.map(x=>x.offset).sort((a,b)=>a-b);
  assert(xs.every((x,i)=>Math.abs(x)<width/2 && (!i || x-xs[i-1]>=48)));
}
assert.deepEqual(planQuestRewards(route,{heartPickups:false,shieldPickups:false,weaponBoost:false,scoreBonus:false}),[]);
let lootPlan=q('collect hearts and shield pickups');let lootConfig=applyDirector({gameType:'platformer',layoutArray:route},lootPlan);assert(validateDirector(lootConfig,lootPlan).ok);assert(!validateDirector({...lootConfig,layoutArray:[]},lootPlan).ok);assert(!validateDirector({...lootConfig,gameType:'runner'},lootPlan).ok);
console.log('PASS reward coverage and selected-mode contract');
