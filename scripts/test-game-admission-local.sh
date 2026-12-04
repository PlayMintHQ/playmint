#!/usr/bin/env bash
# Local Supabase Auth + PostgREST contract test. No published ports or live credentials.
set -euo pipefail
cd "$(dirname "$0")/.."

network=playmint-admission-isolated
nodes=()
docker network create --internal "$network" >/dev/null
cleanup() {
  if (("${#nodes[@]}")); then docker rm -fv "${nodes[@]}" >/dev/null 2>&1 || true; fi
  docker network rm "$network" >/dev/null 2>&1 || true
}
trap cleanup EXIT

start() {
  local name=$1
  shift
  local id
  id=$(docker run -d --network "$network" --name "$name" "$@")
  nodes+=("$id")
}

ready() {
  local attempt
  for attempt in {1..30}; do
    if "$@" >/dev/null 2>&1; then return; fi
    sleep 1
  done
  "$@"
}

secret=playmint-local-only-jwt-secret-minimum-32-chars
start playmint-quota-db -e POSTGRES_PASSWORD=playmint_local_test postgres:17-alpine
ready docker exec playmint-quota-db pg_isready -U postgres
docker exec -i playmint-quota-db psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit password 'isolated-postgrest';
grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login superuser password 'isolated-auth';
create schema auth authorization supabase_auth_admin;
SQL
for file in 20261026000000_generation_usage 20261130000000_ai_budget 20261130100000_game_admission; do
  docker exec -i playmint-quota-db psql -U postgres -v ON_ERROR_STOP=1 < "supabase/migrations/$file.sql"
done

start playmint-quota-rest \
  -e PGRST_DB_URI=postgres://authenticator:isolated-postgrest@playmint-quota-db:5432/postgres \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e "PGRST_JWT_SECRET=$secret" postgrest/postgrest:v13.0.7
start playmint-quota-auth \
  -e GOTRUE_DB_DRIVER=postgres -e 'GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:isolated-auth@playmint-quota-db:5432/postgres?search_path=auth' \
  -e GOTRUE_SITE_URL=http://localhost:4173 -e API_EXTERNAL_URL=http://playmint-quota-auth:9999 \
  -e "GOTRUE_JWT_SECRET=$secret" -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true \
  -e GOTRUE_API_HOST=0.0.0.0 -e PORT=9999 supabase/gotrue:v2.177.0
start playmint-quota-http --entrypoint sleep curlimages/curl:8.12.1 infinity
ready docker exec playmint-quota-http curl -fsS --noproxy '*' http://playmint-quota-auth:9999/health
ready docker exec playmint-quota-http curl -fsS --noproxy '*' http://playmint-quota-rest:3000/
# GoTrue has initialized auth.users and auth.uid() at this point.
for file in 20260919120000_profiles 20260927000000_games 20260929120000_games_update_grant 20261031000000_games_public_read 20261103000000_games_remix_guard; do
  docker exec -i playmint-quota-db psql -U postgres -v ON_ERROR_STOP=1 < "supabase/migrations/$file.sql"
done
docker exec playmint-quota-db psql -U postgres -c "grant usage on schema auth to anon, authenticated; notify pgrst, 'reload schema';"
ready docker exec playmint-quota-http curl -fsS --noproxy '*' 'http://playmint-quota-rest:3000/games?limit=0'
node scripts/test-game-admission-postgrest.mjs --local
