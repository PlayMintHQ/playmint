// PixelLab Text V3 may return the input reference followed by N generated
// frames. Accept the N+1 shape ONLY after verifying the extra frame is the
// exact input image; do not silently discard a different or malformed pose.
export function sameVisibleRgba(a,b){
 if(!a||!b||a.length!==b.length||a.length%4!==0)return false;
 for(let i=0;i<a.length;i+=4){
  if(a[i+3]!==b[i+3])return false;
  if(a[i+3]!==0&&(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]))return false;
 }
 return true;
}
export function normalizeTextAnimationFrames(frames,expected,firstFrame,isSame){
 if(!Array.isArray(frames)||![4,8].includes(expected))return null;
 if(frames.length===expected)return frames;
 if(frames.length===expected+1&&typeof isSame==='function'&&isSame(frames[0],firstFrame))return frames.slice(1);
 return null;
}
export const TEXT_ANIMATION_TIMEOUT_MS=210000;
