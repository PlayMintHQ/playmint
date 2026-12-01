import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyNewGameSettings } from '../src/game/gameplaySettings.js';
import { bossAssetRequest, prepareBossAsset } from '../src/game/assetPipeline/bossAsset.js';
import { bossTuning, planBoss, resolveBoss } from '../src/game/bosses/profile.js';
import { createRunProgress } from '../src/game/progression.js';
import { geminiBudgetProfile } from '../server/geminiBudgetPricing.js';

const quest = {
  gameType: 'platformer', progression: { levels: 3 }, themeKey: 'forest',
  sourcePrompt: 'A knight crosses medieval ruins to defeat a giant fire-breathing dragon.',
};
const robot = {
  gameType: 'shooter', progression: { levels: 3 }, themeKey: 'city',
  sourcePrompt: 'A futuristic soldier fighting a giant combat robot.',
};
const dragon = planBoss(quest);
const automaton = planBoss(robot);
const magus = planBoss({ ...quest, sourcePrompt: 'Explore a medieval forest and defeat an evil sorcerer.' });
const warden = planBoss({ ...quest, sourcePrompt: 'Discover a medieval castle.', difficulty: 8,
  assetMeta: { tags: ['medieval'], slots: { player: { entity: 'knight' } } } });

assert.equal(dragon.requested.origin, 'explicit');
assert.equal(dragon.verified.id, 'dragon');
const withOrdinaryEnemies = planBoss({ ...quest,
  sourcePrompt: 'Defeat an armored champion in the medieval ruins. Final boss: a fire-breathing dragon.',
});
assert.equal(withOrdinaryEnemies.verified.id, 'dragon');
const frost = planBoss({ ...quest, sourcePrompt: 'Medieval kingdom, final boss: an ice dragon.' });
assert.equal(frost.requested.id, 'dragon');
assert.equal(frost.verified, null);
assert.match(bossAssetRequest(frost).prompt, /ice dragon/);
assert.notEqual(bossAssetRequest(frost).key, bossAssetRequest(dragon).key);
assert.equal(automaton.verified.id, 'robot');
assert.equal(magus.verified.id, 'sorcerer');
assert.equal(warden.requested.origin, 'inferred');
assert.equal(warden.verified.id, 'champion');
assert.equal(planBoss({ ...quest, sourcePrompt: 'Medieval castle with dragons among the regular enemies.' }).verified.id, 'sorcerer');
assert.equal(planBoss({ ...quest, gameType: 'shooter' }).verified, null);
assert.equal(planBoss({ ...quest, assetMeta: { view: 'topdown' } }).verified, null);
assert.equal(planBoss({ ...quest, assetMeta: { tags: ['watercolor'] } }).verified, null);
assert.equal(planBoss({ ...quest, sourcePrompt: 'A medieval knight must defeat a giant hydra.' }).requested.label, 'giant hydra');
assert.equal(planBoss({ ...quest, sourcePrompt: 'A medieval knight must defeat a giant hydra.' }).verified, null);
assert.equal(planBoss({ ...quest, gameType: 'runner' }), null);
assert.equal(planBoss({ ...quest, bossEnabled: false }), null);
assert.equal(planBoss({ ...quest, progression: { levels: 3, bossEnabled: false } }), null);
assert.equal(resolveBoss(quest), null);
assert.equal(createRunProgress(quest).bossEnabled, true);
const disabled = applyNewGameSettings(quest, { bossEnabled: false });
assert.equal(createRunProgress(disabled).bossEnabled, false);
assert.equal(disabled.contextualBoss, undefined);
assert.equal(applyNewGameSettings({ ...quest, actionEnemyCount: 0 }, { actionEnemyCount: 0 }).actionEnemyCount, 0);
for (const profile of [dragon, automaton, magus, warden]) {
  const img = await readFile(new URL('../public' + profile.asset.url, import.meta.url));
  assert.equal(img.readUInt32BE(16), profile.asset.width);
  assert.equal(img.readUInt32BE(20), profile.asset.height);
  assert.equal(img[25], 6, 'fixture must have a PNG alpha channel');
  const config = profile.gameType === 'shooter' ? robot : quest;
  const replay = resolveBoss({ ...config, sourcePrompt: '', contextualBoss: {
    ...profile,
    asset: { ...profile.asset, url: 'https://unknown.example/texture' },
  } });
  assert.equal(replay.asset.url, profile.asset.url);
  assert.equal(resolveBoss({ ...config, contextualBoss: { ...profile, verified: null } }).asset, null);
  const levels = [2, 5, 8, 10].map((difficulty) => bossTuning(profile, difficulty));
  assert.deepEqual(levels.map(({ projectileSpeed }) => projectileSpeed), [205, 235, 260, 285]);
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i].health > levels[i - 1].health);
    assert.ok(levels[i].windup < levels[i - 1].windup && levels[i].windup >= 700);
    assert.ok(levels[i].cooldown < levels[i - 1].cooldown && levels[i].cooldown >= 1680);
    assert.ok(levels[i].spread <= 3);
  }
}

const cache = new Map();
const request = bossAssetRequest(dragon);
assert.equal(request.model, 'gemini-3.1-flash-image');
assert.equal(request.imageSize, '1K');
assert.equal(geminiBudgetProfile(request.model).ceiling, 558695);
assert.match(request.prompt, /side profile/i);
assert.match(bossAssetRequest(automaton).prompt, /overhead/i);
const healthByDifficulty = [
  [dragon, [7, 11, 14, 18]], [magus, [7, 11, 14, 18]],
  [warden, [10, 13, 17, 20]], [automaton, [17, 24, 29, 34]],
];
for (const [profile, expected] of healthByDifficulty) {
  assert.deepEqual([2, 5, 8, 10].map((difficulty) => bossTuning(profile, difficulty).health), expected);
}

const differentRequests = [automaton, magus, {
  ...dragon, animation: { ...dragon.animation, version: 2 },
}, { ...dragon, artDirection: { ...dragon.artDirection, theme: 'volcanic' } }];
for (const variant of differentRequests) assert.notEqual(bossAssetRequest(variant).key, request.key);
assert.equal((await prepareBossAsset(dragon)).status, 'disabled');
let calls = 0;
const deps = {
  cache,
  simulatedImage: async () => { calls++; return 'mock'; },
  inspect: async () => ({ src: 'mock transparent pixels' }),
};
assert.equal((await prepareBossAsset(dragon, deps)).status, 'unverified');
assert.equal(cache.size, 0);
assert.equal((await prepareBossAsset(dragon, { ...deps, inspect: async () => null })).status, 'invalid-image');
assert.equal((await prepareBossAsset(dragon, { ...deps, simulatedImage: async () => { throw Error('mock quota'); } })).status, 'unavailable');
const reviewed = await prepareBossAsset(dragon, {
  ...deps, reviewIdentity: () => ({ identity: dragon.requested.label, perspective: 'side' }),
});
assert.equal(reviewed.status, 'reviewed');
assert.equal(await prepareBossAsset(dragon, deps), reviewed);
assert.equal(calls, 3, 'a reviewed exact reuse must make zero provider calls');
console.log('PASS contextual planning, compatible artwork, legacy and disabled encounters, four difficulties, cache and provider failures');
