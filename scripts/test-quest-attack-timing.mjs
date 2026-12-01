import assert from 'node:assert/strict';
import { questAttackTiming } from '../src/game/combat/questAttackTiming.js';
import { enemyPressure } from '../src/game/modes/enemyRoster.js';

const difficulties = [2, 5, 8, 10];
assert.deepEqual(questAttackTiming(5, 'chaser'), { windup: 500, cooldown: 1050, recovery: 360 });
assert.deepEqual(questAttackTiming(5, 'heavy'), { windup: 620, cooldown: 1150, recovery: 420 });
assert.deepEqual(questAttackTiming(5, 'ranged'), { windup: 625, cooldown: 1200, recovery: 360 });
for (const role of ['chaser', 'ranged', 'heavy']) {
  const cycles = difficulties.map(difficulty => {
    const { windup, cooldown, recovery } = questAttackTiming(difficulty, role);
    assert.ok(windup >= 420 && recovery >= 300 && recovery < cooldown);
    assert.ok(windup + cooldown > 900);
    return windup + cooldown;
  });
  assert.ok(cycles.every((current, i) => !i || current < cycles[i - 1]));
}
assert.equal(enemyPressure(5).cooldown, 2150, 'Arena retains its current pacing');
assert.equal(enemyPressure(5).windup, 780, 'Arena retains its warning timing');
console.log('PASS role-specific Quest windup, recovery, release intervals and unchanged Arena pressure');
