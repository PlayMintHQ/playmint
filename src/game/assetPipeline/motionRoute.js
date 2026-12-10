// Route selected before dispatch. Retain the proven native pixel-motion route;
// painted styles use complete reference-anchored pose sheets. No cross-provider
// retry is made after an artwork refusal.
export function motionRoute({cloudflarePreview=false,pixelActors=false}={}){
 return pixelActors?'native-clips':cloudflarePreview?'sheet':'legacy';
}

// A provider-confirmed insufficient-credit refusal is not an art moderation
// decision. Fall back only after a definite pre-acceptance PixelLab 402,
// never for ambiguous network errors, safety, auth or PlayMint budget limits.
export const isPixelLabCreditRefusal=error=>error?.kind==='billing'&&error?.provider==='pixellab'&&error?.providerStatus===402&&error?.beforeAcceptance===true&&!error?.cancelled;
export function pixelAvailability(enabled){
 let active=!!enabled;
 return {
  active:()=>active,
  onRefusal:error=>{if(!active||!isPixelLabCreditRefusal(error))return false;active=false;return true;}
 };
}

// Runner Retro uses the specialist animation provider when already configured.
// This policy is evaluated before any motion request; it never handles errors.
export function nativeRunnerPilot({fastActors=false,pixelActors=false,mode,family}={}){
 return !!(fastActors&&pixelActors&&mode==='runner'&&family==='retro');
}
export function nativeRunnerAtlas(run,jump,idle,frameCount=6){
 if(!Array.isArray(run)||run.length!==8||!Array.isArray(jump)||jump.length!==4||!idle||frameCount!==6||run.some(x=>!x)||jump.some(x=>!x))return null;
 const cycle=Array.from({length:frameCount},(_,i)=>run[Math.floor(i*run.length/frameCount)]);
 return [...cycle,idle,jump[2]];
}

// A fast Runner trial uses the configured scene-image provider for the
// static reference, while preserving the separately chosen native motion
// provider. No failure, refusal or moderation result is an input.
export function nativeActorBaseProvider({nativeRunner=false,pixelAvailable=false,slot}={}){
 return pixelAvailable&&['player','enemy','boss'].includes(slot)&&!(nativeRunner&&slot==='player')?'pixellab':'configured-image';
}

// Action Quest native clips, selected BEFORE any motion request. Each action
// has its own specialist job; no alternate route after an artwork refusal.
// Keep paid calls bounded and retain the existing server budget admission.
export function nativeQuestPilot({fastActors=false,pixelActors=false,mode,family}={}){
 return !!(fastActors&&pixelActors&&mode==='platformer'&&family==='retro');
}
export function nativeQuestClipPlan(role){
 if(!['player','enemy','boss'].includes(role))return null;
 return [{motion:'walk',frameCount:8},{motion:'attack',frameCount:4},{motion:'hurt',frameCount:4},...(role==='player'?[{motion:'jump',frameCount:4}]:[])];
}
export function nativeQuestAtlas(role,clips,idle){
 const plan=nativeQuestClipPlan(role);
 if(!plan||!idle||!clips||plan.some(({motion,frameCount})=>!Array.isArray(clips[motion])||clips[motion].length!==frameCount||clips[motion].some(c=>!c)))return null;
 // Fixed runtime indices: 0–4 gait, 5 idle, 6 jump/ready, 7–9 attack,
 // 10–11 hurt. All active poses are original delivered frames, no fake motion.
 const gait=[0,2,3,5,6].map(i=>clips.walk[i]);
 const attack=[0,1,3].map(i=>clips.attack[i]);
 const hurt=[1,3].map(i=>clips.hurt[i]);
 return [...gait,idle,role==='player'?clips.jump[2]:clips.attack[0],...attack,...hurt];
}
