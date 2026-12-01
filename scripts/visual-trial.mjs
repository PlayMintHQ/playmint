import { parseArgs } from 'node:util';
import { dispatchVisualTrial, planVisualTrial, previewFullSceneQuote, visualTrialPreflight } from '../server/visualTrial.js';

const { values } = parseArgs({ options: {
  'verify-ledger': { type: 'boolean' },
  'dispatch-approved': { type: 'string' },
  'output-root': { type: 'string' },
} });

try {
  const { reference: _reference, ...plan } = await planVisualTrial();
  if (values['dispatch-approved']) {
    console.log(JSON.stringify(await dispatchVisualTrial({
      approvedPlanId: values['dispatch-approved'], reportRoot: values['output-root'],
    })));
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
  if (error?.code === 'EEXIST') console.error('This plan already has a run directory. Automatic retry is disabled.');
  process.exitCode = 1;
}
