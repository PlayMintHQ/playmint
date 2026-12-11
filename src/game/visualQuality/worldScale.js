import { ACTION_PLATFORM_TILE_W, RUNNER_OBSTACLE_BASE_PX } from '../../gameConfig.js';
import { COVER_BLOCK_PX } from '../modes/arenaHazards.js';

// All values are in the same world coordinates as collisions and level geometry.
// Camera zoom applies equally to actors, scenery and projectiles.
export function heroHeight(mode) {
  if (mode === 'shooter') return COVER_BLOCK_PX * 0.9;
  return (mode === 'runner' ? RUNNER_OBSTACLE_BASE_PX : ACTION_PLATFORM_TILE_W) * 1.1875;
}

export const actorProportions = { player: 1, enemy: 0.8, heavy: 1.05, boss: 1.5 };

export function shotLength(mode, owner) {
  return Math.round(heroHeight(mode) * actorProportions[owner] * 0.34);
}

// Widen narrow landing surfaces without moving a jump farther away. Each side
// can only claim half the spare gap, even if its neighbour also expands.
export function fitQuestLandings(layout, worldWidth) {
  const hero = heroHeight('platformer');
  const spans = layout.map(pad => {
    const half = pad.scaleX * ACTION_PLATFORM_TILE_W / 2;
    return { left: pad.x - half, right: pad.x + half };
  });
  const clearance = hero * 0.5;
  return layout.map((pad, index) => {
    const { left, right } = spans[index];
    const landing = hero * (index === layout.length - 1 ? 3 : pad.hasEnemy ? 2 : 1.4);
    const extra = Math.max(0, (landing - (right - left)) / 2);
    const before = index ? (left - spans[index - 1].right - clearance) / 2 : left;
    const after = index + 1 < spans.length ? (spans[index + 1].left - right - clearance) / 2 : worldWidth - right;
    const start = left - Math.min(extra, Math.max(0, before));
    const end = right + Math.min(extra, Math.max(0, after));
    return { ...pad, x: (start + end) / 2, scaleX: (end - start) / ACTION_PLATFORM_TILE_W };
  });
}
