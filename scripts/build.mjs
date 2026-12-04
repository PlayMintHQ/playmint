// The visual preview shares a Vercel project with the app. Start Vite in a
// separate process with an allowlist, before Vite or its plugins read settings.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { isVisualFixturePreview } from '../server/environmentIsolation.js';

const fixture = isVisualFixturePreview(process.env);
const env = fixture ? {
  PATH: process.env.PATH,
  NODE_ENV: 'production',
  VERCEL: '1',
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: 'feat/game-modes-visual-foundation',
} : process.env;
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const result = spawnSync(process.execPath, [vite, 'build', ...process.argv.slice(2)], { env, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
