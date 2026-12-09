// The baseline trial uses only its dedicated ledger namespace on the existing PlayMint project.
const origin = 'https://pxtpktbykarmrigrvkth.supabase.co';
export function budgetDatabaseUrl(env) {
  const clean = value => String(value || '').trim().replace(/\/+$/, '');
  if (env.VERCEL_ENV === 'production' || env.VERCEL_GIT_COMMIT_REF !== 'develop/bogdan-baseline-ux') return '';
  const browser = clean(env.VITE_SUPABASE_URL);
  const server = clean(env.SUPABASE_URL);
  return browser === origin && (!server || server === origin) && Date.now() < Date.parse('2027-01-01T00:00:00Z') ? origin : '';
}
