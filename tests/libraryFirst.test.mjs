import test from 'node:test';
import assert from 'node:assert/strict';
import { selectBundledLibrary, sharedExactCards } from '../src/game/assetCache/libraryFirst.js';

const select = (userPrompt, themeKey = 'forest', gameType = 'runner', qualityMode = false) =>
  selectBundledLibrary({ userPrompt, config: { themeKey, gameType }, qualityMode });

test('generic supported worlds use a compatible bundled pack', () => {
  for (const [prompt, theme, mode] of [
    ['Forest runner', 'forest', 'runner'],
    ['Action Quest in space', 'space', 'platformer'],
    ['Shooter arena in a city', 'city', 'shooter'],
    ['Jeu de course en forêt', 'forest', 'runner'],
    ['Winter platformer', 'ice', 'platformer'],
    ['Lava world', 'lava', 'runner']
  ]) assert.equal(select(prompt, theme, mode)?.themeKey, theme);
});

test('custom worlds, subjects, styles, mixed themes and quality modes are not downgraded', () => {
  for (const prompt of ['Japan forest runner', 'forest with dragons', 'pixel art forest',
    'purple forest', 'forest and lava', 'forest at night', 'forest 3D', '', 'space runner']) {
    assert.equal(select(prompt), null, prompt);
  }
  assert.equal(select('forest runner', 'forest', 'rpg'), null);
  assert.equal(select('forest runner', 'forest', 'runner', true), null);
  assert.equal(select('Japan world', null), null);
});

test('shared exact cards require prompt key, schema, mode, non-derived art and sort newest first', () => {
  const criteria = { promptKey: 'v1|runner|q0|forest runner', schemaVersion: 2, gameType: 'runner' };
  const make = (id, changes = {}) => ({ id, promptKey: criteria.promptKey, schemaVersion: 2,
    config: { gameType: 'runner' }, createdAt: 1, ...changes });
  const cards = [
    make('old'), make('new', { createdAt: 3 }), make('bad-mode', { config: { gameType: 'shooter' } }),
    make('bad-schema', { schemaVersion: 1 }), make('fork', { derivedFrom: 'old' }),
    make('nested-fork', { assetMeta: { derivedFrom: 'old' } }),
    make('procedural', { assetMeta: { procedural: true } }),
    make('quality', { promptKey: 'v1|runner|q1|forest runner' }),
    null
  ];
  assert.deepEqual(sharedExactCards(cards, criteria).map(c => c.id), ['new', 'old']);
  assert.deepEqual(sharedExactCards([], criteria), []);
  assert.deepEqual(sharedExactCards(cards, { ...criteria, promptKey: '' }), []);
});

 test('Runner library combines the forest pack and explicit spider obstacle', () => {
  assert.equal(select('Forest with Spiders')?.entity, 'spider');
  assert.equal(select('Forêt avec araignées')?.entity, 'spider');
  assert.equal(select('Forest with Spiders', 'forest', 'platformer'), null);
  assert.equal(select('Forest with Spiders', 'forest', 'runner', true), null);
  assert.equal(select('Dark forest with spiders'), null);
});
