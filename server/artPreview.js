import process from 'node:process';
export function isArtPreview(env) {
  return env.VERCEL_ENV === 'preview' && ['preview/advanced-world-art','integration/playmint-unified-engine'].includes(env.VERCEL_GIT_COMMIT_REF);
}
// The beta has its own public account key. Production credentials never enter an art preview.
export function betaAccounts(env, localPreview=false) {
  if (!(localPreview || (isArtPreview(env) && env.VERCEL_GIT_COMMIT_REF === 'integration/playmint-unified-engine'))) return null;
  const url = env.PM_ART_STAGING_DB_URL;
  const key = env.PM_BETA_PUBLISHABLE_KEY;
  return url === 'https://fcvohqfyoxdwunqdsthc.supabase.co' && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key || '') ? {url, key} : null;
}
export function blockArtPreview(req,res) {
  if (!isArtPreview(process.env)) return false;
  res.setHeader('Cache-Control','no-store');
  res.status(503).json({error:'This artwork preview uses local libraries only.'});
  return true;
}
