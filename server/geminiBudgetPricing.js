// Standard Gemini Developer API rates in USD per million tokens. These are
// numerically equal to microdollars per token. See docs/ai-budget-operations.md.
export const PRICED_TEXT_MODEL = 'gemini-3.1-flash-lite';
const PRICE = new Map([
  [PRICED_TEXT_MODEL, { input: 0.25, output: 1.50, thoughts: 1.50, inputLimit: 1048576, outputLimit: 8192 }],
  ['gemini-3.1-flash-lite-image', { input: 0.25, output: 30, thoughts: 1.50, inputLimit: 131072, outputLimit: 4096 }],
  ['gemini-3.1-flash-image', { input: 0.50, output: 60, thoughts: 3, inputLimit: 131072, outputLimit: 4096 }],
  ['gemini-3-pro-image', { input: 2, output: 120, thoughts: 12, inputLimit: 131072, outputLimit: 4096 }],
  ['gemini-2.5-flash-image', { input: 0.30, output: 30, thoughts: 2.50, inputLimit: 131072, outputLimit: 4096 }],
]);

const MAX_THOUGHT_TOKENS = 65536;
const count = (n) => Number.isSafeInteger(n) && n >= 0 ? n : null;

export function geminiBudgetProfile(model) {
  const rate = PRICE.get(model);
  if (!rate) return null;
  const upper = rate.input * rate.inputLimit + rate.output * rate.outputLimit + rate.thoughts * MAX_THOUGHT_TOKENS;
  return { ceiling: Math.ceil(upper * 1.10), maxOutputTokens: rate.outputLimit };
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
  if (rate && expectedModel && input !== null && output !== null && (!isImage || output > 0)) {
    // Prefer provider image/text token breakdown. If absent, price output at
    // the more conservative image rate rather than guess the split.
    const details = Array.isArray(usage.candidatesTokensDetails) ? usage.candidatesTokensDetails : [];
    const text = details.filter((d) => d.modality === 'TEXT').reduce((sum, d) => sum + (count(d.tokenCount) ?? 0), 0);
    const textTokens = isImage ? Math.min(text, output) : 0;
    estimate = Math.ceil(input * rate.input + (output - textTokens) * rate.output + (textTokens + (thinking ?? 0)) * rate.thoughts);
    if (!Number.isSafeInteger(estimate) || estimate > 1000000000000) estimate = null;
  }
  return {
    p_outcome: validOutput ? 'succeeded' : 'failed',
    p_estimate: estimate,
    p_failure_kind: validOutput ? null : 'bad-output',
    p_usage: [input, output, thinking].some((value) => value !== null) ? { input, output, thinking } : null,
  };
}
