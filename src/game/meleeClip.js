export const MELEE_CLIP_SLOT = 'player_melee';

// Keep v1 clips within the existing ~333 ms slash lifetime. Contact metadata
// marks the pose in the artwork. Combat still starts when the attack is accepted.
export function resolveMeleeClip(slots, image, playerFrameHeight) {
  const hero = slots?.player;
  const clip = slots?.[MELEE_CLIP_SLOT];
  const { frames } = clip || {};
  if (
    clip?.version !== 1 || !hero?.heroRef || typeof hero.heroRef !== 'string' ||
    clip.heroRef !== hero.heroRef || hero.facingVerified !== true ||
    hero.meleeEquipment?.verified !== true || !hero.meleeEquipment.kind ||
    typeof clip.weaponKind !== 'string' || clip.weaponKind !== hero.meleeEquipment.kind ||
    !['left', 'right'].includes(clip.facing) || typeof clip.mirrorSafe !== 'boolean'
  ) return null;

  if (
    !Number.isInteger(frames?.cols) || frames.cols < 2 || frames.cols > 32 ||
    ![1, 2].includes(frames.rows) || (frames.rows === 2 && clip.mirrorSafe) ||
    !Number.isInteger(frames.frameWidth) || frames.frameWidth < 1 ||
    !Number.isInteger(frames.frameHeight) || frames.frameHeight < 1 || frames.frameHeight !== playerFrameHeight ||
    image?.naturalWidth !== frames.cols * frames.frameWidth || image?.naturalHeight !== frames.rows * frames.frameHeight ||
    !Number.isInteger(clip.contactFrame) || clip.contactFrame < 0 || clip.contactFrame >= frames.cols ||
    !Number.isInteger(clip.durationMs) || clip.durationMs < frames.cols || clip.durationMs > 333
  ) return null;

  return clip;
}

export function getMeleeClipPose(clip, facingLeft) {
  if (facingLeft === (clip.facing === 'left')) return { startFrame: 0, flipX: false };
  if (clip.frames.rows === 2) return { startFrame: clip.frames.cols, flipX: false };
  return clip.mirrorSafe ? { startFrame: 0, flipX: true } : null;
}
