import test from 'node:test';
import assert from 'node:assert/strict';
import {requiredActorStages,runRequiredActorStages} from '../src/game/assetPipeline/actorStages.js';
import {recoverJsonRequest,recoveryKeyInput,recoveryEligible} from '../src/game/assetPipeline/requestRecovery.js';

test('actor validation happens before other queued assets in all existing modes',async()=>{
 for(const mode of ['runner','platformer','shooter']){
  const queue=['floor','__props_grid__','player','cover','loot_chest',...(mode==='shooter'?[]:['player_sheet']),...(mode==='runner'?[]:['enemy','boss'])];
  const calls=[];
  await runRequiredActorStages({mode,queue,runSlot:async s=>calls.push(s),validate:async s=>calls.push('verify:'+s.role)});
  assert.deepEqual(queue,['floor','__props_grid__','cover','loot_chest']);
  assert.deepEqual(calls,requiredActorStages(mode).flatMap(s=>[...s.slots,'verify:'+s.role]));
 }
});
test('actor rejection stops all subsequent actor and scenery work without silently downgrading',async()=>{
 const queue=['loot_chest','enemy','boss','player','player_sheet','floor'];
 const calls=[];
 const rejection=Object.assign(new Error('Provider refused'),{kind:'safety'});
 await assert.rejects(runRequiredActorStages({mode:'platformer',queue,runSlot:async s=>calls.push(s),validate:async()=>{throw rejection;}}),e=>e===rejection);
 assert.deepEqual(calls,['player','player_sheet']);
 assert.deepEqual(queue,['loot_chest','enemy','boss','floor']);
});
test('cached actor still goes through validation; cancellation prevents subsequent scheduling',async()=>{
 const calls=[],queue=['floor','enemy','boss'];
 let cancelled=false;
 await assert.rejects(runRequiredActorStages({mode:'shooter',queue,runSlot:async s=>calls.push(s),validate:async s=>{calls.push(s.role);cancelled=true;},cancelled:()=>cancelled}),e=>e.cancelled);
 assert.deepEqual(calls,['player']);
 assert.deepEqual(queue,['floor','enemy','boss']);
 assert.deepEqual(requiredActorStages('rpg-lite'),[]);
});
test('exact QA response recovery does not share results across images or sessions',()=>{
 assert.equal(recoverJsonRequest('qa:player','image',true),true);
 assert.equal(recoverJsonRequest('qa:player','image',false),false);
 assert.equal(recoverJsonRequest('other','image',true),false);
 assert.equal(recoverJsonRequest('design',null),true);
 assert.notEqual(recoveryKeyInput('scope',{image:'a'}),recoveryKeyInput('scope',{image:'b'}));
 assert.notEqual(recoveryKeyInput('scopeA',{image:'a'}),recoveryKeyInput('scopeB',{image:'a'}));
 assert.equal(recoveryEligible({run:'old',expires:1000,uses:0,value:null},'new',500),false);
});

import {pixelAvailability,isPixelLabCreditRefusal,motionRoute} from '../src/game/assetPipeline/motionRoute.js';
import {runClipBatch} from '../src/game/assetPipeline/clipBatch.js';
const insufficient=()=>Object.assign(Error('Insufficient credits'),{kind:'billing',provider:'pixellab',providerStatus:402,beforeAcceptance:true});
test('confirmed PixelLab credit refusal switches all later actor slots to the existing FLUX sheet route',()=>{
 for(const mode of ['runner','platformer','shooter']){
  const p=pixelAvailability(true);
  assert.equal(motionRoute({cloudflarePreview:true,pixelActors:p.active()}),'native-clips');
  assert.equal(p.onRefusal(insufficient()),true);
  assert.equal(p.active(),false);
  assert.equal(motionRoute({cloudflarePreview:true,pixelActors:p.active()}),'sheet');
  assert.equal(p.onRefusal(insufficient()),false);
 }
});
test('no provider fallback on moderation, ambiguous failures or application budget',()=>{
 const p=pixelAvailability(true);
 for(const kind of ['safety','network','timeout','bad-output','auth','budget-limit','quota','billing']){
  assert.equal(p.onRefusal({kind}),false);
  assert.equal(p.active(),true);
 }
 assert.equal(isPixelLabCreditRefusal({...insufficient(),beforeAcceptance:false}),false);
 assert.equal(isPixelLabCreditRefusal({...insufficient(),kind:'safety'}),false);
 assert.equal(isPixelLabCreditRefusal({...insufficient(),cancelled:true}),false);
 assert.equal(pixelAvailability(false).onRefusal(insufficient()),false);
});
test('concurrent animation moderation takes precedence over a PixelLab credit refusal',async()=>{
 const denied=Object.assign(Error('Declined'),{kind:'safety'});
 await assert.rejects(runClipBatch([{name:'run',run:async()=>{throw insufficient();}},{name:'jump',run:async()=>{throw denied;}}]),e=>e===denied);
});

import {nativeMotionPlan} from '../src/game/assetPipeline/motionPhaseSelection.js';
import {verifiedLocomotionFrame,actionPose} from '../src/game/visualQuality/worldQuality.js';
import {fullSceneSubject} from '../src/game/visualQuality/promptWorldBrief.js';
import {preparedSourcePlan} from '../src/game/assetPipeline/preparedSourcePlan.js';
test('native motion plans remove redundant paid walk/run requests but keep jump, attack and hurt contracts',()=>{
 assert.equal(nativeMotionPlan('runner','player').baseGait,'run');
 assert.equal(nativeMotionPlan('platformer','player').baseGait,'walk');
 assert.deepEqual(nativeMotionPlan('platformer','player').actionClips,['attack','hurt']);
 for(const role of ['enemy','boss'])assert.deepEqual(nativeMotionPlan('platformer',role).actionClips,['walk','attack','hurt']);
 for(const role of ['player','enemy','boss'])assert.deepEqual(nativeMotionPlan('shooter',role).actionClips,['run','attack','hurt']);
});
test('verified actor movement advances actual authored frames; attack progresses through all three poses',()=>{
 const f={cols:4,rows:4,runFrameCount:8,idleFrameIndex:8,clips:{walk:[0,1,2,3,4,5,6,7],attack:[10,11,12]}};
 assert.equal(verifiedLocomotionFrame(f,0,{walking:true}),0);
 assert.notEqual(verifiedLocomotionFrame(f,250,{walking:true}),0);
 assert.notEqual(verifiedLocomotionFrame(f,250,{walking:true}),verifiedLocomotionFrame(f,250,{walking:false}));
 for(const [elapsed,frame] of [[0,10],[160,11],[320,12]])assert.equal(actionPose(f,{attackElapsed:elapsed,attackDuration:420}).frame,frame);
 assert.equal(actionPose(f,{attackElapsed:420,attackDuration:420}).frame,8);
 assert.equal(verifiedLocomotionFrame({cols:1,rows:1,runFrameCount:1},0),null);
});
test('free side-view creation requires a real scene rather than a prepared atlas composite, while retaining compatible props',()=>{
 const config={gameType:'platformer',artFamily:'retro'},prompt='Ancient Egyptian world';
 const image={width:64,height:64},slot={provider:'catalog',family:'retro',view:'side',width:64,height:64,medium:'atlas-composite-preview',sources:['test']};
 const prepared={mode:'platformer',family:'retro',prompt,commerciallyApproved:false,ready:['background_far','floor'],preloadedImages:{background_far:image,floor:image},meta:{background_far:slot,floor:slot}};
 const result=preparedSourcePlan(prepared,config,prompt,['background_far','floor'],{requireFullScene:true});
 assert.deepEqual(result.reused,['floor']);assert.deepEqual(result.missing,['background_far']);
 for(const p of ['Ancient Egyptian world','Kyoto in spring','a mountain village','floating islands in a fantasy sky']){
  const subject=fullSceneSubject('landscape',p);assert.ok(subject.includes(p));assert.match(subject,/continuous, grounded environment/);assert.match(subject,/no floating icons/);
 }
});

import {fastActorPlan,atlasOrientationPlan,fastMotionReady} from '../src/game/assetPipeline/fastActorAtlas.js';
import {runParallelActorStages} from '../src/game/assetPipeline/actorStages.js';
test('one combined atlas preserves playable motion contracts in all three modes',()=>{
 for(const mode of ['runner','platformer','shooter'])for(const {role} of requiredActorStages(mode)){
  const p=fastActorPlan(mode,role),f=p.frames;
  assert.ok(f.runFrameCount>=5);assert.ok(f.idleFrameIndex>=f.runFrameCount);
  if(mode!=='runner'){assert.equal(f.clips.attack.length,3);assert.equal(f.clips.hurt.length,2);}
  if(mode!=='shooter'&&role==='player')assert.ok(f.jumpFrameIndex>=f.runFrameCount);
  assert.equal(p.overhead,mode==='shooter');
  assert.equal(fastMotionReady({motionVerified:true,frames:f,actionMotionVerified:true},mode),false);
  assert.equal(fastMotionReady({orientationVerified:true,motionVerified:true,frames:f,actionMotionVerified:true},mode),true);
 }
});
test('atlas orientation is checked cell by cell, rejects ambiguity or inverted pose and corrects known left/east',()=>{
 const p=fastActorPlan('platformer','player'),orientations=Array(12).fill('right');orientations[3]='left';
 const qa={sameCharacter:true,correctActions:true,orientations};
 assert.equal(atlasOrientationPlan(qa,p)[3],'mirror');
 assert.equal(atlasOrientationPlan({...qa,orientations:orientations.map((s,i)=>i===4?'invalid':s)},p),null);
 assert.equal(atlasOrientationPlan({...qa,orientations:['right']},p),null);
 assert.equal(atlasOrientationPlan({...qa,correctActions:false},p),null);
 assert.deepEqual(atlasOrientationPlan({...qa,orientations:Array(12).fill('up')},fastActorPlan('shooter','player')),Array(12).fill(1));
});
test('two actor lanes keep per-role dependencies, finish all roles and never exceed two in flight',async()=>{
 const q=['player','player_sheet','enemy','boss'],order=[];let active=0,peak=0;
 await runParallelActorStages({mode:'platformer',queue:q,runSlot:async s=>{active++;peak=Math.max(peak,active);order.push(s);await Promise.resolve();active--;},validate:async s=>{assert.ok(order.includes(s.role));if(s.role==='player')assert.ok(order.includes('player_sheet'));order.push('verify:'+s.role);}});
 assert.equal(q.length,0);assert.equal(peak,2);assert.ok(order.indexOf('enemy')<order.indexOf('verify:player'));assert.equal(order.filter(s=>s.startsWith('verify:')).length,3);
});
test('parallel actor failure prevents dispatch of further stages and preserves original error',async()=>{
 const rejection=Object.assign(Error('Provider declined'),{kind:'safety'});let failed=false;const order=[];
 await assert.rejects(runParallelActorStages({mode:'platformer',queue:['player','player_sheet','enemy','boss'],runSlot:async s=>{order.push(s);if(s==='player')throw rejection;await Promise.resolve();},validate:async()=>{},onFailure:()=>{failed=true;}}),e=>e===rejection);
 assert.equal(failed,true);assert.ok(!order.includes('boss'));
});

import {ensureActorReferences} from '../src/game/assetPipeline/actorStages.js';
test('sheet-only side-view queue creates hero reference before combined motion, with no duplicate calls for cached references',async()=>{
 for(const mode of ['runner','platformer']){
  const base=['background_far','player_sheet',...(mode==='platformer'?['enemy','boss']:[])];
  const queue=ensureActorReferences(mode,base,{});assert.equal(queue.filter(s=>s==='player').length,1);
  const generated=new Set();await runParallelActorStages({mode,queue,runSlot:async s=>generated.add(s),validate:async stage=>assert.ok(generated.has(stage.role))});
  assert.ok(generated.has('player'));assert.deepEqual(queue,['background_far']);
  assert.ok(!ensureActorReferences(mode,base,{player:{}}).includes('player'));
 }
 assert.deepEqual(ensureActorReferences('shooter',['player','enemy','boss']),['player','enemy','boss']);
});

import {runWorldWorkers} from '../src/game/assetPipeline/worldWorkers.js';
test('world worker keeps provider safety error when concurrent scene stops before actor lane settles',async()=>{
 const denied=Object.assign(Error('Provider declined'),{kind:'safety',slot:'player_motion'});
 let root,release;const ready=new Promise(r=>release=r);let later=false;
 await assert.rejects(runWorldWorkers({queue:['player','enemy','floor','platform'],actorSlots:['player','enemy'],actorConcurrency:2,runActors:async(q,stopped,fail)=>{fail(denied);release();await Promise.resolve();throw denied;},runScene:async slot=>{if(slot==='platform')later=true;await ready;throw Object.assign(Error('Generation cancelled'),{cancelled:true});},onFailure:e=>{root=e;}}),e=>e===denied);
 assert.equal(root,denied);assert.equal(later,false);
});
test('genuine cancellation still propagates without misclassifying as provider failure',async()=>{
 await assert.rejects(runWorldWorkers({queue:[],actorSlots:[],runActors:async()=>{},runScene:async()=>{},shouldStop:()=>true}),e=>e.cancelled===true);
});

import {reusableVerifiedAtlas,verifiedMotionPack} from '../src/game/assetPipeline/fastActorAtlas.js';
test('cached actor must have verified view, actual image geometry and distinct required frame indices',()=>{
 for(const mode of ['runner','platformer','shooter']){
  const roles=requiredActorStages(mode).map(s=>s.role),images={},meta={};
  for(const role of roles){
   const f={...fastActorPlan(mode,role).frames,frameWidth:64,frameHeight:64};
   const m={frames:f,motionVerified:true,orientationVerified:true,actionMotionVerified:true,motionView:mode==='shooter'?'topdown':'side'};
   const im={width:64*f.cols,height:64*f.rows};images[role]=im;meta[role]=m;
   assert.equal(reusableVerifiedAtlas(m,mode,role,im),true);
   assert.equal(reusableVerifiedAtlas({...m,motionView:'wrong'},mode,role,im),false);
   assert.equal(reusableVerifiedAtlas(m,mode,role,{...im,width:1}),false);
   assert.equal(reusableVerifiedAtlas({...m,orientationVerified:false},mode,role,im),false);
   if(mode!=='runner')assert.equal(reusableVerifiedAtlas({...m,frames:{...f,clips:{...f.clips,attack:[7,7,7]}}},mode,role,im),false);
  }
  assert.equal(verifiedMotionPack(mode,images,meta),true);
  assert.equal(verifiedMotionPack(mode,{...images,player:null},meta),false);
 }
});

import {localRigEligible,localRigPoses,rigPoseContract} from '../src/game/assetPipeline/localRigPlan.js';
test('local rig is selected upfront only for explicitly compatible unarmed side-view actors',()=>{
 for(const family of ['retro','illustrated','cinematic'])for(const mode of ['runner','platformer'])assert.equal(localRigEligible({mode,family,subject:'unarmed adult human athlete in blue clothes'}),true);
 const a={mode:'platformer',family:'retro',subject:'unarmed adult human'};
 for(const subject of ['human knight with sword','fox','unarmed humanoid with wings','human','unarmed human with shield','unarmed humanoid with a cape'])assert.equal(localRigEligible({...a,subject}),false);
 assert.equal(localRigEligible({...a,mode:'shooter'}),false);
 assert.equal(localRigEligible({...a,worldPrompt:'a sword and shield adventure'}),false);
});
test('local rig generates all required distinct poses with opposing limbs and no inverted torso',()=>{
 for(const mode of ['runner','platformer'])for(const {role} of requiredActorStages(mode)){
  const plan=fastActorPlan(mode,role),poses=localRigPoses(mode,plan);
  assert.ok(rigPoseContract(poses,plan));
  assert.equal(poses.length,plan.frames.cols*plan.frames.rows);
  assert.equal(rigPoseContract(poses.map((p,i)=>i===0?{...p,lean:180}:p),plan),false);
  assert.equal(rigPoseContract(poses.map(()=>poses[0]),plan),false);
  if(mode==='platformer'){assert.ok(poses[plan.frames.attackFrameIndex].nearArm>80);assert.ok(poses[plan.frames.hurtFrameIndex].lean<0);}
 }
 assert.equal(localRigPoses('shooter',fastActorPlan('shooter','player')),null);
});

test('original explicit player morphology survives a designer paraphrase, without selecting enemy rigs',()=>{
 const input={mode:'runner',family:'retro',subject:'athlete in blue sportswear',worldPrompt:'An unarmed adult human athlete runs through a sunny park'};
 assert.equal(localRigEligible({...input,role:'player'}),true);
 assert.equal(localRigEligible({...input,role:'enemy'}),false);
 assert.equal(localRigEligible({...input,role:'player',subject:'fox in blue sportswear'}),false);
 assert.equal(localRigEligible({...input,role:'player',worldPrompt:'An adult human runs through a sunny park'}),false);
});

import {RIG_GRID,RIG_ORDER,gridRigPrompt,rigPartGeometry,rigCellIssue,actorLaneCount} from '../src/game/assetPipeline/rigGridPolicy.js';
test('articulated grid has six explicitly ordered pieces and preserves proportions',()=>{
 assert.equal(RIG_GRID.cols*RIG_GRID.rows,RIG_ORDER.length);
 assert.match(gridRigPrompt('green'),/#00FF00/);
 assert.match(gridRigPrompt('magenta'),/three columns by two rows/);
 const sizes=[[20,22],[28,35],[9,20],[9,20],[12,26],[14,25]];
 const parts=Object.fromEntries(RIG_ORDER.map((k,i)=>[k,{width:sizes[i][0],height:sizes[i][1]}]));
 assert.equal(rigPartGeometry(parts),null);
 assert.equal(rigPartGeometry({...parts,shin:{width:90,height:10}}),'limb-proportions');
 assert.equal(rigPartGeometry({...parts,head:null}),'missing-or-empty-part');
});
test('rig cells reject significant duplicate limbs, clipping and background residue',()=>{
 const good={bounds:{minX:10,minY:10,maxX:30,maxY:50},width:64,height:64,componentAreas:[450,2]};
 assert.equal(rigCellIssue(good),null);
 assert.equal(rigCellIssue({...good,componentAreas:[450,120]}),'multiple-parts');
 assert.equal(rigCellIssue({...good,bounds:{...good.bounds,minX:0}}),'clipped');
 assert.equal(rigCellIssue({...good,residue:.2}),'background');
 assert.equal(rigCellIssue({...good,bounds:null}),'empty');
});
test('runner uses one actor lane so two of three workers can process independent world artwork',()=>{
 assert.equal(actorLaneCount('runner',true),1);assert.equal(actorLaneCount('platformer',true),2);assert.equal(actorLaneCount('shooter',true),2);assert.equal(actorLaneCount('platformer',false),1);
});

import {directRigActor} from '../src/game/assetPipeline/localRigPlan.js';
import {motionFailureDiagnostic} from '../src/game/assetPipeline/generationErrors.js';
test('direct rig route is chosen before the first image, only for a fresh compatible actor',()=>{
 const o={mode:'runner',family:'retro',role:'player',subject:'unarmed adult human in green tracksuit'};
 assert.equal(directRigActor(o,null),true);assert.equal(directRigActor(o,{}),false);assert.equal(directRigActor({...o,mode:'shooter'},null),false);
 assert.equal(directRigActor({...o,subject:'unarmed humanoid with wings'},null),false);
 const direct=gridRigPrompt('magenta',{direct:true,subject:o.subject,style:'16-bit pixel art'});
 assert.ok(direct.includes(o.subject));assert.ok(direct.includes('16-bit pixel art'));assert.ok(!direct.includes('Image 1'));assert.ok(gridRigPrompt('green').includes('Image 1'));
});
test('rig failure diagnostics retain only known stage, slot and issue across error wrappers',()=>{
 const cause=Object.assign(Error('Articulated component rejected: shin:multiple-parts'),{motionStage:'rig-parts',slot:'player_motion'});
 assert.deepEqual(motionFailureDiagnostic(Error('cache error',{cause})),{stage:'rig-parts',slot:'player_motion',issue:'shin:multiple-parts'});
 assert.equal(motionFailureDiagnostic(Object.assign(Error('secret'),{motionStage:'not-approved'})),null);
});

import {locateRigComponents} from '../src/game/assetPipeline/rigGridPolicy.js';
test('whole-sheet extraction preserves complete limbs crossing virtual grid lines',()=>{
 const w=300,h=200,data=new Uint8ClampedArray(w*h*4);
 const rect=(x,y,a,b)=>{for(let j=y;j<y+b;j++)for(let i=x;i<x+a;i++)data[(j*w+i)*4+3]=255;};
 // lower forearm crosses the nominal x=100 cell border, but is isolated.
 rect(35,12,24,28);rect(130,10,40,43);rect(235,16,12,30);
 rect(94,120,14,32);rect(150,115,16,35);rect(230,110,19,40);
 const r=locateRigComponents(data,w,h);
 assert.equal(r.issue,null);assert.equal(r.parts.length,6);assert.equal(r.parts[3].minX,94);assert.equal(r.parts[3].maxX,107);
 rect(10,180,4,4);assert.equal(locateRigComponents(data,w,h).issue,'grid-count');
});
test('whole-sheet extraction rejects actual edge clipping or ambiguous rows',()=>{
 const w=300,h=200;
 const make=(x,y)=>{const a=new Uint8ClampedArray(w*h*4);for(const [l,t,b,d] of [[35,12,24,28],[130,10,40,43],[235,16,12,30],[x,y,14,32],[150,115,16,35],[230,110,19,40]])for(let j=t;j<t+d;j++)for(let i=l;i<l+b;i++)a[(j*w+i)*4+3]=255;return a;};
 assert.equal(locateRigComponents(make(0,120),w,h).issue,'outer-edge-clipped');
 assert.equal(locateRigComponents(make(94,40),w,h).issue,'ambiguous-layout');
});

import {guidedRigGeometry} from '../src/game/assetPipeline/rigGridPolicy.js';
test('guide-driven actor request follows single-segment silhouettes, not whole character poses',()=>{
 const s=gridRigPrompt('magenta',{direct:true,guide:true,subject:'adult human in green tracksuit',style:'pixel art'});
 assert.match(s,/Image 1 is only a geometry template/);
 assert.match(s,/head without torso/);assert.match(s,/upper arm stops at elbow/);
 assert.match(s,/Never draw busts/);assert.match(s,/green tracksuit/);
});
test('geometry rejects the real full-bust/full-leg dimensions previously accepted by the basic rig gate',()=>{
 const wrong=Object.fromEntries(RIG_ORDER.map((k,i)=>[k,{width:[153,246,182,135,115,108][i],height:[269,274,274,313,317,314][i]}]));
 assert.equal(rigPartGeometry(wrong),null);assert.equal(guidedRigGeometry(wrong),'guide-proportions');
 const good=Object.fromEntries(RIG_ORDER.map((k,i)=>[k,{width:[20,28,9,9,12,14][i],height:[22,35,20,20,26,25][i]}]));
 assert.equal(guidedRigGeometry(good),null);
});

import {nativeRunnerPilot,nativeRunnerAtlas} from '../src/game/assetPipeline/motionRoute.js';
test('native Runner pilot requires configured Retro PixelLab and never selects other modes or styles',()=>{
 const o={fastActors:true,pixelActors:true,mode:'runner',family:'retro'};
 assert.equal(nativeRunnerPilot(o),true);
 for(const p of [{pixelActors:false},{fastActors:false},{mode:'platformer'},{mode:'shooter'},{family:'illustrated'},{family:'cinematic'}])assert.equal(nativeRunnerPilot({...o,...p}),false);
});
test('native Runner atlas uses only delivered frames, preserving chronological order and required jump',()=>{
 const run=Array.from({length:8},(_,i)=>({id:'run'+i})),jump=Array.from({length:4},(_,i)=>({id:'jump'+i})),idle={id:'idle'};
 const cells=nativeRunnerAtlas(run,jump,idle);
 assert.deepEqual(cells.map(x=>x.id),['run0','run1','run2','run4','run5','run6','idle','jump2']);
 assert.equal(nativeRunnerAtlas(run.slice(1),jump,idle),null);
 assert.equal(nativeRunnerAtlas(run,jump.slice(1),idle),null);
 assert.equal(nativeRunnerAtlas(run,jump,null),null);
});

import {nativeActorBaseProvider} from '../src/game/assetPipeline/motionRoute.js';
test('native Runner pilot separates faster base image from native clip provider before dispatch',()=>{
 const o={nativeRunner:true,pixelAvailable:true,slot:'player'};
 assert.equal(nativeActorBaseProvider(o),'configured-image');
 assert.equal(nativeActorBaseProvider({...o,nativeRunner:false}),'pixellab');
 assert.equal(nativeActorBaseProvider({...o,slot:'enemy'}),'pixellab');
 assert.equal(nativeActorBaseProvider({...o,slot:'floor'}),'configured-image');
 assert.equal(nativeActorBaseProvider({...o,pixelAvailable:false,nativeRunner:false}),'configured-image');
 assert.equal(nativeRunnerPilot({fastActors:true,pixelActors:true,mode:'runner',family:'retro'}),true);
});

import {nativeRunnerCheckpointKey,verifiedRunnerCheckpoint} from '../src/game/assetPipeline/fastActorAtlas.js';
test('exact verified Runner checkpoint includes all semantic, visual and route inputs',()=>{
 const o={mode:'runner',family:'retro',role:'player',route:'native-runner-v1',revision:20261209,creationPrompt:'runner in green in a park',subject:'green runner',artPrompt:'right-facing pixel art',worldReference:'data:image/jpeg;base64,A',seed:123,libraryReference:null,modelOverride:null};
 const key=nativeRunnerCheckpointKey(o);assert.ok(key);
 for(const [k,v] of Object.entries({creationPrompt:'runner in blue',subject:'blue runner',artPrompt:'other art',worldReference:'data:image/jpeg;base64,B',seed:124,revision:20261210,modelOverride:'other-model',libraryReference:'data:image/png;base64,X'}))assert.notDeepEqual(nativeRunnerCheckpointKey({...o,[k]:v}),key);
 for(const p of [{mode:'platformer'},{family:'illustrated'},{role:'enemy'},{route:'sheet'},{subject:''},{worldReference:null}])assert.equal(nativeRunnerCheckpointKey({...o,...p}),null);
});
test('checkpoint requires the exact native route, verified requested character, and real atlas geometry',()=>{
 const revision=20261209,image={width:512,height:256};
 const meta={provider:'pixellab',motionRoute:'native-runner-v1',motionView:'side',requestedActorVerified:true,orientationVerified:true,motionVerified:true,visualQuality:{status:'pass'},frames:{cols:4,rows:2,frameWidth:128,frameHeight:128,runFrameCount:6,idleFrameIndex:6,jumpFrameIndex:7}};
 const value={revision,dataUrl:'data:image/png;base64,AA',meta};
 assert.equal(verifiedRunnerCheckpoint(value,image,revision),true);
 assert.equal(verifiedRunnerCheckpoint(value,image,revision+1),false);
 assert.equal(verifiedRunnerCheckpoint(value,{width:511,height:256},revision),false);
 for(const patch of [{requestedActorVerified:false},{orientationVerified:false},{provider:'gemini'},{motionRoute:'local-rig-v1'},{visualQuality:{status:'invalid'}}])assert.equal(verifiedRunnerCheckpoint({...value,meta:{...meta,...patch}},image,revision),false);
});

import {splitActorMotionPlan,mergeActorMotionGroups} from '../src/game/assetPipeline/fastActorAtlas.js';
test('split motion groups retain the exact runtime action order for every existing mode',()=>{
 for(const mode of ['runner','platformer','shooter'])for(const role of mode==='runner'?['player']:['player','enemy','boss']){
  const plan=fastActorPlan(mode,role),f=plan.frames,groups=splitActorMotionPlan(plan);
  assert.equal(groups.length,2);
  assert.ok(groups.every(g=>g.poses.length===g.cols*g.rows&&g.poses.length<=6&&g.canvas.width/g.cols===g.canvas.height/g.rows));
  const parts=groups.map(g=>g.poses.map((_,i)=>({id:g.start+i})));
  assert.deepEqual(mergeActorMotionGroups(groups,parts,plan).map(x=>x.id),Array.from({length:f.cols*f.rows},(_,i)=>i));
  const poses=groups.flatMap(g=>g.poses);
  assert.match(poses[f.idleFrameIndex],/idle/);
  if(f.jumpFrameIndex!==undefined)assert.match(poses[f.jumpFrameIndex],/jump/);
  if(mode!=='runner'){assert.match(poses[f.attackFrameIndex],/contact/);assert.match(poses[f.hurtFrameIndex],/recoil/);}
  assert.equal(mergeActorMotionGroups(groups,[parts[0],parts[1].slice(1)],plan),null);
  assert.equal(mergeActorMotionGroups(groups,[parts[0],parts[1].map(()=>null)],plan),null);
 }
});

import {actorReviewIssue,motionRepairInstruction} from '../src/game/assetPipeline/fastActorAtlas.js';
test('actor group review reports identity, orientation and movement failures separately without accepting them',()=>{
 for(const mode of ['runner','platformer','shooter'])for(const {role} of requiredActorStages(mode)){
  const plan=fastActorPlan(mode,role),groups=splitActorMotionPlan(plan);
  for(const g of groups){
   const p={...plan,frames:{cols:g.cols,rows:g.rows}};
   const v={sameCharacter:true,correctActions:true,orientations:Array(g.cols*g.rows).fill('right')};
   assert.equal(actorReviewIssue(v,p),null);
   assert.equal(actorReviewIssue({...v,sameCharacter:false},p),'identity-or-isolation');
   assert.equal(actorReviewIssue({...v,correctActions:false},p),'action-mismatch');
   assert.equal(actorReviewIssue({...v,orientations:[]},p),'orientation-count');
   assert.equal(actorReviewIssue({...v,orientations:Array(g.cols*g.rows).fill('invalid')},p),'invalid-orientation');
   assert.equal(actorReviewIssue(v,p,true),'requested-identity');
   assert.equal(actorReviewIssue(null,p),'missing-verdict');
  }
  assert.match(groups[0].poses[0],/source anatomy/);
 }
});
test('motion repair is restricted to successful but defective artwork; refusal is never a repair reason',()=>{
 for(const k of ['incomplete-group','identity-or-isolation','action-mismatch','invalid-orientation'])assert.ok(motionRepairInstruction(k));
 for(const k of ['safety','billing','quota','timeout','network','missing-verdict','requested-identity'])assert.equal(motionRepairInstruction(k),null);
 assert.deepEqual(motionFailureDiagnostic(Object.assign(Error('review rejected'),{motionStage:'vision-review',motionIssue:'action-mismatch',slot:'enemy_motion'})),{stage:'vision-review',issue:'action-mismatch',slot:'enemy_motion'});
 assert.equal(motionFailureDiagnostic(Object.assign(Error('review rejected'),{motionStage:'vision-review',motionIssue:'raw private message'})).issue,null);
});

import {sideActorReviewIssue} from '../src/game/assetPipeline/fastActorAtlas.js';
test('source actor camera qualification rejects frontal and unverified sprites before motion generation',()=>{
 assert.equal(sideActorReviewIssue(null),'missing-verdict');
 assert.equal(sideActorReviewIssue({facingRight:true,backgroundClean:true}),'missing-verdict');
 assert.equal(sideActorReviewIssue({sideOrientation:'invalid',backgroundClean:true}),'invalid-orientation');
 assert.equal(sideActorReviewIssue({sideOrientation:'right',backgroundClean:false}),'identity-or-isolation');
 for(const sideOrientation of ['left','right','neutral'])assert.equal(sideActorReviewIssue({sideOrientation,backgroundClean:true}),null);
 assert.equal(sideActorReviewIssue({sideOrientation:'up',backgroundClean:true}),'missing-verdict');
});

import {fastActorCheckpointKey,verifiedFastActorCheckpoint} from '../src/game/assetPipeline/fastActorAtlas.js';
import {fastActorMotionRoute} from '../src/game/assetPipeline/localRigPlan.js';
test('runner groups keep the complete gait separate from idle and jump',()=>{
 const groups=splitActorMotionPlan(fastActorPlan('runner','player'),{subject:'unarmed adult human'});
 assert.equal(groups[0].poses.length,6);
 assert.ok(groups[0].poses.every(p=>p.startsWith('locomotion phase')));
 assert.equal(groups[1].start,6);
 assert.deepEqual(groups[1].poses.map(p=>p.includes('idle')?'idle':p.includes('jump')?'jump':'other'),['idle','jump']);
 assert.match(groups[0].poses[0],/near leg forward/);
 assert.match(splitActorMotionPlan(fastActorPlan('runner','player'),{subject:'winged bird'})[0].poses[0],/wings raised/);
 assert.match(splitActorMotionPlan(fastActorPlan('runner','player'),{subject:'wheeled robot'})[0].poses[0],/wheel markings/);
});
test('motion routing is selected before requests and preserves specialist/native and nonhumanoid paths',()=>{
 const options={mode:'runner',family:'illustrated',role:'player',subject:'unarmed adult human in blue tracksuit'};
 assert.equal(fastActorMotionRoute(options),'source-rig-v1');
 assert.equal(fastActorMotionRoute(options,{native:true}),'native-runner-v1');
 for(const subject of ['unarmed wheeled robot','unarmed hovering robot','unarmed human with sword','fox','unarmed human with wings'])assert.equal(fastActorMotionRoute({...options,subject}),'split-atlas-v2');
 assert.equal(fastActorMotionRoute({...options,mode:'shooter'}),'split-atlas-v2');
});
test('exact verified actor checkpoint is bound to source, identity, route, family, model and mode',()=>{
 const source='data:image/png;base64,abc',options={revision:1,mode:'platformer',role:'enemy',family:'illustrated',route:'split-atlas-v2',subject:'clockwork beetle',source};
 const key=fastActorCheckpointKey(options);
 assert.ok(key);
 for(const change of [{source:'data:image/png;base64,other'},{subject:'clockwork bird'},{family:'cinematic'},{mode:'shooter'},{route:'source-rig-v1'},{model:'other'},{revision:2}])assert.notDeepEqual(fastActorCheckpointKey({...options,...change}),key);
 const f={...fastActorPlan(options.mode,options.role).frames,frameWidth:64,frameHeight:64};
 const m={frames:f,motionVerified:true,orientationVerified:true,actionMotionVerified:true,motionView:'side',motionRoute:options.route,visualQuality:{status:'pass'}};
 const im={width:64*f.cols,height:64*f.rows},saved={revision:1,dataUrl:source,meta:m};
 assert.equal(verifiedFastActorCheckpoint(saved,im,options),true);
 assert.equal(verifiedFastActorCheckpoint({...saved,meta:{...m,motionVerified:false}},im,options),false);
 assert.equal(verifiedFastActorCheckpoint({...saved,meta:{...m,visualQuality:{status:'invalid'}}},im,options),false);
 assert.equal(verifiedFastActorCheckpoint(saved,im,{...options,route:'source-rig-v1'}),false);
 assert.equal(verifiedFastActorCheckpoint(saved,{...im,width:3},options),false);
});

import {overheadActorReviewIssue} from '../src/game/assetPipeline/fastActorAtlas.js';
test('overhead actors reject missing camera verdicts, non-overhead poses, lying bodies and contaminated sprites',()=>{
 const v={backgroundClean:true,overhead:true,lyingDown:false,facing:'right'};
 for(const facing of ['right','left','up','down'])assert.equal(overheadActorReviewIssue({...v,facing}),null);
 assert.equal(overheadActorReviewIssue(null),'missing-verdict');
 assert.equal(overheadActorReviewIssue({...v,overhead:false}),'invalid-orientation');
 assert.equal(overheadActorReviewIssue({...v,lyingDown:true}),'invalid-orientation');
 assert.equal(overheadActorReviewIssue({...v,facing:'unclear'}),'invalid-orientation');
 assert.equal(overheadActorReviewIssue({...v,backgroundClean:false}),'identity-or-isolation');
});

import {internalMotionEvidence,acceptsInternalMotion,motionEvidence} from '../src/game/visualQuality/questPremium.js';
test('localized internal motion rejects static frames and uniform light changes while retaining wheel-like detail movement',()=>{
 const frame=(offset=0,light=0)=>{
  const pixels=new Uint8ClampedArray(16*16*4);
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
   const i=(y*16+x)*4,v=((x+offset)%8<4?45:175)+light;
   pixels.set([v,v,v,255],i);
  }
  return pixels;
 };
 const a=frame(),b=frame(4),c=frame(2);
 assert.equal(internalMotionEvidence(a,a),0);
 assert.equal(internalMotionEvidence(a,frame(0,20)),0);
 assert.equal(internalMotionEvidence(a,new Uint8ClampedArray(a.length)),0);
 assert.ok(internalMotionEvidence(a,b)>=.08);
 assert.ok(motionEvidence([internalMotionEvidence(a,b),internalMotionEvidence(b,c),internalMotionEvidence(c,a)]).pass);
 assert.equal(acceptsInternalMotion('unarmed human athlete'),false);
 assert.equal(acceptsInternalMotion('small wheeled robot'),true);
 assert.equal(acceptsInternalMotion('a bird with wings'),true);
});

import {rigReviewPoses} from '../src/game/assetPipeline/localRigPlan.js';
test('articulated Quest cast uses a ready stance for enemy/boss, but keeps player jump',()=>{
 const player=fastActorPlan('platformer','player');
 const hero=localRigPoses('platformer',player);
 assert.match(rigReviewPoses(player)[6],/jump/);
 for(const role of ['enemy','boss']){
  const plan=fastActorPlan('platformer',role),poses=localRigPoses('platformer',plan);
  assert.ok(rigPoseContract(poses,plan));
  assert.equal(poses[6].dy,0);
  assert.notDeepEqual(poses[6],hero[6]);
  assert.match(rigReviewPoses(plan)[6],/ready stance/);
 }
 assert.equal(rigReviewPoses(fastActorPlan('runner','player')).length,8);
});

test('cosmetic action deviations may pass only with all required actions and valid identity and orientation',()=>{
 const plan=fastActorPlan('runner','player'),opts={allowMinorActionDeviation:true};
 const minor={sameCharacter:true,correctActions:false,requiredActionsPresent:true,minorActionDeviation:true,orientations:Array(8).fill('right')};
 assert.equal(actorReviewIssue(minor,plan,false,opts),null);
 assert.deepEqual(atlasOrientationPlan(minor,plan,opts),Array(8).fill(0));
 assert.equal(actorReviewIssue(minor,plan),'action-mismatch');
 assert.equal(atlasOrientationPlan(minor,plan),null);
 for(const change of [{requiredActionsPresent:false},{requiredActionsPresent:undefined},{minorActionDeviation:false},{minorActionDeviation:undefined},{sameCharacter:false},{orientations:Array(8).fill('invalid')},{orientations:['right']}]){
  const v={...minor,...change};assert.notEqual(actorReviewIssue(v,plan,false,opts),null);assert.equal(atlasOrientationPlan(v,plan,opts),null);
 }
 assert.equal(actorReviewIssue(minor,plan,true,opts),'requested-identity');
 assert.equal(actorReviewIssue(null,plan,false,opts),'missing-verdict');
});

import {nativeQuestPilot,nativeQuestClipPlan,nativeQuestAtlas} from '../src/game/assetPipeline/motionRoute.js';
test('Retro Action Quest selects specialist clips before motion dispatch; other styles and modes are unchanged',()=>{
 const eligible={fastActors:true,pixelActors:true,mode:'platformer',family:'retro'};
 assert.equal(nativeQuestPilot(eligible),true);
 for(const patch of [{fastActors:false},{pixelActors:false},{mode:'runner'},{mode:'shooter'},{family:'illustrated'},{family:'cinematic'}])assert.equal(nativeQuestPilot({...eligible,...patch}),false);
});
test('native Quest actor atlases preserve actual delivered action frames and runtime order',()=>{
 const clips={walk:Array.from({length:8},(_,i)=>'walk'+i),attack:Array.from({length:4},(_,i)=>'attack'+i),hurt:Array.from({length:4},(_,i)=>'hurt'+i),jump:Array.from({length:4},(_,i)=>'jump'+i)};
 const hero=nativeQuestAtlas('player',clips,'idle');
 assert.equal(hero.length,12);assert.equal(hero[5],'idle');assert.equal(hero[6],'jump2');
 assert.deepEqual(hero.slice(7,10),['attack0','attack1','attack3']);assert.deepEqual(hero.slice(10),['hurt1','hurt3']);
 for(const role of ['enemy','boss']){
  assert.equal(nativeQuestClipPlan(role).length,3);assert.equal(nativeQuestAtlas(role,{...clips,jump:null},'idle').length,12);
 }
 assert.equal(nativeQuestClipPlan('player').length,4);
 assert.equal(nativeQuestAtlas('player',{...clips,jump:[]},'idle'),null);
 assert.equal(nativeQuestAtlas('enemy',{...clips,attack:['a','b',null,'d']},'idle'),null);
 assert.equal(nativeQuestAtlas('boss',clips,null),null);
 assert.equal(nativeQuestClipPlan('obstacle'),null);
});
