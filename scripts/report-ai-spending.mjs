import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { AI_ATTEMPT_EVENT } from '../server/aiUsageLog.js';

const providers = ['gemini', 'pixellab'];
const counters = () => ({ attempts: 0, failed: 0, retried: 0, usageRecorded: 0, unknownCharges: 0, estimatedMicrousd: 0 });
const windowStats = () => ({ total: counters(), gemini: counters(), pixellab: counters() });

function addAttempt(target, row) {
  target.attempts++;
  if (row.outcome === 'failed') target.failed++;
  if (row.retry === true) target.retried++;
  if (row.units) target.usageRecorded++;
  if (Number.isSafeInteger(row.estimatedMicrousd) && row.estimatedMicrousd >= 0) {
    target.estimatedMicrousd += row.estimatedMicrousd;
  } else {
    target.unknownCharges++;
  }
}

export async function rollupSpending(lines, { date = new Date().toISOString().slice(0, 10) } = {}) {
  const month = date.slice(0, 7);
  const result = { day: windowStats(), month: windowStats(), date };
  for await (const line of lines) {
    let row;
    try {
      const entry = JSON.parse(line);
      row = typeof entry?.message === 'string' ? JSON.parse(entry.message) : entry;
    } catch { continue; }
    if (row?.event !== AI_ATTEMPT_EVENT || !providers.includes(row.provider) || typeof row.at !== 'string') continue;
    const utc = new Date(row.at);
    if (!Number.isFinite(utc.getTime())) continue;
    const eventDate = utc.toISOString().slice(0, 10);
    if (eventDate.slice(0, 7) !== month || eventDate > date) continue;
    for (const window of eventDate === date ? [result.day, result.month] : [result.month]) {
      addAttempt(window[row.provider], row);
      addAttempt(window.total, row);
    }
  }
  return result;
}

export function spendingThreshold({ estimatedMicrousd, unknownCharges }, limit, warningPercent = 80) {
  if (limit == null) return null;
  if (estimatedMicrousd >= limit) return 'LIMIT REACHED by known estimates';
  if (estimatedMicrousd / limit >= warningPercent / 100) return 'WARNING: known estimates are approaching the limit';
  if (unknownCharges) return 'INCOMPLETE: unknown charges may affect the threshold';
  return null;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: {
    date: { type: 'string' },
    'daily-limit-microusd': { type: 'string' },
    'monthly-limit-microusd': { type: 'string' },
    'warning-percent': { type: 'string', default: '80' },
  } });
  const positiveInt = (value, option) => {
    if (value == null) return null;
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) <= 0) {
      throw new Error(`${option} must be a positive, safe integer.`);
    }
    return Number(value);
  };
  if (values.date) {
    const date = new Date(values.date);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== values.date) {
      throw new Error('Use a valid UTC date in YYYY-MM-DD format.');
    }
  }
  const dayLimit = positiveInt(values['daily-limit-microusd'], '--daily-limit-microusd');
  const monthLimit = positiveInt(values['monthly-limit-microusd'], '--monthly-limit-microusd');
  const warningPercent = positiveInt(values['warning-percent'], '--warning-percent');
  if (warningPercent > 100) throw new Error('--warning-percent must be at most 100.');

  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const { day, month, date } = await rollupSpending(lines, { date: values.date });
  console.log(`PlayMint AI spending estimates through ${date} UTC (supplied logs only)`);
  console.log('Usage counts come from provider responses. Charges with no usable estimate are counted separately. The report does not contain prepaid balances.');
  console.log('Retries count the explicit retry inside the gateway. New requests from a client are separate attempts.');
  for (const [label, window, limit] of [['DAY', day, dayLimit], ['MONTH TO DATE', month, monthLimit]]) {
    console.log(`\n${label}`);
    for (const [provider, row] of Object.entries(window)) {
      console.log(`${provider.padEnd(8)} ≈ $${(row.estimatedMicrousd / 1e6).toFixed(6)} | ${row.attempts} attempts | ${row.failed} failures | ${row.retried} retries | ${row.usageRecorded} with recorded units | ${row.unknownCharges} unknown charges`);
    }
    const alert = spendingThreshold(window.total, limit, warningPercent);
    if (alert) console.log(alert);
  }
}
