import assert from 'node:assert/strict';
import { findSurfaceLane } from '../src/game/modes/platformerPlacement.js';
import { markerTheme } from '../src/game/modes/levelMarker.js';

const platform = { left: 200, right: 400, top: 800, bottom: 832 };
const compact = { left: -16, right: 16, top: -50 };
const wide = { left: -38, right: 38, top: -32 };
assert.deepEqual(findSurfaceLane(platform, [platform], compact, 300), { left: 218, right: 382, x: 300, y: 800 });
const ceiling = { left: 280, right: 320, top: 743, bottom: 765 };
assert.equal(findSurfaceLane(platform, [platform, ceiling], compact, 300).x, 262);
assert.equal(findSurfaceLane(platform, [platform, ceiling], wide, 300).x, 300);
const wall = { left: 206, right: 394, top: 755, bottom: 805 };
assert.equal(findSurfaceLane(platform, [platform, wall], compact, 300), null);
assert.equal(findSurfaceLane({ ...platform, left: 240, right: 280 }, [], wide, 260), null);

for (const [tag, style] of Object.entries({ medieval: 'fantasy', jungle: 'forest', cyberpunk: 'future', winter: 'ice', desert: 'desert', volcanic: 'lava' })) {
  assert.equal(markerTheme({ assetMeta: { tags: [tag] } }, true), style);
}
assert.equal(markerTheme({ themeKey: 'lava', assetMeta: { tags: ['snow'] } }, false), 'lava');
assert.equal(markerTheme({ themeKey: 'city' }, true), 'neutral');
assert.equal(markerTheme({ assetMeta: { tags: ['jungle', 'snow'] } }, true), 'neutral');
console.log('Level marker palettes, walkable surfaces, narrow platforms, and overhead/side exclusions passed.');
