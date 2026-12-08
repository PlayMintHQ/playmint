import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudflareStagingSelected,hybridStagingReadiness,hybridStagingConfigured,geminiPaidAiIsPaused,paidAiIsPaused,isHybridStagingTester,pixellabStagingConfigured,pixellabStagingCeiling} from '../server/paidAiPolicy.js';
import {stagingAuthOrigin,isStagingAuthPreview,unsafeServiceSetting,isHybridStagingPreview} from '../server/environmentIsolation.js';
const now=Date.parse('2026-12-06T12:00:00Z');
const id='11111111-2222-4333-8444-555555555555';
const env={VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'engine/universal-assets-v2-current',PLAYMINT_STAGING_AI_ENABLED:'1',PLAYMINT_LIBRARY_ONLY:'0',SUPABASE_URL:stagingAuthOrigin,PLAYMINT_STAGING_SUPABASE_URL:stagingAuthOrigin,PLAYMINT_STAGING_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_ANON_KEY:'sb_publishable_test',SUPABASE_SERVICE_ROLE_KEY:'test-only',PLAYMINT_STAGING_GEMINI_API_KEY:'test-only',PLAYMINT_AI_BUDGET_NAMESPACE:'staging-validation',PLAYMINT_GAME_ADMISSION_NAMESPACE:'staging-validation',PLAYMINT_STAGING_TESTER_ID:id,PLAYMINT_STAGING_AI_EXPIRES_AT:'2026-12-20T00:00:00Z'};
test('hybrid staging fail closed: branch, dedicated provider, independent ledger, expiry and operator pause',()=>{
 assert.equal(hybridStagingConfigured(env,now),true);
 assert.equal(geminiPaidAiIsPaused(env,now),false);
 assert.equal(paidAiIsPaused(env,now),true);
 for(const patch of [{VERCEL_GIT_COMMIT_REF:'other'},{PLAYMINT_STAGING_AI_ENABLED:'0'},{SUPABASE_URL:'https://pxtpktbykarmrigrvkth.supabase.co'},{PLAYMINT_STAGING_GEMINI_API_KEY:'',GEMINI_API_KEY:'production-only'},{PLAYMINT_GAME_ADMISSION_NAMESPACE:'production'},{PLAYMINT_STAGING_AI_EXPIRES_AT:'2027-01-03T00:00:00Z'},{PLAYMINT_PAID_AI_DISABLED:'1'},{SUPABASE_SERVICE_ROLE_KEY:''}]){
  assert.equal(hybridStagingConfigured({...env,...patch},now),false);assert.equal(geminiPaidAiIsPaused({...env,...patch},now),true);
 }
 assert.equal(isHybridStagingTester({isAuth:true,userId:id},env),true);
 assert.equal(isHybridStagingTester({isAuth:false,userId:id},env),false);
 assert.equal(isHybridStagingTester({isAuth:true,userId:'other'},env),false);
});

test('staging auth can be bootstrapped without enabling paid AI or production services',()=>{
 const auth={VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_AUTH_ENABLED:'1',VITE_SUPABASE_URL:stagingAuthOrigin};
 assert.equal(isStagingAuthPreview(auth),true);
 assert.equal(isHybridStagingPreview(auth),false);
 assert.equal(unsafeServiceSetting(auth),null);
 assert.equal(geminiPaidAiIsPaused(auth,now),true);
 assert.equal(unsafeServiceSetting({...auth,VITE_SUPABASE_URL:'https://pxtpktbykarmrigrvkth.supabase.co'}),'VITE_SUPABASE_URL');
 assert.equal(unsafeServiceSetting({...auth,VERCEL_GIT_COMMIT_REF:'other'}),'VITE_SUPABASE_URL');
 assert.equal(unsafeServiceSetting({...auth,BLOB_READ_WRITE_TOKEN:'blocked'}),'BLOB_READ_WRITE_TOKEN');
});

test('library only is the default until explicit opt-in after recharge',()=>{assert.equal(hybridStagingConfigured({...env,PLAYMINT_LIBRARY_ONLY:undefined},now),false);assert.equal(geminiPaidAiIsPaused({...env,PLAYMINT_LIBRARY_ONLY:'1'},now),true);});

test('staging readiness returns only missing requirement names and rejects reuse of a production key',()=>{
 assert.deepEqual(hybridStagingReadiness(env,now),{ready:true,missing:[]});
 const r=hybridStagingReadiness({...env,PLAYMINT_STAGING_GEMINI_API_KEY:'same-key',GEMINI_API_KEY:'same-key',PLAYMINT_LIBRARY_ONLY:'1'},now);
 assert.equal(r.ready,false);assert.ok(r.missing.includes('dedicatedGeminiKey'));assert.ok(r.missing.includes('libraryOnlyOff'));assert.ok(!JSON.stringify(r).includes('same-key'));
 assert.equal(hybridStagingConfigured({...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details'},now),true);
});

test('Cloudflare opt-in is restricted to the isolated branch and needs dedicated credentials',()=>{
 const cf={...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_PROVIDER:'cloudflare',PLAYMINT_STAGING_GEMINI_API_KEY:'',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only'};
 assert.equal(cloudflareStagingSelected(cf),true);assert.equal(hybridStagingConfigured(cf,now),true);
 assert.equal(hybridStagingConfigured({...cf,CLOUDFLARE_API_TOKEN:''},now),false);
 assert.equal(hybridStagingConfigured({...cf,VERCEL_GIT_COMMIT_REF:'engine/universal-assets-v2-current'},now),false);
 assert.equal(cloudflareStagingSelected({...cf,VERCEL_ENV:'production'}),false);
 assert.equal(hybridStagingConfigured({...cf,PLAYMINT_PAID_AI_DISABLED:'1'},now),false);
});

test('PixelLab evaluation is opt-in, branch restricted, credential gated and bounded',()=>{
 const cf={...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only',PIXELLAB_API_KEY:'test-only',PLAYMINT_STAGING_PIXELLAB_ENABLED:'1'};
 assert.equal(pixellabStagingConfigured(cf,now),true);
 for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'other'},{PIXELLAB_API_KEY:''},{PLAYMINT_STAGING_PIXELLAB_ENABLED:'0'},{PLAYMINT_PAID_AI_DISABLED:'1'}])assert.equal(pixellabStagingConfigured({...cf,...patch},now),false);
 assert.equal(pixellabStagingCeiling('estimate'),6000);assert.equal(pixellabStagingCeiling('start',10),70000);assert.equal(pixellabStagingCeiling('start',12),null);assert.equal(pixellabStagingCeiling('poll'),null);
});


test('persistent Cloudflare admits guests and verified accounts without a campaign expiry, but never bypasses isolation or emergency pause',async()=>{
 const {stagingCreationAllowed}=await import('../server/paidAiPolicy.js');
 const cf={...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only',PIXELLAB_API_KEY:'test-only',PLAYMINT_STAGING_PIXELLAB_ENABLED:'1',PLAYMINT_STAGING_AI_EXPIRES_AT:undefined,PLAYMINT_STAGING_TESTER_ID:undefined};
 const later=Date.parse('2027-06-01T00:00:00Z');
 assert.equal(hybridStagingConfigured(cf,later),true);
 assert.equal(pixellabStagingConfigured(cf,later),true);
 assert.equal(geminiPaidAiIsPaused(cf,later),false);
 assert.equal(stagingCreationAllowed({isAuth:false,admissionIp:'192.0.2.1'},cf),true);
 assert.equal(stagingCreationAllowed({isAuth:true,userId:id},cf),true);
 assert.equal(stagingCreationAllowed({isAuth:false,admissionIp:'192.0.2.1',unverifiedToken:true},cf),false);
 assert.equal(stagingCreationAllowed({isAuth:false,admissionIp:'unknown'},cf),false);
 assert.equal(stagingCreationAllowed({isAuth:false,admissionIp:'192.0.2.1'},env),false);
 for(const patch of [{VERCEL_ENV:'production'},{PLAYMINT_PAID_AI_DISABLED:'1'},{PLAYMINT_GAME_ADMISSION_NAMESPACE:'other'},{PLAYMINT_LIBRARY_ONLY:'1'},{CLOUDFLARE_API_TOKEN:''}]){
  assert.equal(hybridStagingConfigured({...cf,...patch},later),false);
 }
});
test('staging PixelLab poll token is bound to the exact job, identity and expiry',async()=>{
 const {issueStagingPollToken,verifyStagingPollToken}=await import('../server/paidAiPolicy.js');
 const cf={...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_PROVIDER:'cloudflare'};
 const guest={isAuth:false,admissionIp:'192.0.2.1'},job='fixture-job';
 const token=issueStagingPollToken(job,guest,cf,now);
 assert.ok(token);
 assert.equal(verifyStagingPollToken(token,job,guest,cf,now),true);
 assert.equal(verifyStagingPollToken(token,'other-job',guest,cf,now),false);
 assert.equal(verifyStagingPollToken(token,job,{...guest,admissionIp:'192.0.2.2'},cf,now),false);
 assert.equal(verifyStagingPollToken(token,job,guest,cf,now+20*60*1000),false);
 assert.equal(verifyStagingPollToken(token.slice(0,-1),job,guest,cf,now),false);
 assert.equal(verifyStagingPollToken(null,job,guest,cf,now),false);
});


test('PixelLab staging sprite and text animation proxy uses exact API contracts, shared ledger, signed polls, and no retry on safety',async t=>{
 const {default:handler}=await import('../api/animate.js');
 const cf={...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only',PIXELLAB_API_KEY:'test-only',PLAYMINT_STAGING_PIXELLAB_ENABLED:'1',PLAYMINT_PAID_AI_DISABLED:'0'};
 const saved=Object.fromEntries(Object.keys(cf).map(k=>[k,process.env[k]]));Object.assign(process.env,cf);
 t.after(()=>{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 const png=Buffer.alloc(32);Buffer.from('89504e470d0a1a0a','hex').copy(png);png.write('IHDR',12);png.writeUInt32BE(128,16);png.writeUInt32BE(128,20);
 const image=png.toString('base64'),job='12345678-1234-1234-1234-123456789abc',calls=[];
 let decline=false;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  const u=new URL(url),body=options?.body?JSON.parse(options.body):null;
  calls.push({path:u.pathname,body});
  const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
  if(u.hostname==='api.pixellab.ai'){
   if(decline)return reply({detail:'content policy moderation'},422);
   if(u.pathname.endsWith('/create-image-pixflux'))return reply({image:{base64:image},usage:{type:'usd',usd:0.00848}});
   if(u.pathname.endsWith('/animate-with-text-v3'))return reply({background_job_id:job,status:'processing'},202);
   if(u.pathname.endsWith('/'+job))return reply({status:'completed',last_response:{images:Array(5).fill({base64:image})},usage:{type:'usd',usd:0.0192461927}});
  }
  if(u.pathname.endsWith('/game_admission_claim'))return reply('claimed');
  if(u.pathname.endsWith('/game_admission_finish_call'))return reply('finished');
  if(u.pathname.endsWith('/ai_budget_reserve'))return reply('reserved');
  if(u.pathname.endsWith('/ai_budget_transition'))return reply(body.p_action==='dispatch'?'dispatched':'settled');
  throw Error('Unexpected mocked route '+u.pathname);
 });
 async function request(body,ip='192.0.2.1'){
  let status,payload;const res={setHeader(){},status(v){status=v;return this;},json(v){payload=v;return this;}};
  await handler({method:'POST',headers:{'x-vercel-forwarded-for':ip,'x-playmint-game-run':'12345678-1234-1234-1234-123456789abd'},body},res);
  return {status,payload};
 }
 const sprite=await request({action:'sprite',description:'Original samurai game character',view:'side'});
 assert.equal(sprite.status,200);assert.equal(sprite.payload.image,image);
 const call=calls.find(c=>c.path.endsWith('/create-image-pixflux'));
 assert.deepEqual(call.body.image_size,{width:128,height:128});assert.equal(call.body.view,'side');assert.equal(call.body.no_background,true);
 const reserve=calls.find(c=>c.path.endsWith('/ai_budget_reserve'));assert.equal(reserve.body.p_provider,'pixellab');assert.equal(reserve.body.p_operation,'start');assert.equal(reserve.body.p_model,'create-image-pixflux');assert.equal(reserve.body.p_ceiling,15000);
 const settled=calls.find(c=>c.path.endsWith('/ai_budget_transition')&&c.body.p_action==='settle');assert.equal(settled.body.p_estimate,8480);
 const start=await request({action:'text-start',firstFrame:image,motion:'jump',frameCount:4});
 assert.equal(start.status,200);assert.equal(start.payload.jobId,job);assert.ok(start.payload.pollToken);
 const anim=calls.find(c=>c.path.endsWith('/animate-with-text-v3'));assert.equal(anim.body.frame_count,4);assert.equal(anim.body.enhance_prompt,false);assert.equal(anim.body.first_frame.base64,image);
 const blocked=await request({action:'poll',jobId:job,pollToken:start.payload.pollToken},'192.0.2.2');assert.equal(blocked.status,403);
 const poll=await request({action:'poll',jobId:job,pollToken:start.payload.pollToken});assert.equal(poll.status,200);assert.equal(poll.payload.images.length,5);
 const animationReserve=calls.filter(c=>c.path.endsWith('/ai_budget_reserve')).find(c=>c.body.p_model==='animate-with-text-v3');
 const reconciliation=calls.find(c=>c.path.endsWith('/ai_budget_transition')&&c.body.p_action==='reconcile');
 assert.equal(reconciliation.body.p_id,animationReserve.body.p_id);assert.equal(reconciliation.body.p_estimate,19247);assert.equal(reconciliation.body.p_namespace,'staging-validation');
 decline=true;
 const before=calls.filter(c=>c.path.endsWith('/create-image-pixflux')).length;
 const refusal=await request({action:'sprite',description:'Game character',view:'side'});assert.equal(refusal.payload.kind,'safety');
 assert.equal(calls.filter(c=>c.path.endsWith('/create-image-pixflux')).length,before+1);
});
test('PixelLab actor routing accepts only quality-verified motion for reuse',async()=>{
 const {acceptedArtProvider}=await import('../src/game/assetPipeline/catalogQualification.js');
 assert.equal(acceptedArtProvider({provider:'pixellab',model:'animate-with-text-v3',motionVerified:true,visualQuality:{status:'pass'}}),true);
 assert.equal(acceptedArtProvider({provider:'pixellab',model:'animate-with-text-v3',motionVerified:false,visualQuality:{status:'pass'}}),false);
 assert.equal(acceptedArtProvider({provider:'pixellab',model:'animate-with-text-v3',motionVerified:true,visualQuality:{status:'invalid'}}),false);
});


test('Text V3 includes the original input plus eight generated frames; trim only a verified reference',async()=>{
 const {normalizeTextAnimationFrames,sameVisibleRgba,TEXT_ANIMATION_TIMEOUT_MS}=await import('../src/game/assetPipeline/textAnimationContract.js');
 const source=new Uint8Array([9,8,7,255,1,2,3,0]);
 const input=new Uint8Array([9,8,7,255,0,0,0,0]);
 const frames=Array.from({length:8},(_,i)=>new Uint8Array([i,8,7,255,0,0,0,0]));
 assert.equal(sameVisibleRgba(source,input),true);
 assert.deepEqual(normalizeTextAnimationFrames([input,...frames],8,source,sameVisibleRgba),frames);
 assert.deepEqual(normalizeTextAnimationFrames(frames,8,source,sameVisibleRgba),frames);
 assert.equal(normalizeTextAnimationFrames([frames[0],...frames],8,source,sameVisibleRgba),null);
 assert.equal(normalizeTextAnimationFrames(frames.slice(0,7),8,source,sameVisibleRgba),null);
 assert.deepEqual(normalizeTextAnimationFrames([input,...frames.slice(0,4)],4,source,sameVisibleRgba),frames.slice(0,4));
 assert.equal(sameVisibleRgba(new Uint8Array([9,8,7,254]),new Uint8Array([9,8,7,255])),false);
 assert.ok(TEXT_ANIMATION_TIMEOUT_MS>=180000);
});

 test('signed animation receipt cannot be altered to reconcile a different attempt',async()=>{
 const {issueStagingPollToken,readStagingPollToken}=await import('../server/paidAiPolicy.js');
 const cf={...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_PROVIDER:'cloudflare'};
 const guest={isAuth:false,admissionIp:'192.0.2.1'},job='fixture-job',attempt='12345678-1234-1234-1234-123456789abc';
 const token=issueStagingPollToken(job,guest,cf,now,attempt);
 assert.equal(readStagingPollToken(token,job,guest,cf,now).attemptId,attempt);
 assert.equal(readStagingPollToken(token.replace(attempt,'12345678-1234-1234-1234-123456789abd'),job,guest,cf,now),null);
 assert.equal(readStagingPollToken(token,job+'x',guest,cf,now),null);
 });


test('only fully isolated metered Cloudflare staging uses the per-game admission instead of the legacy image quota',async()=>{
 const {usesStagingAdmissionOnly}=await import('../server/paidAiPolicy.js');
 const cf={...env,VERCEL_GIT_COMMIT_REF:'feat/contextual-world-details',PLAYMINT_STAGING_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only'};
 assert.equal(usesStagingAdmissionOnly(cf,now),true);
 assert.equal(usesStagingAdmissionOnly(env,now),false);
 for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{PLAYMINT_GAME_ADMISSION_NAMESPACE:undefined},{PLAYMINT_AI_BUDGET_NAMESPACE:undefined},{SUPABASE_URL:'https://pxtpktbykarmrigrvkth.supabase.co'},{PLAYMINT_PAID_AI_DISABLED:'1'},{CLOUDFLARE_API_TOKEN:''}]){
  assert.equal(usesStagingAdmissionOnly({...cf,...patch},now),false);
 }
});
