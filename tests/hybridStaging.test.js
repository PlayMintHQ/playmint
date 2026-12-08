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
