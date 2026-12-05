import { estimateGeminiUsd } from '../src/game/assetPipeline/usagePricing.js';

export const AI_ATTEMPT_EVENT = 'playmint.ai.provider-attempt.v1';

const recordedNumber = (value) => Number.isFinite(value) && value >= 0 ? value : null;

export function recordProviderAttempt({ provider, operation, model, outcome, status, failureKind, retry = false, usage, slot }) {
  let units = null;
  let estimatedMicrousd = null;
  if (provider === 'gemini') {
    const input = recordedNumber(usage?.promptTokenCount);
    const output = recordedNumber(usage?.candidatesTokenCount);
    const thinking = recordedNumber(usage?.thoughtsTokenCount);
    if ([input, output, thinking].some((count) => count !== null)) units = { input, output, thinking };
    // Image output tokens account for most of the estimate. A missing count
    // cannot be treated as a free image. Gemini can omit zero-valued counters.
    if (units && (operation !== 'image' || output > 0)) {
      estimatedMicrousd = Math.ceil(estimateGeminiUsd(operation === 'image', model, input ?? 0, output ?? 0, thinking ?? 0) * 1e6);
    }
  } else {
    const generations = recordedNumber(usage?.generations);
    if (generations !== null) units = { generations };
  }
  console.info(JSON.stringify({
    event: AI_ATTEMPT_EVENT, at: new Date().toISOString(), provider, operation, model,
    outcome, status, failureKind, retry, units, estimatedMicrousd, ...(typeof slot==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(slot)?{slot}:{}),
  }));
}
