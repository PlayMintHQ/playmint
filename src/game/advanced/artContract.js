import {ARENA_THREE_QUARTER,arenaSlotLayout} from './arenaPerspective.js';
export const ART_REVISION = 1;
export const modes = ['platformer', 'runner', 'shooter'];
export const actorSlots = ['player', 'enemy', 'heavy', 'boss'];
const cutouts = [...actorSlots,'obstacle','cover','platform','projectile','collectible','mote','exit_exit','background_near','background_mid'];
const actorFrames = {
  cols:4, rows:4, frameWidth:96, frameHeight:96, runFrameCount:4, idleFrameIndex:4, jumpFrameIndex:7,
  clips:{run:[0,1,2,3],walk:[0,1,2,3],idle:[4,5],jump:[6,7],attack:[8,9,10,11],hurt:[12,13,14,15]}
};
const paintedIconSizes={collectible:[128,128],projectile:[96,96],mote:[48,48]};
export function slotContract(slot,mode,artFamily,arenaPerspective) {
  const view=mode==='shooter'?'top':'side';
  const sizes={background_far:view==='top'?[768,768]:[768,432],background_mid:[768,288],background_near:[768,288],
    floor:[256,80],platform:[256,64],cover:[96,96],obstacle:[96,96],projectile:[32,32],collectible:[32,32],mote:[16,16],
    exit_exit:[96,128],surround:[512,512],rim:[128,32],scenery_pine_tree:[96,144]};
  const actor=actorSlots.includes(slot);
  const boss=slot==='boss';
  const paintedIcon=['illustrated','cinematic'].includes(artFamily) && paintedIconSizes[slot];
  if(boss && ['illustrated','cinematic'].includes(artFamily) && view==='side'){
    const frames={cols:4,rows:4,frameWidth:112,frameHeight:112,runFrameCount:4,idleFrameIndex:4,
      clips:{walk:[0,1,2,3],run:[0,1,2,3],idle:[4],prepare:[5,6,7],attack:[8,9,10,11],recover:[12,13,14,15]}};
    const layout='A square 4-column by 4-row animation sheet with the same full right-facing boss centered at a consistent scale. Leave a transparent gutter between every cell. '+
      'Row 1: four distinct advancing strides with alternating feet. Row 2: one neutral pose followed by three progressive wind-up poses. '+
      'Row 3: four distinct attack poses, from release to maximum extension and follow-through. Row 4: recoil, shift weight back, plant feet and return to neutral. '+
      'Make changes in limbs, balance and silhouette readable at game size. Keep every limb and weapon fully inside its cell. No labels or grid lines.';
    return {slot,view,width:448,height:448,frames,cutout:true,layout};
  }
  if(slot==='enemy' && ['illustrated','cinematic'].includes(artFamily) && view==='side'){
    const frames={cols:4,rows:2,frameWidth:112,frameHeight:126,runFrameCount:4,idleFrameIndex:4,jumpFrameIndex:5,
      clips:{walk:[0,1,2,3],run:[0,1,2,3],idle:[4],jump:[5],attack:[5,6,7],hurt:[7,4]}};
    return {slot,view,width:448,height:252,frames,cutout:true,
      layout:'One professional eight-pose side-scrolling animation sheet, FOUR equally spaced columns by TWO rows. The same full right-facing creature at the same scale in each cell. First row: leading left-foot contact, passing stance, leading right-foot contact, opposite passing stance. Second row: neutral idle, crouched wind-up, extended strike, recoiling after impact. Strongly distinguish the poses. Center every whole figure in its own cell on one baseline. No labels or grid lines.'};
  }
  const paintedHero=slot==='player' && ['illustrated','cinematic'].includes(artFamily);
  const frames=paintedHero?{...actorFrames,frameWidth:160,frameHeight:160}:actorFrames;
  const size=boss?[576,480]:actor?[frames.frameWidth*frames.cols,frames.frameHeight*frames.rows]:paintedIcon || sizes[slot];
  if(!size || !modes.includes(mode))throw Error('Unsupported render slot.');
  const placement=({
    background_far:view==='top'?'Seamless, flat, walkable overhead ground only.':'Distant sky, atmosphere and landmarks. Other layers supply the playable foreground. Leave out characters, rewards, platforms, ledges and ground contact edges.',
    background_mid:'Isolated mid-distance forms with open sky above. Follow the key light and haze of the distant scene.',
    background_near:'Sparse silhouettes along the bottom edge, with broad transparent gaps. Keep the action and distant landmarks legible.',
    floor:'Seamless ground, walkable horizontal upper edge.',platform:'A single side-view game platform. Show a straight horizontal walkable top and a shallow structural underside. Make a very wide and low slab, centered and fully isolated. Keep ladders, scenery and people out of its collision surface.',
    cover:'Isolated solid cover seen from directly above.',surround:'Non-walkable surrounding scenery viewed from above.',
    exit_exit:'One freestanding gateway seen from the side-scrolling playfield. Make the opening recognizable through its silhouette and framing, with the entire structure and base visible. All surfaces are unlettered. Omit signs, arrows, captions and interface graphics.',rim:'Repeatable edge strip.'
  })[slot] || 'One centered isolated game object.';
  const layout=boss?'Six columns by five rows. Thirty equal frames, same right-facing boss. In reading order: 6 idle, 8 walking, 6 windup, 4 attacking, 6 recovery frames.':actor?'Exactly 4 columns by 4 rows, equal cells; same character facing right. No cell borders or guide lines. Row 1 one complete running cycle: left foot contact, passing with bent right knee, right foot contact, passing with bent left knee. Keep hips centered and stance feet on one common baseline; row 2 idle, idle, takeoff, jump; row 3 four attack poses; row 4 four hurt poses.':placement;
  return {slot,view,width:size[0],height:size[1],cutout:cutouts.includes(slot)||slot.startsWith('scenery_'),
    layout:mode==='shooter' && arenaPerspective===ARENA_THREE_QUARTER?arenaSlotLayout(slot,layout):layout,
    ...(boss?{frames:{cols:6,rows:5,frameWidth:96,frameHeight:96,runFrameCount:8}}:actor?{frames}:{})};
}

export function acceptsLibraryArt(slot, record, frames, mode) {
  if(!record?.hash || record.quality?.approved===false || record.qualification==='rejected')return false;
  const {width,height}=slotContract(slot,mode);
  // Authored pixel art has a smaller native grid than provider masters.
  if(slot==='background_far' && record.slot==='arena_floor' && record.view==='top')return record.width>=64 && record.height>=64;
  if(slot==='background_far')return record.width>=Math.min(width,320) && record.height>=128;
  if(actorSlots.includes(slot) && mode!=='shooter')return !!frames && frames.cols*frames.rows>=4;
  return record.width>=8 && record.height>=8;
}
export function normalizedSpec(job) {
  return [ART_REVISION,job.mode,job.slot,job.world,job.style,job.subject,job.body || 'other',...(job.artFamily && job.artFamily!=='pixel'?[job.artFamily]:[]),
    ...(job.referenceIdentity?['private-reference',job.referenceIdentity]:[]),...(job.bossUpgradeFrom?['boss-upgrade-v1',job.bossUpgradeFrom]:[]),...(job.mode==='shooter' && job.arenaPerspective===ARENA_THREE_QUARTER?[ARENA_THREE_QUARTER]:[])]
    .map(v=>String(v).normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase());
}

