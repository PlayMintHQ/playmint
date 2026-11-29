import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { budgetRpc } from '../server/aiBudget.js';

const CACHE_TIERS = new Set(['exact', 'reuse', 'reuse-partial', 'quickstart']);
const ART_TIERS = new Set(['fresh', ...CACHE_TIERS]);
const USD = (value) => value == null ? null : Number((value / 1e6).toFixed(6));

// These browser records describe games that reached Phaser, independent of
// whether a provider accepted a request. Keep them out of ledger accounting.
export function summarizePlayableSample(records, start, through) {
  const sample = records.filter((r) => {
    const day = typeof r.ts === 'string' ? r.ts.slice(0, 10) : '';
    return r.kind === 'generate' && r.reachedPlayable === true && day >= start && day <= through;
  });
  const artRuns = sample.filter((r) => ART_TIERS.has(r.tier));
  const freshRuns = artRuns.filter((r) => r.tier === 'fresh' || r.tier === 'reuse-partial');
  const estimated = freshRuns.filter((r) => Number.isFinite(r.estUsd) && r.estUsd >= 0);
  return {
    playableCreationRuns: sample.length,
    playableRunsWithAiOrCachedArtwork: artRuns.length,
    freshOrPartiallyGeneratedPlayableRuns: freshRuns.length,
    estimatedCostPerFreshOrPartialGameUsd: estimated.length
      ? Number((estimated.reduce((sum, r) => sum + r.estUsd, 0) / estimated.length).toFixed(6)) : null,
    gamesWithCostEstimates: estimated.length,
    cacheReuseRate: artRuns.length ? artRuns.filter((r) => CACHE_TIERS.has(r.tier)).length / artRuns.length : null,
  };
}

export function formatBudgetReport(report, records = null) {
  if (!report?.policy || !Array.isArray(report.periods)) throw new Error('Budget policy or report is unavailable.');
  const day = report.periods.find((period) => period.scope === 'all' && period.kind === 'day')?.start_day;
  return {
    notes: [
      'Amounts are PlayMint estimates in USD. Remaining budget includes reservations and uncertain exposure.',
      'Provider usage counters come from responses. Google AI Studio is authoritative for Gemini prepaid credit.',
      'Provider success counts are provider responses. Playable creation counts and cache reuse come from the supplied browser sample when present.',
    ],
    policy: report.policy,
    periods: report.periods.map(({ limit_microusd, estimated_microusd, uncertain_microusd, in_flight_microusd,
      remaining_microusd, estimated_retry_microusd, ...metrics }) => {
      const booked = estimated_microusd + uncertain_microusd;
      const usedPercent = limit_microusd == null ? null : 100 * booked / limit_microusd;
      const warning = usedPercent == null ? null : usedPercent >= 100 ? 'blocked'
        : usedPercent >= report.policy.priority_percent ? 'priority'
        : usedPercent >= report.policy.early_percent ? 'early' : null;
      return {
        ...metrics, limitUsd: USD(limit_microusd), estimatedSpendUsd: USD(estimated_microusd),
        uncertainExposureUsd: USD(uncertain_microusd), inFlightExposureUsd: USD(in_flight_microusd),
        remainingEstimatedBudgetUsd: USD(remaining_microusd), estimatedGatewayRetryCostUsd: USD(estimated_retry_microusd),
        bookedPercent: usedPercent, warning, headroomExhausted: remaining_microusd === 0,
        ...(records && metrics.scope === 'all' && day ? { browserPlayReport: summarizePlayableSample(records, metrics.start_day, day) } : {}),
      };
    }),
    alerts: report.alerts,
  };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { 'browser-metrics': { type: 'string' } } });
  const file = values['browser-metrics'];
  const records = file ? JSON.parse(await readFile(file, 'utf8')) : null;
  if (records !== null && !Array.isArray(records)) throw new Error('Expected a PlayMint browser timing export.');
  console.log(JSON.stringify(formatBudgetReport(await budgetRpc('ai_budget_report'), records), null, 2));
}
