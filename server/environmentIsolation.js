import process from 'node:process';

// Preview builds can set NODE_ENV=production. Only the deployment environment
// identifies a production gateway. Everything else uses local test resources.
const foundationBranches = new Set([
  'feat/game-modes-foundation', 'feat/game-modes-visual-foundation', 'feat/creator-commercial-prep', 'feature/rpg-lite', 'feature/football-lite',
  'feature/fighting-arena', 'feature/racing-rush', 'feat/premium-art-coherence', 'feat/quest-world-polish', 'feat/premium-world-v2', 'feat/quest-animation-and-props', 'feat/shared-world-quality', 'feat/cost-recovery', 'feat/universal-asset-library', 'engine/universal-assets-v2-current', 'feat/contextual-world-details',
]);
// The existing independent staging database, never the production project.
export const stagingAuthOrigin = 'https://fcvohqfyoxdwunqdsthc.supabase.co';
export const isHybridStagingPreview = (env = process.env) =>
 env.VERCEL === '1' && env.VERCEL_ENV === 'preview' &&
 ['engine/universal-assets-v2-current','feat/contextual-world-details'].includes(env.VERCEL_GIT_COMMIT_REF) &&
 env.PLAYMINT_STAGING_AI_ENABLED === '1';
export const isStagingAuthPreview = (env = process.env) =>
 env.VERCEL === '1' && env.VERCEL_ENV === 'preview' &&
 ['engine/universal-assets-v2-current','feat/contextual-world-details'].includes(env.VERCEL_GIT_COMMIT_REF) &&
 env.PLAYMINT_STAGING_AUTH_ENABLED === '1';
export const isVisualFixturePreview = (env = process.env) =>
  env.VERCEL === '1' && env.VERCEL_ENV === 'preview' && ['experiment/visual-engine-library-first','feat/game-modes-visual-foundation', 'feat/creator-commercial-prep', 'release/guarded-beta-candidate', 'feat/premium-art-coherence', 'feat/quest-world-polish', 'feat/premium-world-v2', 'feat/quest-animation-and-props', 'feat/shared-world-quality', 'feat/cost-recovery', 'feat/universal-asset-library', 'engine/universal-assets-v2-current', 'feat/contextual-world-details'].includes(env.VERCEL_GIT_COMMIT_REF);

export const isIsolatedEnvironment = (env = process.env) =>
  env.VERCEL !== '1' || env.VERCEL_ENV !== 'production' || foundationBranches.has(env.VERCEL_GIT_COMMIT_REF);

export function unsafeServiceSetting(env = process.env) {
  if (!isIsolatedEnvironment(env)) return null;
  for (const key of ['SUPABASE_URL', 'VITE_SUPABASE_URL', 'VITE_BLOB_BASE_URL']) {
    if (!env[key]) continue;
    if(key==='VITE_SUPABASE_URL'&&(isHybridStagingPreview(env)||isStagingAuthPreview(env))&&env[key]===stagingAuthOrigin)continue;
    const url = URL.canParse(env[key]) && new URL(env[key]);
    if (!url || !['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return key;
  }
  return ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'VITE_GEMINI_API_KEY'].find(key => env[key]) || null;
}

export function rejectUnsafeServices(res) {
  if (!isVisualFixturePreview() && !unsafeServiceSetting()) return false;
  res.setHeader('Cache-Control', 'no-store');
  res.status(503).json({ error: 'Isolated services are unavailable.' });
  return true;
}
