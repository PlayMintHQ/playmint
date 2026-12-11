import assert from 'node:assert/strict';
import sharp from 'sharp';
import {makePair,subject} from './qualify-premium-pair.mjs';

const rows=new Map(), reserved=new Set(), calls=[],settled=[];
const storage={get:id=>rows.get(id),put:(id,obj)=>rows.set(id,obj),
  reserve:({id})=>{assert.ok(!reserved.has(id));reserved.add(id);},settle:(id,cost)=>settled.push([id,cost])};
const providers={ceiling:()=>558695,async image(provider,prompt,spec){
  assert.equal(provider,'gemini');assert.ok(prompt.startsWith(subject));
  calls.push(prompt);
  const png=await sharp({create:{...spec,channels:3,background:calls.length===1?'#542535':'#363b64'}}).png().toBuffer();
  return {value:png.toString('base64'),cost:90801,model:'gemini-3.1-flash-image'};
}};
const first=await makePair(storage,providers,'authorized test reuse');
const second=await makePair(storage,providers,'authorized test reuse');
assert.deepEqual(first,second);assert.equal(calls.length,2);assert.equal(settled.length,2);
assert.notEqual(first[0].sha256,first[1].sha256);
await assert.rejects(makePair(storage,providers,'changed terms'));assert.equal(calls.length,2);
console.log('PASS simulated pair: same scene, two Gemini image calls, two separate reservations, distinct content, exact cache replay with zero calls.');
