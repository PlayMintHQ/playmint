import { actorAim, setActorAim, fitCatalogActor } from '../assetPipeline/catalogWorldPreview.js';
import {weaponProfile,weaponMuzzle,launchWeaponProjectile,projectileImpactFx} from '../combat/weaponProfiles.js';
import { installHostileProjectile } from '../visualQuality/projectileArt.js';
import Phaser from 'phaser';
import Projectile from '../objects/Projectile';
import ContextBossCombat, { compatibleBossTexture } from '../bosses/Combat';
import { bossNotice, bossTuning } from '../bosses/profile';
import { bossProfile } from '../progression';
import { buildNavGrid, cellOf, segmentClear, steerPoint } from './arenaNav';

const BOLT_TEXTURE = 'arena-boss-bolt';
const NAME = 'Arena Champion';

export default class ArenaBoss {
  constructor(mode) {
    this.mode = mode;
    const { scene } = mode;
    this.tuning = bossProfile('shooter', scene.gameConfig.difficulty);
    this.unobstructedGrid = buildNavGrid({ width: mode.worldWidth, height: mode.worldHeight });
    const profile = scene.contextualBoss;
    const location = compatibleBossTexture(scene, profile) && this.spawnPoint(true);
    if (location) {
      const { x, y } = location;
      const boss = mode.enemies.create(x, y, profile.asset.key);
      const diameter = profile.collision.width;
      const inset = (boss.width - diameter) / 2;
      boss.body.setAllowGravity(false).setCircle(diameter / 2, inset, inset);
      boss.setDepth(3).setCollideWorldBounds(true);
      this.tuning = bossTuning(profile, scene.gameConfig.difficulty);
      boss.health = this.tuning.health;
      this.fighter = boss;
      this.side = 1;
      this.context = new ContextBossCombat(scene, boss, profile, this.tuning, {
        solids: () => mode.walkRects, collisionTargets: mode.cover ? [mode.cover] : [],
      });
      this.publish();
      scene.audio?.play('waveComplete');
      scene.fx?.burst(x, y, { color: this.tuning.color, count: 14, speed: 150 });
      return;
    }
    const { x, y } = this.spawnPoint();
    const boss = mode.createEnemy(x, y);
    if(scene.coherentWorld && scene.gameConfig.assetMeta?.bossDesign && scene.textures.exists('dyn_boss')){
      const size=Math.max(boss.displayWidth,boss.displayHeight)*1.6;
      boss.setTexture('dyn_boss').setScale(size/Math.max(boss.width,boss.height));
      const radius=Math.min(boss.width,boss.height)*0.32;
      boss.body.setCircle(radius,(boss.width-radius*2)/2,(boss.height-radius*2)/2);
      if(scene.catalogWorldPreview&&scene.gameConfig.assetMeta?.slots?.boss?.frames)fitCatalogActor(boss,scene.gameConfig.assetMeta.slots.boss.frames,scene.gameConfig.assetMeta?.modeReview==='cyber-arena'?100:76,true);
    }else{boss.setScale(boss.scaleX*1.6);if(!scene.coherentWorld)boss.setTint(0xf3a1ff);}
    boss.setDepth(3).setCollideWorldBounds(true);
    boss.health = this.tuning.health;
    this.fighter = boss;
    this.nextAttack = scene.time.now + 1200;
    this.side = 1;
    this.tell = scene.add.graphics().setDepth(4);
    this.projectiles = scene.physics.add.group({ classType: Projectile, maxSize: 16, runChildUpdate: true });
    if (!installHostileProjectile(scene,BOLT_TEXTURE,22,22)&&!scene.textures.exists(BOLT_TEXTURE)) {
      const art = scene.make.graphics({ add: false });
      art.fillStyle(0x39153b).fillCircle(11, 11, 11);
      art.fillStyle(0xff508a).fillCircle(11, 11, 8);
      art.fillStyle(0xfff0ae).fillCircle(11, 11, 4);
      art.generateTexture(BOLT_TEXTURE, 22, 22);
      art.destroy();
    }
    scene.physics.add.overlap(scene.player, this.projectiles, (_player, bolt) => this.impact(bolt, true));
    if (mode.cover) scene.physics.add.overlap(this.projectiles, mode.cover, (bolt) => this.impact(bolt));
    this.publish();
    scene.audio?.play('waveComplete');
    scene.fx?.burst(x, y, { color: 0xf3a1ff, count: 14, speed: 150 });
  }

  publish() {
    if (this.context) this.context.publish();
    else this.mode.scene.setBossHealth((this.mode.scene.coherentWorld&&this.mode.scene.gameConfig.assetMeta?.bossDesign?.name)||NAME, this.fighter.health, this.tuning.health, bossNotice(this.mode.scene.contextualBoss));
  }

  spawnPoint(contextual = false) {
    const { scene, navGrid, navDist } = this.mode;
    const { player } = scene;
    const { cols, cell, blocked, width, height } = navGrid || this.unobstructedGrid;
    let chosen = contextual ? null : { x: player.x, y: player.y };
    let best = Infinity;
    for (let idx = 0; idx < blocked.length; idx++) {
      if (blocked[idx]) continue;
      const x = (idx % cols + 0.5) * cell;
      const y = (Math.floor(idx / cols) + 0.5) * cell;
      if (x < 42 || y < 42 || x > width - 42 || y > height - 42) continue;
      const distance = Math.hypot(x - player.x, y - player.y);
      if (contextual && (distance < 135 || (navGrid && !Number.isFinite(navDist?.[idx])) ||
        !segmentClear(x, y, x, y, this.mode.walkRects, 24))) continue;
      const base = Math.abs(distance - 216) + (distance < 120 ? 400 : 0)
        + (Number.isFinite(navDist?.[idx]) ? 0 : 350);
      if (base >= best) continue;
      const score = base + (this.mode.hasLineOfSight(x, y, player.x, player.y) ? 0 : 200);
      if (score < best) { best = score; chosen = { x, y }; }
    }
    return chosen;
  }

  impact(projectile, player = false) {
    if (!projectile.active) return;
    projectileImpactFx(this.mode.scene,projectile);
    projectile.deactivate();
    if (player) this.mode.scene.damagePlayer();
  }

  update(time, delta) {
    const { mode, fighter } = this;
    if (!fighter.active) return;
    if (this.context) {
      this.context.update(delta, (distance) => this.navigate(distance, true));
      return;
    }
    const { scene, navGrid, navDist, walkRects } = mode;
    const { player } = scene;
    if (navGrid?.blocked[cellOf(navGrid, fighter.x, fighter.y)]) {
      const { x, y } = this.spawnPoint();
      fighter.body.reset(x, y);
    }
    const distance = Phaser.Math.Distance.Between(fighter.x, fighter.y, player.x, player.y);
    const angle = Phaser.Math.Angle.Between(fighter.x, fighter.y, player.x, player.y);
    const inSight = mode.hasLineOfSight(fighter.x, fighter.y, player.x, player.y);
    this.tell.clear().lineStyle(3, 0xff9bed, 0.85).strokeCircle(fighter.x, fighter.y, 34);

    if (this.releaseAt) {
      const spread = this.tuning.spread;
      fighter.body.setVelocity(0, 0);
      this.tell.lineStyle(2, 0xffb2d0, 0.6);
      for (let i = 0; i < spread; i++) {
        const direction = this.aim + (i - (spread - 1) / 2) * 0.24;
        this.tell.lineBetween(fighter.x, fighter.y,
          fighter.x + Math.cos(direction) * 270, fighter.y + Math.sin(direction) * 270);
      }
      if (time >= this.releaseAt) this.fire(time);
      return;
    }

    setActorAim(fighter,angle);
    if (time >= this.nextAttack && inSight && distance >= 105 && distance <= 440) {
      this.aim = angle;
      this.releaseAt = time + this.tuning.windup;
      fighter.setTintFill(0xffdd88);
      return;
    }

    this.navigate(distance);
  }

  navigate(distance, contextual = false) {
    const { mode, fighter } = this;
    const { scene, navGrid, navDist, walkRects } = mode;
    const { player } = scene;
    const angle = Phaser.Math.Angle.Between(fighter.x, fighter.y, player.x, player.y);
    const inSight = mode.hasLineOfSight(fighter.x, fighter.y, player.x, player.y);
    const attackRange = Phaser.Math.Clamp(mode.fireRange * 0.75, 140, 260);
    const speed = Phaser.Math.Clamp(mode.enemySpeed * 0.8, 68, 138);
    if (distance > attackRange || !inSight) {
      const target = navDist ? steerPoint(navGrid, navDist, walkRects,
        fighter.x, fighter.y, player.x, player.y, { pad: mode.navPad || 25 }) : player;
      const heading = Phaser.Math.Angle.Between(fighter.x, fighter.y, target.x, target.y);
      const vx = Math.cos(heading), vy = Math.sin(heading);
      if (contextual && !segmentClear(fighter.x, fighter.y, fighter.x + vx * 16, fighter.y + vy * 16, walkRects, 22)) {
        const clearX = segmentClear(fighter.x, fighter.y, fighter.x + vx * 16, fighter.y, walkRects, 22);
        const clearY = segmentClear(fighter.x, fighter.y, fighter.x, fighter.y + vy * 16, walkRects, 22);
        fighter.body.setVelocity(clearX ? vx * speed : 0, clearY ? vy * speed : 0);
      } else fighter.body.setVelocity(vx * speed, vy * speed);
    } else {
      const heading = angle + (distance < 105 ? Math.PI : this.side * Math.PI / 2);
      const vx = Math.cos(heading), vy = Math.sin(heading);
      if (segmentClear(fighter.x, fighter.y, fighter.x + vx * 46, fighter.y + vy * 46, walkRects, 25)) {
        fighter.body.setVelocity(vx * speed, vy * speed);
      } else {
        this.side *= -1;
        fighter.body.setVelocity(0, 0);
      }
    }
  }

  fire(time) {
    const { fighter, tuning, mode } = this;
    this.releaseAt = 0;
    this.nextAttack = time + tuning.cooldown;
    fighter._artAttackAt=mode.scene.time.now;
    if(mode.scene.coherentWorld)fighter.clearTint();else fighter.setTint(0xf3a1ff);
    this.tell.clear();
    for (let i = 0; i < tuning.spread; i++) {
      const direction = this.aim + (i - (tuning.spread - 1) / 2) * 0.24;
      const dx = Math.cos(direction), dy = Math.sin(direction);
      const projectile = this.projectiles.get();
      if (!projectile) break;
      if(mode.scene.gameConfig.assetMeta?.modeReview==='cyber-arena'){
        const p=weaponProfile('tankCannon'),aim={x:fighter.x+dx*400,y:fighter.y+dy*400};
        if(!launchWeaponProjectile(mode.scene,projectile,p,weaponMuzzle(fighter.body,aim,p),aim,245))projectile.deactivate();
        continue;
      }
      projectile.setTexture(BOLT_TEXTURE).setDepth(6);
      projectile.fireAt(fighter.x + dx * 36, fighter.y + dy * 36, fighter.x + dx * 100, fighter.y + dy * 100,
        Phaser.Math.Clamp(mode.moveSpeed * 1.08, 180, 300));
    }
    mode.scene.audio?.play('questShot');
  }

  finish() {
    if (this.context) {
      this.context.finish();
      return;
    }
    this.tell.clear();
    for (const projectile of this.projectiles.getChildren()) projectile.deactivate();
  }
}
