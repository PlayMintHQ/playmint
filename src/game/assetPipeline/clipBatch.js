import {isPixelLabCreditRefusal} from './motionRoute.js';
// At most two independent, metered animation jobs at a time. A refusal at
// submission is safe to retry once only after the accepted sibling finishes.
// Never resubmit a job after polling, ambiguous transport failure, or safety rejection.
export async function runClipBatch(tasks,{cancelled=()=>false,onBatch=()=>{}}={}){
 const results=[];
 const check=()=>{if(cancelled())throw Object.assign(Error('Generation cancelled'),{kind:'cancelled',cancelled:true});};
 for(let i=0;i<tasks.length;i+=2){
  check();
  const batch=tasks.slice(i,i+2);
  onBatch(batch.map(t=>t.name));
  const settled=await Promise.allSettled(batch.map(t=>Promise.resolve().then(()=>{check();return t.run();})));
  check();
  const busy=x=>x.status==='rejected'&&x.reason?.kind==='busy'&&x.reason?.beforeAcceptance===true;
  // If simultaneous errors include a moderation or ambiguous failure, never
  // disguise it as a balance refusal and trigger a provider fallback.
  const rejected=settled.filter(x=>x.status==='rejected'&&!busy(x));
  const fatal=rejected.find(x=>!isPixelLabCreditRefusal(x.reason))||rejected[0];
  if(fatal)throw fatal.reason;
  if(settled.every(busy))throw settled[0].reason;
  for(let j=0;j<settled.length;j++){
   const x=settled[j];check();
   results.push(x.status==='fulfilled'?x.value:await batch[j].run());
  }
 }
 return results;
}
