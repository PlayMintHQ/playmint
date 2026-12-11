// One retry per component, at most two per creation. Never retry a budget,
// authentication, cache-only, transport or other error automatically.
export async function requestVisualComponent(request,body,token,state,repair,cacheOnly=false){
  try{return await request(body,token);}
  catch(error){
    if(cacheOnly || token?.cancelled || state.componentRetried || state.total>=2 || error.code!=='art_visual_retryable')throw error;
    state.componentRetried=true;state.total++;
    repair(error);
    if(token?.cancelled)throw error;
    return request(body,token);
  }
}
