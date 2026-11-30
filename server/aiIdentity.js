import process from 'node:process';

export async function resolveAiIdentity(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  let userId = null;
  if (token && url && anon) {
    try {
      const result = await fetch(`${url.replace(/\/+$/, '')}/auth/v1/user`, {
        headers: { apikey: anon, Authorization: `Bearer ${token}` },
        redirect: 'error', signal: AbortSignal.timeout(4000),
      });
      if (result.ok) userId = (await result.json())?.id || null;
    } catch { /* a missing identity is handled by the relevant gate */ }
  }
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown-guest';
  return {
    userId, isAuth: Boolean(userId), unverifiedToken: Boolean(token && !userId), ip,
    // Vercel overwrites its own forwarding header. Ignore client forwarding
    // headers for admission on local deployments and use the actual peer.
    admissionIp: process.env.VERCEL === '1'
      ? req.headers['x-vercel-forwarded-for']?.split(',')[0]?.trim() : req.socket?.remoteAddress,
  };
}
