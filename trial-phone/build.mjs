import { build } from 'vite';
import { resolve } from 'node:path';

if (process.env.VERCEL_ENV !== 'preview') throw new Error('This build requires the Vercel Preview environment.');
await build({
  configFile: false,
  root: resolve('trial-phone'),
  publicDir: resolve('public'),
  build: { outDir: resolve('dist'), emptyOutDir: true }
});
