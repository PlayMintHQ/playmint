import assert from 'node:assert/strict';
import { questAttackCooldown } from '../src/game/combat/questAttackTiming.js';
import { enemyPressure } from '../src/game/modes/enemyRoster.js';

const difficulties = [2, 5, 8, 10];
assert.equal(questAttackCooldown(5, 'chaser'), 850);
assert.equal(questAttackCooldown(5, 'heavy'), 950);
assert.equal(questAttackCooldown(5, 'ranged'), 1000);
for (const role of ['chaser', 'ranged', 'heavy']) {
  const cycles = difficulties.map(difficulty => questAttackCooldown(difficulty, role));
  assert.ok(cycles.every(cooldown => cooldown >= 600 && cooldown <= 1200));
  assert.ok(cycles.every((current, i) => !i || current < cycles[i - 1]));
}
assert.equal(enemyPressure(5).cooldown, 2150, 'Arena retains its current pacing');
assert.equal(enemyPressure(5).windup, 780, 'Arena retains its warning timing');
console.log('PASS short role-specific Quest cooldowns and unchanged Arena pressure');
