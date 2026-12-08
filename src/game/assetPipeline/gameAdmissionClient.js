// Run identity is ephemeral. The server owns identity, usage and release.
const RUN_HEADER = 'X-PlayMint-Game-Run';

export async function withGameAdmission(admission, operation) {
  if (admission !== undefined) return operation(admission);
  const run = { id: null, authorization: undefined, closeHeaders: null };
  try {
    return await operation(run);
  } finally {
    if (run.closeHeaders) {
      try {
        await fetch('/api/game-admission', {
          method: 'POST', headers: run.closeHeaders, keepalive: true, signal: AbortSignal.timeout(1500),
        });
      } catch {
        // An undelivered close is covered by the server's short lease.
      }
    }
  }
}

export function fetchWithGameAdmission(url, options, admission) {
  return withGameAdmission(admission, async (run) => {
    if (!run) return fetch(url, options);
    run.id ??= globalThis.crypto?.randomUUID?.();
    if (!run.id) return fetch(url, options);
    // Use one identity even if another tab signs in or out mid-creation.
    if (run.authorization === undefined) run.authorization = options.headers?.Authorization || null;
    const headers = { ...options.headers, [RUN_HEADER]: run.id };
    if (run.authorization) headers.Authorization = run.authorization;
    else delete headers.Authorization;
    const response = await fetch(url, { ...options, headers });
    if (response.headers.get('X-PlayMint-Admission') === 'tracked' && !run.closeHeaders) {
      run.closeHeaders = { [RUN_HEADER]: run.id, ...(run.authorization && { Authorization: run.authorization }) };
    }
    return response;
  });
}


// Read the session once for the whole creation. Re-acquiring the Supabase
// cross-tab auth lock before every image, review and animation can stall mobile.
export async function authForCreation(run,readAuth,{timeoutMs=8000}={}){
 const read=()=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Object.assign(Error('Session verification timed out.'),{kind:'auth'})),timeoutMs);
  Promise.resolve().then(readAuth).then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
 });
 if(!run||typeof run!=='object')return read();
 if(run.authorization!==undefined)return run.authorization?{Authorization:run.authorization}:{};
 run.authHeaderPromise??=read();
 return run.authHeaderPromise;
}
