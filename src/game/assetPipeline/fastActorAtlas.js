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

// Exact, scoped checkpoint of an already accepted Runner actor. Bind the
// complete semantic request, art prompt, world anchor and renderer revision.
// Different character descriptions, scenery references, modes or styles
// must miss; this is not a fuzzy cross-world character substitution.
export function nativeRunnerCheckpointKey({mode,family,role,route,revision,creationPrompt,subject,artPrompt,worldReference,libraryReference=null,seed,modelOverride=null}={}){
 if(mode!=='runner'||family!=='retro'||role!=='player'||route!=='native-runner-v1'||!Number.isSafeInteger(revision)||typeof creationPrompt!=='string'||typeof subject!=='string'||!subject.trim()||typeof artPrompt!=='string'||!artPrompt.trim()||typeof worldReference!=='string'||!worldReference.startsWith('data:image/')||!Number.isFinite(seed))return null;
 return ['verified-native-runner-atlas-v1',revision,mode,family,role,route,creationPrompt,subject,artPrompt,worldReference,libraryReference,seed,modelOverride];
}
export function verifiedRunnerCheckpoint(value,image,revision){
 const m=value?.meta;
 return value?.revision===revision&&typeof value.dataUrl==='string'&&value.dataUrl.startsWith('data:image/png;base64,')&&m?.motionRoute==='native-runner-v1'&&m.provider==='pixellab'&&m.motionView==='side'&&m.visualQuality?.status==='pass'&&m.requestedActorVerified===true&&reusableVerifiedAtlas(m,'runner','player',image);
}

// Small source-anchored groups: the provider need not arrange 8 or 12
// distinct poses in one image. Preserve the existing runtime frame indices.
export function splitActorMotionPlan(plan){
 const f=plan?.frames;if(!f||![8,12].includes(f.cols*f.rows))return null;
 const n=f.runFrameCount,run=i=>'locomotion phase '+(i+1)+' of '+n+' (progressive movement appropriate to the source anatomy: stride, wingbeat, crawling, rolling or hovering, without inventing limbs)';
 const poses=Array.from({length:n},(_,i)=>run(i));
 poses.push('relaxed idle stance');
 if(n===6)poses.push('airborne jump with feet lifted');
 else poses.push(f.jumpFrameIndex===n+1?'airborne jump with feet lifted':'ready stance','attack anticipation / wind-up','attack contact / fire','attack recovery','recoil from impact','recovery from recoil');
 if(poses.length!==f.cols*f.rows)return null;
 const cols=n===6?2:3,rows=2,groupSize=cols*rows;
 return [0,groupSize].map(start=>({start,cols,rows,canvas:{width:cols*256,height:rows*256},aspectRatio:cols+':'+rows,poses:poses.slice(start,start+groupSize)}));
}
export function mergeActorMotionGroups(groups,parts,plan){
 if(!groups||!Array.isArray(parts)||parts.length!==groups.length)return null;
 const out=[];
 for(let i=0;i<groups.length;i++){
  const g=groups[i],p=parts[i];if(g.start!==out.length||!Array.isArray(p)||p.length!==g.cols*g.rows||p.some(x=>!x))return null;
  out.push(...p);
 }
 return out.length===plan.frames.cols*plan.frames.rows?out:null;
}

// Distinguish invalid output from a provider error; the caller can repair ONE
// successfully returned but unusable group. No retry on thrown provider errors.
export function actorReviewIssue(review,plan,requestedActor=false){
 if(!review||typeof review!=='object')return 'missing-verdict';
 if(requestedActor&&review.matchesRequestedActor!==true)return 'requested-identity';
 if(review.sameCharacter!==true)return 'identity-or-isolation';
 if(!Array.isArray(review.orientations)||review.orientations.length!==plan.frames.cols*plan.frames.rows)return 'orientation-count';
 const allowed=plan.overhead?['right','up','down','left']:['right','left','neutral'];
 if(review.orientations.some(s=>!allowed.includes(s)))return 'invalid-orientation';
 if(review.correctActions!==true)return 'action-mismatch';
 return null;
}
export function motionRepairInstruction(issue){
 return ({
  'incomplete-group':'Use exactly the specified number of cells; each cell contains one complete actor, fully inside its margins.',
  'identity-or-isolation':'Preserve the exact source actor, with no background, floor, extra figures, or changes to its costume or anatomy.',
  'invalid-orientation':'Preserve the requested orthographic camera in every cell; show the same actor facing east/right.',
  'action-mismatch':'Show the specified motion sequence in its numbered order. Make active phases visibly different, with natural recovery to rest.',
  'pixel-motion':'Make the active motion phases visibly different in silhouette and limb or body articulation, preserving the source identity.'
 })[issue]||null;
}

 // Source qualification is independent of movement review; never infer a valid
 // camera from a bare facingRight flag (the old static sprite contract).
 export function sideActorReviewIssue(review){
  if(!review||typeof review.backgroundClean!=='boolean'||!['right','left','neutral','invalid'].includes(review.sideOrientation))return 'missing-verdict';
  if(!review.backgroundClean)return 'identity-or-isolation';
  return review.sideOrientation==='invalid'?'invalid-orientation':null;
 }
