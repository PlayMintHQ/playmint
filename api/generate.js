import { isHybridStagingPreview } from '../server/environmentIsolation.js';
import { imageRequestConfig, stripOptionalConfig, assetLabel, blockedProviderResult } from '../src/game/assetPipeline/imageRequestPolicy.js';
// Server-Side Generation & Usage Protection Endpoint (October 2026 Milestone)
//
// WHAT THIS DOES:
// 1. Keeps GEMINI_API_KEY secure on the server (never compiled into public client bundles).
// 2. Enforces per-user generation limits and guest rate limits before hitting Gemini.
// 3. Validates prompt lengths, model whitelists, and schemas.
// 4. Proxies requests to Google Gemini via @google/genai and returns image data or structured JSON.

import { GoogleGenAI, ServiceTier } from '@google/genai';
import { classifyGenerationError, generationErrorStatus, generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';
import { cloudflareStagingSelected, geminiPaidAiIsPaused, respondPaidAiPaused, stagingCreationAllowed, usesStagingAdmissionOnly } from '../server/paidAiPolicy.js';
import { resolveAiIdentity } from '../server/aiIdentity.js';
import { containsGeneratedImage, GameAdmissionError, isGameAdmissionEnabled, respondGameAdmissionError, runGameAdmission } from '../server/gameAdmission.js';
import { recordProviderAttempt } from '../server/aiUsageLog.js';
import { AiBudgetError, budgetEnabled, budgetRpc, runBudgetedAttempt } from '../server/aiBudget.js';
import { geminiBudgetProfile, geminiBudgetSettlement, PRICED_TEXT_MODEL } from '../server/geminiBudgetPricing.js';
import { CF_IMAGE_MODEL, CF_TEXT_MODEL, prepareCloudflareRequest, executeCloudflareRequest, cloudflareSettlement } from '../server/cloudflareAi.js';

// Rate limiting in-memory store (sliding window, 24 hours)
// Map<identifier, { count: number, resetAt: number }>
const rateLimits = new Map();

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
let lastCleanup = Date.now();

function cleanExpiredLimits() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  for (const [key, record] of rateLimits.entries()) {
    if (now > record.resetAt) {
      rateLimits.delete(key);
    }
  }
}

// Limits per 24 hours:
// Guests: 25 API slot calls (approx. 2-3 full games)
// Authenticated Users: 200 API slot calls (approx. 20 full games)
// Budget counts IMAGE generations only (the paid calls). A full game is ~8-10
// image calls, so 25 = 2-3 games for a guest. Text/vision calls (art direction,
// cache matcher, vision QA, editor) are cheap and get their own, larger bucket so
// they can never starve the image budget. Both are env-overridable.
const envInt = (name, fallback) => {
  const n = parseInt(process.env[name] || '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const GUEST_DAILY_LIMIT = envInt('GUEST_DAILY_IMAGE_LIMIT', 25);
const AUTH_DAILY_LIMIT = envInt('AUTH_DAILY_IMAGE_LIMIT', 200);
const GUEST_DAILY_TEXT_LIMIT = envInt('GUEST_DAILY_TEXT_LIMIT', 150);
const AUTH_DAILY_TEXT_LIMIT = envInt('AUTH_DAILY_TEXT_LIMIT', 1000);
// Image prompts reach ~3.6k chars (the 10-pose sheet scaffold); a 2.5k cap made
// every animated-sheet request fail with a 400.
const MAX_PROMPT_CHARS = 16000;
const WINDOW_MS = 24 * 60 * 60 * 1000;

function checkRateLimitInMemory(identifier, limit) {
  cleanExpiredLimits();
  const now = Date.now();

  let record = rateLimits.get(identifier);
  if (!record || now > record.resetAt) {
    record = { count: 0, resetAt: now + WINDOW_MS };
    rateLimits.set(identifier, record);
  }

  record.count++;
  const remaining = Math.max(0, limit - record.count);
  const exceeded = record.count > limit;

  return { exceeded, limit, remaining, resetAt: record.resetAt, persistent: false };
}

async function checkRateLimit(identifier, limit) {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseKey) {
    try {
      const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/check_and_increment_rate_limit`, {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          p_identifier: identifier,
          p_limit: limit,
          p_window_seconds: Math.floor(WINDOW_MS / 1000)
        })
      });

      if (rpcRes.ok) {
        const data = await rpcRes.json();
        return {
          exceeded: Boolean(data.exceeded),
          limit: Number(data.limit),
          remaining: Number(data.remaining),
          resetAt: Number(data.reset_at) * 1000,
          persistent: true
        };
      }
    } catch {
      // Degrade gracefully to in-memory sliding window if Supabase RPC is unreachable
    }
  }

  return checkRateLimitInMemory(identifier, limit);
}

const ALLOWED_IMAGE_MODELS = new Set([
  'gemini-3.1-flash-lite-image',
  'gemini-3.1-flash-image',
  'gemini-3-pro-image',
  'gemini-nano-banana-2.1',
  'gemini-2.5-flash-image'
]);

const ALLOWED_TEXT_MODELS = new Set([
  'gemini-flash-latest'
]);
const BUDGET_IMAGE_SIZES = new Set(['0.5K', '1K', '2K', '4K']);
const BUDGET_INPUT_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

// Server-side only. Deliberately NOT falling back to a VITE_ variable: those are
// compiled into the public client bundle.
const getApiKey = () => (isHybridStagingPreview()?process.env.PLAYMINT_STAGING_GEMINI_API_KEY||'':process.env.GEMINI_API_KEY||'').trim();

let cachedClient = null;
let cachedKey = null;

function getServerClient() {
  const key = getApiKey();
  if (!key) throw new Error('GEMINI_API_KEY is not configured on the server.');
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new GoogleGenAI({ apiKey: key });
    cachedKey = key;
  }
  return cachedClient;
}

// Models differ in which optional fields they accept (imageSize on lite models,
// thinkingConfig on some tiers). A 400 INVALID_ARGUMENT is retried ONCE with the
// optional fields stripped instead of failing the slot.
async function generateWithOptionalFallback(ai, params, stripPaths, operation, authorize, admissionContext) {
  const profile = budgetEnabled() ? geminiBudgetProfile(params.model) : null;
  const dispatch = async (request, retry = false) => {
    const meta = { provider: 'gemini', operation, model: request.model, retry, slot: assetLabel(admissionContext.req?.body?.label) };
    const config = profile ? {
      ...request.config, maxOutputTokens: profile.maxOutputTokens, serviceTier: ServiceTier.STANDARD,
      ...(operation === 'json' ? { candidateCount: 1 } : {}),
      httpOptions: { retryOptions: { attempts: 1 } },
    } : request.config;
    return runGameAdmission({
      ...admissionContext, operation, hasArt: operation === 'image' ? containsGeneratedImage : null,
      invoke: () => runBudgetedAttempt({
        ...meta, ceiling: profile?.ceiling ?? null, authorize: retry ? null : authorize,
        settlement: (result) => geminiBudgetSettlement(result, request.model, operation === 'image'),
        invoke: async () => {
          try {
            const result = await ai.models.generateContent({ ...request, config });
            const blocked = blockedProviderResult(result);
            recordProviderAttempt({ ...meta, outcome: blocked?'failed':'succeeded', status: 200, ...(blocked?{failureKind:'safety'}:{}), usage: result?.usageMetadata });
            return result;
          } catch (err) {
            recordProviderAttempt({ ...meta, outcome: 'failed', status: generationErrorStatus(err), failureKind: classifyGenerationError(err) });
            throw err;
          }
        },
      }),
    });
  };
  try {
    return await dispatch(params);
  } catch (err) {
    if (classifyGenerationError(err) !== 'invalid-request' || generationErrorStatus(err) === 422) throw err;
    const config = stripOptionalConfig(params.config,stripPaths);
    if (!config) throw err; // Do not pay for an identical invalid request.
    try {
      return await dispatch({ ...params, config }, true);
    } catch (retryError) {
      if (retryError instanceof AiBudgetError || retryError instanceof GameAdmissionError) retryError.priorProviderAttempt = true;
      throw retryError;
    }
  }
}

function artworkFailure(res, { status, kind, action, model, finishReason, slot }) {
  const safeSlot=assetLabel(slot);
  console.warn('[AI generation] Provider request failed', { status, kind, action, model, ...(safeSlot?{slot:safeSlot}:{}), ...(finishReason ? { finishReason } : {}) });
  return res.status(status).json({ error: generationFailureMessage(kind), kind, ...(safeSlot?{slot:safeSlot}:{}) });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (geminiPaidAiIsPaused()) return respondPaidAiPaused(res);

  // 2. Validate Request Body
  const { action, prompt, model, aspectRatio, imageSize, referenceImageDataUrls, responseSchema, imageDataUrl } = req.body || {};

  if (!action || (action !== 'image' && action !== 'json')) {
    return res.status(400).json({ error: 'Invalid action. Must be "image" or "json".' });
  }

  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    return res.status(400).json({ error: 'Prompt is required and must be non-empty.' });
  }

  if (prompt.length > MAX_PROMPT_CHARS) {
    return res.status(400).json({ error: 'Prompt exceeds maximum length (16000 characters).' });
  }


  const identity = await resolveAiIdentity(req);
  if(isHybridStagingPreview()&&!stagingCreationAllowed(identity))return res.status(403).json({kind:'game-admission-unavailable',error:'Creation identity could not be verified.'});
  const { isAuth, userId, ip } = identity;
  const rateLimitKey = isAuth ? `user:${userId}` : `ip:${ip}`;
  const isImage = action === 'image';
  const bucketKey = isImage ? rateLimitKey : `text:${rateLimitKey}`;
  const bucketLimit = isImage
    ? (isAuth ? AUTH_DAILY_LIMIT : GUEST_DAILY_LIMIT)
    : (isAuth ? AUTH_DAILY_TEXT_LIMIT : GUEST_DAILY_TEXT_LIMIT);

  const authorize = async () => {
    const rateStatus = await checkRateLimit(bucketKey, bucketLimit);
    res.setHeader('X-RateLimit-Limit', rateStatus.limit);
    res.setHeader('X-RateLimit-Remaining', rateStatus.remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil(rateStatus.resetAt / 1000));
    return !rateStatus.exceeded;
  };
  const sendQuotaExceeded = () => res.status(429).json({
    error: isAuth
      ? 'Daily generation quota exceeded. Please return tomorrow.'
      : 'Guest generation limit reached. Sign in to create more games.',
    kind: 'quota',
    isAuth,
    remaining: 0
  });

  const enforcingBudget = budgetEnabled();
  const guarded = enforcingBudget || isGameAdmissionEnabled();
  if (!guarded && !(await authorize())) return sendQuotaExceeded();
  const authorizeBudgetedRequest = guarded && !(enforcingBudget && isGameAdmissionEnabled() && usesStagingAdmissionOnly()) ? authorize : null;
  const admissionContext = { req, res, identity };

  // 3. Process Action
  const useCloudflare=cloudflareStagingSelected();
  const activeModel = useCloudflare?(isImage?CF_IMAGE_MODEL:CF_TEXT_MODEL):isImage
    ? (ALLOWED_IMAGE_MODELS.has(model) ? model : 'gemini-3.1-flash-image')
    : (enforcingBudget ? PRICED_TEXT_MODEL : (ALLOWED_TEXT_MODELS.has(model) ? model : 'gemini-flash-latest'));
  try {
    if(useCloudflare){
      if(!enforcingBudget||!isGameAdmissionEnabled())throw new AiBudgetError('budget-unavailable');
      const request=prepareCloudflareRequest({action,prompt,aspectRatio,imageSize,referenceImageDataUrls,responseSchema,imageDataUrl});
      const meta={provider:'cloudflare',operation:action,model:activeModel,slot:assetLabel(req.body?.label)};
      const result=await runGameAdmission({...admissionContext,operation:action,hasArt:isImage?containsGeneratedImage:null,invoke:(validationRun)=>runBudgetedAttempt({...meta,validationRun,ceiling:request.ceiling,authorize:authorizeBudgetedRequest,settlement:cloudflareSettlement,invoke:async()=>{
        try{
          const answer=await executeCloudflareRequest(request);
          recordProviderAttempt({...meta,outcome:'succeeded',status:200,usage:answer.usageMetadata});
          return answer;
        }catch(error){
          recordProviderAttempt({...meta,outcome:'failed',status:generationErrorStatus(error),failureKind:classifyGenerationError(error)});
          throw error;
        }
      }})});
      if(result===null)return sendQuotaExceeded();
      if(isImage){
        if(!containsGeneratedImage(result))return artworkFailure(res,{status:500,kind:'no-image',action,model:activeModel,slot:req.body?.label});
        const image=result.candidates[0].content.parts[0].inlineData;
        // Provider success is not proof of successful gateway delivery. Log only
        // size and slot (never artwork, prompt, references or credentials).
        const payload={ok:true,dataUrl:'data:'+image.mimeType+';base64,'+image.data,model:activeModel,provider:'cloudflare',usage:result.usageMetadata};
        const bytes=Buffer.byteLength(JSON.stringify(payload));
        console.info('[Cloudflare artwork delivery]',{slot:meta.slot,bytes,withinLimit:bytes<=4200000});
        if(bytes>4200000)return artworkFailure(res,{status:502,kind:'response-size',action,model:activeModel,slot:req.body?.label});
        return res.status(200).json(payload);
      }
      return res.status(200).json({ok:true,data:JSON.parse(result.text),model:activeModel,provider:'cloudflare',usage:result.usageMetadata});
    }
    const ai = getServerClient();

    if (action === 'image') {
      if (enforcingBudget && imageSize != null && !BUDGET_IMAGE_SIZES.has(imageSize)) {
        return res.status(400).json({ kind: 'invalid-request', error: 'The requested image size is unavailable.' });
      }
      const refs = Array.isArray(referenceImageDataUrls) ? referenceImageDataUrls : [];
      let contents = prompt;
      const refParts = [];
      for (const ref of refs) {
        const match = typeof ref === 'string' && ref.match(/^data:([^;]+);base64,(.*)$/s);
        if (match) refParts.push({ inlineData: { mimeType: match[1], data: match[2] } });
      }
      if (enforcingBudget && refParts.some((part) => !BUDGET_INPUT_IMAGE_TYPES.has(part.inlineData.mimeType))) {
        return res.status(400).json({ kind: 'invalid-request', error: 'Reference images must be PNG, JPEG or WebP.' });
      }
      if (refParts.length) {
        contents = [{ parts: [{ text: prompt }, ...refParts] }];
      }

      const config = imageRequestConfig(activeModel,aspectRatio,imageSize);

      const result = await generateWithOptionalFallback(ai, {
        model: activeModel,
        contents,
        config
      }, ['imageSize', 'thinkingConfig'], action, authorizeBudgetedRequest, admissionContext);
      if (result === null) return sendQuotaExceeded();

      const candidate = result?.candidates?.[0];
      const imagePart = candidate?.content?.parts?.find(p => p.inlineData?.data);

      if (blockedProviderResult(result) || !imagePart || (isGameAdmissionEnabled() && !containsGeneratedImage(result))) {
        const finishReason = candidate?.finishReason || result?.promptFeedback?.blockReason || 'UNKNOWN';
        const kind = blockedProviderResult(result) ? 'safety' : 'no-image';
        return artworkFailure(res, { status: 500, kind, action, model: activeModel, slot: req.body?.label, finishReason: /^[A-Z_]{1,40}$/.test(finishReason) ? finishReason : 'UNKNOWN' });
      }

      const mimeType = imagePart.inlineData.mimeType || 'image/png';
      const dataUrl = `data:${mimeType};base64,${imagePart.inlineData.data}`;

      return res.status(200).json({
        ok: true,
        dataUrl,
        model: activeModel,
        usage: result.usageMetadata || null
      });
    }

    if (action === 'json') {
      let contents = prompt;
      if (imageDataUrl) {
        const match = typeof imageDataUrl === 'string' && imageDataUrl.match(/^data:([^;]+);base64,(.*)$/s);
        if (enforcingBudget && match && !BUDGET_INPUT_IMAGE_TYPES.has(match[1])) {
          return res.status(400).json({ kind: 'invalid-request', error: 'Reference images must be PNG, JPEG or WebP.' });
        }
        if (match) {
          contents = [{
            parts: [
              { text: prompt },
              { inlineData: { mimeType: match[1], data: match[2] } }
            ]
          }];
        }
      }

      const result = await generateWithOptionalFallback(ai, {
        model: activeModel,
        contents,
        config: {
          responseMimeType: 'application/json',
          ...(responseSchema ? { responseSchema } : {}),
          thinkingConfig: { thinkingBudget: 0 }
        }
      }, ['thinkingConfig'], action, authorizeBudgetedRequest, admissionContext);
      if (result === null) return sendQuotaExceeded();

      let parsed = null;
      try {
        parsed = JSON.parse(result.text || 'null');
      } catch {
        // Report missing and invalid text output in the same way below.
      }
      if (parsed == null) return artworkFailure(res, { status: 500, kind: 'bad-output', action, model: activeModel });

      return res.status(200).json({
        ok: true,
        data: parsed,
        model: activeModel,
        usage: result.usageMetadata || null
      });
    }
  } catch (err) {
    if (err instanceof GameAdmissionError) {
      // Do not tell a player their allowance is the cause when the operator has
      // suspended the provider. Read-only check only on a rejected admission.
      if(budgetEnabled()&&err.kind==='game-quota'){
        try{const r=await budgetRpc('ai_budget_report');if(r?.policy?.gemini_paused===true)return res.status(503).json({kind:'provider-paused',error:generationFailureMessage('provider-paused')});}catch{/* original admission error remains authoritative */}
      }
      return respondGameAdmissionError(res, err);
    }
    if (err instanceof AiBudgetError) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(err.status).json({
        kind: err.kind, error: err.message, ...(err.priorProviderAttempt && { priorProviderAttempt: true }),
      });
    }
    return artworkFailure(res, {
      status: generationErrorStatus(err) || 500,
      kind: classifyGenerationError(err), action, model: activeModel, slot: req.body?.label,
    });
  }
}
