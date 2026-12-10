// The artwork faces left. Test the player's Arcade body against the actual lit
// pixels of the displayed cel, including when the dragon turns to face right.
export function flameTouches(spans, sprite, body) {
  const x = sprite.x - sprite.displayWidth / 2;
  const y = sprite.y - sprite.displayHeight;
  const left = (body.left - x) / sprite.scaleX;
  const right = (body.right - x) / sprite.scaleX;
  const top = (body.top - y) / sprite.scaleY;
  const bottom = (body.bottom - y) / sprite.scaleY;
  const lo = sprite.flipX ? sprite.width - right : left;
  const hi = sprite.flipX ? sprite.width - left : right;
  return spans.some(([row, start, end]) => top < row + 1 && bottom > row && lo < end && hi > start);
}

const CHARGE = 680;
const FRAME_MS = 98;
const BREATH_END = CHARGE + 4 * FRAME_MS;

export default class EmberDragon {
  constructor(mode) {
    this.mode = mode;
    this.scene = mode.scene;
    const goal = mode.platforms.getChildren().at(-1);
    const floorY = this.scene.LOGICAL_FLOOR_Y;
    const gateX = Math.min(mode.worldWidth - 80, goal.x + 96);
    const x = Math.max(100, gateX - 124);
    mode.winZone.body.setSize(60, 125);
    mode.winZone.body.reset(gateX, floorY - 62.5);
    this.gate = this.scene.add.image(gateX, floorY + 6, 'ember_gate').setOrigin(.5, 1).setScale(1.6).setDepth(-1);
    this.bars = this.scene.add.graphics().setPosition(this.gate.x, this.gate.y).setDepth(-1);
    this.bars.fillStyle(0x95828a);
    for (const dx of [-16, 0, 16]) this.bars.fillRect(dx - 2, -105, 4, 79);
    this.bars.fillRect(-21, -48, 42, 4);
    this.sprite = this.scene.physics.add.sprite(x, this.scene.LOGICAL_FLOOR_Y, 'ember_dragon')
      .setOrigin(.5, 1).setScale(2).setImmovable(true).setDepth(1);
    this.sprite.body.setAllowGravity(false).setSize(60, 33).setOffset(70, 31);
    this.sprite.body.updateFromGameObject();
    this.masks = this.scene.cache.json.get('ember_fire');
    this.health = 4;
    this.meter = this.scene.add.graphics().setPosition(x, this.sprite.y - 120).setDepth(2);
    this.drawHealth();
    this.age = 0;
    this.elapsed = 0;
    this.phase = 'idle';
    this.colliders = [
      this.scene.physics.add.overlap(mode.meleeAttacks, this.sprite, (a, b) => {
        const attack = a === this.sprite ? b : a;
        if (attack.active && !attack.hasHit) {
          attack.hasHit = true;
          this.damage(attack.damage);
        }
      }),
      this.scene.physics.add.overlap(mode.projectiles, this.sprite, (a, b) => {
        const shot = a === this.sprite ? b : a;
        if (shot.active) {
          shot.deactivate();
          this.damage(shot.damage);
        }
      })
    ];
  }

  drawHealth() {
    this.meter.clear().fillStyle(0x201c2b).fillRect(-34, -2, 68, 11);
    for (let i = 0; i < 4; i++) {
      this.meter.fillStyle(i < this.health ? 0xf2a254 : 0x504554).fillRect(-31 + i * 16, 1, 14, 5);
    }
  }

  damage(amount) {
    if (this.defeated || this.scene.isGameOver || this.scene.isGamePaused) return;
    this.health = Math.max(0, this.health - amount);
    this.drawHealth();
    this.scene.fx?.projectileImpact(this.sprite.x, this.sprite.body.center.y);
    if (this.health) {
      this.sprite.setTintFill(0xffcc88);
      this.flashUntil = this.age + 75;
      return;
    }
    this.phase = 'defeated';
    this.sprite.disableBody(true, true);
    this.meter.setVisible(false);
    this.bars.setVisible(false);
    this.mode.awardScore(100);
    this.scene.fx?.popText(this.gate.x, this.gate.y - 100, 'Porte ouverte', '#ffe29b');
  }

  get defeated() { return this.phase === 'defeated'; }

  update(delta) {
    if (this.defeated || this.scene.physics.world.isPaused) return;
    this.age += delta;
    this.elapsed += delta;
    if (this.flashUntil && this.age >= this.flashUntil) {
      this.sprite.clearTint();
      this.flashUntil = 0;
    }
    const player = this.scene.player;
    if (this.phase === 'idle') {
      this.sprite.setFrame(Math.floor(this.age / 150) % 6);
      if (Math.abs(player.x - this.sprite.x) > 226 || Math.abs(player.body.bottom - this.sprite.y) > 150) return;
      this.sprite.setFlipX(player.x > this.sprite.x);
      this.elapsed = 0;
      this.spent = false;
      this.phase = 'charge';
    }
    if (this.elapsed < CHARGE) {
      this.sprite.setFrame(6 + Math.min(2, Math.floor(3 * this.elapsed / CHARGE)));
    } else if (this.elapsed < BREATH_END) {
      this.phase = 'breath';
      const index = 3 + Math.floor((this.elapsed - CHARGE) / FRAME_MS);
      this.sprite.setFrame(6 + index);
      if (!this.spent && flameTouches(this.masks[index], this.sprite, player.body)) {
        this.mode.pickups.contactDamage(player, this.sprite);
        this.spent = true;
      }
    } else {
      this.phase = this.elapsed >= BREATH_END + 1000 ? 'idle' : 'recover';
      this.sprite.setFrame(Math.floor(this.age / 150) % 6);
    }
  }

  destroy() {
    for (const collider of this.colliders) if (collider.world) collider.destroy();
    for (const object of [this.gate, this.bars, this.sprite, this.meter]) if (object.scene) object.destroy();
  }
}
