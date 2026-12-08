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
