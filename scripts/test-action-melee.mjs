import assert from 'node:assert/strict';
import { getMeleeClipPose, MELEE_CLIP_SLOT, resolveMeleeClip } from '../src/game/meleeClip.js';

const boxerPrompt = 'An unarmed boxer who fights with their fists.';
const player = {
  heroRef: 'dude:approved-appearance-v1',
  meleeEquipment: { kind: 'unarmed', verified: true },
  meleeCombat: { style: 'punch', reviewedPrompt: boxerPrompt },
  facingVerified: true,
};
const clip = {
  version: 1,
  heroRef: player.heroRef,
  weaponKind: 'unarmed',
  action: 'punch',
  facing: 'right',
  mirrorSafe: true,
  frames: { cols: 6, rows: 1, frameWidth: 64, frameHeight: 48 },
  contactFrame: 1,
  durationMs: 324,
};
const image = { naturalWidth: 384, naturalHeight: 48 };
const resolve = (candidate = clip, hero = player, sheet = image, height = 48, prompt = boxerPrompt) =>
  resolveMeleeClip({ player: hero, [MELEE_CLIP_SLOT]: candidate }, sheet, height, prompt);

assert.equal(resolve(), clip);
assert.equal(resolve(clip, player, image, 48, '  An UNARMED  boxer who fights with their fists. '), clip);
assert.equal(resolve(clip, player, image, 48, 'A fighter wielding a katana.'), null);
assert.equal(resolve(clip, player, image, 48, ''), null);
assert.deepEqual(getMeleeClipPose(clip, false), { startFrame: 0, flipX: false });
assert.deepEqual(getMeleeClipPose(clip, true), { startFrame: 0, flipX: true });

const left = { ...clip, facing: 'left', mirrorSafe: false };
assert.equal(resolve(left), left);
assert.deepEqual(getMeleeClipPose(left, true), { startFrame: 0, flipX: false });
assert.equal(getMeleeClipPose(left, false), null);

const nativeDirections = { ...clip, mirrorSafe: false, frames: { ...clip.frames, rows: 2 } };
assert.equal(resolve(nativeDirections, player, { ...image, naturalHeight: 96 }), nativeDirections);
assert.deepEqual(getMeleeClipPose(nativeDirections, false), { startFrame: 0, flipX: false });
assert.deepEqual(getMeleeClipPose(nativeDirections, true), { startFrame: 6, flipX: false });

for (const [weaponKind, prompt] of [
  ['katana', 'A samurai carrying a katana.'],
  ['sword', 'A knight carrying a sword.'],
]) {
  const armed = { ...player, meleeEquipment: { kind: weaponKind, verified: true }, meleeCombat: { style: 'punch', reviewedPrompt: prompt } };
  assert.equal(resolve(clip, armed, image, 48, prompt), null);
  assert.equal(resolve({ ...clip, weaponKind }, armed, image, 48, prompt), null);
}

for (const fields of [
  { version: 2 }, { heroRef: 'new-hero' }, { weaponKind: 'sword' }, { facing: 'front' },
  { action: undefined }, { action: 'kick' },
  { mirrorSafe: undefined }, { contactFrame: -1 }, { contactFrame: 6 }, { durationMs: 334 },
  { durationMs: 5 }, { frames: {} }, { frames: { ...clip.frames, rows: 2 } },
]) assert.equal(resolve({ ...clip, ...fields }), null, JSON.stringify(fields));

assert.equal(resolveMeleeClip({}, null, 48), null);
assert.equal(resolve(null), null);
assert.equal(resolve(clip, { ...player, heroRef: '' }), null);
assert.equal(resolve(clip, { ...player, facingVerified: false }), null);
assert.equal(resolve(clip, { ...player, meleeEquipment: { kind: 'unarmed', verified: false } }), null);
assert.equal(resolve(clip, { ...player, meleeEquipment: undefined }), null);
assert.equal(resolve(clip, { ...player, meleeEquipment: { kind: 'unknown', verified: true } }), null);
assert.equal(resolve(clip, { ...player, meleeCombat: undefined }), null);
assert.equal(resolve(clip, { ...player, meleeCombat: { style: 'kick', reviewedPrompt: boxerPrompt } }), null);
assert.equal(resolve(clip, { ...player, meleeCombat: { style: 'punch', reviewedPrompt: '' } }), null);
assert.equal(resolve({ ...clip, action: undefined }, { ...player, meleeCombat: undefined }), null);
assert.equal(resolve(clip, player, { ...image, naturalWidth: 383 }), null);
assert.equal(resolve(clip, player, image, 64), null);
console.log('Action Quest contextual punch approval, equipment, facing and legacy fallback passed.');
