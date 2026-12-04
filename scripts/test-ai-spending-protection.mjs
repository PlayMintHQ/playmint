import assert from 'node:assert/strict';
import generate from '../api/generate.js';
import animate from '../api/animate.js';
import { rollupSpending, spendingThreshold } from './report-ai-spending.mjs';

const originalFetch = globalThis.fetch;
const originalInfo = console.info;
const originalWarn = console.warn;
const switchName = 'PLAYMINT_PAID_AI_DISABLED';
const events = [];
const calls = [];
const jobId = '588c1f60-0000-4000-a000-d2015befde12';
const skeleton = 'NOSE,NECK,RIGHT SHOULDER,RIGHT ELBOW,RIGHT ARM,LEFT SHOULDER,LEFT ELBOW,LEFT ARM,RIGHT HIP,RIGHT KNEE,RIGHT LEG,LEFT HIP,LEFT KNEE,LEFT LEG,RIGHT EYE,LEFT EYE,RIGHT EAR,LEFT EAR'
  .split(',').map((label) => ({ label, x: 0.5, y: 0.5 }));
const animation = { action: 'start', firstFrame: 'AA==', description: 'Synthetic hero', firstKeypoints: skeleton, keypoints: [skeleton, skeleton, skeleton] };
const prompt = 'Synthetic very private request';

async function request(handler, body, signedIn = false, method = 'POST') {
  const res = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };
  await handler({ method, body, headers: { 'x-forwarded-for': '192.0.2.1', ...(signedIn && { authorization: 'Bearer test-session' }) } }, res);
  return res;
}

Object.assign(process.env, {
  GEMINI_API_KEY: 'simulated-google-key',
  PIXELLAB_API_KEY: 'simulated-pixellab-key',
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'simulated-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'simulated-service-key',
});
console.info = (line) => events.push(line);
console.warn = () => {};
let geminiFailure = null;
let pixelFailure = null;
globalThis.fetch = async (raw, options) => {
  const url = new URL(raw);
  calls.push({ host: url.hostname, path: url.pathname });
  if (url.hostname === 'supabase.test') {
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'mock-user' });
    if (url.pathname.endsWith('/check_and_increment_rate_limit')) {
      const data = JSON.parse(options.body);
      const authenticated = data.p_identifier.includes('user:mock-user');
      calls.at(-1).identity = authenticated ? 'user' : 'guest';
      return Response.json({ exceeded: false, limit: data.p_limit, remaining: data.p_limit - 1, reset_at: 1800000000 });
    }
  }
  if (url.hostname === 'generativelanguage.googleapis.com') {
    if (geminiFailure instanceof Error) throw geminiFailure;
    if (geminiFailure) {
      const { status, message } = geminiFailure;
      if (status === 400) geminiFailure = null; // the single optional-argument retry succeeds
      return Response.json({ error: { code: status, message } }, { status });
    }
    return Response.json({
      candidates: [{ content: { parts: [{ text: '{"made":true}' }, { inlineData: { data: 'AA==', mimeType: 'image/png' } }] } }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 200 },
    });
  }
  if (url.hostname === 'api.pixellab.ai') {
    if (pixelFailure) return Response.json({ detail: prompt }, { status: pixelFailure });
    if (url.pathname.endsWith('/estimate-skeleton')) return Response.json({ keypoints: skeleton, usage: { generations: 0.1 } });
    if (url.pathname.endsWith('/animate-with-skeleton-v3')) return Response.json({ background_job_id: jobId });
    if (url.pathname.endsWith(jobId)) return Response.json({ status: 'completed', last_response: { images: ['AA=='] } });
  }
  throw new Error(`Unexpected mock URL ${url.origin}${url.pathname}`);
};

Object.assign(process.env, { VERCEL: '1', VERCEL_ENV: 'production' }); // Mock deployment with isolated transport.
try {
  const estimate = { action: 'estimate', image: 'AA==' };
  for (const value of ['true', '1']) {
    process.env[switchName] = value;
    const outcomes = await Promise.all([false, true].flatMap((signedIn) => [
      request(generate, { action: 'image', prompt, paidAiDisabled: false }, signedIn),
      request(generate, { action: 'json', prompt }, signedIn),
      request(animate, estimate, signedIn),
      request(animate, animation, signedIn),
    ]));
    assert.ok(outcomes.every(({ statusCode, headers, body }) => statusCode === 503 && body.kind === 'paused' && headers['Cache-Control'] === 'no-store'));
  }
  assert.deepEqual(calls, [], 'paused requests should not touch auth, quotas or providers');
  assert.deepEqual(events, [], 'a denied request should not become a paid attempt');
  assert.equal((await request(generate, {}, false, 'GET')).statusCode, 405);
  const poll = await request(animate, { action: 'poll', jobId });
  assert.equal(poll.body.status, 'completed');
  assert.deepEqual(calls, [{ host: 'api.pixellab.ai', path: `/v2/background-jobs/${jobId}` }]);
  assert.deepEqual(events, []);

  delete process.env[switchName];
  for (const signedIn of [false, true]) {
    assert.equal((await request(generate, { action: 'image', prompt }, signedIn)).statusCode, 200);
    assert.equal((await request(animate, estimate, signedIn)).statusCode, 200);
    assert.equal((await request(animate, animation, signedIn)).body.jobId, jobId);
  }
  assert.deepEqual(calls.filter((c) => c.identity).map((c) => c.identity), ['guest', 'guest', 'user', 'user']);
  assert.equal(calls.filter((c) => c.path === '/auth/v1/user').length, 2);

  geminiFailure = { status: 402, message: 'Your prepaid credits have been exhausted.' };
  let before = calls.length;
  assert.equal((await request(generate, { action: 'image', prompt })).body.kind, 'billing');
  assert.equal(calls.slice(before).filter((c) => c.host === 'generativelanguage.googleapis.com').length, 1);
  geminiFailure = new TypeError('mock network suddenly disconnected');
  before = calls.length;
  assert.equal((await request(generate, { action: 'json', prompt })).body.kind, 'network');
  assert.equal(calls.slice(before).filter((c) => c.host === 'generativelanguage.googleapis.com').length, 1);
  geminiFailure = { status: 400, message: 'INVALID_ARGUMENT' };
  assert.equal((await request(generate, { action: 'image', prompt })).statusCode, 200);
  pixelFailure = 402;
  const pixelBilling = await request(animate, estimate);
  assert.equal(pixelBilling.body.kind, 'billing');
  assert.ok(!JSON.stringify(pixelBilling).includes(prompt));

  const day = new Date().toISOString().slice(0, 10);
  const parsed = events.map(JSON.parse);
  assert.ok(!events.join('\n').includes(prompt));
  assert.ok(!events.join('\n').includes('simulated-'));
  const summary = await rollupSpending(events, { date: day });
  assert.deepEqual(summary.day.gemini, {
    attempts: 6, failed: 3, retried: 1, usageRecorded: 3, unknownCharges: 3, estimatedMicrousd: 36150,
  });
  assert.deepEqual(summary.day.pixellab, {
    attempts: 5, failed: 1, retried: 0, usageRecorded: 2, unknownCharges: 5, estimatedMicrousd: 0,
  });
  assert.deepEqual(summary.day, summary.month);
  const earlier = { ...parsed[0], at: '2026-11-01T01:01:01Z' };
  const current = { ...parsed[0], at: '2026-11-29T22:00:00Z' };
  const future = { ...current, at: '2026-11-30T00:00:00Z' };
  const lastMonth = { ...earlier, at: '2026-10-31T23:59:59Z' };
  const wrapped = await rollupSpending([earlier, current, future, lastMonth].map((entry) => JSON.stringify({ message: JSON.stringify(entry) })), {
    date: '2026-11-29',
  });
  assert.equal(wrapped.day.total.estimatedMicrousd, 12050);
  assert.equal(wrapped.month.total.estimatedMicrousd, 24100);
  assert.match(spendingThreshold(wrapped.day.total, 15000), /WARNING/);
  assert.match(spendingThreshold(wrapped.month.total, 24000), /LIMIT REACHED/);
  assert.match(spendingThreshold(summary.day.total, 1000000), /unknown charges/);
} finally {
  globalThis.fetch = originalFetch;
  console.info = originalInfo;
  console.warn = originalWarn;
}

console.log('Simulated Gemini and PixelLab emergency shutdown, active-job polling, restoration, quotas, billing, network failures, privacy and spend estimates passed.');
