import { gearArt } from '../loot/gearArt';
import { blades,launchers,powers,questGear } from './questGear';
import { stageRandom } from '../progression';
import { lootSkin, pickupTexture } from './art';
import { ageEffects, enemyReward, items, lootHud, runnerReward, setEffect } from './rules';

const MAX_PICKUPS = 10;
const MAGNET_RADIUS = 155;

function sceneHeartFeedback(scene, x, y) {
  scene.fx?.burst(x, y, { color: 0xff627c, count: 8, speed: 70 });
}

export default class Loot {
  constructor(scene, policy, carried) {
    this.scene = scene;
    this.policy = policy;
    this.state = carried || { shield: false, effects: {}, drops: 0 };
    if(scene.gameConfig.questEquipment===1) this.state.gear ??= questGear(scene.gameConfig);
    this.group = scene.physics.add.group({ maxSize: MAX_PICKUPS, allowGravity: false });
    this.ward = scene.add.graphics().setDepth(5).setVisible(false);
    this.collider = scene.physics.add.overlap(scene.player, this.group, (_player, pickup) => this.collect(pickup));
    this.skin = lootSkin(scene.gameConfig);
    this.seed = scene.gameConfig.layoutSeed || scene.gameConfig.gameId || scene.gameConfig.gameName || 'loot';
    this.hud = lootHud(this.state);
    this.review = (import.meta.env.DEV || import.meta.env.PLAYMINT_REVIEW_ROUTES) && scene.gameConfig.lootReview;
  }

  startReview(mode) {
    if (!this.review) return;
    const { scene } = this;
    const { x, y } = scene.player;
    if (scene.gameConfig.gameType === 'shooter') {
      this.spawn('heart', x, y + 100);
      this.spawn('shield', x, y - 100);
      this.spawn('triple', x - 100, y);
      this.spawn('rapid', x + 100, y);
      this.spawn('pierce', x + 65, y - 67);
    } else if (scene.gameConfig.gameType === 'platformer') {
      const floor = mode.floorBodies[0].top;
      this.spawn('melee', x + 135, floor - 18);
      this.spawn('shield', x + 225, floor - 18);
    } else {
      const floor = scene.LOGICAL_FLOOR_Y;
      for (const [type, dx, dy] of [['gem', 265, 85], ['magnet', 411, 20], ['shield', 543, 20], ['double', 675, 44]]) {
        if (mode.terrain && !mode.terrain.allowsObstacle(x + dx)) continue;
        this.spawn(type, x + dx, floor - dy)?.body.setVelocityX(-mode.runSpeed);
      }
    }
  }

  roll() {
    const random = stageRandom(`${this.seed}:${++this.state.drops}`, this.scene.progress.stage);
    random(); // Decorrelate neighboring drop ordinals before sampling.
    return random;
  }

  has(type) {
    if (type === 'shield') return this.state.shield;
    return this.state.effects[items[type]?.slot]?.type === type;
  }

  score(value) {
    return this.has('double') ? value * 2 : value;
  }

  spawn(type, x, y, lifetime = this.policy.lifetime) {
    if (!items[type]?.modes.includes(this.scene.gameConfig.gameType) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    if(!this.scene.gameConfig.actionProjectileEnabled && this.scene.gameConfig.gameType==='platformer' && [...launchers,...powers].includes(type))return null;
    const texture = pickupTexture(this.scene, this.skin, type);
    const pickup = this.group.get(x, y, texture);
    if (!pickup) return null;
    pickup.setTexture(texture).setDepth(3).enableBody(true, x, y, true, true);
    pickup.body.setAllowGravity(false).setSize(23, 23, true);
    pickup.lootType = type;
    if(this.state.gear)gearArt(pickup,()=>pickup.lootType,'pickup');
    if (type === 'heart') sceneHeartFeedback(this.scene, x, y);
    pickup.lootMs = lifetime;
    return pickup;
  }

  dropEnemy(enemy, position) {
    if (!position || this.group.countActive(true) >= 5) return;
    const { gameConfig, progress } = this.scene;
    const random = this.roll();
    this.state.defeated = (this.state.defeated || 0) + 1;
    const supplies = gameConfig.loot?.regularDrops;
    const questHeart = supplies && gameConfig.gameType === 'platformer' && progress.maxHearts > 0 &&
      (this.state.defeated - 1) % 3 === 0;
    const arenaSupply = supplies && gameConfig.gameType === 'shooter' && this.state.defeated % 2 === 1;
    const reward = questHeart ? 'heart' : enemyReward({
      config: gameConfig, progress, shield: this.state.shield, policy: this.policy,
      elite: enemy.encounter?.role === 'heavy', random,
    });
    const type = reward || (arenaSupply && ['rapid','pierce','triple'][Math.floor(this.state.defeated / 2) % 3]);
    if (type) this.spawn(type, position.x, position.y);
  }

  rewardRunner(x, y, lifetime, reviewType) {
    const reward = reviewType || runnerReward(this.policy, this.roll(), this.state.shield);
    return reward ? this.spawn(reward, x, y, lifetime) : null;
  }

  collect(pickup) {
    const { scene } = this;
    if (!pickup.active || scene.isGameOver || scene.isGamePaused || scene.stageComplete) return;
    const type = pickup.lootType;
    if (type === 'heart') {
      if (scene.progress.hearts >= scene.progress.maxHearts) return;
      scene.progress.hearts++;
      scene.audio?.play('pickup');
      sceneHeartFeedback(scene, pickup.x, pickup.y);
    } else if (type === 'gem') {
      const points = this.score(Math.max(100, (scene.gameConfig.coinValue ?? 25) * 4));
      scene.score += points;
      window.dispatchEvent(new CustomEvent('update-score', { detail: scene.score }));
      scene.fx?.pickup(pickup.x, pickup.y, points);
      pickup.disableBody(true, true);
      return;
    } else {
      if(this.state.gear && blades.includes(type))this.state.gear.blade=type;
      else if(this.state.gear && launchers.includes(type)){this.state.gear.launcher=type;this.state.gear.projectile=null;}
      else setEffect(this.state, type);
      scene.audio?.play('pickup');
    }
    scene.fx?.pickup(pickup.x, pickup.y, 0);
    scene.fx?.popText(pickup.x, pickup.y - 16, type === 'heart' ? '+1 heart' : items[type].label, '#adffda');
    pickup.disableBody(true, true);
    this.updateHud(true);
  }

  absorb() {
    if (!this.state.shield) return false;
    this.state.shield = false;
    const { scene } = this;
    const { x, y } = scene.player.body.center;
    scene.fx?.burst(x, y, { color: 0x7ceeff, count: 10, speed: 125 });
    scene.fx?.popText(x, y - 25, 'Shield absorbed hit', '#adf5ff');
    scene.audio?.play('projectileImpact');
    this.updateHud(true);
    return true;
  }

  attract(sprite, scrollSpeed) {
    const { x, y } = this.scene.player.body.center;
    const dx = x - sprite.x, dy = y - sprite.y;
    const distance = Math.hypot(dx, dy);
    if (this.has('magnet') && distance > 1 && distance < MAGNET_RADIUS) {
      const speed = scrollSpeed + 235;
      sprite.body.setVelocity(dx * speed / distance, dy * speed / distance);
      return;
    }
    sprite.body.setVelocity(-scrollSpeed, 0);
  }

  tick(delta, runner) {
    const step = Math.min(delta, 67);
    const expired = ageEffects(this.state, step);
    const { scene } = this;
    if (expired.length) {
      const { x, y } = scene.player.body.center;
      scene.fx?.popText(x, y - 25, `${items[expired[0]].label} ended`, '#d8cff6');
    }
    for (const pickup of this.group.getChildren()) {
      if (!pickup.active) continue;
      pickup.lootMs -= step;
      if (pickup.lootMs <= 0 || (runner && pickup.x < -90)) pickup.disableBody(true, true);
      else if (runner) {
        if (pickup.lootType === 'gem') this.attract(pickup, runner.runSpeed);
        else pickup.body.setVelocityX(-runner.runSpeed);
      }
    }
    const show = this.state.shield || this.has('magnet');
    this.ward.setVisible(show);
    if (show) {
      const { center, halfWidth, halfHeight } = scene.player.body;
      const radius = Math.max(halfWidth, halfHeight) + 10;
      this.ward.setPosition(center.x, center.y);
      if (radius !== this.wardRadius) {
        this.wardRadius = radius;
        this.ward.clear().lineStyle(2, 0x7ceeff, 0.8).strokeCircle(0, 0, radius);
      }
    }
    if (Object.keys(this.state.effects).length || expired.length) this.updateHud();
  }

  updateHud(force = false) {
    const next = lootHud(this.state);
    if(this.state.gear){
      const {blade,launcher}=this.state.gear;
      next.unshift({type:blade,seconds:null});
      if(this.scene.gameConfig.actionProjectileEnabled)next.unshift({type:launcher,seconds:null});
    }
    if (!force && next.length === this.hud.length && next.every((effect, i) =>
      effect.type === this.hud[i].type && effect.seconds === this.hud[i].seconds)) return;
    this.hud = next;
    this.scene.publishProgress();
  }

  destroy() {
    if (this.collider.active) this.collider.destroy();
    if (this.group.scene) this.group.destroy(true, true);
    if (this.ward.scene) this.ward.destroy();
  }
}
