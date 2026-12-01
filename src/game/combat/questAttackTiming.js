import { healthPreset } from '../progression.js';

// Cooldown runs from the moment the attack lands or the projectile leaves.
// Recovery is a short movement lock within that window. Ranged and heavy
// attacks get extra warning time so their roles stay readable.
const cadence = {
  Easy: { windup: 675, cooldown: 1525, recovery: 410 },
  Normal: { windup: 500, cooldown: 1050, recovery: 360 },
  Hard: { windup: 445, cooldown: 900, recovery: 330 },
  'Ultra Hard': { windup: 420, cooldown: 800, recovery: 300 },
};

export function questAttackTiming(difficulty, role) {
  const { windup, cooldown, recovery } = cadence[healthPreset(difficulty).label];
  if (role === 'heavy') return { windup: windup + 120, cooldown: cooldown + 100, recovery: recovery + 60 };
  if (role === 'ranged') return { windup: windup + 125, cooldown: cooldown + 150, recovery };
  return { windup, cooldown, recovery };
}
