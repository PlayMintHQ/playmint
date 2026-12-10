import process from 'node:process';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {providerBackend,providerSettings} from '../server/artProviders.js';
import {createArtBroker,guestKey} from '../server/artBroker.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if(!betaBranch(process.env) || process.env.PM_ART_BROKER_ENABLED!=='1')return res.status(403).json({error:'AI artwork is awaiting beta activation. Your description is kept.'});
  if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
  let origin;
  try{origin=new URL(req.headers.origin);}catch{/* invalid */}
  if(origin?.protocol!=='https:' || origin.host!==req.headers.host || !/^application\/json\b/.test(req.headers['content-type']||''))return res.status(403).json({error:'Open the creator to request artwork.'});
  try{
    if(JSON.stringify(req.body || {}).length>16000)return res.status(413).json({error:'Artwork request too large.'});
    const storage=betaStorage(process.env),settings=providerSettings(process.env),secret=process.env.PM_ART_STAGING_SERVICE_KEY;
    const broker=createArtBroker({secret,settings,storage,providers:providerBackend(process.env,settings)});
    const ip=req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'guest';
    return res.status(200).json(await broker(req.body,guestKey(secret,String(ip).split(',')[0])));
  }catch(error){
    const status=[400,403,413,422,503,504].includes(error.status)?error.status:502;
    return res.status(status).json({error:[403,422].includes(status)?error.message:'Artwork generation could not complete. Your description is kept.'});
  }
}

