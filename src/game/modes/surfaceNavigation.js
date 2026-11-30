import { surfaceLanes } from './platformerPlacement.js';

export const clampTo = (x, lane) => Math.max(lane.left, Math.min(x, lane.right));
const middle = (lane) => (lane.left + lane.right) / 2;

function intersects(x, y, shape, solid) {
  return x + shape.right > solid.left + 0.1 && x + shape.left < solid.right - 0.1 &&
    y > solid.top + 0.1 && y + shape.top < solid.bottom - 0.1;
}

// A conservative downward crossing. Arcade uses a fixed semi-implicit step:
// the foot can be slightly lower than the analytic arc at the same time.
export function flightTime(rise, jump, gravity) {
  if (!Number.isFinite(jump) || !(gravity > 0)) return null;
  const available = jump ** 2 - 2 * gravity * rise;
  if (!(available > 0)) return null;
  const time = (jump + Math.sqrt(available)) / gravity;
  return time > 0 && time <= 8 ? time : null;
}

function trajectory(from, to, start, end, shape, motion, solids) {
  const { gravity, jump, speed } = motion;
  const impulse = jump;
  const duration = flightTime(from.y - to.y, impulse, gravity);
  if (!duration || Math.abs(end - start) > speed * duration * 0.92) return null;
  const vx = (end - start) / duration;
  const relevant = solids.filter((b) =>
    b.left < Math.max(start, end) + shape.right && b.right > Math.min(start, end) + shape.left);
  const steps = Math.ceil(duration * 90);
  for (let i = 1; i < steps; i++) {
    const t = duration * i / steps;
    const x = start + vx * t;
    const y = from.y - impulse * t + gravity * t ** 2 / 2;
    if (relevant.some((b) => (b !== to.support || y <= to.y - 5) &&
      (intersects(x, y, shape, b) || intersects(x, y + Math.min(gravity * t / 120, 4), shape, b)))) return null;
  }
  return { start, end, vx, impulse, duration, type: 'jump' };
}

function transition(from, to, shape, motion, solids) {
  if (Math.abs(to.y - from.y) < 1 && from.right >= to.left && to.right >= from.left) {
    return { type: 'run', start: clampTo(middle(to), from), end: clampTo(middle(from), to) };
  }
  const time = flightTime(from.y - to.y, motion.jump, motion.gravity);
  if (!time || Math.max(to.left - from.right, from.left - to.right) > time * motion.speed) return null;
  const ends = [...new Set([clampTo(middle(from), to), middle(to), to.left + 3, to.right - 3])];
  for (const end of ends) {
    const starts = [...new Set([
      clampTo(end, from), clampTo(to.support.left - shape.right - 16, from),
      clampTo(to.support.right - shape.left + 16, from), from.left, from.right, middle(from),
    ])];
    for (const start of starts) {
      const jump = trajectory(from, to, start, end, shape, motion, solids);
      if (jump) return jump;
    }
  }
  return null;
}

export function buildSurfaceGraph(surfaces, solids, shape, motion) {
  const nodes = surfaces.flatMap((support) => surfaceLanes(support, solids, shape)
    .map((lane) => ({ ...lane, support, edges: [] })));
  for (const from of nodes) {
    for (const to of nodes) {
      if (from === to) continue;
      const link = transition(from, to, shape, motion, solids);
      if (link) from.edges.push({ ...link, to });
    }
  }
  return nodes;
}

export function surfaceNear(nodes, x, footY) {
  let best = null, cost = Infinity;
  for (const node of nodes) {
    const d = Math.abs(node.y - footY) * 2 + Math.abs(clampTo(x, node) - x);
    if (d < cost) { cost = d; best = node; }
  }
  return best;
}

export function surfaceRoutes(start, failed = null) {
  if (!start) return new Map();
  const routes = new Map([[start, null]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const edge of queue[i].edges) {
      if (routes.has(edge.to) || failed?.has(edge)) continue;
      routes.set(edge.to, routes.get(queue[i]) || edge);
      queue.push(edge.to);
    }
  }
  return routes;
}
