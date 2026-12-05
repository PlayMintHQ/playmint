import assert from 'node:assert/strict';
import { paidAiIsPaused, releaseBudgetConfigured } from '../server/paidAiPolicy.js';
import { isVisualFixturePreview, unsafeServiceSetting } from '../server/environmentIsolation.js';
const now = Date.parse('2026-12-05T12:00:00Z');
const valid = { PLAYMINT_AI_BUDGET_EXPIRES_AT:'2027-01-01T00:00:00Z', VERCEL:'1', VERCEL_ENV:'production', VERCEL_GIT_COMMIT_REF:'main', PLAYMINT_PAID_AI_ENABLED:'1', PLAYMINT_AI_BUDGET_NAMESPACE:'public-beta', PLAYMINT_GAME_ADMISSION_NAMESPACE:'public-beta', VITE_SUPABASE_URL:'https://pxtpktbykarmrigrvkth.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'fixture-only' };
assert.equal(releaseBudgetConfigured(valid,now),true);
assert.equal(paidAiIsPaused(valid,now),false);
assert.equal(paidAiIsPaused({...valid,SUPABASE_URL:valid.VITE_SUPABASE_URL},now),false);
assert.equal(paidAiIsPaused({...valid,SUPABASE_URL:'https://fcvohqfyoxdwunqdsthc.supabase.co'},now),true);
assert.equal(paidAiIsPaused({...valid,VITE_SUPABASE_URL:''},now),true);
for (const patch of [{PLAYMINT_PAID_AI_DISABLED:'1'},{PLAYMINT_PAID_AI_ENABLED:''},{PLAYMINT_AI_BUDGET_NAMESPACE:''},{PLAYMINT_GAME_ADMISSION_NAMESPACE:'other'},{SUPABASE_URL:'http://example.supabase.co'},{SUPABASE_URL:'https://example.org'},{SUPABASE_SERVICE_ROLE_KEY:' '},{VERCEL_ENV:'preview'},{VERCEL_GIT_COMMIT_REF:'feat/creator-commercial-prep'}]) assert.equal(paidAiIsPaused({...valid,...patch},now),true);
const fixture={VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'release/guarded-beta-candidate'};
assert.ok(isVisualFixturePreview(fixture));
assert.equal(unsafeServiceSetting({...fixture,SUPABASE_URL:'https://example.supabase.co'}),'SUPABASE_URL');
console.log('PASS release opt-in, matching namespaces, service settings, kill switch and preview isolation');

for (const expiry of ['', '2026-12-05T11:59:59Z','2027-02-01T00:00:00Z','invalid']) assert.equal(paidAiIsPaused({...valid,PLAYMINT_AI_BUDGET_EXPIRES_AT:expiry},now),true);
assert.equal(paidAiIsPaused(valid,Date.parse('2027-01-01T00:00:00Z')),true);
