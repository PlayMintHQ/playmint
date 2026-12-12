import {accountArt} from '../server/creationAccounting.js';
import process from 'node:process';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {providerBackend,providerSettings,providerRoutes,betaCallSettings} from '../server/artProviders.js';
import {createArtBroker,guestKey} from '../server/artBroker.js';
import {artworkCacheScope} from '../server/geminiReuse.js';
import {referencesEnabled,referenceUser,referenceEntitlement,referenceOwner,createReferenceService} from '../server/promptReferences.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const paused=()=>res.status(403).json({error:'AI artwork is awaiting beta activation. Your description is kept.'});
  if(!betaBranch(process.env))return paused();
  // Read-only deployment probe. It never signs a ticket or invokes an AI service.
  if(req.method==='GET' && req.query?.status==='1'){
    try{
      const ledger=betaStorage(process.env);
      const wallet=await ledger.readWallet();
      const policy=providerSettings(process.env);
      const paid=process.env.PM_ART_PAID_APPROVED==='1' && !/^(1|true)$/i.test(process.env.PLAYMINT_PAID_AI_DISABLED || '');
      const limits=[process.env.PM_ART_RUN_LIMIT_MICROUSD,process.env.PM_ART_GUEST_DAY_LIMIT_MICROUSD].map(Number);
      if(process.env.PM_ART_BROKER_ENABLED!=='1')return res.status(200).json({state:'prepared'});
      const available=Number(wallet.approved_micro)-Number(wallet.held_micro);
      const planCeiling=providerBackend(process.env,policy).ceiling('gemini','plan');
      if(!wallet.gemini_uncapped && (!paid || !limits.every(n=>Number.isSafeInteger(n) && n>=planCeiling) || available<planCeiling))
        return res.status(200).json({state:'awaiting-budget',exactCache:true});
      providerRoutes(betaCallSettings(policy),{subject:'background',style:'pixel art',mode:'platformer',slot:'background_far'},{});
      return res.status(200).json({state:'configured',provider:'gemini',exactCache:true,budgetMode:wallet.gemini_uncapped?'uncapped':'capped'});
    }catch(error){
      return res.status(503).json({state:error.message.includes('provider')?'provider-unavailable':'ledger-unavailable'});
    }
  }
  if(process.env.PM_ART_BROKER_ENABLED!=='1')return paused();
  if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
  let origin;
  try{origin=new URL(req.headers.origin);}catch{/* invalid */}
  if(origin?.protocol!=='https:' || origin.host!==req.headers.host || !/^application\/json\b/.test(req.headers['content-type']||''))return res.status(403).json({error:'Open the creator to request artwork.'});
  try{
    if(JSON.stringify(req.body || {}).length>16000)return res.status(413).json({error:'Artwork request too large.'});
    const storage=betaStorage(process.env),settings=providerSettings(process.env),secret=storage.ticketSecret;
    const providers=providerBackend(process.env,settings,{meteredText:true});
    let referenceService,owner;
    const user=req.headers.authorization?await referenceUser(req,process.env):null;
    if(user)owner=referenceOwner(secret,user.id);
    if(req.body?.referenceToken){
      if(!referencesEnabled(process.env))return res.status(403).json({error:'Les références sont en préparation. Ton prompt est conservé.'});
      if(!referenceEntitlement(user).eligible)return res.status(403).json({error:'Un compte Founder, Creator ou Premium actif est nécessaire pour utiliser ces références.'});
      referenceService=createReferenceService({storage,providers});
      // Check ownership and expiry on render requests too; the UI is never an entitlement gate.
      await referenceService.resolve(req.body.referenceToken,owner,req.body.mode);
    }
    const cacheScope=artworkCacheScope(secret,owner,req.headers['x-pm-art-cache']);

    const ip=req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'guest';
    const guest=owner || guestKey(secret,String(ip).split(',')[0]);
    const value=await accountArt({body:req.body,guest,user,storage,execute:metered=>{
      const broker=createArtBroker({secret,settings,callSettings:betaCallSettings(settings),storage:metered,providers,referenceService,cacheScope});
      return broker(req.body,guest);
    }});
    return res.status(200).json(value);
  }catch(error){
    const status=[400,401,402,403,409,413,422,429,503,504].includes(error.status)?error.status:502;
    const showReason=error.referenceError || (status===402 && error.unbilledRefusal) || [403,409,422,429].includes(status);
    return res.status(status).json({error:showReason?error.message:'Artwork generation could not complete. Your description is kept.',
      ...(['art_request_claimed','art_reservation_denied','art_cache_miss','art_plan_unsupported','art_plan_incomplete','art_visual_retryable','art_boss_recovery'].includes(error.code)?{code:error.code}:{}),
      ...(['art_visual_retryable','art_boss_recovery'].includes(error.code) && Array.isArray(error.artCalls)?{calls:error.artCalls}:{}),
      ...(['art_plan_unsupported','art_plan_incomplete'].includes(error.code) && error.artPlanDiagnostic?{diagnostic:error.artPlanDiagnostic}:{})});
  }
}

