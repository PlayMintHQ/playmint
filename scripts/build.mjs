import { cloudflareStagingSelected, hybridStagingConfigured, pixellabStagingConfigured } from '../server/paidAiPolicy.js';
// The visual preview shares a Vercel project with the app. Start Vite in a
// separate process with an allowlist, before Vite or its plugins read settings.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { isVisualFixturePreview, isHybridStagingPreview, stagingAuthOrigin } from '../server/environmentIsolation.js';

const fixture = isVisualFixturePreview(process.env);
const env = fixture ? {
  PATH: process.env.PATH,
  NODE_ENV: 'production',
  VERCEL: '1',
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF,
} : process.env;
// Only public staging credentials and a UI flag may cross the build allowlist.
if(fixture&&isHybridStagingPreview(process.env)&&process.env.SUPABASE_URL===stagingAuthOrigin&&process.env.PLAYMINT_STAGING_SUPABASE_URL===stagingAuthOrigin&&/^sb_publishable_[a-zA-Z0-9_-]+$/.test(process.env.PLAYMINT_STAGING_PUBLISHABLE_KEY||'')&&process.env.SUPABASE_ANON_KEY===process.env.PLAYMINT_STAGING_PUBLISHABLE_KEY){
 // Bootstrap the isolated test account before private AI credentials exist.
 env.PLAYMINT_STAGING_AUTH_ENABLED='1';
 env.VITE_SUPABASE_URL=stagingAuthOrigin;
 env.VITE_SUPABASE_ANON_KEY=process.env.PLAYMINT_STAGING_PUBLISHABLE_KEY;
}
if(fixture&&hybridStagingConfigured(process.env)){
 env.PLAYMINT_STAGING_AI_ENABLED='1';
 if(cloudflareStagingSelected(process.env))env.PLAYMINT_STAGING_PROVIDER='cloudflare';
 if(pixellabStagingConfigured(process.env))env.PLAYMINT_STAGING_PIXELLAB_ENABLED='1';
}
// The new isolated preview runs its regression tests before compiling.
if (fixture && ['engine/universal-assets-v2-current','feat/contextual-world-details','experiment/visual-engine-library-first'].includes(process.env.VERCEL_GIT_COMMIT_REF)) {
  // Deterministic preview-only asset preparation: pinned archive hashes, no credentials.
  const run = (cmd,args) => {const result=spawnSync(cmd,args,{env:{...env,HOME:'/tmp'},stdio:'inherit'});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status??1);};
  run('python3',['-m','venv','/tmp/pm-native-venv']);
  run('/tmp/pm-native-venv/bin/python',['-m','pip','install','--disable-pip-version-check','Pillow==11.3.0']);
  run('/tmp/pm-native-venv/bin/python',['scripts/build_native_pixel_world.py','/tmp/pm-native-sources','public/assets/catalog-native-forest']);
  if(['feat/contextual-world-details','experiment/visual-engine-library-first'].includes(process.env.VERCEL_GIT_COMMIT_REF)){
    run('python3',['scripts/test_source_audio_import.py']);
    run('python3',['scripts/import_source_audio.py','public/assets/audio-library']);
    run('python3',['scripts/build_full_pixel_atlas.py','public/assets/full-pixel-atlas']);
    run('/tmp/pm-native-venv/bin/python',['scripts/import_native_source_library.py','/tmp/pm-native-sources','public/assets/native-source-library']);
    run('/tmp/pm-native-venv/bin/python',['scripts/build_native_animation_library.py','public/assets/native-source-library','public/assets/native-animation-library']);
    run('python3',['scripts/build_library_search_index.py']);
  }
  const tests = spawnSync(process.execPath, ['--test', 'tests/universalCatalog.test.js', 'tests/catalogPickups.test.js', 'tests/catalogStyleTerrain.test.js', 'tests/libraryPackReadiness.test.js', 'tests/catalogWorldPreview.test.js', 'tests/nativePixelFacing.test.js', 'tests/nativeWorld.test.js', 'tests/catalogCreator.test.js', 'tests/universalChests.test.js', 'tests/premiumLibrary.test.js', 'tests/hybridCreator.test.js', 'tests/hybridStaging.test.js','tests/cloudflareProvider.test.js', 'tests/universalPackRevision.test.js','tests/offlinePremium.test.js','tests/contextualWorld.test.js','tests/sourceDetailLibrary.test.js','tests/expandedWorldAudio.test.js','tests/libraryFirstResolver.test.js','tests/fullAtlasAudio.test.js','tests/contextualVariants.test.js','tests/advancedContextualAssets.test.js','tests/universalPrompt.test.js','tests/styleVariants.test.js','tests/librarySearch.test.js','tests/libraryCorrection.test.js','tests/preparedSourceCompletion.test.js','tests/promptWorldBrief.test.js','tests/animationRecovery.test.js','tests/pipelineScope.test.js','tests/sharedWorldV10.test.js','tests/actorStages.test.js','tests/openPromptPolicy.test.js','tests/automaticWorld.test.js','tests/creationProgress.test.js'], { env, stdio: 'inherit' });
  if (tests.error) throw tests.error;
  if (tests.status !== 0) process.exit(tests.status ?? 1);
}
if(fixture&&process.env.VERCEL_GIT_COMMIT_REF==='experiment/visual-engine-library-first'){
 const result=spawnSync(process.execPath,['--test','tests/visualEngineLab.test.js'],{env,stdio:'inherit'});
 if(result.error)throw result.error;if(result.status!==0)process.exit(result.status??1);
}
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const result = spawnSync(process.execPath, [vite, 'build', ...process.argv.slice(2)], { env, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
