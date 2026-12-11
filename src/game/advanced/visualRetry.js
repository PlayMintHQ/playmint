// Regular objects: one retry each, at most two per creation.
// A boss has two dedicated stages: one corrected atlas, then one reviewed still.
export async function requestVisualComponent(request,body,token,state,repair,cacheOnly=false){
  while(true){
    try{return await request(body,token);}
    catch(error){
      if(cacheOnly || token?.cancelled)throw error;
      if(error.code==='art_boss_recovery'){
        if((state.bossRetries || 0)>=2)throw error;
        state.bossRetries=(state.bossRetries || 0)+1;
      }else{
        if(state.componentRetried || state.total>=2 || error.code!=='art_visual_retryable')throw error;
        state.componentRetried=true;state.total++;
      }
      repair(error);
      if(token?.cancelled)throw error;
    }
  }
}
