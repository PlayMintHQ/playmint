import { GEMINI_PRICE as PRICE, PRICED_TEXT_MODEL, estimateGeminiUsageMicrousd } from '../src/game/assetPipeline/usagePricing.js';
export { PRICED_TEXT_MODEL };
const MAX_THOUGHT_TOKENS = 65536;
const count = (n) => Number.isSafeInteger(n) && n >= 0 ? n : null;

export function geminiBudgetProfile(model,outputTokenCap,inputUpperBound,{thinkingDisabled=false}={}) {
  const rate = PRICE.get(model);
  if (!rate) return null;
  const maxOutputTokens=Math.min(rate.outputLimit,outputTokenCap ?? rate.outputLimit);
  const inputLimit=Number.isSafeInteger(inputUpperBound) && inputUpperBound>0 ? Math.min(inputUpperBound,rate.inputLimit) : rate.inputLimit;
  // The SDK defines thinkingBudget:0 as disabled. Allow 8,192 extra
  // thinking tokens even on an explicitly disabled request.
  const thoughtAllowance=thinkingDisabled?8192:MAX_THOUGHT_TOKENS;
  const upper = rate.input * inputLimit + rate.output * maxOutputTokens + rate.thoughts * thoughtAllowance;
  return { ceiling: Math.ceil(upper * 1.10), maxOutputTokens };
}

export function geminiBudgetSettlement(result, model, isImage) {
  const usage = result?.usageMetadata;
  const input = count(usage?.promptTokenCount);
  const output = count(usage?.candidatesTokenCount);
  const thinking = count(usage?.thoughtsTokenCount);
  const rate = PRICE.get(model);
  const validOutput = isImage
    ? result?.candidates?.[0]?.content?.parts?.some((part) => part.inlineData?.data)
    : (() => { try { return JSON.parse(result?.text || 'null') != null; } catch { return false; } })();
  let estimate = null;
  const modelVersion = result?.modelVersion;
  const expectedModel = !modelVersion || modelVersion === model || modelVersion.startsWith(`${model}-`);
  if (rate && expectedModel) estimate=estimateGeminiUsageMicrousd(model,usage,isImage);
  return {
    p_outcome: validOutput ? 'succeeded' : 'failed',
    p_estimate: estimate,
    p_failure_kind: validOutput ? null : 'bad-output',
    p_usage: [input, output, thinking].some((value) => value !== null) ? { input, output, thinking } : null,
  };
}
