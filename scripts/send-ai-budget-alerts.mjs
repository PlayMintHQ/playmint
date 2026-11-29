import process from 'node:process';
import { budgetRpc } from '../server/aiBudget.js';

export function buildAlertEmail(alert, to) {
  const usd = (amount) => (amount / 1e6).toFixed(4);
  return {
    to,
    subject: `PlayMint AI budget ${alert.severity} warning (${alert.threshold_percent}%)`,
    text: [
      `Budget scope ${alert.scope}`,
      `UTC ${alert.period_kind} starting ${alert.period_start}`,
      `Estimated spend USD ${usd(alert.estimated)}`,
      `Uncertain exposure USD ${usd(alert.uncertain)}`,
      `Limit USD ${usd(alert.limit_microusd)}`,
    ].join('\n'),
  };
}

export async function deliverBudgetAlerts({ rpc = budgetRpc, send, max = 20 }) {
  let sent = 0;
  while (sent < max) {
    const alert = await rpc('ai_budget_alert_delivery', { p_action: 'claim' });
    if (!alert) break;
    try {
      await send(alert);
    } catch {
      await rpc('ai_budget_alert_delivery', { p_action: 'unknown', p_id: alert.id });
      // Retry only after a human/provider establishes the delivery status.
      throw new Error('Budget email delivery needs reconciliation.');
    }
    const finished = await rpc('ai_budget_alert_delivery', { p_action: 'sent', p_id: alert.id });
    if (finished?.delivery_status !== 'sent') throw new Error('Budget email was accepted but needs reconciliation.');
    sent++;
  }
  return sent;
}

if (import.meta.main) {
  if (process.env.PLAYMINT_AI_ALERT_EMAIL_ENABLED !== 'true') {
    console.log('AI budget email delivery is disabled. The database queue is unchanged.');
  } else {
    const to = process.env.PLAYMINT_AI_ALERT_EMAIL_TO;
    const key = process.env.PLAYMINT_AI_ALERT_EMAIL_KEY;
    const url = new URL(process.env.PLAYMINT_AI_ALERT_EMAIL_URL || 'https://invalid.invalid');
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !key ||
        !process.env.PLAYMINT_AI_ALERT_EMAIL_URL || url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('An approved recipient, HTTPS mail relay and relay key are required.');
    }
    const sent = await deliverBudgetAlerts({
      send: async (alert) => {
        const response = await fetch(url, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': alert.id },
          body: JSON.stringify(buildAlertEmail(alert, to)),
        });
        if (!response.ok) throw new Error('Mail relay did not acknowledge delivery.');
      },
    });
    console.log(`${sent} budget email(s) accepted by the relay.`);
  }
}
