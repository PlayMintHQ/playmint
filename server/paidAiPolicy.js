import process from 'node:process';
import { generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';
import { isIsolatedEnvironment, isConnectedStagingPreview, stagingAuthOrigin } from './environmentIsolation.js';

// Release candidate: a production deployment must never fall back to the
// unmetered legacy path because a budget/admission variable is absent.
export function releaseBudgetConfigured(env) {
  const namespace = String(env.PLAYMINT_AI_BUDGET_NAMESPACE || '').trim();
  const admission = String(env.PLAYMINT_GAME_ADMISSION_NAMESPACE || '').trim();
  const secureDatabase = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(String(env.SUPABASE_URL || '').trim());
  return env.PLAYMINT_PAID_AI_ENABLED === '1' &&
    /^[a-z0-9][a-z0-9_-]{0,63}$/.test(namespace) &&
    namespace === admission && secureDatabase &&
    Boolean(String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
}

export const operatorPausedAi = (env = process.env) => /^(true|1)$/i.test((env.PLAYMINT_PAID_AI_DISABLED || '').trim());
// A separately enabled, time-bounded campaign on the independent staging DB.
// This never authorizes other preview branches, production credentials or PixelLab.
export function stagingGenerationConfigured(env = process.env, now = Date.now()) {
  const end = Date.parse(env.PLAYMINT_STAGING_AI_EXPIRES_AT || '');
  const today = new Date(now);
  const endDate = new Date(end);
  return Boolean(isConnectedStagingPreview(env) &&
    env.PLAYMINT_STAGING_AI_ENABLED === '1' && !operatorPausedAi(env) &&
    env.SUPABASE_URL === stagingAuthOrigin &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(env.SUPABASE_ANON_KEY || '') &&
    Boolean((env.SUPABASE_SERVICE_ROLE_KEY || '').trim()) &&
    Boolean((env.PLAYMINT_STAGING_GEMINI_API_KEY || '').trim()) &&
    env.PLAYMINT_AI_BUDGET_NAMESPACE === 'staging-validation' &&
    env.PLAYMINT_GAME_ADMISSION_NAMESPACE === 'staging-validation' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.PLAYMINT_STAGING_TESTER_ID || '') &&
    Number.isFinite(end) && end > now &&
    today.getUTCFullYear() === endDate.getUTCFullYear() && today.getUTCMonth() === endDate.getUTCMonth());
}
export const isStagingTester = (identity, env = process.env) =>
  Boolean(identity?.isAuth && identity.userId && identity.userId === env.PLAYMINT_STAGING_TESTER_ID);

export const paidAiIsPaused = (env = process.env) => isConnectedStagingPreview(env)
  ? !stagingGenerationConfigured(env)
  : isIsolatedEnvironment(env) || operatorPausedAi(env) || !releaseBudgetConfigured(env);

export function respondPaidAiPaused(res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({ kind: 'paused', error: generationFailureMessage('paused') });
}
