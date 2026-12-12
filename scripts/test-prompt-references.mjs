// All external I/O is blocked unless a case supplies an in-memory HTTP double.
// The real Gemini SDK is exercised only against that double. No provider, account,
// database, upload, checkout, or paid generation is contacted by this suite.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {randomUUID} from 'node:crypto';

const blockedFetch=async()=>{throw Error('Network disabled: prompt-reference test has no HTTP double for this request.');};
globalThis.fetch=blockedFetch;
const {default:sharp}=await import('sharp');
const {PDFDocument,PDFHexString}=await import('pdf-lib');
const {
  REFERENCE_LIMITS,REFERENCE_SCHEMA,referenceEntitlement,referenceUser,referencesEnabled,
  validateReferenceFiles,createReferenceService,referenceOwner,imagesForReferenceJob
}=await import('../server/promptReferences.js');
const {providerBackend}=await import('../server/artProviders.js');
const {default:referencesHandler}=await import('../api/references.js');
const {createArtBroker}=await import('../server/artBroker.js');
const {requiredGeminiRoles}=await import('../src/game/advanced/geminiArt.js');
const {fixture}=await import('./art-provider-double.mjs');

const tests=[];
const test=(name,body)=>tests.push({name,body});
const stamp=Date.parse('2026-12-11T15:00:00Z');
const userId='11111111-1111-4111-8111-111111111111';
const secondUserId='22222222-2222-4222-8222-222222222222';
const secret='sb_secret_synthetic_reference_test_only_0123456789';
const accessToken='synthetic-reference-session-012345678901234567890';
const authOrigin='https://abcdefghijklmnopqrst.supabase.co';
const previewOrigin='https://reference-tests.example.invalid';
const account=(plan='founder',overrides={})=>({id:userId,app_metadata:{playmint_subscription:{
  plan,status:'active',current_period_end:'2099-01-01T00:00:00Z',...overrides
}}});
const replyBrief=()=>({summary:'Une aventure avec trois niveaux.',requirements:['Trois niveaux','Sans boss'],
  visualDirections:['Une forêt violette et une lune turquoise'],uncertainties:[]});
const encoded=(name,mimeType,bytes,role)=>({name,mimeType,data:Buffer.from(bytes).toString('base64'),...(role?{role}:{})});
const plainFile=(text='Trois niveaux. Sans boss.')=>encoded('brief.txt','text/plain',text);
const png=await sharp({create:{width:80,height:40,channels:4,background:{r:120,g:35,b:190,alpha:1}}}).png().toBuffer();
const pngFile=()=>encoded('reference.png','image/png',png,'environment');
async function pdfBytes(pages=1,encrypted=false){
  const document=await PDFDocument.create();
  for(let i=0;i<pages;i++)document.addPage([180,240]);
  if(encrypted){
    // A standard encryption dictionary makes pdf-lib reject the file before any
    // attempted text/image reading. No password bypass is used in the test.
    document.context.trailerInfo.Encrypt=document.context.register(document.context.obj({
      Filter:'Standard',V:1,R:2,Length:40,P:-4,
      O:PDFHexString.of('00'.repeat(32)),U:PDFHexString.of('00'.repeat(32))
    }));
  }
  return Buffer.from(await document.save({useObjectStreams:false}));
}
const pdf=await pdfBytes();
const request=(files=[plainFile()],overrides={})=>({run:randomUUID(),mode:'platformer',prompt:'Une forêt magique.',files,...overrides});
const rejects=(promise,status)=>assert.rejects(promise,error=>{
  assert.equal(error.status,status,`Unexpected rejection: ${error.message}`);return true;
});
function ledger({deny=false,claimed=false}={}){
  const records=new Map(),reservations=[],settlements=[],claims=[],releases=[];
  const storage={ticketSecret:secret,
    get:async id=>records.get(id),put:async(id,value)=>{records.set(id,value);},
    claim:async(id,worker)=>{claims.push({id,worker});return !claimed;},
    release:async(id,worker)=>{releases.push({id,worker});},
    reserve:async value=>{reservations.push(value);if(deny)throw Object.assign(Error('Synthetic budget exhausted'),{status:403,code:'art_reservation_denied'});},
    settle:async(id,actual)=>{settlements.push({id,actual});}
  };
  return {storage,records,reservations,settlements,claims,releases};
}
function providerDouble({value=replyBrief(),error,cost=321}={}){
  const calls=[];
  return {calls,providers:{ceiling:()=>10000,referenceAnalysis:async(instruction,parts,schema)=>{
    calls.push({instruction,parts,schema});
    if(error)throw error;
    return {value,cost,model:'synthetic-text-model'};
  }}};
}
async function withFetch(fetcher,body){
  globalThis.fetch=fetcher;
  try{return await body();}finally{globalThis.fetch=blockedFetch;}
}
const testEnvironment={
  VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'integration/playmint-unified-engine',
  PM_REFERENCES_ENABLED:'1',PM_ART_BROKER_ENABLED:'1',PM_ART_PAID_APPROVED:'1',
  PLAYMINT_PAID_AI_DISABLED:'0',PLAYMINT_GEMINI_DISABLED:'0',GEMINI_API_KEY:'synthetic-api-key-never-sent',
  PM_ART_STAGING_DB_URL:authOrigin,PM_ART_STAGING_SERVICE_KEY:secret,SUPABASE_SERVICE_ROLE_KEY:undefined,
  PM_ART_RUN_LIMIT_MICROUSD:'1000000',PM_ART_GUEST_DAY_LIMIT_MICROUSD:'1000000',
  PM_ART_PROVIDERS:JSON.stringify({gemini:{enabled:true,reuseTerms:'synthetic-test-terms'}})
};
async function withEnvironment(extra,body){
  const next={...testEnvironment,...extra},previous={};
  for(const key of Object.keys(next)){
    previous[key]=process.env[key];
    if(next[key]===undefined)delete process.env[key];else process.env[key]=next[key];
  }
  try{return await body();}finally{
    for(const [key,value] of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
}
async function invokeApi(method,body,headers={}){
  const result={status:200,body:undefined,headers:{}};
  const response={setHeader:(key,value)=>{result.headers[key.toLowerCase()]=value;},status:code=>{result.status=code;return response;},json:value=>{result.body=value;return response;}};
  await referencesHandler({method,body,headers:{host:new URL(previewOrigin).host,origin:previewOrigin,
    'content-type':'application/json',authorization:'Bearer '+accessToken,...headers}},response);
  return result;
}
async function bodyOf(input,options){
  if(typeof options?.body==='string')return JSON.parse(options.body);
  if(input instanceof Request)return input.clone().json();
  return undefined;
}
const urlOf=input=>new URL(typeof input==='string'?input:input.url || input);
function modelResponse(value=replyBrief()){
  return Response.json({candidates:[{content:{role:'model',parts:[{text:JSON.stringify(value)}]},finishReason:'STOP'}],
    usageMetadata:{promptTokenCount:112,candidatesTokenCount:48,thoughtsTokenCount:0}});
}

test('Only active, unexpired server app_metadata grants Founder/Creator/Premium access',async()=>{
  for(const plan of ['founder','creator','premium'])assert.equal(referenceEntitlement(account(plan),stamp).eligible,true);
  for(const plan of ['free','admin','lifetime'])assert.equal(referenceEntitlement(account(plan),stamp).eligible,false);
  for(const status of ['cancelled','past_due','trialing'])assert.equal(referenceEntitlement(account('founder',{status}),stamp).eligible,false);
  for(const current_period_end of ['2026-12-11T14:59:59Z','2026-12-11T15:00:00Z','invalid'])
    assert.equal(referenceEntitlement(account('founder',{current_period_end}),stamp).eligible,false);
  assert.equal(referenceEntitlement(null,stamp).eligible,false);
  const forged={id:userId,user_metadata:account().app_metadata};
  assert.equal(referenceEntitlement(forged,stamp).eligible,false);
  assert.equal(referenceEntitlement({...account('free'),user_metadata:account().app_metadata},stamp).eligible,false);
});

test('Reference feature is enabled only on the exact authorized preview branch',async()=>{
  assert.equal(referencesEnabled(testEnvironment),true);
  for(const changes of [{VERCEL_ENV:'production'},{VERCEL_ENV:'development'},
    {VERCEL_GIT_COMMIT_REF:'main'},{VERCEL_GIT_COMMIT_REF:'integration/playmint-unified-engine-extra'},
    {PM_REFERENCES_ENABLED:'0'},{PM_ART_BROKER_ENABLED:'0'},{PM_ART_PAID_APPROVED:'0'},
    {PLAYMINT_PAID_AI_DISABLED:'true'},{GEMINI_API_KEY:''}])
    assert.equal(!!referencesEnabled({...testEnvironment,...changes}),false);
});

test('Account verification calls staging /auth/v1/user and does not trust a submitted identity',async()=>{
  const seen=[];
  const auth=async(url,options)=>{
    seen.push({url,options});
    assert.equal(url,authOrigin+'/auth/v1/user');
    assert.equal(options.headers.Authorization,'Bearer '+accessToken);
    assert.equal(options.headers.apikey,secret);
    assert.equal(options.redirect,'error');
    return Response.json(account());
  };
  const req={headers:{authorization:'Bearer '+accessToken},body:{plan:'premium',userId:secondUserId}};
  assert.equal((await referenceUser(req,testEnvironment,auth)).id,userId);
  assert.equal(seen.length,1);
  assert.equal(await referenceUser({headers:{}},testEnvironment,auth),null);
  assert.equal(seen.length,1);
  await rejects(referenceUser({headers:{authorization:'Bearer malformed'}},testEnvironment,auth),401);
  await rejects(referenceUser(req,{...testEnvironment,VERCEL_ENV:'production'},auth),503);
  await rejects(referenceUser(req,{...testEnvironment,VERCEL_GIT_COMMIT_REF:'main'},auth),503);
  await assert.rejects(referenceUser(req,{...testEnvironment,PM_ART_STAGING_SERVICE_KEY:undefined,SUPABASE_SERVICE_ROLE_KEY:'unbound-opaque-service-key'},auth),
    error=>[403,503].includes(error.status));
  await rejects(referenceUser(req,testEnvironment,async()=>Response.json({error:'invalid token'},{status:401})),401);
  await rejects(referenceUser(req,testEnvironment,async()=>Response.json({id:'invalid-id'})),401);
  assert.equal(seen.length,1,'An invalid environment must not contact the auth host');
});

test('Reference validation accepts bounded PNG/PDF and UTF-8 documents with stable digests',async()=>{
  const values=await validateReferenceFiles([pngFile(),encoded('brief.pdf','application/pdf',pdf)]);
  assert.equal(values.length,2);
  assert.equal(values[0].role,'environment');
  const imageMetadata=await sharp(Buffer.from(values[0].data,'base64')).metadata();
  assert.equal(imageMetadata.width,80);assert.equal(imageMetadata.height,40);
  assert.equal(imageMetadata.exif,undefined);
  assert.equal(values[1].role,'rules');assert.equal(values[1].mimeType,'application/pdf');
  assert.deepEqual(Buffer.from(values[1].data,'base64'),pdf);
  assert.match(values[0].digest,/^[a-f0-9]{64}$/);
  const text='# Brief\nTrois niveaux, sans boss. Éviter les pièges.';
  const [document]=await validateReferenceFiles([encoded('brief.md','text/markdown',text)]);
  assert.equal(document.text,text);assert.equal(document.data,undefined);
  const [same]=await validateReferenceFiles([encoded('renamed.txt','text/plain',text)]);
  assert.equal(document.digest,same.digest);
});

test('Invalid format, duplicate roles, malformed UTF-8, oversized files and silent truncation are rejected',async()=>{
  const bad=[[],[pngFile(),pngFile()],[plainFile(),plainFile()],
    [pngFile(),plainFile(),plainFile()],
    [encoded('x.svg','image/svg+xml','<svg/>','style')],
    [encoded('x.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document','PK')],
    [{...pngFile(),mimeType:'image/jpeg'}],[{...pngFile(),role:'unknown'}],
    [{...pngFile(),name:'../private.png'}],[{...pngFile(),data:'!!!'}],
    [encoded('x.txt','text/plain',Buffer.from([0xc3,0x28]))],
    [plainFile('abc\0def')],[plainFile(' ')],[plainFile('x'.repeat(REFERENCE_LIMITS.maxTextChars+1))],
    [encoded('x.pdf','application/pdf','not a PDF')],
    [encoded('boundary.txt','text/plain',Buffer.alloc(REFERENCE_LIMITS.maxDocumentBytes,65))],
    [encoded('huge.txt','text/plain',Buffer.alloc(REFERENCE_LIMITS.maxDocumentBytes+1,65))]];
  for(const files of bad)await rejects(validateReferenceFiles(files),422);
  const [atLimit]=await validateReferenceFiles([plainFile('x'.repeat(REFERENCE_LIMITS.maxTextChars))]);
  assert.equal(atLimit.text.length,REFERENCE_LIMITS.maxTextChars);
});

test('PDFs beyond five pages and PDFs marked encrypted are rejected before model analysis',async()=>{
  const five=await pdfBytes(5),six=await pdfBytes(6),encrypted=await pdfBytes(1,true);
  assert.equal((await validateReferenceFiles([encoded('five.pdf','application/pdf',five)])).length,1);
  await rejects(validateReferenceFiles([encoded('six.pdf','application/pdf',six)]),422);
  await rejects(validateReferenceFiles([encoded('encrypted.pdf','application/pdf',encrypted)]),422);
});

test('Analysis sends actual normalized image and PDF bytes with the authoritative mode and original prompt',async()=>{
  const l=ledger(),p=providerDouble(),service=createReferenceService({storage:l.storage,providers:p.providers,now:()=>stamp});
  const input=request([pngFile(),encoded('secret-name.pdf','application/pdf',pdf)]);
  const result=await service.analyze(input,account());
  assert.equal(p.calls.length,1);
  const call=p.calls[0];
  assert.ok(call.instruction.includes('authoritative: platformer'));
  assert.ok(call.instruction.includes(JSON.stringify(input.prompt)));
  assert.deepEqual(call.schema,REFERENCE_SCHEMA);
  const binary=call.parts.filter(part=>part.inlineData).map(part=>part.inlineData);
  assert.equal(binary.length,2);
  assert.equal(binary[0].mimeType,'image/png');
  assert.equal((await sharp(Buffer.from(binary[0].data,'base64')).metadata()).width,80);
  assert.equal(binary[1].mimeType,'application/pdf');assert.deepEqual(Buffer.from(binary[1].data,'base64'),pdf);
  assert.equal(result.calls.length,1);assert.equal(result.calls[0].estimateMicrousd,321);
  assert.ok(result.prompt.includes('Sans boss'));
});

test('Private references are encrypted at rest; cache is scoped to account, prompt and mode',async()=>{
  const l=ledger(),p=providerDouble();let clock=stamp;
  const service=createReferenceService({storage:l.storage,providers:p.providers,now:()=>clock});
  const input=request([pngFile(),plainFile('Private test story 5274. Trois niveaux. Sans boss.')]);
  const first=await service.analyze(input,account());
  const owner=referenceOwner(secret,userId),record=l.records.get(first.referenceIdentity);
  assert.equal(record.kind,'private-reference-v1');assert.equal(record.owner,owner);
  assert.deepEqual(Object.keys(record).sort(),['kind','owner','expiresAt','sealed'].sort());
  assert.ok(record.sealed.iv && record.sealed.tag && record.sealed.data);
  const encodedRecord=JSON.stringify(record);
  for(const raw of [userId,input.prompt,'Private test story 5274',replyBrief().summary,png.toString('base64')])
    assert.ok(!encodedRecord.includes(raw),'Private reference content must not enter search metadata');
  const loaded=await service.resolve(first.referenceToken,owner,'platformer');
  assert.equal(loaded.sourcePrompt,input.prompt);assert.equal(loaded.images.length,1);
  assert.deepEqual(loaded.brief,replyBrief());
  const repeat=await service.analyze({...input,run:randomUUID()},account());
  assert.equal(repeat.referenceIdentity,first.referenceIdentity);assert.deepEqual(repeat.calls,[]);
  assert.equal(p.calls.length,1);assert.equal(l.reservations.length,1);assert.equal(l.settlements.length,1);
  await rejects(service.resolve(first.referenceToken,referenceOwner(secret,secondUserId),'platformer'),403);
  await rejects(service.resolve(first.referenceToken,owner,'shooter'),409);
  await rejects(service.forJob(first.referenceIdentity,referenceOwner(secret,secondUserId)),409);
  await rejects(service.resolve(first.referenceToken.slice(0,-1)+(first.referenceToken.endsWith('0')?'1':'0'),owner),403);
  const other=await service.analyze({...input,run:randomUUID()},{...account(),id:secondUserId});
  assert.notEqual(other.referenceIdentity,first.referenceIdentity);assert.equal(p.calls.length,2);
  clock=first.expiresAt+1;
  await rejects(service.resolve(first.referenceToken,owner,'platformer'),403);
  await rejects(service.forJob(first.referenceIdentity,owner),409);
});

test('Changing the sealed ciphertext is detected and never yields a private brief',async()=>{
  const l=ledger(),p=providerDouble(),service=createReferenceService({storage:l.storage,providers:p.providers,now:()=>stamp});
  const result=await service.analyze(request(),account());
  const record=l.records.get(result.referenceIdentity),bytes=Buffer.from(record.sealed.data,'base64');
  bytes[0]^=1;record.sealed.data=bytes.toString('base64');
  await rejects(service.resolve(result.referenceToken,referenceOwner(secret,userId)),409);
});

test('Budget refusal and an already claimed analysis never call a model',async()=>{
  for(const options of [{deny:true},{claimed:true}]){
    const l=ledger(options),p=providerDouble(),service=createReferenceService({storage:l.storage,providers:p.providers,now:()=>stamp});
    await rejects(service.analyze(request(),account()),options.deny?403:409);
    assert.equal(p.calls.length,0);assert.equal(l.settlements.length,0);assert.equal(l.records.size,0);
    assert.equal(l.reservations.length,options.deny?1:0);
    assert.equal(l.releases.length,options.deny?1:0);
  }
});

test('Ambiguous calls retain their reservation; confirmed unbilled refusals release it',async()=>{
  for(const unbilledRefusal of [false,true]){
    const error=Object.assign(Error('Synthetic interrupted call'),{status:504,...(unbilledRefusal?{unbilledRefusal:true}:{})});
    const l=ledger(),p=providerDouble({error}),service=createReferenceService({storage:l.storage,providers:p.providers,now:()=>stamp});
    await rejects(service.analyze(request(),account()),504);
    assert.equal(l.reservations.length,1);assert.equal(p.calls.length,1);assert.equal(l.records.size,0);
    assert.equal(l.settlements.length,unbilledRefusal?1:0);
    if(unbilledRefusal)assert.equal(l.settlements[0].actual,0);
    assert.equal(l.releases.length,1);
  }
});

test('Known usage is settled even for a rejected model brief; unknown usage keeps the conservative charge',async()=>{
  const l=ledger(),p=providerDouble({value:{...replyBrief(),requirements:['x'.repeat(161)]}});
  const service=createReferenceService({storage:l.storage,providers:p.providers,now:()=>stamp});
  await rejects(service.analyze(request(),account()),422);
  assert.equal(l.settlements[0].actual,321);assert.equal(l.records.size,0);
  const l2=ledger(),p2=providerDouble({cost:null}),service2=createReferenceService({storage:l2.storage,providers:p2.providers,now:()=>stamp});
  const result=await service2.analyze(request(),account());
  assert.equal(l2.settlements[0].actual,10000);assert.equal(result.calls[0].estimateMicrousd,null);
});

test('No role escalation, silent prompt truncation or duplicate billing after a prompt-length refusal',async()=>{
  const l=ledger(),p=providerDouble(),service=createReferenceService({storage:l.storage,providers:p.providers,now:()=>stamp});
  await rejects(service.analyze(request(),{id:userId,user_metadata:account().app_metadata}),403);
  await rejects(service.analyze(request([],{prompt:'x'.repeat(2401)}),account()),422);
  assert.equal(p.calls.length,0);
  const input=request([plainFile()],{prompt:'x'.repeat(2390)});
  await rejects(service.analyze(input,account()),422);
  await rejects(service.analyze({...input,run:randomUUID()},account()),422);
  assert.equal(p.calls.length,1,'The analyzed result remains cached after a non-truncating length refusal');
  assert.equal(l.reservations.length,1);
});

test('Reference image roles are routed only to applicable art jobs',async()=>{
  const reference={images:[{role:'player',data:'hero'},{role:'environment',data:'world'},{role:'style',data:'palette'}]};
  assert.deepEqual(imagesForReferenceJob(reference,'player').map(x=>x.data),['hero','palette']);
  assert.deepEqual(imagesForReferenceJob(reference,'background_far').map(x=>x.data),['world','palette']);
  assert.deepEqual(imagesForReferenceJob(reference,'enemy').map(x=>x.data),['palette']);
});

test('Real SDK serialization includes original image/PDF bytes and image-reference bytes in drawing and review',async()=>{
  const requests=[];
  await withFetch(async(input,options)=>{
    const url=urlOf(input),body=await bodyOf(input,options);
    assert.equal(url.origin,'https://generativelanguage.googleapis.com');
    assert.ok(url.pathname.endsWith(':generateContent'));
    requests.push(body);
    if(body.generationConfig?.responseModalities?.includes('IMAGE'))return Response.json({
      candidates:[{content:{role:'model',parts:[{inlineData:{mimeType:'image/png',data:png.toString('base64')}}]},finishReason:'STOP'}],
      usageMetadata:{promptTokenCount:112,candidatesTokenCount:48,thoughtsTokenCount:0}});
    return modelResponse();
  },async()=>{
    const providers=providerBackend({GEMINI_API_KEY:'synthetic-no-real-provider'},{});
    const referenceParts=[{inlineData:{mimeType:'image/png',data:png.toString('base64')}},
      {inlineData:{mimeType:'application/pdf',data:pdf.toString('base64')}}];
    await providers.referenceAnalysis('Analyze these creative references.',referenceParts,REFERENCE_SCHEMA);
    assert.deepEqual(requests[0].contents[0].parts.slice(1),referenceParts);
    const refs=[{role:'environment',mimeType:'image/png',data:png.toString('base64')}];
    await providers.image('gemini','Draw matching terrain.',{slot:'collectible',width:128,height:128},refs);
    assert.ok(requests[1].contents[0].parts.some(p=>p.inlineData?.data===refs[0].data));
    await providers.json('gemini','Review fidelity.',png.toString('base64'),REFERENCE_SCHEMA,refs);
    assert.equal(requests[2].contents[0].parts.filter(p=>p.inlineData).length,2);
    assert.equal(requests.length,3,'There must be no hidden second request or retry');
  });
});

test('HTTP handler fails closed outside preview and blocks wrong origin/oversized payload before authentication',async()=>{
  await withEnvironment({VERCEL_ENV:'production'},async()=>{
    const get=await invokeApi('GET');assert.equal(get.status,200);assert.equal(get.body.state,'coming-soon');
    assert.equal((await invokeApi('POST',request())).status,503);
  });
  await withEnvironment({},async()=>{
    assert.equal((await invokeApi('DELETE')).status,405);
    assert.equal((await invokeApi('POST',request(),{origin:'https://other.example.invalid'})).status,403);
    assert.equal((await invokeApi('POST',request(),{'content-type':'multipart/form-data'})).status,403);
    assert.equal((await invokeApi('POST',{extra:'x'.repeat(3*1024*1024)})).status,413);
  });
});

test('HTTP authentication rejects forged user_metadata and anonymous POST before any ledger or model request',async()=>{
  const seen=[];
  await withEnvironment({},()=>withFetch(async(input)=>{
    const url=urlOf(input);seen.push(url.pathname);
    assert.equal(url.href,authOrigin+'/auth/v1/user');
    return Response.json({id:userId,user_metadata:account().app_metadata});
  },async()=>{
    const get=await invokeApi('GET');assert.equal(get.status,200);assert.equal(get.body.state,'locked');
    assert.equal((await invokeApi('POST',request())).status,403);
    assert.equal((await invokeApi('POST',request(),{authorization:undefined})).status,401);
    assert.deepEqual(seen,['/auth/v1/user','/auth/v1/user']);
  }));
});

test('Full HTTP path uses verified Founder identity, private encrypted storage and an exact-cache second request',async()=>{
  const records=new Map(),rpcCalls=[],providerRequests=[];
  await withEnvironment({},()=>withFetch(async(input,options)=>{
    const url=urlOf(input),body=await bodyOf(input,options);
    if(url.origin==='https://generativelanguage.googleapis.com'){
      assert.ok(url.pathname.endsWith(':generateContent'));providerRequests.push(body);return modelResponse();
    }
    assert.equal(url.origin,authOrigin,'No HTTP escape from the mock staging host');
    if(url.pathname==='/auth/v1/user')return Response.json(account());
    if(url.pathname==='/rest/v1/pm_art_catalog'){
      if(options?.method==='POST'){records.set(body.id,body.payload);return new Response(null,{status:204});}
      if(url.searchParams.get('select')==='id')return Response.json([]);
      const id=url.searchParams.get('id')?.replace(/^eq\./,'');
      return Response.json(records.has(id)?[{payload:records.get(id)}]:[]);
    }
    assert.ok(url.pathname.startsWith('/rest/v1/rpc/'));
    const name=url.pathname.split('/').pop();rpcCalls.push({name,body});
    assert.ok(['pm_art_claim','pm_reference_hold','pm_art_settle','pm_art_settle_receipts','pm_art_release'].includes(name));
    return Response.json(true);
  },async()=>{
    const status=await invokeApi('GET');assert.equal(status.body.state,'ready');assert.equal(status.body.plan,'founder');
    const input=request([pngFile(),encoded('brief.pdf','application/pdf',pdf)]);
    const first=await invokeApi('POST',input);assert.equal(first.status,200,JSON.stringify(first.body));
    assert.equal(first.headers['cache-control'],'private, no-store');assert.equal(first.headers.vary,'Authorization');
    assert.ok(first.body.referenceToken);assert.equal(first.body.calls.length,1);
    const second=await invokeApi('POST',{...input,run:randomUUID()});assert.equal(second.status,200);
    assert.equal(second.body.referenceIdentity,first.body.referenceIdentity);assert.deepEqual(second.body.calls,[]);
    assert.equal(providerRequests.length,1);assert.equal(records.size,1);
    assert.equal(rpcCalls.filter(x=>x.name==='pm_reference_hold').length,1);
    assert.equal(rpcCalls.find(x=>x.name==='pm_reference_hold').body.visitor,referenceOwner(secret,userId));
    const sent=providerRequests[0].contents[0].parts.filter(p=>p.inlineData);
    assert.equal(sent.length,2);assert.equal(sent[1].inlineData.data,pdf.toString('base64'));
    const record=[...records.values()][0];assert.equal(record.kind,'private-reference-v1');assert.ok(record.sealed?.tag);
    assert.ok(!JSON.stringify(record).includes(input.prompt));
  }));
});

test('Art broker carries actual reference pixels through plan, drawing and final QA; private assets cannot cross accounts',async()=>{
  const lab=fixture({geminiOnly:true,providerNames:['gemini']}),trace=[];
  const brokerSecret='test-only-signing-key';
  lab.providers.referenceAnalysis=async()=>({value:replyBrief(),cost:1,model:'fixture-reference'});
  const originalJson=lab.providers.json,originalImage=lab.providers.image;
  lab.providers.json=async(provider,prompt,image,schema,refs=[])=>{
    trace.push({kind:image?'review':'plan',refs});return originalJson(provider,prompt,image,schema);
  };
  lab.providers.image=async(provider,prompt,spec,refs=[])=>{
    trace.push({kind:'image',refs});return originalImage(provider,prompt,spec);
  };
  const referenceService=createReferenceService({storage:lab.storage,providers:lab.providers,secret:brokerSecret,now:()=>stamp});
  const result=await referenceService.analyze(request([pngFile()]),account());
  const owner=referenceOwner(brokerSecret,userId);
  const broker=createArtBroker({secret:brokerSecret,settings:lab.settings,storage:lab.storage,
    providers:lab.providers,referenceService,geminiOnly:true,now:()=>stamp});
  const roles=requiredGeminiRoles('platformer',false);
  const planInput={action:'plan',run:randomUUID(),mode:'platformer',prompt:result.prompt,bossEnabled:false,
    referenceToken:result.referenceToken,slots:Object.fromEntries(roles.map(role=>[role,null])),
    missing:[{role:'art-direction',subject:result.prompt}]};
  const plan=await broker(planInput,owner),assets={};
  for(const item of plan.assets){
    const render={action:'render',run:planInput.run,ticket:item.ticket};
    const fresh=await broker(render,owner);assets[item.slot]=fresh.asset;
    const callsBefore=lab.log.length,repeat=await broker(render,owner);
    assert.deepEqual(repeat.calls,[]);assert.equal(repeat.asset.id,fresh.asset.id);assert.equal(lab.log.length,callsBefore);
  }
  const reference=await referenceService.resolve(result.referenceToken,owner,'platformer');
  for(const kind of ['plan','image','review'])assert.ok(trace.some(t=>t.kind===kind && t.refs.some(r=>r.data===reference.images[0].data)),
    'The real '+kind+' call must receive reference image bytes');
  const edit={...planInput,run:randomUUID(),slots:Object.fromEntries(roles.map(role=>[role,assets[role].id])),
    missing:[{role:'edit',subject:'Make my hero blue'}]};
  assert.ok((await broker(edit,owner)).assets.length>0,'The legitimate owner can edit the private game');
  const before=lab.log.length,{referenceToken:unused,...withoutToken}=edit;
  assert.ok(unused);
  await assert.rejects(broker({...withoutToken,run:randomUUID()},referenceOwner(brokerSecret,secondUserId)),
    error=>[403,422].includes(error.status));
  assert.equal(lab.log.length,before,'Cross-account private asset reuse must stop before a provider call');
});

test('Art broker rejects unresolved reference uncertainties before planning',async()=>{
  const lab=fixture({geminiOnly:true,providerNames:['gemini']});
  const referenceService={resolve:async()=>({id:'f'.repeat(64),images:[],brief:{...replyBrief(),uncertainties:['Le nombre de niveaux est illisible.']}})};
  const broker=createArtBroker({secret:'test-only-signing-key',settings:lab.settings,storage:lab.storage,providers:lab.providers,referenceService});
  const roles=requiredGeminiRoles('platformer',false),prompt='A forest';
  await rejects(broker({action:'plan',run:randomUUID(),mode:'platformer',prompt,bossEnabled:false,referenceToken:'synthetic',
    slots:Object.fromEntries(roles.map(role=>[role,null])),missing:[{role:'art-direction',subject:prompt}]},'owner'),422);
  assert.equal(lab.log.length,0);assert.equal(lab.holds.size,0);
});

let failures=0;
for(const {name,body} of tests){
  try{await body();console.log('PASS '+name);}
  catch(error){failures++;console.error('FAIL '+name+'\n'+error.stack);}
  finally{globalThis.fetch=blockedFetch;}
}
console.log(`Prompt references: ${tests.length-failures}/${tests.length} passed; real network and provider calls: 0.`);
if(failures)process.exitCode=1;
