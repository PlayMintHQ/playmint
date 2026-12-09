// Provider-independent, explicit multi-action animation contract.
// No tween or translation of a static picture counts as an authored clip.
export const CLIP_FPS=Object.freeze({idle:5,walk:9,run:12,jump:12,attack:12,hurt:12,death:10});
const LOOP=new Set(['idle','walk','run']);
export function clipIndices(frames,action){
 const n=frames?.cols*frames?.rows;
 if(!Number.isSafeInteger(n)||n<1||n>64)return null;
 const clip=frames.clips?.[action];
 if(!Array.isArray(clip)||clip.length<2||clip.length>n||!clip.every(i=>Number.isSafeInteger(i)&&i>=0&&i<n)||new Set(clip).size<2)return null;
 return clip;
}
export function actionClipDuration(frames,action){
 const clip=clipIndices(frames,action);return clip?clip.length*1000/(CLIP_FPS[action]||10):0;
}
export function selectActorAction(frames,requested,event,now){
 if(event&&Number.isFinite(event.at)&&now>=event.at&&now-event.at<actionClipDuration(frames,event.action))return event.action;
 return requested;
}
export function frameAt(frames,action,elapsed){
 const clip=clipIndices(frames,action);if(!clip)return null;
 const step=Math.floor(Math.max(0,elapsed)*(CLIP_FPS[action]||10)/1000);
 return clip[LOOP.has(action)?step%clip.length:Math.min(clip.length-1,step)];
}
export function motionEvidence(steps,{minimum=0.035,peak=0.08}={}){
 return Array.isArray(steps)&&steps.length>=2&&steps.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&steps.filter(x=>x>=minimum).length>=Math.ceil(steps.length/2)&&Math.max(...steps)>=peak;
}
export function applyActorMotion(actor,frames,requested,now){
 if(!actor?.active||!frames?.clips||!Number.isFinite(now))return false;
 const action=selectActorAction(frames,requested,actor._pmMotionEvent,now);
 if(!clipIndices(frames,action))return false;
 const event=actor._pmMotionEvent;
 const start=event?.action===action&&now-event.at<actionClipDuration(frames,action)&&now>=event.at?event.at:null;
 if(actor._pmMotionState?.action!==action||start!==null&&actor._pmMotionState.at!==start)actor._pmMotionState={action,at:start??now};
 const index=frameAt(frames,action,now-actor._pmMotionState.at);
 if(index==null||!actor.texture?.has(index))return false;
 if(actor.anims?.isPlaying)actor.anims.stop();
 if(String(actor.frame?.name)!==String(index))actor.setFrame(index);
 return true;
}
export function triggerActorMotion(actor,action,now){
 if(actor?.active&&Number.isFinite(now))actor._pmMotionEvent={action,at:now};
}
