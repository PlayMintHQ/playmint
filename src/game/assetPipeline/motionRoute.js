// Select the motion route BEFORE dispatch. Cloudflare preview uses complete
// pose sheets rather than waiting on a separate PixelLab job for every clip.
// PixelLab remains the native transparent sprite generator for retro art.
export function motionRoute({cloudflarePreview=false,pixelActors=false}={}){
 return cloudflarePreview?'sheet':pixelActors?'native-clips':'legacy';
}
