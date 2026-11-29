const IMAGE_OUTPUT_PRICE = {
  'gemini-3.1-flash-lite-image': 30,
  'gemini-3.1-flash-image': 60,
  'gemini-3-pro-image': 120,
  'gemini-nano-banana-2.1': 60,
  'gemini-2.5-flash-image': 30,
};

// USD per million tokens, using the existing PlayMint reporting estimates.
export function estimateGeminiUsd(isImage, model, input, output, thinking) {
  const inputPrice = isImage ? 0.5 : 0.30;
  const outputPrice = isImage ? (IMAGE_OUTPUT_PRICE[model] ?? 60) : 2.50;
  return (input * inputPrice + (output + thinking) * outputPrice) / 1e6;
}
