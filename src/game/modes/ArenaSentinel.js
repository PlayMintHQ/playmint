import { playActor } from './arenaCast';
import { computeFlowField } from './arenaNav';
import { surfaceAt } from './arenaHazards';

const RANGE = 145;
const CHARGE = 1000;
const RECOVER = 700;

// Seek a reachable cell near the action without placing the boss on a wall, a pool or the player.
export function sentinelSpawn(mode) {
  const { player } = mode.scene;
  const grid = mode.navGrid;
  const cell = grid?.cell || 24;
  const distances = grid && computeFlowField(grid, player.x, player.y);
  let nearest = null, best = Infinity;
  for (let y = cell / 2; y < mode.worldHeight; y += cell) {
    for (let x = cell / 2; x < mode.worldWidth; x += cell) {
      if (Math.min(x, y, mode.worldWidth - x, mode.worldHeight - y) < 52) continue;
      const i = grid && Math.floor(y / cell) * grid.cols + Math.floor(x / cell);
      if (grid && (grid.blocked[i] || !Number.isFinite(distances[i]))) continue;
      if (surfaceAt(mode.arena, x, y, -35)) continue;
      const d = Math.hypot(x - player.x, y - player.y);
      if (d < 185) continue;
      const cost = Math.abs(d - 315) + (grid ? (distances[i] * cell - d) * 0.06 : 0);
      if (cost < best) { nearest = { x, y }; best = cost; }
    }
  }
  return nearest;
}

export default class ArenaSentinel {
  constructor(mode, fighter) {
    this.mode = mode;
    this.fighter = fighter;
    this.maximum = fighter.health;
    this.phase = 'move';
    this.remaining = 0;
    this.cooldown = 800;
    this.signal = mode.scene.add.graphics().setDepth(2.1);
    this.label = mode.scene.add.text(0, 0, 'SENTINELLE', {
      fontFamily: 'sans-serif', fontSize: '15px', fontStyle: 'bold', color: '#fff3de',
      stroke: '#1e1631', strokeThickness: 4
    }).setOrigin(0.5, 1).setDepth(5).setResolution(2);
  }

  update(delta) {
    const { fighter, mode, signal } = this;
    const player = mode.scene.player;
    const distance = Math.hypot(player.x - fighter.x, player.y - fighter.y);
    const inReach = distance < RANGE - 10 && mode.hasLineOfSight(fighter.x, fighter.y, player.x, player.y);
    this.cooldown = Math.max(0, this.cooldown - delta);
    this.remaining = Math.max(0, this.remaining - delta);
    if (this.phase === 'charge' && !this.remaining) {
      this.phase = 'pulse';
      this.remaining = 230;
      mode.scene.audio?.play('sentinelPulse');
      playActor(fighter, 'pulse');
      if (distance <= RANGE && mode.hasLineOfSight(fighter.x, fighter.y, player.x, player.y)) {
        mode.pickups.contactDamage(player, fighter);
      }
    } else if (this.phase === 'pulse' && !this.remaining) {
      this.phase = 'recover';
      this.remaining = RECOVER;
      playActor(fighter, 'recover');
    } else if (this.phase === 'recover' && !this.remaining) {
      this.phase = 'move';
      this.cooldown = 1350;
    } else if (this.phase === 'move' && !this.cooldown && inReach) {
      this.phase = 'charge';
      this.remaining = CHARGE;
      mode.scene.audio?.play('sentinelCharge');
      playActor(fighter, 'charge');
    }
    signal.clear();
    const x = fighter.x, y = fighter.y;
    if (this.phase === 'charge' || this.phase === 'pulse') {
      const pulse = this.phase === 'pulse';
      signal.fillStyle(0xff9b54, pulse ? 0.24 : 0.07).fillCircle(x, y, RANGE);
      signal.lineStyle(3, 0xffc279, 0.95).strokeCircle(x, y, RANGE);
      const inner = pulse ? RANGE : RANGE * (1 - this.remaining / CHARGE);
      signal.lineStyle(pulse ? 8 : 3, 0xff8058, 0.8).strokeCircle(x, y, inner);
    }
    this.label.setPosition(x, y - 59);
    signal.fillStyle(0x171421).fillRoundedRect(x - 45, y - 59, 90, 8, 3);
    signal.fillStyle(0xffa762).fillRect(x - 43, y - 57, 86 * fighter.health / this.maximum, 4);
    const stationary = this.phase !== 'move' || inReach;
    if (stationary) fighter.body.setVelocity(0, 0);
    if (this.phase === 'move' && inReach) playActor(fighter, 'idle');
    return stationary;
  }

  destroy() {
    this.label.destroy();
    this.signal.destroy();
  }
}
