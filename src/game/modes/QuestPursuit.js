import { observeQuestTarget, questEngagementMemory } from '../combat/questEngagement.js';
import { approachVelocity, meleeSpacing } from '../combat/contact.js';
import { enemyRoles } from './enemyRoster';
import { segmentClear } from './arenaNav';
import { enemyFootprint } from './platformerPlacement';
import { buildSurfaceGraph, clampTo, surfaceNear, surfaceRoutes } from './surfaceNavigation';
import { healthPreset } from '../progression';

const grounded = (body) => body.blocked.down || body.touching.down;
const tierRange = { Easy: 300, Normal: 420, Hard: 490, 'Ultra Hard': 560 };

export default class QuestPursuit {
  constructor(mode, surfaces, solids, startX) {
    this.mode = mode;
    this.solids = solids;
    this.surfaces = surfaces;
    this.graphs = new Map();
    this.engagementMemory = questEngagementMemory(mode.scene.gameConfig);
    const { player } = mode.scene;
    player.body.updateFromGameObject();
    this.heroShape = { left: -player.body.halfWidth - 5, right: player.body.halfWidth + 5, top: -player.body.height - 3 };
    this.heroNodes = buildSurfaceGraph(surfaces, solids, this.heroShape,
      { speed: mode.moveSpeed * 0.81, jump: mode.jumpForce * 0.94, gravity: mode.gravity });
    const spawn = surfaceNear(this.heroNodes, startX, mode.scene.LOGICAL_FLOOR_Y);
    this.reachableLanes = [...surfaceRoutes(spawn).keys()];
    this.accessible = new Set(this.reachableLanes.map((node) => node.support));
  }

  arm(enemy, index) {
    const { mode } = this;
    const role = enemy.encounter.role;
    const shape = enemyFootprint(enemy);
    const signature = [role, shape.left, shape.right, shape.top].join(':');
    let nav = this.graphs.get(signature);
    if (!nav) {
      const motion = {
        gravity: mode.gravity,
        jump: Math.min(640, mode.jumpForce * 0.96),
        speed: Math.min(mode.moveSpeed * 0.86, role === 'heavy' ? 223 : 278),
      };
      nav = { nodes: buildSurfaceGraph(this.surfaces.filter((s) => this.accessible.has(s)), this.solids, shape, motion), motion };
      this.graphs.set(signature, nav);
    }
    const home = surfaceNear(nav.nodes, enemy.x, enemy.body.bottom);
    enemy.pursuit = {
      ...nav, home, direction: 1, state: 'patrol', clock: 0, rethink: index * 75,
      engagement: { active: false, expiresAt: 0, alertUntil: 0 },
      failed: new Set(),
    };
  }

  update(enemy, delta) {
    const engaged = this.observe(enemy, delta);
    const preparing = this.mode.enemyCombat.update(enemy, delta, engaged && grounded(enemy.body) && !enemy.pursuit.flight);
    this.move(enemy, delta, preparing);
  }

  observe(enemy, delta) {
    const nav = enemy.pursuit;
    const { mode } = this;
    const { player } = mode.scene;
    const from = enemy.body.center, to = player.body.center;
    const range = tierRange[healthPreset(mode.scene.gameConfig.difficulty).label];
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const sensed = distance <= range &&
      (distance < range * 0.56 || mode.enemyCombat.clearLine(from, to));
    nav.clock += Math.min(delta, 50);
    if (observeQuestTarget(nav.engagement, nav.clock, sensed, this.engagementMemory)) {
      mode.scene.fx?.popText(enemy.x, enemy.body.top - 11, 'Alerted', '#ffedba');
    }
    return nav.engagement.active && nav.clock >= nav.engagement.alertUntil;
  }

  move(enemy, delta, fighting) {
    const nav = enemy.pursuit;
    const { mode } = this;
    const { player } = mode.scene;
    if (!nav.home) { enemy.setVelocityX(0); return; }
    const body = enemy.body;
    const onGround = grounded(body);
    if (nav.flight) {
      const { edge, started } = nav.flight;
      if (!onGround || nav.clock - started < 100) {
        enemy.setVelocityX(edge.vx);
        return;
      }
      const landed = surfaceNear(nav.nodes, enemy.x, body.bottom);
      if (landed !== edge.to) nav.failed.add(edge);
      nav.flight = null;
      nav.route = null;
      nav.rethink = 0;
    }
    if (!onGround) return;

    if (fighting) {
      nav.state = 'prepare';
      enemy.setFlipX(enemy.encounter.aim.x < body.center.x).setVelocityX(0);
      return;
    }
    if (enemy.encounter.justAttacked) {
      nav.state = 'attack';
      enemy.setVelocityX(0);
      return;
    }
    if (enemy.encounter.recovering && enemy.encounter.wait > mode.enemyCombat.pressure.cooldown - 300) {
      nav.state = 'recovery';
      enemy.setVelocityX(0);
      return;
    }

    const playerX = player.body.center.x;
    const playerY = player.body.center.y;
    const chasing = nav.engagement.active;
    if (chasing && nav.engagement.alertUntil > nav.clock) {
      nav.state = 'detected';
      enemy.setFlipX(playerX < body.center.x).setVelocityX(0);
      return;
    }
    const node = surfaceNear(nav.nodes, enemy.x, body.bottom);
    nav.state = chasing ? 'pursuit' : node === nav.home ? 'patrol' : 'return';
    if (nav.rethink <= nav.clock || nav.node !== node || nav.chasing !== chasing) {
      nav.rethink = nav.clock + 300;
      nav.node = node;
      nav.chasing = chasing;
      const routes = surfaceRoutes(node, nav.failed);
      const target = chasing
        ? this.destination(routes, enemy, playerX, playerY, player.body.bottom)
        : { node: nav.home, x: (nav.home.left + nav.home.right) / 2 };
      nav.route = routes.has(target?.node) ? { edge: routes.get(target.node), x: target.x } : null;
    }

    if (chasing && node && this.holdMeleeRange(enemy, node, player, delta)) return;
    if (chasing && !nav.route) {
      // Keep watching for an opening during a blocked route. Losing a
      // destination for one replan must not send an engaged enemy on patrol.
      enemy.setFlipX(playerX < body.center.x).setVelocityX(0);
      return;
    }
    const edge = nav.route?.edge;
    if (edge && edge.type !== 'run' && Math.abs(enemy.x - edge.start) < 3) {
      nav.flight = { edge, started: nav.clock };
      enemy.setVelocity(edge.vx, -edge.impulse);
      return;
    }
    const patrol = !nav.route || (!chasing && node === nav.home);
    if (patrol && (enemy.x >= node.right - 4 || enemy.x <= node.left + 4)) {
      nav.direction = enemy.x >= node.right - 4 ? -1 : 1;
    }
    const patrolX = nav.direction > 0 ? node.right : node.left;
    const x = edge?.type === 'run' ? edge.end : edge?.start ?? (patrol ? patrolX : nav.route.x);
    const speed = patrol ? enemy.patrolSpeed : nav.motion.speed * Math.min(1, mode.enemyCombat.pressure.speed);
    const vx = approachVelocity(x - enemy.x, speed, delta);
    enemy.setVelocityX(vx);
    if (vx) enemy.setFlipX(vx < 0);
  }

  holdMeleeRange(enemy, node, player, delta) {
    const role = enemy.encounter.role;
    if (role === 'ranged') return false;
    const { body, pursuit } = enemy;
    const spacing = meleeSpacing(body, player.body, enemyRoles[role].reach);
    if (Math.abs(body.bottom - player.body.bottom) > 24 ||
        !this.mode.enemyCombat.clearLine(body.center, player.body.center, 0)) return false;
    const side = Math.sign(spacing.horizontal) || (enemy.flipX ? -1 : 1);
    const target = enemy.x + spacing.horizontal - side * (spacing.halfSpan + spacing.preferred);
    if (target < node.left - 10 || target > node.right + 10) return false;
    enemy.setFlipX(side < 0);
    const offset = clampTo(target, node) - enemy.x;
    const speed = offset * side < 0 ? 105 : pursuit.motion.speed * Math.min(1, this.mode.enemyCombat.pressure.speed);
    enemy.setVelocityX(approachVelocity(offset, speed, delta, 3));
    return true;
  }

  destination(routes, enemy, px, py, footY) {
    let best = null, cost = Infinity;
    const ranged = enemy.encounter.role === 'ranged';
    if (!ranged) {
      const node = surfaceNear(enemy.pursuit.nodes, px, footY);
      if (routes.has(node)) return { node, x: clampTo(px, node) };
    }
    for (const [node, edge] of routes) {
      const targets = ranged ? [px - 215, px + 215, node.left, node.right] : [px];
      for (const target of targets) {
        const x = clampTo(target, node);
        const y = node.y - enemy.body.halfHeight;
        const distance = Math.hypot(x - px, y - py);
        if (ranged && (distance < 135 || distance > 325 || !segmentClear(x, y, px, py, this.solids, 5))) continue;
        const score = (ranged ? Math.abs(distance - 215) * 0.5 : distance) +
          Math.abs(x - enemy.x) * (ranged ? 0.5 : 0.015) + (edge ? 30 : 0);
        if (score < cost) { cost = score; best = { node, x }; }
      }
    }
    return best;
  }
}
