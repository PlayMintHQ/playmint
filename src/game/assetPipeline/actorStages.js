// A world reference is prepared before these stages. Actors are validated
// before non-actor artwork; an error stops scheduling, not just publication.
// Only currently implemented runtime motion contracts enter this scheduler.
export function requiredActorStages(mode){
 if(mode==='runner')return [{role:'player',slots:['player','player_sheet'],actionMotion:false}];
 if(mode==='platformer')return [{role:'player',slots:['player','player_sheet'],actionMotion:true},...['enemy','boss'].map(role=>({role,slots:[role],actionMotion:true}))];
 if(mode==='shooter')return ['player','enemy','boss'].map(role=>({role,slots:[role],actionMotion:true}));
 return [];
}
export async function runRequiredActorStages({mode,queue,runSlot,validate,cancelled=()=>false}){
 const check=()=>{if(cancelled())throw Object.assign(Error('Generation cancelled'),{cancelled:true});};
 for(const stage of requiredActorStages(mode)){
  check();
  for(const slot of stage.slots){
   const i=queue.indexOf(slot);
   if(i!==-1){queue.splice(i,1);await runSlot(slot);check();}
  }
  await validate(stage);check();
 }
 return queue;
}

// Two bounded independent actor lanes; each keeps its own reference->atlas
// dependency. On failure stop new work, settle all already-dispatched jobs.
export async function runParallelActorStages({mode,queue,runSlot,validate,cancelled=()=>false,concurrency=2,onFailure=()=>{}}){
 const stages=requiredActorStages(mode);let cursor=0,failure=null;
 const stopped=()=>!!failure||cancelled();
 const check=()=>{if(stopped())throw failure||Object.assign(Error('Generation cancelled'),{cancelled:true});};
 const worker=async()=>{
  while(!stopped()&&cursor<stages.length){
   const stage=stages[cursor++];
   try{
    check();
    for(const slot of stage.slots){
     const i=queue.indexOf(slot);
     if(i!==-1){queue.splice(i,1);await runSlot(slot);check();}
    }
    await validate(stage);check();
   }catch(error){if(!failure){failure=error;onFailure(error);}break;}
  }
 };
 await Promise.allSettled(Array.from({length:Math.min(Math.max(1,Math.min(2,concurrency)),stages.length)},worker));
 if(failure)throw failure;
 if(cancelled())throw Object.assign(Error('Generation cancelled'),{cancelled:true});
 return queue;
}

// Side modes request player_sheet instead of player. The old sheet builder
// created its own base sprite; make that dependency explicit in the new queue.
export function ensureActorReferences(mode,queue,images={}){
 const result=[...queue];
 for(const {role} of requiredActorStages(mode))if(!images[role]&&!result.includes(role))result.push(role);
 return result;
}
