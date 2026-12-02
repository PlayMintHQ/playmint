import process from 'node:process';
import { generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';

export const paidAiIsPaused = () =>
  (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'integration/public-beta') ||
  /^(true|1)$/i.test((process.env.PLAYMINT_PAID_AI_DISABLED || '').trim());

export function respondPaidAiPaused(res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({ kind: 'paused', error: generationFailureMessage('paused') });
}
