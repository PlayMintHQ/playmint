import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { artDirectionKey, directionPrompt, isVisualReplacementCompatible, makeArtDirection, readArtDirection } from '../src/game/visualQuality/direction.js';
import { frameRects, inspectSpritePixels, reportSprite } from '../src/game/visualQuality/spriteReport.js';
import { visualFixture } from '../src/game/visualQuality/fixtures.js';

const quest = { gameType: 'platformer', themeKey: 'forest' };
const art = { styleGuide: { styleSummary: 'Forest pixel art', colorPalette: 'moss, steel and amber' }, subjects: { floor: 'mossy slate' } };
const direction = makeArtDirection(quest, art);
const config = { ...quest, assetMeta: { visualQuality: { version: 1, direction } },
  visualFixture: 'medieval-quest-v1', encounterRoster: { version: 1, artworkId: 'medieval-quest' } };
assert.equal(readArtDirection(config), direction);
assert.equal(readArtDirection(quest), null);
assert.equal(readArtDirection({ ...config, themeKey: 'lava' }), null);
assert.equal(visualFixture({ ...config, dynamicAssetUrls: true }), null);
assert.equal(visualFixture({ ...config, preloadedImages: { player: {} } }), null);
assert.equal(visualFixture(config).name, 'quest');
assert.match(directionPrompt(direction), /side view.*mossy slate/);
const top = makeArtDirection({ gameType: 'shooter', themeKey: 'city' }, art);
assert.match(directionPrompt(top), /directly overhead.*mossy slate/);
assert.notEqual(artDirectionKey(top), artDirectionKey(direction));
assert.equal(makeArtDirection({ gameType: 'unknown' }), null);
assert.notEqual(artDirectionKey(direction), artDirectionKey(makeArtDirection(quest, { ...art, styleGuide: { colorPalette: 'violet' } })));

const wish = { identity: 'approved soldier', slot: 'player', directionKey: artDirectionKey(direction), geometryKey: '48x48' };
const approved = { verifiedIdentity: wish.identity, slot: wish.slot, directionKey: wish.directionKey, geometryKey: '48x48', report: { status: 'pass' } };
assert.equal(isVisualReplacementCompatible(wish, approved), true);
for (const mismatch of [{ verifiedIdentity: 'different soldier' }, { geometryKey: 'wrong layout' },
  { directionKey: artDirectionKey(top) }, { report: { status: 'review' } }, { slot: 'enemy' }]) {
  assert.equal(isVisualReplacementCompatible(wish, { ...approved, ...mismatch }), false);
}

function sample(rect, alpha = 255) {
  const width = 32, height = 32, data = new Uint8ClampedArray(width * height * 4);
  if (rect) for (let y = rect[1]; y < rect[1] + rect[3]; y++) {
    for (let x = rect[0]; x < rect[0] + rect[2]; x++) data[(y * width + x) * 4 + 3] = alpha;
  }
  return inspectSpritePixels({ width, height, data });
}
const standing = sample([9, 8, 11, 23]);
assert.deepEqual(standing.bounds, { x: 9, y: 8, width: 11, height: 23 });
assert.equal(reportSprite([standing]).status, 'pass');
assert.equal(reportSprite([sample(null)]).status, 'invalid');
assert.deepEqual(reportSprite([sample([4, 5, 28, 27], 100)], { paleEdge: true }).issues, ['pale-edge-bar', 'soft-alpha']);
const sheet = reportSprite([standing, standing, sample([3, 5, 20, 7]), sample(null)], { sheet: true });
assert.deepEqual(sheet.issues, ['empty-frame', 'check-baseline', 'duplicate-run-frame', 'check-proportions']);
assert.equal(reportSprite([standing], { view: 'topdown' }).baseline, null);
assert.equal(frameRects(64, 32, { cols: 2, frameWidth: 32, frameHeight: 32, runFrameCount: 1 }).length, 1);
assert.equal(frameRects(65, 32, { cols: 2, frameWidth: 32, frameHeight: 32 }), null);
assert.equal(frameRects(64, 32, { cols: 2, frameWidth: 32, frameHeight: 32, runFrameCount: 3 }), null);
for (const role of ['quest-chaser', 'quest-ranged', 'quest-heavy', 'quest-hero', 'arena-hero', 'arena-chaser', 'arena-ranged', 'arena-heavy']) {
  const png = await readFile(new URL('../public/assets/visual-quality/' + role + '.png', import.meta.url));
  const size = role === 'quest-hero' ? [255, 45] : role === 'arena-hero' ? [48, 48] : [54, 48];
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], size);
  assert.equal(png[25], 6);
}
console.log('PASS directional contracts, camera/identity/geometry cache gates, sprite measurements, and approved fixture dimensions');

const { resolveFamily, cachedFamily } = await import('../src/game/visualQuality/families.js');
assert.equal(resolveFamily('retro', 'cinematic lighting'), 'retro');
assert.equal(resolveFamily('auto', 'Illustrated Premium avec un éclairage cinématique'), 'illustrated');
assert.equal(resolveFamily('auto', 'renard dans une ville semi-réaliste'), 'cinematic');
assert.equal(resolveFamily('auto', 'monde 16-bit amélioré'), 'retro');
assert.equal(cachedFamily({}), 'historical');
assert.equal(cachedFamily({assetMeta:{visualQuality:{direction:{family:'cinematic'}}}}), 'cinematic');

assert.equal(cachedFamily({assetMeta:{visualQuality:{direction}}}), 'retro');
assert.equal(cachedFamily({config:{artFamily:'retro'}}), 'historical');
