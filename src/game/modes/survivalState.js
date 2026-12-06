export function createSurvivalState(durationMs = 60000) {
  const duration = Number.isFinite(durationMs) ? Math.min(120000, Math.max(15000, durationMs)) : 60000;
  return { duration, elapsed: 0, health: 3, maxHealth: 3, supplies: 0, protectedUntil: 0, status: 'playing' };
}
export function tickSurvival(s, delta) {
  if (s.status !== 'playing') return s;
  const elapsed = Math.min(s.duration, s.elapsed + Math.min(100, Math.max(0, Number(delta) || 0)));
  return { ...s, elapsed, status: elapsed >= s.duration ? 'won' : 'playing' };
}
export function hitSurvival(s) {
  if (s.status !== 'playing' || s.elapsed < s.protectedUntil) return s;
  const health = Math.max(0, s.health - 1);
  return { ...s, health, protectedUntil: s.elapsed + 1000, status: health ? 'playing' : 'lost' };
}
export function collectSurvival(s, kind) {
  if (s.status !== 'playing') return s;
  if (kind === 'heal') return { ...s, health: Math.min(s.maxHealth, s.health + 1) };
  if (kind === 'supply') return { ...s, supplies: s.supplies + 1 };
  return s;
}
