import process from 'node:process';
export function isArtPreview(env) {
  return env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'preview/advanced-world-art';
}
export function blockArtPreview(req,res) {
  if (!isArtPreview(process.env)) return false;
  res.setHeader('Cache-Control','no-store');
  res.status(503).json({error:'This artwork preview uses local libraries only.'});
  return true;
}
