import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import process from 'node:process';

const database = 'playmint-visual-ledger-db';
const rest = 'playmint-visual-ledger-rest';
const network = 'playmint-visual-ledger-isolated';
const loopback = 'playmint-visual-ledger-loopback';
const volume = 'playmint-visual-ledger-data';
const origin = 'http://127.0.0.1:4262';
const namespace = 'visual-trial-medieval-local';
const env = { ...process.env };
for (const name of ['DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH']) delete env[name];

function docker(args, input) {
  return execFileSync('docker', ['--host=unix:///var/run/docker.sock', ...args], { input, env, encoding: 'utf8' }).trim();
}

function serviceKey(secret) {
  const part = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
  const body = part({ alg: 'HS256', typ: 'JWT' }) + '.' + part({ role: 'service_role' });
  return body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
}

async function waitFor(check) {
  for (let attempt = 0; attempt < 30; attempt++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 600));
  }
  throw new Error('The local spending ledger did not start.');
}

async function main() {
  const directory = process.argv[2];
  if (!directory || resolve(directory) !== directory) throw new Error('Use an absolute private state directory.');
  if (!existsSync(directory)) mkdirSync(directory, { mode: 0o700 });
  const dir = lstatSync(directory);
  if (!dir.isDirectory() || (dir.mode & 0o077) || dir.uid !== process.getuid()) {
    throw new Error('The state directory must be private and operator-owned.');
  }

  const bindings = join(directory, 'ledger.env');
  if (existsSync(bindings)) {
    if (docker(['network', 'inspect', '--format', '{{.Internal}}', network]) !== 'true' ||
        docker(['inspect', '--format', '{{.HostConfig.NetworkMode}}', database]) !== network ||
        docker(['inspect', '--format', '{{len .NetworkSettings.Networks}}', rest]) !== '2' ||
        docker(['inspect', '--format', '{{with index .NetworkSettings.Networks "playmint-visual-ledger-isolated"}}yes{{end}}', rest]) !== 'yes' ||
        docker(['inspect', '--format', '{{with index .NetworkSettings.Networks "playmint-visual-ledger-loopback"}}yes{{end}}', rest]) !== 'yes') {
      throw new Error('Existing trial containers are outside the isolated network.');
    }
    docker(['start', database, rest]);
    if (docker(['port', rest, '3000/tcp']) !== '127.0.0.1:4262') throw new Error('The ledger is not bound to loopback.');
  } else {
    // Refuse to overwrite any previous ledger. This keeps both the approved
    // run lock and booked attempts intact across restarts.
    docker(['network', 'create', '--internal', network]);
    // Docker suppresses published ports for internal-only containers. The
    // REST gateway also joins a dedicated bridge, with its only port bound
    // to the host loopback. Postgres stays on the internal network.
    docker(['network', 'create', '--opt', 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1', loopback]);
    docker(['volume', 'create', volume]);
    const password = randomBytes(24).toString('hex');
    const apiPassword = randomBytes(24).toString('hex');
    const jwtSecret = randomBytes(32).toString('hex');
    const postgresEnv = join(directory, 'postgres.env');
    const postgrestEnv = join(directory, 'postgrest.env');
    writeFileSync(postgresEnv, `POSTGRES_PASSWORD=${password}\n`, { flag: 'wx', mode: 0o600 });
    writeFileSync(postgrestEnv, [
      `PGRST_DB_URI=postgres://authenticator:${apiPassword}@${database}:5432/postgres`,
      'PGRST_DB_SCHEMAS=public', 'PGRST_DB_ANON_ROLE=anon', `PGRST_JWT_SECRET=${jwtSecret}`,
    ].join('\n') + '\n', { flag: 'wx', mode: 0o600 });

    const schema = readFileSync(new URL('../supabase/migrations/20261130000000_ai_budget.sql', import.meta.url), 'utf8');
    // Init runs once on the durable volume. Use a separate policy namespace
    // for the permission/reservation smoke test, leaving the trial empty.
    const initSql = join(directory, 'ledger-init.sql');
    writeFileSync(initSql, `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create role authenticator login noinherit password '${apiPassword}';
grant anon, authenticated, service_role to authenticator;
${schema}
insert into playmint_ai_private.ai_spend_policy (namespace, paused) values
  ('${namespace}', false), ('visual-trial-ledger-smoke', false);
`.trimStart(), { flag: 'wx', mode: 0o600 });

    docker(['run', '-d', '--name', database, '--network', network, '--env-file', postgresEnv,
      '--mount', `type=volume,source=${volume},target=/var/lib/postgresql/data`,
      'postgres:17-alpine']);
    await waitFor(() => {
      try { return docker(['exec', database, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).includes('accepting'); }
      catch { return false; }
    });
    docker(['exec', '-i', database, 'psql', '-X', '-q', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
      readFileSync(initSql, 'utf8'));
    docker(['run', '-d', '--name', rest, '--network', loopback, '--network', network, '--env-file', postgrestEnv,
      '--publish', '127.0.0.1:4262:3000', 'postgrest/postgrest:v13.0.7']);
    if (docker(['port', rest, '3000/tcp']) !== '127.0.0.1:4262') throw new Error('The ledger is not bound to loopback.');
    writeFileSync(bindings, [
      `SUPABASE_URL=${origin}`, `SUPABASE_SERVICE_ROLE_KEY=${serviceKey(jwtSecret)}`,
      `PLAYMINT_VISUAL_TRIAL_SUPABASE_ORIGIN=${origin}`, 'PLAYMINT_VISUAL_TRIAL_LOCAL_LEDGER=1',
      `PLAYMINT_AI_BUDGET_NAMESPACE=${namespace}`,
    ].join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  }

  await waitFor(async () => {
    try { return (await fetch(origin, { signal: AbortSignal.timeout(1000) })).ok; }
    catch { return false; }
  });
  console.log('Isolated PlayMint ledger is listening on 127.0.0.1:4262. Private bindings are in ' + bindings);
}

main().catch(() => {
  // Docker errors can contain environment details. Keep diagnostics private.
  console.error('Local ledger setup stopped. Check the named trial containers and private state directory.');
  process.exitCode = 1;
});
