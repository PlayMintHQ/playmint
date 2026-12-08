// Scene slots independent of actor motion. Exclude grid members, the open
// chest (depends on its closed reference), and every actor/sheet.
const INDEPENDENT=new Set(['floor','platform','obstacle','collectible','projectile','cover','surround']);
export async function overlapMotionWithScene({queue,motion,runSlot,cancelled=()=>false}){
 if(cancelled())throw Object.assign(Error('Generation cancelled'),{cancelled:true});
 const i=queue.findIndex(slot=>INDEPENDENT.has(slot));
 if(i<0)return motion();
 const [slot]=queue.splice(i,1);
 // Start only this one independent scene request; wait for both outcomes
 // before scheduling any other paid work, including on failure.
 const tasks=await Promise.allSettled([Promise.resolve().then(motion),Promise.resolve().then(()=>runSlot(slot))]);
 if(cancelled())throw Object.assign(Error('Generation cancelled'),{cancelled:true});
 const fatal=tasks.find(x=>x.status==='rejected'&&['safety','quota','billing','budget-limit','game-admission-limit'].includes(x.reason?.kind));
 const failed=fatal||tasks.find(x=>x.status==='rejected');
 if(failed)throw failed.reason;
 return tasks[0].value;
}
