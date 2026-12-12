// Opt-in guest smoke test for the staging release; a cache miss runs one real text inference.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import art from '../api/art.js';
import {betaBranch} from '../server/artLedger.js';

assert.equal(process.argv[2],'--live-staging');
assert.ok(betaBranch(process.env));
assert.equal(process.env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
const host=process.env.VERCEL_URL;
assert.ok(host);
async function request(method,body){
  let code=0,value;
  const res={setHeader(){},status(n){code=n;return this;},json(v){value=v;return this;}};
  await art({method,query:method==='GET'?{status:'1'}:{},headers:{host,origin:'https://'+host,'content-type':'application/json'},socket:{remoteAddress:'playmint-staging-guest-verification'},body},res);
  assert.equal(code,200,'Gemini staging endpoint returned '+code+': '+(value?.error || value?.state));
  return value;
}
const status=await request('GET');
assert.equal(status.budgetMode,'uncapped');
assert.equal(status.provider,'gemini');
const body={action:'gameplay',mode:'platformer',prompt:'A courier on a lighthouse island starts with four hearts.'};
const first=await request('POST',{...body,run:randomUUID()});
assert.ok(first.interpretation.requests.some(r=>r.kind==='playerHearts' && r.value==='4'));
assert.ok(first.calls.length<=1 && first.calls.every(c=>c.provider==='gemini' && c.operation==='gameplay'));
const second=await request('POST',{...body,run:randomUUID()});
assert.deepEqual(second.calls,[]);assert.deepEqual(second.interpretation,first.interpretation);
console.log('UNCAPPED GEMINI GUEST',JSON.stringify({budgetMode:status.budgetMode,firstCalls:first.calls,secondCalls:second.calls.length,hearts:4}));
