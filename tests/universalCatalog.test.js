import assert from 'node:assert/strict';
import test from 'node:test';
import { selectCatalogAsset, planCatalogReuse } from '../src/game/assetPipeline/universalCatalog.js';

const asset = { id: 'fixture', source: 'synthetic-only', url: '/assets/fixture.png',
  license: { id: 'TEST', commercialUse: true, redistribution: true, reviewed: true },
  quality: { approved: true }, width: 128, height: 128, role: 'player',
  subject: 'knight', style: 'pixel', perspective: 'side', themes: ['forest'],
  animations: ['run'], transparent: true };
const request = { slot: 'player', role: 'player', subject: 'knight', style: 'pixel',
  perspective: 'side', theme: 'forest', mode: 'runner', animations: ['run'], transparent: true };

test('same qualified asset serves multiple modes', () => {
  assert.equal(selectCatalogAsset([asset], request)?.id, asset.id);
  assert.equal(selectCatalogAsset([asset], { ...request, mode: 'platformer' })?.id, asset.id);
});
test('reject incompatible art', () => {
  for (const change of [{ perspective: 'top-down' }, { subject: 'robot' }, { style: '3d' },
    { theme: 'space' }, { animations: ['attack'] }, { minWidth: 256 }, { tileable: true }]) {
    assert.equal(selectCatalogAsset([asset], { ...request, ...change }), null);
  }
});
test('reject unqualified rights, quality and restricted modes', () => {
  for (const change of [{ license: null }, { quality: { approved: false } },
    { license: { ...asset.license, reviewed: false } }, { modes: ['shooter'] }]) {
    assert.equal(selectCatalogAsset([{ ...asset, ...change }], request), null);
  }
});
test('partial reuse leaves unresolved slots for existing fallback', () => {
  const result = planCatalogReuse([asset], [request, { ...request, slot: 'enemy', subject: 'dragon' }]);
  assert.equal(result.reuseRate, 0.5);
  assert.equal(result.resolved.length, 1);
  assert.equal(result.unresolved[0].slot, 'enemy');
  assert.equal(planCatalogReuse([], [request]).reuseRate, 0);
});
test('reject duplicate slots', () => {
  assert.throws(() => planCatalogReuse([asset], [request, request]), TypeError);
});
