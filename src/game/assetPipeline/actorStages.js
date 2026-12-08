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
