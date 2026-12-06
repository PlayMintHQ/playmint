// Four-way sprites drawn for an RPG perspective should NOT be spun like
// top-down vehicles. The existing aim angle stays authoritative for combat.
export function nativePixelFacing(angle, previous='down'){
 if(!Number.isFinite(angle))return previous;
 const x=Math.cos(angle),y=Math.sin(angle);
 if(Math.abs(x)>Math.abs(y))return x>=0?'right':'left';
 return y>=0?'down':'up';
}
export function nativePixelFrame(frames,action,angle,elapsedMs,fps=8){
 const facing=nativePixelFacing(angle);
 const entries=frames?.directions?.[facing]?.[action];
 if(!Array.isArray(entries)||!entries.length||!entries.every(i=>Number.isSafeInteger(i)&&i>=0&&i<frames.cols*frames.rows))return null;
 const n=Math.max(0,Math.floor((Number.isFinite(elapsedMs)?elapsedMs:0)*fps/1000));
 const oneShot=['attack','fire','hurt','death'].includes(action);
 return {frame:entries[oneShot?Math.min(n,entries.length-1):n%entries.length],facing};
}
