import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudflareDimensions,prepareCloudflareRequest,executeCloudflareRequest,cloudflareSettlement,cloudflareWireRequest,cloudflareFailureDetails,CF_IMAGE_MODEL,CF_TEXT_MODEL} from '../server/cloudflareAi.js';
import {cloudflarePlayerSheet,prioritizeCloudflareActor} from '../src/game/assetPipeline/cloudflareSheetLayout.js';
import {classifyGenerationError,mayRetryGeneration} from '../src/game/assetPipeline/generationErrors.js';
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only'};
const fakePng='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2YAAAAASUVORK5CYII=';
test('FLUX dimensions and multipart references follow the model contract',()=>{
 assert.deepEqual(cloudflareDimensions('16:9','1K'),{width:1024,height:576});
 const p=prepareCloudflareRequest({action:'image',prompt:'A city',aspectRatio:'1:1',imageSize:'1K',referenceImageDataUrls:['data:image/png;base64,'+fakePng]});
 assert.equal(p.model,CF_IMAGE_MODEL);assert.equal(p.body.get('width'),'1024');assert.ok(p.body.get('input_image_0') instanceof Blob);assert.equal(p.estimate,287*4+59);assert.ok(p.ceiling>=p.estimate);
 assert.throws(()=>prepareCloudflareRequest({action:'image',prompt:'A city',referenceImageDataUrls:Array(5).fill('data:image/png;base64,'+fakePng)}));
});
test('image and structured text result adaptation, no live provider calls',async()=>{
 const p=prepareCloudflareRequest({action:'image',prompt:'A city'});
 const out=await executeCloudflareRequest(p,{env,fetcher:async(url,opts)=>{assert.ok(url.endsWith(CF_IMAGE_MODEL));assert.equal(opts.headers.Authorization,'Bearer test-only');return new Response(JSON.stringify({success:true,result:{image:fakePng}}));}});
 assert.equal(out.candidates[0].content.parts[0].inlineData.mimeType,'image/png');assert.equal(cloudflareSettlement(out).p_estimate,1148);
 const json=prepareCloudflareRequest({action:'json',prompt:'Return object',imageDataUrl:'data:image/png;base64,'+fakePng});
 assert.equal(json.model,CF_TEXT_MODEL);assert.equal(JSON.parse(json.body).messages[1].content[1].type,'image_url');
 const structured=await executeCloudflareRequest(json,{env,fetcher:async()=>new Response(JSON.stringify({choices:[{message:{content:'{"ok":true}'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:10}}))});
 assert.deepEqual(JSON.parse(structured.text),{ok:true});assert.equal(cloudflareSettlement(structured).p_estimate,13);
 await assert.rejects(executeCloudflareRequest(p,{env,fetcher:async()=>new Response('{}',{status:429})}),e=>e.kind==='quota');
 await assert.rejects(executeCloudflareRequest(p,{env:{},fetcher:async()=>{throw Error('not called');}}),e=>e.kind==='no-key');
});

test('actual wire multipart includes correct boundary, CRLF and reconstructible fields',async()=>{
 const p=prepareCloudflareRequest({action:'image',prompt:'An African city with monsters',aspectRatio:'16:9',referenceImageDataUrls:['data:image/png;base64,'+fakePng]});
 const wire=await cloudflareWireRequest(p);
 assert.match(wire.contentType,/^multipart\/form-data; boundary=/);
 assert.equal(wire.body.subarray(-2).toString(),'\r\n');
 const form=await new Response(wire.body,{headers:{'Content-Type':wire.contentType}}).formData();
 assert.equal(form.get('prompt'),'An African city with monsters');assert.equal(form.get('width'),'1024');assert.equal(form.get('height'),'576');
 assert.equal(Buffer.from(await form.get('input_image_0').arrayBuffer()).toString('base64'),fakePng);
 assert.deepEqual(cloudflareDimensions('8:1','1K'),{width:1024,height:256});
});
test('provider rejection logs safe code and category, never raw values',async()=>{
 const d=await cloudflareFailureDetails(new Response(JSON.stringify({errors:[{code:5006,message:"required properties at '/' are 'multipart'; secret: example"}]})));
 assert.deepEqual(d,{codes:[5006],categories:['multipart']});assert.ok(!JSON.stringify(d).includes('secret'));
});

test('Cloudflare code 3030 is treated conservatively as a content refusal, not a transient request error',async()=>{
 const p=prepareCloudflareRequest({action:'image',prompt:'An original character animation'});
 let calls=0;
 await assert.rejects(executeCloudflareRequest(p,{env,fetcher:async()=>{calls++;return new Response(JSON.stringify({errors:[{code:3030,message:'Your output has been flagged.'}]}),{status:400});}}),e=>e.kind==='safety');
 assert.equal(calls,1);
});

test('Cloudflare player animation uses a five by two grid with ten ordered poses and unchanged gameplay contract',()=>{
 const original={gen:{aspectRatio:'8:1',imageSize:'1K',model:'legacy'},frames:{cols:10,rows:1,runFrameCount:8,idleFrameIndex:8,jumpFrameIndex:9,usedCells:10},canvas:{width:1280,height:128},post:{keying:'flood',minAlphaFraction:.3}};
 const a=cloudflarePlayerSheet(original,'Draw one horizontal sprite-sheet strip of ten animation frames, reading left to right, of the EXACT SAME video game character: explorer.');
 assert.equal(a.spec.gen.aspectRatio,'3:2');assert.equal(a.spec.gen.imageSize,'2K');assert.equal(a.spec.frames.cols,5);assert.equal(a.spec.frames.rows,2);assert.equal(a.spec.frames.runFrameCount,8);assert.equal(a.spec.frames.idleFrameIndex,8);assert.equal(a.spec.frames.jumpFrameIndex,9);assert.equal(a.spec.post,original.post);assert.equal(original.frames.cols,10);assert.ok(!a.prompt.includes('horizontal sprite-sheet strip'));assert.match(a.prompt,/row two frames 6–10/);
 const request=prepareCloudflareRequest({action:'image',prompt:a.prompt,...a.spec.gen});assert.equal(request.body.get('width'),'1536');assert.equal(request.body.get('height'),'1024');
});

test('staging checks mandatory player motion before other artwork without adding or removing slots',()=>{
 const original=['__props_grid__','floor','enemy','boss','player','player_sheet','loot'];
 assert.deepEqual(prioritizeCloudflareActor(original),['player','player_sheet','__props_grid__','floor','enemy','boss','loot']);
 assert.deepEqual(prioritizeCloudflareActor(['floor','player_sheet']),['player_sheet','floor']);
 assert.deepEqual(prioritizeCloudflareActor(['floor','player']),['floor','player']);
 assert.equal(original[0],'__props_grid__');
 assert.equal(classifyGenerationError({kind:'animation-quality'}),'animation-quality');
 assert.equal(mayRetryGeneration('animation-quality'),false);
});

test('Cloudflare quality-only independent poses preserve required idle and jump',async()=>{
 const {cloudflarePosePlan,attachRequiredIdle}=await import('../src/game/assetPipeline/cloudflareSheetLayout.js');
 const {validQuestAnimation}=await import('../src/game/visualQuality/questPremium.js');
 const p=cloudflarePosePlan(['r0','r1','r2','r3','r4','r5','r6','r7'],'idle','jump');
 assert.deepEqual(p.poses,['r0','r1','r3','r4','r5','r7','idle','jump']);
 const v={keptCells:['r0','r1','r3','r4','r5','jump'],framesMeta:{cols:6,rows:1,runFrameCount:5,jumpFrameIndex:5,frameWidth:128,frameHeight:128}};
 const out=attachRequiredIdle(v,'idle');
 assert.deepEqual(out.keptCells,['r0','r1','r3','r4','r5','idle','jump']);
 assert.equal(out.framesMeta.idleFrameIndex,5);assert.equal(out.framesMeta.jumpFrameIndex,6);
 assert.equal(validQuestAnimation(out.framesMeta,5),true);
 assert.equal(validQuestAnimation(v.framesMeta,5),false);
 assert.equal(attachRequiredIdle(v,null),null);
 assert.equal(attachRequiredIdle({...v,framesMeta:{...v.framesMeta,jumpFrameIndex:undefined}},'idle'),null);
});


test('validation cost trace correlates exact runs without leaking the raw run identifier or treating uncertain charges as zero',async()=>{
 const {validationCostRecord}=await import('../server/aiBudget.js');
 const runId='12345678-1234-1234-1234-123456789abc';
 const base={runId,attemptId:'test-attempt',provider:'cloudflare',operation:'json',model:CF_TEXT_MODEL,ceiling:29511};
 const ok=validationCostRecord({...base,outcome:'succeeded',settlementConfirmed:true,estimate:53});
 const failed=validationCostRecord({...base,outcome:'failed',failureKind:'safety',settlementConfirmed:true});
 const rejected=validationCostRecord({...base,outcome:'not-dispatched',failureKind:'budget-limit'});
 const unsettled=validationCostRecord({...base,outcome:'succeeded',estimate:53,settlementConfirmed:false});
 assert.match(ok.run,/^[a-f0-9]{32}$/);
 assert.equal(ok.run,failed.run);assert.equal(ok.run,rejected.run);
 assert.ok(!JSON.stringify(ok).includes(runId));
 assert.equal(ok.estimatedMicrousd,53);assert.equal(ok.uncertainMicrousd,0);
 assert.equal(failed.estimatedMicrousd,null);assert.equal(failed.uncertainMicrousd,29511);
 assert.equal(rejected.estimatedMicrousd,null);assert.equal(rejected.uncertainMicrousd,0);
 assert.equal(unsettled.estimatedMicrousd,null);assert.equal(unsettled.uncertainMicrousd,29511);
 assert.equal(validationCostRecord({...base,runId:'arbitrary-user-data'}),null);
 assert.notEqual(validationCostRecord({...base,runId:'12345678-1234-1234-1234-123456789abd'}).run,ok.run);
});

 test('shared Cloudflare quota stops the current creation before additional art or QA requests',async()=>{
 const {stopsImageRun,stopsSharedQuota,generationFailureMessage}=await import('../src/game/assetPipeline/generationErrors.js');
 const request=prepareCloudflareRequest({action:'json',prompt:'A city'});
 let refusal;try{await executeCloudflareRequest(request,{env,fetcher:async()=>new Response(JSON.stringify({errors:[{code:4006,message:'Account quota exceeded'}]}),{status:429})})}catch(e){refusal=e;}
 assert.equal(refusal?.kind,'quota');assert.equal(stopsImageRun(refusal,true),true);assert.equal(stopsSharedQuota({cause:refusal},true),true);
 assert.equal(stopsImageRun(refusal,false),false);assert.equal(stopsSharedQuota({kind:'network'},true),false);
 assert.match(generationFailureMessage('quota'),/separate from your PlayMint creation allowance/);
 });
