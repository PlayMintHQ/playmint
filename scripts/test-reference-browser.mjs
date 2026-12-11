// Isolated UI contract tests. All accounts, analysis and generation are mocked.
// No staging/production accounts, provider calls, keys or paid operations.
// Optional: PM_REFERENCE_BROWSER_DIR reuses an existing temporary npm install.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, access } from 'node:fs/promises';
import { brotliDecompressSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import sharp from 'sharp';

const work = await mkdtemp(join(tmpdir(), 'playmint-reference-ui-'));
const dependencies = process.env.PM_REFERENCE_BROWSER_DIR || join(work, 'runtime');
const output = process.env.PM_REFERENCE_QA_OUT || join(tmpdir(), 'playmint-reference-ui-results-' + Date.now());
const limits = { maxFiles: 2, maxImages: 1, maxDocuments: 1, maxImageBytes: 1048576,
  maxDocumentBytes: 1048576, maxPdfPages: 5, maxTextChars: 20000 };
let server, browser, page;
const commands = (command, args, options = {}) => {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(command + ' failed');
};

try {
  try { await access(join(dependencies, 'node_modules/@sparticuz/chromium/build/index.js')); }
  catch { commands('npm', ['install', '--prefix', dependencies, '--no-save', '--ignore-scripts', '--no-fund', '--no-audit',
    '@sparticuz/chromium@131.0.1', 'playwright-core@1.49.1']); }
  const { default: binary } = await import(join(dependencies, 'node_modules/@sparticuz/chromium/build/index.js'));
  const { chromium } = await import(join(dependencies, 'node_modules/playwright-core/index.mjs'));
  const libs = join(work, 'linux-libs');
  await mkdir(libs);
  const tar = join(work, 'libraries.tar');
  await writeFile(tar, brotliDecompressSync(await readFile(join(dependencies, 'node_modules/@sparticuz/chromium/bin/al2023.tar.br'))));
  commands('tar', ['xf', tar, '-C', libs]);
  const entries = await readdir(libs, { recursive: true });
  const directories = entries.filter(name => name.endsWith('/lib') || name === 'lib').map(name => join(libs, name));
  const executablePath = await binary.executablePath();
  const browserEnv = { PATH: process.env.PATH, TMPDIR: work,
    LD_LIBRARY_PATH: [...directories, '/tmp', process.env.LD_LIBRARY_PATH].filter(Boolean).join(':'), FONTCONFIG_PATH: '/tmp/fonts' };
  const deps = spawnSync('ldd', [executablePath], { env: browserEnv, encoding: 'utf8' }).stdout || '';
  assert(!deps.includes('not found'), 'Missing browser libraries: ' + deps);

  const entry = `import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {AuthContext,DISABLED_AUTH} from '/src/auth/authContext.js';
    import ScreenZero from '/src/components/ScreenZero.jsx';
    import QuickEditOverlay from '/src/components/QuickEditOverlay.jsx';
    window.__referenceSubmissions=[];window.__referenceGenerations=[];
    const quick=new URLSearchParams(location.search).has('quick');
    const props=quick?{isOpen:true,loading:false,mode:'platformer',onClose:()=>{},onSubmit:async(prompt,options)=>{
      window.__referenceSubmissions.push({prompt,options});return {applied:true,summary:'Mock applied'};
    }}:{onGenerate:()=>{},onStartTransition:()=>{},onCompleteTransition:()=>{},currentConfig:{}};
    createRoot(document.getElementById('root')).render(React.createElement(AuthContext.Provider,
      {value:{...DISABLED_AUTH,status:'authed',user:{id:'local-ui-fixture'}}},
      React.createElement(quick?QuickEditOverlay:ScreenZero,props)));`;
  const fixture = {
    name: 'references-ui-fixture',
    enforce: 'pre',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/__reference-ui')) return next();
        try {
          const html = await vite.transformIndexHtml(req.url, '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"/></head><body style="background:#17101e"><div id="root"></div><script type="module" src="/__qa-reference-entry.js"></script></body></html>');
          res.setHeader('Content-Type', 'text/html');res.end(html);
        } catch (error) { next(error); }
      });
    },
    resolveId(id, importer) {
      if (id === '/__qa-reference-entry.js') return '\0reference-fixture.js';
      if (id.endsWith('auth/supabaseClient.js')) return '\0reference-auth.js';
      if (id === '../game/geminiService' && importer?.endsWith('/ScreenZero.jsx')) return '\0reference-generation.js';
    },
    load(id) {
      if (id === '\0reference-fixture.js') return entry;
      if (id === '\0reference-auth.js') return `export const isAuthConfigured=()=>true;
        export async function getSupabase(){return {auth:{getSession:async()=>({data:{session:{access_token:'local-fixture-token'}}})}};}`;
      if (id === '\0reference-generation.js') return `export async function generateGameConfig(prompt,onProgress,options){
        window.__referenceGenerations.push({prompt,options});const error=new Error('Stopped at the local test generation boundary.');
        error.directorBlocked=true;throw error;}`;
    },
  };
  server = await createServer({ configFile: false, envFile: false, logLevel: 'error', plugins: [fixture, react()],
    server: { host: '127.0.0.1', port: 4419, strictPort: true },
    define: { 'import.meta.env.PLAYMINT_ART_PREVIEW': 'false', 'import.meta.env.PLAYMINT_GENERATIVE_BETA': 'false',
      'import.meta.env.PLAYMINT_UNIFIED_CREATOR': 'false' },
  });
  await server.listen();
  const origin = 'http://127.0.0.1:4419';
  browser = await chromium.launch({ executablePath, args: [...binary.args.filter(arg => arg !== '--single-process'), '--disable-webgl'], headless: true, env: browserEnv });
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const posts = [], errors = [], forbidden = [];
  let state = { state: 'coming-soon', eligible: false, plan: null, limits };
  let status = 200;
  let analysis = { referenceToken: 'signed-local-fixture', referenceIdentity: 'a'.repeat(64), hasImages: true,
    prompt: 'A samurai in a city. Image and document references.', editPrompt: 'Use the attached visual direction.',
    brief: { uncertainties: [] }, calls: [{ operation: 'reference-analysis', estimatedCost: 0 }] };
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    if (url.origin !== origin || (url.pathname.startsWith('/api/') && url.pathname !== '/api/references')) {
      forbidden.push(url.origin === origin ? url.pathname : url.origin);return route.abort();
    }
    if (url.pathname === '/api/references') {
      if (request.method() === 'GET') return route.fulfill({ status: 200, json: state });
      posts.push(request.postDataJSON());return route.fulfill({ status, json: analysis });
    }
    return route.continue();
  });
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => { errors.push(error.message); console.error('Reference UI runtime error:', error.message); });
  const visit = async quick => { await page.goto(origin + '/__reference-ui' + (quick ? '?quick=1' : '')); };
  const widget = () => page.getByTestId('prompt-references-create');
  await visit(false);
  await widget().getByRole('button', { name: 'Joindre une référence — Bientôt disponible' }).tap();
  assert(await widget().getByText(/Aucun abonnement ne les débloque/).isVisible());
  assert.equal(await widget().locator('input[type=file]').count(), 0);
  state = { ...state, state: 'locked', eligible: false, plan: 'free' };await visit(false);
  await widget().getByRole('button', { name: 'Joindre une référence — Dès Founder' }).tap();
  assert(await widget().getByText(/réservés aux comptes Founder/).isVisible());
  assert.equal(await widget().locator('input[type=file]').count(), 0);

  state = { ...state, state: 'ready', eligible: true, plan: 'founder' };await visit(false);
  await widget().getByRole('button', { name: 'Joindre une référence — Ajouter une référence' }).waitFor();
  const png = await sharp({ create: { width: 24, height: 24, channels: 4, background: '#835dbb' } }).png().toBuffer();
  const image = { name: 'hero.png', mimeType: 'image/png', buffer: png };
  const document = { name: 'story.md', mimeType: 'text/markdown', buffer: Buffer.from('The hero crosses a city. Three levels.') };
  const picker = page.waitForEvent('filechooser');
  await widget().getByRole('button', { name: 'Joindre une référence — Ajouter une référence' }).tap();
  await (await picker).setFiles(image);
  await widget().getByRole('img', { name: 'Aperçu de hero.png' }).waitFor();
  await widget().getByLabel('Usage de hero.png').selectOption('player');
  await widget().locator('input[type=file]').setInputFiles(document);
  assert.equal(await widget().locator('.pm-reference-file').count(), 2);
  assert.equal(posts.length, 0, 'No upload on selection');
  assert(await page.getByRole('button', { name: 'Quick Start', exact: true }).isDisabled());
  await page.getByRole('textbox', { name: 'Describe your game' }).fill('A samurai in a city');
  await page.locator('.mode-bubble.playable').filter({ hasText: 'Action Quest' }).tap();
  status = 402;analysis = { error: 'Le budget de référence est atteint.' };
  await page.getByRole('button', { name: 'Generate', exact: true }).tap();
  await widget().getByRole('alert').getByText(/budget de référence/).waitFor();
  assert.equal(await widget().locator('.pm-reference-file').count(), 2);
  assert.equal(await page.getByRole('textbox', { name: 'Describe your game' }).inputValue(), 'A samurai in a city');
  assert.equal((await page.evaluate(() => window.__referenceGenerations)).length, 0);
  assert.equal(posts[0].mode, 'platformer');assert.deepEqual(posts[0].files.map(file => file.role), ['player', 'rules']);
  assert(posts[0].files.every(file => file.data && !file.url));
  status = 200;analysis = { referenceToken: 'signed-local-fixture', referenceIdentity: 'a'.repeat(64), hasImages: true,
    prompt: 'A samurai in a city. Image and document references.', editPrompt: 'Use the attached visual direction.',
    brief: { uncertainties: ['Le document contient un passage illisible.'] }, calls: [] };
  await page.getByRole('button', { name: 'Generate', exact: true }).tap();
  await widget().getByRole('alert').getByText(/Précisez votre demande/).waitFor();
  assert.equal((await page.evaluate(() => window.__referenceGenerations)).length, 0);
  assert.equal(await widget().locator('.pm-reference-file').count(), 2);
  await mkdir(output, { recursive: true });
  await widget().screenshot({ path: join(output, 'references-mobile.png') });
  analysis.brief.uncertainties = [];
  await page.getByRole('button', { name: 'Generate', exact: true }).tap();
  await page.waitForFunction(() => window.__referenceGenerations.length === 1);
  const generated = (await page.evaluate(() => window.__referenceGenerations))[0];
  assert.equal(generated.prompt, analysis.prompt);assert.equal(generated.options.referenceToken, analysis.referenceToken);
  assert.equal(generated.options.referenceIdentity, analysis.referenceIdentity);assert.equal(generated.options.referenceHasImages, true);

  await visit(false);await widget().getByRole('button', { name: 'Joindre une référence — Ajouter une référence' }).waitFor();
  await widget().locator('input[type=file]').setInputFiles({ name: 'invalid.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await widget().getByRole('alert').getByText(/Choisissez une image/).waitFor();
  assert.equal(await widget().locator('.pm-reference-file').count(), 0);
  await widget().locator('input[type=file]').setInputFiles({ name: 'too-long.txt', mimeType: 'text/plain', buffer: Buffer.alloc(20001, 'a') });
  await widget().getByRole('alert').getByText(/caractères/).waitFor();
  assert.equal(await widget().locator('.pm-reference-file').count(), 0);
  await widget().locator('input[type=file]').setInputFiles(image);
  await widget().getByRole('button', { name: 'Retirer hero.png' }).tap();
  assert.equal(await widget().locator('.pm-reference-file').count(), 0);

  await visit(true);
  const quick = page.getByTestId('prompt-references-quick-edit');
  await quick.getByRole('button', { name: 'Joindre une référence — Ajouter une référence' }).waitFor();
  await quick.locator('input[type=file]').setInputFiles(image);
  await page.getByRole('textbox').fill('Use this character');
  await page.getByRole('button', { name: 'Apply', exact: true }).tap();
  await page.waitForFunction(() => window.__referenceSubmissions.length === 1);
  const submitted = (await page.evaluate(() => window.__referenceSubmissions))[0];
  assert.equal(submitted.prompt, analysis.editPrompt);
  assert.equal(submitted.options.referenceToken, analysis.referenceToken);
  assert.equal(submitted.options.referenceIdentity, analysis.referenceIdentity);
  assert.equal(submitted.options.referenceHasImages, true);
  assert.equal(submitted.options.referenceOriginalPrompt, 'Use this character');
  assert.equal(await quick.locator('.pm-reference-file').count(), 0);
  assert.deepEqual(errors, []);assert.deepEqual(forbidden, []);
  await writeFile(join(output, 'report.json'), JSON.stringify({ passed: true, viewport: { width: 390, height: 800 },
    scope: 'Real creation/Quick Edit components; local auth, reference analysis and generation boundary mocks',
    checks: ['coming-soon no purchase promise', 'Free locked', 'Founder file picker by touch', 'image preview and roles',
      'upload only on submit', 'server error retained', 'uncertainty blocks generation', 'creation transport', 'Quick Edit transport',
      'invalid types/text length', 'removal', 'zero external/provider calls'], analysisRequests: posts.length, errors, forbidden }, null, 2));
  console.log('REFERENCE UI PASS — mobile 390×800, local mocks, no external/provider calls. Evidence:', output);
} catch (error) {
  if (page) {
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: join(output, 'failure.png') }).catch(() => {});
    await writeFile(join(output, 'failure.txt'), error.message + '\n' + (await page.locator('body').innerText().catch(() => '')));
    console.error('Reference UI failure evidence:', output);
  }
  throw error;
} finally {
  await browser?.close();
  await server?.close();
  await rm(work, { recursive: true, force: true });
}
