import assert from 'node:assert/strict';
import { createServer } from 'vite';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });

const vite = await createServer({ server: { middlewareMode: true, hmr: false } });
try {
  const { buildPromptFallback, buildStaticBoot, describeFailure } = await vite.ssrLoadModule('/src/game/assetCache/index.js');
  const { generateGameConfig } = await vite.ssrLoadModule('/src/game/geminiService.js');
  const { applyCreationSettings } = await vite.ssrLoadModule('/src/game/gameplaySettings.js');
  const { encodeShareConfig, decodeShareConfig } = await vite.ssrLoadModule('/src/game/shareLink.js');
  const { getTheme } = await vite.ssrLoadModule('/src/game/themes.js');
  const prompt = 'A medieval castle at night with dangerous platforms.';
  const { config } = await generateGameConfig(prompt, undefined, { mode: 'action_quest' });
  assert.equal(config.themeKey, null);

  const reason = describeFailure(new Error('Test provider error'));
  const fallback = buildPromptFallback({
    ...config, gameId: 'old-art', secondaryThemeKey: 'lava',
    assetMeta: { slots: { background_far: {} } }, assetMetaLite: { slots: {} }, preloadedImages: { background_far: {} },
  }, 'ice', reason);
  assert.equal(fallback.fallbackReason, reason);
  assert.equal(fallback.config.staticNotice, `${reason} Playing with built-in artwork instead.`);
  assert.equal(fallback.config.gameName, 'Built-in Action Quest');
  assert.equal(fallback.config.themeKey, 'ice');
  assert.equal(getTheme(fallback.config.themeKey).floorTexture, 'winter_ground_1');
  for (const key of ['gameId', 'secondaryThemeKey', 'dynamicAssetUrls', 'assetMeta', 'assetMetaLite', 'preloadedImages']) {
    assert.equal(fallback.config[key], null, `${key} must not reintroduce the previous artwork`);
  }
  assert.equal(fallback.config.sourcePrompt, prompt);
  assert.deepEqual(fallback.config.layoutArray, config.layoutArray);

  const customized = applyCreationSettings(fallback.config, { actionEnemyCount: 0 });
  const shared = decodeShareConfig(encodeShareConfig(customized));
  assert.equal(shared.actionEnemyCount, 0);
  assert.equal(shared.gameType, 'platformer');
  assert.equal(shared.gameName, 'Built-in Action Quest');
  assert.equal(shared.themeKey, 'ice');
  assert.equal(shared.gameId, null);

  const quickStart = buildStaticBoot({ ...config, gameName: 'Glacier Quest', quickStartWorld: 'ice-kingdom' }, 'ice');
  assert.equal(quickStart.config.gameName, 'Glacier Quest');
  assert.equal(quickStart.config.quickStartWorld, 'ice-kingdom');
  console.log('Prompt fallback identity, artwork routing, zero enemies, sharing, and Quick Start identity passed.');
} finally {
  await vite.close();
}
