import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bossCatalog, planBoss } from '../src/game/bosses/profile.js';
import { bossSheetFor, BossMotion } from '../src/game/bosses/motion.js';
import { previewQuickEdit } from '../src/game/advanced/quickEdits.js';

const progress={bossEnabled:true};
function verifySheet(sheet) {
  const bytes=readFileSync(new URL('../public'+sheet.url,import.meta.url));
  let width,height;
  if (sheet.url.endsWith('.png')) {
    width=bytes.readUInt32BE(16);
    height=bytes.readUInt32BE(20);
  } else {
    assert.equal(bytes.toString('ascii',12,16),'VP8L');
    // WebP lossless stores two 14-bit dimensions minus one after its signature.
    const dimensions=bytes.readUInt32LE(21);
    width=1+(dimensions&0x3fff);
    height=1+((dimensions>>>14)&0x3fff);
  }
  assert.deepEqual([width,height],[sheet.frameWidth*8,sheet.frameHeight*4]);
}
for (const [id,boss] of Object.entries(bossCatalog)) {
  for (const theme of boss.themes) {
    const config={gameType:boss.mode,visualProfile:'advanced',sourcePrompt:theme+', final boss: '+boss.name,progression:{levels:3}};
    const profile=planBoss(config);
    assert.equal(profile.verified?.id,id,boss.name+' + '+theme);
    const sheet=bossSheetFor(config,profile,progress);
    assert.ok(sheet && !/^(?:arena|guardian)-/.test(sheet.key),'Missing dedicated motion for '+id);
    verifySheet(sheet);
  }
}
for(const theme of ['forest','space','ice','lava','sahel','city','medieval','unknown']){
  for(const gameType of ['platformer','shooter']){
    const config={gameType,themeKey:theme,visualProfile:'advanced'};
    verifySheet(bossSheetFor(config,null,progress));
    assert.equal(bossSheetFor(config,null,{bossEnabled:false}),null);
    assert.equal(bossSheetFor({...config,visualProfile:'standard'},null,progress),null);
  }
}
assert.equal(bossSheetFor({gameType:'runner',visualProfile:'advanced'},null,progress),null);
const fighter={body:{center:{x:0,y:0}},frame:{name:0},setFrame(n){this.frame.name=n}};
const motion=new BossMotion(fighter,true);
fighter.body.center.y=15;
motion.update(16,'move');
assert.equal(fighter.frame.name,9);
motion.update(16,'prepare',800,900);
assert.equal(fighter.frame.name,19);
motion.update(16,'attack',150,200);
assert.equal(fighter.frame.name,23);

const base={gameType:'platformer',themeKey:'forest'};
const multiple=previewQuickEdit(base,'Mets la nuit et donne-moi 5 cœurs et remplace les ennemis par des ninjas');
assert.deepEqual(multiple.changes,{quickLighting:'night',playerHearts:5});
assert.equal(multiple.enemy,'ninja');
assert.equal(previewQuickEdit(base,'Make it night and invent a flying piano').changes,undefined);
assert.deepEqual(previewQuickEdit(base,'Make it night and invent a flying piano').suggestions,['Make it night']);
assert.ok(previewQuickEdit(base,'Set the boss to the Iron Warden').restart);
assert.ok(previewQuickEdit(base,'Set the boss to Siege Automaton').error);
assert.ok(previewQuickEdit({...base,gameType:'runner'},'Final boss: Cinderwing').error);
assert.deepEqual(previewQuickEdit({...base,gameType:'shooter'},'Set player speed to 310').changes,{shooterMoveSpeed:310});
assert.ok(previewQuickEdit(base,'5 enemies with flying hats').error);
console.log('Boss cast, native frame sizes, movement, mode boundaries and atomic Quick Edit passed.');

const dynamic={texture:{key:'dyn_boss'},body:{center:{x:0,y:0}},scene:{gameConfig:{assetMeta:{slots:{boss:{
  frames:{clips:{idle:[4],walk:[1,3],prepare:[7,6],attack:[2,5],recover:[0,1]}}
}}}}},frame:{name:0},setFrame(n){this.frame.name=n}};
const mapped=new BossMotion(dynamic);
for(const [phase,elapsed,expected] of [['prepare',0,7],['prepare',900,6],['attack',0,2],['attack',180,5],['recover',0,0],['recover',900,1]]){
  mapped.update(37,phase,elapsed,phase==='attack'?200:1000);
  assert.equal(dynamic.frame.name,expected);
}
