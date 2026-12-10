import { offlineArtPreview } from '../advanced/environment.js';
import { bossLoaderPath } from './loaderPath.js';

function sheetName(profile) {
  return profile?.artDirection?.theme==='volcanic'?'cinderwing-volcanic':'cinderwing-copper';
}

export function preloadCinderwing(scene) {
  const profile=scene.contextualBoss;
  if (!offlineArtPreview || profile?.verified?.id!=='dragon' || scene.progress.stage!==scene.progress.levels) return;
  const name=sheetName(profile);
  if (!scene.textures.exists(name)) scene.load.spritesheet(name,bossLoaderPath('/assets/bosses/'+name+'.png'),
    {frameWidth:profile.asset.width,frameHeight:profile.asset.height});
}

export function cinderwingTexture(scene,profile) {
  if (!offlineArtPreview || profile?.verified?.id!=='dragon') return null;
  const key=sheetName(profile);
  return scene.textures.exists(key) && scene.textures.get(key).has(29) ? key : null;
}

// Integrate distance actually travelled. A foot cannot cycle against a wall
// and the same stride covers the same ground at different render rates.
export function updateCinderwing(combat,delta) {
  const {fighter,phase,remaining,tuning}=combat;
  const x=fighter.body.center.x;
  const distance=Number.isFinite(combat.previousX)?Math.abs(x-combat.previousX):0;
  combat.previousX=x;
  combat.idleClock=(combat.idleClock || 0)+delta;
  combat.walkDistance=(combat.walkDistance || 0)+distance;
  const progress=(span,count)=>Math.min(count-1,Math.max(0,Math.floor((1-remaining/span)*count)));
  let frame=Math.floor(combat.idleClock/185)%6;
  if (phase==='move' && distance>.01) frame=6+Math.floor(combat.walkDistance/5)%8;
  else if (phase==='prepare') frame=14+progress(tuning.windup,6);
  else if (phase==='attack') frame=20+progress(200,4);
  else if (phase==='recover' && tuning.cooldown-remaining<470)
    frame=24+Math.min(5,Math.floor(Math.max(0,tuning.cooldown-remaining)*6/470));
  if (fighter.frame.name!==frame) fighter.setFrame(frame);
}
