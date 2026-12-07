import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {EXPANDED_WORLD_EXAMPLES,selectExpandedWorld,validateExpandedBundle,generateExpandedWorld} from '../src/game/assetPipeline/expandedWorlds.js';
import {hybridRoute,generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {universalWorldSlots} from '../src/game/assetPipeline/universalWorldContract.js';
import {selectSourceAudio,sourceAudioUrl,audioContextFor,sourceAudioPool} from '../src/game/audio/sourceAudioLibrary.js';
const getBundle=id=>JSON.parse(readFileSync(new URL('../public/assets/expanded-worlds/'+id+'.json',import.meta.url)));
test('twelve expanded configurations route without paid generation, exact mode and family retained',async()=>{
 assert.equal(EXPANDED_WORLD_EXAMPLES.length,12);
 for(const e of EXPANDED_WORLD_EXAMPLES){
  const cfg={gameType:e.gameType,artFamilyChoice:e.family};
  const w=selectExpandedWorld(cfg,e.prompt);assert.equal(w?.id,e.world,e.prompt);
  assert.equal(hybridRoute(cfg,e.prompt,{native:true,offlinePremium:true,aiEnabled:false}).route,'expanded');
  const bundle=validateExpandedBundle(getBundle(w.id),w);
  for(const r of Object.values(bundle.records)){
   const b=Buffer.from(r.png,'base64');assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256);assert.equal(b.readUInt32BE(16),r.width);assert.equal(b.readUInt32BE(20),r.height);
  }
  const slots=Object.fromEntries(universalWorldSlots(e.gameType,e.family).map(s=>[s,{width:64,height:64}]));
  const final=await generateExpandedWorld(cfg,e.prompt,{load:async()=>({preloadedImages:slots,assetMeta:{slots:{},catalogWorld:{status:'candidate-not-approved'}}}),loadEnvironment:async()=>bundle,decoder:async r=>({width:r.width,height:r.height}),detail:async c=>c});
  assert.equal(final.gameType,e.gameType);assert.equal(final.artFamily,e.family);assert.equal(final.assetMeta.expandedWorld.id,e.world);assert.equal(final.sourcePrompt,e.prompt);assert.equal(final.preloadedImages.player,slots.player);assert.notEqual(final.preloadedImages.background_far,slots.background_far);assert.equal(final.assetMeta.cost.imageCalls,0);
 }
});
test('expanded route rejects unsupported actor or setting and can be disabled',async()=>{
 assert.equal(selectExpandedWorld({gameType:'runner',artFamilyChoice:'cinematic'},'Tokyo cyberpunk city'),null);
 assert.equal(selectExpandedWorld({gameType:'runner',artFamilyChoice:'retro'},'a knight in a snowy forest'),null);
 assert.equal(hybridRoute({gameType:'runner',artFamilyChoice:'illustrated'},'a knight in a dungeon',{offlinePremium:false}).route,'unavailable');
 let calls=0;
 const r=await generateHybridCreator({gameType:'runner',artFamilyChoice:'cinematic'},'a robot in a neon city',{offlinePremium:true,generateExpanded:async()=>{calls++;return {expanded:true}},generateHybrid:async()=>{throw Error('paid')}});
 assert.deepEqual(r,{expanded:true});assert.equal(calls,1);
});
test('source audio never crosses visual family, incompatible mood or gameplay cue',()=>{
 const make=(i,family,kind,themes=[],modes=[],cues=[])=>{const h=i.toString(16).padStart(64,'0');return {id:h.slice(40),file:h.slice(0,24)+'.ogg',sha256:h,bytes:500,license:'CC0-1.0',family,kind,themes,modes,cues};};
 const r=make(1,'retro','effect',[],[],['jump']),f=make(2,'cinematic','effect',[],[],['arenaShot']),m=make(3,'illustrated','music',['ice'],['runner']),a=make(4,'any','ambience',['ice']);
 const all=[r,f,m,a];
 const ctx={family:'retro',theme:'ice',mode:'runner',seed:'snow'};
 assert.equal(selectSourceAudio(all,ctx,'effect','jump'),r);
 assert.equal(selectSourceAudio(all,ctx,'effect','arenaShot'),null);
 assert.equal(selectSourceAudio(all,ctx,'music'),null);
 assert.equal(selectSourceAudio(all,ctx,'ambience'),a);
 assert.equal(selectSourceAudio(all,{...ctx,family:'illustrated'},'music'),m);
 assert.equal(selectSourceAudio(all,{...ctx,family:'illustrated',mode:'shooter'},'music'),null);
 assert.equal(sourceAudioUrl({...r,file:'../bad.ogg'}),null);
 assert.equal(audioContextFor({gameType:'runner'}),null);
});
test('imported audio files match manifest hashes and source records when available',()=>{
 const dir=new URL('../public/assets/audio-library/',import.meta.url);
 const manifest=new URL('manifest.json',dir);
 if(!existsSync(manifest))return;
 const data=JSON.parse(readFileSync(manifest));assert.equal(data.version,1);const seen=new Set();
 for(const r of data.records){assert.ok(!seen.has(r.sha256));seen.add(r.sha256);assert.equal(r.license,'CC0-1.0');assert.ok(sourceAudioUrl(r));const b=readFileSync(new URL(r.file,dir));assert.equal(b.length,r.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256);}
});

test('gameplay music rotates compatible tracks without title or ending cues',()=>{
 const make=(i,member,mode='platformer',family='retro')=>{const h=i.toString(16).padStart(64,'0');return {id:h.slice(40),file:h.slice(0,24)+'.ogg',sha256:h,bytes:500,license:'CC0-1.0',family,kind:'music',member,modes:[mode],themes:[]};};
 const records=[make(1,'Level 1.ogg'),make(2,'Level 2.ogg'),make(3,'Level 3.ogg'),make(4,'Title Screen.wav'),make(5,'Ending.wav'),make(6,'Urgent.ogg','shooter','cinematic')];
 const context={family:'retro',theme:'forest',mode:'platformer',seed:'castle'};
 const pool=sourceAudioPool(records,context,'music');
 assert.equal(pool.length,3);
 const chosen=[0,1,2].map(i=>selectSourceAudio(records,context,'music','',i).id);
 assert.equal(new Set(chosen).size,3);
 assert.equal(selectSourceAudio(records,context,'music','',3).id,chosen[0]);
 assert.equal(selectSourceAudio(records,{...context,mode:'shooter',family:'cinematic'},'music').member,'Urgent.ogg');
});
