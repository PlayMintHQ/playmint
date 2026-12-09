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
