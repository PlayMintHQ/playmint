import {arenaHeading,setArenaHeading} from '../modes/arenaFacing.js';
import { fitGeminiShot, installHostileProjectile } from '../visualQuality/projectileArt.js';
import Phaser from 'phaser';
import Projectile from '../objects/Projectile';
import { segmentClear } from '../modes/arenaNav';
import { bossNotice } from './profile';

const RADII = { 'arcane-rune': 48, 'targeted-pulse': 59, 'armored-strike': 96 };
const CHARGE_SPEED = 286;
const TELEGRAPH_DEPTH = 6;

export function compatibleBossTexture(scene, profile) {
  const asset = profile?.asset;
  if (!asset || !scene.textures.exists(asset.key)) return false;
  const frame = profile?.simplified?scene.textures.getFrame(asset.key,0):scene.textures.getFrame(asset.key);
  return frame?.width === asset.width && frame?.height === asset.height;
}

export default class ContextBossCombat {
  constructor(scene, fighter, profile, tuning, { solids, collisionTargets, lane = null }) {
    Object.assign(this, { scene, fighter, profile, tuning, solids, lane });
    this.remaining = 1250;
    this.cycle = 0;
    this.phase = 'idle';
    this.markers = scene.add.graphics().setDepth(TELEGRAPH_DEPTH);
    this.shots = scene.physics.add.group({ classType: Projectile, maxSize: tuning.projectile.maximumLive, runChildUpdate: true });
    scene.physics.add.overlap(scene.player, this.shots, (_player, shot) => this.impact(shot, true));
    for (const target of collisionTargets) {
      scene.physics.add.overlap(target, this.shots, (_solid, shot) => this.impact(shot, false));
    }
    this.shotTexture = profile.asset.key + '-shot';
    if (!installHostileProjectile(scene,this.shotTexture,24,14)&&!scene.textures.exists(this.shotTexture)) {
      const art = scene.make.graphics({ add: false });
      if (tuning.projectile.type === 'flame') {
        art.fillStyle(0xb1364e).fillTriangle(0, 7, 17, 0, 17, 14);
        art.fillStyle(0xff673a).fillEllipse(15, 7, 18, 14);
        art.fillStyle(0xffe69b).fillEllipse(17, 7, 12, 8);
      } else {
        art.fillStyle(0x2479a5).fillEllipse(12, 7, 24, 14);
        art.fillStyle(tuning.color).fillEllipse(14, 7, 19, 10);
        art.fillStyle(0xfafcff).fillEllipse(17, 7, 9, 5);
      }
      art.generateTexture(this.shotTexture, 24, 14);
      art.destroy();
    }
  }

  publish() {
    this.scene.setBossHealth(this.profile.verified.name, this.fighter.health, this.tuning.health, bossNotice(this.profile, true));
  }

  setPhase(phase) {
    if (this.phase === phase) return;
    this.phase = phase;
    if(phase==='attack')this.fighter._artAttackAt=this.scene.time.now;
    this.fighter.emit('boss-animation', phase, this.pattern);
    this.restoreTint();
  }

  hurt() {
    this.fighter.emit('boss-animation', 'hurt', this.pattern);
  }

  restoreTint() {
    if (!this.fighter.active) return;
    if (this.phase === 'prepare' && !this.motion) this.fighter.setTintFill(this.tuning.color);
    else this.fighter.clearTint();
  }

  patternFor(distance) {
    const { attacks } = this.profile;
    if (attacks[0] === 'charge') return distance < 87 ? 'armored-strike' : 'charge';
    if (attacks.length === 1) return attacks[0];
    const phaseTwo = this.fighter.health <= this.tuning.health / 2;
    return attacks[this.cycle % (phaseTwo ? attacks.length : 2)];
  }

  muzzle() {
    const [offsetX, offsetY] = this.profile.animation.anchor;
    const { fighter, lane } = this;
    if (!lane) return { x: fighter.x + Math.cos(arenaHeading(fighter)) * offsetX, y: fighter.y + Math.sin(arenaHeading(fighter)) * offsetX };
    return { x: fighter.x + this.facing * offsetX, y: fighter.body.bottom + offsetY };
  }

  update(delta, navigate) {
    const { scene, fighter, lane } = this;
    const target = scene.player.body.center;
    const center = fighter.body.center;
    const distance = Math.hypot(center.x - target.x, center.y - target.y);
    const facing = Math.sign(target.x - center.x) || 1;
    this.markers.clear();
    this.remaining -= Math.min(delta, 50);

    if (this.phase === 'prepare') {
      this.drawWarning();
      if (this.remaining <= 0) this.release();
      return;
    }
    if (this.phase === 'attack') {
      if (this.pattern === 'charge') this.updateCharge();
      else if (this.hitZone) this.drawZone(this.hitZone, true);
      if (this.remaining <= 0) {
        fighter.body.setVelocity(0, 0);
        this.hitZone = null;
        this.setPhase('recover');
        this.remaining = this.tuning.cooldown;
      }
      return;
    }
    if (this.phase === 'recover') {
      if (this.remaining > 0) return;
      this.setPhase('idle');
    }

    const pattern = this.patternFor(distance);
    this.facing = facing;
    if (lane) fighter.setFlipX(facing < 0);
    else setArenaHeading(fighter,Math.atan2(target.y - center.y, target.x - center.x));
    const from = this.muzzle();
    const range = pattern === 'armored-strike' ? [0, 96] : pattern === 'charge' ? [85, 206] : lane ? [104, 305] : [112, 410];
    if (this.remaining <= 0 && distance >= range[0] && distance <= range[1] &&
        segmentClear(from.x, from.y, target.x, target.y, this.solids(), 4)) {
      this.pattern = pattern;
      this.target = { x: target.x, y: target.y };
      this.aim = Math.atan2(target.y - from.y, target.x - from.x);
      this.hitZone = RADII[pattern] ? { ...(pattern === 'armored-strike' ? { x: center.x, y: center.y } : this.target), radius: RADII[pattern] } : null;
      this.rays = this.hitZone || pattern === 'charge' ? [] : this.projectileRays(from);
      this.setPhase('prepare');
      this.remaining = this.tuning.windup + (pattern === 'targeted-pulse' ? 170 : 0);
      fighter.body.setVelocityX(0);
      if (!lane) fighter.body.setVelocityY(0);
      this.drawWarning();
      return;
    }

    const approachRange=pattern==='armored-strike'?70:pattern==='charge'?125:lane?145:190;
    navigate(distance,approachRange);
    this.setPhase(Math.abs(fighter.body.velocity.x) + Math.abs(fighter.body.velocity.y) > 5 ? 'move' : 'idle');
  }

  drawZone({ x, y, radius }, impact) {
    this.markers.fillStyle(this.tuning.color, impact ? 0.53 : 0.14).fillCircle(x, y, radius);
    this.markers.lineStyle(impact ? 4 : 3, this.tuning.color, 0.95).strokeCircle(x, y, radius);
    if (!impact) {
      const inner = radius * Math.max(0.1, this.remaining / (this.tuning.windup + 170));
      this.markers.lineStyle(2, 0xffffff, 0.7).strokeCircle(x, y, inner);
    }
  }

  directions() {
    const count = this.pattern === 'energy-volley' ? this.tuning.spread
      : this.pattern === 'fire-breath' ? Math.min(2, this.tuning.spread) : 1;
    return Array.from({ length: count }, (_, i) => this.aim + (i - (count - 1) / 2) * 0.24);
  }

  drawWarning() {
    if (this.hitZone) {
      this.drawZone(this.hitZone, false);
      return;
    }
    const { x, y } = this.muzzle();
    if(this.pattern==='charge' && !this.lane){
      this.markers.lineStyle(5,this.tuning.color,.75).lineBetween(x,y,x+Math.cos(this.aim)*155,y+Math.sin(this.aim)*155);
      return;
    }
    if (this.pattern === 'charge') {
      const stop = Phaser.Math.Clamp(this.fighter.x + this.facing * 155, this.lane.left, this.lane.right);
      this.markers.fillStyle(this.tuning.color, 0.34).fillRect(Math.min(x, stop), this.lane.y - 6, Math.abs(stop - x), 6);
      return;
    }
    this.markers.lineStyle(this.pattern === 'charged-bolt' ? 5 : 2, this.tuning.color, 0.8);
    for (const ray of this.rays) this.markers.lineBetween(x, y, x + ray.dx * ray.length, y + ray.dy * ray.length);
  }

  projectileRays(from) {
    const solids = this.solids();
    const speed = this.tuning.projectileSpeed + (this.pattern === 'charged-bolt' ? 35 : 0);
    return this.directions().map((angle) => {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      let low = 0, high = speed * (this.lane ? 1.5 : 1.85);
      for (let step = 0; step < 7; step++) {
        const mid = (low + high) / 2;
        if (segmentClear(from.x, from.y, from.x + dx * mid, from.y + dy * mid, solids, 7)) low = mid;
        else high = mid;
      }
      return { dx, dy, length: low, speed };
    });
  }

  release() {
    const { scene, fighter, pattern, hitZone } = this;
    this.setPhase('attack');
    this.cycle++;
    this.remaining = pattern === 'charge' ? 465 : 200;
    if (pattern === 'charge') {
      this.updateCharge();
      return;
    }
    if (hitZone) {
      const player = scene.player.body;
      const x = Phaser.Math.Clamp(hitZone.x, player.left, player.right);
      const y = Phaser.Math.Clamp(hitZone.y, player.top, player.bottom);
      if (Math.hypot(x - hitZone.x, y - hitZone.y) <= hitZone.radius &&
          (pattern !== 'armored-strike' || (this.profile.generated && !this.lane) ||
           (this.facing * (player.center.x - hitZone.x) >= 0 &&
            (this.profile.generated || !scene.physics.world.intersects(fighter.body, player)))) &&
          segmentClear(hitZone.x, hitZone.y, x, y, this.solids())) scene.damagePlayer();
      scene.fx?.burst(hitZone.x, hitZone.y, { color: this.tuning.color, count: 10, speed: 105 });
    } else {
      const from = this.muzzle();
      for (const { dx, dy, length, speed } of this.rays) {
        if (length < 16) continue;
        const x = from.x + dx * 14;
        const y = from.y + dy * 14;
        if (!segmentClear(from.x, from.y, x, y, this.solids(), 8)) continue;
        const shot = this.shots.get();
        if (!shot) break;
        shot.setTexture(this.shotTexture).setDepth(TELEGRAPH_DEPTH);
        shot.fireAt(x, y, x + dx, y + dy, speed);
        shot.body.setSize(this.tuning.projectile.width, this.tuning.projectile.height, true);
        fitGeminiShot(shot, 'boss');
        shot.lifespan = this.lane ? 1500 : 1850;
      }
      scene.fx?.burst(from.x, from.y, { color: this.tuning.color, count: 8, speed: 100 });
    }
    scene.audio?.play('questShot');
    fighter.body.setVelocityX(0);
  }

  updateCharge() {
    const { fighter, facing, lane } = this;
    if(!lane){
      const vx=Math.cos(this.aim),vy=Math.sin(this.aim);
      if(!segmentClear(fighter.x,fighter.y,fighter.x+vx*15,fighter.y+vy*15,this.solids(),18)){
        fighter.body.setVelocity(0,0);this.remaining=0;return;
      }
      fighter.body.setVelocity(vx*CHARGE_SPEED,vy*CHARGE_SPEED);return;
    }
    const distance = facing > 0 ? lane.right - fighter.x : fighter.x - lane.left;
    fighter.body.setVelocityX(facing * Phaser.Math.Clamp((distance - 4) * 8, 0, CHARGE_SPEED));
  }

  impact(shot, hitPlayer) {
    if (!shot.active || this.scene.isGameOver || this.scene.isGamePaused) return;
    shot.deactivate();
    this.scene.fx?.projectileImpact(shot.x, shot.y);
    if (hitPlayer) this.scene.damagePlayer();
  }

  clearAttacks() {
    this.markers.clear();
    for (const shot of this.shots.getChildren()) shot.deactivate();
  }

  finish() {
    this.setPhase('defeat');
    this.clearAttacks();
    this.scene.fx?.burst(this.fighter.x, this.fighter.y, { color: this.tuning.color, count: 16, speed: 185 });
  }
}
