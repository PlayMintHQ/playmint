import assert from 'node:assert/strict';
import { observeQuestTarget, questEngagementMemory } from '../src/game/combat/questEngagement.js';

assert.equal(questEngagementMemory({}), 4500);
assert.equal(questEngagementMemory({ questEncounters: { engagementMemoryMs: 6500 } }), 6500);
assert.equal(questEngagementMemory({ questEncounters: { engagementMemoryMs: 1 } }), 4500);
assert.equal(questEngagementMemory({ questEncounters: { engagementMemoryMs: '6500' } }), 4500);

const state = { active: false, expiresAt: 0, alertUntil: 0 };
assert.equal(observeQuestTarget(state, 20, true, 4500), true);
assert.equal(state.alertUntil, 170);
assert.equal(observeQuestTarget(state, 900, true, 4500), false);
assert.equal(observeQuestTarget(state, 3750, false, 4500), false);
assert.equal(state.active, true);
assert.equal(observeQuestTarget(state, 5010, true, 4500), false);
assert.equal(state.alertUntil, 170);
observeQuestTarget(state, 9510, false, 4500);
assert.equal(state.active, false);
assert.equal(observeQuestTarget(state, 9600, true, 4500), true);
assert.equal(state.alertUntil, 9750);
console.log('PASS once-per-engagement awareness, visibility refresh, configurable grace and genuine loss/reacquisition');
