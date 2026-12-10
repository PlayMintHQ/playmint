// One refusal stops automatic work across both providers, including background
// repairs and fallback animation ladders. A new user request may try again.
let currentRequest = { refusal: null };

export const cacheOnlyBuild = import.meta.env?.VITE_PM_CACHE_ONLY === '1';

export function readCacheOnlyFlag() {
  if (cacheOnlyBuild) return true;
  try {
    return globalThis.localStorage?.getItem('PM_FORCE_CACHE') === '1';
  } catch {
    return false;
  }
}

export function beginGenerationRequest() {
  currentRequest = { refusal: null };
}

export async function guardedGeneration(request) {
  const run = currentRequest;
  if (run.refusal) throw run.refusal;
  if (readCacheOnlyFlag()) {
    throw Object.assign(new Error('Cache only is enabled.'), { kind: 'no-key' });
  }
  try {
    return await request();
  } catch (error) {
    if (error?.kind === 'quota') run.refusal = error;
    throw error;
  }
}
