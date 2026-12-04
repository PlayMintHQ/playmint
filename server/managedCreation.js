// Server-worker entry point. The worker owns artifact storage and QA. Browser
// telemetry, saving an existing game, and a provider response cannot finalize it.
import process from 'node:process';
import { budgetNamespace, budgetRpc, runBudgetedAttempt } from './aiBudget.js';
import { resolveAiIdentity } from './aiIdentity.js';
import { creationActor } from './gameAdmission.js';
import { requirePlayableMode } from '../src/game/modes/catalog.js';
import { paidAiIsPaused } from './paidAiPolicy.js';
import { unsafeServiceSetting } from './environmentIsolation.js';

export async function runManagedCreation({ req, mode, create, mockProvider }) {
  const selected = requirePlayableMode(mode);
  const namespace = budgetNamespace();
  if (unsafeServiceSetting() || !namespace || namespace !== process.env.PLAYMINT_GAME_ADMISSION_NAMESPACE) {
    throw new Error('Managed creation requires a shared, isolated admission and budget configuration.');
  }
  const owner = creationActor(req, await resolveAiIdentity(req));
  const decision = await budgetRpc('creation_reserve', { ...owner, p_mode: selected.id }, namespace);
  if (decision.status !== 'reserved') return decision;

  let receipt;
  try {
    receipt = await create({
      mode: selected,
      attempt: options => {
        if (paidAiIsPaused() && !mockProvider) throw new Error('Paid generation is paused.');
        const invoke = mockProvider ? () => mockProvider(options.provider, options.operation) : options.invoke;
        return runBudgetedAttempt({ ...options, invoke, creation: owner });
      },
    });
    if (!receipt?.artifactId || !Number.isInteger(receipt.reusedSlots) || receipt.reusedSlots < 0 ||
        !Number.isInteger(receipt.generatedSlots) || receipt.generatedSlots < 0) {
      throw new Error('The creator must supply an accepted artifact and its slot counts.');
    }
  } catch (error) {
    await budgetRpc('creation_finish', {
      ...owner, p_artifact_id: null, p_reused: null, p_generated: null,
    }, namespace);
    throw error;
  }
  // An ambiguous final acknowledgement is recovered by replaying the run ID.
  // Never reverse a completion or deliver an unacknowledged artifact.
  const status = await budgetRpc('creation_finish', {
    ...owner, p_artifact_id: receipt.artifactId, p_reused: receipt.reusedSlots, p_generated: receipt.generatedSlots,
  }, namespace);
  return status === 'completed' ? { status, artifactId: receipt.artifactId } : { status };
}
