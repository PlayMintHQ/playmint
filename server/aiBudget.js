import process from 'node:process';
import { createHash, randomUUID } from 'node:crypto';
import { budgetDatabaseUrl } from './budgetDatabaseUrl.js';
import { classifyGenerationError, generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';

export const BUDGET_PRICING_VERSION = 'gemini-standard-2026-11';
const NAMESPACE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const POLICY_REJECTIONS = new Set(['paused', 'provider-paused', 'budget-limit', 'budget-unavailable', 'budget-unpriced']);

export const budgetNamespace = () => process.env.PLAYMINT_AI_BUDGET_NAMESPACE?.trim() || '';
export const budgetEnabled = () => process.env.PLAYMINT_AI_BUDGET_NAMESPACE !== undefined;
export const isVisualTrialLedger = (url, namespace) =>
  process.env.PLAYMINT_VISUAL_TRIAL_LOCAL_LEDGER === '1' &&
  process.env.VERCEL_ENV !== 'production' && process.env.NODE_ENV !== 'production' &&
  url === 'http://127.0.0.1:4262' && /^visual-trial-[a-z0-9][a-z0-9_-]{0,42}$/.test(namespace);

export class AiBudgetError extends Error {
  constructor(kind) {
    const publicKind = POLICY_REJECTIONS.has(kind) ? kind : 'budget-unavailable';
    super(generationFailureMessage(publicKind));
    this.kind = publicKind;
    this.status = 503;
  }
}

export async function budgetRpc(name, args = {}, namespace = budgetNamespace()) {
  const url = budgetDatabaseUrl(process.env);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key || !NAMESPACE.test(namespace)) throw new AiBudgetError('budget-unavailable');
  const rpcPath = isVisualTrialLedger(url, namespace) ? '/rpc' : '/rest/v1/rpc';
  try {
    const response = await fetch(`${url}${rpcPath}/${name}`, {
      method: 'POST',
      redirect: 'error',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_namespace: namespace, ...args }),
      signal: AbortSignal.timeout(4000),
    });
    if (response.ok) return await response.json();
    console.warn('[AI budget] RPC rejected', { name, status: response.status });
  } catch {
    console.warn('[AI budget] RPC unavailable', { name });
  }
  throw new AiBudgetError('budget-unavailable');
}

// Staging-only per-run observability. The raw admission token, identity, prompt,
 // images and credentials never enter the log. Unknown cost is not zero.
export function validationCostRecord({runId,attemptId,provider,operation,model,ceiling,outcome,settlementConfirmed=false,estimate=null,failureKind=null}){
 if(typeof runId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(runId))return null;
 const n=Number.isSafeInteger(estimate)&&estimate>=0?estimate:null;
 const cap=Number.isSafeInteger(ceiling)&&ceiling>=0?ceiling:null;
 return {event:'playmint.ai.validation-cost.v1',run:createHash('sha256').update('playmint-validation:'+runId).digest('hex').slice(0,32),attemptId,provider,operation,model,outcome,settlementConfirmed,estimatedMicrousd:settlementConfirmed?n:null,reservedMicrousd:cap,uncertainMicrousd:outcome==='not-dispatched'?0:settlementConfirmed&&n!==null?0:cap,...(failureKind?{failureKind}:{})};
}
// With enforcement off, the legacy gateway and its quota still run. With an
// opted-in namespace, every paid dispatch needs an acknowledged reservation
// and transition. Ambiguous authorization is never retried against a provider.
export async function runBudgetedAttempt({ provider, operation, model, ceiling, retry = false, authorize, invoke, settlement, creation, validationRun }) {
  const namespace = budgetNamespace();
  let transition,attemptId;
  const trace=(fields)=>{
    if(namespace!=='staging-validation'||!validationRun)return;
    const event=validationCostRecord({runId:validationRun,attemptId,provider,operation,model,ceiling,...fields});
    if(event)console.info(JSON.stringify(event));
  };
  if (creation && !budgetEnabled()) throw new AiBudgetError('budget-unavailable');
  if (budgetEnabled()) {
    attemptId = randomUUID();
    const reserved = await budgetRpc(creation ? 'creation_budget_reserve' : 'ai_budget_reserve', {
      ...creation,
      p_id: attemptId, p_provider: provider, p_operation: operation, p_model: model,
      p_version: BUDGET_PRICING_VERSION, p_ceiling: ceiling, p_retry: retry,
    }, namespace);
    if (reserved !== 'reserved') {
      trace({outcome:'not-dispatched',failureKind:reserved});
      throw new AiBudgetError(reserved);
    }
    transition = (action, fields = {}) => budgetRpc('ai_budget_transition', {
      p_id: attemptId, p_action: action, ...fields,
    }, namespace);
  }

  const finish = async (action, expected, fields) => {
    if (!transition) return;
    try {
      const result = await transition(action, fields);
      if (result !== expected) console.warn('[AI budget] Unexpected transition', { action, result });
      return result===expected;
    } catch {
      // An unresolved dispatch remains reserved. Never turn a successful result
      // into a retry or refund its hold on an ambiguous settlement.
      console.warn('[AI budget] Transition requires reconciliation', { provider, action });
      return false;
    }
  };

  if (authorize) {
    let allowed;
    try {
      allowed = await authorize();
    } catch (error) {
      await finish('cancel', 'cancelled');
      throw error;
    }
    if (!allowed) {
      await finish('cancel', 'cancelled');
      return null;
    }
  }
  if (transition) {
    const dispatched = await transition('dispatch');
    if (dispatched !== 'dispatched') throw new AiBudgetError(dispatched);
  }
  let response;
  try {
    response = await invoke(attemptId);
  } catch (error) {
    const kind=classifyGenerationError(error);
    const settled=await finish('settle', 'settled', { p_outcome: 'failed', p_failure_kind: kind });
    trace({outcome:'failed',failureKind:kind,settlementConfirmed:settled===true});
    throw error;
  }
  if (transition) {
    let fields;
    try { fields = settlement(response); } catch { fields = { p_outcome: 'unknown' }; }
    const settled=await finish('settle', 'settled', fields);
    trace({outcome:fields?.p_outcome||'unknown',estimate:fields?.p_estimate,failureKind:fields?.p_failure_kind,settlementConfirmed:settled===true});
  }
  return response;
}
