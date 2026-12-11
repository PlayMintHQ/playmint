import {ARENA_THREE_QUARTER,arenaSlotLayout} from '../src/game/advanced/arenaPerspective.js';
// The arena's background_far is the playable floor, not a distant landscape.
// Keep this shared guidance in planning, drawing, and the independent review.
export const ARENA_GROUND_CONTRACT='For Shooter Arena, background_far is a flat, walkable ground texture, viewed orthographically from directly above (camera pointing straight down, 90 degrees). Fill the entire square with continuous traversable ground. No horizon, sky, skyline, upright facade, vertical cityscape, side view or isometric perspective. No characters, weapons, freestanding barriers, buildings, or impassable terrain in this floor layer. Put physical cover in the separate cover slot. Translate the setting into coherent floor materials, surface markings, inlaid details, ground reflections and colors. Keep visual noise low so actors and projectiles read clearly.';
export function arenaGroundJob(job){
  if(job.mode!=='shooter' || job.slot!=='background_far')return job;
  // A legacy plan can describe a city panorama in this slot. Preserve the
  // requested theme and surface details, but not an incompatible projection.
  // Never change the signed job or the exact cache identity.
  if(job.arenaPerspective===ARENA_THREE_QUARTER)return {...job,subject:'Continuous walkable floor for the fixed elevated three-quarter arena. Adapt thematic cues to flat ground surfaces only: '+job.subject};
  return {...job,subject:'Continuous walkable orthographic overhead floor for the requested world. Adapt the following thematic cues to flat ground surfaces only, preserving compatible details; do not depict an upright scene: '+job.subject};
}
export function arenaGroundGuidance(job){
  return job.mode==='shooter' && job.slot==='background_far'?(job.arenaPerspective===ARENA_THREE_QUARTER?arenaSlotLayout('background_far',''):ARENA_GROUND_CONTRACT):'';
}
