import { parseArgs } from 'node:util';
import { dispatchVisualTrial, planVisualTrial, previewFullSceneQuote, verifyVisualTrialKey, verifyVisualTrialReadiness, visualTrialPreflight } from '../server/visualTrial.js';

const { values } = parseArgs({ options: {
  'verify-ledger': { type: 'boolean' },
  'verify-key': { type: 'boolean' },
  'verify-preflight': { type: 'boolean' },
  'dispatch-approved': { type: 'string' },
  'output-root': { type: 'string' },
} });

try {
  const { reference: _reference, ...plan } = await planVisualTrial();
  if (values['dispatch-approved']) {
    console.log(JSON.stringify(await dispatchVisualTrial({
      approvedPlanId: values['dispatch-approved'], reportRoot: values['output-root'],
    })));
  } else if (values['verify-preflight']) {
    await verifyVisualTrialReadiness(plan, values['output-root']);
    console.log('Isolated ledger caps, headroom, output directory and funded-account association verified. No paid request made.');
  } else if (values['verify-key']) {
    await verifyVisualTrialKey(plan);
    console.log('Trial key reached the approved model metadata. Billing verification is separate. No image request made.');
  } else if (values['verify-ledger']) {
    await visualTrialPreflight(plan);
    console.log('Isolated PlayMint budget caps and current headroom verified. Gemini prepaid balance is separate.');
  } else {
    console.log(JSON.stringify({ plan, separatelyApprovedFullScene: previewFullSceneQuote() }, null, 2));
  }
} catch (error) {
  // SDK/network errors may include payload details. Keep CLI reporting bounded
  // and use the existing private budget records to reconcile any attempt.
  console.error('Visual trial stopped. Check the approval, isolated ledger, and private output status.');
  if (['TrialPreflightError', 'BillingPreflightError'].includes(error?.name)) console.error(error.message);
  if (error?.code === 'EEXIST') console.error('This plan already has a run directory. Automatic retry is disabled.');
  process.exitCode = 1;
}
