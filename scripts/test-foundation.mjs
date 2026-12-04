import assert from 'node:assert/strict';
import { createServer } from 'vite';
import generate from '../api/generate.js';
import animate from '../api/animate.js';
import { unsafeServiceSetting } from '../server/environmentIsolation.js';
import { gameModes, playableModes } from '../src/game/modes/catalog.js';
import { encodeShareConfig, decodeShareConfig } from '../src/game/shareLink.js';
import { creationReport } from './report-creations.mjs';

let requests = 0;
globalThis.fetch = () => { requests++; throw new Error('Unexpected network request'); };
for (const stage of [undefined, 'development', 'preview']) {
  if (stage === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = stage;
  process.env.PLAYMINT_PAID_AI_DISABLED = '0';
  for (const [handler, action] of [[generate,'image'],[generate,'json'],[animate,'estimate'],[animate,'start'],[animate,'poll']]) {
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    await handler({ method: 'POST', headers: {}, body: { action } }, res);
    assert.deepEqual([res.code,res.body.kind], [503,'paused']);
  }
}
assert.equal(requests, 0);
assert.equal(unsafeServiceSetting({ VERCEL_ENV: 'production', BLOB_STORE_ID: 'test' }), 'BLOB_STORE_ID');
assert.equal(unsafeServiceSetting({ VERCEL: '1', VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'feature/rpg-lite',
  BLOB_STORE_ID: 'test' }), 'BLOB_STORE_ID');
for (const name of ['SUPABASE_URL','VITE_SUPABASE_URL','BLOB_READ_WRITE_TOKEN','VITE_BLOB_BASE_URL','VITE_GEMINI_API_KEY']) {
  assert.equal(unsafeServiceSetting({ [name]: 'https://remote.invalid' }), name);
}
assert.equal(unsafeServiceSetting({ SUPABASE_URL: 'http://127.0.0.1:4820' }), null);
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => 'stale-browser-key' } });
const vite = await createServer({ server: { middlewareMode: true, hmr: false } });
try {
  const { getGeminiKey } = await vite.ssrLoadModule('/src/game/assetPipeline/providers/geminiImage.js');
  const { generateGameConfig } = await vite.ssrLoadModule('/src/game/geminiService.js');
  const { normalizeMode } = await vite.ssrLoadModule('/src/game/savedGames/index.js');
  assert.equal(getGeminiKey(), '');
  assert.equal(gameModes.length, 7);
  assert.equal(playableModes.length, 3);
  assert.equal(normalizeMode('dodge'), 'runner');
  for (const mode of gameModes) {
    if (!mode.playable) {
      assert.equal(normalizeMode(mode.id), null);
      await assert.rejects(generateGameConfig('an endless runner', undefined, { mode: mode.id }), RangeError);
      continue;
    }
    for (const alias of [mode.id,mode.key,mode.gameType]) {
      const { config } = await generateGameConfig('a shooter in a snowy forest', undefined, { mode: alias });
      assert.equal(config.gameType, mode.gameType);
      assert.equal(normalizeMode(config.gameType), mode.gameType);
      assert.equal(decodeShareConfig(encodeShareConfig(config)).gameType, mode.gameType);
    }
    assert.equal(decodeShareConfig(btoa(JSON.stringify({ gameType: mode.gameType, gameName: 'Café' }))).gameName, 'Café');
  }
} finally { await vite.close(); }

const day = '2026-12-03';
const policy = { opportunity_eur: .01, optimization_eur: .02, persistent_days: 3, critical_eur: .05,
  quota_fraction: .25, margin_floor: .50, retry_alert_count: 1 };
const dates = ['2026-12-01','2026-12-02',day];
const common = { subject: 'a', mode: 'runner', plan: 'creator' };
const data = { day, namespace: 'fixture', thresholds: policy, limits: { creator: 3 },
  creations: dates.map(day => ({ ...common, day, month: '2026-12-01', state: 'completed', reused: 8, generated: 1 })),
  attempts: dates.map(day => ({ ...common, day, estimatedUsd: .0625, billedEur: .05, retry: true, outcome: 'failed' })) };
const inputs = { namespace: 'fixture', day, activeSubjects: { creator: ['a','b','c','d'] },
  finance: { creator: { netRevenueExVatEur: 1, otherVariableCostEur: .4 } }, eurPerUsd: Object.fromEntries(dates.map(d => [d,.8])) };
const report = creationReport(data, inputs);
assert.equal(report.byPlan.creator.quotaFraction, .25);
assert.equal(report.byPlan.creator.slotReuseRate, 8/9);
assert.equal(report.byPlan.creator.retries, 3);
assert.equal(report.averageCostBasis, 'invoice');
assert.deepEqual(new Set(report.alerts), new Set(['abnormal-retries','critical-cost','persistent-cost','quota-review/creator','profitability/creator']));
data.attempts.at(-1).billedEur = null;
assert.equal(creationReport(data,inputs).averageCostBasis, 'estimate');
assert.equal(creationReport(data,inputs).byPlan.creator.contributionMargin, null);
data.attempts.at(-1).estimatedUsd = null;
assert.equal(creationReport(data,inputs).averageCostBasis, 'unavailable');
data.attempts = [];
assert.ok(creationReport(data,inputs).alerts.includes('quota-increase-review'));
console.log('PASS isolated gateways, selected modes, legacy shares, save normalization and reporting thresholds.');
