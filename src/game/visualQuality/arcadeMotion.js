import clips from './arcadeClips.js';
import { renderFamily } from './families.js';

const kits = {quest:{hero:'knight',chaser:'swordsman',ranged:'archer',heavy:'guard',champion:'guard'},
  arena:{hero:'operative',chaser:'raider'}};

// A named PlayMint character is an explicit reusable asset. Don't infer a rig
// from words such as "human", which would discard a generated hero's identity.
export function requestedMotionKit(mode,prompt) {
  if (mode === 'platformer' && /\b(chevalier d['’]ambre de PlayMint|PlayMint Amber Knight)\b/i.test(prompt)) return 'knight';
  if (mode === 'shooter' && /\b(agent cyan de PlayMint|PlayMint Cyan Operative)\b/i.test(prompt)) return 'operative';
  return null;
}

export function previewMotionKit(mode,role) { return kits[mode]?.[role]; }

export function preloadMotion(scene, trial) {
  const saved = scene.gameConfig.assetMeta?.slots?.player?.motionKit;
  const roles = trial ? Object.values(kits[trial.mode] || {}) : [saved];
  for (const role of new Set(roles)) {
    if (!clips[role]) continue;
    const key = 'vq-motion-' + role;
    if (!scene.textures.exists(key)) scene.load.spritesheet(key,'assets/arcade-motion/'+role+'.png',
      {frameWidth:clips[role].size,frameHeight:clips[role].size});
  }
}

export function cue(actor,action) {
  if (actor?.scene) actor.arcadeCue = {action,start:actor.scene.time.now};
}
const interval = {idle:190,walk:100,run:75,melee:42,axe:52,spear:40,throw:42,bow:42,wand:42,fire:36,
  hurt:52,death:65,land:45,collect:50};

function movement(scene,actor) {
  const now=scene.time.now, mode=scene.gameModeManager.activeMode;
  const hero=actor===scene.player;
  const arena=scene.gameConfig.gameType==='shooter';
  if (hero && scene.isGameOver && scene.progress?.hearts===0) return ['death',now-(actor.arcadeDeathAt ?? now)];
  const event=actor.arcadeCue;
  if (event && now-event.start < (interval[event.action] || 50)*({fire:4,hurt:3,land:3,collect:4,melee:8,axe:8,spear:8}[event.action] || 6)) {
    return [event.action,now-event.start];
  }
  if (!hero && actor._dying) return ['death',now-(actor.arcadeDeathAt ?? now)];
  if (!hero && actor.encounter?.aim) return [arena?'fire':'bow',now%160];
  if (!arena && !(actor.body.blocked.down || actor.body.touching.down)) {
    const vy=actor.body.velocity.y;
    return ['jump',vy < -350 ? 0 : vy < -80 ? 1 : vy < 90 ? 2 : vy < 380 ? 3 : 4];
  }
  if (actor.body.speed>8) return [arena || actor.body.speed>180 ? 'run':'walk',now];
  return ['idle',now];
}

export function motionFrame(scene,actor,role) {
  const kit=clips[role];
  let [action,elapsed]=movement(scene,actor);
  if (!kit.clips[action]) action='idle';
  const [offset,count]=kit.clips[action];
  const index = action==='jump' ? elapsed : Math.floor(elapsed/interval[action]);
  const dir=kit.directions===8 ? (Math.round(actor.rotation/(Math.PI/4))+8)%8 : 0;
  return offset+dir*count+(action==='death' ? Math.min(count-1,index) : index%count);
}

export function drawMotion(proxy,scene,actor,role,method,renderer,camera,parent) {
  const key='vq-motion-'+role;
  if (!role || !scene.textures.exists(key)) return false;
  const arena=clips[role].directions===8;
  // The largest saved standard fighter occupied 96 world pixels from head to foot.
  const standard=actor!==scene.gameModeManager.activeMode.boss;
  const size=arena ? actor.body.height*2.75 : standard ? 96*104/78 : Math.max(148,actor.body.height*2.9);
  proxy.setTexture(key,motionFrame(scene,actor,role)).setOrigin(.47,arena ? .53 : .875)
    .setDisplaySize(size,size).setPosition(arena ? actor.x : actor.x+(actor.body.offset.x+actor.body.sourceWidth/2-actor.displayOriginX)*actor.scaleX,
      arena ? actor.y : actor.y+(actor.body.offset.y+actor.body.sourceHeight-actor.displayOriginY)*actor.scaleY)
    .setRotation(0).setFlipX(!arena && actor.flipX).setAlpha(actor.alpha);
  if (actor.isTinted) proxy.setTint(actor.tintTopLeft,actor.tintTopRight,actor.tintBottomLeft,actor.tintBottomRight);
  else proxy.clearTint();
  proxy.tintFill=actor.tintFill;
  proxy[method](renderer,proxy,camera,parent);
  return true;
}

export function bindGeneratedMotion(scene) {
  const actor=scene.player, role=scene.gameConfig.assetMeta?.slots?.player?.motionKit;
  if (!clips[role]) return;
  const proxy=scene.make.image({add:false});
  actor.once('destroy',()=>proxy.destroy());
  for (const method of ['renderCanvas','renderWebGL']) {
    const original=actor[method];
    actor[method]=function(renderer,sprite,camera,parent) {
      if (renderFamily(scene)==='retro' && drawMotion(proxy,scene,sprite,role,method,renderer,camera,parent)) return;
      return original.call(this,renderer,sprite,camera,parent);
    };
  }
}
