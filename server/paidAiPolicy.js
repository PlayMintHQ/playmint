import process from 'node:process';
import { generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';
import { isIsolatedEnvironment } from './environmentIsolation.js';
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

export function respondPaidAiPaused(res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({ kind: 'paused', error: generationFailureMessage('paused') });
}
