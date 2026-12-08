import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudflareDimensions,prepareCloudflareRequest,executeCloudflareRequest,cloudflareSettlement,CF_IMAGE_MODEL,CF_TEXT_MODEL} from '../server/cloudflareAi.js';
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test-only'};
const fakePng='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2YAAAAASUVORK5CYII=';
test('FLUX dimensions and multipart references follow the model contract',()=>{
 assert.deepEqual(cloudflareDimensions('16:9','1K'),{width:1024,height:576});
 const p=prepareCloudflareRequest({action:'image',prompt:'A city',aspectRatio:'1:1',imageSize:'1K',referenceImageDataUrls:['data:image/png;base64,'+fakePng]});
 assert.equal(p.model,CF_IMAGE_MODEL);assert.equal(p.body.get('width'),'1024');assert.ok(p.body.get('input_image_0') instanceof Blob);assert.equal(p.estimate,287*4+59);assert.ok(p.ceiling>=p.estimate);
 assert.throws(()=>prepareCloudflareRequest({action:'image',prompt:'A city',referenceImageDataUrls:Array(5).fill('data:image/png;base64,'+fakePng)}));
});
test('image and structured text result adaptation, no live provider calls',async()=>{
 const p=prepareCloudflareRequest({action:'image',prompt:'A city'});
 const out=await executeCloudflareRequest(p,{env,fetcher:async(url,opts)=>{assert.ok(url.endsWith(CF_IMAGE_MODEL));assert.equal(opts.headers.Authorization,'Bearer test-only');return new Response(JSON.stringify({success:true,result:{image:fakePng}}));}});
 assert.equal(out.candidates[0].content.parts[0].inlineData.mimeType,'image/png');assert.equal(cloudflareSettlement(out).p_estimate,1148);
 const json=prepareCloudflareRequest({action:'json',prompt:'Return object',imageDataUrl:'data:image/png;base64,'+fakePng});
 assert.equal(json.model,CF_TEXT_MODEL);assert.equal(JSON.parse(json.body).messages[1].content[1].type,'image_url');
 const structured=await executeCloudflareRequest(json,{env,fetcher:async()=>new Response(JSON.stringify({choices:[{message:{content:'{"ok":true}'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:10}}))});
 assert.deepEqual(JSON.parse(structured.text),{ok:true});assert.equal(cloudflareSettlement(structured).p_estimate,13);
 await assert.rejects(executeCloudflareRequest(p,{env,fetcher:async()=>new Response('{}',{status:429})}),e=>e.kind==='quota');
 await assert.rejects(executeCloudflareRequest(p,{env:{},fetcher:async()=>{throw Error('not called');}}),e=>e.kind==='no-key');
});
