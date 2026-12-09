import assert from 'node:assert/strict';
import {selectMusic} from '../src/game/audio/selection.js';
import {renderJapanLoop} from '../src/game/audio/japanLoops.js';
const q=(sourcePrompt,gameType='platformer',generated=true)=>selectMusic({sourcePrompt,gameType,themeKey:'city'},generated);
assert.equal(q('Samurai in Japan City'),'japan-traditional');
assert.equal(q('Un samouraï dans une ville japonaise'),'japan-traditional');
assert.equal(q('Cyberpunk Tokyo'),'japan-urban');
assert.equal(q('Samurai boss battle'),'japan-battle');
assert.equal(q('Kyoto','shooter'),'japan-battle');
assert.equal(q('Kyoto','runner'),'japan-battle');
assert.equal(q('Tokyo','platformer',false),'futuristic');
assert.equal(q('Tokyo with Japanese music','platformer',false),'japan-traditional');
assert.equal(q('Forest with spiders','shooter'),'combat');
for(const p of ['japan-traditional','japan-urban','japan-battle']){
 const b=renderJapanLoop(p),v=new DataView(b);assert.equal(v.getUint32(24,true),22050);assert.equal(v.getUint32(40,true),b.byteLength-44);assert(v.getUint32(40,true)>100000);
 let peak=0;for(let i=44;i<b.byteLength;i+=2)peak=Math.max(peak,Math.abs(v.getInt16(i,true)));assert(peak>1000&&peak<32767);
}
console.log('Contextual audio checks passed');
