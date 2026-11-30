import assert from 'node:assert/strict';
import { getMeleeClipPose, MELEE_CLIP_SLOT, resolveMeleeClip } from '../src/game/meleeClip.js';

const player = {
  heroRef: 'dude:approved-appearance-v1',
  meleeEquipment: { kind: 'unarmed', verified: true },
  facingVerified: true,
};
const clip = {
  version: 1,
  heroRef: player.heroRef,
  weaponKind: 'unarmed',
  facing: 'right',
  mirrorSafe: true,
  frames: { cols: 6, rows: 1, frameWidth: 64, frameHeight: 48 },
  contactFrame: 1,
  durationMs: 324,
};
const image = { naturalWidth: 384, naturalHeight: 48 };
const resolve = (candidate = clip, hero = player, sheet = image, height = 48) =>
  resolveMeleeClip({ player: hero, [MELEE_CLIP_SLOT]: candidate }, sheet, height);

assert.equal(resolve(), clip);
assert.deepEqual(getMeleeClipPose(clip, false), { startFrame: 0, flipX: false });
assert.deepEqual(getMeleeClipPose(clip, true), { startFrame: 0, flipX: true });

const left = { ...clip, facing: 'left', mirrorSafe: false };
assert.equal(resolve(left), left);
assert.deepEqual(getMeleeClipPose(left, true), { startFrame: 0, flipX: false });
assert.equal(getMeleeClipPose(left, false), null);

const sword = { ...clip, weaponKind: 'katana', mirrorSafe: false, frames: { ...clip.frames, rows: 2 } };
assert.equal(resolve(sword, { ...player, meleeEquipment: { kind: 'katana', verified: true } },
  { ...image, naturalHeight: 96 }), sword);
assert.deepEqual(getMeleeClipPose(sword, false), { startFrame: 0, flipX: false });
assert.deepEqual(getMeleeClipPose(sword, true), { startFrame: 6, flipX: false });

for (const fields of [
  { version: 2 }, { heroRef: 'new-hero' }, { weaponKind: 'sword' }, { facing: 'front' },
  { mirrorSafe: undefined }, { contactFrame: -1 }, { contactFrame: 6 }, { durationMs: 334 },
  { durationMs: 5 }, { frames: {} }, { frames: { ...clip.frames, rows: 2 } },
]) assert.equal(resolve({ ...clip, ...fields }), null, JSON.stringify(fields));

assert.equal(resolveMeleeClip({}, null, 48), null);
assert.equal(resolve(null), null);
assert.equal(resolve(clip, { ...player, heroRef: '' }), null);
assert.equal(resolve(clip, { ...player, facingVerified: false }), null);
assert.equal(resolve(clip, { ...player, meleeEquipment: { kind: 'unarmed', verified: false } }), null);
assert.equal(resolve(clip, { ...player, meleeEquipment: undefined, promptUsed: 'unarmed fighter' }), null);
assert.equal(resolve(clip, player, { ...image, naturalWidth: 383 }), null);
assert.equal(resolve(clip, player, image, 64), null);
console.log('Action Quest melee metadata, hero and equipment matching, facing and safe fallback passed.');
