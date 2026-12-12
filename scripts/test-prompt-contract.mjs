import assert from 'node:assert/strict';
import {compileDirector,applyDirector,assertDirector} from '../src/game/gameDirector.js';
import {parsePromptKeywords} from '../src/game/promptUtils.js';
import {geminiQuickEdit,previewQuickEdit} from '../src/game/advanced/quickEdits.js';
import {requestGameplayIntent} from '../src/game/advanced/gameplayIntent.js';

const quest=prompt=>compileDirector(prompt,'platformer');
let plan=quest('Un samouraï avec cinq cœurs, les ennemis ont chacun deux cœurs. Trois niveaux, sans boss, sans boucliers, gravité à 1000 et vitesse du joueur à 300.');
assert.deepEqual(plan.unsupported,[]);
for(const [field,value] of Object.entries({playerHearts:5,enemyHearts:2,levelCount:3,bossEnabled:false,shieldPickups:false,actionGravity:1000,actionWalkSpeed:300}))assert.equal(plan.changes[field],value,field);
assert.equal(quest('five hearts and two hearts for each enemy').changes.playerHearts,5);
assert.equal(quest('five hearts and two hearts for each enemy').changes.enemyHearts,2);
assert.equal(quest('aucun ennemi, pas de bouclier et sans projectiles').changes.actionProjectileEnabled,false);
assert.equal(quest('Les ennemis n’attaquent pas').changes.enemyAttacks,false);
assert.equal(quest('disable weapon upgrades').changes.weaponBoost,false);
assert.equal(compileDirector('runner, not endless','runner').changes.runnerFormat,'finite');

for(const prompt of ['eleven hearts','onze cœurs','twenty-one hearts','vingt et un cœurs','1.5 hearts','-1 enemies','zero levels','four levels',
  'five hearts and two hearts','sans boss mais un boss final','at least five hearts','two or three levels','collect five hearts',
  'A multiplayer forest','Give the player a double jump','The hero can fly','Add an inventory','Mix runner and action quest','gravity 1000%','player speed 300 km/h']){
  const rejected=quest(prompt);
  assert(rejected.unsupported.length,prompt);
  assert.throws(()=>assertDirector(applyDirector({gameType:'platformer'},rejected),rejected),error=>error.directorBlocked===true,prompt);
}
assert.deepEqual(quest('A forest with flying birds, no multiplayer and no inventory').unsupported,[]);
assert.equal(quest('five hearts and two hearts').changes.playerHearts,undefined);
assert.equal(quest('collect five hearts').changes.playerHearts,undefined);
assert.equal(compileDirector('player speed 300','runner').changes.runSpeed,300);
assert.equal(compileDirector('enemy speed sixty, player speed 300, four enemies per wave','shooter').changes.shooterEnemySpeed,60);
assert.equal(compileDirector('four enemies per wave','shooter').changes.shooterEnemiesPerWave,4);
assert.deepEqual(compileDirector('four enemies per wave','shooter').unsupported,[]);
assert(compileDirector('gravity 1000','shooter').unsupported.length);
const arenaBrief='Me a professional hitman vs robots, cyborg and tanks';
const historicalRoster={kind:'enemyCount',value:'3',evidence:'robots, cyborg and tanks'};
const nativeShot={kind:'rangedAttack',value:'true',evidence:'professional hitman'};
const fromCache=compileDirector(arenaBrief,'shooter',{requests:[nativeShot,historicalRoster]});
assert.deepEqual(fromCache.unsupported,[]);assert.deepEqual(fromCache.changes,{});
const varied=compileDirector(arenaBrief,'shooter',{requests:[{kind:'shooterEnemyVariant',value:'true',evidence:historicalRoster.evidence}]});
assert.deepEqual(varied.changes,{shooterEnemyVariant:true});
assert.deepEqual(compileDirector('trois types de créatures','platformer',{requests:[{kind:'enemyCount',value:'3',evidence:'trois types de créatures'}]}).changes,{});
assert.equal(compileDirector('Fight exactly four owls','platformer',{requests:[{kind:'enemyCount',value:'4',evidence:'four owls'}]}).changes.actionEnemyCount,4);
assert(compileDirector('Fight exactly four owls','shooter',{requests:[{kind:'enemyCount',value:'4',evidence:'four owls'}]}).unsupported.length);
assert.deepEqual(compileDirector('Enable ranged attacks','shooter').changes,{});
assert(compileDirector('Disable ranged attacks','shooter').unsupported.length);
assert.equal(compileDirector('Disable ranged attacks','platformer').changes.actionProjectileEnabled,false);
assert.equal(compileDirector('five hearts','platformer',{requests:[{kind:'playerHearts',value:'8',evidence:'five hearts'}]}).changes.playerHearts,5);
assert(compileDirector('comfortable walking pace','platformer',{requests:[{kind:'playerSpeed',value:'300',evidence:'comfortable walking pace'}]}).unsupported.length);
assert.equal(applyDirector({gameType:'platformer',playerHearts:7},quest('forest')).playerHearts,7);

let parsed=parsePromptKeywords('not fast, but easy in a forest without lava');
assert.equal(parsed.modifiers.isFast,false);
assert.equal(parsed.modifiers.isSlow,true);
assert.equal(parsed.themeKey,'forest');
assert.equal(parsed.secondaryThemeKey,null);
assert.equal(parsePromptKeywords('breakfast in a shipyard').tuningParams.runSpeed,undefined);
parsed=parsePromptKeywords('space world with no low gravity');
assert.equal(parsed.modifiers.isLowGravity,false);
assert.equal(parsed.tuningParams.gravity,undefined);

const config={gameType:'platformer',sourcePrompt:'forest'};
const combined=geminiQuickEdit(config,'give me five hearts and pas de bouclier');
assert.deepEqual(combined.changes,{playerHearts:5,shieldPickups:false});
assert.equal(previewQuickEdit(config,'difficulty five').changes.difficulty,5);
for(const prompt of ['give me five hearts and add multiplayer','give me five hearts and enable double jump','give me five hearts and add an inventory']){
  const edit=geminiQuickEdit(config,prompt);
  assert(edit.error,prompt);assert.equal(edit.changes,undefined,prompt);assert.equal(edit.artEdit,undefined,prompt);
}
assert(geminiQuickEdit({...config,gameType:'shooter'},'gravity 1000').error);
console.log('PASS combined prompts, bounded numbers, negations, conflicts and atomic gameplay edits');

// Exercise the real config service without any provider/network call. The
// deliberate cache-only environment is restored even if an assertion fails.
const saved={window:globalThis.window,localStorage:globalThis.localStorage,fetch:globalThis.fetch,log:console.log,error:console.error};
let networkCalls=0;
try{
  globalThis.window={location:{hostname:'playmint.test'}};
  globalThis.localStorage={getItem:key=>key==='PM_FORCE_CACHE'?'1':null};
  globalThis.fetch=async()=>{networkCalls++;throw new Error('Network calls forbidden in this test');};
  console.log=()=>{};console.error=()=>{};
  const {generateGameConfig}=await import('../src/game/geminiService.js');
  const result=await generateGameConfig('forest, player speed 300, gravity 1000, five hearts and two levels',()=>{},{mode:'action_quest'});
  assert.equal(result.config.gameType,'platformer');
  assert.equal(result.config.actionWalkSpeed,300);assert.equal(result.config.actionGravity,1000);
  assert.equal(result.config.playerHearts,5);assert.equal(result.config.progression.levels,2);
  assert(result.config.layoutArray.length>0);
  assert.equal(result.directorPlan.coverage,'local-rules');
  const selected=await generateGameConfig('action quest in a forest',()=>{},{mode:'standard'});
  assert.equal(selected.config.gameType,'runner');
  const shooter=await generateGameConfig('runner, player speed 300 and four enemies per wave',()=>{},{mode:'shooter_arena'});
  assert.equal(shooter.config.gameType,'shooter');assert.equal(shooter.config.shooterEnemiesPerWave,4);
  await assert.rejects(generateGameConfig('runner with obstacle delay 400',()=>{},{mode:'standard'}),error=>error.directorBlocked===true);
  await assert.rejects(generateGameConfig('runner, give me five hearts',()=>{},{mode:'standard'}),error=>error.directorBlocked===true);
  assert.equal(networkCalls,0);
}finally{
  globalThis.window=saved.window;globalThis.localStorage=saved.localStorage;globalThis.fetch=saved.fetch;
  console.log=saved.log;console.error=saved.error;
}
console.log('PASS real config generation: authoritative mode, exact settings before geometry, playable runner bounds, zero network calls');

const interpretation={requests:[{kind:'playerHearts',value:'5',evidence:'five hearts'}]};
const calls=[{operation:'gameplay',estimateMicrousd:10}];
let requests=0;
const interpreted=await requestGameplayIntent('five hearts','platformer',{run:'test-run',fetchImpl:async(url,init)=>{
  requests++;
  assert.equal(url,'/api/art');assert.equal(init.method,'POST');assert.equal(init.credentials,'same-origin');
  assert.equal(init.headers.Authorization,undefined,'Guest interpretation must not require login');
  assert.deepEqual(JSON.parse(init.body),{action:'gameplay',run:'test-run',mode:'platformer',prompt:'five hearts'});
  return new Response(JSON.stringify({interpretation,calls}),{status:200});
}});
assert.equal(requests,1);assert.deepEqual(interpreted,{interpretation,calls});
for(const [response,code] of [
  [new Response(JSON.stringify({error:'Budget unavailable',code:'art_reservation_denied'}),{status:402}),'art_reservation_denied'],
  [new Response(JSON.stringify({interpretation:{requests:['invalid']},calls:[]}),{status:200}),'gameplay_invalid_response'],
  [new Response(JSON.stringify({interpretation}),{status:200}),'gameplay_invalid_response']
])await assert.rejects(requestGameplayIntent('forest','runner',{fetchImpl:async()=>response}),error=>error.directorBlocked===true && error.code===code);
await assert.rejects(requestGameplayIntent('forest','runner',{fetchImpl:async()=>{throw new Error('Offline');}}),error=>error.directorBlocked===true && error.code==='gameplay_interpretation_unavailable');
const cancelled=new AbortController();cancelled.abort();
await assert.rejects(requestGameplayIntent('forest','runner',{signal:cancelled.signal,fetchImpl:async()=>assert.fail('Cancelled interpretation must not send a request')}),error=>error.code==='gameplay_cancelled');
await assert.rejects(requestGameplayIntent('forest','runner',{timeoutMs:5,fetchImpl:async(_,init)=>new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(new Error('Timed out'))))}),error=>error.directorBlocked===true);
console.log('PASS gameplay broker HTTP contract: guests, usage receipts, budget/network/invalid response/timeout/cancellation, no silent fallback');
