import {GEMINI_ART_POLICY} from '../advanced/geminiArt.js';
import {simplifiedBoss,eliteBoss} from '../advanced/bossRecoveryContract.js';
import { offlineArtPreview } from '../advanced/environment.js';
import { usesRooftopArt } from '../advanced/rooftop.js';
import { bossLoaderPath } from './loaderPath.js';

const dimensions = {
  cinderwing:[122,82], sorcerer:[70,87], champion:[79,82], robot:[78,78],
  guardian:[86,86], arena:[80,80], district:[128,128],
};
const biomes = {
  medieval:'medieval', forest:'forest', ice:'ice', snow:'ice', space:'space',
  lava:'lava', volcanic:'lava', rooftop:'city', city:'city', cyberpunk:'city',
  sahel:'sahel', desert:'sahel',
};

// Select only catalogued, same-perspective art. Keep authored Hybrid boss art.
export function bossSheetFor(config, profile, progress) {
  if (!progress?.bossEnabled || !['shooter','platformer'].includes(config.gameType)) return null;
  if(config.artPolicy===GEMINI_ART_POLICY || config.assetMeta?.slots?.boss?.origin==='generated' || config.assetMeta?.slots?.boss?.artFamily)return null;
  const arena = config.gameType === 'shooter';
  const id = profile?.verified?.id;
  if (config.visualProfile !== 'advanced' && id !== 'dragon') return null;
  const theme = profile?.artDirection?.theme;
  const world = config.assetMeta?.advancedWorld?.brief.environment;
  let biome = biomes[world] || biomes[theme] || biomes[config.themeKey] || 'neutral';
  let actor = id;
  if (id === 'dragon') {
    actor = 'cinderwing';
    biome = theme === 'volcanic' ? 'volcanic' : 'copper';
  } else if (usesRooftopArt(config) && (profile?.requested?.origin !== 'explicit' || profile.verified?.name === 'District Command Tank')) {
    actor = 'district';
    biome = 'city';
  } else if (id === 'sorcerer' || id === 'champion') {
    biome = theme === 'forest' ? 'forest' : 'medieval';
  } else if (id === 'robot') {
    biome = theme === 'space' ? 'space' : 'city';
  } else {
    if (arena && config.assetMeta?.bossDesign && config.assetMeta?.slots?.boss) return null;
    actor = arena ? 'arena' : 'guardian';
  }
  const [frameWidth,frameHeight] = dimensions[actor];
  const key=actor+'-'+biome;
  return {key,url:'/assets/bosses/'+key+(actor==='cinderwing'?'.png':'.webp'),frameWidth,frameHeight};
}

export function preloadBossMotion(scene) {
  if (!offlineArtPreview) return;
  const {gameConfig, contextualBoss, progress} = scene;
  // Arena waves share a scene. Quest levels restart Phaser and preload again.
  if (gameConfig.gameType !== 'shooter' && progress.stage !== progress.levels) return;
  const sheet = bossSheetFor(gameConfig,contextualBoss,progress);
  if (!sheet || scene.textures.exists(sheet.key)) return;
  scene.load.spritesheet(sheet.key,bossLoaderPath(sheet.url),
    {frameWidth:sheet.frameWidth,frameHeight:sheet.frameHeight});
}

export function bossMotionTexture(scene) {
  if (!offlineArtPreview || simplifiedBoss(scene.gameConfig.assetMeta?.slots?.boss) || eliteBoss(scene.gameConfig.assetMeta?.slots?.boss)) return null;
  if(scene.gameConfig.assetMeta?.slots?.boss?.origin==='generated' && scene.textures.exists('dyn_boss') && scene.textures.get('dyn_boss').has(29))return 'dyn_boss';
  const authored=scene.gameConfig.assetMeta?.slots?.boss;
  if(authored?.artFamily && authored.frames?.clips && scene.textures.exists('dyn_boss'))return 'dyn_boss';
  if(scene.gameConfig.artPolicy===GEMINI_ART_POLICY)return null;
  const sheet = bossSheetFor(scene.gameConfig,scene.contextualBoss,scene.progress);
  return sheet && scene.textures.exists(sheet.key) && scene.textures.get(sheet.key).has(29) ? sheet.key : null;
}

function phaseFrame(elapsed, duration, count) {
  return Math.min(count-1,Math.max(0,Math.floor(elapsed/duration*count)));
}

export class BossMotion {
  constructor(fighter, overhead=false) {
    this.fighter=fighter;
    this.overhead=overhead;
    this.travel=0;
    this.clock=0;
    this.clips=fighter.texture?.key==='dyn_boss' && fighter.scene?.gameConfig.assetMeta?.slots?.boss?.frames?.clips;
    this.x=fighter.body.center.x;
    this.y=fighter.body.center.y;
  }

  update(delta,phase,elapsed=0,duration=1) {
    const {fighter}=this;
    const {x,y}=fighter.body.center;
    const distance=this.overhead ? Math.hypot(x-this.x,y-this.y) : Math.abs(x-this.x);
    this.x=x;
    this.y=y;
    this.clock+=delta;
    let frame=Math.floor(this.clock/185)%6;
    if (phase==='move' && distance>.01) {
      this.travel+=distance;
      frame=6+Math.floor(this.travel/5)%8;
    } else if (phase==='prepare') frame=14+phaseFrame(elapsed,duration,6);
    else if (phase==='attack') frame=20+phaseFrame(elapsed,duration,4);
    else if (phase==='recover' && elapsed<470) frame=24+phaseFrame(elapsed,470,6);
    if(this.clips){
      const clips=this.clips;
      const clip=phase==='prepare'?(clips.prepare || clips.attack?.slice(0,1)):
        phase==='attack'?clips.attack:phase==='recover'?(clips.recover || clips.hurt || clips.idle):
        phase==='move' && distance>.01?(clips.walk || clips.run):clips.idle;
      if(clip?.length){
        const index=phase==='move' && distance>.01?Math.floor(this.travel/5)%clip.length:
          ['prepare','attack','recover'].includes(phase)?phaseFrame(elapsed,Math.max(1,duration),clip.length):
          Math.floor(this.clock/185)%clip.length;
        frame=clip[index];
      }else frame=0;
    }
    if (fighter.frame.name!==frame) fighter.setFrame(frame);
  }

  updateCombat(combat,delta) {
    const {phase,remaining,pattern,tuning}=combat;
    const duration=phase==='prepare' ? tuning.windup+(pattern==='targeted-pulse'?170:0)
      : phase==='attack' ? (pattern==='charge'?465:200) : tuning.cooldown;
    this.update(delta,phase,duration-remaining,duration);
  }
}
