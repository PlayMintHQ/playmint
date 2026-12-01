import { healthPreset } from '../progression.js';

const cooldownByDifficulty = { Easy: 1050, Normal: 850, Hard: 700, 'Ultra Hard': 600 };
const extraCooldown = { chaser: 0, heavy: 100, ranged: 150 };

export function questAttackCooldown(difficulty, role) {
  return cooldownByDifficulty[healthPreset(difficulty).label] + extraCooldown[role];
}
