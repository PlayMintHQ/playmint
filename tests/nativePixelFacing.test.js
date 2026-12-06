import test from 'node:test';
import assert from 'node:assert/strict';
import {nativePixelFacing,nativePixelFrame} from '../src/game/assetPipeline/nativePixelFacing.js';
test('four directional native RPG poses retain the gameplay angle',()=>{
 assert.equal(nativePixelFacing(0),'right');assert.equal(nativePixelFacing(Math.PI/2),'down');
 assert.equal(nativePixelFacing(Math.PI),'left');assert.equal(nativePixelFacing(-Math.PI/2),'up');
 assert.equal(nativePixelFacing(NaN,'left'),'left');
});
test('native pixel movement loops; attacks stop on last frame; absent clips are not invented',()=>{
 const f={cols:4,rows:4,directions:{right:{walk:[1,2],attack:[8,9]}}};
 assert.deepEqual(nativePixelFrame(f,'walk',0,250,8),{frame:1,facing:'right'});
 assert.deepEqual(nativePixelFrame(f,'attack',0,1000,8),{frame:9,facing:'right'});
 assert.equal(nativePixelFrame(f,'death',0,1000),null);
 assert.equal(nativePixelFrame(f,'walk',Math.PI,0),null);
});
