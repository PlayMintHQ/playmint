import process from 'node:process';
import { generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';

import { isIsolatedEnvironment } from './environmentIsolation.js';

export const operatorPausedAi = () => /^(true|1)$/i.test((process.env.PLAYMINT_PAID_AI_DISABLED || '').trim());
export const paidAiIsPaused = () => isIsolatedEnvironment() || operatorPausedAi();

export function respondPaidAiPaused(res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({ kind: 'paused', error: generationFailureMessage('paused') });
}
