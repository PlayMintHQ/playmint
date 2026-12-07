import test from 'node:test';
import assert from 'node:assert/strict';
import {findAtlasSubjects,requestedAtlasPickup,parseAtlasRows,chooseAtlasRow,rankSceneryRows,validateAtlasManifest,attachAtlasPickup} from '../src/game/assetPipeline/fullPixelAtlas.js';
import {generateSoundSamples,canSynthesizeCue,renderGeneratedAudio} from '../src/game/audio/proceduralFallback.js';
const index={'crystal shard':{},'crystal':{},'apple':{},'mushroom':{},'coin':{}};
test('atlas subject search supports exact and translated terms, pickup only when explicit',()=>{
 assert.equal(findAtlasSubjects(index,'cristal')[0],'crystal');
 assert.deepEqual(requestedAtlasPickup(index,'a samurai collects purple crystal shards in a forest'),{subject:'crystal shard',modifiers:['purple']});
 assert.deepEqual(requestedAtlasPickup(index,'un samourai ramasse des pommes rouges dans une forêt'),{subject:'apple',modifiers:['red']});
 assert.equal(requestedAtlasPickup(index,'a purple crystal forest'),null);
 assert.equal(requestedAtlasPickup(index,'without collecting coins'),null);
});
function row(id,caption,opaque=80){
 const enc=new TextEncoder().encode(caption),b=new Uint8Array(518+enc.length),d=new DataView(b.buffer);d.setUint32(0,id,true);d.setUint16(4,enc.length,true);
 for(let i=0;i<opaque;i++)d.setUint16(6+i*2,100,true);b.set(enc,518);return b;
}
test('atlas decoder validates bounds, and requested caption modifiers never become random substitutions',()=>{
 const rows=parseAtlasRows(row(42,'purple crystal shard'),1);
 assert.equal(rows[0].id,42);assert.equal(rows[0].opaque,80);
 assert.equal(chooseAtlasRow(rows,{subject:'crystal shard',modifiers:['purple']}).id,42);
 assert.equal(chooseAtlasRow(rows,{subject:'crystal shard',modifiers:['blue']}),null);
 assert.equal(chooseAtlasRow(parseAtlasRows(row(1,'purple crystal',1),1),{subject:'crystal',modifiers:['purple']}),null);
 assert.throws(()=>parseAtlasRows(row(42,'crystal').subarray(0,517),1),/Truncated/);
 assert.throws(()=>validateAtlasManifest({rows:1409404}),/Invalid/);
});
test('scenery ranking considers all variants, including late matches, and rejects unreadable rows',()=>{
 const rows=Array.from({length:250},(_,i)=>({id:i,caption:'castle with stone walls',max:100,opaque:80}));
 rows.push({id:250,caption:'castle in golden sunset',max:100,opaque:80},{id:251,caption:'castle in golden sunset',max:100,opaque:2});
 const ranked=rankSceneryRows(rows,'castle','castle in golden sunset');
 assert.equal(ranked[0].id,250);
 assert.equal(ranked.length,251);
 assert.ok(!ranked.some(r=>r.id===251));
 assert.deepEqual(ranked,rankSceneryRows(rows,'castle','castle in golden sunset'));
});
test('atlas never changes illustrated or cinematic worlds',async()=>{
 for(const family of ['illustrated','cinematic']){
  const c={artFamily:family,catalogWorldPreview:'x',gameType:'runner',preloadedImages:{collectible:{width:64,height:64}}};
  assert.equal(await attachAtlasPickup(c,'collect apples',{enabled:true,fetcher:()=>{throw Error('must not fetch')}}),c);
 }
});
test('original sound fallback produces bounded finite audio with contextual variations and no external provider',()=>{
 const a={family:'retro',theme:'forest',mode:'runner',seed:'test'},b={...a,theme:'ice'};
 for(const [kind,cue] of [['effect','footstep'],['effect','pickup'],['effect','questShot'],['effect','enemyDamage'],['effect','victory'],['ambience',''],['music','']]){
  const x=generateSoundSamples(kind,cue,a);
  assert.ok(x.samples.length>0&&x.samples.length<=8*22050);
  assert.ok(x.samples.every(v=>Number.isFinite(v)&&Math.abs(v)<=.8));
  assert.ok(x.samples.some(v=>Math.abs(v)>.001));
  assert.deepEqual(x,generateSoundSamples(kind,cue,a));
  assert.ok(x.samples[0]===0); // IEEE-754 signed zero is still silence.
 }
 assert.notDeepEqual(generateSoundSamples('effect','footstep',a),generateSoundSamples('effect','footstep',b));
 assert.notDeepEqual(generateSoundSamples('effect','footstep',a,0),generateSoundSamples('effect','footstep',a,1));
 assert.equal(canSynthesizeCue('unknown'),false);assert.equal(generateSoundSamples('effect','unknown',a),null);
 const mock={createBuffer:(channels,length,rate)=>{const samples=new Float32Array(length);return {duration:length/rate,getChannelData:()=>samples};}};
 assert.ok(renderGeneratedAudio(mock,'effect','footstep',a).getChannelData(0).some(v=>v!==0));
});
