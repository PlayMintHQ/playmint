import process from 'node:process';
import {Buffer} from 'node:buffer';
import {betaStorage} from '../server/artLedger.js';
import {providerBackend,providerSettings} from '../server/artProviders.js';
import {REFERENCE_LIMITS,referencesEnabled,referenceEntitlement,referenceUser,createReferenceService} from '../server/promptReferences.js';

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vary','Authorization');
  if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Use GET or POST.'});
  const comingSoon={state:'coming-soon',eligible:false,plan:null,limits:REFERENCE_LIMITS,
    message:'Bientôt disponible. Les images et documents de référence sont en préparation.'};
  if(!referencesEnabled(process.env))return res.status(req.method==='GET'?200:503).json(req.method==='GET'?comingSoon:{error:comingSoon.message});
  try{
    if(req.method==='POST'){
      let origin;try{origin=new URL(req.headers.origin);}catch{/* invalid */}
      if(origin?.protocol!=='https:' || origin.host!==req.headers.host || !/^application\/json\b/.test(req.headers['content-type'] || ''))
        return res.status(403).json({error:'Ouvre le créateur pour joindre tes références.'});
      if(Buffer.byteLength(JSON.stringify(req.body || {}),'utf8')>3*1024*1024)return res.status(413).json({error:'Références trop volumineuses : 2 Mio maximum au total.'});
    }
    const user=await referenceUser(req,process.env);
    const entitlement=referenceEntitlement(user);
    if(req.method==='GET')return res.status(200).json({state:entitlement.eligible?'ready':'locked',...entitlement,limits:REFERENCE_LIMITS,
      message:entitlement.eligible?'Les références utilisent le budget IA de préproduction, dans les limites autorisées.':
        'Les images et documents de référence sont inclus dès Founder, dans les limites de l’offre. Connecte-toi avec un compte éligible.'});
    if(!entitlement.eligible)return res.status(user?403:401).json({error:user?'Un compte Founder, Creator ou Premium actif est nécessaire.':'Connecte-toi pour joindre des références.'});
    const storage=betaStorage(process.env),settings=providerSettings(process.env);
    if(!settings.gemini)return res.status(503).json({error:comingSoon.message});
    await storage.cleanupReferences?.();
    const service=createReferenceService({storage,providers:providerBackend(process.env,settings)});
    return res.status(200).json(await service.analyze(req.body,user));
  }catch(error){
    const status=[400,401,402,403,409,413,422,503,504].includes(error.status)?error.status:502;
    return res.status(status).json({error:error.referenceError || error.code==='art_reservation_denied'?error.message:
      'L’analyse n’a pas pu aboutir. Tes fichiers et ton prompt sont conservés dans le formulaire.'});
  }
}
