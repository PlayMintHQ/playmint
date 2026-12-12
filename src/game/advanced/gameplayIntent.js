import {artHeaders} from './creationUsage.js';
// The unified beta uses the same server-side budget broker for gameplay intent
// and artwork. Guests may interpret a prompt without creating an account.
export async function requestGameplayIntent(prompt,mode,{fetchImpl=globalThis.fetch,run=globalThis.crypto.randomUUID(),artFamily,signal,cancelToken,timeoutMs=45000}={}){
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted || cancelToken?.cancelled)controller.abort();
  const timeout=setTimeout(abort,timeoutMs);
  const poll=cancelToken?setInterval(()=>{if(cancelToken.cancelled)abort();},200):null;
  let response;
  try{
    if(controller.signal.aborted)throw new Error('cancelled');
    response=await fetchImpl('/api/art',{
      method:'POST',credentials:'same-origin',headers:await artHeaders(),
      body:JSON.stringify({action:'gameplay',run,mode,prompt,artFamily}),signal:controller.signal
    });
    const result=await response.json();
    if(!response.ok)throw Object.assign(new Error(result.error || 'Le service d’analyse du gameplay est indisponible.'),{code:result.code});
    const requests=result.interpretation?.requests;
    if(!Array.isArray(requests) || requests.length>24 || !requests.every(item=>item && typeof item.kind==='string' && typeof item.value==='string' && typeof item.evidence==='string') || !Array.isArray(result.calls))
      throw Object.assign(new Error('La réponse d’analyse du gameplay est incomplète.'),{code:'gameplay_invalid_response'});
    return {interpretation:result.interpretation,calls:result.calls};
  }catch(cause){
    const cancelled=signal?.aborted || cancelToken?.cancelled;
    const reason=cancelled?'L’analyse du gameplay a été annulée.':controller.signal.aborted?'L’analyse du gameplay a pris trop de temps.':cause.message;
    throw Object.assign(new Error(reason+' Ton prompt est conservé. Aucune génération artistique n’a été lancée.'),{
      directorBlocked:true,code:cancelled?'gameplay_cancelled':cause.code || (response?'gameplay_interpretation_failed':'gameplay_interpretation_unavailable'),cause
    });
  }finally{
    clearTimeout(timeout);if(poll)clearInterval(poll);
    signal?.removeEventListener('abort',abort);
  }
}
