// Select actual delivered poses, in their original order. PixelLab returns
// four generated poses for a 4-frame action: blindly dropping the first can
// discard the only useful impact or stride phase. Never fabricate motion.
import {motionEvidence} from '../visualQuality/questPremium.js';
export function selectMotionPhaseIndices(distances,count){
 const n=distances?.length||0;
 if(![2,3].includes(count)||n<count||n>8||distances.some(r=>!Array.isArray(r)||r.length!==n||r.some(v=>!Number.isFinite(v)||v<0||v>1)))return null;
 let best=null,bestScore=-Infinity;
 function visit(list,next){
  if(list.length===count){
   const steps=list.map((i,k)=>distances[i][list[(k+1)%count]]);
   const pass=count===2?steps[0]>=.035:motionEvidence(steps,count).pass;
   const score=Number(pass)*100+Math.min(...steps)*4+steps.reduce((a,b)=>a+b,0)+(list.at(-1)-list[0])/(n*100);
   if(score>bestScore){bestScore=score;best=[...list];}
   return;
  }
  for(let i=next;i<=n-(count-list.length);i++)visit([...list,i],i+1);
 }
 visit([],0);
 return best;
}
