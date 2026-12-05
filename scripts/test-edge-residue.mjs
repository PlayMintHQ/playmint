import assert from 'node:assert/strict';
import {patternedBorderResidue} from '../src/game/visualQuality/edgeResidue.js';
function fixture(pattern){const width=40,height=40,data=new Uint8ClampedArray(width*height*4);for(let y=8;y<32;y++)for(let x=10;x<30;x++){const i=(y*width+x)*4,v=pattern?(x+y)%2?224:24:90;data.set([v,v,v,255],i);}return {width,height,data};}
assert.equal(patternedBorderResidue(fixture(false)),false);
assert.equal(patternedBorderResidue(fixture(true)),true);
assert.equal(patternedBorderResidue({width:8,height:8,data:new Uint8ClampedArray(256)}),false);
console.log('PASS patterned border detection fixtures');