import assert from 'node:assert/strict';
import { VISUAL_PROFILES, visualCacheTier, entryCacheTier, sameVisualCacheTier, advancedModelForSlot } from '../src/game/visualProfiles.js';
assert.deepEqual(VISUAL_PROFILES.filter(p=>p.available).map(p=>p.id),['standard','advanced']);
assert.equal(visualCacheTier('standard','q2'),'q0');
assert.equal(visualCacheTier('advanced'),'adv2');
assert.equal(entryCacheTier({promptKey:'v1|platformer|adv1|forest'}),'adv1');
assert.equal(sameVisualCacheTier({promptKey:'v1|runner|q0|forest'},'adv1'),false);
assert.equal(sameVisualCacheTier({promptKey:'v1|runner|adv1|forest'},'q0'),false);
assert.equal(sameVisualCacheTier({promptKey:'v1|runner|q0|forest'},'q0'),true);
assert.equal(sameVisualCacheTier({},'adv1'),false);
assert.equal(sameVisualCacheTier({},'q0'),true);
assert.equal(advancedModelForSlot('standard','enemy','lite','lite','flash'),'lite');
assert.equal(advancedModelForSlot('advanced','enemy','lite','lite','flash'),'flash');
assert.equal(advancedModelForSlot('advanced','background_far','lite','lite','flash'),'flash');
assert.equal(advancedModelForSlot('advanced','player','lite','lite','flash'),'lite');
console.log('Visual profile unit checks passed');

import { hasAdvancedArt } from '../src/game/visualProfiles.js';
assert.equal(hasAdvancedArt({background_far:{model:'gemini-3.1-flash-image'},enemy:{model:'gemini-3.1-flash-image'}}),true);
assert.equal(hasAdvancedArt({background_far:{model:'gemini-3.1-flash-image'},enemy:{model:'gemini-3.1-flash-lite-image'}}),false);

import { advancedArtPrompt } from '../src/game/visualProfiles.js';
assert.equal(advancedArtPrompt('standard','enemy','base'),'base');
assert.notEqual(advancedArtPrompt('advanced','background_mid','base'),'base');
assert.equal(sameVisualCacheTier({promptKey:'v1|platformer|adv1|forest'},'adv2'),false);
