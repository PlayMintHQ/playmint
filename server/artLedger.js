import {Buffer} from 'node:buffer';

const disabled=(message='Generation is awaiting a preproduction budget and provider authorization.')=>Object.assign(Error(message),{status:403});
export const betaBranch=env=>env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='integration/playmint-unified-engine';
// Use the existing Preview credential only if its project and role are explicitly
// identifiable. Supabase authenticates it. Never send an unbound shared secret.
function existingStagingKey(env,url){
  if(!betaBranch(env) || url!=='https://fcvohqfyoxdwunqdsthc.supabase.co')return;
  const token=env.SUPABASE_SERVICE_ROLE_KEY;
  if(!token || token.split('.').length!==3)return;
  try{
    const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
    if(claims.role==='service_role' && claims.ref==='fcvohqfyoxdwunqdsthc')return token;
  }catch{/* An opaque credential requires the dedicated staging variable. */}
}
export function betaStorage(env) {
  const url=env.PM_ART_STAGING_DB_URL || '';
  const key=env.PM_ART_STAGING_SERVICE_KEY || existingStagingKey(env,url);
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) || url.includes('pxtpktbykarmrigrvkth') || !key || key.length<32)
    throw disabled('The isolated artwork ledger is unavailable.');
  const headers={apikey:key,'Content-Type':'application/json'};
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  async function rest(path,options={}) {
    const res=await fetch(url+'/rest/v1/'+path,{...options,redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{...headers,...options.headers}});
    if(!res.ok)throw Object.assign(Error('Artwork ledger unavailable.'),{status:503});
    return res.status===204 || res.headers.get('content-length')==='0'?null:res.text().then(text=>text?JSON.parse(text):null);
  }
  const rpc=(name,body)=>rest('rpc/'+name,{method:'POST',body:JSON.stringify(body)});
  async function readWallet(){
    const [row]=await rest('pm_art_wallet?singleton=eq.true&select=approved_micro,held_micro,gemini_uncapped');
    if(!row)throw disabled('The isolated artwork ledger is unavailable.');
    return row;
  }
  return {
    ticketSecret:key,
    creationEvent:(k,who,event,details)=>rpc('pm_creation_event',{k,who,event,details}),
    searchScoped:async(words,game_mode,family,scope_key,camera)=>(await rpc('pm_art_scoped_candidates',{words,game_mode,family,scope_key,camera:camera || null})).map(row=>row.asset),
    readWallet,
    search:async(words,game_mode)=>(await rpc('pm_art_candidates',{words,game_mode})).map(row=>row.asset),
    claim:(k,worker)=>rpc('pm_art_claim',{k,worker}),
    release:(k,worker)=>rpc('pm_art_release',{k,worker}),
    get:async id=>(await rest('pm_art_catalog?id=eq.'+id+'&select=payload'))[0]?.payload,
    put:(id,payload)=>rest('pm_art_catalog?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id,payload})}),
    // Ciphertext is unusable once expired. Wipe a bounded batch on subsequent
    // reference activity; this uses existing UPDATE rights, never public reads.
    cleanupReferences:async()=>{
      const expired=await rest('pm_art_catalog?select=id&payload->>kind=eq.private-reference-v1&payload->>expiresAt=lt.'+Date.now()+'&limit=20');
      for(const row of expired)await rest('pm_art_catalog?id=eq.'+row.id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({payload:{kind:'expired-reference'}})});
    },
    reserve:async ({id,run,guest,ceiling,route})=>{
      const limit=name=>{const value=Number(env[name]);return Number.isSafeInteger(value)&&value>0?Math.min(value,5_000_000):0;};
      if((env.PM_ART_PAID_APPROVED!=='1' || /^(1|true)$/i.test(env.PLAYMINT_PAID_AI_DISABLED || '')) && !(await readWallet()).gemini_uncapped)throw disabled();
      if(!await rpc(route==='gemini:reference-analysis'?'pm_reference_hold':'pm_art_hold',{k:id,run,visitor:guest,amount:ceiling,route,run_limit:limit('PM_ART_RUN_LIMIT_MICROUSD'),day_limit:limit('PM_ART_GUEST_DAY_LIMIT_MICROUSD')})){
        const wallet=await readWallet();
        if(wallet.gemini_uncapped)throw Object.assign(Error('This Gemini operation has already been submitted or its route is invalid. Reopen the creation to resume.'),{status:409,code:'art_request_claimed'});
        const available=Math.max(0,Number(wallet.approved_micro)-Number(wallet.held_micro));
        const usd=micro=>'$'+(micro/1_000_000).toFixed(6);
        const message=available<ceiling
          ? 'The preview has '+usd(available)+' available. This step requires a temporary budget reservation of '+usd(ceiling)+'.'
          : 'The preview could not reserve '+usd(ceiling)+' for this step under its current generation limits.';
        throw Object.assign(disabled(message),{code:'art_reservation_denied',capacity:true});
      }
    },
    settle:(id,actual,receipts,outcome)=>receipts ? rpc('pm_art_settle_receipts',{k:id,amount:actual,receipts_in:receipts,outcome}) : rpc('pm_art_settle',{k:id,actual})
  };
}

