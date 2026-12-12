import {artworkCacheSession} from './cacheSession.js';
const waiting=new Map();
export async function artHeaders(){
  const headers={'Content-Type':'application/json','x-pm-art-cache':artworkCacheSession()};
  const {getSupabase}=await import('../../auth/supabaseClient.js');
  const client=await getSupabase();
  const session=client && (await client.auth.getSession()).data?.session;
  if(session?.access_token)headers.Authorization='Bearer '+session.access_token;
  return headers;
}
export function expectFirstFrame(run,event='played'){if(run)waiting.set(run,event);}
export async function creationOutcome(run,action){
  if(!run)return;
  if(action==='played'){action=waiting.get(run);if(!action)return;}
  waiting.delete(run);
  for(let attempt=0;attempt<3;attempt++){
    try{
      const res=await fetch('/api/art',{method:'POST',headers:await artHeaders(),
        body:JSON.stringify({run,action}),signal:AbortSignal.timeout(6000),keepalive:true});
      if(res.ok || (res.status<500 && res.status!==409))return;
    }catch{/* Retry the same idempotent acknowledgment. */}
    await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
  }
}
