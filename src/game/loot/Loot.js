import { stageRandom } from '../progression';
import { lootSkin, pickupTexture } from './art';
import { ageEffects, enemyReward, items, lootHud, runnerReward, setEffect } from './rules';
import { chestReward, canPlaceChest, markChestOpened } from './chests.js';

const MAX_PICKUPS = 10;
const MAGNET_RADIUS = 155;

export default class Loot {
  constructor(scene, policy, carried) {
    this.scene = scene;
    this.policy = policy;
    this.state = carried || { shield: false, effects: {}, drops: 0 };
    this.group = scene.physics.add.group({ maxSize: MAX_PICKUPS, allowGravity: false });
    this.ward = scene.add.graphics().setDepth(5).setVisible(false);
    this.collider = scene.physics.add.overlap(scene.player, this.group, (_player, pickup) => this.collect(pickup));
    this.skin = lootSkin(scene.gameConfig);
    this.seed = scene.gameConfig.layoutSeed || scene.gameConfig.gameId || scene.gameConfig.gameName || 'loot';
    this.hud = lootHud(this.state);
    this.chestsEnabled = scene.gameConfig.loot?.chests === true && ['loot_chest','loot_chest_open'].every(key=>scene.textures.exists(key));
    this.chestPlaced = false;
    this.chestAttempts = 0;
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
    if (type==='chest' && (!this.chestsEnabled||this.chestPlaced)) return null;
    if (items[type]?.localArt&&this.scene.gameConfig.projectilePowersEnabled!==true)return null;
    if (!items[type]?.modes.includes(this.scene.gameConfig.gameType) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const texture = pickupTexture(this.scene, this.skin, type);
    const pickup = this.group.get(x, y, texture);
    if (!pickup) return null;
    pickup.setTexture(texture).setDepth(3);
    const generated=texture.startsWith('loot_');
    const scale=generated?38/Math.max(pickup.width,pickup.height):this.scene.gameConfig.gameType==='platformer'?1.3:1;
    pickup.setScale(scale).enableBody(true,x,y,true,true);
    pickup.body.setAllowGravity(false).setSize(generated?Math.min(pickup.width,26/scale):23,generated?Math.min(pickup.height,26/scale):23,true);
    pickup.lootType = type;
    pickup.chestOpened = false;
    if(type==='chest')this.chestPlaced=true;
    pickup.lootMs = lifetime;
    return pickup;
  }

  dropEnemy(enemy, position) {
    if (!position || this.group.countActive(true) >= 5) return;
    const { gameConfig, progress } = this.scene;
    const random = this.roll();
    const reward = enemyReward({
      config: gameConfig, progress, shield: this.state.shield, policy: this.policy,
      elite: enemy.encounter?.role === 'heavy', random,
    });
    if (gameConfig.gameType==='shooter' && canPlaceChest({enabled:this.chestsEnabled,placed:this.chestPlaced,mode:'shooter'})) {
      if(this.spawn('chest',position.x,position.y,Infinity))return;
    }
    if (reward) this.spawn(reward, position.x, position.y);
  }

  rewardRunner(x, y, lifetime, reviewType) {
    if(!reviewType&&canPlaceChest({enabled:this.chestsEnabled,placed:this.chestPlaced,mode:'runner',attempt:++this.chestAttempts})){
      const chest=this.spawn('chest',x,y,lifetime);if(chest)return chest;
    }
    const reward = reviewType || runnerReward(this.policy, this.roll(), this.state.shield,this.scene.gameConfig.projectilePowersEnabled===true);
    return reward ? this.spawn(reward, x, y, lifetime) : null;
  }

  collect(pickup) {
    const { scene } = this;
    if (!pickup.active || scene.isGameOver || scene.isGamePaused || scene.stageComplete) return;
    const type = pickup.lootType;
    if(type==='chest'){
      if(!markChestOpened(pickup))return;
      const x=pickup.x,y=pickup.y;
      const reward=chestReward({mode:scene.gameConfig.gameType,hearts:scene.progress.hearts,maxHearts:scene.progress.maxHearts,shield:this.state.shield,random:this.roll()});
      const opened=scene.add.image(x,y,'loot_chest_open').setDepth(4);
      opened.setScale(38/Math.max(opened.width,opened.height));
      scene.tweens.add({targets:opened,alpha:0,y:y-12,duration:650,onComplete:()=>opened.destroy()});
      pickup.disableBody(true,true);
      if(reward){const gift=this.spawn(reward,x,y);if(gift)this.collect(gift);}
      scene.fx?.popText(x,y-40,'Treasure opened!','#ffe5a0');
      scene.audio?.play('projectileImpact');
      return;
    }
    if (type === 'heart') {
      if (scene.progress.hearts >= scene.progress.maxHearts) return;
      scene.progress.hearts++;
    } else if (type === 'gem') {
      const points = this.score(Math.max(100, (scene.gameConfig.coinValue ?? 25) * 4));
      scene.score += points;
      window.dispatchEvent(new CustomEvent('update-score', { detail: scene.score }));
      scene.fx?.pickup(pickup.x, pickup.y, points);
      pickup.disableBody(true, true);
      return;
    } else {
      if (type === 'shield' && this.state.shield) return;
      setEffect(this.state, type);
    }
    scene.fx?.pickup(pickup.x, pickup.y, 0, type === 'heart' ? 'heal' : type === 'shield' ? 'ward' : 'upgrade');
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
