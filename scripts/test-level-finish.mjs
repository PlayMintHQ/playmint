import assert from 'node:assert/strict';
import { findSurfaceLane } from '../src/game/modes/platformerPlacement.js';
import { ACTION_PLATFORM_TILE_W } from '../src/gameConfig.js';
import { fitQuestLandings, heroHeight } from '../src/game/visualQuality/worldScale.js';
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

// A wider landing must never turn a previously reachable jump into a longer one,
// merge two neighbouring ledges or push the final pad outside the world.
const ledges = [
  {x: 40, scaleX: 1, y: 120}, {x: 110, scaleX: 1, y: 110, hasEnemy: true},
  {x: 430, scaleX: 1, y: 80, hasEnemy: true}, {x: 760, scaleX: 1, y: 65},
];
const fitted = fitQuestLandings(ledges, 810);
const extents = p => [p.x - p.scaleX * ACTION_PLATFORM_TILE_W / 2, p.x + p.scaleX * ACTION_PLATFORM_TILE_W / 2];
for (const [i, pad] of fitted.entries()) {
  const [left, right] = extents(pad), [wasLeft, wasRight] = extents(ledges[i]);
  assert.ok(left >= 0 && right <= 810 && left <= wasLeft && right >= wasRight);
  assert.equal(pad.y, ledges[i].y);
  if (i) {
    const gap = left - extents(fitted[i - 1])[1], oldGap = wasLeft - extents(ledges[i - 1])[1];
    assert.ok(gap <= oldGap && gap >= Math.min(heroHeight('platformer') / 2, oldGap));
  }
}
assert.equal(fitted[2].scaleX * ACTION_PLATFORM_TILE_W, heroHeight('platformer') * 2);
