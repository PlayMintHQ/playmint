// Daily, read-only companion to report-ai-budget.mjs (caps, exposure and outbox).
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { budgetRpc } from '../server/aiBudget.js';
import { unsafeServiceSetting } from '../server/environmentIsolation.js';

const ratio = (value, total) => total > 0 ? value / total : null;
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const amount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const knownTotal = (rows, field) => rows.every(row => amount(row[field])) ? sum(rows, field) : null;

function totals(creations, attempts, fx) {
  const games = creations.filter(row => row.state === 'completed');
  const measured = games.filter(row => amount(row.reused) && amount(row.generated));
  const reused = sum(measured, 'reused');
  const generated = sum(measured, 'generated');
  const priced = attempts.map(row => ({ ...row, estimatedEur: amount(row.estimatedUsd) && fx[row.day] > 0
    ? row.estimatedUsd * fx[row.day] : null }));
  const estimatedEur = knownTotal(priced, 'estimatedEur');
  const billedEur = knownTotal(priced, 'billedEur');
  const allAttributed = attempts.every(row => row.mode);
  return {
    completed: games.length, failedCreations: creations.filter(row => row.state === 'failed').length,
    expired: creations.filter(row => row.state === 'expired').length, attempts: attempts.length,
    failedRequests: attempts.filter(row => row.outcome === 'failed').length, retries: attempts.filter(row => row.retry).length,
    missingEstimates: attempts.filter(row => row.estimatedUsd == null).length,
    unmatchedInvoiceLines: attempts.filter(row => row.billedEur == null).length,
    estimatedUsd: knownTotal(priced, 'estimatedUsd'), estimatedEur, billedEur,
    estimatedPerGameEur: estimatedEur === null || !allAttributed ? null : ratio(estimatedEur, games.length),
    billedPerGameEur: billedEur === null || !allAttributed ? null : ratio(billedEur, games.length),
    measuredGames: measured.length, reusedSlots: reused, generatedSlots: generated, slotReuseRate: ratio(reused, reused + generated),
    fullRate: ratio(measured.filter(row => row.generated > 0 && !row.reused).length, measured.length),
    partialRate: ratio(measured.filter(row => row.generated > 0 && row.reused > 0).length, measured.length),
  };
}

export function creationReport(data, inputs = {}) {
  const { day, attempts, creations, thresholds: policy } = data;
  if (!policy) throw new Error('An administrator must configure the reporting policy for this namespace.');
  if (Object.keys(inputs).length && (inputs.day !== day || inputs.namespace !== data.namespace)) {
    throw new Error('Finance and activity inputs must match the report date and namespace.');
  }
  const fx = inputs.eurPerUsd || {};
  const month = day.slice(0, 7);
  const window = (start, end) => {
    const within = row => row.day >= start && row.day <= end;
    return { games: creations.filter(within), spend: attempts.filter(within) };
  };
  const daily = window(day, day);
  const monthly = window(month + '-01', day);
  const today = totals(daily.games, daily.spend, fx);
  const mtd = totals(monthly.games, monthly.spend, fx);
  const average = value => value.billedPerGameEur ?? value.estimatedPerGameEur;
  const alerts = [];
  if (policy.retry_alert_count && today.retries >= policy.retry_alert_count) alerts.push('abnormal-retries');
  if (policy.failure_alert_count && today.failedRequests >= policy.failure_alert_count) alerts.push('abnormal-failures');
  if (average(today) !== null) {
    if (average(today) <= policy.opportunity_eur) alerts.push('quota-increase-review');
    if (average(today) >= policy.critical_eur) alerts.push('critical-cost');
    let persistent = true;
    const date = new Date(day + 'T00:00:00Z');
    for (let i = 0; i < policy.persistent_days; i++) {
      const current = date.toISOString().slice(0, 10);
      const slice = window(current, current);
      if (!(average(totals(slice.games, slice.spend, fx)) > policy.optimization_eur)) persistent = false;
      date.setUTCDate(date.getUTCDate() - 1);
    }
    if (persistent) alerts.push('persistent-cost');
  }
  const group = key => {
    const buckets = new Map();
    for (const [kind, rows] of [['games', monthly.games], ['spend', monthly.spend]]) {
      for (const row of rows) {
        const name = row[key] ?? 'unattributed';
        if (!buckets.has(name)) buckets.set(name, { games: [], spend: [] });
        buckets.get(name)[kind].push(row);
      }
    }
    return Object.fromEntries([...buckets].map(([name, bucket]) => [name, totals(bucket.games, bucket.spend, fx)]));
  };
  const plans = group('plan');
  const used = new Map();
  for (const row of creations) {
    if (row.state === 'completed' && row.month === month + '-01') used.set(row.subject, (used.get(row.subject) || 0) + 1);
  }
  for (const [name, limit] of Object.entries(data.limits || {})) {
    const plan = plans[name] ??= totals([], [], fx);
    // Verified month-to-date active account cohort, including play-only accounts.
    const active = inputs.activeSubjects?.[name];
    const subjects = Array.isArray(active) ? [...new Set(active)] : null;
    plan.quotaFraction = subjects ? ratio(subjects.filter(subject => (used.get(subject) || 0) >= limit).length, subjects.length) : null;
    plan.quotaFeedbackCount = inputs.quotaFeedbackCounts?.[name] ?? null;
    const finance = inputs.finance?.[name];
    plan.contributionMargin = null;
    if (finance?.netRevenueExVatEur > 0 && amount(finance.otherVariableCostEur) &&
        plan.billedEur !== null && !plans.unattributed?.attempts) {
      plan.contributionMargin = (finance.netRevenueExVatEur - finance.otherVariableCostEur - plan.billedEur) / finance.netRevenueExVatEur;
    }
    if (plan.quotaFraction !== null && plan.quotaFraction >= policy.quota_fraction) alerts.push('quota-review/' + name);
    if (plan.contributionMargin !== null && plan.contributionMargin < policy.margin_floor) alerts.push('profitability/' + name);
  }
  return { day, namespace: data.namespace, averageCostBasis: today.billedPerGameEur !== null ? 'invoice'
    : today.estimatedPerGameEur !== null ? 'estimate' : 'unavailable', today, monthToDate: mtd,
    byMode: group('mode'), byPlan: plans, bySubject: group('subject'), alerts };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { day: { type: 'string' }, inputs: { type: 'string' } } });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.day || '')) throw new Error('Pass --day YYYY-MM-DD (closed UTC day).');
  if (unsafeServiceSetting()) throw new Error('Isolated reporting requires local services.');
  const inputs = values.inputs ? JSON.parse(await readFile(values.inputs, 'utf8')) : {};
  console.log(JSON.stringify(creationReport(await budgetRpc('creation_report', { p_day: values.day }), inputs), null, 2));
}
