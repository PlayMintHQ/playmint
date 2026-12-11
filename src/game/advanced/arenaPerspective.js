// Version only the new Shooter visuals. Legacy saved assets keep their own camera.
export const ARENA_THREE_QUARTER='arena-three-quarter-v1';
export const ARENA_CAMERA_DESCRIPTION='Fixed elevated 3/4 top-down 2.5D arcade view, approximately 60 degrees downward toward the ground, looking along screen vertical with no camera yaw or horizon. Axis-aligned walkable floor; show the top and front surfaces of raised objects. Not a side view, vertical cityscape, diamond isometric map or perspective vanishing point. Keep the same view for every component.';
export const isThreeQuarter=asset=>asset?.arenaPerspective===ARENA_THREE_QUARTER;
export function arenaSlotLayout(slot,base){
  const prefix=ARENA_CAMERA_DESCRIPTION+' ';
  if(slot==='background_far')return prefix+'Continuous traversable square floor material only; no painted raised obstacles, people, rooftops, skyline or fake walls. Express the world through floor panels, markings, flat details and materials. Keep the ground quiet enough for combat.';
  if(slot==='cover')return prefix+'One compact grounded obstacle with square or nearly square footprint, visible top and front face, no oversized side wall, no floating base or external shadow. Center the complete silhouette, filling roughly 80 percent of the square with transparent margin. The collision footprint is rectangular.';
  if(['player','enemy','heavy','boss'].includes(slot))return prefix+'An upright character seen from slightly above, facing screen right, with visible top of head and shoulders as well as front/side silhouette. Do not draw a pure side-scrolling actor or a prone figure. Preserve camera and character identity in every frame. '+base.replace(/same right-facing boss|same character facing right/g,'same upright right-facing actor').replace(/takeoff, jump/g,'ready stance, advancing stance');
  return prefix+'One clearly recognizable object, no backdrop or holder. For directional effects draw toward screen right. '+base;
}
