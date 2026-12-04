import assert from 'node:assert/strict';
import { gameModes } from '../src/game/modes/catalog.js';
import { animationProfile, acceptsRunnerSkeleton, compatibleMotionClip, directionalFrame } from '../src/game/visualQuality/animationProfile.js';
import { makeArtDirection } from '../src/game/visualQuality/direction.js';
import { resolveFamily, cachedFamily } from '../src/game/visualQuality/families.js';
import { isIsolatedEnvironment } from '../server/environmentIsolation.js';

for (const mode of gameModes) {
  const profile = animationProfile(mode.gameType || mode.id);
  assert.equal(profile.id, mode.id);
  assert.equal(profile.view, mode.view);
  for (const family of ['retro', 'illustrated', 'cinematic']) {
    const direction = makeArtDirection({ gameType: mode.gameType || mode.id, sourcePrompt: 'cinematic in ancient Egypt', artFamilyChoice: family });
    assert.equal(direction.family, family);
    assert.equal(direction.view, mode.view);
    assert.match(direction.material, /sandstone/);
    assert.equal(acceptsRunnerSkeleton(mode.id, family), mode.id === 'runner' && family === 'retro');
    assert.equal(cachedFamily({ assetMeta: { visualQuality: { direction } } }), family);
    assert.equal(cachedFamily({ config: { artFamily: family } }), family);
  }
}
assert.equal(resolveFamily('auto', 'aquarelle'), 'illustrated');
assert.equal(cachedFamily({}), 'retro');
const need = { action: 'run', family: 'retro', identity: 'fixture', geometryKey: '32x32', equipment: 'kit' };
const clip = { ...need, verifiedIdentity: 'fixture', actor: 'character', view: 'topdown',
  offset: 2, count: 3, directions: 8, frameTotal: 26, report: { status: 'pass' } };
for (const mode of ['shooter', 'football-lite']) assert.ok(compatibleMotionClip(mode, need, clip));
for (const mode of ['fighting-arena', 'runner', 'racing-rush']) assert.equal(compatibleMotionClip(mode, need, clip), false);
for (const invalid of [{ family: 'cinematic' }, { verifiedIdentity: 'other' }, { equipment: 'axe' }, { frameTotal: 25 }, { geometryKey: null }, { report: null }]) {
  assert.equal(compatibleMotionClip('football-lite', need, { ...clip, ...invalid }), false);
}
assert.deepEqual([0, Math.PI / 2, -Math.PI / 2, 2 * Math.PI].map(a => directionalFrame(clip, a, 4)), [3, 9, 21, 3]);
assert.ok(isIsolatedEnvironment({ VERCEL: '1', VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'feat/game-modes-visual-foundation' }));
console.log('PASS seven profiles, art family precedence, legacy metadata, cross-mode clip safety, directional frames and isolation.');
