import process from 'node:process';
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
export function hybridStagingConfigured(env=process.env,now=Date.now()){
 const expiry=Date.parse(env.PLAYMINT_STAGING_AI_EXPIRES_AT||'');
 const nextMonth=new Date(now);nextMonth.setUTCDate(1);nextMonth.setUTCHours(0,0,0,0);nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
 return isHybridStagingPreview(env)&&env.PLAYMINT_LIBRARY_ONLY==='0'&&!operatorPausedAi(env)&&
 env.SUPABASE_URL===stagingAuthOrigin&&
 env.PLAYMINT_STAGING_SUPABASE_URL===stagingAuthOrigin&&
 /^sb_publishable_[a-zA-Z0-9_-]+$/.test(env.PLAYMINT_STAGING_PUBLISHABLE_KEY||'')&&
 env.SUPABASE_ANON_KEY===env.PLAYMINT_STAGING_PUBLISHABLE_KEY&&
 !!String(env.SUPABASE_SERVICE_ROLE_KEY||'').trim()&&
 !!String(env.PLAYMINT_STAGING_GEMINI_API_KEY||'').trim()&&
 env.PLAYMINT_AI_BUDGET_NAMESPACE==='staging-validation'&&
 env.PLAYMINT_GAME_ADMISSION_NAMESPACE==='staging-validation'&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.PLAYMINT_STAGING_TESTER_ID||'')&&
 Number.isFinite(expiry)&&expiry>now&&expiry<=nextMonth.getTime();
}
export const isHybridStagingTester=(identity,env=process.env)=>!!(identity?.isAuth&&identity.userId&&identity.userId===env.PLAYMINT_STAGING_TESTER_ID);
export const geminiPaidAiIsPaused=(env=process.env,now=Date.now())=>isHybridStagingPreview(env)?!hybridStagingConfigured(env,now):paidAiIsPaused(env,now);
export function respondPaidAiPaused(res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({ kind: 'paused', error: generationFailureMessage('paused') });
}
