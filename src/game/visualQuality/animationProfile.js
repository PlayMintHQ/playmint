import { worldQualityProfile } from './worldQuality.js';
import { findGameMode } from '../modes/catalog.js';

// Actions describe reusable art. A profile never enables a game or requests a rig.
const actionsByMode = {
  runner: ['idle', 'run', 'jump'],
  'action-quest': ['idle', 'walk', 'jump', 'melee'],
  'shooter-arena': ['idle', 'run', 'fire'],
  'rpg-lite': ['idle', 'walk', 'melee'],
  'football-lite': ['idle', 'run', 'pass', 'shoot'],
  'fighting-arena': ['idle', 'walk', 'attack', 'block', 'dodge'],
  'racing-rush': ['drive', 'turn'],
};

export function animationProfile(value) {
  const mode = findGameMode(value);
  if (!mode) return null;
  return {
    id: mode.id, view: mode.view, actor: mode.id === 'racing-rush' ? 'vehicle' : 'character',
    actions: [...new Set([...actionsByMode[mode.id],...Object.values(worldQualityProfile(mode.id,'retro').roles).flat()])],
  };
}

export function acceptsRunnerSkeleton(mode, family = 'retro') {
  return family === 'retro' && animationProfile(mode)?.id === 'runner';
}

// Atlas rows start facing east and proceed clockwise. A side-view strip can
// use one facing and the renderer can mirror the actor independently.
export function directionalFrame(clip, rotation, step) {
  const { offset, count, directions } = clip;
  const slice = Math.round(rotation * directions / (2 * Math.PI));
  const facing = ((slice % directions) + directions) % directions;
  return offset + facing * count + step % count;
}

export function compatibleMotionClip(mode, need, clip) {
  const profile = animationProfile(mode);
  return !!profile && !!need?.identity && !!need.geometryKey && !!need.family &&
    profile.actions.includes(need.action) && clip?.action === need.action &&
    clip.actor === profile.actor && clip.view === profile.view &&
    clip.family === need.family && clip.geometryKey === need.geometryKey &&
    clip.verifiedIdentity === need.identity && clip.equipment === need.equipment &&
    clip.report?.status === 'pass' && [1, 4, 8].includes(clip.directions) &&
    Number.isInteger(clip.offset) && clip.offset >= 0 &&
    Number.isInteger(clip.count) && clip.count > 0 && Number.isInteger(clip.frameTotal) &&
    clip.offset + clip.count * clip.directions <= clip.frameTotal;
}
