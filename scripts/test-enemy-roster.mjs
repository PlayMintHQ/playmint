import assert from 'node:assert/strict';
import { stripForShare } from '../src/game/shareLink.js';
import { enemyPressure, enemyRoles, planEncounter, resolveEncounterRoster } from '../src/game/modes/enemyRoster.js';

const quest = { gameType: 'platformer', themeKey: 'forest', encounterRoster: { version: 1, artworkId: 'medieval-quest' } };
const arena = { gameType: 'shooter', themeKey: 'city', encounterRoster: { version: 1, artworkId: 'cyberpunk-arena' } };
assert.equal(resolveEncounterRoster({ gameType: 'platformer' }), null);
assert.equal(resolveEncounterRoster({ ...quest, gameType: 'runner' }), null);
assert.equal(resolveEncounterRoster({ ...quest, gameType: 'shooter' }), null);
assert.equal(resolveEncounterRoster({ ...arena, themeKey: 'ice' }), null);
assert.equal(resolveEncounterRoster({ ...arena, dynamicAssetUrls: { enemy: 'saved-enemy.png' } }), null);
assert.equal(resolveEncounterRoster({ ...quest, encounterRoster: { ...quest.encounterRoster, version: 2 } }), null);

for (const config of [quest, arena]) {
  const roster = resolveEncounterRoster(config);
  assert.deepEqual(planEncounter(0, 1, roster), []);
  assert.deepEqual(planEncounter(Infinity, 1, roster), []);
  assert.equal(planEncounter(100, 1, roster).length, 20);
  assert.deepEqual(resolveEncounterRoster(stripForShare(config, { forRow: true })), roster);
  assert.deepEqual(planEncounter(1, 1, roster), ['chaser']);
  assert.deepEqual(planEncounter(2, 1, roster), ['chaser', 'ranged']);
  assert.deepEqual(planEncounter(2, 2, roster), ['chaser', 'heavy']);
  for (const count of [3, 8, 16]) {
    for (const stage of [1, 2, 3]) {
      const plan = planEncounter(count, stage, roster);
      assert.equal(plan.length, count);
      assert.equal(new Set(plan).size, 3);
      assert.equal(plan.filter((role) => role === 'heavy').length, 1);
    }
  }
}

const archer = resolveEncounterRoster({ ...quest, encounterRoster: { ...quest.encounterRoster,
  requestedIdentities: ['archer'] } });
assert.deepEqual(planEncounter(1, 1, archer), ['ranged']);
assert.equal(archer.actors.ranged.verifiedIdentity, 'archer');
assert.equal(resolveEncounterRoster({ ...quest, encounterRoster: { ...quest.encounterRoster,
  requestedIdentities: ['skeleton'], requestedIdentityOrigin: 'explicit' } }), null);

const tiers = [2, 5, 8, 10].map(enemyPressure);
for (let i = 1; i < tiers.length; i++) {
  assert.ok(tiers[i].speed > tiers[i - 1].speed);
  assert.ok(tiers[i].projectileSpeed > tiers[i - 1].projectileSpeed);
  assert.ok(tiers[i].cooldown < tiers[i - 1].cooldown);
  assert.ok(tiers[i].windup < tiers[i - 1].windup);
  assert.ok(tiers[i].simultaneous >= tiers[i - 1].simultaneous);
}
assert.ok(tiers.every((tier) => tier.windup >= 600 && tier.simultaneous <= 2));
assert.deepEqual(enemyPressure(), enemyPressure(5));
assert.ok(enemyRoles.heavy.health > enemyRoles.chaser.health && enemyRoles.heavy.speed < enemyRoles.chaser.speed);
console.log('PASS enemy roster compatibility, exact counts, role variety, requested identities and difficulty bounds');
