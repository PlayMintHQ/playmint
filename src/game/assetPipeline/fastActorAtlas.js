// V12.6: one reference-anchored multi-action atlas per new actor.
export function fastActorPlan(mode,role){
 if(!['runner','platformer','shooter'].includes(mode)||!['player','enemy','boss'].includes(role)||mode==='runner'&&role!=='player')return null;
 const overhead=mode==='shooter',runner=mode==='runner',hero=role==='player';
 const runFrameCount=runner?6:5,cols=4,rows=runner?2:3;
 const frames={cols,rows,runFrameCount,idleFrameIndex:runFrameCount,...(!overhead&&hero?{jumpFrameIndex:runFrameCount+1}:{}),...(!runner?{attackFrameIndex:8,hurtFrameIndex:10,clips:{walk:[0,1,2,3,4],attack:[7,8,9],hurt:[10,11],...(overhead?{fire:[7,8,9]}:{})}}:{})};
 const poses=runner?'Cells 1–6: six successive, distinctly different running phases, alternating feet or natural limbs. Cell 7: relaxed idle. Cell 8: airborne jump, takeoff pose.':'Cells 1–5: five successive, clearly different locomotion phases with alternating limbs. Cell 6: relaxed idle. Cell 7: '+(!overhead&&hero?'airborne jump with feet lifted.':'ready stance.')+' Cells 8–10: three distinct attack phases: wind-up, contact or firing, recovery. Cells 11–12: distinct recoil and recovery.';
 return {frames,overhead,poses,aspectRatio:runner?'2:1':'4:3',canvas:{width:1024,height:runner?512:768}};
}
// Reject wrong perspective, inverted, incomplete, unrecognizable or unclear
// poses. For known left-facing side frames mirror EACH CELL, not the atlas.
// For overhead frames rotate each cell to east, the runtime's zero heading.
export function atlasOrientationPlan(review,plan){
 const count=plan.frames.cols*plan.frames.rows;
 if(review?.sameCharacter!==true||review?.correctActions!==true||!Array.isArray(review?.orientations)||review.orientations.length!==count)return null;
 const map=plan.overhead?{right:0,up:1,down:3,left:2}:{right:0,left:'mirror',neutral:0};
 if(review.orientations.some(s=>!Object.hasOwn(map,s)))return null;
 return review.orientations.map(s=>map[s]);
}
export function fastMotionReady(meta,mode){
 return meta?.motionVerified===true&&meta?.orientationVerified===true&&!!meta.frames&&(mode==='runner'||meta.actionMotionVerified===true);
}

// A cache flag alone is insufficient: verify decoded image geometry, indices,
// view and complete motion contract. This is a structural gate, not a new
// claim that an AI vision verdict guarantees visual perfection.
export function reusableVerifiedAtlas(meta,mode,role,image){
 if(!fastMotionReady(meta,mode)||!image||meta.dropped||meta.animationFailed||meta.visualQuality?.status==='invalid'||meta.topdownIssue)return false;
 const plan=fastActorPlan(mode,role),f=meta.frames;
 if(!plan)return false;
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
 if(![f.cols,f.rows,f.frameWidth,f.frameHeight,w,h].every(n=>Number.isSafeInteger(n)&&n>0)||w!==f.cols*f.frameWidth||h!==f.rows*f.frameHeight)return false;
 const n=f.cols*f.rows,idx=i=>Number.isSafeInteger(i)&&i>=0&&i<n;
 const clip=(v,min)=>Array.isArray(v)&&v.length>=min&&v.every(idx)&&new Set(v).size===v.length;
 if(!Number.isSafeInteger(f.runFrameCount)||f.runFrameCount<5||f.runFrameCount>=n||!idx(f.idleFrameIndex)||f.idleFrameIndex<f.runFrameCount)return false;
 if(role==='player'&&mode!=='shooter'&&(!idx(f.jumpFrameIndex)||f.jumpFrameIndex<f.runFrameCount||f.jumpFrameIndex===f.idleFrameIndex))return false;
 if(mode!=='runner'&&(!clip(f.clips?.walk,3)||!clip(f.clips?.attack,3)||!clip(f.clips?.hurt,2)))return false;
 return meta.motionView===(plan.overhead?'topdown':'side');
}
export function verifiedMotionPack(mode,images,slots){
 const roles=mode==='runner'?['player']:['platformer','shooter'].includes(mode)?['player','enemy','boss']:[];
 return roles.length>0&&roles.every(role=>reusableVerifiedAtlas(slots?.[role],mode,role,images?.[role]));
}
