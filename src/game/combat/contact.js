// Arcade overlap calls these once per actual physics overlap. Retain the
// contact until at least one complete physics step reports separation.
export class EnemyContacts {
  constructor() {
    this.previous = new Set();
    this.current = new Set();
    this.damage = 0;
  }

  touch(enemy, damage) {
    if (this.current.has(enemy)) return;
    this.current.add(enemy);
    if (!this.previous.has(enemy)) this.damage = Math.max(this.damage, damage);
  }

  step() {
    const damage = this.damage;
    this.damage = 0;
    [this.previous, this.current] = [this.current, this.previous];
    this.current.clear();
    return damage;
  }
}

export function meleeSpacing(attacker, target, centerReach) {
  const horizontal = target.center.x - attacker.center.x;
  const verticalGap = Math.max(0, target.top - attacker.bottom, attacker.top - target.bottom);
  const halfSpan = (attacker.width + target.width) / 2;
  const gap = Math.max(0, Math.abs(horizontal) - halfSpan);
  const preferred = Math.max(5, Math.min(10, Math.round(attacker.width * 0.18)));
  const reach = Math.max(preferred + 4, centerReach - halfSpan);
  return { horizontal, gap, preferred, reach, halfSpan, distance: Math.hypot(gap, verticalGap) };
}

export function approachVelocity(offset, speed, delta, tolerance = 2) {
  if (Math.abs(offset) <= tolerance) return 0;
  return Math.sign(offset) * Math.min(speed, Math.abs(offset) / Math.max(delta / 1000, 1 / 60));
}
