import { Buffer } from 'node:buffer';
import process from 'node:process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { GoogleGenAI, ServiceTier, ThinkingLevel } from '@google/genai';
import { buildFinalPrompt } from '../src/game/assetPipeline/promptDesigner.js';
import { GEMINI_SHEET_MODEL } from '../src/game/assetPipeline/slotSpecs.js';
import { makeArtDirection } from '../src/game/visualQuality/direction.js';
import { budgetEnabled, budgetNamespace, budgetRpc, isVisualTrialLedger, runBudgetedAttempt } from './aiBudget.js';
import { geminiBudgetProfile, geminiBudgetSettlement } from './geminiBudgetPricing.js';
import { operatorPausedAi, paidAiIsPaused } from './paidAiPolicy.js';
import { verifyVisualTrialBilling } from './visualTrialBilling.js';

class TrialPreflightError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TrialPreflightError';
  }
}

const MODEL = GEMINI_SHEET_MODEL;
const REFERENCE = new URL('../public/assets/themes/forest/bg_far.png', import.meta.url);
const VERSION = 'medieval-cast-v1';
const USD_MICRO = 1e6;
const roles = {
  chaser: 'a mobile swordsman with an iron sword and rust-red tabard, athletic silhouette',
  ranged: 'a slender hooded archer with a longbow and moss-green mantle, clearly side-on',
  heavy: 'a broad armored guard with blue-grey plate armor and amber-lit greatshield',
};
const config = { gameType: 'platformer', themeKey: 'forest' };
const styleGuide = {
  styleSummary: 'medieval fantasy forest, detailed 16-bit pixel art, damp woodland ruins',
  colorPalette: 'moss, muted lavender stone, ochre, neutral steel, warm amber light',
  accentPalette: 'amber and warm pale leather',
};
const subjects = {
  floor: 'moss-covered stone with a clearly walkable lip above dark earth',
  background_far: 'a richly detailed medieval fantasy forest at dusk with ruined arches, mist among large trees and clear foreground contrast',
  player: 'a knight with a longsword, pale steel pauldron and a warm amber travel cloak',
  boss: 'a fire-breathing dragon with copper scales, wings, visible claws and an amber-lit throat',
};

const hash = (value) => createHash('sha256').update(value).digest('hex');

function basePrompt(variant, slot, subject) {
  const guide = variant === 'stage5'
    ? { ...styleGuide, artDirection: makeArtDirection(config, { styleGuide, subjects }) }
    : styleGuide;
  return buildFinalPrompt(slot, { ...subjects, [slot]: subject }, guide, {
    gameType: config.gameType, userNamed: slot === 'enemy' || slot === 'player', chromaOverride: 'magenta',
  });
}

function castPrompt(variant) {
  // Both arms use the real per-slot prompt scaffolds. The identical cast grid
  // instruction scopes each enemy instruction to its own cell.
  const cells = Object.values(roles).map((subject, i) => `Cell ${i + 1} only: ${basePrompt(variant, 'enemy', subject)}`);
  return [
    'Make one contact sheet with exactly three equally wide columns in a single row. Read cells left to right.',
    'Each cell contains one full-body silhouette, all feet visible. Use a single pure magenta #FF00FF field',
    'across the entire sheet, with wide horizontal and vertical gutters of only magenta.',
    'No text, labels, dividers, shadows, background objects, ground line or repeated characters.',
    'The reference is only for palette, lighting and world style.',
    ...cells,
  ].join(' ');
}

export async function planVisualTrial() {
  const reference = await readFile(REFERENCE);
  const ceiling = geminiBudgetProfile(MODEL).ceiling;
  const attempts = ['baseline', 'stage5'].map((variant) => ({
    id: `${variant}-cast`, variant, model: MODEL, imageSize: '1K', aspectRatio: '3:2', prompt: castPrompt(variant),
  }));
  const referenceSha256 = hash(reference);
  const approvedPlan = { version: VERSION, referenceSha256, attempts, conservativeCeilingUsd: ceiling * attempts.length / USD_MICRO };
  return {
    ...approvedPlan,
    id: hash(JSON.stringify(approvedPlan)).slice(0, 20),
    maximumPaidRequests: attempts.length,
    imageOutputUsdPerRequest: 0.0672,
    imageOutputUsdTotal: attempts.length * 0.0672,
    reference,
  };
}

export function previewFullSceneQuote() {
  const ceiling = geminiBudgetProfile(MODEL).ceiling;
  return {
    operationsPerArm: ['1K background', '1K terrain swatch shared by ground and platforms',
      '1K player standing sprite', '1K three-enemy cast sheet', '1K dragon standing sprite'],
    maximumPaidRequests: 10,
    outputUsdPerArm: 336_000 / USD_MICRO,
    outputUsdBothArms: 672_000 / USD_MICRO,
    conservativeCeilingUsdPerArm: 5 * ceiling / USD_MICRO,
    conservativeCeilingUsdBothArms: 10 * ceiling / USD_MICRO,
  };
}

export async function visualTrialPreflight(plan) {
  const namespace = budgetNamespace();
  if (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production' ||
      !budgetEnabled() || !/^visual-trial-[a-z0-9][a-z0-9_-]{0,42}$/.test(namespace) || operatorPausedAi()) {
    throw new TrialPreflightError('The trial needs an isolated, unpaused budget namespace and a non-production operator environment.');
  }
  const ledger = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const isolated = process.env.PLAYMINT_VISUAL_TRIAL_SUPABASE_ORIGIN?.trim().replace(/\/+$/, '');
  const localLedger = isVisualTrialLedger(isolated, namespace);
  if (!(localLedger || isolated?.startsWith('https://')) || ledger !== isolated ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    throw new TrialPreflightError('The isolated Supabase origin and its service credential must be configured before this trial.');
  }
  const report = await budgetRpc('ai_budget_report');
  const limits = { day: 4_000_000, month: 60_000_000 };
  const expected = Math.round(plan.conservativeCeilingUsd * USD_MICRO);
  const policy = report?.policy;
  if (!policy || policy.paused !== false || policy.gemini_paused !== false ||
      !Object.entries(limits).every(([kind, limit]) => report.periods?.some((p) =>
        p.scope === 'all' && p.kind === kind && p.limit_microusd === limit && p.remaining_microusd >= expected))) {
    throw new TrialPreflightError('The private ledger did not confirm the requested caps and enough remaining authorized headroom.');
  }
  return namespace;
}

function trialApiKey() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new TrialPreflightError('Bind the separate trial key as GEMINI_API_KEY in this private environment.');
  return apiKey;
}

export async function verifyVisualTrialKey(plan) {
  await visualTrialPreflight(plan);
  const apiKey = trialApiKey();
  try {
    // A read-only model lookup tests the injected key and the network route.
    // It does not infer a billing account or submit a generation request.
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}`, {
      method: 'GET', headers: { 'x-goog-api-key': apiKey }, redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (response.ok && (await response.json()).name === `models/${MODEL}`) return;
  } catch {
    // Provider errors can contain credential material. Keep output bounded.
  }
  throw new TrialPreflightError('The Gemini model lookup failed. Check this environment’s HTTPS access and the restricted trial key.');
}

export async function verifyVisualTrialReadiness(plan, reportRoot) {
  if (!reportRoot || resolve(reportRoot) !== reportRoot ||
      reportRoot !== process.env.PLAYMINT_VISUAL_TRIAL_OUTPUT_ROOT) {
    throw new TrialPreflightError('The designated output root must be a configured absolute path.');
  }
  const dir = await lstat(reportRoot).catch(() => null);
  if (!dir?.isDirectory() || (dir.mode & 0o077) || dir.uid !== process.getuid()) {
    throw new TrialPreflightError('The designated output root must be a private directory owned by the operator.');
  }
  const namespace = await visualTrialPreflight(plan);
  const apiKey = trialApiKey();
  await verifyVisualTrialBilling(apiKey);
  return { namespace, apiKey };
}

export async function dispatchVisualTrial({ approvedPlanId, reportRoot, createClient } = {}) {
  const { reference, ...plan } = await planVisualTrial();
  if (approvedPlanId !== plan.id || process.env.PLAYMINT_VISUAL_TRIAL_APPROVAL !== plan.id || !reportRoot ||
      reportRoot !== process.env.PLAYMINT_VISUAL_TRIAL_OUTPUT_ROOT) {
    throw new TrialPreflightError('A matching approval and designated absolute output root are required.');
  }
  if (!createClient && paidAiIsPaused()) throw new TrialPreflightError('Paid trial dispatch is disabled for this environment.');
  const { namespace, apiKey } = await verifyVisualTrialReadiness(plan, reportRoot);
  const client = createClient ? createClient() : new GoogleGenAI({
    apiKey,
    vertexai: false,
    httpOptions: { baseUrl: 'https://generativelanguage.googleapis.com' },
  });
  const dir = join(reportRoot, plan.id);
  // One run per approved plan in the designated private output root. A crash
  // keeps the lock and raw ledger history. A denied/failed attempt never retries.
  await mkdir(dir, { mode: 0o700 });
  await writeFile(join(dir, 'plan.json'), JSON.stringify({ ...plan, namespace }, null, 2), { flag: 'wx', mode: 0o600 });
  const pricing = geminiBudgetProfile(MODEL);
  const inlineData = { mimeType: 'image/png', data: reference.toString('base64') };
  for (const attempt of plan.attempts) {
    const { id, model, imageSize, aspectRatio, prompt } = attempt;
    const result = await runBudgetedAttempt({
      provider: 'gemini', operation: 'image', model, ceiling: pricing.ceiling,
      settlement: (response) => geminiBudgetSettlement(response, model, true),
      invoke: () => client.models.generateContent({
        model,
        contents: [{ parts: [{ text: prompt }, { inlineData }] }],
        config: {
          serviceTier: ServiceTier.STANDARD, responseModalities: ['IMAGE'],
          maxOutputTokens: pricing.maxOutputTokens,
          imageConfig: { imageSize, aspectRatio },
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          httpOptions: { retryOptions: { attempts: 1 } },
        },
      }),
    });
    const output = result?.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
    if (!output || !['image/png', 'image/jpeg', 'image/webp'].includes(output.mimeType)) {
      throw new Error('The provider returned no usable image. The trial stopped without retrying.');
    }
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[output.mimeType];
    await writeFile(join(dir, `${id}.${ext}`), Buffer.from(output.data, 'base64'), { flag: 'wx', mode: 0o600 });
    const usage = geminiBudgetSettlement(result, model, true);
    await writeFile(join(dir, `${id}-usage.json`), JSON.stringify(usage, null, 2), { flag: 'wx', mode: 0o600 });
  }
  return { planId: plan.id, maximumPaidRequests: plan.maximumPaidRequests };
}
