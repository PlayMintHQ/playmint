// Route selected before dispatch. Retain the proven native pixel-motion route;
// painted styles use complete reference-anchored pose sheets. No cross-provider
// retry is made after an artwork refusal.
export function motionRoute({cloudflarePreview=false,pixelActors=false}={}){
 return pixelActors?'native-clips':cloudflarePreview?'sheet':'legacy';
}
