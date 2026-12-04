import assert from 'node:assert/strict';
import { execFile as exec } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { promisify, parseArgs } from 'node:util';
import generate from '../api/generate.js';
import animate from '../api/animate.js';
import close from '../api/game-admission.js';
import { guestNetwork } from '../server/gameAdmission.js';

const { values } = parseArgs({ options: { local: { type: 'boolean', default: false } } });
if (!values.local) {
  console.log('SKIP: use --local with the isolated Supabase services described in docs/game-admission.md.');
  process.exit(0);
}
const execFile = promisify(exec);
const network = 'playmint-admission-isolated';
assert.equal((await execFile('docker', ['network', 'inspect', '--format', '{{.Internal}}', network])).stdout.trim(), 'true');
for (const container of ['playmint-quota-db', 'playmint-quota-rest', 'playmint-quota-auth', 'playmint-quota-http']) {
  assert.equal((await execFile('docker', ['inspect', '--format', '{{.HostConfig.NetworkMode}}', container])).stdout.trim(), network);
}
const sql = async (query) => (await execFile('docker', [
  'exec', 'playmint-quota-db', 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-c', query,
])).stdout.trim();
const secret = 'playmint-local-only-jwt-secret-minimum-32-chars';
const encode = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
function jwt(role) {
  const data = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role, exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`;
}
const anon = jwt('anon');
const service = jwt('service_role');
async function http(host, path, { token, method = 'POST', body, schema } = {}) {
  const args = ['exec', 'playmint-quota-http', 'curl', '-sS', '--noproxy', '*', '--max-time', '4', '-w', '\n%{http_code}',
    '-X', method, '-H', 'Content-Type: application/json'];
  if (token) args.push('-H', `Authorization: Bearer ${token}`);
  if (schema) args.push('-H', `Accept-Profile: ${schema}`);
  if (body != null) args.push('--data-binary', typeof body === 'string' ? body : JSON.stringify(body));
  const port = host === 'rest' ? 3000 : 9999;
  const { stdout } = await execFile('docker', [...args, `http://playmint-quota-${host}:${port}${path}`]);
  const statusStart = stdout.lastIndexOf('\n');
  return new Response(stdout.slice(0, statusStart) || null, { status: Number(stdout.slice(statusStart + 1)) });
}
const realUser = await http('auth', '/signup', { body: { email: `fixture-${randomUUID()}@example.test`, password: 'local-player-password' } });
assert.ok(realUser.ok, `local Supabase Auth signup returned ${realUser.status}: ${(await realUser.clone().text()).slice(0,250)}`);
const { access_token: signed } = await realUser.json();
assert.equal(typeof signed, 'string');
assert.ok((await http('auth', '/user', { token: signed, method: 'GET' })).ok);

// Normal database permissions and share visibility with real local JWTs.
const secondSignup = await http('auth', '/signup', { body: { email: `fixture-${randomUUID()}@example.test`, password: 'local-password-2' } });
assert.ok(secondSignup.ok);
const { access_token: viewer } = await secondSignup.json();
for (const mode of ['runner','platformer','shooter']) {
  const title = 'Fixture-' + mode;
  const body = { title, mode, config: { gameType:mode, gameName:title }, allow_remix:true };
  assert.ok(!(await http('rest','/games',{ token:anon, body })).ok);
  assert.ok((await http('rest','/games',{ token:signed, body })).ok);
  const ownRows = await http('rest','/games?title=eq.' + title,{ token:signed, method:'GET' });
  const [row] = await ownRows.json();
  const path = '/games?id=eq.' + row.id;
  const read = async token => (await http('rest',path,{ token, method:'GET' })).json();
  assert.equal((await read(viewer)).length,0);
  assert.equal((await read(anon)).length,0);
  for (const visibility of ['public','unlisted','private']) {
    assert.ok((await http('rest',path,{ token:signed, method:'PATCH', body:{ visibility } })).ok);
    assert.equal((await read(anon)).length, visibility === 'private' ? 0 : 1);
    if (visibility === 'public') {
      assert.ok((await http('rest','/games',{ token:viewer, body:{ ...body, title:'Remix-' + mode, remix_parent_id:row.id } })).ok);
    }
  }
  assert.equal((await read(signed))[0].config.gameType,mode);
}
console.log('PASS three-mode account saves, authenticated remix, guest save denial, private isolation, public and unlisted sharing, unpublishing.');

const ns = `local-${randomUUID().slice(0, 8)}`;
const quote = {
  p_namespace: ns, p_id: randomUUID(), p_provider: 'gemini', p_operation: 'image', p_model: 'fixture',
  p_version: 'gemini-standard-2026-11', p_ceiling: 1000, p_retry: false,
};
const validClaim = {
  p_namespace: ns, p_subject: 'a'.repeat(64), p_registered: false, p_run_id: randomUUID(), p_call_id: randomUUID(), p_operation: 'image',
};
const restricted = [
  ['ai_budget_reserve', quote],
  ['ai_budget_transition', { p_namespace: ns, p_id: quote.p_id, p_action: 'dispatch' }],
  ['ai_budget_report', { p_namespace: ns }],
  ['ai_budget_alert_delivery', { p_namespace: ns, p_action: 'claim' }],
  ['game_admission_claim', validClaim],
  ['game_admission_finish_call', { p_namespace: ns, p_subject: validClaim.p_subject, p_run_id: validClaim.p_run_id, p_call_id: validClaim.p_call_id, p_usable_art: true }],
  ['game_admission_close', { p_namespace: ns, p_subject: validClaim.p_subject, p_run_id: validClaim.p_run_id }],
];
for (const token of [undefined, anon, signed]) {
  for (const [name, body] of restricted) {
    const r = await http('rest', '/rpc/'+name, { token, body });
    assert.ok([401,403].includes(r.status), `${name} returned HTTP ${r.status}: ${await r.text()}`);
  }
}
for (const token of [anon, signed, service]) {
  for (const [schema, table] of [['playmint_ai_private','ai_spend_policy'], ['playmint_creation_private','admissions']]) {
    assert.equal((await http('rest', '/'+table, { token, method: 'GET', schema })).status, 406);
    assert.equal((await http('rest', '/'+table, { token, method: 'GET' })).status, 404);
  }
}
async function rpc(name, body) {
  const r = await http('rest', '/rpc/'+name, { token: service, body });
  assert.ok(r.ok, `${name} returned HTTP ${r.status}: ${await r.clone().text()}`);
  return r.json();
}
const original = await rpc('ai_budget_report', { p_namespace: 'public-beta' });
assert.deepEqual([original.policy.daily_limit, original.policy.monthly_limit, original.policy.paused], [4000000, 60000000, true]);
await sql(`insert into playmint_ai_private.ai_spend_policy(namespace, paused) values ('${ns}',false);
  insert into playmint_creation_private.policy(namespace) values ('${ns}');`);
assert.equal(await rpc('ai_budget_reserve', quote), 'reserved');
assert.equal(await rpc('ai_budget_transition', { p_namespace: ns, p_id: quote.p_id, p_action: 'dispatch' }), 'dispatched');
assert.equal(await rpc('ai_budget_transition', { p_namespace: ns, p_id: quote.p_id, p_action: 'settle', p_outcome: 'succeeded', p_estimate: 18 }), 'settled');
assert.equal(await rpc('ai_budget_transition', { p_namespace: ns, p_id: quote.p_id, p_action: 'settle', p_outcome: 'succeeded', p_estimate: 9 }), 'duplicate');

const originalFetch = globalThis.fetch;
const originalInfo = console.info;
const originalWarn = console.warn;
Object.assign(process.env, {
  SUPABASE_URL: 'https://fixture.playmint.test', SUPABASE_SERVICE_ROLE_KEY: service, SUPABASE_ANON_KEY: anon,
  PLAYMINT_GAME_ADMISSION_NAMESPACE: ns, PLAYMINT_AI_BUDGET_NAMESPACE: ns,
  GEMINI_API_KEY: 'mock-image-service', PIXELLAB_API_KEY: 'mock-animation-service',
});
Object.assign(process.env, { VERCEL: '1', VERCEL_ENV: 'production' }); // Mock deployment with isolated transport.

delete process.env.PLAYMINT_PAID_AI_DISABLED;
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jT44AAAAASUVORK5CYII=';
let imageFailure = null;
let finishCallFailure = false;
let delayedOutput = null;
let resolvePause;
let startDelayed;
let providerCalls = 0;
let poseCalls = 0;
console.info = () => {};
console.warn = () => {};
globalThis.fetch = async (raw, init) => {
  const url = new URL(raw);
  if (url.hostname === 'fixture.playmint.test') {
    if (url.pathname.startsWith('/auth/v1/')) {
      return http('auth', url.pathname.slice('/auth/v1'.length), {
        token: init.headers.Authorization?.slice(7), method: 'GET',
      });
    }
    if (finishCallFailure && url.pathname.endsWith('/game_admission_finish_call')) throw new TypeError('mock ambiguous acknowledgement');
    return http('rest', url.pathname.slice('/rest/v1'.length), {
      token: init.headers.Authorization?.slice(7), body: init.body,
    });
  }
  if (url.hostname === 'generativelanguage.googleapis.com') {
    providerCalls++;
    if (imageFailure) {
      const mode = imageFailure;
      if (mode === 'retry') imageFailure = null;
      if (mode === 'credits' || mode === 'retry') {
        const code = mode === 'credits' ? 402 : 400;
        return Response.json({ error: { code, message: mode === 'credits' ? 'Prepaid credits are exhausted' : 'INVALID_ARGUMENT' } }, { status: code });
      }
      if (mode === 'invalid') {
        return Response.json({ candidates: [{ content: { parts: [{ inlineData: { data: '!'.repeat(64), mimeType: 'image/png' } }] } }] });
      }
    }
    if (delayedOutput) {
      startDelayed();
      await delayedOutput;
      delayedOutput = null;
    }
    const image = JSON.parse(init.body).generationConfig.responseModalities?.includes('IMAGE');
    const part = image ? { inlineData: { data: png, mimeType: 'image/png' } } : { text: '{"design":true}' };
    return Response.json({ candidates: [{ content: { parts: [part] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 200 } });
  }
  if (url.hostname === 'api.pixellab.ai' && url.pathname.includes('/background-jobs/')) {
    return Response.json({ status: 'completed', last_response: { images: [png] } });
  }
  if (url.hostname === 'api.pixellab.ai') poseCalls++;
  throw new Error('Unexpected outbound request. No provider network is allowed in this test.');
};
const image = { action: 'image', prompt: 'A synthetic landscape' };
const json = { action: 'json', prompt: 'Synthetic design response' };
async function gateway(handler, run, body = image, { token, ip = '192.0.2.20', forwarded } = {}) {
  const headers = {
    'x-vercel-forwarded-for': ip,
    ...(run && { 'x-playmint-game-run': run }),
    ...(token && { authorization: `Bearer ${token}` }),
    ...(forwarded && { 'x-forwarded-for': forwarded }),
  };
  const res = {headers: {}, setHeader(k,v) { this.headers[k]=v; }, status(n) { this.code=n; return this; }, json(value) { this.result=value; return this; }};
  await handler({ method: 'POST', socket: { remoteAddress: ip }, headers, body }, res);
  return res;
}
try {
  assert.equal(guestNetwork('2001:db8:1234:5678::1234'), guestNetwork('2001:0db8:1234:5678:abcd::5'));
  assert.equal(guestNetwork('::ffff:192.0.2.2'), '192.0.2.2');
  assert.equal((await gateway(generate, null)).result.kind, 'game-admission-unavailable');
  assert.equal((await gateway(generate, randomUUID(), image, { token: 'bad-session' })).result.kind, 'game-admission-unavailable');
  assert.equal(providerCalls, 0);
  // The applications key admission on the real guest peer. An arbitrary
  // forwarding header is ignored for the admission identity in the local stack.
  const guest = randomUUID();
  const other = randomUUID();
  const [winner, denied] = (await Promise.all([
    gateway(generate, guest, json, { forwarded: '192.0.2.5' }),
    gateway(generate, other, json, { forwarded: '192.0.2.6' }),
  ])).sort((a,b) => a.code-b.code);
  assert.equal(winner.code, 200);
  assert.equal(denied.result.kind, 'game-quota');
  assert.equal(providerCalls, 1);
  // Both IDs can be closed safely; the denied one never acquired a ticket.
  for (const run of [guest, other]) assert.equal((await gateway(close, run)).result.status, 'closed');
  const failure = randomUUID();
  imageFailure = 'credits';
  assert.equal((await gateway(generate, failure)).result.kind, 'billing');
  assert.equal((await gateway(close, failure)).result.status, 'closed');
  const corrupt = randomUUID();
  imageFailure = 'invalid';
  assert.equal((await gateway(generate, corrupt)).result.kind, 'no-image');
  assert.equal((await gateway(close, corrupt)).result.status, 'closed');
  const successful = randomUUID();
  imageFailure = 'retry';
  const beforeRetry = providerCalls;
  assert.equal((await gateway(generate, successful)).code, 200);
  assert.equal(providerCalls - beforeRetry, 2);
  // Repeated slot calls share the one session. Visiting from another peer
  // cannot close this actor's session using a copied run UUID.
  assert.equal((await gateway(close, successful, image, { ip: '192.0.2.21' })).result.status, 'closed');
  assert.equal((await gateway(generate, successful)).code, 200);
  assert.equal((await gateway(close, successful)).result.status, 'closed');
  assert.equal((await gateway(generate, successful)).result.kind, 'game-admission-expired');
  assert.equal((await gateway(generate, randomUUID())).result.kind, 'game-quota');
  assert.equal(await sql(`select count(*) from playmint_creation_private.admissions where namespace='${ns}' and used_at is not null;`), '1');

  // Two concurrent registered-user admissions. The third cannot dispatch.
  const account = { token: signed, ip: '192.0.2.24' };
  const registered = [randomUUID(),randomUUID(),randomUUID()];
  const outcomes = await Promise.all(registered.map((run) => gateway(generate, run, json, account)));
  assert.equal(outcomes.filter((r) => r.code === 200).length, 2);
  assert.equal(outcomes.filter((r) => r.result.kind === 'game-quota').length, 1);
  for (const [i,run] of registered.entries()) {
    if (outcomes[i].code === 200) assert.equal((await gateway(generate, run, image, account)).code, 200);
    await gateway(close, run, image, account);
  }
  assert.equal((await gateway(generate, randomUUID(), json, account)).result.kind, 'game-quota');

  // Isolated fixture advances the already-used guest record across the rolling boundary.
  await sql(`update playmint_creation_private.admissions set used_at = now()-interval '24 hours 1 second'
      where namespace='${ns}' and run_id='${successful}';`);
  const queued = randomUUID();
  const waiting = new Promise((resolve) => { startDelayed = resolve; });
  delayedOutput = new Promise((resolve) => { resolvePause = resolve; });
  const pending = gateway(generate, queued);
  await waiting;
  assert.equal((await gateway(close, queued)).result.status, 'pending');
  assert.equal((await gateway(generate, randomUUID(), json)).result.kind, 'game-quota');
  resolvePause();
  const dropped = await pending;
  assert.equal(dropped.result.kind, 'game-admission-expired');
  assert.equal(dropped.result.dataUrl, undefined);
  const resume = randomUUID();
  assert.equal((await gateway(generate, resume, json)).code, 200);
  assert.equal((await gateway(close, resume)).result.status, 'closed');

  // Lost acknowledgement after a provider response cannot deliver untracked art.
  finishCallFailure = true;
  const uncertain = randomUUID();
  const withheld = await gateway(generate, uncertain, image, { ip: '192.0.2.32' });
  assert.equal(withheld.result.kind, 'game-admission-unavailable');
  assert.equal(withheld.result.dataUrl, undefined);
  assert.equal(withheld.result.priorProviderAttempt, true);
  finishCallFailure = false;
  assert.equal((await gateway(close, uncertain, image, { ip: '192.0.2.32' })).result.status, 'pending');

  // Existing paid routes and free polling behave independently from admission.
  const pixel = randomUUID();
  assert.equal((await gateway(animate, pixel, { action: 'estimate', image: 'AA==' }, { ip: '192.0.2.33' })).result.kind, 'budget-unpriced');
  assert.equal((await gateway(animate, null, { action: 'poll', jobId: randomUUID() })).result.status, 'completed');
  assert.equal(poseCalls, 0);
  await gateway(close, pixel, json, { ip: '192.0.2.33' });

  await sql(`update playmint_creation_private.policy set guest_limit=0 where namespace='${ns}';`);
  assert.equal((await gateway(generate, randomUUID(), json, { ip: '192.0.2.34' })).result.kind, 'game-quota');
  await sql(`update playmint_creation_private.policy set guest_limit=1 where namespace='${ns}';`);
  const afterConfigChange = randomUUID();
  assert.equal((await gateway(generate, afterConfigChange, json, { ip: '192.0.2.34' })).code, 200);
  assert.equal((await gateway(close, afterConfigChange, json, { ip: '192.0.2.34' })).result.status, 'closed');

  const beforeOutage = providerCalls;
  await execFile('docker', ['stop', '-t', '1', 'playmint-quota-rest']);
  try {
    assert.equal((await gateway(generate, randomUUID(), image, { ip: '192.0.2.35' })).result.kind, 'game-admission-unavailable');
    delete process.env.PLAYMINT_GAME_ADMISSION_NAMESPACE;
    assert.equal((await gateway(generate, null, image, { ip: '192.0.2.35' })).result.kind, 'budget-unavailable');
    assert.equal(providerCalls, beforeOutage);
  } finally {
    await execFile('docker', ['start', 'playmint-quota-rest']);
  }
} finally {
  globalThis.fetch = originalFetch;
  console.info = originalInfo;
  console.warn = originalWarn;
}
console.log('Real local Supabase Auth and PostgREST permissions, budget defaults, idempotency, per-game concurrency, retries, refunds, outages, and paid gateway isolation passed.');
