const MESSAGES = {
  paused: 'New AI artwork is paused right now. You can play existing games or use built-in artwork.',
  'provider-paused': 'New AI artwork is paused by PlayMint while we check the generation budget. You can still play existing games or use built-in artwork.',
  'budget-limit': 'PlayMint’s AI artwork budget can’t cover this request right now. You can play existing games or use built-in artwork while you wait.',
  'budget-unavailable': 'New AI artwork is temporarily unavailable. You can play existing games or use built-in artwork.',
  'budget-unpriced': 'This AI artwork option is temporarily unavailable. You can play existing games or use built-in artwork.',
  'game-quota': 'Your AI creation allowance is in use or has been reached for the last 24 hours. You can still play cached or built-in games.',
  'game-admission-unavailable': 'New AI creation is temporarily unavailable. You can still play cached or built-in games.',
  'game-admission-expired': 'This AI creation session ended. You can start again or use built-in artwork.',
  'game-admission-attempts': 'This creation reached its artwork attempt limit. Try a cached or built-in game.',
  billing: 'The artwork provider has a billing or credit restriction. This is not your personal creation allowance. Please use existing games or built-in artwork for now.',
  quota: 'The artwork provider has reached a usage limit. This is separate from your PlayMint creation allowance. Please try again when the provider is available. You can still play existing games.',
  auth: 'The AI art service is temporarily unavailable. Please try again later.',
  'no-key': 'The AI art service is temporarily unavailable. Please try again later.',
  'model-unavailable': 'The artwork model is temporarily unavailable. Please try again later.',
  'invalid-request': 'This artwork request could not be processed. Try adjusting your prompt.',
  network: 'AI art could not be generated right now. Please try again later.',
  timeout: 'Artwork generation took too long. Please try again later.',
  safety: 'The artwork provider declined this artwork request. It may be a provider moderation decision on the generated request or reference image, not necessarily your game description. No automatic retry of the rejected artwork will be attempted.',
  'no-image': 'The AI art service did not return a usable image. Please try again.',
  'bad-output': 'The AI art service returned an incomplete result. Please try again.',
  'animation-quality': 'Artwork was generated, but the character animation did not pass the movement quality check. The game has not been published.',
  'asset-processing': 'Artwork was generated, but its local processing or quality check failed. The game has not been published.',
  'response-size': 'The generated artwork response exceeded the safe delivery size. The game has not been published.',
};

export const generationFailureMessage = (kind) => MESSAGES[kind] || MESSAGES.network;
export const mayRetryGeneration = kind => !['billing','paused','provider-paused','budget-limit','budget-unavailable','budget-unpriced','safety','animation-quality','asset-processing'].includes(kind);

export function generationErrorStatus(error) {
  for (const value of [error?.status, error?.statusCode, error?.code]) {
    const status = Number(value);
    if (Number.isInteger(status) && status >= 400 && status <= 599) return status;
  }
  return null;
}

export function classifyGenerationError(error) {
  const status = generationErrorStatus(error);
  const message = String(error?.message || '');
  const details = `${message} ${error?.status || ''} ${error?.code || ''} ${error?.name || ''}`;
  if (status === 402 || /\bcredits? (?:are |is |have been )?(?:depleted|exhausted)\b|\b(?:insufficient|depleted|exhausted) (?:(?:prepaid|prepayment|billing) )?credits\b/i.test(message)) {
    return 'billing';
  }
  if (error?.kind !== 'network' && Object.hasOwn(MESSAGES, error?.kind)) return error.kind;
  if (status === 429 || /resource[_ ]exhausted|rate limit|quota exceeded/i.test(details)) return 'quota';
  if (status === 401 || status === 403 || /api[_\s-]?key.*(?:invalid|not configured)|permission[_\s-]?denied|unauthoriz|invalid authentication/i.test(details)) {
    return 'auth';
  }
  if (status === 404 || /\bmodels?\b.{0,100}\b(?:not found|not supported|not available|does not exist)\b/i.test(details)) {
    return 'model-unavailable';
  }
  if (status === 400 || status === 422 || /invalid[_ ]argument/i.test(details)) return 'invalid-request';
  if (status === 408 || status === 504 || /deadline[_ ]exceeded|timed out|timeout/i.test(details)) return 'timeout';
  return 'network';
}

export function generationFailureCause(error) {
  for (let current = error, depth = 0; current && depth < 6; current = current.cause, depth++) {
    if (Object.hasOwn(MESSAGES, current.kind)) return current;
  }
  return error;
}

export const isSharedSpendRestriction = (kind) => [
  'paused', 'budget-limit', 'budget-unavailable', 'game-quota', 'game-admission-unavailable',
  'game-admission-expired', 'game-admission-attempts',
].includes(kind);
export const isSpendRestriction = (kind) => isSharedSpendRestriction(kind) || ['provider-paused', 'budget-unpriced'].includes(kind);
// The Cloudflare staging text and image endpoints share the provider's quota.
 // Stop this creation after a quota refusal instead of spending more on other slots.
const sharedQuotaPreview=()=>{try{return !!import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW;}catch{return false;}};
export const stopsSharedQuota = (error, sharedQuota = sharedQuotaPreview()) => sharedQuota && generationFailureCause(error)?.kind === 'quota';
export const stopsImageRun = (error, sharedQuota = sharedQuotaPreview()) => isSpendRestriction(error?.kind) || ['auth', 'no-key', 'billing'].includes(error?.kind) || stopsSharedQuota(error, sharedQuota);

// Safe bounded internal diagnostics, not raw provider messages or user prompts.
export function motionFailureDiagnostic(error){
 for(let current=error,depth=0;current&&depth<6;current=current.cause,depth++){
  const stage=current.motionStage;
  if(!['rig-parts','rig-poses','rig-render','vision-review','pixel-motion','motion-contract'].includes(stage))continue;
  const slot=typeof current.slot==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(current.slot)?current.slot:null;
  const issue=stage==='rig-parts'?String(current.message||'').match(/(?:head|torso|upperArm|foreArm|thigh|shin):(?:empty|clipped|background|multiple-parts)|grid-count|missing-or-empty-part|head-torso-proportions|limb-proportions|outer-edge-clipped|ambiguous-layout|sheet-background|guide-proportions/)?.[0]||null:null;
  const motionIssues=['missing-verdict','requested-identity','identity-or-isolation','orientation-count','invalid-orientation','action-mismatch','incomplete-group','pixel-motion'];
  return {stage,slot,issue:issue||(['vision-review','motion-contract','pixel-motion'].includes(stage)&&motionIssues.includes(current.motionIssue)?current.motionIssue:null)};
 }
 return null;
}
