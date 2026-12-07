import {actorWeapon,weaponProfile,releaseDelay,weaponMuzzle,launchWeaponProjectile,projectileImpactFx} from '../combat/weaponProfiles.js';
import { installHostileProjectile } from '../visualQuality/projectileArt.js';
import { questAttackCooldown } from '../combat/questAttackTiming.js';
import { meleeSpacing } from '../combat/contact.js';
import Projectile from '../objects/Projectile';
import { segmentClear } from './arenaNav';
import { enemyPressure, enemyRoles } from './enemyRoster';

const MIN_SHOT_DISTANCE = 128;
const MAX_PROJECTILES = 12;

export default class EnemyCombat {
  constructor(scene, { roster, solids, collisionTargets, playerSpeed }) {
    this.scene = scene;
    this.roster = roster;
    this.sideView = roster.perspective === 'side-view';
    this.solids = solids;
    this.playerSpeed = playerSpeed;
    this.markers = scene.add.graphics().setDepth(6);
    this.shots = scene.physics.add.group({ classType: Projectile, maxSize: MAX_PROJECTILES, runChildUpdate: true });
    this.bolt = `encounter-${roster.artworkId}-bolt`;
    if (!installHostileProjectile(scene,this.bolt,20,8)&&!scene.textures.exists(this.bolt)) {
      const canvas = scene.textures.createCanvas(this.bolt, 20, 8);
      const ctx = canvas.context;
      ctx.fillStyle = roster.perspective === 'side-view' ? '#e99a45' : '#fb489b';
      ctx.fillRect(2, 3, 16, 2);
      ctx.fillRect(15, 2, 3, 4);
      ctx.fillStyle = '#fff2bf';
      ctx.fillRect(16, 3, 4, 2);
      ctx.fillRect(0, 2, 3, 4);
      canvas.refresh();
    }
    this.colliders = collisionTargets.map((target) =>
      scene.physics.add.overlap(target, this.shots, (_solid, bolt) => this.impact(bolt)));
    this.colliders.push(scene.physics.add.overlap(scene.player, this.shots, (_player, bolt) => this.impact(bolt, true)));
  }

  arm(enemy, role, index) {
    const profile = enemyRoles[role];
    enemy.health = profile.health;
    enemy.encounter = { role, wait: this.sideView ? 0 : 650 + index % 4 * 210, aim: null,
      identity: this.roster.actors?.[role]?.verifiedIdentity };
  }

  impact(bolt, hitPlayer = false) {
    if (!bolt.active || this.scene.isGameOver || this.scene.isGamePaused) return;
    projectileImpactFx(this.scene,bolt);
    bolt.deactivate();
    if (hitPlayer) this.scene.damagePlayer();
  }

  beginFrame(enemies) {
    this.pressure = enemyPressure(this.scene.gameConfig.difficulty);
    this.windingUp = 0;
    if (!this.sideView) {
      for (const enemy of enemies) {
        if (enemy?.active && enemy.encounter?.aim) this.windingUp++;
      }
    }
    this.markers.clear();
  }

  speed(role) {
    return enemyRoles[role].speed * this.pressure.speed;
  }

  clearLine(a, b, pad = 3) {
    return segmentClear(a.x, a.y, b.x, b.y, this.solids(), pad);
  }

  update(enemy, delta, canAttack = true) {
    const state = enemy.encounter;
    const from = enemy.body.center;
    const to = this.scene.player.body.center;
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const { role } = state;
    const cyber=this.scene.gameConfig.assetMeta?.modeReview==='cyber-arena';
    const weapon=actorWeapon(this.scene.gameConfig,role==='ranged'?'enemy_ranged':role==='chaser'?'enemy_chaser':'enemy')||(cyber&&role!=='chaser'?weaponProfile(role==='heavy'?'tankCannon':'dronePulse'):null);
    const ranged = weapon?weapon.kind==='ranged':role === 'ranged';
    const reach=cyber?(role==='heavy'?315:role==='chaser'?260:enemyRoles[role].reach):enemyRoles[role].reach;
    const spacing = !ranged && this.sideView
      ? meleeSpacing(enemy.body, this.scene.player.body, reach) : null;
    const inReach = spacing ? spacing.distance <= spacing.reach : distance <= reach;
    const arc = spacing ? enemy.body.halfWidth + spacing.reach : reach - 7;
    state.justAttacked = false;
    state.wait -= Math.min(delta, 50);
    if (state.swing) {
      state.swing.time -= delta;
      if (state.swing.time > 0) {
        const { angle, time } = state.swing;
        this.markers.lineStyle(role === 'heavy' ? 4 : 2, 0xffd4a5, time / 150)
          .beginPath().arc(from.x, from.y, arc, angle - 0.72, angle + 0.72).strokePath();
      } else state.swing = null;
    }

    if(this.sideView&&state.weaponWindup){
      const pending=state.weaponWindup;
      if(this.scene.time.now>=pending.releaseAt){
        state.weaponWindup=null;
        if(canAttack&&enemy.active&&!enemy._dying&&enemy.body.enable&&this.clearLine(enemy.body.center,pending.aim,5))this.fire(enemy,pending.aim,pending.weapon);
        state.wait=questAttackCooldown(this.scene.gameConfig.difficulty,role);
      }
      return true;
    }
    if (this.sideView) {
      if (!canAttack || state.wait > 0 || !inReach || !this.clearLine(from, to, ranged ? 5 : 0)) return false;
      if (ranged) {
        if(distance<MIN_SHOT_DISTANCE)return false;
        if(weapon?.kind==='ranged'){
          enemy._artAttackAt=this.scene.time.now;
          state.weaponWindup={aim:{x:to.x,y:to.y},weapon,releaseAt:this.scene.time.now+releaseDelay(weapon)};
          return true;
        }
        if(!this.fire(enemy,to))return false;
      } else {
        // Physics overlap already deals contact damage and respects shields.
        if (this.scene.physics.world.intersects(enemy.body, this.scene.player.body)) return false;
        state.swing = { angle: Math.atan2(to.y - from.y, to.x - from.x), time: 150 };
        this.scene.damagePlayer();
        if(weapon)this.scene.audio?.play(weapon.sound);
      }
      state.wait = questAttackCooldown(this.scene.gameConfig.difficulty, role);
      state.justAttacked = true;
      enemy._artAttackAt=this.scene.time.now;
      return true;
    }

    if (state.aim) {
      if (state.wait <= 0) {
        const aim = state.aim;
        state.aim = null;
        state.justAttacked = true;
        enemy._artAttackAt=this.scene.time.now;
        this.windingUp--;
        state.wait = this.pressure.cooldown + (role === 'heavy' ? 260 : 0);
        if (ranged) this.fire(enemy, aim,weapon);
        else {
          state.swing = { angle: Math.atan2(aim.y - from.y, aim.x - from.x), time: 150 };
          const inFront = (to.x - from.x) * (aim.x - from.x) + (to.y - from.y) * (aim.y - from.y) >= 0;
          if (inFront && inReach && this.clearLine(from, to, 0) &&
              !this.scene.physics.world.intersects(enemy.body, this.scene.player.body)) this.scene.damagePlayer();
        }
        return false;
      }
    } else if (canAttack && state.wait <= 0 && inReach && (!ranged || distance >= MIN_SHOT_DISTANCE) &&
        this.windingUp < this.pressure.simultaneous && this.clearLine(from, to)) {
      state.aim = { x: to.x, y: to.y };
      state.wait = this.pressure.windup + (role === 'heavy' ? 150 : 0);
      this.windingUp++;
    }
    if (!state.aim) return false;

    const color = ranged ? 0xffdb84 : 0xffa276;
    const top = enemy.y - enemy.displayHeight * 0.5 - 10;
    this.markers.fillStyle(0x211727, 0.92).fillCircle(enemy.x, top, 9)
      .lineStyle(1, color, 1).strokeCircle(enemy.x, top, 9)
      .fillStyle(color, 1).fillRect(enemy.x - 1, top - 5, 2, 6).fillRect(enemy.x - 1, top + 3, 2, 2);
    if (ranged) {
      this.markers.lineStyle(1, color, 0.48).lineBetween(from.x, from.y, state.aim.x, state.aim.y);
    }
    return true;
  }

  fire(enemy, aim, weapon=null) {
    if(weapon?.kind==='ranged'){
      const muzzle=weaponMuzzle(enemy.body,aim,weapon);
      if(!this.clearLine(enemy.body.center,aim,5)||Math.hypot(aim.x-enemy.body.center.x,aim.y-enemy.body.center.y)<=Math.hypot(muzzle.x-enemy.body.center.x,muzzle.y-enemy.body.center.y))return false;
      const bolt=this.shots.get();
      // Preserve hostile reaction time while player powers become faster.
      return launchWeaponProjectile(this.scene,bolt,weapon,muzzle,aim,Math.min(weapon.speed,260));
    }
    const from = enemy.body.center;
    const distance = Math.hypot(aim.x - from.x, aim.y - from.y);
    const offset = Math.max(enemy.body.halfWidth, enemy.body.halfHeight) + 12;
    if (distance <= offset || !this.clearLine(from, aim, 5)) return false;
    const muzzle = {
      x: from.x + (aim.x - from.x) * offset / distance,
      y: from.y + (aim.y - from.y) * offset / distance,
    };
    const bolt = this.shots.get();
    if (!bolt) return false;
    bolt.setTexture(this.bolt).setScale(1).setFlipX(false).setDepth(5);
    const speed = Math.min(this.pressure.projectileSpeed, Math.max(120, this.playerSpeed() * 1.35));
    bolt.fireAt(muzzle.x, muzzle.y, aim.x, aim.y, speed);
    const { body } = bolt;
    body.setSize(10, 8, true);
    body.updateFromGameObject();
    // A recycled Arcade body retains the previous physics position. Sync its
    // history to the muzzle so postUpdate cannot apply the teleport twice.
    body.prev.copy(body.position);
    body.prevFrame.copy(body.position);
    body.autoFrame.copy(body.position);
    return true;
  }

  clear() {
    for (const bolt of this.shots.getChildren()) if (bolt.active) bolt.deactivate();
    this.markers.clear();
  }

  destroy() {
    for (const collider of this.colliders) if (collider.active) collider.destroy();
    if (this.shots.scene) this.shots.destroy(true, true);
    if (this.markers.scene) this.markers.destroy();
  }
}
