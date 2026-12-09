import test from 'node:test';
import assert from 'node:assert/strict';
import {hybridRoute,generateHybridCreator} from '../src/game/assetPipeline/hybridCreator.js';
import {premiumCoreSlots} from '../src/game/visualQuality/coherence.js';
test('the three styles and modes route arbitrary themes to the hybrid pipeline; native match is free',()=>{
 for(const gameType of ['runner','platformer','shooter'])for(const family of ['retro','illustrated','cinematic']){
  const c={gameType,artFamilyChoice:family};
  assert.equal(hybridRoute(c,'A space station',{aiEnabled:true}).route,'hybrid');
  assert.equal(hybridRoute(c,'Tokyo cyberpunk',{aiEnabled:false}).route,'unavailable');
  assert.equal(hybridRoute(c,'A misty forest',{aiEnabled:true}).route,family==='retro'?'native':'hybrid');
 }
});
test('hybrid forwards exact prompt and mode, keeps selected style, and refuses static or missing chest',async()=>{
 const config={gameType:'runner',artFamilyChoice:'cinematic'};
 const prompt='A runner on an alien planet';
 let calls=0;
 const images=Object.fromEntries([...premiumCoreSlots('runner'),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
 const generateHybrid=async options=>{calls++;assert.equal(options.userPrompt,prompt);assert.equal(options.config.gameType,'runner');assert.equal(options.config.artFamily,'cinematic');return {config:{...options.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}}};};
 const result=await generateHybridCreator(config,prompt,{aiEnabled:true,generateHybrid});
 assert.equal(result.loot.chests,true);assert.equal(result.sourcePrompt,prompt);assert.equal(calls,1);
 await assert.rejects(generateHybridCreator(config,prompt,{aiEnabled:true,generateHybrid:async()=>({staticBoot:true})}),/incomplete/);
 await assert.rejects(generateHybridCreator(config,prompt,{aiEnabled:false,generateHybrid}),/Library-only mode is active/);
 assert.equal(calls,1);
});
test('native hit never calls paid generator',async()=>{
 const config={gameType:'runner',artFamilyChoice:'retro'};
 const result=await generateHybridCreator(config,'A forest trail',{aiEnabled:true,generateNative:async()=>({native:true}),generateHybrid:async()=>{throw Error('unexpected paid call')}});
 assert.deepEqual(result,{native:true});
});

test('free creation does not launch a curated example even when the words match it',async()=>{
 for(const gameType of ['runner','platformer','shooter'])for(const family of ['retro','illustrated','cinematic']){
  const config={gameType,artFamilyChoice:family};
  const prompt='A forest trail';
  const images=Object.fromEntries([...premiumCoreSlots(gameType),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
  const result=await generateHybridCreator(config,prompt,{openCreation:true,aiEnabled:true,generateNative:async()=>{throw Error('Unexpected curated game')},generateHybrid:async options=>{
   assert.equal(options.userPrompt,prompt);assert.equal(options.config.gameType,gameType);assert.equal(options.config.artFamily,family);
   return {config:{...options.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}}};
  }});
  assert.equal(result.sourcePrompt,prompt);assert.equal(result.gameType,gameType);assert.equal(result.artFamily,family);
 }
});


test('a qualified zero-cost library probe is committed before any paid generation in all three modes',async()=>{
 for(const gameType of ['runner','platformer','shooter']){
  const prompt='A forest world with crystal lanterns';
  const config={gameType,artFamilyChoice:'retro',sourcePrompt:prompt};
  const images=Object.fromEntries([...premiumCoreSlots(gameType),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
  const calls=[];
  const result=await generateHybridCreator(config,prompt,{openCreation:true,universal:true,aiEnabled:true,
   resolveLibraryOnly:async opts=>{calls.push('probe');assert.equal(opts.libraryProbe,true);assert.equal(opts.libraryOnly,true);assert.equal(opts.userPrompt,prompt);return {config:{...opts.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}},commitLibraryProbe:async()=>{calls.push('commit')}};},
   generateHybrid:async()=>{throw Error('Unexpected paid generation');},
   plan:async()=>({visual:{complete:true,qualityOk:true,missing:[],details:[],pendingAnimatedOrReward:[]}})
  });
  assert.equal(result.assetMeta.assetPlan.route,'library-cache-slots');
  assert.equal(result.gameType,gameType);assert.equal(result.sourcePrompt,prompt);
  assert.deepEqual(calls,['probe','commit']);
 }
});
test('unqualified library probes are not committed and paid failure retains the budget reason',async()=>{
 const prompt='An underwater city with jellyfish';
 const config={gameType:'runner',artFamilyChoice:'retro',sourcePrompt:prompt};
 const images=Object.fromEntries([...premiumCoreSlots('runner'),'loot_chest','loot_chest_open'].map(s=>[s,{}]));
 let commits=0,paid=0;
 await assert.rejects(generateHybridCreator(config,prompt,{openCreation:true,universal:true,aiEnabled:true,
  resolveLibraryOnly:async opts=>({config:{...opts.config},preloadedImages:images,assetMeta:{visualQuality:{coherence:{complete:true}}},commitLibraryProbe:async()=>{commits++}}),
  plan:async()=>({visual:{complete:false,qualityOk:true,missing:['player'],reused:['floor']}}),
  generateHybrid:async()=>{paid++;return {staticBoot:true,failureKind:'budget-limit'};}
 }),e=>e.kind==='budget-limit'&&e.libraryMiss?.missingSlots?.includes('player'));
 assert.equal(commits,0);assert.equal(paid,1);
});
test('cancellation of a free library probe never starts the paid generator',async()=>{
 const token={cancelled:false};let paid=0;
 await assert.rejects(generateHybridCreator({gameType:'shooter',artFamilyChoice:'retro'},'A city',{openCreation:true,universal:true,aiEnabled:true,cancelToken:token,
  resolveLibraryOnly:async()=>{token.cancelled=true;return null;},
  generateHybrid:async()=>{paid++;return null;}
 }),e=>e.cancelled===true);
 assert.equal(paid,0);
});


test('unified source slots use verified imported icons, omit occupied or explicitly customized slots, and preserve the mode',async()=>{
 const {resolveUnifiedSourceSlots,genericRewardAllowed}=await import('../src/game/assetPipeline/unifiedSourceLibrary.js');
 const hash='a'.repeat(64);
 const spec=slot=>({path:slot+'.png',width:96,height:96,sha256:hash,medium:'library-composite-2d'});
 const rewards=['loot_heart','loot_shield','loot_melee','loot_gem','loot_magnet','loot_double','loot_triple','loot_rapid','loot_pierce','loot_chest','loot_chest_open'];
 const pack={key:'fixture-reviewed-source-candidate',specs:Object.fromEntries(rewards.map(s=>[s,spec(s)])),assets:Object.fromEntries(rewards.map(s=>[s+'.png','test-image']))};
 for(const gameType of ['runner','platformer','shooter']){
  const r=await resolveUnifiedSourceSlots({config:{gameType,themeKey:'forest'},direction:{family:'illustrated',view:gameType==='shooter'?'topdown':'side',theme:'forest'},prompt:'A forest world',requested:[...rewards,'player','background_far'],occupied:['loot_shield'],variantRecords:[],loadNeutral:async()=>pack,decoder:async(_,rec)=>({width:rec.width,height:rec.height})});
  assert.ok(r.reused.length>=2);
  assert.ok(!r.images.loot_shield&&!r.images.player&&!r.images.background_far);
  assert.equal(!!r.images.loot_chest,!!r.images.loot_chest_open);
  assert.ok(r.reused.every(s=>r.meta[s].previewSourceOnly&&r.meta[s].qualification==='source-candidate-staging-review'));
 }
 assert.equal(genericRewardAllowed('loot_shield','A blue shield in a forest'),false);
 assert.equal(genericRewardAllowed('loot_heart','A knight fights monsters and finds treasure'),true);
 assert.equal(genericRewardAllowed('loot_chest','An iron chest'),false);
 const r=await resolveUnifiedSourceSlots({config:{gameType:'platformer',themeKey:'forest'},direction:{family:'illustrated',view:'side',theme:'forest'},prompt:'A forest',requested:['loot_chest','loot_chest_open'],loadNeutral:async()=>pack,decoder:async(_,rec)=>{if(rec.path==='loot_chest_open.png')throw Error('checksum failure');return {width:96,height:96};}});
 assert.deepEqual(r.reused,[]);
});

test('unified source resolver reads the actual imported illustrated reward pack and validates bytes',async()=>{
 const {resolveUnifiedSourceSlots}=await import('../src/game/assetPipeline/unifiedSourceLibrary.js');
 const {readFileSync}=await import('node:fs');const {createHash}=await import('node:crypto');
 const fetcher=async path=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+path,'utf8'))});
 const decoder=async(encoded,rec)=>{assert.equal(createHash('sha256').update(Buffer.from(encoded,'base64')).digest('hex'),rec.sha256);return {width:rec.width,height:rec.height};};
 const r=await resolveUnifiedSourceSlots({config:{gameType:'platformer',themeKey:'forest'},direction:{family:'illustrated',view:'side',theme:'forest'},prompt:'A knight in a forest',requested:['loot_heart','loot_shield','loot_melee','loot_chest','loot_chest_open','player','floor'],fetcher,decoder,variantRecords:[]});
 assert.deepEqual(r.reused.sort(),['loot_chest','loot_chest_open','loot_heart','loot_melee','loot_shield'].sort());
 assert.equal(r.reviewOnly,true);
});

test('named contextual source props accept exact subjects, never a different color or camera',async()=>{
 const {resolveUnifiedSourceSlots,exactVariantPhrase}=await import('../src/game/assetPipeline/unifiedSourceLibrary.js');
 const {readFileSync}=await import('node:fs');const {createHash}=await import('node:crypto');
 const records=JSON.parse(readFileSync('public/assets/contextual-variants/props.json','utf8')).records;
 const base={config:{gameType:'platformer',themeKey:'forest'},direction:{family:'illustrated',view:'side',theme:'forest'},requested:['obstacle'],variantRecords:records,decoder:async(encoded,rec)=>{assert.equal(createHash('sha256').update(Buffer.from(encoded,'base64')).digest('hex'),rec.sha256);return {width:rec.width,height:rec.height};}};
 assert.equal(exactVariantPhrase({subjectPhrase:'rocks',terms:['rock','stone']}),true);
 assert.equal(exactVariantPhrase({subjectPhrase:'purple rocks',terms:['rock','stone']}),false);
 const good=await resolveUnifiedSourceSlots({...base,prompt:'A knight in a forest jumps over rocks'});
 assert.deepEqual(good.reused,['obstacle']);
 const other=await resolveUnifiedSourceSlots({...base,prompt:'A knight in a forest jumps over purple rocks'});
 assert.deepEqual(other.reused,[]);
 const mismatch=await resolveUnifiedSourceSlots({...base,direction:{...base.direction,view:'topdown'},prompt:'A knight in a forest jumps over rocks'});
 assert.deepEqual(mismatch.reused,[]);
});


test('native retro rewards retain their original pixels with integer scaling for the actual samurai city prompt',async()=>{
 const {resolveUnifiedSourceSlots,nativeIconScale}=await import('../src/game/assetPipeline/unifiedSourceLibrary.js');
 const {readFileSync}=await import('node:fs');const {createHash}=await import('node:crypto');
 const fetcher=async path=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+path,'utf8'))});
 const decoder=async(encoded,rec)=>{assert.equal(createHash('sha256').update(Buffer.from(encoded,'base64')).digest('hex'),rec.sha256);return {width:rec.width,height:rec.height};};
 const scaleIcon=async(im,factor)=>({width:im.width*factor,height:im.height*factor});
 const prompt='samurai in african modern city with monsters';
 const r=await resolveUnifiedSourceSlots({config:{gameType:'platformer',themeKey:'city'},direction:{family:'retro',view:'side',theme:'city'},prompt,requested:['loot_heart','loot_shield','loot_melee','loot_chest','loot_chest_open','player','floor'],fetcher,decoder,scaleIcon,variantRecords:[]});
 assert.deepEqual(r.reused.sort(),['loot_chest','loot_chest_open','loot_heart','loot_melee','loot_shield']);
 for(const slot of r.reused){
  const chest=slot.startsWith('loot_chest');
  assert.equal(r.meta[slot].sourceGeometry.width,chest?24:9);assert.equal(r.meta[slot].sourceGeometry.height,chest?24:9);
  assert.equal(r.meta[slot].sourceGeometry.scale,chest?3:8);assert.equal(r.images[slot].width,72);
  if(chest){assert.equal(r.meta[slot].librarySource.pairId,'original-chest-v2-future');assert.equal(r.meta[slot].librarySource.origin,'original-pixel-art');}
  assert.equal(r.meta[slot].sourceGeometry.method,'nearest-neighbor');
  assert.equal(r.meta[slot].previewSourceOnly,true);
 }
 assert.equal(nativeIconScale({width:9,height:9,medium:'native-pixel-2d'},'player','retro'),1);
 assert.equal(nativeIconScale({width:9,height:9,medium:'native-pixel-2d'},'loot_heart','cinematic'),1);
 assert.equal(nativeIconScale({width:9,height:9,medium:'native-pixel-2d',actor:true},'loot_heart','retro'),1);
});


test('verified PixelLab actors pass the final contextual and pack gates in all three modes without accepting unverified actors',async()=>{
 const {contextualArtBrief,qualifiedStyleIssues}=await import('../src/game/assetPipeline/contextArtQuality.js');
 const {premiumPackContract}=await import('../src/game/visualQuality/coherence.js');
 const prompt='samurai in african modern city with monsters';
 for(const gameType of ['runner','platformer','shooter']){
  const config={gameType,artFamily:'retro',artFamilyChoice:'retro',sourcePrompt:prompt};
  const direction={family:'retro',mode:gameType,view:gameType==='shooter'?'topdown':'side',composition:gameType==='shooter'?'overhead':'immersive'};
  const core=premiumCoreSlots(gameType),images=Object.fromEntries(core.map(slot=>[slot,{width:64,height:64}])),slots=Object.fromEntries(core.map(slot=>[slot,{provider:'gemini',visualQuality:{status:'pass'}}]));
  for(const slot of core.filter(s=>['player','enemy','boss'].includes(s))){
   slots[slot]={provider:'pixellab',model:slot==='player'&&gameType!=='shooter'?'animate-with-text-v3':'create-image-pixflux',motionVerified:true,actionMotionVerified:true,visualQuality:{status:'pass'},frames:{cols:8,rows:3,frameWidth:8,frameHeight:8,runFrameCount:8,idleFrameIndex:8,jumpFrameIndex:9,attackFrameIndex:10,hurtFrameIndex:13,clips:{attack:[10,11,12],hurt:[13,14],walk:[15,16,17]}}};
   images[slot]={width:64,height:24};
  }
  const assetMeta={contextArt:contextualArtBrief(config,prompt),slots,visualQuality:{direction,coherence:premiumPackContract({direction,images,meta:slots,backgroundAnchored:true})}};
  assert.equal(assetMeta.visualQuality.coherence.complete,true);
  const completed={...config,assetMeta,preloadedImages:images};
  assert.deepEqual(qualifiedStyleIssues(completed,'retro'),[]);
  slots.player.motionVerified=false;
  assert.ok(qualifiedStyleIssues(completed,'retro').includes('player'));
  slots.player.motionVerified=true;
  slots.player.visualQuality={status:'invalid',issues:['backdrop-residue']};
  assert.ok(qualifiedStyleIssues(completed,'retro').includes('player'));
  slots.player.visualQuality={status:'pass'};
  slots.player.model='unverified-model';
  assert.ok(qualifiedStyleIssues(completed,'retro').includes('player'));
 }
});


test('native alpha fit must never paint the legacy matte, even for an exact 128px sprite',async t=>{
 const {drawToCanvas}=await import('../src/game/assetPipeline/postprocess.js');
 const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
 const calls=[];
 const ctx={fillRect(...a){calls.push(['fill',...a]);},drawImage(...a){calls.push(['draw',...a.slice(1)]);},getImageData(){return {data:new Uint8Array([0,0,0,0])};}};
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement(){return {width:0,height:0,getContext:()=>ctx}}}});
 t.after(()=>prior?Object.defineProperty(globalThis,'document',prior):delete globalThis.document);
 const sprite={width:128,height:128,naturalWidth:128,naturalHeight:128};
 const result=drawToCanvas(sprite,{width:128,height:128,fit:'contain-alpha'});
 assert.deepEqual([result.width,result.height],[128,128]);
 assert.deepEqual(calls,[['draw',0,0,128,128]]);
 assert.equal(ctx.imageSmoothingEnabled,false);
 calls.length=0;
 drawToCanvas({width:64,height:128},{width:128,height:128,fit:'contain-alpha'});
 assert.deepEqual(calls,[['draw',32,0,64,128]]);
 calls.length=0;
 drawToCanvas(sprite,{width:128,height:128,fit:'contain'});
 assert.ok(calls.some(c=>c[0]==='fill'),'legacy chroma providers retain their existing matte behavior');
});


test('completed staging review game is reused only within the exact scope, prompt, mode, style and settings',async()=>{
 const {previewSessionKey,readPreviewSession,savePreviewSession,clearPreviewSession}=await import('../src/game/assetPipeline/previewSessionCache.js');
 clearPreviewSession();
 const prompt='samurai in african modern city with monsters',config={gameType:'runner',artFamily:'retro'};
 const key=previewSessionKey(config,prompt,'retro',{difficulty:2,runSpeed:200});
 assert.equal(key,previewSessionKey(config,prompt,'retro',{runSpeed:200,difficulty:2}));
 const game={...config,sourcePrompt:prompt,autoSaveExempt:true,preloadedImages:{player:{width:64,height:64},loot_shield:{width:64,height:64}},assetMeta:{visualQuality:{coherence:{candidateOnly:true,complete:true}},slots:{player:{provider:'pixellab',source:'generated'},loot_shield:{provider:'catalog',source:'catalog'}},cost:{estUsd:.053572}}};
 assert.equal(savePreviewSession('guest',key,game,1000),true);
 assert.equal(readPreviewSession('guest',previewSessionKey({...config,gameType:'platformer'},prompt,'retro',{difficulty:2,runSpeed:200}),1001),null);
 assert.equal(readPreviewSession('guest',previewSessionKey(config,prompt+' at night','retro',{difficulty:2,runSpeed:200}),1001),null);
 assert.equal(readPreviewSession('guest',previewSessionKey(config,prompt,'illustrated',{difficulty:2,runSpeed:200}),1001),null);
 assert.equal(readPreviewSession('guest',previewSessionKey(config,prompt,'retro',{difficulty:3,runSpeed:200}),1001),null);
 const cached=readPreviewSession('guest',key,1001);
 assert.equal(cached.assetMeta.cost.estUsd,0);
 assert.equal(cached.assetMeta.originalCost.estUsd,.053572);
 assert.equal(cached.assetMeta.slots.player.source,'cache');
 assert.equal(cached.assetMeta.slots.loot_shield.source,'catalog');
 assert.equal(cached.autoSaveExempt,true);
 cached.assetMeta.slots.player.source='mutated';
 assert.equal(readPreviewSession('guest',key,1001).assetMeta.slots.player.source,'cache');
 assert.equal(readPreviewSession('account:someone',key,1001),null);
 assert.equal(readPreviewSession('guest',key,1001),null);
 assert.equal(savePreviewSession('guest',key,{...game,autoSaveExempt:false},1000),false);
 assert.equal(savePreviewSession('guest',key,game,1000),true);
 assert.equal(readPreviewSession('guest',key,1000+31*60*1000),null);
 clearPreviewSession();
});


test('free retro prompts use the full atlas only for an exact explicitly requested pickup',async()=>{
 const {exactAtlasPickupRequest}=await import('../src/game/assetPipeline/fullPixelAtlas.js');
 const {resolveUnifiedSourceSlots}=await import('../src/game/assetPipeline/unifiedSourceLibrary.js');
 const index={coin:{},apple:{},crystal:{}};
 assert.deepEqual(exactAtlasPickupRequest(index,'A runner in Tokyo collecting blue crystals'),{subject:'crystal',modifiers:['blue']});
 assert.deepEqual(exactAtlasPickupRequest(index,'Un jeu où on ramasse des pommes rouges'),{subject:'apple',modifiers:['red']});
 assert.equal(exactAtlasPickupRequest(index,'A runner collecting giant crystal eggs'),null);
 assert.equal(exactAtlasPickupRequest(index,'A runner without collecting coins'),null);
 assert.equal(exactAtlasPickupRequest(index,'A city with crystals'),null);
 let calls=0;
 const atlasPickup=async prompt=>{calls++;const n=exactAtlasPickupRequest(index,prompt);if(!n)return null;return {record:{id:'atlas:42',width:64,height:64,medium:'native-pixel-2d',sha256:'a'.repeat(64)},encoded:'fixture',source:{index:'full-pixel-atlas/manifest.json',view:'neutral',subject:n.subject,reviewOnly:true}};};
 for(const gameType of ['runner','platformer','shooter']){
  const base={config:{gameType,themeKey:'city'},direction:{family:'retro',view:gameType==='shooter'?'topdown':'side',theme:'city'},requested:['collectible'],variantRecords:[],atlasPickup,decoder:async()=>({width:64,height:64})};
  const r=await resolveUnifiedSourceSlots({...base,prompt:'A game in Tokyo collecting blue crystals'});
  assert.deepEqual(r.reused,['collectible']);assert.equal(r.meta.collectible.previewSourceOnly,true);
  assert.equal(r.meta.collectible.librarySource.index,'full-pixel-atlas/manifest.json');
  const occupied=await resolveUnifiedSourceSlots({...base,prompt:'A game in Tokyo collecting blue crystals',occupied:['collectible']});
  assert.deepEqual(occupied.reused,[]);
 }
 assert.equal(calls,3);
});


test('motion phase selection retains real ordered phases, including the first returned pose',async()=>{
 const {selectMotionPhaseIndices}=await import('../src/game/assetPipeline/motionPhaseSelection.js');
 // All four are delivered frames; frame 1 and 2 are identical. Dropping
 // the first frame would lose the only large movement phase.
 const d=[[0,.22,.22,.15],[.22,0,0,.03],[.22,0,0,.03],[.15,.03,.03,0]];
 assert.deepEqual(selectMotionPhaseIndices(d,3),[0,1,3]);
 assert.deepEqual(selectMotionPhaseIndices(d,2),[0,2]);
 assert.equal(selectMotionPhaseIndices([[0,NaN],[NaN,0]],2),null);
 assert.equal(selectMotionPhaseIndices([[0]],3),null);
 const still=Array.from({length:4},()=>Array(4).fill(0));
 const chosen=selectMotionPhaseIndices(still,3);
 assert.equal(chosen.length,3);assert.equal(new Set(chosen).size,3);
 // A downstream motion gate still rejects these static poses.
 const {motionEvidence}=await import('../src/game/visualQuality/questPremium.js');
 assert.equal(motionEvidence(chosen.map((x,i)=>still[x][chosen[(i+1)%3]]),3).pass,false);
});

test('actor requests isolate the movable character without discarding its appearance',async()=>{
 const {isolatedActorSubject,pixelActorDescription}=await import('../src/game/assetPipeline/actorPrompt.js');
 const boss=isolatedActorSubject("A colossal shadow beast emerging from a skyscraper's rooftop");
 assert.match(boss,/^A colossal shadow beast;/);
 assert.match(boss,/No scenery, buildings, rooftops/);
 assert.doesNotMatch(boss,/emerging from/);
 assert.match(isolatedActorSubject('A knight standing on a rooftop, wearing crimson armor'),/wearing crimson armor/);
 assert.equal(isolatedActorSubject('A monster made of buildings'),'A monster made of buildings');
 const hero='Samurai in traditional patterned robes with modern tactical gear';
 const description=pixelActorDescription(hero,'side');
 assert.ok(description.startsWith(hero+'; original full-body 16-bit pixel art game sprite'));
 assert.match(description,/isolated on transparent background/);
 assert.match(description,/no attached ground tile/);
 assert.match(description,/upright side view facing right, head above feet, face or snout points to the right, no back view or rotated body/);
 assert.match(pixelActorDescription('A knight standing on a bridge','topdown'),/direct overhead camera facing east/);
});


test('native motion batches keep two jobs maximum, preserve ordered results, and do not duplicate accepted jobs',async()=>{
 const {runClipBatch}=await import('../src/game/assetPipeline/clipBatch.js');
 let active=0,maximum=0;const batches=[];
 const tasks=['run','attack','hurt','walk'].map(name=>({name,run:async()=>{active++;maximum=Math.max(maximum,active);await Promise.resolve();active--;return name;}}));
 assert.deepEqual(await runClipBatch(tasks,{onBatch:b=>batches.push(b)}),['run','attack','hurt','walk']);
 assert.equal(maximum,2);assert.deepEqual(batches,[['run','attack'],['hurt','walk']]);
 let tries=0,firstFinished=false;
 assert.deepEqual(await runClipBatch([{name:'run',run:async()=>{await Promise.resolve();firstFinished=true;return 'run';}},{name:'jump',run:async()=>{if(++tries===1)throw Object.assign(Error('busy'),{kind:'busy',beforeAcceptance:true});assert.equal(firstFinished,true);return 'jump';}}]),['run','jump']);
 assert.equal(tries,2);
 for(const error of [Object.assign(Error('busy poll'),{kind:'busy'}),Object.assign(Error('denied'),{kind:'safety'}),Object.assign(Error('network'),{kind:'network'})]){
  let invoked=0,later=0;
  await assert.rejects(runClipBatch([{name:'run',run:async()=>{invoked++;throw error;}},{name:'jump',run:async()=>1},{name:'attack',run:async()=>{later++;}}]),e=>e===error);
  assert.equal(invoked,1);assert.equal(later,0);
 }
});


test('motion routing preserves native retro clips and complete painted sheets without altering the production route',async()=>{
 const {motionRoute}=await import('../src/game/assetPipeline/motionRoute.js');
 for(const family of ['retro','illustrated','cinematic'])assert.equal(motionRoute({cloudflarePreview:true,pixelActors:family==='retro'}),family==='retro'?'native-clips':'sheet');
 assert.equal(motionRoute({cloudflarePreview:false,pixelActors:true}),'native-clips');
 assert.equal(motionRoute({cloudflarePreview:false,pixelActors:false}),'legacy');
});


test('overlap only an independent scene slot, preserving chest and actor dependencies and stopping after failure',async()=>{
 const {overlapMotionWithScene}=await import('../src/game/assetPipeline/overlapSceneMotion.js');
 const queue=['loot_chest_open','enemy','__props_grid__','floor','platform'];
 const order=[];let motionStarted=false;
 const output=await overlapMotionWithScene({queue,motion:async()=>{motionStarted=true;order.push('motion');await Promise.resolve();return 'verified motion';},runSlot:async slot=>{assert.equal(motionStarted,true);order.push(slot);}});
 assert.equal(output,'verified motion');assert.deepEqual(order,['motion','floor']);assert.deepEqual(queue,['loot_chest_open','enemy','__props_grid__','platform']);
 const refusal=Object.assign(Error('provider refused'),{kind:'safety'});let finished=false;
 await assert.rejects(overlapMotionWithScene({queue,motion:async()=>{throw refusal},runSlot:async()=>{await Promise.resolve();finished=true;}}),e=>e===refusal);
 assert.equal(finished,true);assert.deepEqual(queue,['loot_chest_open','enemy','__props_grid__']);
 assert.equal(await overlapMotionWithScene({queue,motion:()=>42,runSlot:()=>assert.fail('dependent work scheduled')}),42);
});


test('optional recovery IO resolves a stalled operation and aborts its transaction',async()=>{
 const {boundedRecovery}=await import('../src/game/assetPipeline/requestRecovery.js');
 let aborted=0;
 assert.equal(await boundedRecovery(()=>new Promise(()=>{}),{timeoutMs:10,onTimeout:()=>aborted++}),null);
 assert.equal(aborted,1);
 assert.equal(await boundedRecovery(async()=>42,{timeoutMs:1000}),42);
 assert.equal(await boundedRecovery(async()=>{throw Error('storage unavailable')}),null);
});
test('session snapshot is read only once, including concurrent image and animation calls',async()=>{
 const {authForCreation}=await import('../src/game/assetPipeline/gameAdmissionClient.js');
 const run={authorization:undefined};let reads=0;
 const read=async()=>{reads++;await Promise.resolve();return {Authorization:'Bearer fixture-token'};};
 const values=await Promise.all([authForCreation(run,read),authForCreation(run,read)]);
 assert.deepEqual(values,[{Authorization:'Bearer fixture-token'},{Authorization:'Bearer fixture-token'}]);
 assert.equal(reads,1);
 run.authorization='Bearer fixture-token';
 assert.deepEqual(await authForCreation(run,()=>assert.fail('reread session')),{Authorization:'Bearer fixture-token'});
 assert.deepEqual(await authForCreation({authorization:null},()=>assert.fail('reread guest session')),{});
 await assert.rejects(authForCreation({},()=>new Promise(()=>{}),{timeoutMs:10}),e=>e.kind==='auth');
});
test('image load rejects a nonresponding decoder instead of blocking the generation',async()=>{
 const {loadImage}=await import('../src/game/assetPipeline/postprocess.js');
 const previous=globalThis.Image;
 try{globalThis.Image=class {set src(_){}};await assert.rejects(loadImage('data:image/png;base64,fixture',{timeoutMs:10}),e=>e.kind==='asset-processing');}
 finally{if(previous===undefined)delete globalThis.Image;else globalThis.Image=previous;}
});


test('original three-lane world workers overlap independent scenery with actors and respect chest dependency',async()=>{
 const {runWorldWorkers}=await import('../src/game/assetPipeline/worldWorkers.js');
 const queue=['player','player_sheet','loot_chest_open','floor','loot_chest','platform'];
 const events=[];let inFlight=0,peak=0,releaseActor,releaseChest;
 const actorBlock=new Promise(resolve=>releaseActor=resolve);
 const chestBlock=new Promise(resolve=>releaseChest=resolve);
 const work=runWorldWorkers({queue,actorSlots:['player','player_sheet'],runActors:async slots=>{
   assert.deepEqual(slots,['player','player_sheet']);events.push('actor-start');inFlight++;peak=Math.max(peak,inFlight);await actorBlock;inFlight--;events.push('actor-end');
 },runScene:async slot=>{events.push(slot+'-start');inFlight++;peak=Math.max(peak,inFlight);if(slot==='loot_chest')await chestBlock;else await Promise.resolve();inFlight--;events.push(slot+'-end');},dependencies:slot=>slot==='loot_chest_open'?['loot_chest']:[]});
 await new Promise(resolve=>setImmediate(resolve));
 assert.ok(events.includes('actor-start'));assert.ok(events.includes('platform-end'));assert.ok(!events.includes('loot_chest_open-start'));assert.equal(peak,3);
 releaseChest();await new Promise(resolve=>setImmediate(resolve));assert.ok(events.indexOf('loot_chest-end')<events.indexOf('loot_chest_open-start'));assert.ok(!events.includes('actor-end'));
 releaseActor();await work;assert.deepEqual(queue,[]);
});
test('world workers drain existing tasks, propagate first refusal and never schedule further scene work',async()=>{
 const {runWorldWorkers}=await import('../src/game/assetPipeline/worldWorkers.js');
 const refusal=Object.assign(Error('provider refused'),{kind:'safety'});let failed=0,finished=false;
 const events=[];
 await assert.rejects(runWorldWorkers({queue:['player','floor','platform','obstacle'],actorSlots:['player'],runActors:async()=>{await Promise.resolve();throw refusal;},runScene:async slot=>{events.push(slot);await new Promise(resolve=>setImmediate(resolve));finished=true;},onFailure:e=>{assert.equal(e,refusal);failed++;}}),e=>e===refusal);
 assert.equal(failed,1);assert.equal(finished,true);assert.ok(!events.includes('obstacle'));
});
test('world workers process dynamic grid fallback before opening a chest',async()=>{
 const {runWorldWorkers}=await import('../src/game/assetPipeline/worldWorkers.js');
 const queue=['__props_grid__','loot_chest_open'];const events=[];
 await runWorldWorkers({queue,actorSlots:[],runActors:async()=>{},runScene:async slot=>{events.push(slot);if(slot==='__props_grid__')queue.push('loot_chest');},dependencies:slot=>slot==='loot_chest_open'?['__props_grid__','loot_chest']:[]});
 assert.deepEqual(events,['__props_grid__','loot_chest','loot_chest_open']);
});
