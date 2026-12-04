// Offline replay of generation rows 1–8 in docs/benchmark-report-2026-10-26.md.
// Excludes the model-price experiment and playing a shared game.
import assert from 'node:assert/strict';
import { creationReport } from './report-creations.mjs';

const fx = Number(process.argv[2]);
if (!Number.isFinite(fx) || fx <= 0) throw new Error('Supply an explicit EUR-per-USD scenario rate.');
const rows = [
  ['runner',.3950,0,9], ['runner',.0003,9,0], ['runner',.045,8,1], ['runner',.0004,9,0],
  ['action-quest',.352,0,10], ['shooter-arena',.275,0,6], ['runner',.380,0,9], ['action-quest',.441,0,9],
];
const day = '2026-10-26';
const data = { day, namespace:'historical-replay', thresholds:{}, limits:{},
  creations:rows.map(([mode,,reused,generated]) => ({ mode, day, reused, generated, state:'completed' })),
  attempts:rows.map(([mode,estimatedUsd]) => ({ mode, day, estimatedUsd, billedEur:null })) };
const replay = creationReport(data,{ day,namespace:data.namespace,eurPerUsd:{ [day]:fx } });
assert.equal(replay.today.completed,8);
assert.equal(replay.today.reusedSlots,26);
const fresh = rows.filter(row => row[2] === 0);
const freshMean = fresh.reduce((sum,row) => sum + row[1],0) / fresh.length;
const matchedMean = (.0003 + .0004) / 2;
const partial = .045;
// Sensitivity: 10% partial redrawing, the rest full fresh or whole-set matching.
const cost = freshShare => fx * (freshShare * freshMean + .1 * partial + (.9 - freshShare) * matchedMean);
console.log(JSON.stringify({ kind:'historical estimate replay', eurPerUsd:fx,
  sampleGames:replay.today.completed, estimatedUsdPerGame:replay.today.estimatedUsd / rows.length,
  estimatedEurPerGame:replay.today.estimatedPerGameEur, reused:replay.today.reusedSlots, generated:replay.today.generatedSlots,
  slotReuseRate:replay.today.slotReuseRate, scenarios:[.01,.03,.05].map(freshShare =>
    ({ freshShare, partialShare:.1, estimatedEurPerGame:cost(freshShare) })) },null,2));
