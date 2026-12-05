// Reuse the production Supabase URL already used by the browser and Auth.
// A server override must never direct the budget ledger at another project.
const productionOrigin = 'https://pxtpktbykarmrigrvkth.supabase.co';
export function budgetDatabaseUrl(env) {
  const clean = value => String(value || '').trim().replace(/\/+$/, '');
  const server = clean(env.SUPABASE_URL);
  const browser = clean(env.VITE_SUPABASE_URL);
  if (env.VERCEL === '1' && env.VERCEL_ENV === 'production') {
    if (server && browser && server !== browser) return '';
    const candidate = server || browser;
    return candidate === productionOrigin ? candidate : '';
  }
  return server;
}
