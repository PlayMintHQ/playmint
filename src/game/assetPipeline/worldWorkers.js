// The original engine used a three-worker pool. Preserve that throughput
// while separating the actor dependency chain from independent world art.
// Dynamic grid fallbacks can append work to the shared scene queue.
export async function runWorldWorkers({queue,actorSlots,runActors,runScene,dependencies=()=>[],shouldStop=()=>false,onFailure=()=>{},concurrency=3,actorConcurrency=1}){
 const actorSet=new Set(actorSlots),actors=queue.filter(slot=>actorSet.has(slot));
 for(let i=queue.length-1;i>=0;i--)if(actorSet.has(queue[i]))queue.splice(i,1);
 let failure=null;const active=new Map();
 // A sibling stopping because the run failed is not the root failure.
 const fail=error=>{if(!failure||(failure.cancelled&&!error?.cancelled)){failure=error;onFailure(error);}};
 const stopped=()=>!!failure||shouldStop();
 const launch=slot=>{
  const task=Promise.resolve().then(()=>{if(!stopped())return runScene(slot);}).catch(fail).finally(()=>active.delete(slot));
  active.set(slot,task);
 };
 // One actor lane preserves identity/frame dependencies and PixelLab's job
 // concurrency. The other lanes generate independent scene resources.
 const actorTask=Promise.resolve().then(()=>runActors(actors,stopped,fail)).catch(fail);
 const limit=Math.max(1,Math.min(2,concurrency-actorConcurrency));
 while(!stopped()&&(queue.length||active.size)){
  while(!stopped()&&active.size<limit){
   const i=queue.findIndex(slot=>!dependencies(slot).some(dep=>queue.includes(dep)||active.has(dep)));
   if(i<0)break;
   launch(queue.splice(i,1)[0]);
  }
  if(active.size)await Promise.race(active.values());
  else if(queue.length&&!stopped()){fail(Error('Unresolved artwork dependencies'));break;}
 }
 await Promise.allSettled([actorTask,...active.values()]);
 if(failure)throw failure;
 if(shouldStop())throw Object.assign(Error('Generation cancelled'),{cancelled:true});
 return queue;
}
