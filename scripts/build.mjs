// The visual preview shares a Vercel project with the app. Start Vite in a
// separate process with an allowlist, before Vite or its plugins read settings.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { isVisualFixturePreview, isConnectedStagingPreview, stagingAuthOrigin } from '../server/environmentIsolation.js';

const fixture = isVisualFixturePreview(process.env);
const env = fixture ? {
  PATH: process.env.PATH,
  NODE_ENV: 'production',
  VERCEL: '1',
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF,
} : process.env;
// Only the explicitly scoped public staging credentials may cross this allowlist.
if (isConnectedStagingPreview(process.env)) {
  const key = process.env.PLAYMINT_STAGING_PUBLISHABLE_KEY || '';
  if (process.env.PLAYMINT_STAGING_SUPABASE_URL !== stagingAuthOrigin || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) {
    throw new Error('Missing or invalid scoped staging public credentials.');
  }
  env.VITE_SUPABASE_URL = stagingAuthOrigin;
  env.VITE_SUPABASE_ANON_KEY = key;
  // Public UI flag only; paid requests remain independently gated on the server.
  env.PLAYMINT_STAGING_AI_ENABLED = process.env.PLAYMINT_STAGING_AI_ENABLED === '1' ? '1' : '0';
}
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const result = spawnSync(process.execPath, [vite, 'build', ...process.argv.slice(2)], { env, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
