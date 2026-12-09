// Server-side animation proxy (November 2026): PixelLab skeleton animation for Runner heroes.
//
// WHY: the Gemini image models cannot control near/far limb swaps in a side view, so a
// Runner hero's arms never alternate. PixelLab redraws the SAME hero (our static Gemini
// sprite) in a skeleton pose per frame, so arms and legs swap exactly as the pose table
// says. The browser computes the skeletons (src/game/assetPipeline/runCycle.js); this
// endpoint only holds the key, validates the payload and rate-limits.
//
// SECURITY: PIXELLAB_API_KEY is read from the server environment ONLY. It is never
// VITE_-prefixed and never sent to the client.
//
// One action per POST (each call is short, so no long-running function is needed):
//   estimate -> POST /estimate-skeleton            ({ image })              -> { keypoints }
//   start    -> POST /animate-with-skeleton-v3     (hero + skeletons)       -> { jobId }
//   poll     -> GET  /background-jobs/{id}                                  -> { status, images? }

import { isIsolatedEnvironment } from '../server/environmentIsolation.js';
import { paidAiIsPaused, respondPaidAiPaused, pixellabStagingConfigured, pixellabStagingCeiling, stagingCreationAllowed, issueStagingPollToken, readStagingPollToken } from '../server/paidAiPolicy.js';
import { recordProviderAttempt } from '../server/aiUsageLog.js';
import { classifyGenerationError } from '../src/game/assetPipeline/generationErrors.js';
import { resolveAiIdentity } from '../server/aiIdentity.js';
import { GameAdmissionError, isGameAdmissionEnabled, respondGameAdmissionError, runGameAdmission } from '../server/gameAdmission.js';
import { AiBudgetError, runBudgetedAttempt, budgetRpc } from '../server/aiBudget.js';

const API = 'https://api.pixellab.ai/v2';

const envInt = (name, fallback) => {
  const n = parseInt(process.env[name] || '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
// Animation jobs per 24h (counted on `start` only; one job = one hero's cycle).
const GUEST_DAILY_ANIM_LIMIT = envInt('GUEST_DAILY_ANIM_LIMIT', 4);
const AUTH_DAILY_ANIM_LIMIT = envInt('AUTH_DAILY_ANIM_LIMIT', 40);
const WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_IMAGE_B64 = 300 * 1024; // a 128x128 PNG is ~10-40KB

const rateLimits = new Map();
function checkInMemory(identifier, limit) {
  const now = Date.now();
  let rec = rateLimits.get(identifier);
  if (!rec || now > rec.resetAt) {
    rec = { count: 0, resetAt: now + WINDOW_MS };
    rateLimits.set(identifier, rec);
  }
  rec.count++;
  return { exceeded: rec.count > limit, limit, remaining: Math.max(0, limit - rec.count), resetAt: rec.resetAt };
}

async function checkRateLimit(identifier, limit) {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (supabaseUrl && supabaseKey) {
    try {
      const r = await fetch(`${supabaseUrl}/rest/v1/rpc/check_and_increment_rate_limit`, {
        method: 'POST',
        headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_identifier: identifier, p_limit: limit, p_window_seconds: Math.floor(WINDOW_MS / 1000) })
      });
      if (r.ok) {
        const d = await r.json();
        return { exceeded: Boolean(d.exceeded), limit: Number(d.limit), remaining: Number(d.remaining), resetAt: Number(d.reset_at) * 1000 };
      }
    } catch { /* fall through to the in-memory window */ }
  }
  return checkInMemory(identifier, limit);
}

const isJobId = (id) => typeof id === 'string' && /^[0-9a-fA-F-]{20,64}$/.test(id);
const isB64 = (s) => typeof s === 'string' && s.length > 0 && s.length <= MAX_IMAGE_B64 && /^[A-Za-z0-9+/=]+$/.test(s);
const LABELS = new Set(['NOSE', 'NECK', 'RIGHT SHOULDER', 'RIGHT ELBOW', 'RIGHT ARM', 'LEFT SHOULDER', 'LEFT ELBOW', 'LEFT ARM',
  'RIGHT HIP', 'RIGHT KNEE', 'RIGHT LEG', 'LEFT HIP', 'LEFT KNEE', 'LEFT LEG', 'RIGHT EYE', 'LEFT EYE', 'RIGHT EAR', 'LEFT EAR']);

// Accept only well-formed skeletons: 18 known labels, 0-1 coordinates, integer z.
function cleanSkeleton(frame) {
  if (!Array.isArray(frame) || frame.length !== 18) return null;
  const out = [];
  for (const k of frame) {
    if (!k || !LABELS.has(k.label)) return null;
    const x = Number(k.x), y = Number(k.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
    out.push({ x, y, label: k.label, z_index: Math.trunc(Number(k.z_index) || 0) });
  }
  return out;
}

async function pl(method, path, body, paidOperation = null) {
  const key = (process.env.PIXELLAB_API_KEY || '').trim();
  const meta = { provider: 'pixellab', operation: paidOperation };
  const startedAt=Date.now();
  const timing=outcome=>console.info(JSON.stringify({event:'playmint.pixellab.timing.v1',operation:paidOperation||'poll',route:paidOperation?path:'/background-jobs',elapsedMs:Date.now()-startedAt,outcome}));
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (err) {
    timing('network-error');
    if (paidOperation) recordProviderAttempt({ ...meta, outcome: 'failed', failureKind: 'network' });
    throw err;
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error body */ }
  if (paidOperation) {
    recordProviderAttempt({
      ...meta, outcome: res.ok ? 'succeeded' : 'failed', status: res.status, usage: data?.usage,
      failureKind: res.ok ? undefined : classifyGenerationError({ status: res.status }),
    });
  }
  timing(res.ok?(paidOperation?'delivered':String(data?.status||'ok').slice(0,24)):'http-'+res.status);
  return { status: res.status, data };
}

// Read-only provider diagnosis. Do not send balance, subscription or raw
// upstream data to guests. Only the coarse state goes to the staging client.
let balanceCache=null;
async function pixelLabBalance(){
 const now=Date.now();
 if(balanceCache&&now-balanceCache.at<60000)return balanceCache.state;
 let state='unknown',status=null,credits=null,generations=null,total=null,daily=null;
 try{
  const response=await fetch(API+'/balance',{headers:{Authorization:'Bearer '+(process.env.PIXELLAB_API_KEY||'').trim()},signal:AbortSignal.timeout(6000)});
  status=response.status;
  if(response.ok){
   const data=await response.json();
   const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
   credits=num(data?.credits?.usd??data?.usd);
   generations=num(data?.subscription?.generations);
   total=num(data?.subscription?.total);
   daily=num(data?.subscription?.daily_generations_remaining??data?.daily_generations_remaining);
   // The documented balance may omit daily free generations: it cannot
   // prove eligibility for a particular model or authorize paid spending.
   if(credits>0||generations>0||daily>0)state='reported-balance';
   else if(credits===0&&generations!==null&&generations<=0)state='reported-exhausted';
  }
 }catch{/* diagnostic failure must not change the original refusal */}
 console.info(JSON.stringify({event:'playmint.pixellab.balance.v1',status,state,credits,generations,total,daily}));
 balanceCache={at:now,state};
 return state;
}
function upstreamError(res, status, data) {
  if (status === 402) return res.status(503).json({ error: 'PixelLab reports insufficient credits.', kind: 'billing', provider:'pixellab', providerStatus:402 });
  if (status === 401) return res.status(503).json({ error: 'Animation provider key rejected.', kind: 'unconfigured' });
  if (status === 429) return res.status(429).json({ error: 'Animation provider is busy, try again shortly.', kind: 'busy' });
  const detail=typeof data?.detail==='string'?data.detail:JSON.stringify(data?.detail||'');
  if(/moderation|safety|content policy|policy violation/i.test(detail))return res.status(422).json({error:'PixelLab declined this artwork request.',kind:'safety'});
  return res.status(502).json({error:'PixelLab provider error ('+status+').',kind:status===422||status===400?'invalid-request':'upstream'});
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { action } = req.body || {};
  const staging=pixellabStagingConfigured();
  if (!staging && (isIsolatedEnvironment() || ((action === 'estimate' || action === 'start') && paidAiIsPaused()))) return respondPaidAiPaused(res);
  // Guest or authenticated staging creation is metered; polling requires a signed job token.
  let tester=null;
  if(staging){
    res.setHeader('Cache-Control','no-store');
    tester=await resolveAiIdentity(req);
    if(!stagingCreationAllowed(tester)||!isGameAdmissionEnabled())return res.status(403).json({kind:'game-admission-unavailable',error:'Creation identity could not be verified.'});
  }
  // Retain full conservative reservation on unknown/failed upstream usage;
  // no invented conversion from generation units to dollars.
  const stagingSettlement=(r)=>({p_outcome:r?.status===200?'succeeded':'failed',p_estimate:null,p_failure_kind:r?.status===200?null:classifyGenerationError({status:r?.status})});

  if (!(process.env.PIXELLAB_API_KEY || '').trim()) {
    return res.status(503).json({ error: 'PIXELLAB_API_KEY is not configured on the server.', kind: 'unconfigured' });
  }
  try {
    if(action==='provider-status'){
      if(!staging)return respondPaidAiPaused(res);
      // Same staging identity guard as creation; no account details are exposed.
      return res.status(200).json({provider:'pixellab',balance:await pixelLabBalance()});
    }
    // New staging-only sprite and text-animation routes. Both use the same
    // persistent admission and budget ledger as the existing providers.
    if (action === 'sprite' || action === 'text-start') {
      if(!staging)return respondPaidAiPaused(res);
      const sprite=action==='sprite';
      const {description,view,firstFrame,motion,frameCount,seed}=req.body;
      const motions={run:'Run in place through a complete natural running cycle, stable camera and anchor.',jump:'Jump in place, takeoff, airborne pose and landing; keep the same actor.',walk:'Walk in place through a complete natural locomotion cycle, alternating feet or species-appropriate limbs with clearly distinct stride phases; stable camera, foot anchor, same actor and equipment.',attack:'Perform one readable stylized game attack in place using only the existing character and equipment: distinctly wind up, extend or strike, then recover to the original stance. Keep the same character, camera and foot anchor.',hurt:'Brief stylized recoil and recovery, preserving the original character.'};
      if(sprite&&(typeof description!=='string'||!description.trim()||description.length>4000||!['side','topdown'].includes(view)))return res.status(400).json({kind:'invalid-request',error:'Invalid sprite description or view.'});
      if(!sprite&&(!isB64(firstFrame)||!Object.hasOwn(motions,motion)||![4,8].includes(frameCount)))return res.status(400).json({kind:'invalid-request',error:'Invalid animation request.'});
      const operation=sprite?'image':'start',model=sprite?'create-image-pixflux':'animate-with-text-v3';
      const payload=sprite?{description:description.trim(),image_size:{width:128,height:128},view:view==='side'?'side':'high top-down',direction:'east',no_background:true,seed:0}:{first_frame:{type:'base64',base64:firstFrame,format:'png'},action:motions[motion],frame_count:frameCount,no_background:true,seed:0,enhance_prompt:false};
      const ceiling=sprite?15000:45000;
      const spriteBytes=r=>{
       const encoded=r?.data?.image?.base64;
       if(typeof encoded!=='string')return null;
       const bare=encoded.replace(/^data:image\/png;base64,/,'');
       if(!isB64(bare))return null;
       const header=Buffer.from(bare.slice(0,40),'base64');
       return header.length>=24&&header.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&header.toString('ascii',12,16)==='IHDR'&&header.readUInt32BE(16)===128&&header.readUInt32BE(20)===128?bare:null;
      };
      const accepted=r=>sprite?r?.status===200&&!!spriteBytes(r):[200,202].includes(r?.status)&&isJobId(r.data?.background_job_id);
      const r=await runGameAdmission({req,res,identity:tester,operation,hasArt:accepted,invoke:validationRun=>runBudgetedAttempt({validationRun,provider:'pixellab',operation:'start',model,ceiling,
       settlement:r=>{const u=r?.data?.usage;const estimate=sprite&&accepted(r)&&u?.type==='usd'&&typeof u.usd==='number'&&Number.isFinite(u.usd)&&u.usd>=0&&u.usd<=ceiling/1e6?Math.ceil(u.usd*1e6):null;return {p_outcome:accepted(r)?'succeeded':'failed',p_estimate:estimate,p_failure_kind:accepted(r)?null:classifyGenerationError({status:r?.status})};},
       invoke:async attemptId=>({...await pl('POST','/'+model,payload,operation),budgetAttemptId:attemptId})
      })});
      if(!accepted(r)){
        if(r?.status===402)await pixelLabBalance();
        return upstreamError(res,r?.status||502,r?.data);
      }
      if(sprite)return res.status(200).json({image:spriteBytes(r),usage:r.data.usage||null,model});
      return res.status(200).json({jobId:r.data.background_job_id,pollToken:issueStagingPollToken(r.data.background_job_id,tester,process.env,Date.now(),r.budgetAttemptId),status:'processing'});
    }

    if (action === 'estimate') {
      const { image } = req.body;
      if (!isB64(image)) return res.status(400).json({ error: 'image must be a small base64 PNG.' });
      const r = await runGameAdmission({
        req, res, operation: action, identity: tester || (isGameAdmissionEnabled() ? await resolveAiIdentity(req) : null),
        invoke: (validationRun) => runBudgetedAttempt({
          validationRun: staging?validationRun:undefined, provider: 'pixellab', operation: action, model: 'estimate-skeleton', ceiling: staging?pixellabStagingCeiling(action):null,
          ...(staging?{settlement:stagingSettlement}:{}),
          invoke: () => pl('POST', '/estimate-skeleton', { image: { type: 'base64', base64: image, format: 'png' } }, action),
        }),
      });
      if (r.status !== 200) return upstreamError(res, r.status, r.data);
      return res.status(200).json({ keypoints: r.data.keypoints, usage: r.data.usage || null });
    }

    if (action === 'start') {
      const { description, firstFrame, firstKeypoints, keypoints, seed } = req.body;
      if (!isB64(firstFrame)) return res.status(400).json({ error: 'firstFrame must be a small base64 PNG.' });
      if (typeof description !== 'string' || !description.trim() || description.length > 300) {
        return res.status(400).json({ error: 'description is required (max 300 chars).' });
      }
      const first = cleanSkeleton(firstKeypoints);
      if (!first) return res.status(400).json({ error: 'firstKeypoints invalid.' });
      if (!Array.isArray(keypoints) || (staging&&keypoints.length!==10) || keypoints.length < 3 || keypoints.length > 12) {
        return res.status(400).json({ error: 'keypoints must be 3-12 skeleton frames.' });
      }
      const frames = keypoints.map(cleanSkeleton);
      if (frames.some((f) => !f)) return res.status(400).json({ error: 'keypoints contain an invalid skeleton.' });

      const id = tester || await resolveAiIdentity(req);
      const limit = id.isAuth ? AUTH_DAILY_ANIM_LIMIT : GUEST_DAILY_ANIM_LIMIT;
      const authorize = async () => {
        const rl = await checkRateLimit(`anim:${id.isAuth ? `user:${id.userId}` : `ip:${id.ip}`}`, limit);
        res.setHeader('X-RateLimit-Limit', rl.limit);
        res.setHeader('X-RateLimit-Remaining', rl.remaining);
        return !rl.exceeded;
      };
      const r = await runGameAdmission({
        req, res, identity: id, operation: action, hasArt: (result) => result?.status === 200 && isJobId(result.data?.background_job_id),
        invoke: (validationRun) => runBudgetedAttempt({
          validationRun: staging?validationRun:undefined, provider: 'pixellab', operation: action, model: 'animate-with-skeleton-v3', ceiling: staging?pixellabStagingCeiling(action,frames.length):null, authorize,
          ...(staging?{settlement:stagingSettlement}:{}),
          invoke: () => pl('POST', '/animate-with-skeleton-v3', {
            description: description.trim(),
            action: 'run',
            direction: 'east',
            view: 'side',
            first_frame: { type: 'base64', base64: firstFrame, format: 'png' },
            first_frame_keypoints: first,
            keypoints: frames,
            no_background: true,
            seed: Number.isInteger(seed) && seed >= 0 ? seed : 0,
          }, action),
        }),
      });
      if (r === null) {
        return res.status(429).json({
          error: id.isAuth ? 'Daily animation quota exceeded.' : 'Guest animation limit reached. Sign in to create more games.',
          kind: 'quota', isAuth: id.isAuth
        });
      }

      if (r.status !== 200) return upstreamError(res, r.status, r.data);
      if (isGameAdmissionEnabled() && !isJobId(r.data?.background_job_id)) {
        return res.status(502).json({ error: 'No animation job was returned.', kind: 'bad-output' });
      }
      return res.status(200).json({ jobId: r.data.background_job_id, status: r.data.status || 'processing', ...(staging?{pollToken:issueStagingPollToken(r.data.background_job_id,tester)}:{}) });
    }

    if (action === 'poll') {
      const { jobId, pollToken } = req.body;
      if (!isJobId(jobId)) return res.status(400).json({ error: 'jobId invalid.' });
      const receipt=staging?readStagingPollToken(pollToken,jobId,tester):null;
      if(staging&&!receipt)return res.status(403).json({kind:'game-admission-unavailable',error:'Animation job authorization failed.'});
      const r = await pl('GET', `/background-jobs/${jobId}`);
      if (r.status !== 200) return upstreamError(res, r.status, r.data);
      const status = r.data?.status;
      if (status === 'completed') {
        const imgs = r.data?.last_response?.images || [];
        const images = imgs.map((im) => (typeof im === 'string' ? im : im?.base64)).filter(Boolean);
        const usage = r.data?.usage || r.data?.last_response?.usage || null;
        // Only a signed staging receipt and an upstream USD report can reconcile
        // this job. Duplicate polls are idempotent. Missing prices keep the hold.
        if(receipt?.attemptId&&usage?.type==='usd'&&typeof usage.usd==='number'&&Number.isFinite(usage.usd)&&usage.usd>=0&&usage.usd<=1e6){
          try{
            const settled=await budgetRpc('ai_budget_transition',{p_id:receipt.attemptId,p_action:'reconcile',p_outcome:'succeeded',p_estimate:Math.ceil(usage.usd*1e6),p_usage:{type:'usd',usd:usage.usd},p_reference:'PixelLab completed job '+jobId},'staging-validation');
            if(!['settled','duplicate'].includes(settled))console.warn('[AI budget] PixelLab completion needs reconciliation');
          }catch{console.warn('[AI budget] PixelLab completion needs reconciliation');}
        }
        return res.status(200).json({ status, images, usage });
      }
      if (status === 'failed') {
        const detail = r.data?.last_response?.detail;
        return res.status(200).json({ status, error: typeof detail === 'string' ? detail.slice(0, 300) : 'animation failed' });
      }
      return res.status(200).json({ status: status || 'processing' });
    }

    return res.status(400).json({ error: 'Invalid action. Use "estimate", "start" or "poll".' });
  } catch (err) {
    if (err instanceof GameAdmissionError) return respondGameAdmissionError(res, err);
    if (err instanceof AiBudgetError) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(err.status).json({ kind: err.kind, error: err.message });
    }
    return res.status(502).json({ error: `Animation proxy failed: ${err?.message || err}`, kind: 'upstream' });
  }
}
