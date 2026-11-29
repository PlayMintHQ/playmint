import assert from 'node:assert/strict';
import { classifyThumbnailPixels } from '../src/game/savedGames/thumbnailQuality.js';

const solid = (pixel, count = 100) => Uint8ClampedArray.from(Array.from({ length: count }, () => pixel).flat());

assert.equal(classifyThumbnailPixels(solid([0, 0, 0, 255])), 'blank');
assert.equal(classifyThumbnailPixels(solid([70, 40, 90, 0])), 'blank');
assert.equal(classifyThumbnailPixels(solid([70, 40, 90, 255])), 'blank');

const darkScene = solid([10, 7, 18, 255]);
darkScene.set([60, 32, 90, 255]);
assert.equal(classifyThumbnailPixels(darkScene), 'review');

const nightScene = solid([10, 7, 18, 255]);
nightScene.set(solid([67, 41, 103, 255], 25), 100);
assert.equal(classifyThumbnailPixels(nightScene), 'valid');

const normalScene = solid([25, 30, 47, 255]);
normalScene.set(solid([66, 183, 125, 255], 45), 80);
assert.equal(classifyThumbnailPixels(normalScene), 'valid');

console.log('Thumbnail quality checks passed (6 assertions).');
