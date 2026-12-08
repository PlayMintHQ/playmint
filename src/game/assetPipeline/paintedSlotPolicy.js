// Keep camera geometry independent of visual family. A cinematic arena must
// never receive the side-scrolling depth/landscape instruction.
export function paintedSlotStyleClauses(slot,family,mode){
 const finish=family==='cinematic'?'Cinematic stylized realism with believable materials, directional film lighting and clean anti-aliased contours':'Detailed hand-painted illustration with layered color, expressive contours and clean anti-aliased edges';
 if(mode==='shooter'&&['background_far','floor','hazard','cover'].includes(slot))return finish+'. Directly overhead orthographic flat playable surface; even detail density, no horizon, no vertical scenery or perspective. Preserve requested materials and flat contact geometry; tileability only where the slot requires it.';
 if(mode==='shooter'&&slot==='surround')return finish+'. Directly overhead view of the requested surroundings below or beyond the arena; no horizon or side-view scenery, no cast of characters.';
 if(['background_far','background_mid','surround'].includes(slot))return finish+'. One continuous painting across the full frame, including near and far depth. Rich atmosphere, rendered landmarks and restrained contrast; no pixelated scenery or pasted panels.';
 if(['floor','platform','rim','cover','hazard'].includes(slot))return finish+'. Match the requested world materials and palette, subtle surface variation and clear contact edges; preserve walkable geometry and tileability where required.';
 return finish+'. Keep the requested subject, colors, equipment and clear gameplay silhouette; no pixel-art simplification.';
}
