import assert from 'node:assert/strict';
import {resolveQuickEdit} from '../src/game/advanced/editInterpreter.js';
import {actorSheetId} from '../src/game/advanced/actorLibrary.js';

const config={gameType:'platformer',themeKey:'sahel',
  assetMeta:{advancedWorld:{brief:{environment:'sahel',player:'traveler',enemy:'kilnbeast'}}}};
const offline={availability:()=>assert.fail('Recognized requests must use local rules')};
for(const words of ['I want a Knight as hero','Je voudrais incarner un chevalier',
  'Could I play as a knight?', 'Replace the traveler with a knight','Un chevalier comme personnage principal']){
  const edit=await resolveQuickEdit(config,words,{model:offline});
  assert.equal(edit.player,'knight',words);
  assert.equal(edit.restart,false,words);
}
const mixed=await resolveQuickEdit(config,'Je voudrais incarner un chevalier et affronter des robots',{model:offline});
assert.equal(mixed.player,'knight');
assert.equal(mixed.enemy,'robot');
for(const [words,field,value] of [
  ['I would like each coin to be worth 80 points','coinValue',80],
  ['Je voudrais que la gravité soit à 1000','actionGravity',1000],
  ['set the level length to 4800','worldWidth',4800]
])assert.equal((await resolveQuickEdit(config,words,{model:offline})).changes[field],value);
for(const words of ['I want a flying knight as hero','no robot as hero','Set gravity to 900 and also invent a bridge',
  'Set gravity to 40000','make gravity 1000%','take 300 from the player speed']){
  assert.ok((await resolveQuickEdit(config,words,{model:null})).error,words);
}
assert.ok((await resolveQuickEdit({...config,gameType:'shooter'},'I want a knight as hero',{model:null})).error);
for(const world of ['sahel','forest','lava','space','ice']){
  assert.equal(actorSheetId('robot','side',world,'enemy'),'robot-'+world+'-side');
  assert.equal(actorSheetId('robot','top',world,'enemy'),'robot-'+world+'-top');
}
const subset=await resolveQuickEdit(config,'I want a flying knight as hero',{model:null});
assert.deepEqual(subset.suggestions,['Replace the player with knight']);
assert.equal(subset.player,undefined);
const paraphrase='My avatar ought to be clad as a knight';
let created=0,closed=0;
const model=(reply,availability='available')=>({availability:async()=>availability,
  create:async()=>{created++;return {prompt:async()=>JSON.stringify(reply),destroy:()=>closed++}}});
const complete={complete:true,clauses:[{source:paraphrase,command:'replace the player with a knight'}]};
assert.equal((await resolveQuickEdit(config,paraphrase,{model:model(complete)})).proposal,'replace the player with a knight');
assert.equal(created,closed);
const partial=await resolveQuickEdit(config,paraphrase+' and give me wings',{model:model(complete)});
assert.equal(partial.proposal,undefined);
assert.equal(partial.player,undefined);
const missing=await resolveQuickEdit(config,paraphrase,{model:model({...complete,complete:false})});
assert.equal(missing.proposal,undefined);
const before=created;
for(const availability of ['downloadable','unavailable','downloading'])
  assert.equal((await resolveQuickEdit(config,paraphrase,{model:model(complete,availability)})).proposal,undefined);
assert.equal(created,before);
const controller=new AbortController();
const waiting=resolveQuickEdit(config,paraphrase,{signal:controller.signal,model:{availability:()=>new Promise(()=>{}),create:()=>assert.fail()}});
controller.abort();
assert.equal((await waiting).proposal,undefined);
console.log('Guest cast binding, view and world selection, bounded tuning, full-clause model proposals, cancellation and zero-download operation passed.');
