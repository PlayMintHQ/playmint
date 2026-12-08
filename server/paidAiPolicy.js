import process from 'node:process';
import {isIP} from 'node:net';
import {createHmac,timingSafeEqual} from 'node:crypto';
import { generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';
import { isIsolatedEnvironment, isHybridStagingPreview, stagingAuthOrigin } from './environmentIsolation.js';
import { budgetDatabaseUrl } from './budgetDatabaseUrl.js';

// Release candidate: a production deployment must never fall back to the
// unmetered legacy path because a budget/admission variable is absent.
export function releaseBudgetConfigured(env, now = Date.now()) {
  const expiry = Date.parse(env.PLAYMINT_AI_BUDGET_EXPIRES_AT || '');
  const nextMonth = new Date(now);
  nextMonth.setUTCDate(1);
  nextMonth.setUTCHours(0, 0, 0, 0);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const campaignValid = Number.isFinite(expiry) && expiry > now && expiry <= nextMonth.getTime();
  const namespace = String(env.PLAYMINT_AI_BUDGET_NAMESPACE || '').trim();
  const admission = String(env.PLAYMINT_GAME_ADMISSION_NAMESPACE || '').trim();
  const secureDatabase = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(budgetDatabaseUrl(env));
  return campaignValid && env.PLAYMINT_PAID_AI_ENABLED === '1' &&
    /^[a-z0-9][a-z0-9_-]{0,63}$/.test(namespace) &&
    namespace === admission && secureDatabase &&
    Boolean(String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
}

export const operatorPausedAi = (env = process.env) => /^(true|1)$/i.test((env.PLAYMINT_PAID_AI_DISABLED || '').trim());
export const paidAiIsPaused = (env = process.env, now = Date.now()) => isIsolatedEnvironment(env) || operatorPausedAi(env) || !releaseBudgetConfigured(env, now);

// Strictly opt-in, separate credentials, independent ledger, one approved tester.
// Never turn on production AI or PixelLab from this staging policy.
// Diagnostic names only; never return environment values, keys or tester IDs.
// Cloudflare is an explicit isolated-branch choice, never a production fallback.
export const cloudflareStagingSelected=(env=process.env)=>isHybridStagingPreview(env)&&env.VERCEL_GIT_COMMIT_REF==='feat/contextual-world-details'&&env.PLAYMINT_STAGING_PROVIDER==='cloudflare';
export function hybridStagingReadiness(env=process.env,now=Date.now()){
 const expiry=Date.parse(env.PLAYMINT_STAGING_AI_EXPIRES_AT||'');
 const nextMonth=new Date(now);nextMonth.setUTCDate(1);nextMonth.setUTCHours(0,0,0,0);nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
 const requirements={
  deployment:isHybridStagingPreview(env),
  libraryOnlyOff:env.PLAYMINT_LIBRARY_ONLY==='0',
  operatorNotPaused:!operatorPausedAi(env),
  stagingDatabase:env.SUPABASE_URL===stagingAuthOrigin&&env.PLAYMINT_STAGING_SUPABASE_URL===stagingAuthOrigin,
  stagingPublicKey:/^sb_publishable_[a-zA-Z0-9_-]+$/.test(env.PLAYMINT_STAGING_PUBLISHABLE_KEY||'')&&env.SUPABASE_ANON_KEY===env.PLAYMINT_STAGING_PUBLISHABLE_KEY,
  stagingServiceRole:!!String(env.SUPABASE_SERVICE_ROLE_KEY||'').trim(),
  selectedProvider:!env.PLAYMINT_STAGING_PROVIDER||env.PLAYMINT_STAGING_PROVIDER==='gemini'||cloudflareStagingSelected(env),
  dedicatedGeminiKey:cloudflareStagingSelected(env)||!!String(env.PLAYMINT_STAGING_GEMINI_API_KEY||'').trim()&&(!env.GEMINI_API_KEY||env.PLAYMINT_STAGING_GEMINI_API_KEY!==env.GEMINI_API_KEY),
  cloudflareCredentials:!cloudflareStagingSelected(env)||(/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID||'')&&!!String(env.CLOUDFLARE_API_TOKEN||'').trim()),
  independentLedger:env.PLAYMINT_AI_BUDGET_NAMESPACE==='staging-validation'&&env.PLAYMINT_GAME_ADMISSION_NAMESPACE==='staging-validation',
  authorizedTester:cloudflareStagingSelected(env)||/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.PLAYMINT_STAGING_TESTER_ID||''),
  validExpiry:cloudflareStagingSelected(env)||(Number.isFinite(expiry)&&expiry>now&&expiry<=nextMonth.getTime())
 };
 const missing=Object.keys(requirements).filter(k=>!requirements[k]);
 return {ready:missing.length===0,missing};
}
export function hybridStagingConfigured(env=process.env,now=Date.now()){return hybridStagingReadiness(env,now).ready;}
// Per-creation admission already counts and bounds every image/start and support call.
// Do not stack the legacy daily image counter on the isolated, metered Cloudflare preview.
export const usesStagingAdmissionOnly=(env=process.env,now=Date.now())=>cloudflareStagingSelected(env)&&hybridStagingConfigured(env,now);
export const isHybridStagingTester=(identity,env=process.env)=>!!(identity?.isAuth&&identity.userId&&identity.userId===env.PLAYMINT_STAGING_TESTER_ID);
// Cloudflare preview is a persistent, metered guest-capable evaluation.
 // Production, emergency pause, dedicated credentials and admission remain unchanged.
export function stagingCreationAllowed(identity,env=process.env){
 if(!identity||identity.unverifiedToken)return false;
 if(!cloudflareStagingSelected(env))return isHybridStagingTester(identity,env);
 return identity.isAuth?!!identity.userId:!!isIP(identity.admissionIp||'');
}
const pollActor=id=>id?.isAuth&&id.userId?'account:'+id.userId:isIP(id?.admissionIp||'')?'guest:'+id.admissionIp:null;
const ATTEMPT_UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const pollSignature=(jobId,actor,expiry,secret,attemptId=null)=>createHmac('sha256',secret).update(JSON.stringify(attemptId?['playmint-staging-animation-v2',jobId,actor,expiry,attemptId]:['playmint-staging-animation-v1',jobId,actor,expiry])).digest('hex');
export function issueStagingPollToken(jobId,identity,env=process.env,now=Date.now(),attemptId=null){
 const actor=pollActor(identity),secret=env.SUPABASE_SERVICE_ROLE_KEY;
 if(!actor||!secret||!stagingCreationAllowed(identity,env)||attemptId!==null&&!ATTEMPT_UUID.test(attemptId))return null;
 const expiry=now+20*60*1000;
 return expiry+'.'+(attemptId?attemptId+'.':'')+pollSignature(jobId,actor,expiry,secret,attemptId);
}
export function readStagingPollToken(token,jobId,identity,env=process.env,now=Date.now()){
 if(typeof token!=='string'||!stagingCreationAllowed(identity,env))return null;
 const parts=token.split('.');if(parts.length!==2&&parts.length!==3)return null;
 const time=parts[0],sig=parts[parts.length-1],attemptId=parts.length===3?parts[1]:null;
 if(!/^\d{13}$/.test(time)||!/^\w{64}$/.test(sig)||!/^[a-f0-9]{64}$/.test(sig)||attemptId!==null&&!ATTEMPT_UUID.test(attemptId))return null;
 const expiry=Number(time),actor=pollActor(identity),secret=env.SUPABASE_SERVICE_ROLE_KEY;
 if(!actor||!secret||expiry<=now||expiry>now+20*60*1000)return null;
 if(!timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(pollSignature(jobId,actor,expiry,secret,attemptId),'hex')))return null;
 return {attemptId};
}
export function verifyStagingPollToken(token,jobId,identity,env=process.env,now=Date.now()){
 return !!readStagingPollToken(token,jobId,identity,env,now);
}
export const geminiPaidAiIsPaused=(env=process.env,now=Date.now())=>isHybridStagingPreview(env)?!hybridStagingConfigured(env,now):paidAiIsPaused(env,now);
export function respondPaidAiPaused(res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({ kind: 'paused', error: generationFailureMessage('paused') });
}

// Explicit, isolated PixelLab evaluation. Never changes the production gate.
export function pixellabStagingConfigured(env=process.env,now=Date.now()){
 return cloudflareStagingSelected(env)&&hybridStagingConfigured(env,now)&&env.PLAYMINT_STAGING_PIXELLAB_ENABLED==='1'&&!!String(env.PIXELLAB_API_KEY||'').trim();
}
// Conservative internal reservations based on public estimated USD prices.
// Actual provider credit usage is not a dollar invoice.
export function pixellabStagingCeiling(operation,frameCount=10){
 if(operation==='estimate')return 6000;
 if(operation==='start'&&frameCount===10)return 70000;
 return null;
}
