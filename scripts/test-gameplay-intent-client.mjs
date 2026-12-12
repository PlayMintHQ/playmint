import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';

// Load the actual client modules with the unified-beta compile-time flags.
// This catches the regression where offlineArtPreview made the old Gemini
// provider return false, silently skipping semantic interpretation altogether.
const server=await createServer({
  configFile:false,root:fileURLToPath(new URL('../',import.meta.url)),logLevel:'silent',
  define:{'import.meta.env.PLAYMINT_ART_PREVIEW':'true','import.meta.env.PLAYMINT_GENERATIVE_BETA':'true'},
  server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}
});
const saved={fetch:globalThis.fetch,localStorage:globalThis.localStorage,log:console.log,error:console.error};
let cacheOnly=false;
const requests=[];
try{
  globalThis.localStorage={getItem:key=>key==='PM_FORCE_CACHE'&&cacheOnly?'1':null};
  console.log=()=>{};console.error=()=>{};
  const {offlineArtPreview,brokerEnabled}=await server.ssrLoadModule('/src/game/advanced/environment.js');
  assert(offlineArtPreview && brokerEnabled,'The unified beta flags must be active in this test');
  const {generateGameConfig}=await server.ssrLoadModule('/src/game/geminiService.js');
  const prompt='Forest, start with a full life meter of seven units';
  const calls=[{operation:'gameplay',estimateMicrousd:15}];
  globalThis.fetch=async(url,init)=>{
    assert.equal(url,'/api/art');
    const body=JSON.parse(init.body);requests.push(body);
    assert.equal(body.action,'gameplay');assert.equal(body.prompt,prompt);assert.equal(body.mode,'platformer');
    return new Response(JSON.stringify({interpretation:{requests:[{kind:'playerHearts',value:'7',evidence:'full life meter of seven units'}]},calls}),{status:200});
  };
  const result=await generateGameConfig(prompt,()=>{},{mode:'action_quest'});
  assert.equal(requests.length,1);assert.equal(result.config.playerHearts,7);
  assert.equal(result.directorPlan.coverage,'model-assisted');
  assert.deepEqual(result.directorCalls,calls);assert.deepEqual(result.directorPlan.calls,calls);

  globalThis.fetch=async()=>new Response(JSON.stringify({error:'Budget unavailable',code:'art_reservation_denied'}),{status:402});
  await assert.rejects(generateGameConfig(prompt,()=>{},{mode:'action_quest'}),error=>error.directorBlocked===true && error.code==='art_reservation_denied');
  globalThis.fetch=async()=>{throw new Error('Offline');};
  await assert.rejects(generateGameConfig(prompt,()=>{},{mode:'action_quest'}),error=>error.directorBlocked===true);

  cacheOnly=true;
  let reused=0;
  globalThis.fetch=async()=>{reused++;return Response.json({interpretation:{requests:[]},calls:[]});};
  const cached=await generateGameConfig('forest, five hearts',()=>{},{mode:'action_quest'});
  assert.equal(reused,1,'An old cache-only preference must not block Gemini');
  assert.equal(cached.config.playerHearts,5);assert.deepEqual(cached.directorCalls,[]);
  globalThis.fetch=async()=>assert.fail('A qualified replay must not request gameplay interpretation');
  cacheOnly=false;
  const quick=await generateGameConfig('forest',()=>{},{mode:'action_quest',director:false});
  assert.deepEqual(quick.directorCalls,[]);
  // Known unsupported requests are rejected before reserving any provider budget.
  await assert.rejects(generateGameConfig('forest with multiplayer',()=>{},{mode:'action_quest'}),error=>error.directorBlocked===true);
}finally{
  globalThis.fetch=saved.fetch;globalThis.localStorage=saved.localStorage;
  console.log=saved.log;console.error=saved.error;
  await server.close();
}
console.log('PASS unified-beta client: metered semantic route, authoritative mode, usage receipts, hard failure, Quick Start/cache-only isolation');
