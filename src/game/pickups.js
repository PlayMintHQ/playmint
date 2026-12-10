// Fixed local artwork and transient state. A saved game starts a fresh run.
export const PICKUPS = {
  heart:  { frame: 0, label: 'Cœur', color: '#ff728b' },
  ember:  { frame: 1, label: 'Boule de feu', color: '#ff9e59', duration: 12000, key: 'F' },
  blade:  { frame: 2, label: 'Lame de givre', color: '#9feaff', duration: 15000, key: 'E' },
  magnet: { frame: 3, label: 'Aimant', color: '#ff8999', duration: 8000 },
  shield: { frame: 4, label: 'Bouclier', color: '#79e9ed' },
  spread: { frame: 5, label: 'Tir triple', color: '#ffcc78', duration: 12000 },
  plasma: { frame: 6, label: 'Plasma', color: '#d3acff', duration: 10000 }
};

export function spawnPickup(group, type, x, y, size = 34) {
  const sprite = group.create(x, y, group.scene.activeTheme?.pickupTexture || 'run-pickups', PICKUPS[type].frame);
  sprite.pickupType = type;
  sprite.setDisplaySize(size, size).setDepth(4);
  sprite.body.setAllowGravity(false).setCircle(13, 3, 3);
  return sprite;
}

export class RunPickups {
  constructor(scene) {
    this.scene = scene;
    this.hearts = ['platformer', 'shooter'].includes(scene.gameConfig.gameType) ? 3 : null;
    this.power = null;
    this.remaining = 0;
    this.shield = false;
    this.recovery = 0;
  }

  publish() {
    window.dispatchEvent(new CustomEvent('pm-pickups', { detail: {
      runId: this.scene.gameConfig.saveRunId, hearts: this.hearts, shield: this.shield,
      power: this.power, seconds: Math.ceil(this.remaining / 1000)
    } }));
  }

  collect(sprite) {
    if (!sprite.active || this.scene.isGameOver || this.scene.isGamePaused) return;
    const type = sprite.pickupType;
    const item = PICKUPS[type];
    if (type === 'heart') {
      if (this.hearts >= 3) return;
      this.hearts++;
    } else if (type === 'shield') {
      this.shield = true;
    } else {
      this.power = type;
      this.remaining = item.duration;
    }
    const { x, y } = sprite;
    sprite.destroy();
    this.scene.audio?.play(type === 'heart' ? 'heal' : 'upgrade');
    this.scene.fx?.burst(x, y, { color: Number.parseInt(item.color.slice(1),16), count: 8, speed: 90, lifespan: 280 });
    this.scene.fx?.popText(x, y - 10, type === 'heart' ? '+1 ♥' : item.label, item.color);
    this.publish();
  }

  absorbObstacle(obstacle) {
    if (!this.shield) return false;
    this.shield = false;
    this.scene.fx?.popText(obstacle.x, obstacle.y - 36, 'Impact bloqué', PICKUPS.shield.color);
    obstacle.destroy();
    this.scene.audio?.play('ward');
    this.publish();
    return true;
  }

  contactDamage(player, enemy) {
    const scene = this.scene;
    if (this.recovery || enemy._dying || scene.isGameOver || scene.isGamePaused) return;
    this.hearts--;
    this.publish();
    if (this.hearts <= 0) {
      scene.hitObstacle(player, enemy, 'hit');
      return;
    }
    scene.audio?.play('playerDamage');
    this.recovery = 1400;
    scene.fx?.popText(player.x, player.body.top - 10, '−1 ♥', PICKUPS.heart.color);
  }

  update(delta) {
    if (this.recovery > 0) {
      this.recovery = Math.max(0, this.recovery - delta);
      this.scene.player.setAlpha(this.recovery && Math.floor(this.recovery / 100) % 2 ? 0.55 : 1);
    }
    if (!this.power) return;
    const before = Math.ceil(this.remaining / 1000);
    this.remaining = Math.max(0, this.remaining - delta);
    if (!this.remaining) this.power = null;
    if (Math.ceil(this.remaining / 1000) !== before) this.publish();
  }
}
