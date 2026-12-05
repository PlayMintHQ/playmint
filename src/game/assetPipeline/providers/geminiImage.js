/**
 * Gemini image + text provider (@google/genai, browser build).
 *
 * The API key is client-side by design (same pattern as the rest of the app's VITE_ keys).
 * Every failure is mapped to a ProviderError kind so the pipeline can decide between
 * retrying and downgrading the run to built-in static theme art.
 */
import { GoogleGenAI } from '@google/genai';
import { GEMINI_IMAGE_FALLBACK_MODEL, GEMINI_TEXT_MODEL } from '../slotSpecs.js';
import { classifyGenerationError, generationErrorStatus, generationFailureMessage, isSpendRestriction } from '../generationErrors.js';
import { fetchWithGameAdmission } from '../gameAdmissionClient.js';
import { estimateGeminiUsageMicrousd } from '../usagePricing.js';
import { recoveryContext, readRecovery, writeRecovery } from '../requestRecovery.js';

export class ProviderError extends Error {
  /** @param {'no-key'|'auth'|'invalid-request'|'quota'|'billing'|'paused'|'model-unavailable'|'safety'|'no-image'|'bad-output'|'network'|'timeout'} kind */
  constructor(message, kind = 'network', retryDelayMs = null) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.retryDelayMs = retryDelayMs;
  }
}

function usesProtectedGateway() {
  // Both Vite development and built clients use the same guarded same-origin API.
  if (import.meta.env?.DEV || import.meta.env?.PROD) return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.local')) {
      return true;
    }
  }
  return false;
}

export function getGeminiKey() {
  if (usesProtectedGateway()) {
    // In production, Gemini is strictly executed server-side via /api/generate.
    // Client keys are never read from env or localStorage to prevent key leaks and quota bypasses.
    return '';
  }
  return (import.meta.env.VITE_GEMINI_API_KEY || localStorage.getItem('GEMINI_API_KEY') || '').trim();
}

let serverGenerateAvailable = null;

async function getAuthHeader() {
  try {
    const { getSupabase } = await import('../../../auth/supabaseClient.js');
    const supabase = await getSupabase();
    if (!supabase) return {};
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export function isGeminiConfigured() {
  if (import.meta.env.PLAYMINT_FIXTURE_PREVIEW) return false;
  if (usesProtectedGateway()) {
    // In production, serverGenerateAvailable is the sole determinant of whether Gemini is active.
    return typeof window !== 'undefined' && serverGenerateAvailable !== false;
  }
  // In development, configured if a local key is present OR if the server-side generation proxy is available
  if (getGeminiKey()) return true;
  if (typeof window !== 'undefined' && serverGenerateAvailable !== false) return true;
  return false;
}

let cachedClient = null;
let cachedKey = null;

function getClient() {
  if (usesProtectedGateway()) {
    throw new ProviderError('Client-side Gemini API execution is strictly disabled in production.', 'auth');
  }
  const key = getGeminiKey();
  if (!key) throw new ProviderError('No Gemini API key configured.', 'no-key');
  // Re-instantiate when the key changes so a key entered via the UI works without reload
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new GoogleGenAI({ apiKey: key });
    cachedKey = key;
  }
  return cachedClient;
}

function toProviderError(err) {
  if (err instanceof ProviderError) return err;
  const kind = classifyGenerationError(err);
  const message = err?.message || generationFailureMessage(kind);
  const delay = kind === 'quota' && message.match(/retry.{0,10}?(\d+(?:\.\d+)?)\s*s/i);
  const failure = new ProviderError(message, kind, delay ? Math.ceil(Number(delay[1]) * 1000) : null);
  failure.status = generationErrorStatus(err);
  failure.priorProviderAttempt = err?.priorProviderAttempt === true;
  if(typeof err?.slot==='string' && /^[a-z][a-z0-9_-]{0,47}$/.test(err.slot)) failure.slot=err.slot;
  return failure;
}

async function readGatewayJson(response) {
  const data = await response.json().catch(() => null);
  if (response.ok) {
    if (data == null) throw new ProviderError(generationFailureMessage('bad-output'), 'bad-output');
    return data;
  }
  // Missing Vite proxy and a provider's JSON 404 are separate outcomes.
  if (response.status === 404 && !data?.kind) {
    if (usesProtectedGateway()) throw new ProviderError('Server generation endpoint /api/generate was not found.', 'network');
    serverGenerateAvailable = false;
    return null;
  }
  throw toProviderError({
    status: response.status, kind: data?.kind, message: typeof data?.error === 'string' ? data.error : undefined,
    priorProviderAttempt: data?.priorProviderAttempt === true, slot: data?.slot,
  });
}

function withTimeout(promise, timeoutMs, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ProviderError(`${label} timed out after ${timeoutMs}ms.`, 'timeout')), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Models this key/region turned out not to serve (404 / not-supported on first use).
// Cached per session so a missing 3.x model costs exactly one failed round-trip,
// after which every request lands directly on the legacy fallback model.
const unavailableImageModels = new Set();

const isModelUnavailableError = (err) => {
  const status = err?.status ?? err?.code;
  const message = err?.message || '';
  return status === 404 ||
    /not\s+found|not\s+supported|does not exist|unknown (?:model|name)|is not available/i.test(message);
};

// Config fields a given model rejected with a 400 this session (e.g. thinkingConfig
// on a model that can't disable thinking, imageSize values it doesn't accept).
// Each rejection costs one failed round-trip per model per session, then the field
// is silently dropped — new API surface can never hard-break generation.
const rejectedConfigFields = new Map(); // model -> Set<fieldName>
const fieldRejected = (model, field) => rejectedConfigFields.get(model)?.has(field);
const rememberRejectedField = (model, field) => {
  if (!rejectedConfigFields.has(model)) rejectedConfigFields.set(model, new Set());
  rejectedConfigFields.get(model).add(field);
  console.warn(`[GeminiImage] ${model} rejected ${field} — dropping it for this session.`);
};
const isFieldRejectionError = (err, field) => {
  const status = err?.status ?? err?.code;
  if (status !== 400) return false;
  const message = (err?.message || '').toLowerCase();
  if (field === 'thinkingConfig') return /think/.test(message);
  if (field === 'imageSize') return /image_?size|resolution/.test(message);
  if (field === 'aspectRatio') return /aspect\s*ratio/.test(message);
  return false;
};

// ---- Cost telemetry --------------------------------------------------------
// ESTIMATES from usageMetadata + a static price table ($/1M output tokens; input
// side is a rough $0.50/1M for images, real rates for text). The authoritative
// number is always Google's billing console — this exists so a run can report
// where its money went and so thinking-token inflation is visible.
let usageTally = null;
export function resetUsageTally() {
  usageTally = {
    imageCalls: 0, visionCalls: 0, imageFailures: 0, visionFailures: 0,
    promptTokens: 0, outputTokens: 0, thoughtsTokens: 0, estUsd: 0, calls: []
  };
}
export function getUsageTally() {
  return usageTally
    ? { ...usageTally, calls: [...usageTally.calls], estUsd: Math.round(usageTally.estUsd * 1000) / 1000 }
    : null;
}

// Cumulative spend across every game generated in this browser (localStorage) —
// lets the cost report answer "what has testing cost so far", not just this game.
export function getSessionSpend() {
  try {
    return JSON.parse(localStorage.getItem('PM_SPEND_TOTAL') || 'null');
  } catch {
    return null;
  }
}
function addToSessionSpend(kind, estUsd) {
  try {
    const total = getSessionSpend() || { estUsd: 0, imageCalls: 0, visionCalls: 0, since: new Date().toISOString() };
    total.estUsd = Math.round((total.estUsd + estUsd) * 10000) / 10000;
    if (kind === 'image') total.imageCalls++; else if (kind === 'vision') total.visionCalls++; else total.otherCalls = (total.otherCalls || 0) + 1;
    localStorage.setItem('PM_SPEND_TOTAL', JSON.stringify(total));
  } catch { /* localStorage unavailable — session totals are best-effort */ }
}

/**
 * Non-Gemini paid call (e.g. PixelLab skeleton animation). Rides the same per-run tally,
 * so it shows up in assetMeta.cost and the cost report; `estUsd` is an ESTIMATE.
 */
export function recordExternalCall({ kind = 'animation', label, model, estUsd = 0, generations = null, elapsedMs = null }) {
  addToSessionSpend('animation', estUsd);
  if (!usageTally) return;
  usageTally.estUsd += estUsd;
  usageTally.calls.push({
    at: new Date().toISOString(),
    kind,
    ...(label ? { label } : {}),
    model,
    ...(generations != null ? { generations } : {}),
    promptTokens: 0,
    outputTokens: 0,
    thoughtsTokens: 0,
    ...(elapsedMs != null ? { elapsedMs } : {}),
    estUsd: Math.round(estUsd * 10000) / 10000
  });
}

// A call that terminally failed still matters for observability: a broken QA path
// must show up as "N failed", not as a quiet zero that looks like "QA off".
//
// It also has to show up in the TIME columns. A failed call burns real wall clock
// (a 45s image timeout is the single slowest thing that can happen in a run), and
// until 2026-08-20 it pushed no calls[] entry at all — so every timeout silently
// contributed 0ms and made slow runs look inexplicably slow. Include failures in
// runtime counts. A failed request without usage data has an unknown charge.
function recordFailure(kind, extra = {}) {
  if (!usageTally) return;
  if (kind === 'image') usageTally.imageFailures++; else usageTally.visionFailures++;
  usageTally.calls.push({
    at: new Date().toISOString(),
    kind,
    failed: true,
    ...(extra.label ? { label: extra.label } : {}),
    ...(extra.model ? { model: extra.model } : {}),
    ...(extra.reason ? { reason: extra.reason } : {}),
    ...(extra.failureKind ? { failureKind: extra.failureKind } : {}),
    ...(extra.status ? { status: extra.status } : {}),
    costUnknown: extra.priorProviderAttempt || !isSpendRestriction(extra.failureKind),
    promptTokens: 0,
    outputTokens: 0,
    thoughtsTokens: 0,
    ...(extra.elapsedMs != null ? { elapsedMs: extra.elapsedMs } : {}),
    estUsd: 0
  });
}

function recordUsage(kind, model, usage, extra = {}) {
  const prompt = usage?.promptTokenCount || 0;
  // Missing usage stays unknown; never invent a token count.
  const out = usage?.candidatesTokenCount || 0;
  const thoughts = usage?.thoughtsTokenCount || 0;
  const measured=estimateGeminiUsageMicrousd(model,usage,kind==='image');
  const estUsd=measured===null?0:measured/1e6;
  console.debug(`[GeminiCost] ${kind} ${model}${extra.label ? ` (${extra.label})` : ''}: in=${prompt} out=${out} thoughts=${thoughts} ${measured===null?'cost unknown':'≈);
  if(measured!==null)addToSessionSpend(kind, estUsd);
  if (!usageTally) return;
  if (kind === 'image') usageTally.imageCalls++; else usageTally.visionCalls++;
  usageTally.promptTokens += prompt;
  usageTally.outputTokens += out;
  usageTally.thoughtsTokens += thoughts;
  usageTally.estUsd += estUsd;
  // Full per-call log — rides on assetMeta.cost so the UI can offer it as a
  // downloadable report instead of sending testers to the DevTools console.
  usageTally.calls.push({
    at: new Date().toISOString(),
    kind,
    ...(measured===null?{costUnknown:true}:{}),
    ...(extra.label ? { label: extra.label } : {}),
    model,
    ...(extra.requestedSize ? { requestedSize: extra.requestedSize } : {}),
    ...(extra.served ? { servedW: extra.served.w, servedH: extra.served.h } : {}),
    promptTokens: prompt,
    outputTokens: out,
    thoughtsTokens: thoughts,
    ...(extra.elapsedMs != null ? { elapsedMs: extra.elapsedMs } : {}),
    estUsd: Math.round(estUsd * 10000) / 10000
  });
}

// Decode probe: the served resolution is the ground truth of whether the API
// honored imageSize — billed tokens alone can't distinguish "0.5K ignored" from
// "0.5K honored but billed with overhead".
function imageDims(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('decode failed'));
    img.src = src;
  });
}

/**
 * Generate a single image. Returns { dataUrl, provider: 'gemini', model }.
 * - `model`: which image model to use (spec-driven; defaults to the legacy fallback).
 *   A model the key can't serve is remembered and transparently replaced by
 *   GEMINI_IMAGE_FALLBACK_MODEL — new model IDs never hard-break a key without access.
 * - `imageSize`: '1K'|'2K'|'4K' — forwarded only to 3.x models (2.5 rejects it).
 * - `referenceImageDataUrls` (or legacy singular `referenceImageDataUrl`): image-editing
 *   references that ride along as inlineData parts so the model redraws THAT character
 *   instead of imagining a new one (the identity anchor for sprite-sheet generation).
 */
export async function generateImage({
  prompt,
  aspectRatio = '1:1',
  timeoutMs = 45000,
  referenceImageDataUrl = null,
  referenceImageDataUrls = null,
  model = null,
  imageSize = null,
  label = null,
  admission,
  recover = false
}) {
  const t0 = performance.now(); // wall time per call (incl. retries + decode probe)

  const refs = referenceImageDataUrls || (referenceImageDataUrl ? [referenceImageDataUrl] : []);
  let contents = prompt;
  const refParts = [];
  for (const ref of refs) {
    const match = ref?.match(/^data:([^;]+);base64,(.*)$/s);
    if (match) refParts.push({ inlineData: { mimeType: match[1], data: match[2] } });
  }
  if (refParts.length) {
    contents = [{ parts: [{ text: prompt }, ...refParts] }];
    timeoutMs = Math.max(timeoutMs, 60000);
  }
  // 2K/4K renders are slower end to end — don't let the default budget clip them.
  if (imageSize && imageSize !== '1K') timeoutMs = Math.max(timeoutMs, 60000);

  const requested = model || GEMINI_IMAGE_FALLBACK_MODEL;
  let activeModel = unavailableImageModels.has(requested) ? GEMINI_IMAGE_FALLBACK_MODEL : requested;

  // 1. Server-Side Protected Gateway (Production & Preview)
  const useServerGateway = typeof window !== 'undefined' && (usesProtectedGateway() || (serverGenerateAvailable !== false && !localStorage.getItem('GEMINI_API_KEY')));
  if (useServerGateway) {
    try {
      const authHeaders = await getAuthHeader();
      const body={action:'image',prompt,aspectRatio,referenceImageDataUrls:refs,model:activeModel,imageSize,label};
      const checkpoint=await recoveryContext(authHeaders.Authorization,admission,recover);
      const saved=await readRecovery(checkpoint,body);
      if(saved&&typeof saved.dataUrl==='string'&&/^data:image\/[^;,]+;base64,[A-Za-z0-9+/]/i.test(saved.dataUrl)){
        if(usageTally)usageTally.calls.push({kind:'recovered',label,model:saved.model,estUsd:0,at:new Date().toISOString()});
        return {...saved,fromCheckpoint:true};
      }
      const serverRes = await fetchWithGameAdmission('/api/generate', {
        method: 'POST',headers:{'Content-Type':'application/json',...authHeaders},body:JSON.stringify(body)
      }, admission);
      const resData = await readGatewayJson(serverRes);
      if (resData) {
        const dataUrl = resData.dataUrl;
        if (typeof dataUrl !== 'string' || !/^data:image\/[^;,]+;base64,[A-Za-z0-9+/]/i.test(dataUrl)) {
          throw new ProviderError(generationFailureMessage('no-image'), 'no-image');
        }
        serverGenerateAvailable = true;
        let served = null;
        try { served = await imageDims(dataUrl); } catch { /* dimension probe is optional */ }
        recordUsage('image', resData.model || activeModel, resData.usage, {
          label,
          requestedSize: imageSize || null,
          served,
          elapsedMs: Math.round(performance.now() - t0)
        });
        const result={dataUrl,provider:'gemini',model:resData.model||activeModel,width:served?.w,height:served?.h};
        await writeRecovery(checkpoint,body,result);
        return result;
      }
    } catch (err) {
      if (usesProtectedGateway()) {
        const failure = toProviderError(err);
        recordFailure('image', {
          label, model: activeModel, failureKind: failure.kind, status: failure.status, elapsedMs: Math.round(performance.now() - t0),
          priorProviderAttempt: failure.priorProviderAttempt,
        });
        throw failure;
      }
      if (err instanceof ProviderError) throw err;
      if (!getGeminiKey()) throw toProviderError(err);
    }
  }

  // In production, execution must NEVER proceed to client-side SDK
  if (usesProtectedGateway()) {
    throw new ProviderError('Server generation endpoint is unavailable and client fallback is disabled in production.', 'network');
  }

  // 2. Client-Side SDK Fallback (Development Only)
  const ai = getClient();

  let response;
  // Generic last-resort for a 400 the specific detectors don't recognize: drop the
  // optional fields once and retry bare; only a SUCCESSFUL bare retry caches the
  // rejection (a network 400 must never permanently disable suppression/sizing).
  let strippedOptional = false;
  for (;;) {
    const sizeActive = !strippedOptional && imageSize && activeModel.startsWith('gemini-3') && !fieldRejected(activeModel, 'imageSize');
    // Thinking is billed by default on 3.x models — ask for none. Models that
    // can't disable it (e.g. pro) reject once, then the field is dropped.
    // thinkingLevel MINIMAL rides along since 2026-08-28: budget-0 alone was
    // accepted-but-ignored here too (cost reports kept showing billed thinking
    // tokens on image calls) — the same shape the text path fixed on 2026-08-05.
    const thinkActive = !strippedOptional && activeModel.startsWith('gemini-3') && !fieldRejected(activeModel, 'thinkingConfig');
    // Not every model honors every aspect ratio (e.g. the 2.5 fallback hard-rejects
    // an 8:1 sheet strip instead of silently ignoring it) — drop it and let the
    // model serve its default; callers that slice a grid already tolerate that.
    const aspectActive = !strippedOptional && aspectRatio && !fieldRejected(activeModel, 'aspectRatio');
    try {
      response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents,
          config: {
            responseModalities: ['IMAGE'],
            imageConfig: { ...(aspectActive ? { aspectRatio } : {}), ...(sizeActive ? { imageSize } : {}) },
            ...(thinkActive ? { thinkingConfig: { thinkingBudget: 0 } } : {})
          }
        }),
        timeoutMs,
        'Gemini image generation'
      );
      if (strippedOptional) {
        // The bare retry worked, so the optional fields were the problem. Caching
        // all three over-caches at worst (loses suppression/sizing/ratio, never a
        // generation).
        rememberRejectedField(activeModel, 'thinkingConfig');
        rememberRejectedField(activeModel, 'imageSize');
        rememberRejectedField(activeModel, 'aspectRatio');
      }
      break;
    } catch (err) {
      if (thinkActive && isFieldRejectionError(err, 'thinkingConfig')) {
        rememberRejectedField(activeModel, 'thinkingConfig');
        continue;
      }
      if (sizeActive && isFieldRejectionError(err, 'imageSize')) {
        rememberRejectedField(activeModel, 'imageSize');
        continue;
      }
      if (aspectActive && isFieldRejectionError(err, 'aspectRatio')) {
        rememberRejectedField(activeModel, 'aspectRatio');
        continue;
      }
      if ((err?.status ?? err?.code) === 400 && (thinkActive || sizeActive || aspectActive)) {
        strippedOptional = true;
        continue;
      }
      if (activeModel !== GEMINI_IMAGE_FALLBACK_MODEL && isModelUnavailableError(err)) {
        console.warn(`[GeminiImage] Model "${activeModel}" unavailable for this key — falling back to ${GEMINI_IMAGE_FALLBACK_MODEL}.`);
        unavailableImageModels.add(activeModel);
        activeModel = GEMINI_IMAGE_FALLBACK_MODEL;
        strippedOptional = false;
        continue;
      }
      recordFailure('image', { label, model: activeModel, reason: err?.message?.slice(0, 120), elapsedMs: Math.round(performance.now() - t0) });
      throw toProviderError(err);
    }
  }

  const candidate = response?.candidates?.[0];
  const imagePart = candidate?.content?.parts?.find(p => p.inlineData?.data);
  if (!imagePart) {
    const finishReason = candidate?.finishReason || 'unknown';
    recordFailure('image', { label, model: activeModel, reason: `no-image:${finishReason}`, elapsedMs: Math.round(performance.now() - t0) });
    const kind = /safety/i.test(finishReason) ? 'safety' : 'no-image';
    throw new ProviderError(`Gemini returned no image (finishReason: ${finishReason}).`, kind);
  }

  const mimeType = imagePart.inlineData.mimeType || 'image/png';
  const dataUrl = `data:${mimeType};base64,${imagePart.inlineData.data}`;
  let served = null;
  try { served = await imageDims(dataUrl); } catch { /* dimension probe is optional */ }
  recordUsage('image', activeModel, response?.usageMetadata, {
    label,
    requestedSize: imageSize || null,
    served,
    elapsedMs: Math.round(performance.now() - t0)
  });
  return { dataUrl, provider: 'gemini', model: activeModel, width: served?.w, height: served?.h };
}

/**
 * Generate structured JSON with the text model. Returns the parsed object.
 * Pass `imageDataUrl` for vision calls (the QA reviewer) — the image rides along as an
 * inlineData part. Any failure surfaces as a ProviderError so callers can fall back.
 */
export async function generateJson({ prompt, responseSchema, imageDataUrl = null, timeoutMs = 12000, label = null, admission }) {
  const t0 = performance.now();

  // 1. Server-Side Protected Gateway
  const useServerGateway = typeof window !== 'undefined' && (usesProtectedGateway() || (serverGenerateAvailable !== false && !localStorage.getItem('GEMINI_API_KEY')));
  if (useServerGateway) {
    try {
      const authHeaders=await getAuthHeader();
      const body={action:'json',prompt,responseSchema,imageDataUrl,model:GEMINI_TEXT_MODEL,label};
      const checkpoint=await recoveryContext(authHeaders.Authorization,admission,label==='design'&&!imageDataUrl);
      const saved=await readRecovery(checkpoint,body);
      if(saved!=null){if(usageTally)usageTally.calls.push({kind:'recovered',label,model:GEMINI_TEXT_MODEL,estUsd:0,at:new Date().toISOString()});return saved;}
      const serverRes=await fetchWithGameAdmission('/api/generate',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders},body:JSON.stringify(body)},admission);
      const resData = await readGatewayJson(serverRes);
      if (resData) {
        if (resData.data == null) throw new ProviderError(generationFailureMessage('bad-output'), 'bad-output');
        serverGenerateAvailable = true;
        recordUsage('vision', resData.model || GEMINI_TEXT_MODEL, resData.usage, { label, elapsedMs: Math.round(performance.now() - t0) });
        await writeRecovery(checkpoint,body,resData.data);
        return resData.data;
      }
    } catch (err) {
      if (usesProtectedGateway()) {
        const failure = toProviderError(err);
        recordFailure('vision', {
          label, model: GEMINI_TEXT_MODEL, failureKind: failure.kind, status: failure.status, elapsedMs: Math.round(performance.now() - t0),
          priorProviderAttempt: failure.priorProviderAttempt,
        });
        throw failure;
      }
      if (err instanceof ProviderError) throw err;
      if (!getGeminiKey()) throw toProviderError(err);
    }
  }

  // In production, execution must NEVER proceed to client-side SDK
  if (usesProtectedGateway()) {
    throw new ProviderError('Server generation endpoint is unavailable and client fallback is disabled in production.', 'network');
  }

  // 2. Client-Side SDK Fallback (Development Only)
  const ai = getClient();

  let contents = prompt;
  if (imageDataUrl) {
    const match = imageDataUrl.match(/^data:([^;]+);base64,(.*)$/s);
    if (!match) throw new ProviderError('QA image is not a base64 data URL.', 'no-image');
    contents = [{
      parts: [
        { text: prompt },
        { inlineData: { mimeType: match[1], data: match[2] } }
      ]
    }];
    timeoutMs = Math.max(timeoutMs, 15000);
  }

  let response;
  // Hard-learned 2026-08-05: the rolling text alias rejected thinkingBudget:0 in a
  // shape the specific detector missed, and BOTH art direction and vision QA died
  // silently for a whole run (design: 'local', 0 vision calls, qa: null — while
  // image generation billed normally). Rule: the thinking field must NEVER take
  // this path down — retry ANY first failure without it, and cache the rejection
  // only when removing the field is what fixed the call.
  let failedWithThinking = false;
  for (;;) {
    const thinkActive = !failedWithThinking && !fieldRejected(GEMINI_TEXT_MODEL, 'thinkingConfig');
    try {
      response = await withTimeout(
        ai.models.generateContent({
          model: GEMINI_TEXT_MODEL,
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            // QA verdicts don't need reasoning depth — thinking tokens are billed.
            // Both knobs on purpose: budget 0 is the 2.5-era switch, and the live
            // report of 2026-08-05 proved the current alias ACCEPTS it while still
            // billing ~850 thinking tokens/call — thinkingLevel MINIMAL is the
            // 3.x-era switch. Models that reject the combo hit the defensive
            // retry below and run without the field.
            ...(thinkActive ? { thinkingConfig: { thinkingBudget: 0 } } : {})
          }
        }),
        timeoutMs,
        'Gemini structured call'
      );
      if (failedWithThinking) rememberRejectedField(GEMINI_TEXT_MODEL, 'thinkingConfig');
      break;
    } catch (err) {
      if (thinkActive) {
        failedWithThinking = true;
        continue;
      }
      recordFailure('vision', { label, model: GEMINI_TEXT_MODEL, reason: err?.message?.slice(0, 120), elapsedMs: Math.round(performance.now() - t0) });
      throw toProviderError(err);
    }
  }
  recordUsage('vision', GEMINI_TEXT_MODEL, response?.usageMetadata, { label, elapsedMs: Math.round(performance.now() - t0) });

  try {
    return JSON.parse(response.text);
  } catch {
    recordFailure('vision', { label, model: GEMINI_TEXT_MODEL, reason: 'unparseable-json', elapsedMs: Math.round(performance.now() - t0) });
    throw new ProviderError('Gemini structured call returned unparseable JSON.', 'no-image');
  }
}

/**
 * Diagnostic preflight check callable from the browser console or health checks.
 */
export async function checkGeminiConnection() {
  const t0 = performance.now();
  const key = getGeminiKey();
  if (!key) {
    return { ok: false, kind: 'no-key', message: 'No Gemini API key configured.' };
  }
  try {
    const res = await generateJson({
      prompt: 'Respond with JSON: {"status": "ok"}',
      responseSchema: { type: 'OBJECT', properties: { status: { type: 'STRING' } }, required: ['status'] },
      timeoutMs: 10000,
      label: 'diagnostic-check'
    });
    return {
      ok: res?.status === 'ok',
      latencyMs: Math.round(performance.now() - t0),
      model: GEMINI_TEXT_MODEL,
      keyMasked: key.length > 8 ? `${key.slice(0, 4)}...${key.slice(-4)}` : '****'
    };
  } catch (err) {
    return {
      ok: false,
      kind: err?.kind || 'unknown',
      message: err?.message || String(err),
      latencyMs: Math.round(performance.now() - t0)
    };
  }
}

if (typeof window !== 'undefined') {
  window.__PM_GEMINI_CHECK = async () => {
    console.log('%c[PlayMint] Running Gemini API Diagnostic Check...', 'color: #00E599; font-weight: bold;');
    const result = await checkGeminiConnection();
    console.table([result]);
    if (result.ok) {
      console.log('%c[PlayMint] Gemini connection OK!', 'color: #00E599; font-weight: bold;');
    } else {
      console.warn(`%c[PlayMint] Gemini diagnostic failed: [${result.kind}] ${result.message}`, 'color: #FF5555; font-weight: bold;');
    }
    return result;
  };
}

+estUsd.toFixed(4)}`);
  if(measured!==null)addToSessionSpend(kind, estUsd);
  if (!usageTally) return;
  if (kind === 'image') usageTally.imageCalls++; else usageTally.visionCalls++;
  usageTally.promptTokens += prompt;
  usageTally.outputTokens += out;
  usageTally.thoughtsTokens += thoughts;
  usageTally.estUsd += estUsd;
  // Full per-call log — rides on assetMeta.cost so the UI can offer it as a
  // downloadable report instead of sending testers to the DevTools console.
  usageTally.calls.push({
    at: new Date().toISOString(),
    kind,
    ...(measured===null?{costUnknown:true}:{}),
    ...(extra.label ? { label: extra.label } : {}),
    model,
    ...(extra.requestedSize ? { requestedSize: extra.requestedSize } : {}),
    ...(extra.served ? { servedW: extra.served.w, servedH: extra.served.h } : {}),
    promptTokens: prompt,
    outputTokens: out,
    thoughtsTokens: thoughts,
    ...(extra.elapsedMs != null ? { elapsedMs: extra.elapsedMs } : {}),
    estUsd: Math.round(estUsd * 10000) / 10000
  });
}

// Decode probe: the served resolution is the ground truth of whether the API
// honored imageSize — billed tokens alone can't distinguish "0.5K ignored" from
// "0.5K honored but billed with overhead".
function imageDims(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('decode failed'));
    img.src = src;
  });
}

/**
 * Generate a single image. Returns { dataUrl, provider: 'gemini', model }.
 * - `model`: which image model to use (spec-driven; defaults to the legacy fallback).
 *   A model the key can't serve is remembered and transparently replaced by
 *   GEMINI_IMAGE_FALLBACK_MODEL — new model IDs never hard-break a key without access.
 * - `imageSize`: '1K'|'2K'|'4K' — forwarded only to 3.x models (2.5 rejects it).
 * - `referenceImageDataUrls` (or legacy singular `referenceImageDataUrl`): image-editing
 *   references that ride along as inlineData parts so the model redraws THAT character
 *   instead of imagining a new one (the identity anchor for sprite-sheet generation).
 */
export async function generateImage({
  prompt,
  aspectRatio = '1:1',
  timeoutMs = 45000,
  referenceImageDataUrl = null,
  referenceImageDataUrls = null,
  model = null,
  imageSize = null,
  label = null,
  admission,
  recover = false
}) {
  const t0 = performance.now(); // wall time per call (incl. retries + decode probe)

  const refs = referenceImageDataUrls || (referenceImageDataUrl ? [referenceImageDataUrl] : []);
  let contents = prompt;
  const refParts = [];
  for (const ref of refs) {
    const match = ref?.match(/^data:([^;]+);base64,(.*)$/s);
    if (match) refParts.push({ inlineData: { mimeType: match[1], data: match[2] } });
  }
  if (refParts.length) {
    contents = [{ parts: [{ text: prompt }, ...refParts] }];
    timeoutMs = Math.max(timeoutMs, 60000);
  }
  // 2K/4K renders are slower end to end — don't let the default budget clip them.
  if (imageSize && imageSize !== '1K') timeoutMs = Math.max(timeoutMs, 60000);

  const requested = model || GEMINI_IMAGE_FALLBACK_MODEL;
  let activeModel = unavailableImageModels.has(requested) ? GEMINI_IMAGE_FALLBACK_MODEL : requested;

  // 1. Server-Side Protected Gateway (Production & Preview)
  const useServerGateway = typeof window !== 'undefined' && (usesProtectedGateway() || (serverGenerateAvailable !== false && !localStorage.getItem('GEMINI_API_KEY')));
  if (useServerGateway) {
    try {
      const authHeaders = await getAuthHeader();
      const body={action:'image',prompt,aspectRatio,referenceImageDataUrls:refs,model:activeModel,imageSize,label};
      const checkpoint=await recoveryContext(authHeaders.Authorization,admission,recover);
      const saved=await readRecovery(checkpoint,body);
      if(saved&&typeof saved.dataUrl==='string'&&/^data:image\/[^;,]+;base64,[A-Za-z0-9+/]/i.test(saved.dataUrl)){
        if(usageTally)usageTally.calls.push({kind:'recovered',label,model:saved.model,estUsd:0,at:new Date().toISOString()});
        return {...saved,fromCheckpoint:true};
      }
      const serverRes = await fetchWithGameAdmission('/api/generate', {
        method: 'POST',headers:{'Content-Type':'application/json',...authHeaders},body:JSON.stringify(body)
      }, admission);
      const resData = await readGatewayJson(serverRes);
      if (resData) {
        const dataUrl = resData.dataUrl;
        if (typeof dataUrl !== 'string' || !/^data:image\/[^;,]+;base64,[A-Za-z0-9+/]/i.test(dataUrl)) {
          throw new ProviderError(generationFailureMessage('no-image'), 'no-image');
        }
        serverGenerateAvailable = true;
        let served = null;
        try { served = await imageDims(dataUrl); } catch { /* dimension probe is optional */ }
        recordUsage('image', resData.model || activeModel, resData.usage, {
          label,
          requestedSize: imageSize || null,
          served,
          elapsedMs: Math.round(performance.now() - t0)
        });
        const result={dataUrl,provider:'gemini',model:resData.model||activeModel,width:served?.w,height:served?.h};
        await writeRecovery(checkpoint,body,result);
        return result;
      }
    } catch (err) {
      if (usesProtectedGateway()) {
        const failure = toProviderError(err);
        recordFailure('image', {
          label, model: activeModel, failureKind: failure.kind, status: failure.status, elapsedMs: Math.round(performance.now() - t0),
          priorProviderAttempt: failure.priorProviderAttempt,
        });
        throw failure;
      }
      if (err instanceof ProviderError) throw err;
      if (!getGeminiKey()) throw toProviderError(err);
    }
  }

  // In production, execution must NEVER proceed to client-side SDK
  if (usesProtectedGateway()) {
    throw new ProviderError('Server generation endpoint is unavailable and client fallback is disabled in production.', 'network');
  }

  // 2. Client-Side SDK Fallback (Development Only)
  const ai = getClient();

  let response;
  // Generic last-resort for a 400 the specific detectors don't recognize: drop the
  // optional fields once and retry bare; only a SUCCESSFUL bare retry caches the
  // rejection (a network 400 must never permanently disable suppression/sizing).
  let strippedOptional = false;
  for (;;) {
    const sizeActive = !strippedOptional && imageSize && activeModel.startsWith('gemini-3') && !fieldRejected(activeModel, 'imageSize');
    // Thinking is billed by default on 3.x models — ask for none. Models that
    // can't disable it (e.g. pro) reject once, then the field is dropped.
    // thinkingLevel MINIMAL rides along since 2026-08-28: budget-0 alone was
    // accepted-but-ignored here too (cost reports kept showing billed thinking
    // tokens on image calls) — the same shape the text path fixed on 2026-08-05.
    const thinkActive = !strippedOptional && activeModel.startsWith('gemini-3') && !fieldRejected(activeModel, 'thinkingConfig');
    // Not every model honors every aspect ratio (e.g. the 2.5 fallback hard-rejects
    // an 8:1 sheet strip instead of silently ignoring it) — drop it and let the
    // model serve its default; callers that slice a grid already tolerate that.
    const aspectActive = !strippedOptional && aspectRatio && !fieldRejected(activeModel, 'aspectRatio');
    try {
      response = await withTimeout(
        ai.models.generateContent({
          model: activeModel,
          contents,
          config: {
            responseModalities: ['IMAGE'],
            imageConfig: { ...(aspectActive ? { aspectRatio } : {}), ...(sizeActive ? { imageSize } : {}) },
            ...(thinkActive ? { thinkingConfig: { thinkingBudget: 0 } } : {})
          }
        }),
        timeoutMs,
        'Gemini image generation'
      );
      if (strippedOptional) {
        // The bare retry worked, so the optional fields were the problem. Caching
        // all three over-caches at worst (loses suppression/sizing/ratio, never a
        // generation).
        rememberRejectedField(activeModel, 'thinkingConfig');
        rememberRejectedField(activeModel, 'imageSize');
        rememberRejectedField(activeModel, 'aspectRatio');
      }
      break;
    } catch (err) {
      if (thinkActive && isFieldRejectionError(err, 'thinkingConfig')) {
        rememberRejectedField(activeModel, 'thinkingConfig');
        continue;
      }
      if (sizeActive && isFieldRejectionError(err, 'imageSize')) {
        rememberRejectedField(activeModel, 'imageSize');
        continue;
      }
      if (aspectActive && isFieldRejectionError(err, 'aspectRatio')) {
        rememberRejectedField(activeModel, 'aspectRatio');
        continue;
      }
      if ((err?.status ?? err?.code) === 400 && (thinkActive || sizeActive || aspectActive)) {
        strippedOptional = true;
        continue;
      }
      if (activeModel !== GEMINI_IMAGE_FALLBACK_MODEL && isModelUnavailableError(err)) {
        console.warn(`[GeminiImage] Model "${activeModel}" unavailable for this key — falling back to ${GEMINI_IMAGE_FALLBACK_MODEL}.`);
        unavailableImageModels.add(activeModel);
        activeModel = GEMINI_IMAGE_FALLBACK_MODEL;
        strippedOptional = false;
        continue;
      }
      recordFailure('image', { label, model: activeModel, reason: err?.message?.slice(0, 120), elapsedMs: Math.round(performance.now() - t0) });
      throw toProviderError(err);
    }
  }

  const candidate = response?.candidates?.[0];
  const imagePart = candidate?.content?.parts?.find(p => p.inlineData?.data);
  if (!imagePart) {
    const finishReason = candidate?.finishReason || 'unknown';
    recordFailure('image', { label, model: activeModel, reason: `no-image:${finishReason}`, elapsedMs: Math.round(performance.now() - t0) });
    const kind = /safety/i.test(finishReason) ? 'safety' : 'no-image';
    throw new ProviderError(`Gemini returned no image (finishReason: ${finishReason}).`, kind);
  }

  const mimeType = imagePart.inlineData.mimeType || 'image/png';
  const dataUrl = `data:${mimeType};base64,${imagePart.inlineData.data}`;
  let served = null;
  try { served = await imageDims(dataUrl); } catch { /* dimension probe is optional */ }
  recordUsage('image', activeModel, response?.usageMetadata, {
    label,
    requestedSize: imageSize || null,
    served,
    elapsedMs: Math.round(performance.now() - t0)
  });
  return { dataUrl, provider: 'gemini', model: activeModel, width: served?.w, height: served?.h };
}

/**
 * Generate structured JSON with the text model. Returns the parsed object.
 * Pass `imageDataUrl` for vision calls (the QA reviewer) — the image rides along as an
 * inlineData part. Any failure surfaces as a ProviderError so callers can fall back.
 */
export async function generateJson({ prompt, responseSchema, imageDataUrl = null, timeoutMs = 12000, label = null, admission }) {
  const t0 = performance.now();

  // 1. Server-Side Protected Gateway
  const useServerGateway = typeof window !== 'undefined' && (usesProtectedGateway() || (serverGenerateAvailable !== false && !localStorage.getItem('GEMINI_API_KEY')));
  if (useServerGateway) {
    try {
      const authHeaders=await getAuthHeader();
      const body={action:'json',prompt,responseSchema,imageDataUrl,model:GEMINI_TEXT_MODEL,label};
      const checkpoint=await recoveryContext(authHeaders.Authorization,admission,label==='design'&&!imageDataUrl);
      const saved=await readRecovery(checkpoint,body);
      if(saved!=null){if(usageTally)usageTally.calls.push({kind:'recovered',label,model:GEMINI_TEXT_MODEL,estUsd:0,at:new Date().toISOString()});return saved;}
      const serverRes=await fetchWithGameAdmission('/api/generate',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders},body:JSON.stringify(body)},admission);
      const resData = await readGatewayJson(serverRes);
      if (resData) {
        if (resData.data == null) throw new ProviderError(generationFailureMessage('bad-output'), 'bad-output');
        serverGenerateAvailable = true;
        recordUsage('vision', resData.model || GEMINI_TEXT_MODEL, resData.usage, { label, elapsedMs: Math.round(performance.now() - t0) });
        await writeRecovery(checkpoint,body,resData.data);
        return resData.data;
      }
    } catch (err) {
      if (usesProtectedGateway()) {
        const failure = toProviderError(err);
        recordFailure('vision', {
          label, model: GEMINI_TEXT_MODEL, failureKind: failure.kind, status: failure.status, elapsedMs: Math.round(performance.now() - t0),
          priorProviderAttempt: failure.priorProviderAttempt,
        });
        throw failure;
      }
      if (err instanceof ProviderError) throw err;
      if (!getGeminiKey()) throw toProviderError(err);
    }
  }

  // In production, execution must NEVER proceed to client-side SDK
  if (usesProtectedGateway()) {
    throw new ProviderError('Server generation endpoint is unavailable and client fallback is disabled in production.', 'network');
  }

  // 2. Client-Side SDK Fallback (Development Only)
  const ai = getClient();

  let contents = prompt;
  if (imageDataUrl) {
    const match = imageDataUrl.match(/^data:([^;]+);base64,(.*)$/s);
    if (!match) throw new ProviderError('QA image is not a base64 data URL.', 'no-image');
    contents = [{
      parts: [
        { text: prompt },
        { inlineData: { mimeType: match[1], data: match[2] } }
      ]
    }];
    timeoutMs = Math.max(timeoutMs, 15000);
  }

  let response;
  // Hard-learned 2026-08-05: the rolling text alias rejected thinkingBudget:0 in a
  // shape the specific detector missed, and BOTH art direction and vision QA died
  // silently for a whole run (design: 'local', 0 vision calls, qa: null — while
  // image generation billed normally). Rule: the thinking field must NEVER take
  // this path down — retry ANY first failure without it, and cache the rejection
  // only when removing the field is what fixed the call.
  let failedWithThinking = false;
  for (;;) {
    const thinkActive = !failedWithThinking && !fieldRejected(GEMINI_TEXT_MODEL, 'thinkingConfig');
    try {
      response = await withTimeout(
        ai.models.generateContent({
          model: GEMINI_TEXT_MODEL,
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            // QA verdicts don't need reasoning depth — thinking tokens are billed.
            // Both knobs on purpose: budget 0 is the 2.5-era switch, and the live
            // report of 2026-08-05 proved the current alias ACCEPTS it while still
            // billing ~850 thinking tokens/call — thinkingLevel MINIMAL is the
            // 3.x-era switch. Models that reject the combo hit the defensive
            // retry below and run without the field.
            ...(thinkActive ? { thinkingConfig: { thinkingBudget: 0 } } : {})
          }
        }),
        timeoutMs,
        'Gemini structured call'
      );
      if (failedWithThinking) rememberRejectedField(GEMINI_TEXT_MODEL, 'thinkingConfig');
      break;
    } catch (err) {
      if (thinkActive) {
        failedWithThinking = true;
        continue;
      }
      recordFailure('vision', { label, model: GEMINI_TEXT_MODEL, reason: err?.message?.slice(0, 120), elapsedMs: Math.round(performance.now() - t0) });
      throw toProviderError(err);
    }
  }
  recordUsage('vision', GEMINI_TEXT_MODEL, response?.usageMetadata, { label, elapsedMs: Math.round(performance.now() - t0) });

  try {
    return JSON.parse(response.text);
  } catch {
    recordFailure('vision', { label, model: GEMINI_TEXT_MODEL, reason: 'unparseable-json', elapsedMs: Math.round(performance.now() - t0) });
    throw new ProviderError('Gemini structured call returned unparseable JSON.', 'no-image');
  }
}

/**
 * Diagnostic preflight check callable from the browser console or health checks.
 */
export async function checkGeminiConnection() {
  const t0 = performance.now();
  const key = getGeminiKey();
  if (!key) {
    return { ok: false, kind: 'no-key', message: 'No Gemini API key configured.' };
  }
  try {
    const res = await generateJson({
      prompt: 'Respond with JSON: {"status": "ok"}',
      responseSchema: { type: 'OBJECT', properties: { status: { type: 'STRING' } }, required: ['status'] },
      timeoutMs: 10000,
      label: 'diagnostic-check'
    });
    return {
      ok: res?.status === 'ok',
      latencyMs: Math.round(performance.now() - t0),
      model: GEMINI_TEXT_MODEL,
      keyMasked: key.length > 8 ? `${key.slice(0, 4)}...${key.slice(-4)}` : '****'
    };
  } catch (err) {
    return {
      ok: false,
      kind: err?.kind || 'unknown',
      message: err?.message || String(err),
      latencyMs: Math.round(performance.now() - t0)
    };
  }
}

if (typeof window !== 'undefined') {
  window.__PM_GEMINI_CHECK = async () => {
    console.log('%c[PlayMint] Running Gemini API Diagnostic Check...', 'color: #00E599; font-weight: bold;');
    const result = await checkGeminiConnection();
    console.table([result]);
    if (result.ok) {
      console.log('%c[PlayMint] Gemini connection OK!', 'color: #00E599; font-weight: bold;');
    } else {
      console.warn(`%c[PlayMint] Gemini diagnostic failed: [${result.kind}] ${result.message}`, 'color: #FF5555; font-weight: bold;');
    }
    return result;
  };
}

