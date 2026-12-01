import { questAttackTiming } from '../combat/questAttackTiming.js';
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
    if (!scene.textures.exists(this.bolt)) {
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
    enemy.encounter = { role, wait: 650 + index % 4 * 210, aim: null, identity: this.roster.actors?.[role]?.verifiedIdentity };
  }

  impact(bolt, hitPlayer = false) {
    if (!bolt.active || this.scene.isGameOver || this.scene.isGamePaused) return;
    bolt.deactivate();
    this.scene.fx?.projectileImpact(bolt.x, bolt.y);
    if (hitPlayer) this.scene.damagePlayer();
  }

  beginFrame(enemies) {
    this.pressure = enemyPressure(this.scene.gameConfig.difficulty);
    this.windingUp = 0;
    for (const enemy of enemies) {
      if (enemy?.active && enemy.encounter?.aim) this.windingUp++;
    }
    this.markers.clear();
  }

  speed(role) {
    return enemyRoles[role].speed * this.pressure.speed;
  }

  clearLine(a, b, pad = 3) {
    return segmentClear(a.x, a.y, b.x, b.y, this.solids(), pad);
  }

  attackTiming(role) {
    if (this.sideView) return questAttackTiming(this.scene.gameConfig.difficulty, role);
    const { cooldown, windup } = this.pressure;
    const heavy = role === 'heavy';
    return { cooldown: cooldown + (heavy ? 260 : 0), windup: windup + (heavy ? 150 : 0), recovery: 300 + (heavy ? 260 : 0) };
  }

  isRecovering(enemy) {
    const { recovering, wait, recoveryEnd } = enemy.encounter;
    return recovering && wait > recoveryEnd;
  }

  update(enemy, delta, canPrepare = true) {
    const state = enemy.encounter;
    const from = enemy.body.center;
    const to = this.scene.player.body.center;
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const { role } = state;
    const ranged = role === 'ranged';
    const { reach } = enemyRoles[role];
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

    if (state.aim) {
      if (state.wait <= 0) {
        const aim = state.aim;
        state.aim = null;
        state.justAttacked = true;
        state.recovering = true;
        this.windingUp--;
        const timing = this.attackTiming(role);
        state.wait = timing.cooldown;
        state.recoveryEnd = timing.cooldown - timing.recovery;
        if (ranged) this.fire(enemy, aim);
        else {
          state.swing = { angle: Math.atan2(aim.y - from.y, aim.x - from.x), time: 150 };
          const inFront = (to.x - from.x) * (aim.x - from.x) + (to.y - from.y) * (aim.y - from.y) >= 0;
          if (inFront && inReach && this.clearLine(from, to, 0) &&
              !this.scene.physics.world.intersects(enemy.body, this.scene.player.body)) this.scene.damagePlayer();
        }
        return false;
      }
    } else if (canPrepare && state.wait <= 0 && inReach && (!ranged || distance >= MIN_SHOT_DISTANCE) &&
        this.windingUp < this.pressure.simultaneous && this.clearLine(from, to)) {
      state.recovering = false;
      state.aim = { x: to.x, y: to.y };
      state.windup = this.attackTiming(role).windup;
      state.wait = state.windup;
      this.windingUp++;
    }
    if (!state.aim) return false;

    const color = ranged ? 0xffdb84 : 0xffa276;
    const top = enemy.y - enemy.displayHeight * 0.5 - 10;
    if (this.sideView) {
      // The once-per-engagement “Alerted” cue is text. Attack preparation
      // uses a directional charge bar that fills up to the release frame.
      const progress = 1 - Math.max(0, state.wait) / state.windup;
      const isLeft = state.aim.x < from.x;
      const x = enemy.x - 12;
      const tip = enemy.x + (isLeft ? -15 : 15);
      this.markers.fillStyle(0x211727, 0.96).fillRoundedRect(x, top - 4, 24, 8, 2)
        .lineStyle(1, color, 1).strokeRoundedRect(x, top - 4, 24, 8, 2)
        .fillStyle(color, 1).fillRect(x + 2, top - 2, 20 * progress, 4)
        .fillTriangle(tip, top, enemy.x + (isLeft ? -10 : 10), top - 4, enemy.x + (isLeft ? -10 : 10), top + 4);
    } else {
      this.markers.fillStyle(0x211727, 0.92).fillCircle(enemy.x, top, 9)
        .lineStyle(1, color, 1).strokeCircle(enemy.x, top, 9)
        .fillStyle(color, 1).fillRect(enemy.x - 1, top - 5, 2, 6).fillRect(enemy.x - 1, top + 3, 2, 2);
    }
    if (ranged) {
      this.markers.lineStyle(1, color, 0.48).lineBetween(from.x, from.y, state.aim.x, state.aim.y);
    }
    return true;
  }

  fire(enemy, aim) {
    const from = enemy.body.center;
    const distance = Math.hypot(aim.x - from.x, aim.y - from.y);
    const offset = Math.max(enemy.body.halfWidth, enemy.body.halfHeight) + 12;
    if (distance <= offset || !this.clearLine(from, aim, 5)) return;
    const muzzle = {
      x: from.x + (aim.x - from.x) * offset / distance,
      y: from.y + (aim.y - from.y) * offset / distance,
    };
    const bolt = this.shots.get();
    if (!bolt) return;
    bolt.setTexture(this.bolt).setDepth(5);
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
