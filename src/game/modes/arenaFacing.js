import {isThreeQuarter} from '../advanced/arenaPerspective.js';
// Heading controls aim/physics; the new painted actors stay upright on screen.
// Legacy sprites rotate as before. No change to world coordinates or hitboxes.
export function setupArenaFacing(actor,role){
  actor._pmArenaThreeQuarter=isThreeQuarter(actor.scene?.gameConfig?.assetMeta?.slots?.[role]);
  if(actor._pmArenaThreeQuarter)actor._pmArenaHeading=actor.rotation || 0;
}
export function arenaHeading(actor){
  return actor._pmArenaThreeQuarter?(actor._pmArenaHeading ?? 0):actor.rotation;
}
export function setArenaHeading(actor,angle){
  if(!actor._pmArenaThreeQuarter){actor.rotation=angle;return;}
  actor._pmArenaHeading=angle;
  actor.rotation=0;
  // Retain facing near a vertical heading instead of flickering left/right.
  const horizontal=Math.cos(angle);
  if(Math.abs(horizontal)>.15)actor.setFlipX(horizontal<0);
}
export function arenaVisualDepth(y,height){
  return 1+Math.max(0,Math.min(1,y/Math.max(1,height)))*2;
}
export function setArenaActorDepth(actor,height){
  if(actor._pmArenaThreeQuarter)actor.setDepth(arenaVisualDepth(actor.y,height)+.001);
}
