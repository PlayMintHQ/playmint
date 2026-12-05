import assert from 'node:assert/strict';
import { createServer } from 'vite';
import handler from '../api/generate.js';
import { classifyGenerationError, generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';

const originalFetch = globalThis.fetch;
const originalWarn = console.warn;
const rawMarker = 'internal-provider-detail';

const statuses = [
  [402, 'Your prepayment credits are depleted.', 'billing'],
  [429, 'Resources exhausted.', 'quota'],
  [400, 'API_KEY_INVALID', 'auth'],
  [403, 'Permission denied.', 'auth'],
  [404, 'The selected model is not found.', 'model-unavailable'],
  [400, 'INVALID_ARGUMENT', 'invalid-request'],
  [408, 'Deadline exceeded.', 'timeout'],
  [503, 'Unavailable', 'network'],
];

function upstream(status, message) {
  return Response.json({ error: { code: status, message: `${message} ${rawMarker}` } }, { status });
}

async function gateway(action = 'image') {
  const res = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({ method: 'POST', headers: {}, body: { action, prompt: 'A medieval castle at night.' } }, res);
  return res;
}

for (const name of ['SUPABASE_URL', 'VITE_SUPABASE_URL', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
  delete process.env[name];
}
process.env.GEMINI_API_KEY = 'local-test-key';
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });

Object.assign(process.env, { VERCEL: '1', VERCEL_ENV: 'production' }); // Mock deployment with isolated transport.
const logged = [];
console.warn = (...args) => logged.push(args);
try {
  for (const [status, message, kind] of statuses) {
    let attempts = 0;
    globalThis.fetch = async () => { attempts++; return upstream(status, message); };
    const res = await gateway();
    assert.equal(res.statusCode, status);
    assert.deepEqual(res.body, { kind, error: generationFailureMessage(kind) });
    assert.equal(attempts, kind === 'invalid-request' ? 2 : 1);
    assert.deepEqual(logged.at(-1)[1], { status, kind, action: 'image', model: 'gemini-3.1-flash-image' });
  }
  assert.ok(!JSON.stringify(logged).includes(rawMarker));

  globalThis.fetch = async () => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [] } }] });
  assert.equal((await gateway()).body.kind, 'no-image');
  globalThis.fetch = async () => Response.json({ promptFeedback: { blockReason: 'SAFETY' }, candidates: [] });
  assert.equal((await gateway()).body.kind, 'safety');
  globalThis.fetch = async () => Response.json({ candidates: [{ content: { parts: [{ text: '{invalid' }] } }] });
  assert.equal((await gateway('json')).body.kind, 'bad-output');
  assert.equal(classifyGenerationError(new Error('Animation pool depleted')), 'network');
  assert.equal(classifyGenerationError(new Error('Model quota exceeded')), 'quota');
  assert.equal(classifyGenerationError(new Error('Insufficient prepaid credits')), 'billing');

  const vite = await createServer({ server: { middlewareMode: true, hmr: false } });
  try {
    globalThis.window = { location: { hostname: 'playmint.test' }, addEventListener() {} };
    const { generateImage, generateJson, resetUsageTally, getUsageTally } = await vite.ssrLoadModule('/src/game/assetPipeline/providers/geminiImage.js');
    const { generateOrRestoreAssets, buildPromptFallback, describeFailure } = await vite.ssrLoadModule('/src/game/assetCache/index.js');
    const { buildCostReport } = await vite.ssrLoadModule('/src/game/assetPipeline/costReport.js');

    resetUsageTally();
    for (const [status, , kind] of statuses) {
      globalThis.fetch = async () => Response.json({ kind, error: generationFailureMessage(kind) }, { status });
      await assert.rejects(generateImage({ prompt: 'Castle silhouette', label: 'background_far' }), { kind, status });
      await assert.rejects(generateJson({ prompt: 'Art direction', label: 'design' }), { kind, status });
      const call = getUsageTally().calls.at(-1);
      assert.equal(call.failureKind, kind);
      assert.equal(call.status, status);
      assert.equal(call.costUnknown, true);
    }
    const report = buildCostReport({ assetMeta: { cost: getUsageTally() } });
    assert.match(report, /16 call\(s\) have unknown charges/);
    globalThis.fetch = async () => new Response('Not Found', { status: 404 });
    await assert.rejects(generateImage({ prompt: 'Castle silhouette' }), { kind: 'network' });
    globalThis.fetch = async () => Response.json({ ok: true });
    await assert.rejects(generateImage({ prompt: 'Castle silhouette' }), { kind: 'no-image' });
    await assert.rejects(generateJson({ prompt: 'Art direction' }), { kind: 'bad-output' });

    const issued = [];
    globalThis.fetch = async (url, options) => {
      if (url === '/api/games/list') return Response.json({ games: [] });
      assert.equal(url, '/api/generate');
      issued.push(JSON.parse(options.body).action);
      return Response.json({ kind: 'billing', error: generationFailureMessage('billing') }, { status: 402 });
    };
    const config = { gameType: 'platformer', actionEnemyCount: 0, themeKey: null, gameName: 'Castle' };
    await assert.rejects(generateOrRestoreAssets({ config, userPrompt: 'A medieval castle at night.' }), {
      needsFallbackChoice: true, fallbackReason: generationFailureMessage('billing')+' Coherent artwork is not ready.',
    });
    assert.deepEqual(issued, ['json'], 'terminal art-direction failure must stop before any image requests');
    const billing = new Error('required slot failed', { cause: { kind: 'billing', message: rawMarker } });
    assert.equal(describeFailure(billing), generationFailureMessage('billing'));
    const fallback = buildPromptFallback(config, 'ice', describeFailure(billing));
    assert.equal(fallback.config.actionEnemyCount, 0);
    assert.equal(fallback.config.gameName, 'Built-in Action Quest');
    assert.ok(!fallback.config.staticNotice.includes(rawMarker));
  } finally {
    await vite.close();
  }
} finally {
  globalThis.fetch = originalFetch;
  console.warn = originalWarn;
}

console.log('Gateway classification, safe diagnostics, retry limits, unknown cost, and built-in fallback passed with mocked providers.');
