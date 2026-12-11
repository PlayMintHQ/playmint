import {setArenaHeading} from './arenaFacing.js';
import { fitGeminiShot } from '../visualQuality/projectileArt.js';
// Top-down encounter timing, locked aim and pooled shots from PlayMint's
// intelligent-enemies branch (c13231a), bound to the current library sprites.
import Projectile from '../objects/Projectile';
import { healthPreset } from '../progression.js';
import { segmentClear } from './arenaNav';

const pressure = {
  Easy:        { windup:930, cooldown:2500, speed:175, simultaneous:1 },
  Normal:      { windup:780, cooldown:2150, speed:205, simultaneous:1 },
  Hard:        { windup:680, cooldown:1860, speed:235, simultaneous:2 },
  'Ultra Hard':{ windup:610, cooldown:1610, speed:260, simultaneous:2 },
};

const drone = { reach:335, minRange:55, color:0xff68ab, delay:0, speedScale:.78, ranged:true };
const tank = { reach:315, minRange:55, color:0xffad59, delay:230, speedScale:.60, ranged:true };
const melee = { reach:92, minRange:0, color:0xff956b, delay:0, speedScale:1, ranged:false };

export default class ArenaEnemyCombat {
  constructor(mode) {
    this.mode = mode;
    const { scene, cover } = mode;
    this.markers = scene.add.graphics().setDepth(6);
    this.shots = scene.physics.add.group({classType:Projectile, maxSize:12, runChildUpdate:true});
    this.colliders = [];
    if (cover) this.colliders.push(scene.physics.add.overlap(cover, this.shots, (_wall, shot) => this.impact(shot)));
    this.colliders.push(scene.physics.add.overlap(scene.player, this.shots, (_player, shot) => this.impact(shot, true)));
    this.texture = 'arena-encounter-pulse';
    if (!scene.textures.exists(this.texture)) {
      const art = scene.make.graphics({add:false});
      art.fillStyle(0x632144).fillEllipse(12,7,24,14);
      art.fillStyle(0xffffff).fillEllipse(13,7,19,10);
      art.generateTexture(this.texture,24,14);
      art.destroy();
    }
  }

  arm(enemy, asset, index) {
    const weapon = asset === 'rooftop-tank' ? tank
      : ['rooftop-drone','rooftop-robot','alien-top','cyborg-top'].includes(asset) ? drone : melee;
    enemy.encounter = { weapon, wait:650 + index % 4 * 210, aim:null };
  }

  beginFrame(enemies) {
    this.markers.clear();
    this.tuning = pressure[healthPreset(this.mode.scene.gameConfig.difficulty).label];
    this.windingUp = enemies.filter(enemy => enemy.encounter?.aim).length;
  }

  update(enemy, delta) {
    const { scene } = this.mode;
    const state = enemy.encounter;
    const { weapon } = state;
    const from = enemy.body.center, to = scene.player.body.center;
    const distance = Math.hypot(to.x-from.x,to.y-from.y);
    state.wait -= Math.min(delta, 50);
    if (!state.aim) {
      if (distance < weapon.minRange || distance > weapon.reach ||
          !scene.cameras.main.worldView.contains(enemy.x, enemy.y) ||
          !this.clearLine(from,to)) return false;
      if (state.wait > 0 || this.windingUp >= this.tuning.simultaneous) {
        if (!weapon.ranged || distance > weapon.reach * .65) return false;
        enemy.body.stop();
        setArenaHeading(enemy,Math.atan2(to.y-from.y,to.x-from.x));
        scene.playActorMotion(enemy,'idle');
        return true;
      }
      state.aim = {x:to.x,y:to.y};
      state.wait = this.tuning.windup + weapon.delay;
      this.windingUp++;
    }
    const aim = state.aim;
    setArenaHeading(enemy,Math.atan2(aim.y-from.y,aim.x-from.x));
    enemy.body.stop();
    if (state.wait > 0) {
      const y = enemy.y - enemy.displayHeight * .42 - 9;
      this.markers.fillStyle(0x211727,.96).fillCircle(enemy.x,y,10)
        .lineStyle(2,weapon.color,1).strokeCircle(enemy.x,y,10)
        .fillStyle(0xffefd2).fillRect(enemy.x-1.5,y-6,3,7).fillRect(enemy.x-1.5,y+3,3,3);
      if (weapon.ranged) this.markers.lineStyle(2,weapon.color,.6).lineBetween(from.x,from.y,aim.x,aim.y);
      scene.playActorMotion(enemy,'idle');
    } else {
      this.windingUp--;
      state.aim = null;
      state.wait = this.tuning.cooldown + weapon.delay;
      if (weapon.ranged) this.fire(enemy,aim);
      else {
        scene.triggerActorMotion(enemy,'attack');
        const inFront = (to.x-from.x)*(aim.x-from.x)+(to.y-from.y)*(aim.y-from.y) >= 0;
        if (distance <= weapon.reach && inFront && this.clearLine(from,to)) scene.damagePlayer();
      }
    }
    return true;
  }

  clearLine(from,to) {
    return segmentClear(from.x,from.y,to.x,to.y,this.mode.coverRects,5);
  }

  fire(enemy,aim) {
    const { scene } = this.mode;
    const from = enemy.body.center;
    const angle = Math.atan2(aim.y-from.y,aim.x-from.x);
    const offset = Math.max(enemy.body.halfWidth,enemy.body.halfHeight)+10;
    if (Math.hypot(aim.x-from.x,aim.y-from.y) <= offset || !this.clearLine(from,aim)) return;
    const shot = this.shots.get();
    if (!shot) return;
    shot.setTexture(this.texture).setTint(enemy.encounter.weapon.color).setDepth(5);
    shot.fireAt(from.x+Math.cos(angle)*offset,from.y+Math.sin(angle)*offset,
      aim.x,aim.y,this.tuning.speed);
    shot.body.setSize(12,8,true);
    fitGeminiShot(shot, 'enemy');
    shot.body.updateFromGameObject();
    shot.body.prev.copy(shot.body.position);
    shot.body.prevFrame.copy(shot.body.position);
    shot.body.autoFrame.copy(shot.body.position);
    scene.triggerActorMotion(enemy,'attack');
  }

  impact(shot,hitPlayer=false) {
    if (!shot.active) return;
    shot.deactivate();
    const { scene } = this.mode;
    if (scene.isGameOver || scene.isGamePaused || scene.stageComplete) return;
    scene.fx?.projectileImpact(shot.x,shot.y);
    if (hitPlayer) scene.damagePlayer();
  }

  clear() {
    this.markers.clear();
    for (const shot of this.shots.getChildren()) if (shot.active) shot.deactivate();
  }

  destroy() {
    for (const collider of this.colliders) if (collider.active) collider.destroy();
    if (this.shots.scene) this.shots.destroy(true,true);
    if (this.markers.scene) this.markers.destroy();
  }
}
